import {
  ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, Download, House,
  LocateFixed, MapPin, Settings2, Sun, TrainFront, Wind,
} from 'lucide-react'
import { AirCard, Forecast } from './air-quality'
import { cities, isCity } from './domain'
import { Guide } from './guide'
import { Preferences } from './preferences'
import { makePlan } from './routine'
import { useDashboard } from './use-dashboard'
import { useInstall } from './use-install'

const routineSections = [
  { key: 'commute', label: 'Morning', Icon: TrainFront },
  { key: 'exercise', label: 'Afternoon', Icon: Sun },
  { key: 'indoor', label: 'Evening', Icon: House },
] as const

function Brand() {
  return <a className="brand" href="#top" aria-label="ClearDay home"><span className="brand-icon"><Wind size={20} /></span>ClearDay<span className="brand-dot">.</span></a>
}

export function Dashboard() {
  const {
    profile, setProfile, online, air, place, airLoading, isSample, locating, locationError,
    selectCity, useLocation, toggleSampleDay, isNearby, selectionMode, refreshAirQuality,
  } = useDashboard()
  const { install, showHelp, installed } = useInstall()
  const routine = makePlan(profile, air)

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-header" id="top">
        <div className="shell header-inner">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="#air">Air quality</a><a href="#routine">My routine</a><a href="#guide">Guide</a>
          </nav>
          {!installed && (
            <button type="button" className="install" onClick={() => void install()} aria-expanded={showHelp} aria-controls="install-help">
              <Download size={16} /> <span>Install app</span>
            </button>
          )}
        </div>
      </header>
      <div id="install-help" className="shell install-help" role="status">
        {showHelp && <>Open your browser menu and look for <strong>Install app</strong> or <strong>Add to Home Screen</strong>. On iPhone, use Safari’s Share menu.</>}
      </div>
      <main id="main" className="shell" tabIndex={-1}>
        <section className="hero" id="air" aria-labelledby="hero-title">
          <div className="hero-main">
            <div className="hero-kicker"><span /> URBAN AIR QUALITY ASSISTANT</div>
            <h1 id="hero-title">Plan around<br />the air<span>.</span></h1>
            <p>Check the air near you, build a routine for your household, and see how small changes can reduce exposure and emissions.</p>
            <div className="location-actions">
              <label className="select-city">
                <MapPin size={17} />
                <span className="sr-only">Choose a city</span>
                <select value={isNearby ? '' : profile.city} onChange={(event) => {
                  const city = event.currentTarget.value
                  if (isCity(city)) selectCity(city)
                }}>
                  {isNearby && <option value="" disabled>Near you</option>}
                  {Object.entries(cities).map(([id, city]) => <option value={id} key={id}>{city.name}</option>)}
                </select>
                <ChevronDown size={15} className="select-chevron" />
              </label>
              <button
                type="button"
                className="primary"
                onClick={() => { if (!locating) useLocation() }}
                disabled={!online}
                aria-disabled={locating || undefined}
                aria-describedby="location-privacy"
              >
                <LocateFixed size={17} /> Use my location
              </button>
              <span className="sr-only" id="location-privacy">Shares your approximate area with the air-quality data providers for this lookup.</span>
            </div>
            <p className="location-note" role="status">
              {!online ? 'You’re offline. The app is showing a sample day.'
                : locating ? 'Finding your approximate location…' : locationError}
            </p>
            <button className="text-button sample-toggle" onClick={toggleSampleDay} disabled={!online}>
              {isSample ? 'Back to live readings' : 'Try a sample smog day'} <ArrowRight size={15} />
            </button>
          </div>
          <AirCard air={air} place={place} loading={airLoading} isSample={isSample} retry={refreshAirQuality} />
        </section>

        <Forecast air={air} loading={airLoading} />

        <section id="routine" className="section routine-section" aria-labelledby="routine-title">
          <div className="section-heading">
            <div><h2 id="routine-title">Your daily routine</h2><p>Practical changes for the air where you are.</p></div>
            <a className="secondary" href="#preferences"><Settings2 size={17} /> Personalize</a>
          </div>
          <div className="routine-grid">
            {routineSections.map(({ key, label, Icon }) => {
              const card = routine[key]
              return <article className="routine-card" key={key}>
                <div className="routine-meta"><span className="routine-icon"><Icon size={20} /></span><span>{label}</span></div>
                <h3>{card.title}</h3><p>{card.detail}</p>
                <div className="impact"><ArrowDownRight size={17} /><span>{card.impact}</span></div>
              </article>
            })}
          </div>
        </section>

        <div className="bottom-grid">
          <Preferences profile={profile} setProfile={setProfile} />
          <Guide key={`${selectionMode}:${place}`} air={air} profile={profile} />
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
