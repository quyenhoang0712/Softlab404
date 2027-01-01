import { ApiError, request, post } from './api'
import { Management, managementPages, type ManagementPage } from './Management'
import { Guestbook } from './Guestbook'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ChevronRight,
  CircleAlert,
  Clock3,
  Command,
  Compass,
  Globe2,
  LayoutDashboard,
  Layers3,
  ListTree,
  LogOut,
  Menu,
  Monitor,
  PenLine,
  Radio,
  Settings2,
  ShieldCheck,
  SquareTerminal,
  Users,
  Wrench,
  X,
  SlidersHorizontal,
} from 'lucide-react'
import { adminCopy, pages, type AdminLang, type Page } from './i18n'
import CommandLine from './CommandLine'
import { auditTone, sectionCopy, sectionOf, sections, uiCopy, type SectionId } from './sections'
import './admin.css'
import './terminal.css'

const sectionIcons: Record<SectionId, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  analytics: BarChart3,
  lab: SlidersHorizontal,
  errors: CircleAlert,
  settings: Settings2,
}
const tabIcons: Partial<Record<Page, typeof LayoutDashboard>> = {
  overview: LayoutDashboard,
  live: Radio,
  visitors: Users,
  sources: Compass,
  geography: Globe2,
  devices: Monitor,
  rooms: Layers3,
  tools: Wrench,
  terminal: SquareTerminal,
  journey: ListTree,
  availability: Layers3,
  assistant: SquareTerminal,
  library: BookOpen,
  features: Wrench,
  guestbook: PenLine,
  settings: Settings2,
  security: ShieldCheck,
}

const AUDIT_PREVIEW = 10

function AuditLog({ rows, lang }: { rows: Row[]; lang: AdminLang }) {
  const t = adminCopy[lang],
    u = uiCopy[lang]
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? rows : rows.slice(0, AUDIT_PREVIEW)
  return (
    <section className="panel system-log">
      <h2>{t.tableNames.audit}</h2>
      {!rows.length ? (
        <p className="empty">{t.common.noActivity}</p>
      ) : (
        <>
          <div className="scroll-table">
            <table>
              <thead>
                <tr>
                  <th>{u.actor}</th>
                  <th>{u.action}</th>
                  <th>{u.time}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r, i) => (
                  <tr key={i}>
                    <td>{format('actor', r.actor, lang)}</td>
                    <td>
                      <span className={'audit-badge is-' + auditTone(String(r.action))}>{String(r.action)}</span>
                    </td>
                    <td>{format('created_at', r.created_at, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > AUDIT_PREVIEW && (
            <button type="button" className="show-more" onClick={() => setExpanded((v) => !v)}>
              {expanded ? u.showLess : u.showMore(rows.length - AUDIT_PREVIEW)}
            </button>
          )}
        </>
      )}
    </section>
  )
}

type Row = Record<string, number | string | null>
type Report = {
  tables: Record<string, Row[]>
  current?: Record<string, number>
  previous?: Record<string, number>
  active?: number
  retention: number
  comparisonAvailable: boolean
}

const metrics = [
  'visitors',
  'sessions',
  'views',
  'seconds',
  'newVisitors',
  'returning',
  'entryRate',
  'errorRate',
] as const

const display = (value: number, key: string) =>
  key === 'seconds'
    ? Math.floor(value / 60) + 'm ' + (value % 60) + 's'
    : key.endsWith('Rate')
      ? value + '%'
      : value.toLocaleString()

const pretty = (s: string) => s.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())

const format = (k: string, v: Row[string], lang: AdminLang) =>
  v == null
    ? '—'
    : typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)
      ? new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(new Date(v))
      : k.endsWith('_pct')
        ? v + '%'
        : String(v || (v === 0 ? 0 : '—'))

function Login({complete,lang,onGuest}:{complete:()=>void; lang:AdminLang; onGuest:()=>void}) {
  const t = adminCopy[lang]
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await request('login', t.common.serviceUnavailable, post({ email: data.get('email'), password: data.get('password') }))
      complete()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="admin-auth">
        <p className="admin-auth-command">guest@softlab:~$ /admin</p>
        <h1>{t.login.title}</h1>
        <p><code>[SYS]</code> {lang === 'vi' ? 'Môi trường hạn chế' : 'Restricted environment'}<br/><code>[SYS]</code> {lang === 'vi' ? 'Yêu cầu xác thực' : 'Authentication required'}</p>
        <form onSubmit={submit}>
          <label>
            {t.login.email}
            <input autoFocus type="email" name="email" autoComplete="username" required maxLength={254} />
          </label>
          <label>
            {t.login.password}
            <input type="password" name="password" autoComplete="current-password" required maxLength={512} />
          </label>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? t.login.submitting : t.login.submit}
            <ArrowUpRight size={16} />
          </button>
        </form>
        <button type="button" className="admin-cancel" onClick={onGuest}>
          <ArrowLeft size={15} />
          {t.login.back}
        </button>
    </section>
  )
}

function DataTable({ title, rows, lang }: { title: string; rows: Row[]; lang: AdminLang }) {
  const t = adminCopy[lang]
  const keys = Object.keys(rows[0] || {})
  return (
    <section className={title === 'recent_events' || title === 'audit' ? 'panel system-log' : 'panel'}>
      <h2>{t.tableNames[title] || pretty(title)}</h2>
      {!rows.length ? (
        <p className="empty">{t.common.noActivity}</p>
      ) : (
        <div className="scroll-table">
          <table>
            <thead>
              <tr>
                {keys.map((k) => (
                  <th key={k}>{pretty(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {keys.map((k) => (
                    <td key={k}>{format(k, r[k], lang)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function TrafficChart({ rows, lang }: { rows: Row[]; lang: AdminLang }) {
  const t = adminCopy[lang]
  const [key, setKey] = useState<'visitors' | 'views' | 'sessions' | 'errors'>('visitors')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const max = Math.max(1, ...rows.map((r) => Number(r[key]))),
    h = 120,
    w = 720
  const x = (i: number) => (rows.length <= 1 ? w / 2 : (i * w) / (rows.length - 1))
  const y = (i: number) => h - (Number(rows[i][key]) / max) * h
  const points = rows.map((_, i) => x(i) + ',' + y(i)).join(' ')
  const activeRow = hoverIdx !== null ? rows[hoverIdx] : null
  return (
    <section className="panel chart">
      <div className="panel-head">
        <div>
          <h2>{t.chart.title}</h2>
          <small>
            {activeRow
              ? `${activeRow.day} · ${Number(activeRow[key]).toLocaleString()} ${t.chart[key].toLowerCase()}`
              : t.chart.subtitle}
          </small>
        </div>
        <select
          aria-label={t.common.chartMetricAria}
          value={key}
          onChange={(e) => setKey(e.target.value as 'visitors' | 'views' | 'sessions' | 'errors')}
        >
          <option value="visitors">{t.chart.visitors}</option>
          <option value="views">{t.chart.views}</option>
          <option value="sessions">{t.chart.sessions}</option>
          <option value="errors">{t.chart.errors}</option>
        </select>
      </div>
      <div className="plot">
        <div className="axis">
          <span>{max}</span>
          <span>0</span>
        </div>
        <svg
          viewBox={'0 -3 720 ' + (h + 6)}
          preserveAspectRatio="none"
          role="img"
          aria-label={'Daily ' + key + ', peak ' + Math.max(0, ...rows.map((r) => Number(r[key])))}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--sage)" stopOpacity=".38" />
              <stop offset="1" stopColor="var(--sage)" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((i) => (
            <line
              key={i}
              x1="0"
              x2={w}
              y1={(h * i) / 3}
              y2={(h * i) / 3}
              stroke="var(--border)"
              strokeDasharray="3 5"
            />
          ))}
          {rows.length > 1 && <polygon points={'0,120 ' + points + ' 720,120'} fill="url(#area)" />}
          <polyline
            points={points}
            fill="none"
            stroke="var(--sage)"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
          {rows.map((r, i) => (
            <rect
              key={String(r.day || i)}
              x={rows.length <= 1 ? 0 : Math.max(0, x(i) - w / Math.max(1, rows.length * 2))}
              y={0}
              width={rows.length <= 1 ? w : w / Math.max(1, rows.length)}
              height={h}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          ))}
          {(hoverIdx !== null || rows.length === 1) && (
            <circle
              cx={x(hoverIdx ?? 0)}
              cy={y(hoverIdx ?? 0)}
              r="4"
              fill="var(--cream)"
              stroke="var(--surface)"
              strokeWidth="1.5"
            />
          )}
        </svg>
      </div>
      <div className="dates">
        <span>{rows[0]?.day}</span>
        <span>{rows.at(-1)?.day}</span>
      </div>
    </section>
  )
}

function Retention({
  days,
  dataset,
  mode,
  done,
  lang,
}: {
  days: number
  dataset: string
  mode: string
  done: () => void
  lang: AdminLang
}) {
  const t = adminCopy[lang]
  const [value, setValue] = useState(days),
    [message, setMessage] = useState('')
  useEffect(() => {
    setValue(days)
  }, [days])
  return (
    <div className="tables paired">
      <form
        className="panel retention"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await request('settings', t.common.serviceUnavailable, post({ retention: value }))
            setMessage(t.settings.saved)
            done()
          } catch (err) {
            setMessage((err as Error).message)
          }
        }}
      >
        <h2>{t.settings.retentionTitle}</h2>
        <p>{t.settings.retentionDesc}</p>
        <label>
          {t.settings.retentionLabel}
          <input
            type="number"
            min={7}
            max={365}
            required
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
          />
        </label>
        <button className="primary">{t.settings.save}</button>
        <span role="status">{message}</span>
      </form>
      <section className="panel posture">
        <h2>{t.settings.postureTitle}</h2>
        <dl className="kv-list">
          <div>
            <dt>{t.settings.datasetLabel}</dt>
            <dd>{dataset || mode || 'off'}</dd>
          </div>
          <div>
            <dt>{t.settings.timezoneLabel}</dt>
            <dd>Asia/Ho_Chi_Minh (UTC+07:00)</dd>
          </div>
          <div>
            <dt>{t.settings.rollupLabel}</dt>
            <dd>{t.settings.rollupValue}</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}

const currentPage = (): Page =>
  pages.find((p) => p === location.pathname.split('/')[2]) || 'overview'

export default function Admin({lang, onGuest, onRoot}: {
  lang: AdminLang; onGuest: () => void; onRoot: (root:boolean) => void
}) {
  const [verified,setVerified] = useState(false)
  const t = adminCopy[lang]
  const [authenticated, setAuthenticated] = useState<boolean | null>(null),
    [mode, setMode] = useState(''),
    [expiresAt, setExpiresAt] = useState(''),
    [page, setPage] = useState(currentPage),
    [drawer, setDrawer] = useState(false),
    [period, setPeriod] = useState('7'),
    [range, setRange] = useState({ from: '', to: '' }),
    [revision, refresh] = useState(0),
    [result, setData] = useState<(Report & { query: string }) | null>(null),
    [error, setError] = useState(''),
    [secStatus, setSecStatus] = useState(''),
    [checking, setChecking] = useState(0),
    [consoleOpen, setConsoleOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const fallbackError = useRef(t.common.serviceUnavailable)
  fallbackError.current = t.common.serviceUnavailable
  function check() {
    setAuthenticated(null)
    setChecking((v) => v + 1)
  }
  useEffect(() => {
    let active = true,
      timer = 0, reveal = 0
    request('session', fallbackError.current)
      .then((d) => {
        if (active) {
          setMode(d.mode)
          setExpiresAt(d.expires || '')
          setVerified(true)
          const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420
          reveal = window.setTimeout(() => {setAuthenticated(true);setVerified(false);onRoot(true)}, delay)
          if (location.pathname === '/admin' || location.pathname === '/admin/')
            history.replaceState(null, '', '/admin/overview')
          timer = window.setTimeout(
            () => {
              onRoot(false)
              setAuthenticated(false)
              setData(null)
              history.replaceState(null, '', '/admin')
            },
            Math.max(0, Date.parse(d.expires) - Date.now()),
          )
        }
      })
      .catch(() => {
        if (active) {
          setAuthenticated(false)
          history.replaceState(null, '', '/admin')
        }
      })
    return () => {
      active = false
      clearTimeout(timer)
      clearTimeout(reveal)
    }
  }, [checking,onRoot])
  useEffect(() => {
    const back = () => {
      setPage(currentPage())
      setDrawer(false)
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useEffect(() => {
    if (!drawer) return
    document.querySelector<HTMLButtonElement>('#admin-navigation button')?.focus()
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawer(false)
        trigger.current?.focus()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [drawer])
  const management = page === 'guestbook' || managementPages.some(item => item === page)
  const dated = !management && !['live', 'settings', 'security'].includes(page)
  const params = new URLSearchParams({
    page,
    period: dated ? period : page === 'security' ? '90' : '7',
    ...(dated ? range : {}),
  }).toString()
  const data = result?.query === params ? result : null
  useEffect(() => {
    if (!authenticated) return
    setData(null)
    setError('')
    setSecStatus('')
    if (management) return
    if (dated && period === 'custom' && (!range.from || !range.to)) return
    const controller = new AbortController()
    let pending = false
    const load = async () => {
      if (pending) return
      pending = true
      try {
        const result = await request('report?' + params, fallbackError.current, { signal: controller.signal })
        if (!controller.signal.aborted) {
          setData({ ...result, query: params })
          setError('')
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          if (err instanceof ApiError && err.status === 401) {
            setAuthenticated(false)
            setData(null)
            history.replaceState(null, '', '/admin')
          } else setError((err as Error).message)
        }
      } finally {
        pending = false
      }
    }
    const update = () => {
      if (!document.hidden) void load()
    }
    let timer = 0
    const watch = () => {
      clearInterval(timer)
      if (!document.hidden) {
        update()
        timer = window.setInterval(update, 30000)
      }
    }
    if (page === 'live') {
      watch()
      document.addEventListener('visibilitychange', watch)
    } else {
      void load()
    }
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', watch)
    }
  }, [authenticated, params, revision, page, dated, management, period, range.from, range.to])
  useEffect(() => { if (!authenticated) onRoot(false) }, [authenticated,onRoot])
  if (authenticated === null || verified) return (
    <section className="admin-gate" role="status">
      {verified ? <><ShieldCheck size={20}/><span>[ OK ] <span>{lang==='vi'?'Đã xác thực danh tính':'Identity verified'}</span><br/>[ OK ] {lang==='vi'?'Đã mở phiên quản trị':'Administrator session established'}</span><code>root@softlab:~#</code></> : t.common.checkingSession}
    </section>
  )
  if (!authenticated) return <Login lang={lang} onGuest={onGuest} complete={() => {setPage('overview'); check()}}/>
  function navigate(next: Page) {
    history.pushState(null, '', '/admin/' + next)
    setPage(next)
    setDrawer(false)
  }
  async function logout() {
    try {
      await request('logout', t.common.serviceUnavailable, post({}))
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError((err as Error).message)
        return
      }
    }
    onRoot(false)
    onGuest()
  }
  async function revokeOthers() {
    try {
      await request('logout', t.common.serviceUnavailable, post({ scope: 'others' }))
      setSecStatus(t.security.revoked)
      refresh((v) => v + 1)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthenticated(false)
        setData(null)
        history.replaceState(null, '', '/admin')
      } else setError((err as Error).message)
    }
  }
  async function downloadCsv() {
    try {
      const res = await fetch('/api/admin/export?' + params, {
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      })
      if (res.status === 401) {
        setAuthenticated(false)
        setData(null)
        history.replaceState(null, '', '/admin')
        return
      }
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        throw new Error(err?.error || t.common.serviceUnavailable)
      }
      const blob = await res.blob()
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = `softlab-${page}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(href)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const section = sectionOf(page),
    label = t.pages[page].label,
    group = sectionCopy[lang][section.id],
    u = uiCopy[lang]
  const exportable = ['overview', 'visitors', 'sources', 'geography', 'devices', 'rooms', 'tools', 'terminal', 'journey', 'errors'].includes(page)
  const terminalStats =
    page === 'terminal' && data?.tables.commands
      ? {
          ready: data.tables.commands.filter((r) => r.event === 'terminal_ready').reduce((a, r) => a + Number(r.events || 0), 0),
          commands: data.tables.commands.filter((r) => r.event === 'terminal_command').reduce((a, r) => a + Number(r.events || 0), 0),
          unknown: data.tables.commands.filter((r) => r.event === 'command_not_found').reduce((a, r) => a + Number(r.events || 0), 0),
          selector: data.tables.commands.filter((r) => r.event === 'room_selector_open').reduce((a, r) => a + Number(r.events || 0), 0),
        }
      : null

  return (
    <><div className="ac shell">
      {drawer && <button className="scrim" aria-label={t.common.closeNav} onClick={() => setDrawer(false)} />}
      <aside id="admin-navigation" className={drawer ? 'open' : ''}>
        <div className="side-brand">
          <span className="admin-host"><SquareTerminal size={15}/>softlab-os</span>
          <button className="mobile-only" aria-label={t.common.closeNav} onClick={() => setDrawer(false)}>
            <X size={18} />
          </button>
        </div>
        <nav>
          {sections.map((s) => {
            const Icon = sectionIcons[s.id]
            const target = s.id === section.id ? page : s.pages[0]
            return (
              <a
                key={s.id}
                href={'/admin/' + target}
                aria-current={s.id === section.id ? 'page' : undefined}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey) {
                    e.preventDefault()
                    e.currentTarget.blur()
                    navigate(target)
                  }
                }}
              >
                <Icon size={16} />
                {sectionCopy[lang][s.id]}
              </a>
            )
          })}
        </nav>
        <footer>
          <button onClick={onGuest}>
            <ArrowLeft size={16} />
            {t.common.returnPublic}
          </button>
          <button onClick={logout}>
            <LogOut size={16} />
            {t.common.signOut}
          </button>
        </footer>
      </aside>
      <main inert={drawer}>
        <header>
          <button
            className="mobile-only"
            aria-controls="admin-navigation"
            ref={trigger}
            aria-label={t.common.openNav}
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Menu size={19} />
          </button>
          <span>{group}</span>
          <ChevronRight size={13} />
          <strong>{label}</strong>
          <span className="env">
            <i />
            {mode === 'test' ? t.env.test : mode === 'production' ? t.env.production : t.env.off}
          </span>

        </header>
        <article>
          <div className="page-head">
            <div>
              <h1>{label}</h1>
              <p>{t.pages[page].desc}</p>
            </div>
            {dated && (
              <div className="filters">
                <select aria-label={t.common.dateRangeAria} value={period} onChange={(e) => setPeriod(e.target.value)}>
                  {t.periods.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
                {exportable && data && (
                  <button type="button" className="export" onClick={downloadCsv}>
                    <ArrowDownToLine size={15} />
                    {t.common.csv}
                  </button>
                )}
              </div>
            )}
          </div>
          {section.pages.length > 1 && (
            <nav className="section-tabs" aria-label={u.sectionTabs}>
              {section.pages.map((id) => {
                const TabIcon = tabIcons[id]
                return (
                  <a
                    key={id}
                    href={'/admin/' + id}
                    aria-current={page === id ? 'page' : undefined}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey) {
                        e.preventDefault()
                        navigate(id)
                      }
                    }}
                  >
                    {TabIcon && <TabIcon size={14} />}
                    {t.pages[id].label}
                  </a>
                )
              })}
            </nav>
          )}
          {dated && period === 'custom' && (
            <div className="custom">
              <label>
                {t.common.from}
                <input
                  type="date"
                  value={range.from}
                  onChange={(e) => setRange({ ...range, from: e.target.value })}
                />
              </label>
              <label>
                {t.common.through}
                <input
                  type="date"
                  value={range.to}
                  min={range.from}
                  onChange={(e) => setRange({ ...range, to: e.target.value })}
                />
              </label>
            </div>
          )}
          {error && (
            <div className="alert" role="alert">
              {error} <button onClick={() => refresh((v) => v + 1)}>{t.common.retry}</button>
            </div>
          )}
          {page === 'guestbook' && <Guestbook key={revision} lang={lang} onExpired={check} />}
          {((management && page !== 'guestbook') || page === 'settings') && <Management key={page + revision} page={page as ManagementPage | 'settings'} lang={lang} onExpired={check} navigate={navigate} />}
          {!management && !data && !error && (
            <p role="status">
              {period === 'custom' && (!range.from || !range.to)
                ? t.common.chooseDates
                : t.common.loadingReport}
            </p>
          )}
          {data && (
            <>
              {page === 'overview' && data.current && (
                <>
                  <div className="metrics">
                    {metrics.map((key, i) => {
                      const v = data.current![key],
                        before = data.previous![key],
                        diff = v - before,
                        Icon = [Users, Layers3, BookOpen, Clock3, Users, Users, ArrowUpRight, Activity][i]
                      return (
                        <section key={key}>
                          <div>
                            <span>{t.metrics[key]}</span>
                            <Icon size={16} />
                          </div>
                          <strong>{display(v, key)}</strong>
                          <small>
                            {data.comparisonAvailable
                              ? (diff > 0 ? '+' : '') +
                                (key.endsWith('Rate')
                                  ? diff.toFixed(1) + ' pp'
                                  : key === 'seconds'
                                    ? diff + 's'
                                    : diff) +
                                ' ' +
                                t.common.vsPrior
                              : t.common.outsideRetention}
                          </small>
                        </section>
                      )
                    })}
                  </div>
                  <TrafficChart rows={data.tables.daily} lang={lang} />
                  <button className="live-link" onClick={() => navigate('live')}>
                    <Radio size={16} />
                    {t.overviewLiveLink(data.active || 0)} <ChevronRight size={14} />
                  </button>
                </>
              )}
              {page === 'live' && (
                <div className="live-banner">
                  <Radio size={15} />
                  <span>{t.liveActiveBanner(data.tables.activity?.length || 0)}</span>
                </div>
              )}
              {page === 'terminal' && terminalStats && (
                <div className="metrics terminal-metrics">
                  <section>
                    <div>
                      <span>{t.terminalSummary.ready}</span>
                      <SquareTerminal size={16} />
                    </div>
                    <strong>{terminalStats.ready.toLocaleString()}</strong>
                  </section>
                  <section>
                    <div>
                      <span>{t.terminalSummary.commands}</span>
                      <Command size={16} />
                    </div>
                    <strong>{terminalStats.commands.toLocaleString()}</strong>
                  </section>
                  <section>
                    <div>
                      <span>{t.terminalSummary.unknown}</span>
                      <CircleAlert size={16} />
                    </div>
                    <strong>{terminalStats.unknown.toLocaleString()}</strong>
                  </section>
                  <section>
                    <div>
                      <span>{t.terminalSummary.selector}</span>
                      <Layers3 size={16} />
                    </div>
                    <strong>{terminalStats.selector.toLocaleString()}</strong>
                  </section>
                </div>
              )}
              {page === 'security' && (
                <section className="panel security-line">
                  <ShieldCheck size={16} />
                  <span>{u.openSessions(data.active ?? 0)}</span>
                  {expiresAt && <small>· {t.security.expiresLabel}: {format('expires', expiresAt, lang)}</small>}
                  <button type="button" onClick={revokeOthers}>
                    {t.security.revokeOthers}
                  </button>
                  {secStatus && (
                    <span className="status-note" role="status">
                      {secStatus}
                    </span>
                  )}
                </section>
              )}
              {page === 'settings' ? (
                <Retention
                  days={Number(data.tables.settings[0]?.retention_days ?? 90)}
                  dataset={String(data.tables.settings[0]?.dataset ?? mode)}
                  mode={mode}
                  lang={lang}
                  done={() => refresh((v) => v + 1)}
                />
              ) : (
                <div className={page === 'overview' ? 'tables paired' : 'tables'}>
                  {Object.entries(data.tables)
                    .filter(([k]) => page !== 'overview' || k !== 'daily')
                    .map(([title, rows]) =>
                      title === 'audit' ? (
                        <AuditLog key={title} rows={rows} lang={lang} />
                      ) : (
                        <DataTable key={title} title={title} rows={rows} lang={lang} />
                      ),
                    )}
                </div>
              )}
              {dated && (
                <small className="footnote">
                  <BarChart3 size={14} />
                  {t.common.footnote(data.retention)}
                </small>
              )}
            </>
          )}
        </article>
      </main>
    </div>
    {consoleOpen ? (
      <CommandLine lang={lang} navigate={navigate} refresh={() => refresh((v) => v + 1)} logout={logout} onClose={() => setConsoleOpen(false)} />
    ) : (
      <button type="button" className="root-console-toggle" aria-label={u.openConsole} onClick={() => setConsoleOpen(true)}>
        <SquareTerminal size={13} />
        root@softlab:~#
      </button>
    )}</>
  )
}
