/**
 * Times a schedule's next capture to land just before the TRMNL device checks
 * in, using the check-in times the image upload endpoint answers. A cron fire
 * while a capture is pending is redundant and skipped; a reply without a time
 * hands the schedule back to its cron.
 *
 * @module lib/scheduler/check-in-alignment
 */

/** A check-in further out than this is a device asleep or gone; the cron covers it. */
const MAX_LOOKAHEAD_MS = 24 * 60 * 60 * 1000
/** Lead learned from slow runs: twice the slowest of the last five, plus this, capped. */
const RUN_DURATIONS_KEPT = 5
const LEARNED_LEAD_MARGIN_MS = 30_000
const MAX_LEAD_MS = 15 * 60 * 1000
/** Devices wake up to this much later than forecast, so a check-in this far past the lead needs no second capture. */
const LATE_WAKE_MS = 60_000
/** Each check-in of a long rotation adds its own delay, so the one a capture was timed for may come this much later. */
const MAX_AIMED_LATE_WAKE_MS = 5 * 60_000

/** When a TRMNL device next shows the uploaded image, and when it does after that, in epoch ms */
export interface CheckIns {
  nextCheckInAt?: number
  followingCheckInAt?: number
}

/** The check-in times in an upload response body; empty when it has none. */
export function parseCheckIns(responseText: string): CheckIns {
  try {
    const { data } = JSON.parse(responseText) as { data?: Record<string, unknown> }
    const nextCheckInAt = parseTime(data?.['next_check_in_at'])
    const followingCheckInAt = parseTime(data?.['following_check_in_at'])
    return { nextCheckInAt, followingCheckInAt }
  } catch {
    return {}
  }
}

/** Whether the next check-in is the one a capture was timed for, only later than forecast. */
function isSameCheckIn(aimedAt?: number, nextCheckInAt?: number, followingCheckInAt?: number): boolean {
  if (aimedAt === undefined || nextCheckInAt === undefined || followingCheckInAt === undefined) return false
  return nextCheckInAt - aimedAt <= Math.min((followingCheckInAt - nextCheckInAt) / 2, MAX_AIMED_LATE_WAKE_MS)
}

function parseTime(value: unknown): number | undefined {
  const at = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(at) ? at : undefined
}

/** Timer functions, injectable for tests. */
export interface Timers {
  set(fn: () => void, ms: number): unknown
  clear(timer: unknown): void
}

const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
}

interface PendingCapture {
  at: number
  timer: unknown
}

export class CheckInAligner {
  #leadMs: number
  #timers: Timers
  #pending = new Map<string, PendingCapture>()
  #runDurations = new Map<string, number[]>()
  /** The check-in each schedule's running capture was timed for */
  #aimedAt = new Map<string, number>()

  constructor(leadMs: number, timers: Timers = realTimers) {
    this.#leadMs = leadMs
    this.#timers = timers
  }

  /**
   * Arms one capture a lead before the next check-in, or before the following
   * one when the image just sent is already in time for the next. Returns the
   * capture time, or null when there is nothing to schedule: no time, a check-in
   * already inside the lead, or one too far out.
   */
  scheduleCapture(id: string, { nextCheckInAt, followingCheckInAt }: CheckIns, run: () => void, now: number = Date.now()): number | null {
    this.clear(id)
    const aimedAt = this.#aimedAt.get(id)
    this.#aimedAt.delete(id)
    if (nextCheckInAt === undefined) return null

    const lead = this.leadMsFor(id)
    const nextIsCovered = nextCheckInAt - lead <= now + LATE_WAKE_MS || isSameCheckIn(aimedAt, nextCheckInAt, followingCheckInAt)
    const checkInAt = (nextIsCovered && followingCheckInAt) || nextCheckInAt
    const at = checkInAt - lead
    if (at <= now || checkInAt - now > MAX_LOOKAHEAD_MS) return null

    const timer = this.#timers.set(() => {
      this.#pending.delete(id)
      this.#aimedAt.set(id, checkInAt)
      run()
    }, at - now)
    this.#pending.set(id, { at, timer })
    return at
  }

  /** How long a schedule's last capture and upload took, so a slow dashboard gets a longer lead. */
  recordRunDuration(id: string, durationMs: number): void {
    const recent = [...(this.#runDurations.get(id) ?? []), durationMs].slice(-RUN_DURATIONS_KEPT)
    this.#runDurations.set(id, recent)
  }

  /** The configured lead, or more when this schedule's recent runs need it. */
  leadMsFor(id: string): number {
    const slowest = Math.max(0, ...(this.#runDurations.get(id) ?? []))
    return Math.min(Math.max(this.#leadMs, 2 * slowest + LEARNED_LEAD_MARGIN_MS), MAX_LEAD_MS)
  }

  /** Epoch ms of the pending capture for a schedule, or null. */
  pendingAt(id: string): number | null {
    return this.#pending.get(id)?.at ?? null
  }

  clear(id: string): void {
    const pending = this.#pending.get(id)
    if (!pending) return
    this.#timers.clear(pending.timer)
    this.#pending.delete(id)
  }

  stopAll(): void {
    for (const id of [...this.#pending.keys()]) this.clear(id)
  }
}
