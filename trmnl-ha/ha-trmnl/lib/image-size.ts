/**
 * Largest image the app draws.
 *
 * @module lib/image-size
 */

import type { CropRegion, Viewport } from '../types/domain.js'

/** Longest side in pixels, as in devices.schema.json. */
export const MAX_SIDE = 4000

/**
 * Most pixels in one image. Several detailed images of 10 megapixels in a row
 * bring the app close to the memory limit in main.ts, where it restarts.
 */
export const MAX_PIXELS = 3840 * 2160

/** Says what is wrong with the requested size, or returns undefined when it is fine. */
export function imageSizeProblem({ viewport, crop }: { viewport: Viewport; crop?: CropRegion | null }): string | undefined {
  // A crop without a width and height means no crop
  const hasCrop = crop && crop.width > 0 && crop.height > 0
  const sizes = hasCrop ? [viewport, crop] : [viewport]

  const fits = sizes.every(({ width, height }) =>
    [width, height].every((side) => side >= 1 && side <= MAX_SIDE) && width * height <= MAX_PIXELS,
  )
  if (fits) return undefined
  return `Image width and height must be 1 to ${MAX_SIDE} pixels, with at most ${MAX_PIXELS} pixels in total (3840x2160)`
}
