import { useEffect, useRef } from 'react'

/**
 * A statue cut-out staged to feel dimensional: a gold sun behind it, a long soft shadow
 * under it, a gold rim on the stone, and a tilt that eases toward the pointer with the
 * halo moving at a different depth so the figure appears to stand in front of it.
 */
export default function GodFigure({ src, alt, className = '', sun = true, fade = false, soft = false, depth = 1, still = false }) {
  const root = useRef(null)

  useEffect(() => {
    const el = root.current
    if (!el || still || matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, visible = true
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting }); io.observe(el)
    const move = (e) => { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2 }
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (!visible) return
      cx += (tx - cx) * 0.07; cy += (ty - cy) * 0.07
      el.style.setProperty('--ry', `${cx * 9 * depth}deg`)
      el.style.setProperty('--rx', `${-cy * 6 * depth}deg`)
      el.style.setProperty('--sx', `${-cx * 18 * depth}px`)
      el.style.setProperty('--sy', `${-cy * 12 * depth}px`)
    }
    addEventListener('pointermove', move)
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); io.disconnect(); removeEventListener('pointermove', move) }
  }, [still, depth])

  return (
    <div ref={root} className={`${/\b(absolute|fixed)\b/.test(className) ? '' : 'relative'} ${className}`} style={{ perspective: '900px' }}>
      <div className="absolute inset-0" style={{ transform: 'rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg))', transformStyle: 'preserve-3d' }}>
        {sun && (
          <div aria-hidden className="absolute left-1/2 top-[46%] aspect-square w-[84%] rounded-full"
            style={{ transform: 'translate3d(calc(-50% + var(--sx,0px)), calc(-50% + var(--sy,0px)), -60px)',
              border: '2px solid rgba(255,201,0,.85)',
              background: 'radial-gradient(circle at 50% 45%, rgba(255,201,0,.20) 0%, rgba(255,201,0,.07) 55%, rgba(255,201,0,0) 72%)',
              boxShadow: '0 0 60px rgba(255,201,0,.28), inset 0 0 50px rgba(255,201,0,.12)' }} />
        )}
        <img src={src} alt={alt} draggable="false"
          className="absolute inset-0 h-full w-full object-contain object-bottom"
          style={{
            transform: 'translateZ(30px)',
            filter: 'drop-shadow(0 26px 30px rgba(0,0,0,.75)) drop-shadow(0 0 1px rgba(255,214,64,.6))',
            ...(soft ? { WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent), linear-gradient(180deg,#000 70%,transparent 100%)', maskImage: 'linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent), linear-gradient(180deg,#000 70%,transparent 100%)', WebkitMaskComposite: 'source-in', maskComposite: 'intersect' } : null),
            ...(fade && !soft ? { WebkitMaskImage: 'linear-gradient(180deg,#000 72%,transparent 100%)', maskImage: 'linear-gradient(180deg,#000 72%,transparent 100%)' } : null),
          }} />
      </div>
    </div>
  )
}
