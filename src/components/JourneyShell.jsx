import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'
import { SiteFooter, SiteNav } from './SiteChrome.jsx'

/**
 * The frame around every route: shared nav and footer, one calm page transition, and a
 * reset to the top. Chapter pages are the single full-bleed exception — they carry their
 * own top bar and a persistent player, so the chrome steps aside there.
 */
export default function JourneyShell() {
  const { pathname } = useLocation()
  const reduced = usePrefersReducedMotion()
  const parts = pathname.split('/').filter(Boolean)
  const immersive = parts.length === 2 && parts[1] !== 'end' && (parts[0] === 'within-you' || parts[0] === 'for-fun')

  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="relative min-h-svh bg-ink text-paper">
      <a href="#journey-main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('journey-main')?.focus() }}>
        Skip to content
      </a>
      {!immersive && <SiteNav />}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          id="journey-main"
          tabIndex={-1}
          key={pathname}
          initial={{ opacity: 0, y: reduced ? 0 : 10 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          className="relative min-h-svh outline-none"
        >
          <Outlet />
          {!immersive && <SiteFooter />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
