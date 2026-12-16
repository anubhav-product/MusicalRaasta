import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { DJEngine } from '../dj/engine.js'
import { AutoDJ, STYLES } from '../dj/autodj.js'
import { LIBRARY } from '../dj/library.js'
import { usePlayer } from '../player/context.js'

const Headphones3D = lazy(() => import('../components/Headphones3D.jsx'))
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
          <p className="text-[9px] uppercase tracking-[0.2em] text-white/35">BPM</p>
        </div>
      </div>

      <div className="mt-3"><Waveform deck={deck} accent={accent} tick={tick} /></div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-white/40">
        <span>{fmt(deck.position)}</span><span>-{fmt(Math.max(0, deck.duration - deck.position))}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={() => { deck.cuePress(); rerender() }}>Cue</button>
        <button className={btn} style={deck.playing ? { background: accent, color: '#000' } : undefined}
          onClick={async () => { await engine.resume(); deck.playing ? deck.pause() : deck.play(); rerender() }}>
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
          <Slider vertical label="Vol" min={0} max={1} step={0.01} value={deck.faderVal ?? 1} accent={accent}
            onChange={(v) => { deck.faderVal = v; deck.setFader(v); rerender() }} />
        </div>
      </div>
    </section>
  )
}

function Library({ onLoad }) {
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

export default function DJ() {
  const { isPlaying, toggle } = usePlayer()
  const [engine, setEngine] = useState(null)
  const [tick, setTick] = useState(0)
  const [loading, setLoading] = useState([false, false])
  const [error, setError] = useState('')
  const [mode, setMode] = useState('manual')
  const [style, setStyle] = useState('auto')
  const [log, setLog] = useState([])
  const [aiOn, setAiOn] = useState(false)
  const [level, setLevel] = useState(0)
  const ai = useRef(null)

  // The site's own player and the booth should never talk over each other.
  useEffect(() => { if (isPlaying) toggle() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const power = useCallback(async () => {
    const e = new DJEngine()
    await e.resume()
    ai.current = new AutoDJ(e, LIBRARY, (ev) => setLog((l) => [ev, ...l].slice(0, 30)))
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

  const startAI = async () => {
    setAiOn(true)
    await ai.current.start(style)
  }
  const stopAI = () => { ai.current?.stop(); setAiOn(false) }
  const [setLen, setSetLen] = useState(75)
  useEffect(() => { if (ai.current) ai.current.style = style }, [style])
  useEffect(() => { if (ai.current) ai.current.setLength = setLen }, [setLen, engine])

  if (!engine) {
    return (
      <main className="mx-auto grid min-h-svh max-w-6xl items-center gap-8 px-6 py-16 lg:grid-cols-2">
        <div>
          <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-white/70">The booth <span className="h-1 w-8 rounded-full bg-[#ffc900]" /></p>
          <h1 className="mt-5 font-sans-bold text-6xl font-extrabold leading-[0.95] tracking-[-0.035em] text-[#f5f3ef] sm:text-7xl">DJ Studio<span className="text-[#ffc900]">.</span></h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-white/65">
            Two decks, a crossfader, three-band EQ with kills, a filter, echo, loops and tempo sync — mixing the
            same {LIBRARY.length} songs from both roads. Or switch on the AI&nbsp;DJ and let it run the set.
          </p>
          <button onClick={power} className="mt-9 rounded-full bg-[#ffc900] px-8 py-3.5 text-sm font-semibold text-black transition hover:-translate-y-0.5 active:scale-95">Enter the booth →</button>
          <p className="mt-5 text-xs text-white/40">Best with headphones. Songs are 30-second previews, so mixes are short and sharp.</p>
          <Link to="/" className="mt-8 inline-block text-xs text-white/50 hover:text-white">← Back to the roads</Link>
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-md">
          <div className="absolute inset-[8%] rounded-full bg-[#ffc900]" />
          <Suspense fallback={null}><Headphones3D className="absolute inset-0" /></Suspense>
        </div>
      </main>
    )
  }

  const [a, b] = engine.decks
  const tab = (id, label) => (
    <button onClick={() => setMode(id)} className={`rounded-full px-4 py-1.5 text-[10px] uppercase tracking-[0.24em] transition ${mode === id ? 'bg-[#ffc900] text-black' : 'text-white/55 hover:text-white'}`}>{label}</button>
  )

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-8">
      <header className="flex flex-wrap items-center gap-4">
        <Link to="/" className="rounded-full border border-white/10 px-4 py-2 text-[10px] uppercase tracking-[0.24em] text-white/55 hover:text-white">← Roads</Link>
        <h1 className="font-sans-bold font-extrabold tracking-tight text-3xl text-[#f5f3ef]">DJ <span className="text-[#ffc900]">Studio.</span></h1>
        <div className="ml-auto flex items-center gap-1 rounded-full border border-white/10 bg-black/30 p-1">{tab('manual', 'Manual')}{tab('ai', 'AI DJ')}</div>
        <div className="flex items-center gap-3">
          <div className="h-2 w-28 overflow-hidden rounded-full bg-white/10" aria-label="Master level"><div className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-yellow-300 to-red-500" style={{ width: `${Math.min(100, level * 140)}%` }} /></div>
          <Slider label="Master" value={engine.master.gain.value} max={1.2} accent="#f5f3ef" onChange={(v) => { engine.setMaster(v); setTick((n) => n + 1) }} />
        </div>
      </header>

      {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-2 text-sm text-red-200">{error}</p>}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <DeckPanel deck={a} other={b} engine={engine} accent={COLORS[0]} tick={tick} loading={loading[0]} />
        <DeckPanel deck={b} other={a} engine={engine} accent={COLORS[1]} tick={tick} loading={loading[1]} />
      </div>

      <div className="mt-5 flex flex-col items-stretch gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center">
        <button onClick={() => blend(false)} className="rounded-lg border border-white/12 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-white/80 hover:bg-white/10">◂ Blend to A</button>
        <div className="flex-1">
          <Slider label="Crossfader" value={engine.cross} onChange={(v) => { engine.clearTasks(); engine.setCross(v); setTick((n) => n + 1) }} onDouble={() => engine.setCross(0.5)} accent="#f5f3ef" />
        </div>
        <button onClick={() => blend(true)} className="rounded-lg border border-white/12 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-white/80 hover:bg-white/10">Blend to B ▸</button>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        {mode === 'manual' ? <Library onLoad={loadTo} /> : (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-[10px] uppercase tracking-[0.28em] text-white/50">AI DJ · AutoMix</h2>
              <button onClick={aiOn ? stopAI : startAI}
                className="ml-auto rounded-full px-6 py-2.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-black transition active:scale-95"
                style={{ background: aiOn ? '#fca5a5' : '#ffc900' }}>{aiOn ? 'Stop the set' : 'Start the set'}</button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-white/60">
              It picks each next track by measured tempo and energy, follows a warm-up → build → peak → release arc, locks the
              beat grids, and chooses a transition that fits the moment. You can still touch any control — it simply keeps mixing.
            </p>
            <div className="mt-4">
              <p className="text-[10px] uppercase tracking-[0.24em] text-white/45">Time per track</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[[30, '30s · as is'], [60, '1 min'], [90, '1½ min'], [120, '2 min']].map(([v, l]) => (
                  <button key={v} onClick={() => setSetLen(v)} className={`rounded-full px-4 py-1.5 text-xs transition ${setLen === v ? 'bg-[#ffc900] font-semibold text-black' : 'border border-white/15 text-white/70 hover:bg-white/10'}`}>{l}</button>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-snug text-white/35">Songs are 30-second previews, so the DJ loops the hook and builds tension to run longer. Full-length audio can’t be mixed in a browser.</p>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[['auto', { label: 'Auto — let the DJ decide', inspired: 'Chooses per transition from the four below' }], ...Object.entries(STYLES)].map(([id, s]) => (
                <button key={id} onClick={() => setStyle(id)} className={`rounded-xl border p-3 text-left transition ${style === id ? 'border-[#ffc900] bg-[#ffc900]/10' : 'border-white/10 hover:border-white/25'}`}>
                  <span className="block text-sm text-white">{s.label}</span>
                  <span className="mt-1 block text-[11px] leading-snug text-white/45">{s.inspired}</span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-white/35">
              Honest note: this is a rule-based engine built on mixing techniques DJs like Fred again.. and club DJs have talked about in public. It is not trained on their sets, and it is not affiliated with them.
            </p>
          </section>
        )}

        <section className="flex h-[34rem] flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[10px] uppercase tracking-[0.28em] text-white/50">{mode === 'ai' ? 'The DJ’s decisions' : 'Quick guide'}</h2>
          {mode === 'ai' ? (
            <ol className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1" data-lenis-prevent>
              {!log.length && <li className="text-sm text-white/40">Start the set and every choice shows up here, with the reason.</li>}
              {log.map((l) => (
                <li key={l.t + l.title} className="border-l-2 border-[#ffc900]/60 pl-3">
                  <p className="text-sm text-white">{l.title}</p><p className="mt-0.5 text-xs leading-snug text-white/50">{l.detail}</p>
                </li>
              ))}
            </ol>
          ) : (
            <ul className="mt-3 space-y-3 text-sm leading-relaxed text-white/60">
              <li><b className="text-white/85">1 · Load</b> a track on each deck (A / B in the library).</li>
              <li><b className="text-white/85">2 · Sync</b> deck B to A so the tempos match, then press play on both.</li>
              <li><b className="text-white/85">3 · Blend</b> — kill the incoming bass, move the crossfader, then swap the lows at the midpoint so two basslines never fight.</li>
              <li><b className="text-white/85">4 · Colour</b> with filter sweeps, echo-outs and loops to build a drop. Double-click any knob to reset it.</li>
              <li className="text-white/40">Tip: “Blend to B” does a beat-aware 8-second equal-power crossfade for you.</li>
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
