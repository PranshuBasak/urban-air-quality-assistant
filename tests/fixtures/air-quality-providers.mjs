const originalFetch = globalThis.fetch
const mumbaiLatitude = 19.08
const stations = [
  { uid: 202, lat: 28.64, lon: 77.21 },
  { uid: 101, lat: 28.62, lon: 77.21 },
]

// Only external providers are substituted. The browser still calls the built app's routes.
globalThis.fetch = async function fetchWithProviderFixtures(input, options) {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.hostname === 'api.waqi.info') return waqiResponse(url)
  if (url.hostname === 'air-quality-api.open-meteo.com') return modelResponse(url)
  return originalFetch(input, options)
}

function waqiResponse(url) {
  if (url.searchParams.get('token') !== 'playwright-fixture') {
    return new Response(null, { status: 401 })
  }
  if (url.pathname === '/v2/map/bounds/') {
    const [north, west, south, east] = url.searchParams.get('latlng').split(',').map(Number)
    if (south < mumbaiLatitude && north > mumbaiLatitude) return new Response(null, { status: 503 })
    const matches = stations.filter(({ lat, lon }) => lat >= south && lat <= north && lon >= west && lon <= east)
    return Response.json({ status: 'ok', data: matches })
  }
  if (url.pathname === '/feed/@101/') {
    return stationResponse('Older Delhi monitor', 62, 4 * 60)
  }
  if (url.pathname === '/feed/@202/') {
    return stationResponse('Delhi test monitor', 168, 30)
  }
  return new Response(null, { status: 404 })
}

function stationResponse(name, aqi, minutesAgo) {
  return Response.json({
    status: 'ok',
    data: {
      aqi,
      city: { name, url: 'https://example.test/station' },
      time: { iso: new Date(Date.now() - minutesAgo * 60_000).toISOString() },
      iaqi: { pm25: { v: 160 }, pm10: { v: 110 } },
      attributions: [{ name: 'Fixture monitoring agency', url: 'https://example.test/agency' }],
    },
  })
}

function modelResponse(url) {
  if (url.pathname !== '/v1/air-quality') return new Response(null, { status: 404 })
  if (Number(url.searchParams.get('latitude')) === mumbaiLatitude) return new Response(null, { status: 503 })

  const now = Math.floor(Date.now() / 1000)
  return Response.json({
    timezone: 'Asia/Kolkata',
    current: { us_aqi: 112, pm2_5: 42.5, pm10: 65, time: now - 900 },
    hourly: {
      time: Array.from({ length: 12 }, (_, i) => now + 300 + i * 3600),
      us_aqi: [136, 134, 131, 129, 125, 121, 118, 116, 112, 110, 106, 104],
    },
  })
}
