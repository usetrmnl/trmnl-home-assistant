/**
 * Unit tests for the image size limit.
 *
 * @see lib/image-size.ts
 * @module tests/unit/image-size
 */

import { describe, it, expect } from 'bun:test'
import { MAX_PIXELS, MAX_SIDE, imageSizeProblem } from '../../lib/image-size.js'
import { loadPresets } from '../../devices.js'

const viewport = { width: 800, height: 480 }

describe('imageSizeProblem', () => {
  it.each([[1, 1], [MAX_SIDE, 1], [3840, 2160], [2160, 3840]])('accepts %dx%d', (width, height) => {
    expect(imageSizeProblem({ viewport: { width, height } })).toBeUndefined()
  })

  it.each([
    [MAX_SIDE + 1, 480],
    [800, MAX_SIDE + 1],
    [0, 480],
    [800, -5],
    [NaN, 480],
  ])('refuses %dx%d', (width, height) => {
    expect(imageSizeProblem({ viewport: { width, height } })).toContain(`1 to ${MAX_SIDE}`)
  })

  it('refuses more pixels than the limit, also in a crop', () => {
    const large = { width: 3840, height: 2161 }

    const problems = [{ viewport: large }, { viewport, crop: { x: 0, y: 0, ...large } }].map(imageSizeProblem)

    expect(problems).toEqual(Array(2).fill(expect.stringContaining(`${MAX_PIXELS} pixels in total`)))
  })

  it('refuses a crop above the limit inside a small viewport', () => {
    const crop = { x: 0, y: 0, width: 800, height: MAX_SIDE + 1 }

    expect(imageSizeProblem({ viewport, crop })).toContain(`1 to ${MAX_SIDE}`)
  })

  it('accepts an empty crop, which means no crop', () => {
    expect(imageSizeProblem({ viewport, crop: { x: 0, y: 0, width: 0, height: 0 } })).toBeUndefined()
  })

  it('accepts every device preset', () => {
    const refused = Object.values(loadPresets()).filter((preset) => imageSizeProblem({ viewport: preset.viewport! }))

    expect(refused).toEqual([])
  })
})
