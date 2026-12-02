// 84 – Noise suppression visual indicator (29 Nov)
// Verifies the mic-button badge that shows NS loading/active state,
// and that the TenetNoiseSuppression.onStateChange API exists.
//
// Tests 2–3 toggle the noise_suppression_enabled setting via the
// admin API so both the on and off states are tested in one run.
// The original value is always restored in afterAll.

const { test, expect, request } = require('@playwright/test')
const h = require('./meet-helpers')
const jwt = require('jsonwebtoken')

const BASE_URL   = process.env.BASE_URL
const JWT_SECRET = process.env.JWT_SECRET
const ADMIN_EMAIL = process.env.HOST_EMAIL || 'anil@tenetnetworks.com'

/** Create an API-only request context authenticated as admin. */
async function adminApi () {
  const token = jwt.sign(
    { email: ADMIN_EMAIL, displayName: 'Test Admin', isAdmin: true },
    JWT_SECRET, { expiresIn: '10m' }
  )
  return request.newContext({
    baseURL: BASE_URL,
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: { cookie: 'meet_token=' + token }
  })
}

/** Set noise_suppression_enabled on the server via admin API. */
async function setNS (enabled) {
  const api = await adminApi()
  try {
    const res = await api.post('/api/system/settings', {
      data: { noise_suppression_enabled: enabled ? 'true' : 'false' }
    })
    expect(res.status(), 'settings update should succeed').toBe(204)
  } finally { await api.dispose() }
}

/** Read current NS state from the public config endpoint. */
async function getNS () {
  const api = await request.newContext({
    baseURL: BASE_URL, ignoreHTTPSErrors: true
  })
  try {
    const res = await api.get('/api/meeting-config')
    const cfg = await res.json()
    return !!(cfg && cfg.noise_suppression)
  } catch { return false }
  finally { await api.dispose() }
}

/** Cancel + close a meeting created by createMeeting. */
async function cleanup (m) {
  if (!m) return
  try { await m.api.request.post(`${BASE_URL}/api/meetings/${m.meetingId}/cancel`).catch(() => {}) }
  catch {}
  try { await m.api.close().catch(() => {}) }
  catch {}
}

test.describe.serial('84 – noise suppression indicator', () => {
  let originalNS = null

  test.beforeAll(async () => {
    originalNS = await getNS()
  })

  test.afterAll(async () => {
    // Always restore original setting
    if (originalNS !== null) await setNS(originalNS)
  })

  test('TenetNoiseSuppression module exposes onStateChange', async () => {
    const browser = await h.launch()
    const m = await h.createMeeting(browser, 'ns84api')
    const host = await h.joinAsHost(m.meetingId)
    try {
      const hasMethod = await host.page.evaluate(() =>
        typeof TenetNoiseSuppression !== 'undefined' &&
        typeof TenetNoiseSuppression.onStateChange === 'function'
      )
      expect(hasMethod).toBe(true)
    } finally {
      await host.browser.close()
      await cleanup(m)
    }
  })

  test('badge turns green when NS is active', async () => {
    test.setTimeout(90000)
    await setNS(true)

    const browser = await h.launch()
    const m = await h.createMeeting(browser, 'ns84on')
    const host = await h.joinAsHost(m.meetingId)
    try {
      const badge = host.page.locator('#ns-badge')

      // Wait for badge to appear (loading = grey)
      await badge.waitFor({ state: 'visible', timeout: 15000 })

      // Poll until it turns green (WASM model loaded)
      await expect(badge).toHaveCSS(
        'background-color', 'rgb(34, 197, 94)',  // #22c55e
        { timeout: 60000 }
      )

      await expect(badge).toHaveAttribute(
        'title', 'Noise suppression active'
      )
    } finally {
      await host.browser.close()
      await cleanup(m)
    }
  })

  test('no badge when NS is disabled', async () => {
    // Turn NS off via admin API
    await setNS(false)

    const browser = await h.launch()
    const m = await h.createMeeting(browser, 'ns84off')
    const host = await h.joinAsHost(m.meetingId)
    try {
      // Give the page time to settle past the NS init window
      await host.page.waitForTimeout(3000)

      // Badge element should not exist at all
      const badge = await host.page.$('#ns-badge')
      expect(badge).toBeNull()
    } finally {
      await host.browser.close()
      await cleanup(m)
    }
  })

  test('isActive returns true when NS is running', async () => {
    test.setTimeout(90000)
    // Restore NS for this test
    await setNS(true)

    const browser = await h.launch()
    const m = await h.createMeeting(browser, 'ns84chk')
    const host = await h.joinAsHost(m.meetingId)
    try {
      const badge = host.page.locator('#ns-badge')
      await badge.waitFor({ state: 'visible', timeout: 15000 })
      await expect(badge).toHaveCSS(
        'background-color', 'rgb(34, 197, 94)',
        { timeout: 60000 }
      )

      const active = await host.page.evaluate(
        () => TenetNoiseSuppression.isActive()
      )
      expect(active).toBe(true)
    } finally {
      await host.browser.close()
      await cleanup(m)
    }
  })
})
