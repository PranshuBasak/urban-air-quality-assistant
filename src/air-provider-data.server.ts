import type { Air, Attribution, Station } from './domain.ts'

export type ProviderPayload = Record<string, unknown>
type ModelReading = Pick<Air, 'model' | 'forecast' | 'timezone'>

const maxReadingAgeMs = 3 * 60 * 60 * 1000
const stationClockToleranceMs = 10 * 60 * 1000
const forecastWindowMs = 12 * 60 * 60 * 1000

export function asRecord(value: unknown): ProviderPayload {
  return typeof value === 'object' && value !== null ? value as ProviderPayload : {}
}

export function finiteNumber(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
  const result = Number(value)
  return Number.isFinite(result) ? result : null
}

function nonnegativeNumber(value: unknown) {
  const number = finiteNumber(value)
  return number !== null && number >= 0 ? number : null
}

function readAqi(value: unknown) {
  const number = nonnegativeNumber(value)
  return number === null ? null : Math.round(number)
}

function sourceUrl(value: unknown) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

function readAttributions(value: unknown): Attribution[] {
  const sources: Attribution[] = [{ name: 'World Air Quality Index Project', url: 'https://waqi.info/' }]
  if (!Array.isArray(value)) return sources

  const names = new Set(sources.map(({ name }) => name.toLowerCase()))
  for (const item of value) {
    const { name, url } = asRecord(item)
    if (typeof name !== 'string' || !name.trim()) continue
    const normalizedName = name.toLowerCase()
    if (names.has(normalizedName)) continue
    names.add(normalizedName)
    sources.push({ name, url: sourceUrl(url) })
  }
  return sources
}

export function readStationFeed(payload: ProviderPayload, distance: number, now: number): Station | null {
  if (payload.status !== 'ok') return null

  const data = asRecord(payload.data)
  const { name, url } = asRecord(data.city)
  const { iso } = asRecord(data.time)
  const timestamp = typeof iso === 'string' ? Date.parse(iso) : NaN
  const age = now - timestamp
  const aqi = readAqi(data.aqi)
  if (aqi === null || typeof name !== 'string' || !name.trim() || !Number.isFinite(age)
    || age > maxReadingAgeMs || age < -stationClockToleranceMs) return null

  const pollutants = asRecord(data.iaqi)
  return {
    name,
    distance,
    time: new Date(timestamp).toISOString(),
    aqi,
    pm25: readAqi(asRecord(pollutants.pm25).v),
    pm10: readAqi(asRecord(pollutants.pm10).v),
    dominant: typeof data.dominentpol === 'string' ? data.dominentpol : null,
    url: sourceUrl(url),
    attributions: readAttributions(data.attributions),
  }
}

function epochMilliseconds(value: unknown) {
  if (typeof value !== 'number') return null
  const milliseconds = new Date(value * 1000).getTime()
  return Number.isFinite(milliseconds) ? milliseconds : null
}

function readTimezone(value: unknown) {
  if (typeof value !== 'string') return 'UTC'
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return value
  } catch {
    return 'UTC'
  }
}

export function readModelFeed(payload: ProviderPayload, now: number): ModelReading {
  const current = asRecord(payload.current)
  const timestamp = epochMilliseconds(current.time)
  const aqi = readAqi(current.us_aqi)
  const fresh = timestamp !== null && Math.abs(now - timestamp) <= maxReadingAgeMs
  const model = aqi !== null && fresh ? {
    aqi,
    time: new Date(timestamp).toISOString(),
    pm25: nonnegativeNumber(current.pm2_5),
    pm10: nonnegativeNumber(current.pm10),
  } : null

  const forecast: Air['forecast'] = []
  const { time, us_aqi: hourlyAqi } = asRecord(payload.hourly)
  if (Array.isArray(time) && Array.isArray(hourlyAqi)) {
    const end = now + forecastWindowMs
    for (const [index, epoch] of time.entries()) {
      const tick = epochMilliseconds(epoch)
      const aqi = readAqi(hourlyAqi[index])
      if (tick !== null && tick >= now && tick <= end && aqi !== null) {
        forecast.push({ time: new Date(tick).toISOString(), aqi })
      }
    }
  }
  return { model, forecast, timezone: readTimezone(payload.timezone) }
}
