import type { Air, Attribution, Point, Station } from './domain.ts'

type ProviderOptions = { token?: string; now?: number; fetcher?: typeof fetch }
type Json = Record<string, unknown>
const maxDistance = 50
const maxAge = 3 * 60 * 60 * 1000
const earthRadius = 6371
const inRadians = (n: number) => n * Math.PI / 180
const wrapLongitude = (n: number) => ((n + 540) % 360) - 180
const object = (value: unknown): Json => (typeof value === 'object' && value !== null ? value as Json : {})
const finite = (value: unknown): number | null => {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}
const positive = (value: unknown) => {
  const number = finite(value)
  return number !== null && number >= 0 ? number : null
}
const index = (value: unknown) => {
  const number = positive(value)
  return number === null ? null : Math.round(number)
}

export function roundLocation(value: unknown): Point | null {
  const { lat, lon } = object(value)
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)
    || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat: Number(lat.toFixed(2)), lon: Number(lon.toFixed(2)) }
}

function distance(from: Point, to: Point) {
  const dLat = inRadians(to.lat - from.lat)
  const dLon = inRadians(wrapLongitude(to.lon - from.lon))
  const chord = Math.sin(dLat / 2) ** 2
    + Math.cos(inRadians(from.lat)) * Math.cos(inRadians(to.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * earthRadius * Math.asin(Math.sqrt(Math.min(1, chord)))
}

export function rankStations(point: Point, rows: unknown[]) {
  const candidates = new Map<number, { uid: number; distance: number }>()
  for (const row of rows) {
    const { uid, lat, lon } = object(row)
    const id = finite(uid)
    const latitude = finite(lat)
    const longitude = finite(lon)
    if (id === null || !Number.isSafeInteger(id) || id <= 0 || latitude === null || longitude === null
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue
    const km = distance(point, { lat: latitude, lon: longitude })
    if (km > maxDistance) continue
    const seen = candidates.get(id)
    if (!seen || km < seen.distance) candidates.set(id, { uid: id, distance: km })
  }
  return [...candidates.values()].sort((a, b) => a.distance - b.distance || a.uid - b.uid)
}

function boxes({ lat, lon }: Point) {
  const latitudeDelta = maxDistance / earthRadius * 180 / Math.PI
  const north = Math.min(90, lat + latitudeDelta)
  const south = Math.max(-90, lat - latitudeDelta)
  const reachesPole = north === 90 || south === -90
  const longitudeDelta = reachesPole ? 180 : Math.asin(Math.sin(maxDistance / earthRadius)
    / Math.cos(inRadians(lat))) * 180 / Math.PI
  const west = lon - longitudeDelta
  const east = lon + longitudeDelta
  const intervals = reachesPole ? [[-180, 180]]
    : west < -180 ? [[west + 360, 180], [-180, east]]
      : east > 180 ? [[west, 180], [-180, east - 360]] : [[west, east]]
  return intervals.map(([left, right]) => [north, left, south, right].map((n) => n.toFixed(5)).join(','))
}

function safeUrl(value: unknown) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

function isoTime(epoch: unknown) {
  if (typeof epoch !== 'number') return null
  const time = new Date(epoch * 1000)
  return Number.isFinite(time.getTime()) ? time.toISOString() : null
}

async function getJson(url: URL, fetcher: typeof fetch, signal: AbortSignal) {
  const response = await fetcher(url, { signal, cache: 'no-store', redirect: 'error' })
  if (!response.ok) return {}
  return object(await response.json())
}

function waqiUrl(path: string, key: string) {
  const url = new URL(path, 'https://api.waqi.info')
  url.searchParams.set('token', key)
  return url
}

async function getStation(point: Point, key: string, now: number, fetcher: typeof fetch): Promise<Station | null> {
  const deadline = AbortSignal.timeout(6500)
  const results = await Promise.all(boxes(point).map(async (box) => {
    const url = waqiUrl('/v2/map/bounds/', key)
    url.searchParams.set('latlng', box)
    const payload = await getJson(url, fetcher, deadline).catch(() => ({} as Json))
    return payload.status === 'ok' && Array.isArray(payload.data) ? payload.data : []
  }))
  const candidates = rankStations(point, results.flat()).slice(0, 3)
  for (const candidate of candidates) {
    if (deadline.aborted) break
    const payload = await getJson(waqiUrl(`/feed/@${candidate.uid}/`, key), fetcher, deadline)
      .catch(() => ({} as Json))
    if (payload.status !== 'ok') continue
    const data = object(payload.data)
    const { iso } = object(data.time)
    const timestamp = typeof iso === 'string' ? Date.parse(iso) : NaN
    const aqi = index(data.aqi)
    const city = object(data.city)
    if (aqi === null || typeof city.name !== 'string' || !city.name.trim()
      || !Number.isFinite(timestamp) || now - timestamp > maxAge || timestamp - now > 10 * 60 * 1000) continue
    const attributions: Attribution[] = [
      { name: 'World Air Quality Index Project', url: 'https://waqi.info/' },
    ]
    if (Array.isArray(data.attributions)) {
      for (const item of data.attributions) {
        const link = object(item)
        if (typeof link.name !== 'string' || !link.name.trim()) continue
        if (attributions.some(({ name }) => name.toLowerCase() === String(link.name).toLowerCase())) continue
        attributions.push({ name: link.name, url: safeUrl(link.url) })
      }
    }
    const pollutants = object(data.iaqi)
    return {
      aqi, distance: candidate.distance, name: city.name, time: new Date(timestamp).toISOString(),
      pm25: index(object(pollutants.pm25).v), pm10: index(object(pollutants.pm10).v), url: safeUrl(city.url),
      dominant: typeof data.dominentpol === 'string' ? data.dominentpol : null, attributions,
    }
  }
  return null
}

async function getModel(point: Point, now: number, fetcher: typeof fetch) {
  const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality')
  url.search = new URLSearchParams({
    latitude: String(point.lat), longitude: String(point.lon), timezone: 'auto', timeformat: 'unixtime',
    current: 'us_aqi,pm2_5,pm10', hourly: 'us_aqi', forecast_days: '2',
  }).toString()
  const response = await getJson(url, fetcher, AbortSignal.timeout(5000))
  const current = object(response.current)
  const hourly = object(response.hourly)
  const modelAqi = index(current.us_aqi)
  const time = isoTime(current.time)
  const model = modelAqi === null || !time || Math.abs(now - Date.parse(time)) > maxAge ? null : {
    aqi: modelAqi, pm25: positive(current.pm2_5), pm10: positive(current.pm10), time,
  }
  const forecast: Air['forecast'] = []
  const future = now + 12 * 60 * 60 * 1000
  if (Array.isArray(hourly.time) && Array.isArray(hourly.us_aqi)) {
    hourly.time.forEach((tick, i) => {
      const time = isoTime(tick)
      const aqi = index((hourly.us_aqi as unknown[])[i])
      if (time && aqi !== null && tick * 1000 >= now && tick * 1000 <= future) forecast.push({ time, aqi })
    })
  }
  let timezone = 'UTC'
  if (typeof response.timezone === 'string') {
    try {
      new Intl.DateTimeFormat('en', { timeZone: response.timezone })
      timezone = response.timezone
    } catch { /* UTC is the display fallback. */ }
  }
  return { model, forecast, timezone }
}

export async function getAirQuality(point: Point, label: string, options: ProviderOptions = {}): Promise<Air> {
  const { token = process.env.WAQI_TOKEN, fetcher = fetch, now = Date.now() } = options
  const [station, model] = await Promise.all([
    token ? getStation(point, token, now, fetcher) : null,
    getModel(point, now, fetcher).catch(() => null),
  ])
  return { label, station, model: model?.model ?? null, forecast: model?.forecast ?? [], timezone: model?.timezone
    ?? (label === 'Near you' ? 'UTC' : 'Asia/Kolkata') }
}

export const airHeaders = { 'Cache-Control': 'private, no-store, max-age=0' }
