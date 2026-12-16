import { lazy, Suspense, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ROADS, allStops, chapterThumbs, siteTotals, SITE, hindiFor } from '../lib/roads.js'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

const Headphones3D = lazy(() => import('../components/Headphones3D.jsx'))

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

function Nav() {
  return (
    <header className="absolute inset-x-0 top-0 z-30">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8" aria-label="Main">
        <Link to="/" className="font-sans-bold text-lg font-extrabold tracking-tight">Musical Raasta<Gold /></Link>
        <div className="hidden items-center gap-8 text-[13px] text-paper/75 md:flex">
          <a href="#roads" className="hover:text-paper">Roads</a>
          <a href="#stops" className="hover:text-paper">Stops</a>
          <Link to="/dj" className="hover:text-paper">DJ Studio</Link>
          <a href="#about" className="hover:text-paper">About</a>
        </div>
        <Link to="/dj" className="rounded-full bg-gold px-5 py-2.5 text-[13px] font-semibold text-ink transition hover:brightness-105">Open DJ Studio →</Link>
      </nav>
    </header>
  )
}

/** A marble bust in over-ear headphones and shades, drawn as vector so it stays crisp. */
function Bust() {
  return (
    <svg viewBox="0 0 400 440" role="img" aria-label="A marble bust wearing yellow headphones and sunglasses" className="h-full w-full">
      <defs>
        <linearGradient id="mb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbfaf6" /><stop offset="1" stopColor="#c9c5bb" /></linearGradient>
        <linearGradient id="mb2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#efece4" /><stop offset="1" stopColor="#aaa69b" /></linearGradient>
        <linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd84a" /><stop offset="1" stopColor="#e8a900" /></linearGradient>
      </defs>
      {/* shoulders + drape */}
      <path d="M20 440 C30 350 110 322 200 322 C290 322 370 350 380 440Z" fill="url(#mb2)" />
      <path d="M120 440 C140 380 170 340 200 330 C230 340 260 380 280 440Z" fill="#d9d5ca" opacity=".7" />
      <path d="M60 440 C80 392 120 358 160 346 M340 440 C320 392 280 358 240 346" stroke="#a9a598" strokeWidth="3" fill="none" opacity=".6" />
      {/* neck */}
      <path d="M165 290 h70 v50 c-20 18 -50 18 -70 0z" fill="#d6d2c7" />
      {/* hair curls */}
      {[[118,150,34],[150,108,38],[200,94,40],[250,108,38],[282,150,34],[104,196,26],[296,196,26],[170,86,28],[232,86,28]].map(([x,y,r],i)=>(
        <circle key={i} cx={x} cy={y} r={r} fill="url(#mb)" stroke="#bdb9ae" strokeWidth="2" />
      ))}
      {/* face */}
      <path d="M122 170 C122 112 278 112 278 170 L274 232 C270 286 236 318 200 318 C164 318 130 286 126 232Z" fill="url(#mb)" />
      {/* beard */}
      <path d="M126 222 C128 296 168 336 200 336 C232 336 272 296 274 222 C262 262 236 276 200 276 C164 276 138 262 126 222Z" fill="#efece4" stroke="#bdb9ae" strokeWidth="2" />
      {[150,172,200,228,250].map((x,i)=>(<path key={i} d={`M${x} 280 q${i%2?6:-6} 22 0 40`} stroke="#c3bfb3" strokeWidth="2.5" fill="none" />))}
      <path d="M176 262 q24 14 48 0" stroke="#b5b1a5" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* nose */}
      <path d="M200 178 v52 q-14 8 -18 2 M200 230 q14 8 18 2" stroke="#b9b5a9" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* sunglasses */}
      <rect x="132" y="178" width="62" height="42" rx="18" fill="url(#gl)" stroke="#c78f00" strokeWidth="3" />
      <rect x="206" y="178" width="62" height="42" rx="18" fill="url(#gl)" stroke="#c78f00" strokeWidth="3" />
      <path d="M194 192 h12" stroke="#c78f00" strokeWidth="4" />
      <path d="M142 188 q14 -4 26 2" stroke="#fff" strokeOpacity=".55" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* headphones */}
      <path d="M112 196 C100 80 300 80 288 196" fill="none" stroke="url(#gl)" strokeWidth="16" strokeLinecap="round" />
      <rect x="86" y="170" width="38" height="78" rx="19" fill="url(#gl)" stroke="#c78f00" strokeWidth="3" />
      <rect x="276" y="170" width="38" height="78" rx="19" fill="url(#gl)" stroke="#c78f00" strokeWidth="3" />
      <rect x="96" y="186" width="14" height="46" rx="7" fill="#c78f00" opacity=".35" />
      <rect x="290" y="186" width="14" height="46" rx="7" fill="#c78f00" opacity=".35" />
    </svg>
  )
}

function Hero({ totals, reduced }) {
  return (
    <section className="relative isolate overflow-hidden pb-16 pt-28 sm:pt-36">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[40rem] w-[40rem] rounded-full bg-gold/[0.07] blur-3xl" />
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
        <motion.div {...rise(reduced, 2)} className="relative mx-auto aspect-square w-full max-w-[34rem]">
          <div className="absolute inset-[6%] rounded-full bg-gold" />
          <div className="absolute inset-x-[2%] inset-y-[6%]"><Suspense fallback={<div className="absolute inset-x-[14%] bottom-[8%] top-[4%]"><Bust /></div>}><Headphones3D className="h-full w-full" /></Suspense></div>
          <div className="absolute inset-0 rounded-full" style={{ clipPath: 'inset(0 0 0 0)' }} aria-hidden />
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
          const hero = chapterThumbs(road.id, road.chapters[0].slug)[2] ?? chapterThumbs(road.id, road.chapters[0].slug)[0]
          const songs = road.chapters.reduce((n, c) => n + c.songs.length, 0)
          return (
            <motion.div key={road.id} {...rise(reduced, i)}>
              <Link to={road.base} state={{ direction: 'forward' }} className="group relative block overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.03]">
                <div className="relative h-72 overflow-hidden">
                  <img src={hero} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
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
      <Nav />
      <Hero totals={totals} reduced={reduced} />
      <Roads reduced={reduced} />
      <Stops reduced={reduced} />
      <DJBand reduced={reduced} />
      <About reduced={reduced} />
      <footer className="border-t border-white/10 px-5 py-8 text-center text-xs text-paper/40">Musical Raasta · curated by {SITE.author.name}</footer>
    </main>
  )
}
