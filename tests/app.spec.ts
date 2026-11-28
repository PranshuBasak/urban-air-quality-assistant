import assert from 'node:assert/strict'
import { expect, test } from '@playwright/test'
import { sampleAir } from '../src/domain'

test('keyboard entry, city changes, sample, household preferences, and the air-quality guide', async ({ page }) => {
  const cities = { delhi: 'New Delhi', kolkata: 'Kolkata' }
  await page.route('**/api/air-quality?*', async (route) => {
    const city = new URL(route.request().url()).searchParams.get('city')
    await route.fulfill({ json: { ...sampleAir, sample: false, label: cities[city as keyof typeof cities] } })
  })
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await page.getByLabel('Choose a city').selectOption('kolkata')
  await expect(page.getByText('Kolkata', { exact: true }).last()).toBeVisible()
  await page.getByRole('button', { name: 'Try a sample smog day' }).click()
  await expect(page.getByText('Sample day', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Move outdoor exercise indoors' })).toBeVisible()
  await page.getByText('View forecast table').click()
  await expect(page.getByRole('table')).toBeVisible()
  await page.getByLabel('One-way distance (km)').fill('12')
  await page.getByLabel('One-way distance (km)').blur()
  await expect(page.getByText(/24 private-car km/)).toBeVisible()
  await expect(page.getByRole('log')).toBeEmpty()
  await page.getByRole('button', { name: 'Can I exercise outside?' }).click()
  await expect(page.getByRole('log')).toContainText('30 outdoor minutes avoided')
  await page.reload()
  await expect(page.getByLabel('Choose a city')).toHaveValue('kolkata')
  await expect(page.getByLabel('One-way distance (km)')).toHaveValue('12')
})

test('opt-in coordinates are rounded and station identity is displayed', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 28.613999, longitude: 77.209020, accuracy: 250 })
  await page.goto('/')
  const nearbyResponse = page.waitForResponse('**/api/air-quality/nearby')
  await page.getByRole('button', { name: 'Use my location' }).click()
  const response = await nearbyResponse
  expect(response.ok()).toBe(true)
  expect(response.request().method()).toBe('POST')
  expect(response.request().postDataJSON()).toEqual({ lat: 28.61, lon: 77.21 })
  expect(response.headers()['cache-control']).toContain('no-store')
  const reading = page.getByRole('article', { name: 'Air right now' })
  await expect(reading).toContainText('Near you')
  await expect(reading).toContainText('Station reading')
  await expect(reading).toContainText('Delhi test monitor')
  await expect(reading).toContainText('Fixture monitoring agency')
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  expect(stored).not.toMatch(/28\.61|77\.21/)
  await page.getByLabel('Choose a city').selectOption('delhi')
  await expect(page.getByLabel('Choose a city')).toHaveValue('delhi')
  await expect(page.getByText('Near you', { exact: true }).last()).toHaveCount(0)
})

test('phone layout, offline reload, and recovery preserve the distinction from live data', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  await expect(page.getByRole('button', { name: 'Install app' })).toBeVisible()
  const reading = page.getByRole('article', { name: 'Air right now' })
  await expect(reading).toContainText('Delhi test monitor')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Sample day', { exact: true })).toBeVisible()
  await page.getByText('View forecast table').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await expect(page.getByRole('button', { name: 'Use my location' })).toBeDisabled()
  await page.getByRole('button', { name: 'Does a HEPA filter help?' }).click()
  await expect(page.getByRole('log')).toContainText('HEPA')
  const cached = await page.evaluate(async () => {
    const requests = await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))
    return requests.flat().map(({ url }) => new URL(url).pathname)
  })
  expect(cached.some((url) => url.startsWith('/api/'))).toBe(false)
  expect(cached).not.toContain('/air-shader.webp')
  await context.setOffline(false)
  await expect(page.getByText('Sample day', { exact: true })).toHaveCount(0)
  await expect(reading).toContainText('Delhi test monitor')
})

test('the PWA advertises a standalone install with usable icons', async ({ page, request }) => {
  await page.goto('/')
  const manifestLink = page.locator('link[rel="manifest"]')
  await expect(manifestLink).toHaveAttribute('href', '/manifest.webmanifest')
  const response = await request.get('/manifest.webmanifest')
  expect(response.ok()).toBe(true)
  const manifest: unknown = await response.json()
  expect(manifest).toMatchObject({ display: 'standalone', start_url: '/', scope: '/' })
  assert.ok(typeof manifest === 'object' && manifest !== null && 'icons' in manifest && Array.isArray(manifest.icons))
  const icons: unknown[] = manifest.icons
  expect(icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ purpose: 'any', sizes: '192x192' }),
    expect.objectContaining({ purpose: 'any', sizes: '512x512' }),
    expect.objectContaining({ purpose: 'maskable', sizes: '512x512' }),
  ]))
  for (const icon of icons) {
    assert.ok(typeof icon === 'object' && icon !== null && 'src' in icon && typeof icon.src === 'string')
    const resource = await request.get(icon.src)
    expect(resource.ok()).toBe(true)
    expect(resource.headers()['content-type']).toMatch(/^image\/png/)
  }
})

test('a rejected commute distance gives an accessible correction and keeps the saved distance', async ({ page }) => {
  await page.route('**/api/air-quality?*', (route) => route.fulfill({ json: { ...sampleAir, sample: false } }))
  await page.goto('/')
  const distance = page.getByLabel('One-way distance (km)')
  await distance.fill('201')
  await distance.press('Tab')
  await expect(distance).toHaveAttribute('aria-invalid', 'true')
  await expect(distance).toHaveAccessibleDescription('Enter a distance from 0 to 200 km.')
  await expect(page.getByText(/12 private-car km/)).toBeVisible()
  await distance.fill('7.5')
  await distance.press('Enter')
  await expect(distance).toBeFocused()
  await expect(distance).not.toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText(/15 private-car km/)).toBeVisible()
})

test('refresh keeps keyboard focus while air quality is loading', async ({ page }) => {
  let finishRefresh!: () => void
  const refreshResponse = new Promise<void>((resolve) => { finishRefresh = resolve })
  let requests = 0
  await page.route('**/api/air-quality?*', async (route) => {
    requests += 1
    if (requests > 1) await refreshResponse
    await route.fulfill({ json: { ...sampleAir, sample: false } })
  })
  await page.goto('/')
  const refresh = page.getByRole('button', { name: 'Refresh' })
  await refresh.focus()
  await refresh.press('Enter')
  try {
    const checking = page.getByRole('button', { name: 'Checking air quality…' })
    await expect(checking).toBeFocused()
    await expect(checking).toHaveAttribute('aria-disabled', 'true')
  } finally {
    finishRefresh()
  }
  await expect(refresh).toBeFocused()
})

test('denied geolocation leaves city selection usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition: (_success: unknown, error: (failure: { code: number }) => void) => error({ code: 1 }),
    } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByText('Location permission was declined.', { exact: false })).toBeVisible()
  await expect(page.getByLabel('Choose a city')).toBeEnabled()
})
