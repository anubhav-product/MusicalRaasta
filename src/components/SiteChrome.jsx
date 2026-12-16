import { Link, NavLink, useLocation } from 'react-router-dom'
import { SITE } from '../lib/roads.js'

const link = ({ isActive }) =>
  `rounded-full px-4 py-2 text-[13px] transition ${isActive ? 'bg-white/10 text-paper' : 'text-paper/65 hover:text-paper'}`

/** The one header every page shares (chapters are the only full-bleed exception). */
export function SiteNav() {
  const { pathname } = useLocation()
  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-ink/75 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8" aria-label="Main">
        <Link to="/" className="font-sans-bold text-lg font-extrabold tracking-tight">Musical Raasta<span className="text-gold">.</span></Link>
        <div className="hidden items-center gap-1 md:flex">
          <NavLink to="/" end className={link}>Home</NavLink>
          <NavLink to="/within-you" className={link}>Within You</NavLink>
          <NavLink to="/for-fun" className={link}>For Fun</NavLink>
          <NavLink to="/dj" className={link}>DJ Studio</NavLink>
        </div>
        {pathname === '/dj'
          ? <Link to="/" className="rounded-full border border-white/15 px-5 py-2.5 text-[13px] font-semibold hover:bg-white/10">← Roads</Link>
          : <Link to="/dj" className="rounded-full bg-gold px-5 py-2.5 text-[13px] font-semibold text-ink transition hover:-translate-y-0.5">DJ Studio →</Link>}
      </nav>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.06] bg-ink px-5 py-12 sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-sans-bold text-xl font-extrabold">Musical Raasta<span className="text-gold">.</span></p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-paper/45">Songs for every stage of life, chosen by {SITE.author.name} — {SITE.author.deva}.</p>
        </div>
        <div className="grid grid-cols-2 gap-x-14 gap-y-2 text-sm text-paper/60">
          <Link to="/within-you" className="hover:text-paper">Within You</Link>
          <Link to="/dj" className="hover:text-paper">DJ Studio</Link>
          <Link to="/for-fun" className="hover:text-paper">For Fun</Link>
          <a href={SITE.coffee} target="_blank" rel="noreferrer" className="hover:text-paper">Buy me a coffee</a>
        </div>
      </div>
    </footer>
  )
}
