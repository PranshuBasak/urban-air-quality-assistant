import { Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { commuteModes } from './domain'
import type { Profile } from './domain'

const householdFlags = [
  { id: 'sensitive', label: 'Someone is sensitive to air pollution' },
  { id: 'school', label: 'We do a school run' },
  { id: 'exercise', label: 'We exercise or play outdoors' },
] as const

export function Preferences({ profile, setProfile }: { profile: Profile; setProfile: Dispatch<SetStateAction<Profile>> }) {
  const [draftKm, setDraftKm] = useState(String(profile.commuteKm))
  const [distanceError, setDistanceError] = useState(false)
  useEffect(() => { setDraftKm(String(profile.commuteKm)) }, [profile.commuteKm])

  function saveDistance(input: HTMLInputElement) {
    const km = input.valueAsNumber
    const valid = Number.isFinite(km) && km >= 0 && km <= 200
    setDistanceError(!valid)
    if (valid) setProfile((current) => ({ ...current, commuteKm: km }))
  }

  return (
    <section id="preferences" className="section preference-card" aria-labelledby="preferences-title">
      <div className="section-heading"><div><h2 id="preferences-title">Household preferences</h2><p>Changes update your plan and stay on this device.</p></div><Settings2 size={21} /></div>
      <fieldset><legend className="sr-only">Household and activity preferences</legend>
        {householdFlags.map(({ id, label }) => (
          <label className="flag" key={id}>
            <input type="checkbox" checked={profile[id]} onChange={(event) => {
              const checked = event.currentTarget.checked
              setProfile((current) => ({ ...current, [id]: checked }))
            }} />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="form-row">
        <label>
          Usual commute
          <select value={profile.commute} onChange={(event) => {
            const commute = commuteModes.find((mode) => mode === event.currentTarget.value)
            if (commute) setProfile((current) => ({ ...current, commute }))
          }}>
            <option value="car">Private car</option>
            <option value="transit">Public transit</option>
            <option value="walk-cycle">Walking or cycling</option>
            <option value="remote">No commute</option>
          </select>
        </label>
        <div>
          <label htmlFor="commute-distance">One-way distance (km)</label>
          <input
            id="commute-distance"
            type="number"
            min="0"
            max="200"
            step="0.1"
            value={draftKm}
            aria-invalid={distanceError || undefined}
            aria-describedby={distanceError ? 'distance-error' : undefined}
            onChange={(event) => setDraftKm(event.currentTarget.value)}
            onBlur={(event) => saveDistance(event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') saveDistance(event.currentTarget)
            }}
          />
          <p id="distance-error" className="field-error" role="status">
            {distanceError && 'Enter a distance from 0 to 200 km.'}
          </p>
        </div>
      </div>
    </section>
  )
}
