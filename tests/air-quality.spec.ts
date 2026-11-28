import { expect, test } from '@playwright/test'

test('city lookup shows a recent station, then uses the model outside its coverage', async ({ page }) => {
  const cityReading = page.waitForResponse('**/api/air-quality?city=delhi')
  await page.goto('/')
  const response = await cityReading
  expect(response.ok()).toBe(true)
  expect(response.headers()['cache-control']).toContain('no-store')
  const reading = page.getByRole('article', { name: 'Air right now' })
  await expect(reading).toContainText('Delhi test monitor')
  await expect(reading).toContainText('168 US AQI')
  await expect(reading).toContainText('160 sub-index')
  await expect(reading).toContainText('Fixture monitoring agency')
  await expect(reading).not.toContainText('Older Delhi monitor')

  await page.getByLabel('Choose a city').selectOption('kolkata')
  await expect(reading).toContainText('Kolkata')
  await expect(reading).toContainText('Model estimate')
  await expect(reading).toContainText('112 US AQI')
  await expect(reading).toContainText('43 µg/m³')
  await page.getByText('View forecast table').click()
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(13)
})

test('an unavailable city offers retry and an explicitly labeled sample day', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Choose a city').selectOption('mumbai')
  const reading = page.getByRole('article', { name: 'Air right now' })
  await expect(reading).toContainText('No current reading')
  await expect(page.getByText('The hourly forecast is unavailable right now.')).toBeVisible()

  const retryResponse = page.waitForResponse('**/api/air-quality?city=mumbai')
  await reading.getByRole('button', { name: 'Retry' }).click()
  expect((await retryResponse).ok()).toBe(true)
  await expect(reading).toContainText('No current reading')
  await page.getByRole('button', { name: 'Try a sample smog day' }).click()
  await expect(reading).toContainText('Sample day')
  await expect(reading).toContainText('312 US AQI')
  await expect(page.getByRole('heading', { name: 'Move outdoor exercise indoors' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to live readings' }).click()
  await expect(reading).toContainText('Mumbai')
  await expect(reading).toContainText('No current reading')
})

test('a malformed air-quality response can be retried without breaking the dashboard', async ({ page }) => {
  await page.route('**/api/air-quality?city=delhi', (route) => route.fulfill({
    json: { label: 'New Delhi', station: { aqi: 168 }, forecast: {} },
  }), { times: 1 })
  await page.goto('/')
  const reading = page.getByRole('article', { name: 'Air right now' })
  await expect(reading).toContainText('No current reading')
  await reading.getByRole('button', { name: 'Retry' }).click()
  await expect(reading).toContainText('Delhi test monitor')
})

test('air-quality endpoints reject unsupported input and protect responses from caching', async ({ request }) => {
  const invalidCity = await request.get('/api/air-quality?city=unsupported')
  expect(invalidCity.status()).toBe(400)
  expect(invalidCity.headers()['cache-control']).toContain('no-store')

  const invalidPoint = await request.post('/api/air-quality/nearby', { data: { lat: 91, lon: 77.21 } })
  expect(invalidPoint.status()).toBe(400)
  expect(invalidPoint.headers()['cache-control']).toContain('no-store')

  const crossSite = await request.post('/api/air-quality/nearby', {
    data: { lat: 28.61, lon: 77.21 },
    headers: { 'sec-fetch-site': 'cross-site' },
  })
  expect(crossSite.status()).toBe(403)
  expect(crossSite.headers()['cache-control']).toContain('no-store')
})
