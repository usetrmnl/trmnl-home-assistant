/**
 * Source Image - sends an image Home Assistant already has, with no browser
 *
 * Fetches the image (a camera or image entity proxy, a /local/ or /media/ path,
 * an ai_task.generate_image url, or any http(s) url) and runs the same
 * processing a screenshot gets, sized to the schedule's viewport.
 *
 * @module lib/source-image
 */

import { CannotOpenPageError } from '../error.js'
import { processImage } from './dithering.js'
import { parseWebAddress } from './web-address.js'
import type { ScreenshotParams } from '../types/domain.js'

/** Fetches an image; the HA token goes only to the HA origin. */
export async function fetchSourceImage(
  imageUrl: string,
  hassUrl: string,
  hassToken: string | undefined,
): Promise<Buffer> {
  const url = parseWebAddress(imageUrl, hassUrl)
  if (!url) throw new CannotOpenPageError(400, imageUrl)
  const sameOrigin = url.origin === new URL(hassUrl).origin
  const headers: Record<string, string> =
    sameOrigin && hassToken ? { Authorization: `Bearer ${hassToken}` } : {}

  const response = await fetch(url, { headers })
  if (!response.ok) throw new Error(`Image fetch failed: HTTP ${response.status}`)
  const type = response.headers.get('content-type') ?? ''
  if (!type.startsWith('image/')) throw new Error(`Not an image: ${type || 'no content type'}`)
  return Buffer.from(await response.arrayBuffer())
}

/** Fetches params.imageUrl and processes it like a screenshot. */
export async function renderSourceImage(
  params: ScreenshotParams & { imageUrl: string },
  hassUrl: string,
  hassToken: string | undefined,
): Promise<Buffer> {
  const image = await fetchSourceImage(params.imageUrl, hassUrl, hassToken)
  return processImage(image, {
    fitToViewport: params.viewport,
    format: params.format,
    rotate: params.rotate,
    invert: params.invert,
    dithering: params.dithering,
    timestamp: params.timestamp,
    timestampPosition: params.timestampPosition,
  })
}
