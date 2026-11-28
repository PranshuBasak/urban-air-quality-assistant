import { useEffect, useRef, useState } from 'react'
import { isAirResponse } from './air-response'
import { cities, defaultProfile, parseProfile, sampleAir } from './domain'
import type { Air, City, Point, Profile } from './domain'

const profileKey = 'clearday.profile.v1'
const refreshInterval = 10 * 60 * 1000
type Selection = { mode: 'city' } | { mode: 'nearby'; point: Point } | { mode: 'sample' }

export function useDashboard() {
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
      const data: unknown = await response.json()
      if (!isAirResponse(data)) throw new Error('Invalid air-quality response')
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

  function locateUser() {
    setLocationError('')
    const browser: { geolocation?: Geolocation } = navigator
    const { geolocation } = browser
    if (!geolocation) {
      setLocationError('Location is unavailable in this browser. Choose a city to continue.')
      setSelection({ mode: 'city' })
      return
    }
    const id = ++locationRequest.current
    setLocating(true)
    geolocation.getCurrentPosition(({ coords }) => {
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

  function toggleSampleDay() {
    locationRequest.current += 1
    setLocating(false)
    setLocationError('')
    setSelection({ mode: isSample ? 'city' : 'sample' })
  }

  return {
    profile, setProfile, online, air, place, airLoading, isSample, locating, locationError,
    selectCity, locateUser, toggleSampleDay, isNearby: selection.mode === 'nearby',
    selectionMode: selection.mode,
    refreshAirQuality: () => setRefresh((value) => value + 1),
  }
}
