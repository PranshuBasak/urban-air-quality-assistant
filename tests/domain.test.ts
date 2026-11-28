import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readModelFeed, readStationFeed } from '../src/air-provider-data.server.ts'
import { aqiBand, defaultProfile, parseProfile, sampleAir } from '../src/domain.ts'
import { makePlan, reply } from '../src/routine.ts'
import { getAirQuality, rankStations, roundLocation } from '../src/air.server.ts'

await test('US AQI category boundaries include hazardous values above 300', () => {
  const edges = [0, 50, 51, 100, 101, 150, 151, 200, 201, 300, 301, 501]
  assert.deepEqual(edges.map((n) => aqiBand(n).level), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
})

await test('severe smog moves exercise indoors and accounts for a replaced return drive', () => {
  const plan = makePlan({ ...defaultProfile, commuteKm: 7.5 }, sampleAir)
  assert.equal(plan.exercise.title, 'Move outdoor exercise indoors')
  assert.match(plan.exercise.impact, /30 outdoor minutes/)
  assert.match(plan.commute.impact, /15 private-car km/)
})

await test('the sensitive setting changes the recommendation at AQI 120', () => {
  const forecast = sampleAir.forecast.map((hour) => ({ ...hour, aqi: 120 }))
  const air = { ...sampleAir, forecast, station: null, model: { aqi: 120, pm25: null, pm10: null, time: null } }
  assert.equal(makePlan({ ...defaultProfile, sensitive: false }, air).exercise.title, 'Use the lower-AQI window')
  assert.equal(makePlan({ ...defaultProfile, sensitive: true }, air).exercise.title, 'Move outdoor exercise indoors')
})

await test('unhealthy current AQI is enough to move exercise indoors when a forecast is missing', () => {
  const model = { aqi: 155, pm25: null, pm10: null, time: null }
  const air = { ...sampleAir, station: null, model, forecast: [] }
  assert.equal(makePlan({ ...defaultProfile, sensitive: false }, air).exercise.title, 'Move outdoor exercise indoors')
  assert.equal(makePlan(defaultProfile, { ...air, model: { ...model, aqi: 110 } }).exercise.title, 'Move outdoor exercise indoors')
})

await test('preferences reject malformed stored values and the guide handles unknown topics', () => {
  assert.equal(parseProfile({ commuteKm: -1, sensitive: 'true' }).commuteKm, defaultProfile.commuteKm)
  assert.match(reply('Explain black holes', defaultProfile, null), /Try asking/)
  assert.match(reply('Does a HEPA filter help?', defaultProfile, sampleAir), /HEPA/)
})

await test('coordinates are validated and station candidates sorted geographically', () => {
  assert.deepEqual(roundLocation({ lat: 28.614, lon: 77.217 }), { lat: 28.61, lon: 77.22 })
  assert.equal(roundLocation({ lat: 91, lon: 0 }), null)
  const rows = [{ uid: 7, lat: 28.65, lon: 77.21 }, { uid: 3, lat: 28.62, lon: 77.21 },
    { uid: 4, lat: 32.6, lon: 77.21 }, { uid: 'bad', lat: 28.61, lon: 77.21 }]
  assert.deepEqual(rankStations({ lat: 28.61, lon: 77.21 }, rows).map((row) => row.uid), [3, 7])
  assert.equal(rankStations({ lat: 0, lon: 179.95 }, [{ uid: 6, lat: 0, lon: -179.95 }])[0]?.uid, 6)
})

await test('the provider skips stale data and keeps station sub-indices apart from model concentrations', async () => {
  const now = Date.parse('2026-11-28T09:00:00Z')
  const calls: string[] = []
  const air = await getAirQuality({ lat: 28.61, lon: 77.21 }, 'Test', {
    token: 'fixture-key', now,
    fetcher: (input) => {
      const url = new URL(input instanceof Request ? input.url : input)
      calls.push(url.pathname)
      if (url.hostname.startsWith('air-quality-api.')) return Promise.resolve(Response.json({
        timezone: 'Asia/Kolkata',
        current: { us_aqi: 104, pm2_5: 39, pm10: 61, time: 1795856400 },
        hourly: { time: [], us_aqi: [] },
      }))
      if (url.pathname.includes('map/bounds')) return Promise.resolve(Response.json({ status: 'ok', data: [
        { uid: 1, lat: 28.62, lon: 77.21 }, { uid: 2, lat: 28.65, lon: 77.21 },
      ] }))
      const time = url.pathname.includes('@1') ? '2026-11-28T04:00:00Z' : '2026-11-28T08:00:00Z'
      return Promise.resolve(Response.json({ status: 'ok', data: {
        aqi: 165, time: { iso: time }, city: { name: 'Test station' }, iaqi: { pm25: { v: 160 } },
        attributions: [{ name: 'Local agency', url: 'https://example.org' }],
      } }))
    },
  })
  assert.equal(air.station?.aqi, 165)
  assert.equal(air.station.pm25, 160)
  assert.equal(air.model?.pm25, 39)
  assert.ok(calls.includes('/feed/@2/'))
})

await test('provider outage yields an empty result without leaking upstream errors', async () => {
  const air = await getAirQuality({ lat: 28.61, lon: 77.21 }, 'Test', {
    token: 'fixture-key', fetcher: () => Promise.reject(new Error('upstream unavailable')),
  })
  assert.equal(air.station, null)
  assert.equal(air.model, null)
  assert.deepEqual(air.forecast, [])
})

await test('station feed decoding preserves source names and rejects unsafe links', () => {
  const time = '2026-11-28T08:00:00Z'
  const station = readStationFeed({ status: 'ok', data: {
    aqi: '0',
    city: { name: 'Test station', url: 'javascript:alert(0)' },
    time: { iso: time },
    iaqi: { pm25: { v: '-' }, pm10: { v: 0 } },
    attributions: [
      { name: 'world air quality index project' },
      { name: 'Local agency', url: 'https://example.test/source' },
    ],
  } }, 0, Date.parse(time))
  assert.ok(station)
  assert.equal(station.aqi, 0)
  assert.equal(station.pm25, null)
  assert.equal(station.pm10, 0)
  assert.equal(station.url, null)
  assert.deepEqual(station.attributions.map(({ name }) => name), ['World Air Quality Index Project', 'Local agency'])
})

await test('model feed decoding keeps valid forecast pairs when current data is stale', () => {
  const now = Date.parse('2026-11-28T08:00:00Z')
  const epoch = now / 1000
  const result = readModelFeed({
    timezone: 'Missing/Timezone',
    current: { us_aqi: 50, time: epoch - 4 * 3600 },
    hourly: { time: [epoch - 1, epoch, epoch + 3600, epoch + 7200], us_aqi: [80, 0, '-'] },
  }, now)
  assert.deepEqual(result, {
    timezone: 'UTC',
    model: null,
    forecast: [{ time: new Date(now).toISOString(), aqi: 0 }],
  })
})
