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
  return { ...bands[level], level }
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

type PlanCard = { title: string; detail: string; impact: string }

export function makePlan(profile: Profile, air: Air | null): [PlanCard, PlanCard, PlanCard] {
  const aqi = currentAqi(air)
  const limit = profile.sensitive ? 101 : 151
  const best = lowestHour(air)
  const avoidExertion = (aqi !== null && aqi >= 201) || (best ? best.aqi >= limit : aqi !== null && aqi >= limit)
  const schoolAdvice = profile.school ? 'Keep school pickup and drop-off brief on high-smog days. ' : ''
  const hasCarTrip = profile.commute === 'car' && profile.commuteKm > 0
  const commute: PlanCard = {
    title: hasCarTrip ? 'Swap a solo drive' : profile.school ? 'Keep the school run short' : 'Plan your travel',
    detail: schoolAdvice + (hasCarTrip
      ? 'Try transit or share a ride if a practical option is available. On high-smog days, keep outdoor waits short.'
      : profile.commute === 'walk-cycle'
        ? 'Keep active travel light on high-smog days and use transit if it is available.'
        : 'Combine nearby errands and avoid idling at pickup points.'),
    impact: hasCarTrip
      ? `${Number((profile.commuteKm * 2).toFixed(1))} private-car km avoided if you replace the full return trip.`
      : 'Less idling means less exhaust near people waiting or walking.',
  }
  const exercise: PlanCard = !profile.exercise
    ? { title: 'Check conditions before outdoor time', detail: 'Use the latest local update when planning errands or outdoor activities.', impact: 'Shorter outdoor stays reduce time spent in polluted air.' }
    : avoidExertion
      ? { title: 'Move outdoor exercise indoors', detail: 'Choose a short indoor workout or active play in a room away from cooking smoke.', impact: '30 outdoor minutes avoided if you move a planned 30-minute session inside.' }
      : best && air
        ? { title: 'Use the lower-AQI window', detail: `The lowest model estimate is ${best.aqi} around ${localTime(best.time, air.timezone)}. Recheck near departure and adjust the intensity to conditions.`, impact: 'Moving an activity to a lower-AQI period can reduce exposure to outdoor pollution.' }
        : { title: 'Keep exercise plans flexible', detail: 'Check a current local reading before strenuous outdoor activity. An indoor option is available if conditions worsen.', impact: 'A backup plan helps you shorten outdoor time when pollution rises.' }
  const indoor: PlanCard = {
    title: 'Reduce indoor particle sources',
    detail: 'Skip candles and incense. If you have a room-sized HEPA cleaner, run it in the room you use most. Check outdoor conditions before opening windows.',
    impact: 'Removing smoke sources and filtering recirculated air can reduce indoor particles.',
  }
  return [commute, exercise, indoor]
}

export const prompts = [
  'How should I handle the school run?',
  'Can I exercise outside?',
  'When should I open windows?',
  'Does a HEPA filter help?',
  'How can I lower my commute emissions?',
  'What can my neighbourhood do?',
]

export function reply(question: string, profile: Profile, air: Air | null) {
  const clean = question.toLowerCase()
  const aqi = currentAqi(air)
  const context = aqi === null ? 'Current local AQI is unavailable.'
    : `${air?.label} has ${air?.sample ? 'a sample' : air?.station ? 'a station' : 'a model-estimated'} US AQI of ${aqi} (${aqiBand(aqi).label.toLowerCase()}).`
  const [commute, exercise, indoor] = makePlan(profile, air)
  if (/school|drop.off|pick.up/.test(clean)) return `${context} Keep pickup and drop-off brief when pollution is high. If school has an indoor waiting area, use it. ${commute.detail} ${commute.impact}`
  if (/exercis|jog|sport|play outside|outdoor walk|workout/.test(clean)) return `${context} ${exercise.title}. ${exercise.detail} ${exercise.impact}`
  if (/window|ventilat/.test(clean)) return `${context} Check the local reading before opening windows. During a pollution peak, keep windows closed if the room stays comfortable and safe, and air it out when outside conditions improve. Use a kitchen exhaust that vents outdoors while cooking if available.`
  if (/hepa|filter|purifier|incense|indoor/.test(clean)) return `${context} ${indoor.detail} ${indoor.impact} Choose a mechanical cleaner sized for the room and avoid devices that deliberately generate ozone.`
  if (/commut|carpool|emission|traffic|transit|bus|metro/.test(clean)) return `${context} ${commute.detail} ${commute.impact}`
  if (/communit|neighbou?r|group|event/.test(clean)) return `${context} Agree on an indoor backup for outdoor events, share current station readings or official advisories, and set up an engine-off pickup zone. ${profile.sensitive ? 'Keep an indoor option available for people who are especially sensitive to pollution. ' : ''}These steps can cut outdoor waiting time and reduce exhaust near gathering points.`
  return 'Try asking about the school run, outdoor exercise, windows, filtration, commuting, or a neighbourhood activity.'
}
