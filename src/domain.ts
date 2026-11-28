export const cities = {
  delhi: { name: 'New Delhi', region: 'Delhi', lat: 28.61, lon: 77.21 },
  gurugram: { name: 'Gurugram', region: 'Haryana', lat: 28.46, lon: 77.03 },
  lucknow: { name: 'Lucknow', region: 'Uttar Pradesh', lat: 26.85, lon: 80.95 },
  kolkata: { name: 'Kolkata', region: 'West Bengal', lat: 22.57, lon: 88.36 },
  mumbai: { name: 'Mumbai', region: 'Maharashtra', lat: 19.08, lon: 72.88 },
} as const

export type City = keyof typeof cities
export type Point = { lat: number; lon: number }
export type ForecastHour = { time: string; aqi: number }
export type Attribution = { name: string; url: string | null }
export type Station = {
  name: string
  distance: number
  time: string
  aqi: number
  pm25: number | null
  pm10: number | null
  dominant: string | null
  url: string | null
  attributions: Attribution[]
}
export type Air = {
  label: string
  timezone: string
  station: Station | null
  model: { aqi: number; pm25: number | null; pm10: number | null; time: string | null } | null
  forecast: ForecastHour[]
  sample?: boolean
}

export const bands = [
  { max: 50, label: 'Good', color: '#1b715a' },
  { max: 100, label: 'Moderate', color: '#7d5c00' },
  { max: 150, label: 'Unhealthy for sensitive groups', color: '#9a481a' },
  { max: 200, label: 'Unhealthy', color: '#9f362a' },
  { max: 300, label: 'Very unhealthy', color: '#84356b' },
  { max: Infinity, label: 'Hazardous', color: '#762833' },
]

export function aqiBand(aqi: number) {
  const level = bands.findIndex((band) => aqi <= band.max)
  const band = bands[level]
  if (!band) throw new RangeError('AQI must be a number.')
  return { ...band, level }
}

export function isCity(value: unknown): value is City {
  return typeof value === 'string' && Object.hasOwn(cities, value)
}

export const commuteModes = ['car', 'transit', 'walk-cycle', 'remote'] as const
export type Profile = {
  city: City
  sensitive: boolean
  school: boolean
  exercise: boolean
  commute: typeof commuteModes[number]
  commuteKm: number
}

export const defaultProfile: Profile = {
  city: 'delhi', sensitive: true, school: true, exercise: true, commute: 'car', commuteKm: 6,
}

export function parseProfile(value: unknown): Profile {
  if (typeof value !== 'object' || value === null) return defaultProfile
  const saved = value as Partial<Profile>
  return {
    city: isCity(saved.city) ? saved.city : defaultProfile.city,
    sensitive: typeof saved.sensitive === 'boolean' ? saved.sensitive : defaultProfile.sensitive,
    school: typeof saved.school === 'boolean' ? saved.school : defaultProfile.school,
    exercise: typeof saved.exercise === 'boolean' ? saved.exercise : defaultProfile.exercise,
    commute: saved.commute && commuteModes.includes(saved.commute) ? saved.commute : defaultProfile.commute,
    commuteKm: typeof saved.commuteKm === 'number' && Number.isFinite(saved.commuteKm)
      && saved.commuteKm >= 0 && saved.commuteKm <= 200 ? saved.commuteKm : defaultProfile.commuteKm,
  }
}

export const sampleAir: Air = {
  label: 'New Delhi',
  timezone: 'Asia/Kolkata',
  station: null,
  model: { aqi: 312, pm25: 186, pm10: 242, time: '2026-01-14T02:30:00Z' },
  forecast: [318, 296, 262, 248, 230, 214, 201, 218, 240, 255, 281, 302].map((aqi, i) => ({
    aqi, time: new Date(Date.UTC(2026, 0, 14, 3 + i, 30)).toISOString(),
  })),
  sample: true,
}

export function currentAqi(air: Air | null) {
  return air?.station?.aqi ?? air?.model?.aqi ?? null
}

export function localTime(time: string, timezone: string, date = false) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone, hour: 'numeric', minute: '2-digit',
    ...(date ? { day: 'numeric', month: 'short' } : {}),
  }).format(new Date(time))
}

export function lowestHour(air: Air | null) {
  return air?.forecast.reduce<ForecastHour | null>(
    (lowest, hour) => !lowest || hour.aqi < lowest.aqi ? hour : lowest, null,
  ) ?? null
}
