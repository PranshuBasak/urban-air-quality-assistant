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
  await page.getByRole('button', { name: 'Can I exercise outside?' }).click()
  await expect(page.getByRole('log')).toContainText('30 outdoor minutes avoided')
  await page.reload()
  await expect(page.getByLabel('Choose a city')).toHaveValue('kolkata')
  await expect(page.getByLabel('One-way distance (km)')).toHaveValue('12')
})

test('opt-in coordinates are rounded and station identity is displayed', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 28.613999, longitude: 77.209020, accuracy: 250 })
  await page.route('**/api/air-quality/nearby', async (route) => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ lat: 28.61, lon: 77.21 })
    await route.fulfill({ json: { ...sampleAir, sample: false, label: 'Near you', station: {
      name: 'Delhi test station', distance: 3.1, aqi: 168,
      time: '2026-11-28T08:00:00Z', pm25: 168, pm10: 132,
      attributions: [{ name: 'Local agency', url: 'https://example.org/' }],
    } } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByText('Station reading')).toBeVisible()
  await expect(page.getByText('Delhi test station')).toBeVisible()
  await expect(page.getByText('Local agency')).toBeVisible()
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  expect(stored).not.toMatch(/28\.61|77\.21/)
  await page.getByLabel('Choose a city').selectOption('delhi')
  await expect(page.getByLabel('Choose a city')).toHaveValue('delhi')
  await expect(page.getByText('Near you', { exact: true }).last()).toHaveCount(0)
})

test('phone layout, offline reload, and recovery preserve the distinction from live data', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  await expect(page.getByRole('button', { name: 'Install app' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Sample day', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Use my location' })).toBeDisabled()
  await page.getByRole('button', { name: 'Does a HEPA filter help?' }).click()
  await expect(page.getByRole('log')).toContainText('HEPA')
  const cached = await page.evaluate(async () => {
    const requests = await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))
    return requests.flat().map(({ url }) => new URL(url).pathname)
  })
  expect(cached.some((url) => url.startsWith('/api/'))).toBe(false)
  await context.setOffline(false)
  await expect(page.getByText('Sample day', { exact: true })).toHaveCount(0)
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
