import { useEffect } from 'react'
import Lenis from 'lenis'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

/**
 * Inertial scrolling for the whole site. Wheel and trackpad input is eased into a glide,
 * so travelling through a stop feels like walking rather than stepping. Skipped under
 * reduced motion, where native scrolling is the right thing.
 */
export default function SmoothScroll() {
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    if (reduced) return
    const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true })
    let raf = 0
    const tick = (t) => { lenis.raf(t); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    const off = lenis.on('scroll', ScrollTrigger.update)
    return () => { cancelAnimationFrame(raf); off?.(); lenis.destroy() }
  }, [reduced])
  return null
}
