import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { chapterThumbs, getRoad, SITE, typeFor } from '../lib/roads.js'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

const Headphones3D = lazy(() => import('../components/Headphones3D.jsx'))

/** The closing page of a road: a 3D send-off, a receipt of every stop, and the other road. */
export default function EndPage({ roadId }) {
  const road = getRoad(roadId)
  const other = roadId === 'within-you' ? getRoad('for-fun') : getRoad('within-you')
  const reduced = usePrefersReducedMotion()
  const type = typeFor(roadId)
  const total = road.chapters.reduce((n, c) => n + c.songs.length, 0)
  const closing =
    roadId === 'within-you'
      ? 'That was all of it — what you inherited, what keeps you up, what broke, what stayed, and the songs somebody handed you through one earphone. Nothing here got fixed, and nothing here was ever supposed to. But you sat with it a while, and that counts for something. Come back whenever the hour gets late again.'
      : 'Ears ringing, voice gone, completely fine. That was every drop, every dusty bass line, and one long amber highway to come down on. Nothing got solved and nothing needed to be. The road is still here the next time you need out of your own head.'
  const fade = (i) => ({ initial: { opacity: 0, y: reduced ? 0 : 24 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.1 * i, duration: 0.7 } })

  return (
    <main className="min-h-svh bg-ink px-5 pb-24 pt-8 text-paper sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link to={road.base} state={{ direction: 'back' }} className="inline-flex rounded-full border border-white/15 px-4 py-2 text-[12px] text-paper/75 hover:bg-white/10">← {road.title}</Link>

        <section className="mt-10 grid items-center gap-8 lg:grid-cols-2">
          <div>
            <motion.p {...fade(0)} className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em]">End of the road <span className="h-1 w-8 rounded-full bg-gold" /></motion.p>
            <motion.h1 {...fade(1)} className={`mt-5 text-[clamp(3rem,8vw,6rem)] ${type.heading}`}>You made it<span className="text-gold">.</span></motion.h1>
            <motion.p {...fade(2)} className="mt-6 max-w-lg text-lg leading-relaxed text-paper/65">{closing}</motion.p>
            <motion.div {...fade(3)} className="mt-8 flex flex-wrap gap-3">
              <Link to={`${other.base}`} state={{ direction: 'forward' }} className="rounded-full bg-gold px-6 py-3 text-sm font-semibold text-ink transition hover:-translate-y-0.5">Take {other.title} →</Link>
              <Link to="/dj" className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold hover:bg-white/10">▶ Mix it in DJ Studio</Link>
              <a href={SITE.coffee} target="_blank" rel="noreferrer" className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold hover:bg-white/10">☕ Buy me a coffee</a>
            </motion.div>
          </div>
          <motion.div {...fade(2)} className="relative mx-auto aspect-square w-full max-w-lg">
            <div className="absolute inset-[8%] rounded-full bg-gold" />
            <Suspense fallback={null}><Headphones3D className="absolute inset-0" /></Suspense>
          </motion.div>
        </section>

        <section className="mt-20">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">Your drive · {road.chapters.length} stops · {total} songs</h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {road.chapters.map((c, i) => (
              <li key={c.slug}>
                <Link to={`${road.base}/${c.slug}`} className="group flex items-center gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-3 transition hover:bg-white/[0.07]">
                  <img src={chapterThumbs(roadId, c.slug)[0]} alt="" className="h-16 w-16 rounded-2xl object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-bold text-gold">{String(i + 1).padStart(2, '0')}</span>
                    <span className="block truncate font-sans-bold font-bold">{c.name}</span>
                  </span>
                  <span className="pr-2 text-paper/40 transition group-hover:translate-x-1 group-hover:text-gold">→</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
        <p className="mt-16 text-center text-xs text-paper/35">Songs chosen by {SITE.author.name} — {SITE.author.deva}</p>
      </div>
    </main>
  )
}
