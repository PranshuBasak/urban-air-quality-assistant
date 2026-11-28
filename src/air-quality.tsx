import { ArrowUpRight, CloudSun, MapPin, RefreshCw } from 'lucide-react'
import { aqiBand, bands, currentAqi, localTime, lowestHour } from './domain'
import type { Air } from './domain'

const aqiSegments = ['#4f9b79', '#dabb52', '#dc9451', '#d97962', '#aa76a5', '#93465d']

export function AirCard({ air, place, loading, retry, isSample }: { air: Air | null; place: string; loading: boolean; retry: () => void; isSample: boolean }) {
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
        {!isSample && (
          <button
            type="button"
            className="text-button refresh-button"
            aria-disabled={loading || undefined}
            onClick={() => { if (!loading) retry() }}
          >
            <RefreshCw size={13} /> {loading ? 'Checking air quality…' : aqi === null ? 'Retry' : 'Refresh'}
          </button>
        )}
      </div>
    </article>
  )
}

export function Forecast({ air, loading }: { air: Air | null; loading: boolean }) {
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
