import { motion } from 'framer-motion'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

const Icon = ({ d }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)

/**
 * Slideshow controls: previous / pause / next, a thumbnail strip with a progress bar
 * filling the live frame, and the keys that drive it.
 */
export default function ControlHint({
  accent, thumbs, index, count, playing, interval, onSelect, onPrev, onNext, onTogglePlay,
}) {
  const reduced = usePrefersReducedMotion()
  const btn = 'grid h-8 w-8 place-items-center rounded-full text-white/65 transition-colors hover:bg-white/10 hover:text-white'

  return (
    <div className="pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full border border-white/10 bg-black/45 px-2 py-1.5 backdrop-blur-md">
      <button type="button" onClick={onPrev} aria-label="Previous photo" className={btn}><Icon d="M15 18l-6-6 6-6" /></button>
      <button type="button" onClick={onTogglePlay} aria-label={playing ? 'Pause slideshow' : 'Play slideshow'} className={btn}>
        {playing ? <Icon d="M9 5v14M15 5v14" /> : <Icon d="M8 5l11 7-11 7z" />}
      </button>

      <div className="flex items-center gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]" role="tablist" aria-label="Photos">
        {thumbs.map((src, i) => {
          const on = i === index
          return (
            <button
              key={src}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={`Photo ${i + 1} of ${count}`}
              onClick={() => onSelect(i)}
              className="relative h-8 shrink-0 overflow-hidden rounded-md transition-all duration-300"
              style={{ width: on ? 48 : 30, opacity: on ? 1 : 0.5, outline: on ? `1.5px solid ${accent}` : 'none', outlineOffset: 1 }}
            >
              <img src={src} alt="" loading="lazy" draggable="false" className="h-full w-full object-cover" />
              {on && playing && !reduced && (
                <span
                  key={`${index}-${playing}`}
                  className="slide-timer absolute inset-x-0 bottom-0 h-[3px] origin-left"
                  style={{ background: accent, animationDuration: `${interval}ms` }}
                />
              )}
            </button>
          )
        })}
      </div>

      <button type="button" onClick={onNext} aria-label="Next photo" className={btn}><Icon d="M9 18l6-6-6-6" /></button>
      <span className="mr-2 hidden text-[10px] tabular-nums tracking-[0.18em] text-white/45 sm:block">
        {String(index + 1).padStart(2, '0')}/{String(count).padStart(2, '0')}
      </span>
    </div>
  )
}
