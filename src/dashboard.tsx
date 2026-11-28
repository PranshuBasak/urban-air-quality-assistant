import {
  ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, CircleHelp, CloudSun, Download,
  House, LocateFixed, MapPin, MessageCircle, RefreshCw, Send, Settings2, Sun, TrainFront,
  Wind,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  aqiBand, bands, cities, currentAqi, defaultProfile, localTime, lowestHour, makePlan, parseProfile,
  prompts, reply, sampleAir,
} from './domain'
import type { Air, City, Point, Profile } from './domain'

const profileKey = 'clearday.profile.v1'
const refreshInterval = 10 * 60 * 1000
const routineLabels = ['Morning', 'Afternoon', 'Evening']
const routineIcons = [TrainFront, Sun, House]
const aqiSegments = ['#4f9b79', '#dabb52', '#dc9451', '#d97962', '#aa76a5', '#93465d']
type Selection = { mode: 'city' } | { mode: 'nearby'; point: Point } | { mode: 'sample' }
type Message = { text: string; from: 'you' | 'guide' }
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

function Brand() {
  return <a className="brand" href="#top" aria-label="ClearDay home"><span className="brand-icon"><Wind size={20} /></span>ClearDay<span className="brand-dot">.</span></a>
}

function useInstall() {
  const [event, setEvent] = useState<InstallEvent | null>(null)
  const [showHelp, setShowHelp] = useState(false)
  const [installed, setInstalled] = useState(false)
  useEffect(() => {
    const match = window.matchMedia('(display-mode: standalone)')
    const check = () => setInstalled(match.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
    check()
    const capture = (event: Event) => { event.preventDefault(); setEvent(event as InstallEvent) }
    const onInstall = () => { setInstalled(true); setEvent(null); setShowHelp(false) }
    match.addEventListener('change', check)
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', onInstall)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    }
    return () => {
      match.removeEventListener('change', check)
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', onInstall)
    }
  }, [])

  async function install() {
    if (!event) return setShowHelp(!showHelp)
    try {
      await event.prompt()
      const choice = await event.userChoice
      if (choice.outcome === 'accepted') setInstalled(true)
    } catch {
      setShowHelp(true)
    } finally {
      setEvent(null)
    }
  }
  return { install, showHelp, installed }
}

export function Dashboard() {
  const [profile, setProfile] = useState<Profile>(defaultProfile)
  const [selection, setSelection] = useState<Selection>({ mode: 'city' })
  const [ready, setReady] = useState(false)
  const [online, setOnline] = useState(true)
  const [liveAir, setLiveAir] = useState<Air | null>(null)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const locationRequest = useRef(0)
  const lastRequest = useRef(0)
  const { install, showHelp, installed } = useInstall()

  useEffect(() => {
    try { setProfile(parseProfile(JSON.parse(localStorage.getItem(profileKey) ?? 'null'))) } catch { /* Defaults remain available. */ }
    setReady(true)
    const onConnectionChange = () => setOnline(navigator.onLine)
    onConnectionChange()
    window.addEventListener('online', onConnectionChange)
    window.addEventListener('offline', onConnectionChange)
    return () => {
      window.removeEventListener('online', onConnectionChange)
      window.removeEventListener('offline', onConnectionChange)
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    try { localStorage.setItem(profileKey, JSON.stringify(profile)) } catch { /* Storage may be disabled. */ }
  }, [profile, ready])

  useEffect(() => {
    if (!ready || !online || selection.mode === 'sample') return
    const controller = new AbortController()
    lastRequest.current = Date.now()
    setLoading(true)
    setLiveAir(null)
    const nearby = selection.mode === 'nearby'
    const url = nearby ? '/api/air-quality/nearby' : `/api/air-quality?city=${profile.city}`
    void fetch(url, {
      signal: controller.signal, cache: 'no-store',
      ...(nearby ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(selection.point) } : {}),
    }).then(async (response) => {
      if (!response.ok) throw new Error('Air-quality data unavailable')
      const data: Air = await response.json()
      if (!controller.signal.aborted) setLiveAir(data)
    }).catch(() => {
      if (!controller.signal.aborted) setLiveAir(null)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [ready, online, selection, profile.city, refresh])

  useEffect(() => {
    if (!ready || !online || selection.mode === 'sample') return
    const refreshIfDue = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRequest.current >= refreshInterval) {
        setRefresh((value) => value + 1)
      }
    }
    const timer = window.setInterval(refreshIfDue, refreshInterval)
    document.addEventListener('visibilitychange', refreshIfDue)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfDue)
    }
  }, [ready, online, selection.mode])

  const isSample = selection.mode === 'sample' || !online
  const air = isSample ? sampleAir : liveAir
  const place = isSample ? sampleAir.label : selection.mode === 'nearby' ? 'Near you' : cities[profile.city].name
  const airLoading = !isSample && loading

  function selectCity(city: City) {
    locationRequest.current += 1
    setLocating(false)
    setLocationError('')
    setProfile((current) => ({ ...current, city }))
    setSelection({ mode: 'city' })
  }

  function useLocation() {
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError('Location is unavailable in this browser. Choose a city to continue.')
      setSelection({ mode: 'city' })
      return
    }
    const id = ++locationRequest.current
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id !== locationRequest.current) return
      setLocating(false)
      setSelection({ mode: 'nearby', point: {
        lat: Number(coords.latitude.toFixed(2)), lon: Number(coords.longitude.toFixed(2)),
      } })
    }, (error) => {
      if (id !== locationRequest.current) return
      setLocating(false)
      setLocationError(error.code === 1 ? 'Location permission was declined. Choose a city to continue.'
        : 'Your location could not be found. Choose a city or try again.')
      setSelection({ mode: 'city' })
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 })
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-header" id="top">
        <div className="shell header-inner">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="#air">Air quality</a><a href="#routine">My routine</a><a href="#guide">Guide</a>
          </nav>
          {!installed && <button type="button" className="install" onClick={() => void install()} aria-expanded={showHelp}><Download size={16} /> <span>Install app</span></button>}
        </div>
      </header>
      {showHelp && <div className="shell install-help" role="status">Open your browser menu and look for <strong>Install app</strong> or <strong>Add to Home Screen</strong>. On iPhone, use Safari’s Share menu.</div>}
      <main id="main" className="shell">
        <section className="hero" id="air" aria-labelledby="hero-title">
          <div className="hero-main">
            <div className="hero-kicker"><span /> URBAN AIR QUALITY ASSISTANT</div>
            <h1 id="hero-title">Plan around<br />the air<span>.</span></h1>
            <p>Check the air near you, build a routine for your household, and see how small changes can reduce exposure and emissions.</p>
            <div className="location-actions">
              <label className="select-city">
                <MapPin size={17} />
                <span className="sr-only">Choose a city</span>
                <select value={selection.mode === 'nearby' ? '' : profile.city} onChange={(event) => selectCity(event.target.value as City)}>
                  {selection.mode === 'nearby' && <option value="" disabled>Near you</option>}
                  {Object.entries(cities).map(([id, city]) => <option value={id} key={id}>{city.name}</option>)}
                </select>
                <ChevronDown size={15} className="select-chevron" />
              </label>
              <button className="primary" onClick={useLocation} disabled={locating || !online} aria-describedby="location-privacy"><LocateFixed size={17} /> {locating ? 'Finding location…' : 'Use my location'}</button>
              <span className="sr-only" id="location-privacy">Shares your approximate area with the air-quality data providers for this lookup.</span>
            </div>
            {locationError && <p className="location-note" role="status">{locationError}</p>}
            {!online && <p className="location-note" role="status">You’re offline. The app is showing a sample day.</p>}
            <button className="text-button sample-toggle" onClick={() => {
              locationRequest.current += 1
              setLocating(false)
              setLocationError('')
              setSelection({ mode: isSample ? 'city' : 'sample' })
            }} disabled={!online}>
              {isSample ? 'Back to live readings' : 'Try a sample smog day'} <ArrowRight size={15} />
            </button>
          </div>
          <AirCard air={air} place={place} loading={airLoading} isSample={isSample} retry={() => setRefresh((value) => value + 1)} />
        </section>

        <Forecast air={air} loading={airLoading} />

        <section id="routine" className="section routine-section" aria-labelledby="routine-title">
          <div className="section-heading">
            <div><h2 id="routine-title">Your daily routine</h2><p>Practical changes for the air where you are.</p></div>
            <a className="secondary" href="#preferences"><Settings2 size={17} /> Personalize</a>
          </div>
          <div className="routine-grid">
            {makePlan(profile, air).map((card, i) => {
              const Icon = routineIcons[i]
              return <article className="routine-card" key={routineLabels[i]}>
                <div className="routine-meta"><span className="routine-icon"><Icon size={20} /></span><span>{routineLabels[i]}</span></div>
                <h3>{card.title}</h3><p>{card.detail}</p>
                <div className="impact"><ArrowDownRight size={17} /><span>{card.impact}</span></div>
              </article>
            })}
          </div>
        </section>

        <div className="bottom-grid">
          <Preferences profile={profile} setProfile={setProfile} />
          <Guide key={`${selection.mode}:${place}`} air={air} profile={profile} />
        </div>
      </main>
      <footer className="site-footer">
        <div className="shell footer-inner"><Brand /><p>Air-quality guidance for everyday decisions.</p>
          <div><a href="https://app.cpcbccr.com/" target="_blank" rel="noreferrer">CPCB station data <ArrowUpRight size={13} /></a><a href="https://www.airnow.gov/aqi/aqi-basics/" target="_blank" rel="noreferrer">AQI guidance <ArrowUpRight size={13} /></a></div>
        </div>
      </footer>
    </>
  )
}

function AirCard({ air, place, loading, retry, isSample }: { air: Air | null; place: string; loading: boolean; retry: () => void; isSample: boolean }) {
  const aqi = currentAqi(air)
  const band = aqi === null ? null : aqiBand(aqi)
  const station = air?.station
  const reading = station ?? air?.model
  const unit = station ? 'sub-index' : 'µg/m³'
  const value = (n: number | null | undefined) => n == null ? '—' : Math.round(n)
  return (
    <article className="air-card" aria-labelledby="air-card-title">
      <div className="air-top">
        <div><div className="eyeline"><MapPin size={14} /> {place}</div><h2 id="air-card-title">Air right now</h2></div>
        <span className={`status ${isSample ? 'status-sample' : ''}`}><span />{isSample ? 'Sample day' : loading ? 'Checking' : station ? 'Station reading' : air?.model ? 'Model estimate' : 'Unavailable'}</span>
      </div>
      <div className="aqi-readout" aria-live="polite">
        <div className="aqi-number">{aqi ?? '—'} <span>US AQI</span></div>
        {band && <div className="aqi-label" style={{ color: band.color }}>{band.label}</div>}
        {aqi === null && <div className="aqi-label unavailable">{loading ? 'Loading air quality…' : 'No current reading'}</div>}
      </div>
      <div className="aqi-scale" aria-hidden="true">
        {aqiSegments.map((color, i) => <span key={color} style={{ backgroundColor: color }}>{band?.level === i && <i />}</span>)}
      </div>
      <div className="scale-labels" aria-hidden="true"><span>Good</span><span>Hazardous</span></div>
      <div className="pollutants">
        <div><span>PM2.5</span><strong>{value(reading?.pm25)} <small>{unit}</small></strong></div>
        <div><span>PM10</span><strong>{value(reading?.pm10)} <small>{unit}</small></strong></div>
      </div>
      <div className="reading-note">
        {station && <span>{station.url ? <a href={station.url} target="_blank" rel="noreferrer">{station.name} <ArrowUpRight size={12} /></a> : station.name} · {station.distance < 1 ? 'under 1 km' : `about ${Math.round(station.distance)} km`}</span>}
        {reading?.time && air && <span>{isSample ? 'Scenario time' : 'Updated'} {localTime(reading.time, air.timezone, !isSample)}{!isSample && air.timezone === 'Asia/Kolkata' ? ' IST' : ''}</span>}
        {station && <span>Source: {station.attributions.map((source, i) => <span key={source.name}>{i > 0 && ' · '}{source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a> : source.name}</span>)}</span>}
        {!station && air?.model && !isSample && <span>No recent nearby station reading. <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Open-Meteo / CAMS</a></span>}
        {isSample && <span>Simulated readings for a winter smog day.</span>}
        {!loading && !isSample && <button className="text-button refresh-button" onClick={retry}><RefreshCw size={13} /> {aqi === null ? 'Retry' : 'Refresh'}</button>}
      </div>
    </article>
  )
}

function Forecast({ air, loading }: { air: Air | null; loading: boolean }) {
  const hours = air?.forecast ?? []
  const lowest = lowestHour(air)
  const maximum = Math.max(150, ...hours.map(({ aqi }) => aqi))
  return (
    <section className="forecast section" aria-labelledby="forecast-title">
      <div className="section-heading">
        <div><h2 id="forecast-title">The next 12 hours</h2><p>{air?.sample ? 'Sample US AQI forecast' : 'US AQI model forecast'}{!air?.sample && <> · <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Open-Meteo / CAMS <ArrowUpRight size={12} /></a></>}</p></div>
        {lowest && <span className="low-label"><CloudSun size={16} /> Lowest forecast AQI <strong>{lowest.aqi}</strong></span>}
      </div>
      {air && hours.length > 0 ? (
        <>
          <div className="chart" aria-hidden="true">
            {hours.map(({ time, aqi }, i) => <div className="chart-column" key={time}>
              <div className="bar-area" title={`${localTime(time, air.timezone)} · AQI ${aqi}`}>
                <div className="bar" style={{ height: `${Math.max(7, aqi / maximum * 100)}%`, backgroundColor: aqiSegments[aqiBand(aqi).level] }}>{(i % 2 === 0 || time === lowest?.time) && <span>{aqi}</span>}</div>
              </div>
              <span className={`tick ${i % 2 === 0 ? '' : 'tick-mobile-hide'}`}>{localTime(time, air.timezone).replace(':00', '')}</span>
            </div>)}
          </div>
          <details className="forecast-table"><summary>View forecast table</summary>
            <table><caption className="sr-only">Hourly US air quality index</caption><thead><tr><th scope="col">Time</th><th scope="col">US AQI</th><th scope="col">Category</th></tr></thead>
              <tbody>{hours.map(({ time, aqi }) => <tr key={time}><th scope="row">{localTime(time, air.timezone, true)}</th><td>{aqi}</td><td>{aqiBand(aqi).label}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      ) : <p className="empty-forecast">{loading ? 'Loading the hourly forecast…' : 'The hourly forecast is unavailable right now.'}</p>}
      <p className="sr-only">US AQI ranges from {bands.map(({ label }) => label).join(', ')}.</p>
    </section>
  )
}

function Preferences({ profile, setProfile }: { profile: Profile; setProfile: React.Dispatch<React.SetStateAction<Profile>> }) {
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

function Guide({ air, profile }: { air: Air | null; profile: Profile }) {
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const newestMessage = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (messages.length) {
      const log = newestMessage.current?.parentElement
      if (log) log.scrollTop = log.scrollHeight
    }
  }, [messages])
  function ask(text: string) {
    const clean = text.trim()
    if (!clean) return
    setMessages((current) => [...current.slice(-16), { text: clean, from: 'you' }, { text: reply(clean, profile, air), from: 'guide' }])
    setQuestion('')
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    ask(question)
  }
  return (
    <section id="guide" className="section guide-card" aria-labelledby="guide-title">
      <div className="section-heading"><div><h2 id="guide-title"><MessageCircle size={21} /> Ask ClearDay</h2><p>Guidance based on your location and routine.</p></div><span className="status status-sample">Demo chat</span></div>
      <div className="guide-prompts" aria-label="Suggested questions">
        {prompts.map((prompt) => <button type="button" key={prompt} onClick={() => ask(prompt)}>{prompt}</button>)}
      </div>
      {messages.length > 0 && <div className="chat-log" role="log" aria-label="ClearDay conversation" aria-live="polite" tabIndex={0}>
        {messages.map((message, i) => <div key={i} ref={i === messages.length - 1 ? newestMessage : null} className={`message message-${message.from}`}><strong>{message.from === 'you' ? 'You' : 'ClearDay'} </strong>{message.text}</div>)}
      </div>}
      <form onSubmit={submit} className="chat-form">
        <label className="sr-only" htmlFor="question">Ask about air quality and your routine</label>
        <input id="question" placeholder="Ask about your day…" maxLength={300} value={question} onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit" className="primary" aria-label="Send question" disabled={!question.trim()}><Send size={17} /></button>
      </form>
      <p className="guide-note"><CircleHelp size={14} /> Demo responses follow built-in rules. No live AI model is connected.</p>
    </section>
  )
}
