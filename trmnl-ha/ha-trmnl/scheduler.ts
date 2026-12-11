/**
 * Scheduler Module
 *
 * High-level orchestrator for automated screenshot capture on cron schedules.
 * Manages lifecycle, hot-reloads schedule changes, and delegates execution to specialized modules.
 *
 * Responsibilities:
 * 1. Lifecycle Management - start() initializes, stop() cleans up
 * 2. Hot-Reload - Periodic schedule file reload (every 60s by default)
 * 3. Job Orchestration - Delegates to JobManager for interval/cron job management
 * 4. Execution Delegation - Delegates to ScheduleExecutor for screenshot capture
 * 5. Manual Execution - "Send Now" API for on-demand screenshot triggers
 *
 * NOTE: Scheduler owns JobManager and ScheduleExecutor instances.
 * NOTE: When modifying reload logic, preserve upsert/prune synchronization pattern.
 *
 * @module scheduler
 */

import fs from 'node:fs'
import path from 'node:path'
import { loadSchedules, updateSchedule } from './lib/scheduleStore.js'
import { ScheduleExecutor, type ScreenshotFunction, type ExecutionResult } from './lib/scheduler/schedule-executor.js'
import { JobManager } from './lib/scheduler/job-manager.js'
import { CooldownTracker } from './lib/scheduler/cooldown-tracker.js'
import { CheckInAligner } from './lib/scheduler/check-in-alignment.js'
import {
  buildRefreshedAuthUpdate,
  canRelogin,
  getValidAccessToken,
  isRefreshable,
  isRefreshTokenRefused,
  isAccessTokenExpired,
} from './lib/scheduler/byos-auth.js'
import { notifyReauthRequired, clearReauthRequired } from './lib/ha-notify.js'
import { errorKind } from './lib/error-kind.js'
import { sleep } from './lib/sleep.js'
import {
  SCHEDULER_RELOAD_INTERVAL_MS,
  SCHEDULER_OUTPUT_DIR_NAME,
  SCHEDULER_JITTER_MAX_MS,
  SCHEDULER_COOLDOWN_DEFAULT_MS,
  SCHEDULER_CHECK_IN_LEAD_MS,
  DATA_DIR,
} from './const.js'
import type { Schedule } from './types/domain.js'
import { schedulerLogger } from './lib/logger.js'

const log = schedulerLogger()

/**
 * Detects whether loaded schedules differ from the previous reload.
 *
 * BYOS auth is excluded: the keepalive rotates those tokens every 10 minutes,
 * and counting a rotation as an edit re-registered every job, restarting the
 * interval timers before a schedule slower than the token lifetime could fire
 * (#108). Jobs read their schedule when they run, so none of them go stale.
 *
 * @param schedules - Schedules loaded from disk this tick
 * @param lastSnapshot - Serialized snapshot from the previous reload
 * @returns New snapshot string when changed, null when identical
 */
export function changedSnapshot(
  schedules: Schedule[],
  lastSnapshot: string,
): string | null {
  const snapshot = JSON.stringify(schedules, (key: string, value: unknown) =>
    key === 'auth' ? undefined : value,
  )
  return snapshot === lastSnapshot ? null : snapshot
}

/**
 * Random delay in ms within [0, maxMs), used to desynchronize cron fires across
 * installs so they don't all hit the TRMNL server on the same second.
 */
export function jitterMs(maxMs: number, rand: () => number = Math.random): number {
  if (maxMs <= 0) return 0
  return Math.floor(rand() * maxMs)
}

/**
 * High-level scheduler orchestrating cron jobs and screenshot execution.
 */
export class Scheduler {
  #outputDir: string
  #jobManager: JobManager
  #executor: ScheduleExecutor
  #reloadInterval: ReturnType<typeof setInterval> | undefined
  #lastSnapshot = ''
  #refreshingTokens = false
  #deadTokensWarned = new Set<string>()
  #cooldowns = new CooldownTracker(SCHEDULER_COOLDOWN_DEFAULT_MS)
  #aligner = new CheckInAligner(SCHEDULER_CHECK_IN_LEAD_MS)
  /** Runs started by cron or alignment, so a shutdown can let them finish */
  #inFlight = new Set<Promise<void>>()
  #stopped = false
  /** Resolves on stop(), cutting short a jitter wait */
  #stopSignal: Promise<void>
  #signalStop: () => void = () => {}

  /**
   * Creates scheduler instance with injected screenshot function.
   *
   * @param screenshotFn - Screenshot capture function (async)
   */
  constructor(screenshotFn: ScreenshotFunction) {
    this.#outputDir = path.join(DATA_DIR, SCHEDULER_OUTPUT_DIR_NAME)
    this.#stopSignal = new Promise((resolve) => {
      this.#signalStop = resolve
    })
    this.#jobManager = new JobManager()
    this.#executor = new ScheduleExecutor(screenshotFn, this.#outputDir)

    // Ensure output directory exists
    if (!fs.existsSync(this.#outputDir)) {
      fs.mkdirSync(this.#outputDir, { recursive: true })
    }
  }

  /**
   * Starts the scheduler with immediate load and periodic reload.
   */
  start(): void {
    log.info`Starting scheduler...`
    // Fire-and-forget initial load (errors logged by loadAndSchedule)
    void this.#loadAndSchedule()
    void this.#keepByosTokensFresh()

    // The same tick keeps BYOS tokens fresh: the server only accepts
    // refreshes while the access token is still valid, so refreshing at
    // send time alone fails for schedules running less often than the
    // token lifetime
    this.#reloadInterval = setInterval(() => {
      void this.#loadAndSchedule()
      void this.#keepByosTokensFresh()
    }, SCHEDULER_RELOAD_INTERVAL_MS)
  }

  /**
   * Stops the scheduler and cleans up all cron jobs.
   */
  stop(): void {
    log.info`Stopping scheduler...`
    this.#stopped = true
    this.#signalStop()
    this.#executor.stop()
    clearInterval(this.#reloadInterval)
    this.#jobManager.stopAll()
    this.#aligner.stopAll()
  }

  /**
   * Waits for runs already under way to finish, up to timeoutMs.
   * Resolves true if they all did. Call after stop().
   */
  async drain(timeoutMs: number): Promise<boolean> {
    if (this.#inFlight.size === 0) return true
    let timer: ReturnType<typeof setTimeout> | undefined
    const timedOut = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs)
    })
    try {
      return await Promise.race([
        Promise.allSettled([...this.#inFlight]).then(() => true as const),
        timedOut,
      ])
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Manually executes a schedule by ID, bypassing cron schedule.
   *
   * @param scheduleId - UUID of schedule to execute
   * @returns Result with success status and saved path
   * @throws Error if schedule not found or execution fails
   */
  async executeNow(scheduleId: string, imageUrl?: string): Promise<ExecutionResult> {
    const schedules = await loadSchedules()
    const schedule = schedules.find((s) => s.id === scheduleId)

    if (!schedule) {
      throw new Error(`Schedule not found: ${scheduleId}`)
    }

    log.info`Manual execution: ${schedule.name}`

    const run = imageUrl ? { ...schedule, image_url: imageUrl } : schedule
    return await this.#executor.call(run, { force: true })
  }

  /**
   * Loads schedules from file and synchronizes cron jobs (upsert/prune pattern).
   */
  async #loadAndSchedule(): Promise<void> {
    const schedules = await loadSchedules()

    // Re-registering unchanged jobs every tick churns node-cron tasks and
    // floods the log
    const snapshot = changedSnapshot(schedules, this.#lastSnapshot)
    if (snapshot === null) return
    this.#lastSnapshot = snapshot

    const activeIds = new Set<string>()
    const enabledSchedules = schedules.filter((s) => s.enabled)

    log.info`Loaded ${schedules.length} schedule(s), ${enabledSchedules.length} enabled`

    for (const schedule of schedules) {
      if (!schedule.enabled) {
        log.debug`Schedule "${schedule.name}" is disabled`
        this.#jobManager.removeJob(schedule.id, schedule.name)
        this.#aligner.clear(schedule.id)
        continue
      }

      const cadence =
        schedule.interval_minutes != null
          ? `every ${schedule.interval_minutes} min`
          : schedule.cron
      const webhookStatus = schedule.webhook_url ? '→ webhook' : '→ file only'
      log.info`  • ${schedule.name} [${cadence}] ${webhookStatus}`

      activeIds.add(schedule.id)

      this.#jobManager.upsertJob(schedule, () => this.#runSchedule(schedule.id))
    }

    this.#jobManager.pruneInactiveJobs(activeIds)
  }

  /**
   * Proactively refreshes BYOS tokens before they expire.
   *
   * Disabled schedules are included so paused schedules keep working auth.
   * Known-expired tokens need a saved login to recover. Unknown expiry still
   * allows refresh, including long-lived sessions after an add-on restart.
   */
  async #keepByosTokensFresh(): Promise<void> {
    if (this.#refreshingTokens) return
    this.#refreshingTokens = true
    try {
      const schedules = await loadSchedules()
      for (const schedule of schedules) {
        const auth = schedule.webhook_format?.byosConfig?.auth
        if (!schedule.webhook_url || !auth?.enabled) continue

        // One refusal can be the race in issue #75; the same token refused
        // on an earlier tick proves the session is gone.
        const refusedOnEarlierTick = isRefreshTokenRefused(auth)
        if (isRefreshable(auth) || canRelogin(auth)) {
          await getValidAccessToken(schedule.webhook_url, auth, (newTokens) => {
            log.info`Refreshed BYOS tokens for schedule "${schedule.name}"`
            this.#deadTokensWarned.delete(schedule.id)
            // Persistent HA notices survive add-on restarts.
            void clearReauthRequired(schedule)
            const updates = buildRefreshedAuthUpdate(schedule, newTokens)
            if (!updates) return

            void updateSchedule(schedule.id, updates).catch((err: unknown) => {
              log.error`Failed to persist refreshed BYOS tokens: ${(err as Error).message}`
            })
          })
        }

        // A saved login may also fail, so check again after it ran.
        if (isAccessTokenExpired(auth) || (refusedOnEarlierTick && isRefreshTokenRefused(auth))) {
          if (!this.#deadTokensWarned.has(schedule.id)) {
            this.#deadTokensWarned.add(schedule.id)
            log.warn`BYOS sign-in for "${schedule.name}" has expired or was refused — re-authenticate in the schedule settings`
            void notifyReauthRequired(schedule)
          }
        } else {
          this.#deadTokensWarned.delete(schedule.id)
        }
      }
    } catch (err) {
      log.error`BYOS token keepalive failed: ${errorKind(err)}`
    } finally {
      this.#refreshingTokens = false
    }
  }

  /**
   * Cron or aligned-capture callback: loads the schedule, skips while cooling
   * down or while an aligned capture is pending, jitters cron fires, then
   * executes. A TRMNL upload reply naming the device's next check-in times the
   * next capture to land just before it.
   *
   * The job closes over the id rather than the schedule so it survives a reload
   * without going stale.
   */
  #runSchedule(scheduleId: string, aligned = false): Promise<void> {
    const run: Promise<void> = this.#runScheduleNow(scheduleId, aligned).finally(
      () => this.#inFlight.delete(run),
    )
    this.#inFlight.add(run)
    return run
  }

  async #runScheduleNow(scheduleId: string, aligned: boolean): Promise<void> {
    const schedules = await loadSchedules()
    const schedule = schedules.find((s) => s.id === scheduleId)
    if (!schedule?.enabled) {
      this.#aligner.clear(scheduleId)
      return
    }

    const blockedUntil = this.#cooldowns.blockedUntil(schedule.id)
    if (blockedUntil !== null) {
      log.info`Skipping "${schedule.name}": server cooldown active until ${new Date(blockedUntil).toISOString()}`
      return
    }

    if (schedule.align_to_check_in === false) this.#aligner.clear(schedule.id)
    const pendingAt = this.#aligner.pendingAt(schedule.id)
    if (!aligned && pendingAt !== null) {
      log.info`Skipping cron for "${schedule.name}": capture aligned to the device check-in at ${new Date(pendingAt).toISOString()}`
      return
    }

    const delay = aligned ? 0 : jitterMs(SCHEDULER_JITTER_MAX_MS)
    if (delay > 0) {
      log.debug`Jittering ${delay}ms before "${schedule.name}"`
      await Promise.race([sleep(delay), this.#stopSignal])
    }
    if (this.#stopped) return

    log.info`${aligned ? 'Check-in aligned capture' : 'Cron triggered'}: ${schedule.name}`
    try {
      const result = await this.#executor.call(schedule)
      const cooldownUntil = this.#cooldowns.record(schedule.id, result.webhook)
      if (cooldownUntil !== null) {
        log.warn`Server asked "${schedule.name}" to back off (HTTP ${result.webhook?.statusCode}); pausing fires until ${new Date(cooldownUntil).toISOString()}`
      }
      if (result.durationMs !== undefined) this.#aligner.recordRunDuration(schedule.id, result.durationMs)
      const nextCheckInAt = schedule.align_to_check_in === false ? undefined : result.webhook?.nextCheckInAt
      const captureAt = this.#aligner.scheduleCapture(schedule.id, nextCheckInAt, () => void this.#runSchedule(schedule.id, true))
      if (captureAt !== null) {
        log.info`Next capture for "${schedule.name}" aligned to the device check-in: ${new Date(captureAt).toISOString()}`
      }
    } catch (err) {
      if (this.#stopped) {
        log.info`"${schedule.name}" did not finish before shutdown: ${(err as Error).message}`
      } else {
        log.error`Schedule "${schedule.name}" failed: ${(err as Error).message}`
      }
    }
  }
}
