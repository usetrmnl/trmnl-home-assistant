/**
 * Source Image - sends an image Home Assistant already has, with no browser
 *
 * Fetches the image (a camera or image entity proxy, a /local/ or /media/ path,
 * an ai_task.generate_image url, or any http(s) url) and runs the same
 * processing a screenshot gets, sized to the schedule's viewport.
 *
 * @module lib/source-image
 */

import gmLib from 'gm'
import { CannotOpenPageError } from '../error.js'
import { processImage } from './dithering.js'
import { RequestQueue } from './request-queue.js'
import { parseWebAddress } from './web-address.js'
import type { ScreenshotParams } from '../types/domain.js'

const gm = gmLib.subClass({ imageMagick: true })

/** Allows 64-megapixel phone photos. Decoding takes about 13 MB of memory per megapixel. */
const MAX_MEGAPIXELS = 65

/** Largest file; the app keeps it in memory. */
const MAX_MEGABYTES = 50

const DOWNLOAD_TIMEOUT_MS = 30000

/** One image at a time, or a few large ones together use several GB of memory. */
const queue = new RequestQueue()

/** Counts the pixels of all frames from the image's header, without decoding it. */
function countPixels(image: Buffer): Promise<number> {
  return new Promise((resolve, reject) =>
    gm(image).identify('%w %h\n', (err, sizes) => {
      if (err) return reject(err)
      const frames = sizes.trim().split('\n').map((size) => size.split(' ').map(Number))
      resolve(frames.reduce((total, [width, height]) => total + width! * height!, 0))
    }),
  )
}

/** Reads the body, stopping as soon as it is above the limit. */
async function readLimited(response: Response): Promise<Buffer> {
  const chunks: Uint8Array[] = []
  let size = 0
  const body = response.body as unknown as AsyncIterable<Uint8Array> | null
  for await (const chunk of body ?? []) {
    size += chunk.length
    if (size > MAX_MEGABYTES * 1024 * 1024) throw new Error(`Image file is too large: the limit is ${MAX_MEGABYTES} MB`)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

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

  const response = await fetch(url, { headers, signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`Image fetch failed: HTTP ${response.status}`)
  const type = response.headers.get('content-type') ?? ''
  if (!type.startsWith('image/')) throw new Error(`Not an image: ${type || 'no content type'}`)
  return readLimited(response)
}

/** Fetches params.imageUrl and processes it like a screenshot. */
export async function renderSourceImage(
  params: ScreenshotParams & { imageUrl: string },
  hassUrl: string,
  hassToken: string | undefined,
): Promise<Buffer> {
  await queue.acquire()
  try {
    const image = await fetchSourceImage(params.imageUrl, hassUrl, hassToken)
    if ((await countPixels(image)) > MAX_MEGAPIXELS * 1_000_000) {
      throw new Error(`Image is too large: the limit is ${MAX_MEGAPIXELS} megapixels`)
    }

    return await processImage(image, {
      fitToViewport: params.viewport,
      format: params.format,
      rotate: params.rotate,
      invert: params.invert,
      dithering: params.dithering,
      timestamp: params.timestamp,
      timestampPosition: params.timestampPosition,
    })
  } finally {
    queue.release()
  }
}
