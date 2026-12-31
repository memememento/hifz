import { Component, useEffect, type ReactNode } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Provider, useApp } from './ui/store'
import { go, useRoute } from './ui/router'
import { Icon, Toaster, type IconName } from './ui/kit'
import { createBackup, dailySnapshot, download, fileName } from './db/backup'
import { Today, Menu } from './screens/Today'
import { Plan } from './screens/Plan'
import { Quran, JuzPage, SurahPage } from './screens/Quran'
import { PageDetail } from './screens/PageDetail'
import { Baseline } from './screens/Baseline'
import { Revision } from './screens/Revision'
import { Recite, Memorise } from './screens/Recite'
import { Analytics } from './screens/Analytics'
import { Teacher, Lesson, LessonForm } from './screens/Teacher'
import { Sessions } from './screens/Sessions'
import { Settings, About, Install } from './screens/Settings'
import { Backup } from './screens/Backup'
import { Import, ImportDetail } from './screens/Import'
import { TarteelJuz, TarteelPage, TarteelSurah } from './screens/Tarteel'

const TABS: [string, string, IconName][] = [['/today', 'Today', 'today'], ['/plan', 'Plan', 'plan'], ['/quran', 'Qur’an', 'quran'], ['/revision', 'Revision', 'revision'], ['/analytics', 'Analytics', 'analytics']]
const MORE: [string, string, IconName][] = [['/teacher', 'Teacher', 'teacher'], ['/sessions', 'Session history', 'sessions'], ['/baseline', 'Surah assessment', 'assess'], ['/import', 'Tarteel import', 'tarteel'], ['/settings', 'Settings', 'settings']]
const home = (r: string) => (/^\/(juz|surah|page|baseline)/.test(r) ? '/quran' : /^\/tarteel/.test(r) ? '/analytics' : '/' + r.split('/')[1])

function Screen({ route }: { route: string }) {
  const [path, query] = route.split('?'), [, a, b] = path.split('/'), n = Number(b), q = new URLSearchParams(query)
  const within = (max: number) => Number.isInteger(n) && n >= 1 && n <= max
  switch (a) {
    case 'plan': return <Plan />
    case 'quran': return <Quran view={b} />
    case 'juz': if (within(30)) return <JuzPage key={n} juz={n} />; break
    case 'surah': if (within(114)) return <SurahPage key={n} id={n} />; break
    case 'page': if (within(604)) return <PageDetail key={n} page={n} />; break
    case 'baseline': return <Baseline />
    case 'revision': return <Revision />
    case 'recite': return <Recite />
    case 'memorise': if (within(604)) return <Memorise key={n} page={n} />; break
    case 'analytics': return <Analytics view={b} />
    case 'teacher': return b === 'new' ? <LessonForm page={Number(q.get('page')) || undefined} /> : b === 'edit' ? <LessonForm edit={path.split('/')[3]} /> : b ? <Lesson id={b} /> : <Teacher />
    case 'sessions': return <Sessions day={q.get('day') ?? undefined} />
    case 'settings': return b === 'backup' ? <Backup /> : b === 'about' ? <About /> : b === 'install' ? <Install /> : <Settings />
    case 'import': return b ? <ImportDetail id={b} /> : <Import />
    case 'tarteel': { const c = Number(path.split('/')[3]); return b === 'juz' && c ? <TarteelJuz juz={c} /> : b === 'surah' && c ? <TarteelSurah id={c} /> : b === 'page' && c ? <TarteelPage page={c} /> : <Analytics view="tarteel" /> }
    case 'more': return <Menu items={MORE} />
  }
  return <Today />
}
function Update() {
  const { needRefresh: [need], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_, r) => { if (r) setInterval(() => void r.update().catch(() => {}), 3600e3) } })
  return need ? <div className="toast" role="status"><span>An update is ready. Your records stay as they are.</span><button onClick={() => updateServiceWorker(true)}>Update</button></div> : null
}
function Shell() {
  const route = useRoute(), here = home(route.split('?')[0]), { settings } = useApp(), full = /^\/recite/.test(route)
  useEffect(() => { void dailySnapshot().catch(() => {}); void navigator.storage?.persist?.() }, [])
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)'), f = () => { const dark = settings.theme === 'dark' || (settings.theme === 'auto' && mq.matches); if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme; document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#141814' : '#F6F2E9'); try { localStorage.setItem('hifz-theme', settings.theme) } catch { /* private mode */ } }
    f(); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [settings.theme])
  useEffect(() => { document.title = `${[...TABS, ...MORE].find(t => t[0] === here)?.[1] ?? 'Today'} · Hifz` }, [here])
  if (full) return <Screen route={route} />
  const link = ([to, label, icon]: [string, string, IconName]) => <a key={to} href={`#${to}`} aria-current={here === to ? 'page' : undefined} onClick={e => { if (route === to) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }) } }}><Icon name={icon} /><span>{label}</span></a>
  return <div className="app"><nav className="side" aria-label="Main"><div className="brand">Hifz</div>{TABS.map(link)}<hr />{MORE.map(link)}</nav><main className="main" id="main"><Screen route={route} /></main><nav className="tabs" aria-label="Main">{TABS.map(link)}</nav></div>
}
const Boot = () => <div id="boot" role="status" aria-label="Opening Hifz"><svg viewBox="0 0 64 64" fill="none"><path d="M33 14v38c6-4 13-5 20-4V10c-7-1-14 0-20 4Z" fill="#1C4F3A" /><path d="M31 14v38c-6-4-13-5-20-4V10c7-1 14 0 20 4Z" fill="#A9B8A0" /></svg></div>
/** Shown when the app cannot start or a screen fails. Saved records are still reachable from here. */
export function Broken({ error }: { error: Error }) {
  return <main className="main plain" style={{ paddingTop: 'calc(var(--sat) + 60px)' }}><h1 className="h1">Something went wrong</h1><p className="lede">Your records are stored on this device and have not been changed. Save a backup first if you are unsure, then reopen the app.</p><p className="small muted" style={{ marginTop: 14 }}>{error.message}</p>
    <div className="btns" style={{ marginTop: 24 }}><button className="btn" onClick={() => { location.hash = '/today'; location.reload() }}>Reopen the app</button><button className="btn line" onClick={async () => download(new File([JSON.stringify(await createBackup())], fileName(), { type: 'application/json' }))}>Save a backup</button></div></main>
}
class Guard extends Component<{ children: ReactNode }, { error: Error | null }> { state = { error: null as Error | null }; static getDerivedStateFromError(error: Error) { return { error } } render() { return this.state.error ? <Broken error={this.state.error} /> : this.props.children } }
export const App = () => <Guard><Provider fallback={<Boot />}><Shell /></Provider><Update /><Toaster /></Guard>
export { go }
