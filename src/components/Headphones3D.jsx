import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * Real-time 3D gold headphones. Procedural geometry (a torus band, padded cups, a
 * sprung slider) lit by an image-based environment so the metal actually reflects.
 * It floats, and leans toward the pointer. Falls back to nothing if WebGL is missing.
 */
export default function Headphones3D({ className = '', still = false, tint = '#ffc900' }) {
  const host = useRef(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch { return }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    el.appendChild(renderer.domElement)
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'

    const scene = new THREE.Scene()
    const pm = new THREE.PMREMGenerator(renderer)
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
    cam.position.set(0, 0.1, 9)

    const gold = new THREE.MeshPhysicalMaterial({ color: tint, metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2 })
    const dark = new THREE.MeshStandardMaterial({ color: '#0d0e11', roughness: 0.55, metalness: 0.2 })
    const pad = new THREE.MeshStandardMaterial({ color: '#16171b', roughness: 0.9 })

    const g = new THREE.Group()
    // headband: 3/4 torus, open at the bottom
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 32, 160, Math.PI * 1.08), gold)
    band.rotation.z = -Math.PI * 0.04
    g.add(band)
    const cushion = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.1, 24, 120, Math.PI * 0.62), pad)
    cushion.position.z = 0; cushion.rotation.z = Math.PI * 0.19; cushion.scale.setScalar(0.935)
    g.add(cushion)

    const cup = (side) => {
      const c = new THREE.Group()
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.62, 64), gold)
      shell.rotation.z = Math.PI / 2
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 24, 80), dark)
      rim.rotation.y = Math.PI / 2; rim.position.x = -side * 0.32
      const cushionM = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.9, 0.3, 64), pad)
      cushionM.rotation.z = Math.PI / 2; cushionM.position.x = -side * 0.46
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 64), dark)
      cap.rotation.z = Math.PI / 2; cap.position.x = side * 0.32
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 16, 64), gold)
      ring.rotation.y = Math.PI / 2; ring.position.x = side * 0.35
      c.add(shell, rim, cushionM, cap, ring)
      c.position.set(side * 1.78, -0.3, 0)
      return c
    }
    g.add(cup(1), cup(-1))
    // yoke arms joining band to cups
    for (const s of [1, -1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 20), gold)
      arm.position.set(s * 1.78, 0.38, 0)
      g.add(arm)
    }
    g.position.y = 0.2
    scene.add(g)

    const size = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1
      renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix()
      cam.position.z = w / h < 0.9 ? 11 : 9
    }
    size()
    const ro = new ResizeObserver(size); ro.observe(el)

    const target = { x: 0, y: 0 }
    const move = (e) => {
      target.y = (e.clientX / innerWidth - 0.5) * 0.9
      target.x = (e.clientY / innerHeight - 0.5) * 0.35
    }
    if (!still) addEventListener('pointermove', move)

    let raf, t0 = performance.now(), visible = true
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting }); io.observe(el)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      if (!visible) return
      const t = (now - t0) / 1000
      if (!reduce) {
        g.rotation.y += (target.y + Math.sin(t * 0.5) * 0.25 - g.rotation.y) * 0.06
        g.rotation.x += (target.x - g.rotation.x) * 0.06
        g.position.y = 0.2 + Math.sin(t * 1.1) * 0.09
        g.rotation.z = Math.sin(t * 0.7) * 0.03
      }
      renderer.render(scene, cam)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', move)
      scene.traverse((o) => { o.geometry?.dispose?.() })
      ;[gold, dark, pad].forEach((m) => m.dispose()); pm.dispose(); renderer.dispose()
      renderer.domElement.remove()
    }
  }, [still, tint])

  return <div ref={host} className={className} role="img" aria-label="Gold headphones, rotating in 3D" />
}
