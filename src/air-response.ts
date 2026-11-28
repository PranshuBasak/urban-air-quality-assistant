import type { Air } from './domain'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonnegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isTime(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isSourceUrl(value: unknown) {
  return value === null || (typeof value === 'string' && /^https?:\/\//.test(value))
}

function isAttribution(value: unknown) {
  return isRecord(value) && typeof value.name === 'string' && isSourceUrl(value.url)
}

function hasPollutantReadings(value: Record<string, unknown>) {
  const { aqi, pm25, pm10 } = value
  return isNonnegativeNumber(aqi)
    && (pm25 === null || isNonnegativeNumber(pm25))
    && (pm10 === null || isNonnegativeNumber(pm10))
}

function isStation(value: unknown) {
  if (!isRecord(value) || !hasPollutantReadings(value)) return false
  return typeof value.name === 'string'
    && isNonnegativeNumber(value.distance)
    && isTime(value.time)
    && (value.dominant === null || typeof value.dominant === 'string')
    && isSourceUrl(value.url)
    && Array.isArray(value.attributions) && value.attributions.every(isAttribution)
}

function isModel(value: unknown) {
  return isRecord(value) && hasPollutantReadings(value) && (value.time === null || isTime(value.time))
}

function isForecastHour(value: unknown) {
  return isRecord(value) && isTime(value.time) && isNonnegativeNumber(value.aqi)
}

export function isAirResponse(value: unknown): value is Air {
  if (!isRecord(value) || typeof value.label !== 'string' || typeof value.timezone !== 'string') return false
  if (value.station !== null && !isStation(value.station)) return false
  if (value.model !== null && !isModel(value.model)) return false
  if (value.sample !== undefined && typeof value.sample !== 'boolean') return false
  if (!Array.isArray(value.forecast) || !value.forecast.every(isForecastHour)) return false

  try {
    new Intl.DateTimeFormat('en', { timeZone: value.timezone })
    return true
  } catch {
    return false
  }
}
