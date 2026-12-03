import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValueEvent, useReducedMotion, useScroll, type Variants } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { LogoMark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/common/ThemeToggle'

const EASE = [0.22, 1, 0.36, 1] as const

function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.7, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  )
}

const wordVariants: Variants = {
  hidden: { opacity: 0, y: '60%' },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE, delay: 0.1 + i * 0.07 } }),
}

function Headline({ lines }: { lines: { text: string; accent?: boolean }[] }) {
  let n = 0
  return (
    <h1 className="text-5xl font-bold leading-[1.05] tracking-tight text-ink sm:text-6xl lg:text-7xl">
      {lines.map((line, li) => (
        <span key={li} className="block">
          {line.text.split(' ').map((w) => (
            <span key={`${li}-${w}-${n}`} className="mr-[0.25em] inline-block overflow-hidden align-bottom">
              <motion.span custom={n++} variants={wordVariants} initial="hidden" animate="show" className={`inline-block ${line.accent ? 'text-brand' : ''}`}>
                {w}
              </motion.span>
            </span>
          ))}
        </span>
      ))}
    </h1>
  )
}

/** Deterministic EHG-like trace: slow baseline + contraction bursts + fine noise. */
function tracePath(seed: number, w: number, h: number, steps = 220) {
  const pts: string[] = []
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w
    const t = i / steps
    const burst = Math.exp(-Math.pow((t - (0.3 + seed * 0.12)) / 0.09, 2)) + 0.8 * Math.exp(-Math.pow((t - (0.72 - seed * 0.05)) / 0.07, 2))
    const y =
      h / 2 +
      Math.sin(t * 38 + seed * 2) * (4 + burst * 26) * Math.sin(t * 7 + seed) +
      Math.sin(t * 110 + seed * 5) * (1.5 + burst * 5) +
      Math.sin(t * 6 + seed) * 6
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return pts.join(' ')
}

function WaveHero() {
  const reduce = useReducedMotion()
  const traces = useMemo(() => [0, 1, 2, 3].map((s) => tracePath(s, 900, 90)), [])
  const colors = ['rgb(var(--c-brand))', 'rgb(var(--c-secondary))', 'rgb(var(--c-accent-purple))', 'rgb(var(--c-accent-gold))']
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 40, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 1, ease: EASE, delay: 0.5 }}
      className="relative mx-auto mt-16 w-full max-w-5xl"
    >
      <div className="absolute -inset-x-10 -top-10 h-40 bg-[radial-gradient(ellipse_at_center,rgb(var(--c-brand)/0.18),transparent_70%)]" aria-hidden />
      <div className="card relative overflow-hidden p-5 text-left sm:p-7">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="eyebrow">Multi-channel EHG</p>
            <p className="mt-1 text-sm text-ink-muted">Illustrative signal — abdominal electrode array</p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-status-demo">
            <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-status-demo" /> SIMULATED
          </span>
        </div>
        <div className="relative space-y-1">
          {traces.map((d, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="w-9 shrink-0 font-mono text-[10px] text-ink-faint">CH{i + 1}</span>
              <svg viewBox="0 0 900 90" preserveAspectRatio="none" className="h-14 w-full sm:h-[72px]" aria-hidden>
                <motion.path
                  d={d}
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                  initial={reduce ? false : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 2.2, ease: 'easeInOut', delay: 0.9 + i * 0.18 }}
                />
              </svg>
            </div>
          ))}
          {!reduce && <div className="wave-scan pointer-events-none absolute inset-y-0 left-12 w-24" aria-hidden />}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border-subtle pt-4 text-sm">
          {[
            ['Stage', 'Filter → features'],
            ['Output', 'Term / preterm risk'],
            ['Mode', 'Research prototype'],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="text-xs text-ink-faint">{k}</p>
              <p className="mt-0.5 font-medium text-ink">{v}</p>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  )
}

function Navbar({ signedIn }: { signedIn: boolean }) {
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 24))
  const links = [['About', '#about'], ['How it works', '#how'], ['Models', '#models'], ['Research', '#research']]
  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${scrolled ? 'border-b border-border bg-base/80 backdrop-blur-xl' : 'border-b border-transparent'}`}>
      <div className={`mx-auto flex max-w-6xl items-center justify-between px-5 transition-all duration-300 ${scrolled ? 'h-14' : 'h-20'}`}>
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-fade text-brand shadow-glow-sm"><LogoMark /></span>
          <span className="text-lg font-bold tracking-tight text-ink">PREG AI</span>
        </Link>
        <nav className="hidden items-center gap-8 md:flex">
          {links.map(([l, h]) => (
            <a key={h} href={h} className="text-sm font-medium text-ink-muted hover:text-ink">{l}</a>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <div className="hidden sm:block"><ThemeToggle compact /></div>
          <Link to={signedIn ? '/dashboard' : '/login'} className="btn-primary !py-2">{signedIn ? 'Open dashboard' : 'Sign in'}</Link>
        </div>
      </div>
    </header>
  )
}

const STEPS = [
  { n: '01', t: 'Acquire', d: 'AD620 instrumentation amplifier and ADS1115 ADC feed an ESP32-S3, capturing electrohysterography from abdominal electrodes.' },
  { n: '02', t: 'Condition', d: 'Raw traces are filtered and checked for electrode contact, motion artifact and signal-to-noise before anything is analysed.' },
  { n: '03', t: 'Extract', d: 'Windowed signal features describe contraction activity — the inputs that every model in the pipeline shares.' },
  { n: '04', t: 'Assess', d: 'Models return a term vs. preterm risk category with a probability, surfaced next to the signal that produced it.' },
]

const MODELS = [
  { n: 'Bidirectional GRU / LSTM', s: 'Primary architecture · in development', d: 'Sequential model over windowed EHG input, the architecture PREG AI is built around.', primary: true },
  { n: 'Random Forest', s: 'Baseline', d: 'Classifier over hand-engineered features, used as a comparison point.', primary: false },
  { n: 'MLP', s: 'Baseline', d: 'Feed-forward network over the same feature set.', primary: false },
]

const FEATURES = [
  ['Live monitoring', 'Real-time multi-channel EHG with signal-quality indicators and electrode placement guidance.'],
  ['Risk assessment', 'Term vs. preterm category and probability, always labelled with model name and version.'],
  ['Session comparison', 'Compare sessions side by side — waveforms, feature trends and risk shifts.'],
  ['Reports & explanation', 'Per-session reports with a conversational panel for plain-language explanations.'],
]

export default function LandingPage() {
  const { user } = useAuth()
  const signedIn = !!user
  return (
    <div className="min-h-screen bg-base text-ink [scroll-behavior:smooth]">
      <Navbar signedIn={signedIn} />

      <section className="relative overflow-hidden px-5 pb-24 pt-36 sm:pt-44">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgb(var(--c-brand)/0.10),transparent_55%)]" aria-hidden />
        <div className="relative mx-auto max-w-6xl text-center">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} className="eyebrow mb-6">
            EHG-based pregnancy research platform
          </motion.p>
          <Headline lines={[{ text: 'Hear what the uterus' }, { text: 'is already saying.', accent: true }]} />
          <motion.p
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.55 }}
            className="mx-auto mt-7 max-w-2xl text-lg text-ink-muted"
          >
            PREG AI turns electrohysterography into explainable term vs. preterm risk assessment — from signal capture to a result you can inspect.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.7 }}
            className="mt-9 flex flex-wrap items-center justify-center gap-3"
          >
            <Link to={signedIn ? '/dashboard' : '/login'} className="btn-primary !px-6 !py-3">{signedIn ? 'Open dashboard' : 'Launch platform'}</Link>
            <a href="#how" className="btn-ghost !px-6 !py-3">See how it works</a>
          </motion.div>
          <WaveHero />
        </div>
      </section>

      <section id="about" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24">
        <Reveal><p className="eyebrow">About</p></Reveal>
        <Reveal delay={0.05}>
          <h2 className="mt-4 max-w-3xl text-3xl font-bold leading-tight sm:text-5xl">Preterm birth is hard to see coming. The signal is there.</h2>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-6 max-w-2xl text-lg text-ink-muted">
            Uterine electrical activity changes as pregnancy progresses. PREG AI captures it non-invasively, conditions it, and gives clinicians and researchers a transparent view of what a model sees — not just a score.
          </p>
        </Reveal>
        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          {FEATURES.map(([t, d], i) => (
            <Reveal key={t} delay={i * 0.06}>
              <div className={`card h-full p-6 transition-all duration-300 hover:-translate-y-1 hover:border-brand/40 ${['', 'card-violet', 'card-emerald', 'card-amber'][i]}`}>
                <h3 className="text-lg font-semibold">{t}</h3>
                <p className="mt-2 text-ink-muted">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="how" className="scroll-mt-24 border-y border-border bg-base-raised px-5 py-24">
        <div className="mx-auto max-w-6xl">
          <Reveal><p className="eyebrow">How it works</p></Reveal>
          <Reveal delay={0.05}><h2 className="mt-4 max-w-3xl text-3xl font-bold sm:text-5xl">From electrodes to explainable risk.</h2></Reveal>
          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 0.08} className="bg-surface">
                <div className="h-full p-6">
                  <p className="font-mono text-sm text-brand">{s.n}</p>
                  <h3 className="mt-6 text-xl font-semibold">{s.t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="models" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24">
        <Reveal><p className="eyebrow">AI / ML pipeline</p></Reveal>
        <Reveal delay={0.05}><h2 className="mt-4 max-w-3xl text-3xl font-bold sm:text-5xl">One feature pipeline. Models you can compare.</h2></Reveal>
        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {MODELS.map((m, i) => (
            <Reveal key={m.n} delay={i * 0.08}>
              <div className={`card h-full p-6 ${m.primary ? 'border-brand/50 shadow-glow-sm' : ''}`}>
                <p className="text-xs text-ink-muted">{m.s}</p>
                <h3 className="mt-2 text-xl font-semibold">{m.n}</h3>
                <p className="mt-3 text-sm text-ink-muted">{m.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="research" className="scroll-mt-24 border-t border-border bg-base-raised px-5 py-24">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <Reveal><p className="eyebrow">Research status</p></Reveal>
            <Reveal delay={0.05}><h2 className="mt-4 text-3xl font-bold sm:text-5xl">Built openly, labelled honestly.</h2></Reveal>
            <Reveal delay={0.1}>
              <p className="mt-6 text-lg text-ink-muted">PREG AI is a research prototype. The interface always states whether data is simulated or live, and which model and version produced a result.</p>
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <div className="card divide-y divide-border-subtle">
              {[
                ['Working', 'AD620 + ADS1115 + ESP32-S3 acquisition, offline feature extraction', 'text-status-normal'],
                ['Prototype', 'Dashboard, EHG visualisation, risk-assessment and reporting UI', 'text-brand'],
                ['Next', 'Live hardware → API pipeline, GRU/LSTM training, clinical validation', 'text-status-warning'],
              ].map(([k, v, c]) => (
                <div key={k} className="flex gap-4 p-5">
                  <p className={`w-20 shrink-0 text-xs font-semibold uppercase tracking-wider ${c}`}>{k}</p>
                  <p className="text-sm text-ink-muted">{v}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="px-5 py-28 text-center">
        <Reveal>
          <h2 className="mx-auto max-w-2xl text-3xl font-bold sm:text-5xl">Explore the platform.</h2>
          <p className="mx-auto mt-5 max-w-xl text-ink-muted">Sign in with a demo account to see monitoring, risk assessment, comparison and reports.</p>
          <Link to={signedIn ? '/dashboard' : '/login'} className="btn-primary mt-8 !px-7 !py-3">{signedIn ? 'Open dashboard' : 'Sign in'}</Link>
        </Reveal>
      </section>

      <footer className="border-t border-border px-5 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-ink-faint sm:flex-row">
          <div className="flex items-center gap-2.5 text-ink"><span className="text-brand"><LogoMark className="h-4 w-4" /></span><span className="font-semibold">PREG AI</span></div>
          <p>Research prototype — not a diagnostic device.</p>
          <p>© {new Date().getFullYear()} PREG AI</p>
        </div>
      </footer>
    </div>
  )
}
