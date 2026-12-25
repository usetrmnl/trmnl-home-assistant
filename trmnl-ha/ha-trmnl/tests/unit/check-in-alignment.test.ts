/**
 * @module tests/unit/check-in-alignment
 */

import { describe, it, expect, beforeEach } from 'bun:test'
import { CheckInAligner, parseCheckIns } from '../../lib/scheduler/check-in-alignment.js'

const NOW = Date.parse('2026-11-03T12:00:00Z')
const LEAD_MS = 120_000
const MINUTE = 60_000

describe('parseCheckIns', () => {
  it('reads the upload response of the TRMNL image endpoint', () => {
    const body = '{"data":{"message":"Image upload queued","next_check_in_at":"2026-11-03T12:10:00.000Z"}}'
    expect(parseCheckIns(body)).toEqual({ nextCheckInAt: NOW + 10 * MINUTE })
  })

  it('reads the check-in after the next one', () => {
    const body = '{"data":{"next_check_in_at":"2026-11-03T12:10:00Z","following_check_in_at":"2026-11-03T12:15:00Z"}}'
    expect(parseCheckIns(body)).toEqual({ nextCheckInAt: NOW + 10 * MINUTE, followingCheckInAt: NOW + 15 * MINUTE })
  })

  it('is empty when the server gives no time', () => {
    expect(parseCheckIns('{"data":{"message":"Image upload queued"}}')).toEqual({})
  })

  it('is empty for a body that is not JSON', () => {
    expect(parseCheckIns('ok')).toEqual({})
  })

  it('is empty for a time that does not parse', () => {
    expect(parseCheckIns('{"data":{"next_check_in_at":"soon"}}')).toEqual({})
  })
})

describe('CheckInAligner', () => {
  let aligner: CheckInAligner
  let timers: { ms: number; fn: () => void; cleared: boolean }[]

  beforeEach(() => {
    timers = []
    aligner = new CheckInAligner(LEAD_MS, {
      set: (fn, ms) => {
        const timer = { ms, fn, cleared: false }
        timers.push(timer)
        return timer
      },
      clear: (timer) => {
        ;(timer as { cleared: boolean }).cleared = true
      },
    })
  })

  it('schedules a capture one lead before the check-in', () => {
    const target = aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 10 * MINUTE }, () => {}, NOW)
    expect(target).toBe(NOW + 8 * MINUTE)
    expect(timers[0]?.ms).toBe(8 * MINUTE)
  })

  it('reports the pending capture until it fires', () => {
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 10 * MINUTE }, () => {}, NOW)
    expect(aligner.pendingAt('s1')).toBe(NOW + 8 * MINUTE)
    timers[0]!.fn()
    expect(aligner.pendingAt('s1')).toBeNull()
  })

  it('runs the capture when the timer fires', () => {
    let ran = 0
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 10 * MINUTE }, () => { ran++ }, NOW)
    timers[0]!.fn()
    expect(ran).toBe(1)
  })

  it('schedules nothing when the check-in is already inside the lead', () => {
    expect(aligner.scheduleCapture('s1', { nextCheckInAt: NOW + MINUTE }, () => {}, NOW)).toBeNull()
    expect(timers).toHaveLength(0)
  })

  it('schedules for the check-in after one already inside the lead', () => {
    const checkIns = { nextCheckInAt: NOW + 2 * MINUTE, followingCheckInAt: NOW + 7 * MINUTE }
    expect(aligner.scheduleCapture('s1', checkIns, () => {}, NOW)).toBe(NOW + 5 * MINUTE)
  })

  it('counts a check-in just outside the lead as covered, since devices wake a little late', () => {
    const checkIns = { nextCheckInAt: NOW + LEAD_MS + 30_000, followingCheckInAt: NOW + 8 * MINUTE }
    expect(aligner.scheduleCapture('s1', checkIns, () => {}, NOW)).toBe(NOW + 6 * MINUTE)
  })

  it('counts the check-in it aimed at as covered after a long rotation, where every device wakes late', () => {
    // 8 screens at 5 minutes: forecast 40 minutes away, really about 42
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 40 * MINUTE }, () => {}, NOW)
    timers[0]!.fn()
    const uploadedAt = NOW + 38 * MINUTE + 20_000
    const checkIns = { nextCheckInAt: NOW + 42 * MINUTE, followingCheckInAt: NOW + 82 * MINUTE }
    expect(aligner.scheduleCapture('s1', checkIns, () => {}, uploadedAt)).toBe(NOW + 80 * MINUTE)
  })

  it('schedules for the next check-in when it is a later one than the capture aimed at', () => {
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 5 * MINUTE }, () => {}, NOW)
    timers[0]!.fn()
    const checkIns = { nextCheckInAt: NOW + 10 * MINUTE, followingCheckInAt: NOW + 15 * MINUTE }
    expect(aligner.scheduleCapture('s1', checkIns, () => {}, NOW + 3 * MINUTE)).toBe(NOW + 8 * MINUTE)
  })

  it('schedules for a check-in too late for the image just sent to be fresh', () => {
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 40 * MINUTE }, () => {}, NOW)
    timers[0]!.fn()
    const checkIns = { nextCheckInAt: NOW + 46 * MINUTE, followingCheckInAt: NOW + 86 * MINUTE }
    expect(aligner.scheduleCapture('s1', checkIns, () => {}, NOW + 38 * MINUTE)).toBe(NOW + 44 * MINUTE)
  })

  it('schedules for the next check-in when there is time for a fresher image', () => {
    const checkIns = { nextCheckInAt: NOW + 5 * MINUTE, followingCheckInAt: NOW + 10 * MINUTE }
    expect(aligner.scheduleCapture('s1', checkIns, () => {}, NOW)).toBe(NOW + 3 * MINUTE)
  })

  it('schedules nothing when both check-ins are inside the lead', () => {
    const checkIns = { nextCheckInAt: NOW + 0.5 * MINUTE, followingCheckInAt: NOW + 1.5 * MINUTE }
    expect(aligner.scheduleCapture('s1', checkIns, () => {}, NOW)).toBeNull()
  })

  it('schedules nothing for a check-in more than a day away', () => {
    expect(aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 25 * 60 * MINUTE }, () => {}, NOW)).toBeNull()
  })

  it('schedules nothing when no time was given', () => {
    expect(aligner.scheduleCapture('s1', {}, () => {}, NOW)).toBeNull()
  })

  it('starts the capture earlier for a schedule whose runs are slow', () => {
    aligner.recordRunDuration('s1', 90_000)
    aligner.recordRunDuration('s1', 150_000)
    // twice the slowest recent run plus a margin, instead of the 2 min lead
    expect(aligner.leadMsFor('s1')).toBe(2 * 150_000 + 30_000)
    expect(aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 10 * MINUTE }, () => {}, NOW)).toBe(NOW + 10 * MINUTE - 330_000)
  })

  it('keeps the configured lead for a schedule whose runs are quick', () => {
    aligner.recordRunDuration('s1', 8_000)
    expect(aligner.leadMsFor('s1')).toBe(LEAD_MS)
  })

  it('forgets runs older than the last five', () => {
    aligner.recordRunDuration('s1', 200_000)
    for (let i = 0; i < 5; i++) aligner.recordRunDuration('s1', 10_000)
    expect(aligner.leadMsFor('s1')).toBe(LEAD_MS)
  })

  it('never leads by more than fifteen minutes', () => {
    aligner.recordRunDuration('s1', 20 * MINUTE)
    expect(aligner.leadMsFor('s1')).toBe(15 * MINUTE)
  })

  it('replaces an earlier capture for the same schedule', () => {
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 10 * MINUTE }, () => {}, NOW)
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 20 * MINUTE }, () => {}, NOW)
    expect(timers[0]?.cleared).toBe(true)
    expect(aligner.pendingAt('s1')).toBe(NOW + 18 * MINUTE)
  })

  it('clears one schedule', () => {
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 10 * MINUTE }, () => {}, NOW)
    aligner.clear('s1')
    expect(timers[0]?.cleared).toBe(true)
    expect(aligner.pendingAt('s1')).toBeNull()
  })

  it('stops every schedule', () => {
    aligner.scheduleCapture('s1', { nextCheckInAt: NOW + 10 * MINUTE }, () => {}, NOW)
    aligner.scheduleCapture('s2', { nextCheckInAt: NOW + 10 * MINUTE }, () => {}, NOW)
    aligner.stopAll()
    expect(timers.every((t) => t.cleared)).toBe(true)
  })
})
