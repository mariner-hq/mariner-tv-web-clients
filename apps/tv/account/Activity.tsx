import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { activity } from '../api/activity.ts'
import { strings as s } from '../strings.ts'
import type { IdentityProps } from './Identity.tsx'
import { localTime, Popup } from './Popup.tsx'
import { labels as l } from './options.ts'

type Props = Pick<IdentityProps, 'viewer' | 'profile' | 'nav'>

async function load({ viewer, profile }: Props, page: number) {
  const result = await activity(viewer.media.client, profile.id, page)
  const titles = new Map<string, Promise<string | undefined>>()
  for (const { item } of result.entries) {
    if (!titles.has(item)) titles.set(item, viewer.catalog.item(item)
      .then(detail => detail.id === item ? [detail.show_title, detail.title].filter(Boolean).join(' · ') || s.untitled : undefined)
      .catch(() => undefined))
  }
  const entries = await Promise.all(result.entries.map(async entry => ({ ...entry, title: await titles.get(entry.item) })))
  return { ...result, entries }
}

function Feed(props: Props & { close: () => void }) {
  const [request, go] = useState({ page: 0 })
  const [data, set] = useState<Awaited<ReturnType<typeof load>>>()
  const [status, change] = useState<'loading' | 'failed' | 'ready'>('loading')
  const back = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => { back.current?.focus() }, [request])
  useEffect(() => {
    let active = true
    change('loading')
    void load(props, request.page).then(result => {
      if (active) { set(result); change('ready') }
    }, () => { if (active) change('failed') })
    return () => { active = false }
  }, [request, props.viewer, props.profile.id])
  return <div class="panel">
    <h2>{l.activity}</h2>
    <div data-row="sessions">
      <button data-dismiss ref={back} onClick={props.close}>{s.back}</button>
      {status === 'failed' && <button onClick={() => { go({ ...request }) }}>{s.retry}</button>}
      {status !== 'loading' && data && <>
        <button onClick={() => { go({ page: 0 }) }}>{s.refresh}</button>
        {data.page > 0 && <button onClick={() => { go({ page: data.page - 1 }) }}>{s.earlier}</button>}
        {data.more && <button onClick={() => { go({ page: data.page + 1 }) }}>{s.later}</button>}
      </>}
    </div>
    {status === 'loading' && <p role="status">{s.loading}</p>}
    {status === 'failed' && <p role="alert">{s.failed}</p>}
    {data && <Entries data={data} nav={props.nav} close={props.close} />}
  </div>
}

function Entries({ data, nav, close }: { data: Awaited<ReturnType<typeof load>>; nav: Props['nav']; close: () => void }) {
  if (!data.entries.length) return <p>{s.empty}</p>
  return <>
    {data.entries.map(({ id, time, title, item }) => <section key={id} data-row="activity">
      <strong><span>{title || s.unavailable}</span><small>{l.started} · {localTime(time)}</small></strong>
      {title && <button onClick={() => {
        close()
        nav.open({ id: item, title, kind: 'item' })
      }}>{s.details}</button>}
    </section>)}
  </>
}

export function Activity(props: Props) {
  return <Popup label={l.activity}>{close => <Feed {...props} close={close} />}</Popup>
}
