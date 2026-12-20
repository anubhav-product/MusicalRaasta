import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DJEngine } from '../dj/engine.js'
import { AutoDJ, STYLES } from '../dj/autodj.js'
import { LIBRARY } from '../dj/library.js'
import { parseSet } from '../dj/prompt.js'
import { usePlayer } from '../player/context.js'
import djStatue from '../assets/statues/dj-new.webp'
import GodFigure from '../components/GodFigure.jsx'
import apollo from '../assets/gods/god-apollo.webp'
import athena from '../assets/gods/god-athena.webp'
import hermes from '../assets/gods/god-hermes.webp'

const COLORS = ['#ffc900', '#f5f3ef']
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function Slider({ label, value, min = 0, max = 1, step = 0.01, onChange, vertical, accent, onDouble, className = '' }) {
  return (
    <label className={`flex items-center gap-2 text-[9px] uppercase tracking-[0.2em] text-white/45 ${vertical ? 'flex-col' : ''} ${className}`}>
      <span>{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(+e.target.value)}
        onDoubleClick={onDouble}
        aria-label={label}
        className={vertical ? 'h-24 [direction:rtl] [writing-mode:vertical-lr]' : 'w-full'}
        style={{ accentColor: accent }}
      />
    </label>
  )
}

function Waveform({ deck, accent, tick }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    const w = c.clientWidth, h = c.clientHeight
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr }
    const g = c.getContext('2d')
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    const info = deck.info
    if (!info) return
    const dur = deck.duration
    const pos = deck.position
    // beat grid
    g.fillStyle = 'rgba(255,255,255,0.09)'
    const bl = deck.beatLen()
    for (let t = info.firstBeat; t < dur; t += bl) g.fillRect((t / dur) * w, 0, 1, h)
    // loop
    if (deck.loop) { g.fillStyle = `${accent}33`; g.fillRect((deck.loop.start / dur) * w, 0, ((deck.loop.end - deck.loop.start) / dur) * w, h) }
    // peaks
    const n = info.peaks.length
    for (let i = 0; i < n; i++) {
      const x = (i / n) * w
      const played = i / n < pos / dur
      g.fillStyle = played ? accent : 'rgba(255,255,255,0.32)'
      const ph = Math.max(1, info.peaks[i] * h * 0.92)
      g.fillRect(x, (h - ph) / 2, Math.max(1, w / n - 0.5), ph)
    }
    // cue + playhead
    g.fillStyle = '#fff'; g.fillRect((pos / dur) * w - 1, 0, 2, h)
    g.fillStyle = '#7dd3fc'; g.fillRect((deck.cue / dur) * w, 0, 2, 8)
  }, [deck, accent, tick])
  return (
    <canvas
      ref={ref}
      className="h-20 w-full cursor-pointer rounded-lg bg-black/40"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        deck.seek(((e.clientX - r.left) / r.width) * deck.duration)
      }}
    />
  )
}

function DeckPanel({ deck, other, engine, accent, tick, loading }) {
  const [, force] = useState(0)
  const rerender = () => force((n) => n + 1)
  const t = deck.track
  const btn = 'rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/80 transition hover:bg-white/10 active:scale-95'
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5" style={{ boxShadow: `inset 0 1px 0 ${accent}33` }}>
      <div className="flex items-center gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-semibold text-black" style={{ background: accent }}>{deck.name}</div>
        {t?.artwork && <img src={t.artwork} alt="" className="h-12 w-12 rounded-md object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-white">{loading ? 'Loading & analysing…' : t?.title ?? 'Empty deck — load a track from the library'}</p>
          <p className="truncate text-xs text-white/45">{t?.artist ?? ' '}</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-xl tabular-nums" style={{ color: accent }}>{deck.info ? deck.bpm.toFixed(1) : '--'}</p>
          <p className="text-[9px] uppercase tracking-[0.2em] text-white/35">BPM{deck.info?.key ? ` · ${deck.info.key.camelot} ${deck.info.key.name}` : ''}</p>
        </div>
      </div>

      <div className="mt-3"><Waveform deck={deck} accent={accent} tick={tick} /></div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-white/40">
        <span>{fmt(deck.position)}</span><span>-{fmt(Math.max(0, deck.duration - deck.position))}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={() => { deck.cuePress(); rerender() }}>Cue</button>
        <button className={btn} style={deck.playing ? { background: accent, color: '#000' } : undefined}
          onClick={async () => { await engine.resume(); if (deck.playing) deck.pause(); else deck.play(); rerender() }}>
          {deck.playing ? 'Pause' : 'Play'}
        </button>
        <button className={btn} onClick={() => { if (other.info) { deck.syncTo(other.bpm); rerender() } }}>Sync</button>
        <span className="mx-1 h-5 w-px bg-white/10" />
        {[2, 4, 8].map((b) => (
          <button key={b} className={btn} style={deck.loop && deck.loopBeats === b ? { background: accent, color: '#000' } : undefined}
            onClick={() => { deck.toggleLoop(b); rerender() }}>Loop {b}</button>
        ))}
        <button className={btn} onClick={() => { deck.setCue(); rerender() }}>Set cue</button>
      </div>

      <div className="mt-4 grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 sm:grid-cols-[auto_1fr_auto]">
        <div className="flex items-start gap-3">
          {['high', 'mid', 'low'].map((b) => (
            <div key={b} className="flex flex-col items-center gap-1">
              <Slider vertical label={b} min={-24} max={12} step={0.5} value={deck.eq[b]} accent={accent}
                onChange={(v) => { deck.setEq(b, v); rerender() }} onDouble={() => { deck.setEq(b, 0); rerender() }} />
              <button className="rounded px-1.5 py-0.5 text-[8px] uppercase tracking-widest"
                style={deck.kill[b] ? { background: '#ef4444', color: '#fff' } : { color: 'rgba(255,255,255,.4)', border: '1px solid rgba(255,255,255,.12)' }}
                onClick={() => { deck.setKill(b, !deck.kill[b]); rerender() }}>kill</button>
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-3">
          <Slider label="Filter  LP ◂ ▸ HP" value={deck.filterPos} accent={accent}
            onChange={(v) => { deck.setFilter(v); rerender() }} onDouble={() => { deck.setFilter(0.5); rerender() }} />
          <Slider label="Echo" value={deck.echo ?? 0} accent={accent} onChange={(v) => { deck.setEcho(v); rerender() }} />
          <Slider label={`Tempo ${((deck.rate - 1) * 100).toFixed(1)}%`} min={0.84} max={1.16} step={0.001} value={deck.rate} accent={accent}
            onChange={(v) => { deck.setRate(v); rerender() }} onDouble={() => { deck.setRate(1); rerender() }} />
        </div>
        <div className="col-span-2 flex justify-center sm:col-span-1">
          <Slider vertical label="Vol" min={0} max={1} step={0.01} value={deck.faderVal} accent={accent}
            onChange={(v) => { deck.setFader(v); rerender() }} />
        </div>
      </div>
    </section>
  )
}

function Library({ onLoad, onQueue, queued }) {
  const [q, setQ] = useState('')
  const [road, setRoad] = useState('all')
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase()
    return LIBRARY.filter((t) => (road === 'all' || t.roadId === road) &&
      (!n || `${t.title} ${t.artist} ${t.chapterName}`.toLowerCase().includes(n))).slice(0, 80)
  }, [q, road])
  return (
    <section className="flex h-[34rem] flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="text-[10px] uppercase tracking-[0.28em] text-white/50">Library · {LIBRARY.length} tracks</h2>
      <div className="mt-3 flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, artist, mood…"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/30 outline-none focus:border-white/30" />
        <select value={road} onChange={(e) => setRoad(e.target.value)} className="rounded-lg border border-white/10 bg-black/30 px-2 text-xs text-white/80">
          <option value="all">All</option><option value="within-you">Within You</option><option value="for-fun">For Fun</option>
        </select>
      </div>
      <ul className="mt-3 flex-1 space-y-1 overflow-y-auto pr-1" data-lenis-prevent>
        {rows.map((t) => (
          <li key={t.trackId} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
            <img src={t.artwork} alt="" loading="lazy" className="h-9 w-9 rounded object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-white/90">{t.title}</p>
              <p className="truncate text-[11px] text-white/40">{t.artist} · {t.chapterName}</p>
            </div>
            {onQueue && (
              <button onClick={() => onQueue(t)} disabled={queued.has(t.trackId)} aria-label={`Queue ${t.title} next`}
                className="h-7 rounded-md border border-[#ffc900]/50 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#ffc900] transition hover:bg-[#ffc900] hover:text-black disabled:opacity-30">{queued.has(t.trackId) ? 'Queued' : '+ Next'}</button>
            )}
            {[0, 1].map((d) => (
              <button key={d} onClick={() => onLoad(d, t)} aria-label={`Load on deck ${'AB'[d]}`}
                className="h-7 w-7 rounded-md text-[11px] font-semibold text-black transition hover:brightness-110 active:scale-95" style={{ background: COLORS[d] }}>{'AB'[d]}</button>
            ))}
          </li>
        ))}
        {!rows.length && <li className="p-4 text-sm text-white/40">Nothing matches.</li>}
      </ul>
    </section>
  )
}

/**
 * The stage: the DJ statue standing straight on the page background — no card, no border.
 * With a set running the platters spin, light beams sweep behind him, the statue bobs on
 * the beat and an equaliser runs under the booth.
 */
function Platter({ x, y, on, lv }) {
  return (
    <div className="absolute" style={{ left: `${x}%`, top: `${y}%`, width: '19.5%', transform: 'translate(-50%, -50%)' }} aria-hidden>
      <div style={{ transform: 'scaleY(0.3)' }}>
        <div className={`aspect-square rounded-full mix-blend-screen ${on ? 'platter-spin' : ''}`}
          style={{ background: 'conic-gradient(from 0deg, rgba(255,201,0,0) 0 62%, rgba(255,201,0,.95) 74%, rgba(255,201,0,0) 88%)', boxShadow: on ? `0 0 ${14 + lv * 36}px rgba(255,201,0,${0.25 + lv * 0.45})` : 'none', opacity: on ? 1 : 0 }} />
      </div>
    </div>
  )
}

function Stage({ live, level, status, platterA, platterB }) {
  const lv = Math.min(1, level * 1.5)
  return (
    <div className="relative mx-auto w-full max-w-xl">
      <div aria-hidden className={`beam-spin absolute left-1/2 top-[44%] aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2 mix-blend-screen transition-opacity duration-700 ${live ? 'opacity-100' : 'opacity-0'}`}
        style={{ background: 'conic-gradient(from 0deg, rgba(255,201,0,0) 0 8%, rgba(255,201,0,.16) 12%, rgba(255,201,0,0) 17% 50%, rgba(255,201,0,.11) 56%, rgba(255,201,0,0) 62%)', maskImage: 'radial-gradient(circle, #000 18%, transparent 60%)', WebkitMaskImage: 'radial-gradient(circle, #000 18%, transparent 60%)' }} />
      <div className="relative" style={{ transform: live ? `translateY(${-lv * 6}px)` : 'none', transition: 'transform 90ms ease-out' }}>
        <img src={djStatue} alt="A marble statue working a DJ controller" className="block w-full" decoding="async" style={{ WebkitMaskImage: 'linear-gradient(180deg,#000 90%,transparent 100%)', maskImage: 'linear-gradient(180deg,#000 90%,transparent 100%)' }} />
        <Platter x={15.3} y={86.2} on={platterA} lv={lv} />
        <Platter x={75.5} y={86.7} on={platterB} lv={lv} />
      </div>
      <div aria-hidden className="mt-3 flex h-8 items-end justify-between gap-[3px] px-[6%]">
        {Array.from({ length: 36 }).map((_, i) => (
          <span key={i} className={`w-full rounded-full bg-[#ffc900] ${live ? 'eq-live' : ''}`} style={{ height: live ? `${18 + ((Math.sin(i * 1.7) + 1) * 30) * (0.35 + lv)}%` : '8%', opacity: live ? 0.85 : 0.2, animationDelay: `${(i % 9) * 0.07}s` }} />
        ))}
      </div>
      <span className={`absolute left-0 top-0 flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold ${live ? 'bg-[#ffc900] text-black' : 'bg-white/10 text-white/70 backdrop-blur'}`}>
        <span className={`h-2 w-2 rounded-full ${live ? 'animate-pulse bg-black' : 'bg-white/40'}`} />{status}
      </span>
    </div>
  )
}

const MODES = [
  { id: 'master', god: 'Apollo', name: 'AI Master DJ', line: 'It picks the vibe, matches the songs and runs the night — and never stops.', img: apollo },
  { id: 'copilot', god: 'Athena', name: 'Co-Pilot', line: 'You choose what’s next. The AI blends it in.', img: athena },
  { id: 'manual', god: 'Hermes', name: 'Manual', line: 'Both decks, every knob. Your hands.', img: hermes },
]

// Vibes for the Master DJ: every stop of both roads is a segment of the library.
const SEGMENTS = (() => {
  const m = new Map()
  for (const t of LIBRARY) {
    if (!m.has(t.chapterSlug)) m.set(t.chapterSlug, { slug: t.chapterSlug, name: t.chapterName, road: t.roadId, count: 0 })
    m.get(t.chapterSlug).count++
  }
  return [...m.values()]
})()

function ModeCards({ mode, onPick }) {
  return (
    <div role="tablist" aria-label="DJ mode" className="grid gap-3 sm:grid-cols-3">
      {MODES.map((m) => {
        const on = mode === m.id
        return (
          <button key={m.id} role="tab" aria-selected={on} onClick={() => onPick(m.id)}
            className={`group relative h-44 overflow-hidden rounded-[1.6rem] border p-4 text-left transition ${on ? 'border-[#ffc900] bg-[#ffc900]/[0.08] shadow-[0_0_50px_-12px_rgba(255,201,0,.5)]' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
            <span className={`text-[10px] font-semibold uppercase tracking-[0.26em] ${on ? 'text-[#ffc900]' : 'text-white/45'}`}>{m.god}</span>
            <span className="mt-1 block max-w-[62%] font-sans-bold text-xl font-extrabold leading-tight tracking-tight">{m.name}</span>
            <span className="mt-2 block max-w-[58%] text-[12px] leading-snug text-white/55">{m.line}</span>
            <GodFigure src={m.img} alt="" still depth={0.6} className="pointer-events-none absolute -bottom-2 -right-1 h-[92%] w-[46%]" />
          </button>
        )
      })}
    </div>
  )
}

export default function DJ() {
  const { isPlaying, toggle } = usePlayer()
  const [engine, setEngine] = useState(null)
  const [tick, setTick] = useState(0)
  const [loading, setLoading] = useState([false, false])
  const [error, setError] = useState('')
  const [mode, setMode] = useState('master')
  const [style, setStyle] = useState('auto')
  const [vibe, setVibe] = useState([]) // chapter slugs; empty = all night
  const [promptText, setPromptText] = useState('')
  const [promptMsg, setPromptMsg] = useState('')
  const [log, setLog] = useState([])
  const [aiOn, setAiOn] = useState(false)
  const [level, setLevel] = useState(0)
  const [ambOn, setAmbOn] = useState(true)
  const ai = useRef(null)
  const [dj, setDj] = useState(null) // the AutoDJ, as state so rendering never reads a ref
  const auto = useRef(false)

  useEffect(() => { if (isPlaying) toggle() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const powering = useRef(false)
  const power = useCallback(async () => {
    if (powering.current) return // a double-click must not create two engines
    powering.current = true
    const e = new DJEngine()
    await e.resume()
    ai.current = new AutoDJ(e, LIBRARY, (ev) => setLog((l) => [ev, ...l].slice(0, 30)))
    setDj(ai.current)
    if (new URLSearchParams(location.search).has('debug')) window.__dj = { engine: e, ai: ai.current } // for audio QA only
    setEngine(e)
  }, [])

  useEffect(() => {
    if (!engine) return
    let raf, last = 0
    const loop = (t) => {
      if (t - last > 33) { last = t; setTick((n) => (n + 1) % 1e6); setLevel(engine.level()) }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); ai.current?.stop(); engine.destroy() }
  }, [engine])

  useEffect(() => { if (ai.current) { ai.current.style = style } }, [style, engine])

  const startAI = useCallback(async () => { setAiOn(true); await ai.current.start(style) }, [style])
  const stopAI = () => { ai.current?.stop({ silence: true }); setAiOn(false) }

  // The Master DJ runs by itself: entering the booth in this mode starts the set at once.
  useEffect(() => {
    if (engine && mode === 'master' && !auto.current) { auto.current = true; startAI() }
  }, [engine, mode, startAI])

  const loadTo = useCallback(async (d, track) => {
    setError('')
    setLoading((l) => l.map((v, i) => (i === d ? true : v)))
    try { await engine.decks[d].load(track) }
    catch (e) { setError(`Could not load “${track.title}” (${e?.message ?? 'decode failed'}). Try another.`) }
    finally { setLoading((l) => l.map((v, i) => (i === d ? false : v))) }
  }, [engine])

  const blend = (toB) => {
    const from = engine.cross, to = toB ? 1 : 0
    const dst = engine.decks[toB ? 1 : 0], src = engine.decks[toB ? 0 : 1]
    if (!dst.info) return
    if (!dst.playing) { if (src.info) dst.syncTo(src.bpm); dst.play() }
    engine.ramp(8000, (k) => engine.setCross(from + (to - from) * k), { ease: (k) => k * k * (3 - 2 * k) })
  }

  const pickMode = async (m) => {
    setMode(m)
    if (!ai.current) return
    if (m === 'manual') { if (aiOn) { ai.current.stop(); setAiOn(false) } return } // the music carries on under your control
    if (m === 'master') { ai.current.queue = []; ai.current.refresh(); if (!aiOn) await startAI() }
  }

  const buildFromPrompt = async () => {
    if (!promptText.trim() || !ai.current) return
    const r = parseSet(promptText, LIBRARY)
    if (r.slugs.length) { setVibe(r.slugs); ai.current.setSegment(r.slugs) }
    r.tracks.forEach((t) => ai.current.enqueue(t, false))
    const parts = []
    if (r.tracks.length) parts.push(`Queued ${r.tracks.length}: ${r.tracks.map((t) => t.title).join(' → ')}`)
    if (r.slugs.length) parts.push(`Vibe: ${r.slugs.map((x) => SEGMENTS.find((g) => g.slug === x)?.name ?? x).join(', ')}`)
    if (r.unmatched.length) parts.push(`Couldn’t place: “${r.unmatched.join('”, “')}”`)
    setPromptMsg(parts.join(' · ') || 'Nothing matched — try a song name or a mood like “late-night drive”.')
    if (!aiOn && (r.tracks.length || r.slugs.length)) await startAI()
    setPromptText('')
  }

  const chooseVibe = async (slug) => {
    const nx = slug === 'all' ? [] : vibe.includes(slug) ? vibe.filter((x) => x !== slug) : [...vibe, slug]
    setVibe(nx)
    ai.current.setSegment(nx)
    if (!aiOn) await startAI()
  }

  const [a, b] = engine?.decks ?? []
  const queue = dj?.queue ?? []
  const queued = new Set(queue.map((t) => t.trackId))
  const live = engine && (a.playing || b.playing)
  const status = !engine ? 'Booth is off' : aiOn ? (dj.transitioning ? 'AI blending…' : 'AI is mixing') : live ? 'Manual mix' : 'Ready'
  const next = dj?.next
  const liveTrack = dj ? dj.liveDeck.track : null
  const pill = (on) => `rounded-full px-4 py-1.5 text-xs transition ${on ? 'bg-[#ffc900] font-semibold text-black' : 'border border-white/15 text-white/70 hover:bg-white/10'}`

  if (!engine) {
    return (
      <main className="mx-auto grid max-w-7xl items-center gap-10 overflow-x-clip px-5 py-14 sm:px-8 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-2">
        <div>
          <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-white/70">The booth <span className="h-1 w-8 rounded-full bg-[#ffc900]" /></p>
          <h1 className="mt-5 font-sans-bold text-6xl font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-7xl">DJ Studio<span className="text-[#ffc900]">.</span></h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-white/65">
            Three ways to play across {LIBRARY.length} songs, each ruled by a god. Let <b className="text-white">Apollo</b>, the AI Master DJ, run
            a non-stop night; plan it with <b className="text-white">Athena</b> as co-pilot; or take both decks like <b className="text-white">Hermes</b>.
          </p>
          <button onClick={power} className="mt-9 rounded-full bg-[#ffc900] px-8 py-3.5 text-sm font-semibold text-black transition hover:-translate-y-0.5 active:scale-95">Enter the booth — start the AI set →</button>
          <p className="mt-4 text-xs text-white/40">Best with headphones. Songs are 30-second previews, so the AI plays each one through and blends to the next.</p>
        </div>
        <Stage live={false} level={0} status="Booth is off" />
      </main>
    )
  }

  const masterPanel = (
    <>
      <div className="mt-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-white/45">Describe your set</p>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); buildFromPrompt() }}>
          <input value={promptText} onChange={(e) => setPromptText(e.target.value)} placeholder="start with Kun Faya Kun, then something for a late drive"
            className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/30" />
          <button type="submit" className="rounded-full bg-[#ffc900] px-5 py-2.5 text-sm font-semibold text-black transition hover:-translate-y-0.5 active:scale-95">Build</button>
        </form>
        {promptMsg && <p className="mt-2 text-xs leading-relaxed text-white/50" role="status">{promptMsg}</p>}
      </div>
      <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.26em] text-white/45">Vibe — or choose your own</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button onClick={() => chooseVibe('all')} className={pill(!vibe.length)}>✦ AI picks the vibe</button>
        {!vibe.length && dj?.vibe && <span className="text-xs text-white/50">{dj.world === 'for-fun' ? 'Loud road' : 'Slow road'} · <b className="text-[#ffc900]">{dj.phaseName}</b> · {dj.vibeName(dj.vibe)}</span>}
      </div>
      {['within-you', 'for-fun'].map((r) => (
        <div key={r} className="mt-4">
          <p className="text-[10px] uppercase tracking-[0.22em] text-white/35">{r === 'within-you' ? 'Within You · the slow road' : 'For Fun · the loud road'}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SEGMENTS.filter((x) => x.road === r).map((x) => (
              <button key={x.slug} onClick={() => chooseVibe(x.slug)} className={pill(vibe.includes(x.slug))}>{x.name} <span className="opacity-50">{x.count}</span></button>
            ))}
          </div>
        </div>
      ))}
      <div className="mt-6 rounded-2xl border border-white/10 bg-black/30 p-4">
        <p className="text-[10px] uppercase tracking-[0.24em] text-white/45">{aiOn ? 'Now playing' : 'Ready'}</p>
        {liveTrack ? (
          <div className="mt-2 flex items-center gap-3">
            <img src={liveTrack.artwork} alt="" className="h-12 w-12 rounded-lg object-cover" />
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{liveTrack.title}</p><p className="truncate text-xs text-white/45">{liveTrack.artist}</p></div>
          </div>
        ) : <p className="mt-2 text-sm text-white/40">Starting…</p>}
        <p className="mt-3 text-[10px] uppercase tracking-[0.24em] text-white/45">Up next</p>
        <p className="mt-1 truncate text-sm text-white/70">{next ? `${next.t.title} · ${next.t.artist}` : 'The AI is choosing…'}</p>
        {next && <p className="mt-1 text-xs text-white/40">{Math.round(next.info.bpm)} BPM · key {next.info.key?.camelot} · {next.locked ? 'beat-locked' : 'blended by ear'} · enters from the top, on a phrase boundary</p>}
        {aiOn && next && dj.eta != null && !dj.transitioning && (
          <p className="mt-2 text-xs text-white/45">Blend in <b className="text-[#ffc900]">{Math.floor(dj.eta / 60)}:{String(Math.floor(dj.eta % 60)).padStart(2, '0')}</b> · {STYLES[dj.planStyle]?.label}{!next.locked ? ' · by ear (tempos too far to lock)' : ''}</p>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button onClick={() => { const v = !ambOn; setAmbOn(v); engine.amb.enable(v) }} aria-pressed={ambOn} className={`rounded-full border px-5 py-2.5 text-sm font-semibold transition ${ambOn ? 'border-[#ffc900] text-[#ffc900]' : 'border-white/20 text-white/60 hover:bg-white/10'}`}>Ambience {ambOn ? 'on' : 'off'}</button>
        <button disabled={!aiOn || !next} onClick={() => dj.forceNow('auto', true)} className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-30">Skip to next ▸▸</button>
        <button onClick={aiOn ? stopAI : startAI} className="rounded-full px-5 py-2.5 text-sm font-semibold text-black" style={{ background: aiOn ? '#fca5a5' : '#ffc900' }}>{aiOn ? 'Stop' : 'Resume the set'}</button>
      </div>
      <details className="mt-5 text-sm text-white/60">
        <summary className="cursor-pointer text-[11px] uppercase tracking-[0.24em] text-white/45">How this DJ thinks</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-white/50">
          <li>Plays a set, not a shuffle: eight-track cycles of warm-up, build, a real drop (riser, cut and impact), peak and breakdown, all inside one world so the vibe holds.</li>
          <li>The ambience bed is conducted by the set: a pad in the playing track’s key that thins out in the warm-up, opens through the build, ducks for the drop and swells in the breakdown.</li>
          <li>Digs the whole crate: every song is pre-measured, and the next one must lock on tempo, sit in a neighbouring key and land on the energy the shape calls for. It never loops a bar to fill time.</li>
          <li>Harmonic mixing: reads each track’s key and prefers neighbours on the Camelot wheel.</li>
          <li>Beat-matches only within ±3.5% so vocals never go chipmunk; otherwise it blends by ear with filter and echo.</li>
          <li>Phrase mixing: blends start on the beat, one bass at a time (bass-swap), with a limiter on the master.</li>
          <li>Follows a warm-up → build → peak → release energy arc, and varies the transition to fit the moment.</li>
          <li>Learns your taste: skips and queued picks shift what it plays next.</li>
          <li>Genre rules: a ghazal gets an emotive, echo-led blend; a floor-filler gets a club blend; a bass track gets a build and drop.</li>
          <li>Leaves each track on its quietest phrase (the breakdown), enters on a phrase boundary, then eases tempo back to natural pitch.</li>
          <li>The “describe your set” idea and several of these techniques are inspired by the open-source AI-DJ-Mixing-System (MIT licence). This is an independent browser implementation.</li>
        </ul>
      </details>
      <details className="mt-3 text-sm text-white/60">
        <summary className="cursor-pointer text-[11px] uppercase tracking-[0.24em] text-white/45">Fine-tune</summary>
        <p className="mt-3 text-[10px] uppercase tracking-[0.24em] text-white/45">Transition</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {[['auto', 'AI decides'], ...Object.entries(STYLES).map(([id, st]) => [id, st.label])].map(([id, l]) => <button key={id} onClick={() => setStyle(id)} className={pill(style === id)}>{l}</button>)}
        </div>
      </details>
    </>
  )

  const copilotPanel = (
    <>
      <div className="mb-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-white/45">Describe your set</p>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); buildFromPrompt() }}>
          <input value={promptText} onChange={(e) => setPromptText(e.target.value)} placeholder="start with Kun Faya Kun, then something for a late drive"
            className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/30" />
          <button type="submit" className="rounded-full bg-[#ffc900] px-5 py-2.5 text-sm font-semibold text-black transition hover:-translate-y-0.5 active:scale-95">Build</button>
        </form>
        {promptMsg && <p className="mt-2 text-xs leading-relaxed text-white/50" role="status">{promptMsg}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={aiOn ? stopAI : startAI} className="rounded-full px-6 py-3 text-sm font-semibold text-black transition hover:-translate-y-0.5 active:scale-95" style={{ background: aiOn ? '#fca5a5' : '#ffc900' }}>{aiOn ? 'Stop the set' : 'Start the set'}</button>
        <button disabled={!aiOn || !next} onClick={() => dj.forceNow('auto')} className="rounded-full border border-white/20 px-5 py-3 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-30">Blend now</button>
        <button disabled={!aiOn || !next} onClick={() => dj.forceNow('drop')} className="rounded-full border border-white/20 px-5 py-3 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-30">Drop now</button>
      </div>
      <div className="mt-5 rounded-2xl border border-white/10 bg-black/30 p-4">
        <p className="text-[10px] uppercase tracking-[0.24em] text-white/45">Up next</p>
        {next ? (
          <div className="mt-2 flex items-center gap-3">
            <img src={next.t.artwork} alt="" className="h-11 w-11 rounded-lg object-cover" />
            <div className="min-w-0"><p className="truncate text-sm">{next.t.title}</p>
              <p className="truncate text-xs text-white/45">{next.t.artist} · {Math.round(next.info.bpm)} BPM · {next.fromQueue ? 'your pick' : 'AI’s pick'}</p></div>
          </div>
        ) : <p className="mt-2 text-sm text-white/40">{aiOn ? 'Choosing…' : 'Start the set and the DJ lines up a track here.'}</p>}
      </div>
      <p className="mt-5 text-[10px] uppercase tracking-[0.24em] text-white/45">Transition</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {[['auto', 'AI decides'], ...Object.entries(STYLES).map(([id, st]) => [id, st.label])].map(([id, l]) => <button key={id} onClick={() => setStyle(id)} title={STYLES[id]?.inspired} className={pill(style === id)}>{l}</button>)}
      </div>
    </>
  )

  const cur = MODES.find((m) => m.id === mode)
  return (
    <main className="mx-auto max-w-7xl overflow-x-clip px-5 pb-20 pt-8 sm:px-8">
      <ModeCards mode={mode} onPick={pickMode} />

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="lg:sticky lg:top-24">
          <Stage live={!!live} level={level} status={status} platterA={a.playing} platterB={b.playing} />
          <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <span className="text-[10px] uppercase tracking-[0.24em] text-white/45">Level</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-yellow-300 to-red-500" style={{ width: `${Math.min(100, level * 140)}%` }} /></div>
            <div className="w-32"><Slider label="Master" value={engine.masterVal} max={1.2} accent="#f5f3ef" onChange={(v) => { engine.setMaster(v); setTick((n) => n + 1) }} /></div>
          </div>
        </div>

        <div className="space-y-5">
          <section className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-5 sm:p-7">
            <h2 className="font-sans-bold text-2xl font-extrabold tracking-tight">{cur.name}<span className="text-[#ffc900]">.</span> <span className="ml-1 text-sm font-medium text-white/40">{cur.god}</span></h2>
            <p className="mt-1 text-sm text-white/55">{cur.line}</p>
            <div className="mt-5">
              {mode === 'master' && masterPanel}
              {mode === 'copilot' && copilotPanel}
              {mode === 'manual' && (
                <div className="flex flex-wrap items-center gap-3">
                  <button onClick={() => blend(false)} className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">◂ Blend to A</button>
                  <button onClick={() => blend(true)} className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">Blend to B ▸</button>
                  <div className="min-w-40 flex-1"><Slider label="Crossfader" value={engine.cross} onChange={(v) => { engine.clearTasks(); engine.setCross(v); setTick((n) => n + 1) }} onDouble={() => engine.setCross(0.5)} accent="#f5f3ef" /></div>
                </div>
              )}
            </div>
          </section>

          {mode === 'copilot' && (
            <section className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-5 sm:p-7">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffc900]">Your queue · {queue.length}</h2>
              {queue.length ? (
                <ol className="mt-4 space-y-2">
                  {queue.map((t, i) => (
                    <li key={t.trackId} className="flex items-center gap-3 rounded-xl bg-black/30 p-2 pr-3">
                      <span className="w-5 text-center text-xs font-bold text-[#ffc900]">{i + 1}</span>
                      <img src={t.artwork} alt="" className="h-10 w-10 rounded-md object-cover" />
                      <div className="min-w-0 flex-1"><p className="truncate text-sm">{t.title}</p><p className="truncate text-xs text-white/40">{t.artist}</p></div>
                      {i > 0 && <button onClick={() => { dj.moveUp(t.trackId); setTick((n) => n + 1) }} aria-label="Move up" className="text-white/50 hover:text-white">↑</button>}
                      <button onClick={() => { dj.dequeue(t.trackId); setTick((n) => n + 1) }} aria-label="Remove" className="text-white/50 hover:text-white">✕</button>
                    </li>
                  ))}
                </ol>
              ) : <p className="mt-3 text-sm text-white/40">Empty — add songs with “+ Next” in the library below. Until then the AI chooses.</p>}
            </section>
          )}

          <section className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-5 sm:p-7">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffc900]">The DJ’s decisions</h2>
            <ol className="mt-4 max-h-60 space-y-3 overflow-y-auto pr-1" data-lenis-prevent>
              {!log.length && <li className="text-sm text-white/40">Every choice shows up here with the reason.</li>}
              {log.map((l) => (
                <li key={l.t + l.title} className="border-l-2 border-[#ffc900]/60 pl-3"><p className="text-sm">{l.title}</p><p className="mt-0.5 text-xs leading-snug text-white/50">{l.detail}</p></li>
              ))}
            </ol>
            <p className="mt-4 text-[11px] leading-relaxed text-white/30">A rule-based engine built on mixing techniques DJs like Fred again.. and club DJs have described in public — not trained on their sets, and not affiliated with them.</p>
          </section>
        </div>
      </div>

      {error && <p role="alert" className="mt-6 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-2 text-sm text-red-200">{error}</p>}

      {mode !== 'master' && (
        <>
          <h2 className="mb-4 mt-14 text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffc900]">Decks</h2>
          <div className="grid gap-5 lg:grid-cols-2">
            <DeckPanel deck={a} other={b} engine={engine} accent={COLORS[0]} tick={tick} loading={loading[0]} />
            <DeckPanel deck={b} other={a} engine={engine} accent={COLORS[1]} tick={tick} loading={loading[1]} />
          </div>
          <div className="mt-8"><Library onLoad={loadTo} onQueue={mode === 'copilot' ? (t) => { dj.enqueue(t); setTick((n) => n + 1) } : null} queued={queued} /></div>
        </>
      )}
    </main>
  )
}
