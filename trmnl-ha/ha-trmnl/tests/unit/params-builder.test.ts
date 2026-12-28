/**
 * Unit tests for Screenshot Parameters Builder
 *
 * Tests Schedule → ScreenshotParams conversion with defaults.
 *
 * @module tests/unit/params-builder
 */

import { describe, it, expect } from 'bun:test'
import { buildParams, getDefaults } from '../../lib/scheduler/params-builder.js'
import { buildSchedule } from '../helpers/schedule-fixtures.js'
import { buildScreenshotParams } from '../../html/shared/build-screenshot-params.js'
import { ScreenshotParamsParser } from '../../lib/screenshot-params-parser.js'

it('carries the timestamp corner through scheduled and preview requests', () => {
  const schedule = buildSchedule({ timestamp: true, timestampPosition: 'top-left' })
  expect(buildParams(schedule).timestampPosition).toBe('top-left')
  const query = buildScreenshotParams(schedule)
  expect(query.get('timestamp_position')).toBe('top-left')
  const parsed = new ScreenshotParamsParser().call(new URL(`http://localhost/lovelace/0?${query}&kiosk`))
  expect(parsed?.timestampPosition).toBe('top-left')
  expect(parsed?.pagePath).toBe('/lovelace/0?kiosk')
})

it('defaults missing or invalid timestamp corners to bottom-right', () => {
  for (const position of ['', '&timestamp_position=invalid']) {
    const parsed = new ScreenshotParamsParser().call(new URL(`http://localhost/?viewport=800x480${position}`))
    expect(parsed?.timestampPosition).toBe('bottom-right')
  }
  expect(buildScreenshotParams(buildSchedule()).has('timestamp_position')).toBe(false)
})

it('preserves the preview corner when timestamps are enabled globally instead of per schedule', () => {
  const schedule = buildSchedule({ timestamp: false, timestampPosition: 'top-left' })
  const query = buildScreenshotParams(schedule)
  expect(query.has('timestamp')).toBe(false)
  const parsed = new ScreenshotParamsParser().call(new URL(`http://localhost/?${query}`))
  expect(parsed?.timestampPosition).toBe(buildParams(schedule).timestampPosition)
})

describe('params-builder', () => {
  // ==========================================================================
  // buildParams() - Main conversion function
  // ==========================================================================

  describe('buildParams', () => {
    it('converts schedule to screenshot params', () => {
      const schedule = buildSchedule()

      const params = buildParams(schedule)

      expect(params.pagePath).toBe('/lovelace/0')
      expect(params.viewport).toEqual({ width: 800, height: 480 })
      expect(params.format).toBe('png')
    })

    it('defaults pagePath when dashboard_path empty', () => {
      const schedule = buildSchedule({ dashboard_path: '' })

      const params = buildParams(schedule)

      expect(params.pagePath).toBe('/lovelace/0')
    })
  })

  // ==========================================================================
  // Viewport Handling
  // ==========================================================================

  describe('Viewport', () => {
    it('uses default viewport when undefined', () => {
      const schedule = buildSchedule({ viewport: undefined })

      const params = buildParams(schedule)

      expect(params.viewport).toEqual({ width: 758, height: 1024 })
    })

    it('takes only width and height, so a scale factor cannot enlarge the image', () => {
      const viewport = { width: 800, height: 480, deviceScaleFactor: 10 }

      const params = buildParams(buildSchedule({ viewport }))

      expect(params.viewport).toEqual({ width: 800, height: 480 })
    })
  })

  // ==========================================================================
  // Format Handling
  // ==========================================================================

  describe('Format', () => {
    it('uses jpeg format', () => {
      const schedule = buildSchedule({ format: 'jpeg' })

      const params = buildParams(schedule)

      expect(params.format).toBe('jpeg')
    })

    it('defaults to png when undefined', () => {
      const schedule = buildSchedule({ format: undefined })

      const params = buildParams(schedule)

      expect(params.format).toBe('png')
    })
  })

  // ==========================================================================
  // Crop Region
  // ==========================================================================

  describe('Crop', () => {
    it('includes crop when enabled', () => {
      const schedule = buildSchedule({
        crop: { enabled: true, x: 10, y: 20, width: 400, height: 300 },
      })

      const params = buildParams(schedule)

      // NOTE: params.crop includes all fields from schedule.crop
      expect(params.crop).toMatchObject({
        x: 10,
        y: 20,
        width: 400,
        height: 300,
      })
    })

    it('returns null when crop disabled', () => {
      const schedule = buildSchedule({
        crop: { enabled: false, x: 10, y: 20, width: 400, height: 300 },
      })

      const params = buildParams(schedule)

      expect(params.crop).toBeNull()
    })

    it('returns null when crop undefined', () => {
      const schedule = buildSchedule({ crop: undefined })

      const params = buildParams(schedule)

      expect(params.crop).toBeNull()
    })
  })

  // ==========================================================================
  // Dithering Configuration
  // ==========================================================================

  describe('Dithering', () => {
    it('includes dithering when enabled', () => {
      const schedule = buildSchedule({
        dithering: {
          enabled: true,
          method: 'floyd-steinberg',
          palette: 'gray-4',
          gammaCorrection: true,
          blackLevel: 0,
          whiteLevel: 100,
          normalize: false,
          saturationBoost: false,
        },
      })

      const params = buildParams(schedule)

      expect(params.dithering).toMatchObject({
        enabled: true,
        method: 'floyd-steinberg',
        palette: 'gray-4',
      })
    })

    it('returns undefined when dithering disabled', () => {
      const schedule = buildSchedule({
        dithering: {
          enabled: false,
          method: 'floyd-steinberg',
          palette: 'gray-4',
          gammaCorrection: true,
          blackLevel: 0,
          whiteLevel: 100,
          normalize: false,
          saturationBoost: false,
        },
      })

      const params = buildParams(schedule)

      expect(params.dithering).toBeUndefined()
    })

    it('returns undefined when dithering undefined', () => {
      const schedule = buildSchedule({ dithering: undefined })

      const params = buildParams(schedule)

      expect(params.dithering).toBeUndefined()
    })
  })

  // ==========================================================================
  // Optional Parameters
  // ==========================================================================

  describe('Optional Parameters', () => {
    it('includes extraWait from schedule.wait', () => {
      const schedule = buildSchedule({ wait: 2000 })

      const params = buildParams(schedule)

      expect(params.extraWait).toBe(2000)
    })

    it('includes zoom', () => {
      const schedule = buildSchedule({ zoom: 0.8 })

      const params = buildParams(schedule)

      expect(params.zoom).toBe(0.8)
    })

    it('defaults zoom to 1', () => {
      const schedule = buildSchedule({ zoom: undefined })

      const params = buildParams(schedule)

      expect(params.zoom).toBe(1)
    })

    it('includes timestamp', () => {
      const schedule = buildSchedule({ timestamp: true })

      const params = buildParams(schedule)

      expect(params.timestamp).toBe(true)
    })

    it('defaults timestamp to false', () => {
      const schedule = buildSchedule({})

      const params = buildParams(schedule)

      expect(params.timestamp).toBe(false)
    })

    it('includes invert', () => {
      const schedule = buildSchedule({ invert: true })

      const params = buildParams(schedule)

      expect(params.invert).toBe(true)
    })

    it('defaults invert to false', () => {
      const schedule = buildSchedule({ invert: undefined })

      const params = buildParams(schedule)

      expect(params.invert).toBe(false)
    })

    it('includes dark mode', () => {
      const schedule = buildSchedule({ dark: true })

      const params = buildParams(schedule)

      expect(params.dark).toBe(true)
    })

    it('defaults dark to false', () => {
      const schedule = buildSchedule({ dark: undefined })

      const params = buildParams(schedule)

      expect(params.dark).toBe(false)
    })

    it('includes rotation', () => {
      const schedule = buildSchedule({ rotate: 90 })

      const params = buildParams(schedule)

      expect(params.rotate).toBe(90)
    })

    it('includes language', () => {
      const schedule = buildSchedule({ lang: 'es' })

      const params = buildParams(schedule)

      expect(params.lang).toBe('es')
    })

    it('includes theme', () => {
      const schedule = buildSchedule({ theme: 'dark' })

      const params = buildParams(schedule)

      expect(params.theme).toBe('dark')
    })
  })

  // ==========================================================================
  // getDefaults() - Expose default values
  // ==========================================================================

  describe('getDefaults', () => {
    it('returns default configuration', () => {
      const defaults = getDefaults()

      expect(defaults).toMatchObject({
        viewport: { width: 758, height: 1024 },
        format: 'png',
        zoom: 1,
        invert: false,
        dark: false,
      })
    })

    it('returns copy of defaults (not reference)', () => {
      const defaults1 = getDefaults()
      const defaults2 = getDefaults()

      expect(defaults1).not.toBe(defaults2)
      expect(defaults1).toEqual(defaults2)
    })
  })
})
