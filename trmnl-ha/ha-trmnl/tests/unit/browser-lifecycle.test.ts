/**
 * Unit tests for Browser lifecycle logging and reload recovery.
 *
 * @module tests/unit/browser-lifecycle
 */

import { describe, it, expect, beforeEach, afterEach, spyOn } from 'bun:test'
import { Browser } from '../../screenshot.js'
import {
  createFakeBrowser,
  type FakeBrowser,
} from '../helpers/browser-doubles.js'
import { captureLogs, type LogCapture } from '../helpers/log-capture.js'

const CRASH_MESSAGE = 'Browser process disconnected'

describe('Browser', () => {
  let logs: LogCapture
  let fake: FakeBrowser
  let browser: Browser

  beforeEach(async () => {
    logs = await captureLogs()
    fake = createFakeBrowser()
    browser = new Browser('http://ha.test', 'token', {
      launchBrowser: async () => fake.browser,
    })
  })

  afterEach(async () => {
    await logs.stop()
  })

  describe('a disconnect it did not ask for', () => {
    it('is reported as a crash', async () => {
      await browser.triggerInit()

      fake.emit('disconnected')

      expect(logs.contains(CRASH_MESSAGE, 'error')).toBe(true)
    })

    it('drops the browser so the next request relaunches', async () => {
      await browser.triggerInit()

      fake.emit('disconnected')

      expect(browser.isConnected()).toBe(false)
    })
  })

  describe('a disconnect from its own cleanup', () => {
    it('closes the browser', async () => {
      await browser.triggerInit()

      await browser.cleanup()

      expect(fake.closeCount).toBe(1)
    })

    it('is not reported as a crash', async () => {
      await browser.triggerInit()

      await browser.cleanup()

      expect(logs.contains(CRASH_MESSAGE, 'error')).toBe(false)
    })
  })
})

const RESETTLE_MESSAGE = 'reloaded mid-capture'

/** A browser whose pages navigate underneath the caller mid-preparation. */
function browserThatReloads(reloadsPerPage: number): {
  fake: FakeBrowser
  browser: Browser
} {
  const fake = createFakeBrowser((page) => {
    let reloads = 0
    page.onEvaluate = () => {
      if (reloads >= reloadsPerPage) return
      reloads++
      page.emit('framenavigated', page.mainFrame)
    }
  })

  return {
    fake,
    browser: new Browser('http://ha.test', 'token', {
      launchBrowser: async () => fake.browser,
    }),
  }
}

const NAVIGATE = {
  pagePath: '/lovelace/0',
  viewport: { width: 800, height: 480 },
  zoom: 1.5,
}

describe('Browser navigation when the dashboard reloads', () => {
  let logs: LogCapture

  beforeEach(async () => {
    logs = await captureLogs()
  })

  afterEach(async () => {
    await logs.stop()
  })

  it('prepares the replacement document again', async () => {
    const { browser } = browserThatReloads(1)

    await browser.navigatePage(NAVIGATE)

    expect(logs.contains(RESETTLE_MESSAGE)).toBe(true)
  })

  it('gives up after one extra pass when it keeps reloading', async () => {
    const { browser } = browserThatReloads(Number.MAX_SAFE_INTEGER)

    await browser.navigatePage(NAVIGATE)

    expect(
      logs.entries.filter((e) => e.message.includes(RESETTLE_MESSAGE)),
    ).toHaveLength(1)
  })

  it('prepares the page once when nothing navigates', async () => {
    const { browser } = browserThatReloads(0)

    await browser.navigatePage(NAVIGATE)

    expect(logs.contains(RESETTLE_MESSAGE)).toBe(false)
  })
})

describe('Browser extra wait', () => {
  it.each([
    [600000, 30000],
    [2000, 2000],
  ])('turns a requested %dms into a wait of %dms', async (extraWait, expected) => {
    const browser = new Browser('http://ha.test', 'token', { launchBrowser: async () => createFakeBrowser().browser })
    const realSetTimeout = globalThis.setTimeout
    const timer = spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void) => realSetTimeout(run, 0)) as unknown as typeof setTimeout)

    try {
      await browser.navigatePage({ pagePath: '/', targetUrl: 'http://page.test/', viewport: { width: 800, height: 480 }, extraWait })

      const delays = timer.mock.calls.map(([, delay]) => delay)
      expect(delays.at(-1)).toBe(expected)
    } finally {
      timer.mockRestore()
    }
  })
})

describe('Browser close time limits', () => {
  let logs: LogCapture

  beforeEach(async () => {
    logs = await captureLogs()
  })

  afterEach(async () => {
    await logs.stop()
  })

  const never = () => new Promise<void>(() => {})

  it('moves on from a page that will not close, and still closes the browser', async () => {
    const fake = createFakeBrowser((page) => {
      ;(page.page as unknown as { close: () => Promise<void> }).close = never
    })
    const browser = new Browser('http://ha.test', 'token', {
      launchBrowser: async () => fake.browser,
      closeTimeoutMs: 20,
    })
    await browser.triggerInit()

    await browser.cleanup()

    expect(fake.closeCount).toBe(1)
    expect(logs.contains('Page did not close within', 'warning')).toBe(true)
  })

  it('kills a browser that will not close', async () => {
    const fake = createFakeBrowser()
    const killed: string[] = []
    Object.assign(fake.browser, {
      close: never,
      process: () => ({ kill: (sig: string) => killed.push(sig) }),
    })
    const browser = new Browser('http://ha.test', 'token', {
      launchBrowser: async () => fake.browser,
      closeTimeoutMs: 20,
    })
    await browser.triggerInit()

    await browser.cleanup()

    expect(killed).toEqual(['SIGKILL'])
    expect(logs.contains('Browser did not close within', 'warning')).toBe(true)
    expect(logs.contains('Browser closed', 'info')).toBe(true)
  })

  it('logs nothing above info for a normal close', async () => {
    const fake = createFakeBrowser()
    const browser = new Browser('http://ha.test', 'token', {
      launchBrowser: async () => fake.browser,
      closeTimeoutMs: 20,
    })
    await browser.triggerInit()

    await browser.cleanup()

    expect(logs.messagesAt('warning')).toEqual([])
    expect(logs.messagesAt('error')).toEqual([])
  })

  it('launches no new browser after shutdown', async () => {
    const fake = createFakeBrowser()
    let launches = 0
    const browser = new Browser('http://ha.test', 'token', {
      launchBrowser: async () => {
        launches++
        return fake.browser
      },
    })
    await browser.triggerInit()

    await browser.shutdown()

    await expect(browser.triggerInit()).rejects.toThrow(/shutting down/)
    expect(launches).toBe(1)
    expect(fake.closeCount).toBe(1)
  })
})

// A card that waits forever on a forecast leaves its reason only in the page
// console, so debug logging must carry it (core#6777).
describe('Browser page console', () => {
  let logs: LogCapture

  beforeEach(async () => {
    logs = await captureLogs('debug')
  })

  afterEach(async () => {
    await logs.stop()
  })

  it('logs page console lines at debug level', async () => {
    const fake = createFakeBrowser()
    const browser = new Browser('http://ha.test', 'token', {
      launchBrowser: async () => fake.browser,
    })
    await browser.navigatePage(NAVIGATE)

    fake.pages[0]!.emit('console', {
      type: () => 'debug',
      text: () => 'Subscribed to hourly forecast',
    })

    expect(logs.contains('DEB Subscribed to hourly forecast', 'debug')).toBe(
      true,
    )
  })
})
