import { useState } from 'react'
import { useApp } from '../ui/store'
import { Chev, Empty, Leaf, Section } from '../ui/kit'
import { LogSheet } from '../ui/LogSheet'
import { startRecite } from '../ui/recital'
import { standing } from '../lib/baseline'
import { relative } from '../lib/dates'
import { juzOfPage, pageTitle } from '../lib/quran'
import { TAG_LABEL, type QueueItem, type Tag } from '../lib/queue'
import { plural } from './Today'
export function Revision() {
  const a = useApp(), q = a.queue, [f, setF] = useState<Tag | 'all'>('all'), [log, setLog] = useState(false), [more, setMore] = useState(false), now = [...q.today, ...q.held], tags = (['forgotten', 'overdue', 'due', 'weak', 'mistakes', 'teacher', 'stale'] as Tag[]).map(t => [t, now.filter(i => i.tags.includes(t)).length] as const).filter(x => x[1]), list = f === 'all' ? q.today : now.filter(i => i.tags.includes(f)), old = a.assess
  const Row = ({ i, s }: { i: QueueItem; s: string }) => <a className="row" href={`#/page/${i.page}`}><Leaf s={standing(i.row, a.baseline)} row={i.row} /><span className="pno">{i.page}</span><span className="grow"><span className="t" style={{ display: 'block', whiteSpace: 'nowrap' }}>{pageTitle(i.page)}</span><span className="s">{s}</span></span><Chev /></a>
  return <><h1 className="h1">Revision</h1>
    <p className="lede">{q.today.length ? `${plural(q.today.length, 'page')} for today, about ${Math.max(1, Math.round(q.today.length * a.pace.revise))} minutes.` : a.doneToday.size ? `Today’s revision is finished. ${plural(a.doneToday.size, 'page')} recalled.` : 'Nothing is due today.'}</p>
    {list.length > 0 && <div className="btns" style={{ marginTop: 16 }}><button className="btn" onClick={() => startRecite(list.map(i => i.page), 'revision')}>Start{f !== 'all' ? ` these ${list.length}` : ''}</button><button className="btn line" onClick={() => setLog(true)}>Log revision</button></div>}
    <div className="cols"><div>{tags.length > 1 && <div className="chips" style={{ marginTop: 22 }} role="radiogroup" aria-label="Show">{([['all', q.today.length], ...tags] as [Tag | 'all', number][]).map(([t, n]) => <button key={t} className="chip" role="radio" aria-checked={f === t} onClick={() => setF(t)}>{t === 'all' ? 'Today' : TAG_LABEL[t]} {n}</button>)}</div>}
      <div style={{ marginTop: 16 }}>{list.map(i => <Row key={i.page} i={i} s={`${i.reason}. Juz ${juzOfPage(i.page)}`} />)}</div>
      {!now.length && !q.soon.length && !old.length && <Empty title="No pages to revise yet">Once you memorise or assess a page, it returns here just before it would fade.</Empty>}
      {f === 'all' && q.held.length > 0 && <Section title="Waiting" aside={plural(q.held.length, 'page')}><p className="small muted" style={{ marginBottom: 8 }}>More is due than fits today’s time. These are the least urgent and move up on their own.</p>{q.held.slice(0, more ? 200 : 5).map(i => <Row key={i.page} i={i} s={i.reason} />)}{q.held.length > 5 && !more && <button className="link" onClick={() => setMore(true)}>Show all</button>}</Section>}
    </div><div>{old.length > 0 && <Section title="Not assessed" aside={plural(old.length, 'page')}><p className="muted">You knew these once. Their current strength is unknown until you recite them.</p><div className="btns" style={{ marginTop: 12 }}><button className="btn quiet" onClick={() => startRecite(old.slice(0, 10), 'assessment')}>Test the next {Math.min(10, old.length)}</button><a className="btn line" href="#/quran">Mark on the map</a></div></Section>}
      {q.soon.length > 0 && <Section title="Coming up" aside="Next seven days">{q.soon.slice(0, 8).map(i => <Row key={i.page} i={i} s={`Due ${relative(i.row.due!, a.today)}`} />)}{q.soon.length > 8 && <p className="small muted" style={{ marginTop: 8 }}>And {q.soon.length - 8} more.</p>}</Section>}
      <Section title="How it works"><details><summary>Spacing and priority</summary><div className="stack t small muted"><p>New pages return after 1, 3, 7, 14 and 30 days. These are starting points, not proven best timings for the Qur’an. Your own results then stretch or shorten each page’s interval.</p><p>Difficult pages come back sooner. Forgotten pages return the next day. An early review does not lengthen the wait.</p><p>Pages are mixed across juz, because recalling from a cold start is the stronger test. When time is short, the pages closest to being lost come first.</p></div></details></Section></div></div>
    {log && <LogSheet init={{ type: 'revision' }} onClose={() => setLog(false)} />}</>
}
