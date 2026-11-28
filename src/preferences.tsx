import { Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { Profile } from './domain'

export function Preferences({ profile, setProfile }: { profile: Profile; setProfile: Dispatch<SetStateAction<Profile>> }) {
  const [draftKm, setDraftKm] = useState(String(profile.commuteKm))
  useEffect(() => { setDraftKm(String(profile.commuteKm)) }, [profile.commuteKm])
  const flags = [{ id: 'sensitive', label: 'Someone is sensitive to air pollution' }, { id: 'school', label: 'We do a school run' }, { id: 'exercise', label: 'We exercise or play outdoors' }] as const
  return (
    <section id="preferences" className="section preference-card" aria-labelledby="preferences-title">
      <div className="section-heading"><div><h2 id="preferences-title">Household preferences</h2><p>Changes update your plan and stay on this device.</p></div><Settings2 size={21} /></div>
      <fieldset><legend className="sr-only">Household and activity preferences</legend>
        {flags.map(({ id, label }) => <label className="flag" key={id}><input type="checkbox" checked={profile[id]} onChange={(event) => setProfile({ ...profile, [id]: event.target.checked })} />{label}</label>)}
      </fieldset>
      <div className="form-row">
        <label>Usual commute<select value={profile.commute} onChange={(event) => setProfile({ ...profile, commute: event.target.value as Profile['commute'] })}>
          <option value="car">Private car</option><option value="transit">Public transit</option><option value="walk-cycle">Walking or cycling</option><option value="remote">No commute</option>
        </select></label>
        <label>One-way distance (km)<input type="number" min="0" max="200" step="0.1" value={draftKm} onChange={(event) => setDraftKm(event.target.value)}
          onBlur={() => {
            const next = Number(draftKm)
            if (draftKm.trim() && Number.isFinite(next) && next >= 0 && next <= 200) setProfile({ ...profile, commuteKm: next })
            else setDraftKm(String(profile.commuteKm))
          }} /></label>
      </div>
    </section>
  )
}
