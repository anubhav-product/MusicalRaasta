import { useEffect, useRef } from 'react'

/**
 * A statue cut-out staged to feel dimensional: a gold sun behind it, a long soft shadow
 * under it, a gold rim on the stone, and a tilt that eases toward the pointer with the
 * halo moving at a different depth so the figure appears to stand in front of it.
 */
export default function GodFigure({ src, alt, className = '', sun = true, fade = false, feather = false, depth = 1, still = false }) {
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
        {sun && !feather && (
          <div aria-hidden className="absolute left-1/2 top-[44%] aspect-square w-[88%] rounded-full"
            style={{ transform: 'translate3d(calc(-50% + var(--sx,0px)), calc(-50% + var(--sy,0px)), -60px)',
              backgroundColor: '#ffc900',
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' seed='4'/%3E%3CfeColorMatrix values='0 0 0 0 .35 0 0 0 0 .25 0 0 0 0 0 0 0 0 1.6 -.55'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"), radial-gradient(circle at 35% 30%, #ffe066 0%, #ffc900 48%, #e8aa00 100%)`,
              boxShadow: '0 0 90px rgba(255,201,0,.28)' }} />
        )}
        <img src={src} alt={alt} draggable="false"
          className="absolute inset-0 h-full w-full object-contain object-bottom"
          style={{
            transform: 'translateZ(30px)',
            filter: 'drop-shadow(0 28px 32px rgba(0,0,0,.7)) drop-shadow(0 0 2px rgba(255,214,64,.55))',
            ...(feather ? { WebkitMaskImage: 'radial-gradient(ellipse 62% 60% at 50% 52%, #000 58%, transparent 100%)', maskImage: 'radial-gradient(ellipse 62% 60% at 50% 52%, #000 58%, transparent 100%)', filter: 'drop-shadow(0 0 18px rgba(255,201,0,.18))' } : null),
            ...(fade && !feather ? { WebkitMaskImage: 'linear-gradient(180deg,#000 72%,transparent 100%)', maskImage: 'linear-gradient(180deg,#000 72%,transparent 100%)' } : null),
          }} />
      </div>
    </div>
  )
}
