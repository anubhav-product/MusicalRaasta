import { useEffect, useRef } from 'react'

/**
 * A statue cut-out shown crisp: no glow, no ring, no heavy blur. The only effect is a
 * slight tilt that eases toward the pointer; it is a flat 2D transform (no translateZ), so
 * the image is never resampled, and it sits at exactly 0° whenever the pointer is idle.
 */
export default function GodFigure({ src, alt, className = '', still = false, depth = 1 }) {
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
      const ry = (cx * 4 * depth).toFixed(2), rx = (-cy * 3 * depth).toFixed(2)
      el.style.transform = Math.abs(cx) + Math.abs(cy) < 0.002 ? 'none' : `perspective(1200px) rotateX(${rx}deg) rotateY(${ry}deg)`
    }
    addEventListener('pointermove', move)
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); io.disconnect(); removeEventListener('pointermove', move) }
  }, [still, depth])

  return (
    <div ref={root} className={`${/\b(absolute|fixed)\b/.test(className) ? '' : 'relative'} ${className}`}>
      <img src={src} alt={alt} draggable="false" decoding="async"
        className="absolute inset-0 h-full w-full object-contain object-bottom" />
    </div>
  )
}
