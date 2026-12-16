import { useEffect, useState } from 'react'

/** Site-wide full-screen toggle (also the `F` key). Hidden where the browser has no Fullscreen API. */
export default function FullscreenButton() {
  const supported = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen
  const [on, setOn] = useState(false)

  const toggle = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})
  }

  useEffect(() => {
    const sync = () => setOn(!!document.fullscreenElement)
    const key = (e) => {
      if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey &&
          !e.target.closest?.('input, textarea, select, [contenteditable]')) toggle()
    }
    document.addEventListener('fullscreenchange', sync)
    addEventListener('keydown', key)
    return () => { document.removeEventListener('fullscreenchange', sync); removeEventListener('keydown', key) }
  }, [])

  if (!supported) return null
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={on ? 'Exit full screen' : 'Enter full screen'}
      title={on ? 'Exit full screen (F)' : 'Full screen (F)'}
      className="fixed bottom-24 right-4 z-[60] grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-black/55 text-paper backdrop-blur-md transition hover:bg-gold hover:text-ink sm:bottom-6 sm:right-6"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {on ? <path d="M9 3v4a2 2 0 0 1-2 2H3M21 9h-4a2 2 0 0 1-2-2V3M3 15h4a2 2 0 0 1 2 2v4M15 21v-4a2 2 0 0 1 2-2h4" />
            : <path d="M3 9V5a2 2 0 0 1 2-2h4M15 3h4a2 2 0 0 1 2 2v4M21 15v4a2 2 0 0 1-2 2h-4M9 21H5a2 2 0 0 1-2-2v-4" />}
      </svg>
    </button>
  )
}
