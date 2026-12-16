import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

gsap.registerPlugin(ScrollTrigger)

/**
 * A full-screen slideshow stage. Time advances the photographs (the parent owns `slide`
 * and the timer); scroll only reports how far through the stop you are, so the title
 * card, the player and the way onward can hand off over it.
 *
 * Two motion languages:
 *   drift — long cross-dissolve while a slow Ken Burns push runs on the live frame.
 *   cut   — hard cut with a zoom-punch and a colour flash, for the loud road.
 */
export default function ChapterBackdrop({ images, palette, mode = 'drift', slide = 0, onProgress, children }) {
  const trackRef = useRef(null)
  const tintRef = useRef(null)
  const flashRef = useRef(null)
  const firstSlide = useRef(true)
  const reduced = usePrefersReducedMotion()

  const deep = palette?.[0] ?? '#14100c'
  const signature = palette?.[1] ?? '#c98a4b'

  // Scroll → progress, and a colour wash that deepens toward the ends of the stop.
  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track) return
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: track,
        start: 'top top',
        end: 'bottom bottom',
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress
          onProgress?.(p)
          if (tintRef.current) {
            const mid = 1 - Math.abs(p - 0.5) * 2
            tintRef.current.style.background =
              `linear-gradient(180deg, ${deep}d9 0%, ${deep}33 ${24 + mid * 8}%, ${signature}26 62%, ${deep}f0 100%)`
          }
        },
      })
    }, track)
    return () => ctx.revert()
  }, [palette, onProgress, deep, signature])

  // The loud road's flash fires on every slide change.
  useLayoutEffect(() => {
    if (firstSlide.current) { firstSlide.current = false; return }
    if (mode !== 'cut' || reduced || !flashRef.current) return
    gsap.fromTo(flashRef.current, { opacity: 0.28 }, { opacity: 0, duration: 0.2, ease: 'power2.out', overwrite: true })
  }, [slide, mode, reduced])

  const fade = reduced ? 0.2 : mode === 'cut' ? 0.12 : 1.8
  const list = images.length ? images : [null]

  return (
    <div ref={trackRef} className="relative" style={{ height: '280vh' }}>
      {/* Sticky, not fixed: the page-transition wrapper animates transform/filter, which
          would make a fixed stage size itself to the whole scroll track. */}
      <div className="sticky top-0 h-svh overflow-hidden bg-black">
        <div className="absolute inset-0" aria-hidden>
          {list.map((src, i) => {
            const active = i === slide
            return (
              <div
                key={src || 'fallback'}
                className="absolute inset-0"
                style={{
                  opacity: active ? 1 : 0,
                  zIndex: active ? 1 : 0,
                  transition: `opacity ${fade}s ${mode === 'cut' ? 'steps(1, end)' : 'ease-in-out'}`,
                }}
              >
                {src ? (
                  <img
                    src={src}
                    alt=""
                    loading={Math.abs(i - slide) <= 1 || i === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    draggable="false"
                    className={`h-full w-full object-cover ${reduced ? '' : active ? (mode === 'cut' ? 'kb-punch' : i % 2 ? 'kb-in-b' : 'kb-in-a') : 'kb-rest'}`}
                  />
                ) : (
                  <div className="h-full w-full" style={{ background: `linear-gradient(160deg, ${deep}, ${signature})` }} />
                )}
              </div>
            )
          })}
        </div>
        <div
          ref={tintRef}
          className="absolute inset-0 z-[2]"
          style={{ background: `linear-gradient(180deg, ${deep}d9 0%, ${deep}33 26%, ${signature}26 62%, ${deep}f0 100%)` }}
        />
        <div ref={flashRef} className="absolute inset-0 z-[3] opacity-0" style={{ background: signature, mixBlendMode: 'screen' }} aria-hidden />
        <div className="pointer-events-none absolute inset-0 z-10">{children}</div>
      </div>
    </div>
  )
}
