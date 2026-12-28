/**
 * Unit tests for Source Image - sending an image HA already has, no browser.
 *
 * @see lib/source-image.ts
 * @module tests/unit/source-image
 */

import { describe, it, expect, afterEach, mock, spyOn } from 'bun:test'
import gmLib from 'gm'
import { fetchSourceImage, renderSourceImage } from '../../lib/source-image.js'
import { CannotOpenPageError } from '../../error.js'
import { getImageInfo } from '../../lib/dithering.js'
import { restoreFetch } from '../helpers/fetch-mock.js'
import type { ScreenshotParams } from '../../types/domain.js'

const gm = gmLib.subClass({ imageMagick: true })
const HASS = 'http://homeassistant:8123'

/** A gray PNG, by default landscape and larger than the viewport */
function testImage(width = 1200, height = 900): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    gm(width, height, '#808080').toBuffer('PNG', (err, buf) => (err ? reject(err) : resolve(buf))),
  )
}

/** Stubs fetch with one reply and records what was asked for */
function stubFetch(body: Buffer | string, init: ResponseInit) {
  const calls: { url: string; headers: Record<string, string> }[] = []
  globalThis.fetch = mock(async (url: unknown, req?: RequestInit) => {
    calls.push({ url: String(url), headers: (req?.headers ?? {}) as Record<string, string> })
    return new Response(body as BodyInit, init)
  }) as unknown as typeof fetch
  return calls
}

afterEach(restoreFetch)

describe('fetchSourceImage', () => {
  const png = { status: 200, headers: { 'content-type': 'image/png' } }

  it('resolves a relative path against Home Assistant with the token', async () => {
    const calls = stubFetch('x', png)
    await fetchSourceImage('/api/camera_proxy/camera.door', HASS, 'tok')

    expect(calls[0]).toEqual({
      url: `${HASS}/api/camera_proxy/camera.door`,
      headers: { Authorization: 'Bearer tok' },
    })
  })

  it('never sends the token to another host', async () => {
    const calls = stubFetch('x', png)
    await fetchSourceImage('https://radar.example.com/map.png', HASS, 'tok')

    expect(calls[0]!.headers).toEqual({})
  })

  it.each(['file:///data/output/door.png', 'data:image/png;base64,AAAA', 'http://browser:99999/'])(
    'refuses %s without fetching it',
    async (imageUrl) => {
      const calls = stubFetch('x', png)

      await expect(fetchSourceImage(imageUrl, HASS, 'tok')).rejects.toBeInstanceOf(CannotOpenPageError)
      expect(calls).toEqual([])
    },
  )

  it('rejects an answer that is not an image', async () => {
    stubFetch('<html>', { status: 200, headers: { 'content-type': 'text/html' } })

    await expect(fetchSourceImage('/local/x.png', HASS, 'tok')).rejects.toThrow('Not an image: text/html')
  })

  it('rejects an error status', async () => {
    stubFetch('', { status: 401 })

    await expect(fetchSourceImage('/local/x.png', HASS, 'tok')).rejects.toThrow('HTTP 401')
  })

  it('refuses an image file above 50 MB', async () => {
    stubFetch(Buffer.alloc(50 * 1024 * 1024 + 1), png)

    await expect(fetchSourceImage('/local/x.png', HASS, 'tok')).rejects.toThrow('50 MB')
  })

  it('gives up after 30 seconds on a server that does not answer', async () => {
    const realTimeout = AbortSignal.timeout.bind(AbortSignal)
    const timeout = spyOn(AbortSignal, 'timeout').mockImplementation(() => realTimeout(10))
    const server = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) })

    try {
      const outcome = fetchSourceImage(`http://127.0.0.1:${server.port}/x.png`, HASS, 'tok').catch((err: unknown) => (err as Error).name)

      expect(await Promise.race([outcome, Bun.sleep(1000)])).toBe('TimeoutError')
      expect(timeout).toHaveBeenCalledWith(30000)
    } finally {
      timeout.mockRestore()
      void server.stop(true)
    }
  })
})

describe('renderSourceImage', () => {
  it('fits the image to the viewport', async () => {
    stubFetch(await testImage(), { status: 200, headers: { 'content-type': 'image/png' } })
    const params = {
      imageUrl: '/local/x.png',
      viewport: { width: 800, height: 480 },
      format: 'png',
      invert: false,
    } as ScreenshotParams & { imageUrl: string }

    const info = await getImageInfo(await renderSourceImage(params, HASS, 'tok'))

    expect({ width: info.width, height: info.height }).toEqual({ width: 800, height: 480 })
  })

  it('refuses an image above 65 megapixels before decoding it', async () => {
    stubFetch(await testImage(13001, 5000), { status: 200, headers: { 'content-type': 'image/png' } })
    const params = {
      imageUrl: '/local/x.png',
      viewport: { width: 800, height: 480 },
      format: 'png',
    } as ScreenshotParams & { imageUrl: string }

    await expect(renderSourceImage(params, HASS, 'tok')).rejects.toThrow('65 megapixels')
  })

  it.each([
    ['is finished', 200],
    ['has failed', 500],
  ])('starts the next image only when the one before %s', async (_when, status) => {
    const image = await testImage()
    const events: string[] = []
    globalThis.fetch = mock(async () => {
      await Bun.sleep(1) // lets the caller before it note its end
      events.push('start')
      return new Response(image as BodyInit, { status, headers: { 'content-type': 'image/png' } })
    }) as unknown as typeof fetch
    const params = { imageUrl: '/local/x.png', viewport: { width: 800, height: 480 } } as ScreenshotParams & { imageUrl: string }
    const render = () => renderSourceImage(params, HASS, 'tok').catch(() => null).then(() => events.push('end'))

    await Promise.all([render(), render()])

    expect(events).toEqual(['start', 'end', 'start', 'end'])
  })
})
