import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aqiBand, defaultProfile, makePlan, parseProfile, reply, sampleAir } from '../src/domain.ts'
import { getAirQuality, rankStations, roundLocation } from '../src/air.server.ts'

test('US AQI category boundaries include hazardous values above 300', () => {
  const edges = [0, 50, 51, 100, 101, 150, 151, 200, 201, 300, 301, 501]
  assert.deepEqual(edges.map((n) => aqiBand(n).level), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
})

test('severe smog moves exercise indoors and accounts for a replaced return drive', () => {
  const plan = makePlan({ ...defaultProfile, commuteKm: 7.5 }, sampleAir)
  assert.equal(plan[1].title, 'Move outdoor exercise indoors')
  assert.match(plan[1].impact, /30 outdoor minutes/)
  assert.match(plan[0].impact, /15 private-car km/)
})

test('the sensitive setting changes the recommendation at AQI 120', () => {
  const forecast = sampleAir.forecast.map((hour) => ({ ...hour, aqi: 120 }))
  const air = { ...sampleAir, forecast, station: null, model: { aqi: 120, pm25: null, pm10: null, time: null } }
  assert.equal(makePlan({ ...defaultProfile, sensitive: false }, air)[1].title, 'Use the lower-AQI window')
  assert.equal(makePlan({ ...defaultProfile, sensitive: true }, air)[1].title, 'Move outdoor exercise indoors')
})

test('unhealthy current AQI is enough to move exercise indoors when a forecast is missing', () => {
  const model = { aqi: 155, pm25: null, pm10: null, time: null }
  const air = { ...sampleAir, station: null, model, forecast: [] }
  assert.equal(makePlan({ ...defaultProfile, sensitive: false }, air)[1].title, 'Move outdoor exercise indoors')
  assert.equal(makePlan(defaultProfile, { ...air, model: { ...model, aqi: 110 } })[1].title, 'Move outdoor exercise indoors')
})

test('preferences reject malformed stored values and the guide handles unknown topics', () => {
  assert.equal(parseProfile({ commuteKm: -1, sensitive: 'true' }).commuteKm, defaultProfile.commuteKm)
  assert.match(reply('Explain black holes', defaultProfile, null), /Try asking/)
  assert.match(reply('Does a HEPA filter help?', defaultProfile, sampleAir), /HEPA/)
})

test('coordinates are validated and station candidates sorted geographically', () => {
  assert.deepEqual(roundLocation({ lat: 28.614, lon: 77.217 }), { lat: 28.61, lon: 77.22 })
  assert.equal(roundLocation({ lat: 91, lon: 0 }), null)
  const rows = [{ uid: 7, lat: 28.65, lon: 77.21 }, { uid: 3, lat: 28.62, lon: 77.21 },
    { uid: 4, lat: 32.6, lon: 77.21 }, { uid: 'bad', lat: 28.61, lon: 77.21 }]
  assert.deepEqual(rankStations({ lat: 28.61, lon: 77.21 }, rows).map((row) => row.uid), [3, 7])
  assert.equal(rankStations({ lat: 0, lon: 179.95 }, [{ uid: 6, lat: 0, lon: -179.95 }])[0]?.uid, 6)
})

test('the provider skips stale data and keeps station sub-indices apart from model concentrations', async () => {
  const now = Date.parse('2026-11-28T09:00:00Z')
  const calls: string[] = []
  const air = await getAirQuality({ lat: 28.61, lon: 77.21 }, 'Test', {
    token: 'fixture-key', now,
    fetcher: async (input) => {
      const url = new URL(String(input))
      calls.push(url.pathname)
      if (url.hostname.startsWith('air-quality-api.')) return Response.json({
        timezone: 'Asia/Kolkata',
        current: { us_aqi: 104, pm2_5: 39, pm10: 61, time: 1795856400 },
        hourly: { time: [], us_aqi: [] },
      })
      if (url.pathname.includes('map/bounds')) return Response.json({ status: 'ok', data: [
        { uid: 1, lat: 28.62, lon: 77.21 }, { uid: 2, lat: 28.65, lon: 77.21 },
      ] })
      const time = url.pathname.includes('@1') ? '2026-11-28T04:00:00Z' : '2026-11-28T08:00:00Z'
      return Response.json({ status: 'ok', data: {
        aqi: 165, time: { iso: time }, city: { name: 'Test station' }, iaqi: { pm25: { v: 160 } },
        attributions: [{ name: 'Local agency', url: 'https://example.org' }],
      } })
    },
  })
  assert.equal(air.station?.aqi, 165)
  assert.equal(air.station?.pm25, 160)
  assert.equal(air.model?.pm25, 39)
  assert.ok(calls.includes('/feed/@2/'))
})

test('provider outage yields an empty result without leaking upstream errors', async () => {
  const air = await getAirQuality({ lat: 28.61, lon: 77.21 }, 'Test', {
    token: 'fixture-key', fetcher: async () => { throw new Error('upstream unavailable') },
  })
  assert.equal(air.station, null)
  assert.equal(air.model, null)
  assert.deepEqual(air.forecast, [])
})
