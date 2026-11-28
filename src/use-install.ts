import { useEffect, useState } from 'react'

type InstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

export function useInstall() {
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
