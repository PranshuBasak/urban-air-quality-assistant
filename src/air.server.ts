import { asRecord, finiteNumber, readModelFeed, readStationFeed } from './air-provider-data.server.ts'
import type { ProviderPayload } from './air-provider-data.server.ts'
import type { Air, Point, Station } from './domain.ts'

type ProviderOptions = { token?: string; now?: number; fetcher?: typeof fetch }
const stationRadiusKm = 50
const earthRadiusKm = 6371
const inRadians = (n: number) => n * Math.PI / 180
const wrapLongitude = (n: number) => ((n + 540) % 360) - 180

export function roundLocation(value: unknown): Point | null {
  const { lat, lon } = asRecord(value)
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)
    || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat: Number(lat.toFixed(2)), lon: Number(lon.toFixed(2)) }
}

function distanceKm(from: Point, to: Point) {
  const dLat = inRadians(to.lat - from.lat)
  const dLon = inRadians(wrapLongitude(to.lon - from.lon))
  const chord = Math.sin(dLat / 2) ** 2
    + Math.cos(inRadians(from.lat)) * Math.cos(inRadians(to.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(Math.min(1, chord)))
}

export function rankStations(point: Point, rows: unknown[]) {
  const candidates = new Map<number, { uid: number; distance: number }>()
  for (const row of rows) {
    const { uid, lat, lon } = asRecord(row)
    const id = finiteNumber(uid)
    const latitude = finiteNumber(lat)
    const longitude = finiteNumber(lon)
    if (id === null || !Number.isSafeInteger(id) || id <= 0 || latitude === null || longitude === null
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue
    const km = distanceKm(point, { lat: latitude, lon: longitude })
    if (km > stationRadiusKm) continue
    const seen = candidates.get(id)
    if (!seen || km < seen.distance) candidates.set(id, { uid: id, distance: km })
  }
  return [...candidates.values()].sort((a, b) => a.distance - b.distance || a.uid - b.uid)
}

function stationSearchBounds({ lat, lon }: Point) {
  const latitudeDelta = stationRadiusKm / earthRadiusKm * 180 / Math.PI
  const north = Math.min(90, lat + latitudeDelta)
  const south = Math.max(-90, lat - latitudeDelta)
  const reachesPole = north === 90 || south === -90
  const longitudeDelta = reachesPole ? 180 : Math.asin(Math.sin(stationRadiusKm / earthRadiusKm)
    / Math.cos(inRadians(lat))) * 180 / Math.PI
  const west = lon - longitudeDelta
  const east = lon + longitudeDelta
  let intervals: [west: number, east: number][] = [[west, east]]
  // The bounds API expects each rectangle to stay within one side of the antimeridian.
  if (reachesPole) intervals = [[-180, 180]]
  else if (west < -180) intervals = [[west + 360, 180], [-180, east]]
  else if (east > 180) intervals = [[west, 180], [-180, east - 360]]
  return intervals.map(([left, right]) => [north, left, south, right].map((n) => n.toFixed(5)).join(','))
}

async function getJson(url: URL, fetcher: typeof fetch, signal: AbortSignal): Promise<ProviderPayload> {
  const response = await fetcher(url, { signal, cache: 'no-store', redirect: 'error' })
  if (!response.ok) return {}
  return asRecord(await response.json())
}

function waqiUrl(path: string, key: string) {
  const url = new URL(path, 'https://api.waqi.info')
  url.searchParams.set('token', key)
  return url
}

async function getStation(point: Point, key: string, now: number, fetcher: typeof fetch): Promise<Station | null> {
  const deadline = AbortSignal.timeout(6500)
  const results = await Promise.all(stationSearchBounds(point).map(async (box): Promise<unknown[]> => {
    const url = waqiUrl('/v2/map/bounds/', key)
    url.searchParams.set('latlng', box)
    const payload = await getJson(url, fetcher, deadline).catch((): ProviderPayload => ({}))
    if (payload.status !== 'ok' || !Array.isArray(payload.data)) return []
    const rows: unknown[] = payload.data
    return rows
  }))
  const candidates = rankStations(point, results.flat()).slice(0, 3)
  for (const candidate of candidates) {
    if (deadline.aborted) break
    const payload = await getJson(waqiUrl(`/feed/@${candidate.uid}/`, key), fetcher, deadline)
      .catch((): ProviderPayload => ({}))
    const station = readStationFeed(payload, candidate.distance, now)
    if (station) return station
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
  return readModelFeed(response, now)
}

export async function getAirQuality(point: Point, label: string, options: ProviderOptions = {}): Promise<Air> {
  const { token = process.env.WAQI_TOKEN, fetcher = fetch, now = Date.now() } = options
  const [station, model] = await Promise.all([
    token ? getStation(point, token, now, fetcher) : null,
    getModel(point, now, fetcher).catch(() => null),
  ])
  return {
    label,
    station,
    model: model?.model ?? null,
    forecast: model?.forecast ?? [],
    timezone: model?.timezone ?? (label === 'Near you' ? 'UTC' : 'Asia/Kolkata'),
  }
}

export const airHeaders = { 'Cache-Control': 'private, no-store, max-age=0' }
