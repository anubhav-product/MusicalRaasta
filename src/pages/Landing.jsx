import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ROADS, allStops, chapterThumbs, siteTotals, SITE, hindiFor } from '../lib/roads.js'
import GodFigure from '../components/GodFigure.jsx'
import apollo from '../assets/gods/god-apollo.webp'
import hermesImg0 from '../assets/gods/god-hermes.webp'
import slayer from '../assets/gods/god-slayer.webp'
import loud from '../assets/gods/god-loud.webp'
import within from '../assets/gods/god-within.webp'
import athenaImg from '../assets/gods/god-athena.webp'
import bust from '../assets/statues/bust.jpg'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

const rise = (reduced, i = 0) => ({
  initial: reduced ? { opacity: 0 } : { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-8% 0px' },
  transition: { delay: i * 0.08, duration: 0.7, ease: [0.22, 1, 0.36, 1] },
})

const Gold = () => <span className="text-gold">.</span>

function Pill({ to, children, variant = 'gold', ...rest }) {
  const base = 'inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition hover:-translate-y-0.5 active:scale-95'
  const look = variant === 'gold' ? 'bg-gold text-ink hover:brightness-105' : 'border border-white/20 text-paper hover:bg-white/10'
  return <Link to={to} className={`${base} ${look}`} {...rest}>{children}</Link>
}

function Hero({ totals, reduced }) {
  return (
    <section className="relative isolate overflow-hidden pb-16 pt-12 sm:pt-16">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <motion.p {...rise(reduced)} className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-paper/80">
            Music studio <span className="h-1 w-8 rounded-full bg-gold" />
          </motion.p>
          <motion.h1 {...rise(reduced, 1)} className="mt-5 font-sans-bold text-[clamp(3rem,8.5vw,6.6rem)] font-extrabold leading-[0.98] tracking-[-0.035em]">
            Two roads, <br />one playlist<Gold />
          </motion.h1>
          <motion.p {...rise(reduced, 2)} lang="hi" className="mt-4 font-deva text-2xl text-gold/90">दो रास्ते, एक प्लेलिस्ट</motion.p>
          <motion.p {...rise(reduced, 3)} className="mt-6 max-w-xl text-lg leading-relaxed text-paper/65">
            A listening space for every stage of life. One road goes quiet and asks you to feel it, one goes loud and lets
            you put it down. Pick a road — or mix both in the DJ studio.
          </motion.p>
          <motion.div {...rise(reduced, 4)} className="mt-9 flex flex-wrap gap-3">
            <Pill to="#roads" onClick={(e) => { e.preventDefault(); document.getElementById('roads')?.scrollIntoView({ behavior: 'smooth' }) }}>Take a road →</Pill>
            <Pill to="/dj" variant="ghost">▶ Open DJ Studio</Pill>
          </motion.div>
          <motion.dl {...rise(reduced, 5)} className="mt-12 flex gap-10">
            {[['Roads', totals.roads], ['Stops', totals.stops], ['Songs', totals.songs]].map(([k, v]) => (
              <div key={k}><dt className="text-[11px] uppercase tracking-[0.22em] text-paper/45">{k}</dt><dd className="font-sans-bold text-3xl font-bold">{v}</dd></div>
            ))}
          </motion.dl>
        </div>
        <motion.div {...rise(reduced, 2)} className="relative mx-auto w-full max-w-[30rem] overflow-hidden rounded-[2rem] bg-ink">
          <img src={bust} alt="A marble statue in neon shades against a yellow sun" className="w-full mix-blend-lighten" />
        </motion.div>
      </div>
    </section>
  )
}

function Roads({ reduced }) {
  return (
    <section id="roads" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
      <motion.p {...rise(reduced)} className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">Choose your road</motion.p>
      <motion.h2 {...rise(reduced, 1)} className="mt-3 max-w-2xl font-sans-bold text-4xl font-extrabold tracking-tight sm:text-5xl">Whatever you’re feeling, there’s a road for it<Gold /></motion.h2>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {Object.values(ROADS).map((road, i) => {
          const songs = road.chapters.reduce((n, c) => n + c.songs.length, 0)
          return (
            <motion.div key={road.id} {...rise(reduced, i)}>
              <Link to={road.base} state={{ direction: 'forward' }} className="group relative block overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.03]">
                <div className="relative h-80 overflow-hidden">
                  <div aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 55% 80% at 74% 55%, rgba(255,201,0,.16), rgba(255,201,0,0) 70%)' }} />
                  <span aria-hidden className="absolute -left-2 bottom-2 select-none font-sans-bold text-[9rem] font-extrabold leading-none tracking-tighter text-transparent [-webkit-text-stroke:1.5px_rgba(245,243,239,.10)]">{String(i + 1).padStart(2, '0')}</span>
                  <GodFigure src={road.id === 'for-fun' ? loud : within} alt="" sun={false} className="pointer-events-none absolute bottom-0 right-3 h-[96%] w-[46%] transition duration-700 group-hover:scale-[1.03]" />
                  <span className="absolute left-5 top-5 rounded-full bg-gold px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-ink">{road.tagline}</span>
                </div>
                <div className="p-7">
                  <h3 className="font-serif-hd text-4xl font-semibold">{road.title}</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-paper/60">{road.blurb}</p>
                  <div className="mt-6 flex items-center justify-between text-sm">
                    <span className="text-paper/45">{road.chapters.length} stops · {songs} songs</span>
                    <span className="inline-flex items-center gap-2 font-semibold text-gold transition group-hover:gap-3">Take this road →</span>
                  </div>
                </div>
              </Link>
            </motion.div>
          )
        })}
      </div>
    </section>
  )
}

const GODS = [
  { name: 'Apollo', role: 'AI Master DJ', line: 'Runs the whole night. Never stops.', img: apollo },
  { name: 'Athena', role: 'Co-Pilot', line: 'You pick the song. She plans the blend.', img: athenaImg },
  { name: 'Hermes', role: 'Manual', line: 'Quick hands. Both decks are yours.', img: hermesImg0 },
  { name: 'The Slayer', role: 'For Fun', line: 'Wings out, sword down. The loud road’s patron.', img: slayer },
]

function Gods({ reduced }) {
  return (
    <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
      <motion.p {...rise(reduced)} className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">Behind the decks</motion.p>
      <motion.h2 {...rise(reduced, 1)} className="mt-3 max-w-2xl font-sans-bold text-4xl font-extrabold tracking-tight sm:text-5xl">Meet the gods in the booth<Gold /></motion.h2>
      <ul className="mt-12 grid grid-cols-2 gap-x-4 gap-y-12 lg:grid-cols-4">
        {GODS.map((g, i) => (
          <motion.li key={g.name} {...rise(reduced, i * 0.6)} className="text-center">
            <GodFigure src={g.img} alt={g.name} fade className="mx-auto h-64 w-full max-w-[16rem] sm:h-80" depth={0.8} />
            <p className="mt-4 font-sans-bold text-xl font-extrabold">{g.name}</p>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">{g.role}</p>
            <p className="mx-auto mt-2 max-w-[14rem] text-sm leading-relaxed text-paper/55">{g.line}</p>
          </motion.li>
        ))}
      </ul>
    </section>
  )
}

function Stops({ reduced }) {
  const stops = useMemo(() => allStops(), [])
  return (
    <section id="stops" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
      <motion.p {...rise(reduced)} className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">Twelve stops</motion.p>
      <motion.h2 {...rise(reduced, 1)} className="mt-3 font-sans-bold text-4xl font-extrabold tracking-tight sm:text-5xl">Jump straight in<Gold /></motion.h2>
      <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stops.map(({ roadId, road, chapter }, i) => (
          <motion.li key={`${roadId}/${chapter.slug}`} {...rise(reduced, (i % 4) * 0.5)}>
            <Link to={`${road.base}/${chapter.slug}`} state={{ direction: 'forward' }} className="group relative block aspect-[4/5] overflow-hidden rounded-3xl">
              <img src={chapterThumbs(roadId, chapter.slug)[0]} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/20 to-transparent" />
              <span className="absolute left-3 top-3 rounded-full bg-ink/70 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-gold backdrop-blur">{road.title}</span>
              <div className="absolute inset-x-4 bottom-4">
                {hindiFor(chapter.slug) && <p lang="hi" className="font-deva text-sm text-gold">{hindiFor(chapter.slug)}</p>}
                <p className="font-sans-bold text-lg font-bold leading-tight">{chapter.name}</p>
                <p className="mt-1 text-xs text-paper/55">{chapter.songs.length} songs</p>
              </div>
            </Link>
          </motion.li>
        ))}
      </ul>
    </section>
  )
}

function DJBand({ reduced }) {
  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
      <motion.div {...rise(reduced)} className="grid items-center gap-8 overflow-hidden rounded-[2rem] bg-gold p-8 text-ink sm:p-12 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.3em]">New · DJ Studio</p>
          <h2 className="mt-3 font-sans-bold text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-5xl">Mix it yourself, or let the AI DJ play<span className="text-paper">.</span></h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink/75">Two decks, EQ, filter, echo, loops and tempo sync across all {siteTotals().songs} songs. Or start AutoMix and watch it explain every transition.</p>
          <Link to="/dj" className="mt-7 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper transition hover:-translate-y-0.5">Enter the booth →</Link>
        </div>
        <div aria-hidden className="flex items-end justify-center gap-1.5 md:justify-end">
          {[40, 75, 55, 95, 65, 85, 45, 70, 35, 60].map((h, i) => (
            <span key={i} className="eq-bar w-3 rounded-full bg-ink sm:w-4" style={{ height: `${h * 1.6}px`, animationDelay: `${i * 0.11}s` }} />
          ))}
        </div>
      </motion.div>
    </section>
  )
}

function About({ reduced }) {
  return (
    <section id="about" className="mx-auto max-w-4xl px-5 py-24 text-center sm:px-8">
      <motion.p {...rise(reduced)} className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">The name</motion.p>
      <motion.h2 {...rise(reduced, 1)} className="mt-4 font-serif-hd text-5xl font-semibold sm:text-6xl"><span lang="hi" className="font-deva">रास्ता</span> · <span lang="hi" className="font-deva">अनुभव</span></motion.h2>
      <motion.p {...rise(reduced, 2)} className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-paper/65">
        <em>Raasta</em> is the road this site is built as. <em>{SITE.author.name}</em> — {SITE.author.deva} — is the Hindi word for experience,
        and the name of the person whose experience picked every song here.
      </motion.p>
    </section>
  )
}

export default function Landing() {
  const reduced = usePrefersReducedMotion()
  const totals = useMemo(() => siteTotals(), [])
  return (
    <main className="relative overflow-hidden bg-ink text-paper">
      <Hero totals={totals} reduced={reduced} />
      <Roads reduced={reduced} />
      <Gods reduced={reduced} />
      <Stops reduced={reduced} />
      <DJBand reduced={reduced} />
      <About reduced={reduced} />
    </main>
  )
}
