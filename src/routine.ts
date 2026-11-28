import { aqiBand, currentAqi, localTime, lowestHour } from './domain.ts'
import type { Air, Profile } from './domain.ts'

type PlanCard = { title: string; detail: string; impact: string }

function planCommute({ commute, commuteKm, school }: Profile): PlanCard {
  const schoolAdvice = school ? 'Keep school pickup and drop-off brief on high-smog days. ' : ''

  if (commute === 'car' && commuteKm > 0) {
    const avoidedKm = Number((commuteKm * 2).toFixed(1))
    return {
      title: 'Swap a solo drive',
      detail: schoolAdvice + 'Try transit or share a ride if a practical option is available. On high-smog days, keep outdoor waits short.',
      impact: `${avoidedKm} private-car km avoided if you replace the full return trip.`,
    }
  }

  const travelAdvice = commute === 'walk-cycle'
    ? 'Keep active travel light on high-smog days and use transit if it is available.'
    : 'Combine nearby errands and avoid idling at pickup points.'
  return {
    title: school ? 'Keep the school run short' : 'Plan your travel',
    detail: schoolAdvice + travelAdvice,
    impact: 'Less idling means less exhaust near people waiting or walking.',
  }
}

function planExercise(profile: Profile, air: Air | null): PlanCard {
  if (!profile.exercise) {
    return {
      title: 'Check conditions before outdoor time',
      detail: 'Use the latest local update when planning errands or outdoor activities.',
      impact: 'Shorter outdoor stays reduce time spent in polluted air.',
    }
  }

  const current = currentAqi(air)
  const lowest = lowestHour(air)
  const limit = profile.sensitive ? 101 : 151
  const planningAqi = lowest?.aqi ?? current
  const veryUnhealthyNow = current !== null && current >= 201
  if (veryUnhealthyNow || (planningAqi !== null && planningAqi >= limit)) {
    return {
      title: 'Move outdoor exercise indoors',
      detail: 'Choose a short indoor workout or active play in a room away from cooking smoke.',
      impact: '30 outdoor minutes avoided if you move a planned 30-minute session inside.',
    }
  }

  if (lowest && air) {
    const time = localTime(lowest.time, air.timezone)
    return {
      title: 'Use the lower-AQI window',
      detail: `The lowest model estimate is ${lowest.aqi} around ${time}. Recheck near departure and adjust the intensity to conditions.`,
      impact: 'Moving an activity to a lower-AQI period can reduce exposure to outdoor pollution.',
    }
  }

  return {
    title: 'Keep exercise plans flexible',
    detail: 'Check a current local reading before strenuous outdoor activity. An indoor option is available if conditions worsen.',
    impact: 'A backup plan helps you shorten outdoor time when pollution rises.',
  }
}

export function makePlan(profile: Profile, air: Air | null) {
  return {
    commute: planCommute(profile),
    exercise: planExercise(profile, air),
    indoor: {
      title: 'Reduce indoor particle sources',
      detail: 'Skip candles and incense. If you have a room-sized HEPA cleaner, run it in the room you use most. Check outdoor conditions before opening windows.',
      impact: 'Removing smoke sources and filtering recirculated air can reduce indoor particles.',
    },
  }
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
  const { commute, exercise, indoor } = makePlan(profile, air)
  if (/school|drop.off|pick.up/.test(clean)) {
    const advice = 'Keep pickup and drop-off brief when pollution is high. If school has an indoor waiting area, use it.'
    return `${context} ${advice} ${commute.detail} ${commute.impact}`
  }
  if (/exercis|jog|sport|play outside|outdoor walk|workout/.test(clean)) {
    return `${context} ${exercise.title}. ${exercise.detail} ${exercise.impact}`
  }
  if (/window|ventilat/.test(clean)) {
    return `${context} Check the local reading before opening windows. During a pollution peak, keep windows closed if the room stays comfortable and safe, and air it out when outside conditions improve. Use a kitchen exhaust that vents outdoors while cooking if available.`
  }
  if (/hepa|filter|purifier|incense|indoor/.test(clean)) {
    const advice = 'Choose a mechanical cleaner sized for the room and avoid devices that deliberately generate ozone.'
    return `${context} ${indoor.detail} ${indoor.impact} ${advice}`
  }
  if (/commut|carpool|emission|traffic|transit|bus|metro/.test(clean)) {
    return `${context} ${commute.detail} ${commute.impact}`
  }
  if (/communit|neighbou?r|group|event/.test(clean)) {
    const advice = 'Agree on an indoor backup for outdoor events, share current station readings or official advisories, and set up an engine-off pickup zone.'
    const sensitiveAdvice = profile.sensitive ? 'Keep an indoor option available for people who are especially sensitive to pollution. ' : ''
    return `${context} ${advice} ${sensitiveAdvice}These steps can cut outdoor waiting time and reduce exhaust near gathering points.`
  }
  return 'Try asking about the school run, outdoor exercise, windows, filtration, commuting, or a neighbourhood activity.'
}
