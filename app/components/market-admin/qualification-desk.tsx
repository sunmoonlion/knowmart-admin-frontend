'use client'

import { useQuery } from '@tanstack/react-query'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ApiClientError, requestJson } from '@/lib/api/client'
import { randomUUID } from '@/lib/browser/random-uuid'

const path = '/api/admin/v1/knowmart/market/qualifications'
type View = 'mine' | 'available' | 'approved' | 'supervise'
type Props = { csrfToken: string; actor: string; supervisor: boolean }
type Item = {
  id: string
  publisher_id: string
  revision: number
  generation: number
  kind: 'license' | 'publisher'
  stage: 'approved' | 'pending'
  assigned: boolean
  received_at: string
  due_at?: string
}
type Queue = { items: Item[]; total: number; page: number; more: boolean; at: string }
type Detail = Item & {
  publisher?: {
    name: string
    kind: 'individual' | 'organization'
    real_name?: string
    id_number_masked?: string
    credit_code?: string
    legal_person?: string
    contact_name?: string
  }
  publisher_history?: { name: string; kind: 'individual' | 'organization'; at: string }[]
  license?: {
    category: { name: string }
    license_name: string
    license_no: string
    valid_until?: string
  }
  documents?: {
    document_id: string
    kind: 'license' | 'business_license' | 'id_front' | 'id_back'
    purged: boolean
  }[]
  people?: { id: string; name: string }[]
  history: { action: string; revision: number; at: string }[]
}
type Action = 'approve' | 'reject' | 'claim' | 'handover' | 'revoke'
type Command = {
  id: string
  body: {
    operation: string
    action: Action
    generation: number
    revision: number
    note?: string
    recipient?: string
  }
}
type Receipt = { receipt: string; revision: number; stage: string }

function version(item: Item) {
  return '?revision=' + item.revision + '&generation=' + item.generation
}

const checked = {
  gcTime: 0,
  staleTime: 0,
  retry: false,
  refetchInterval: 30000,
  refetchOnWindowFocus: 'always',
} as const

function CasePanel({
  actor,
  item,
  supervisor,
  busy,
  send,
}: {
  actor: string
  item: Item
  supervisor: boolean
  busy: boolean
  send: (action: Action, note?: string, recipient?: string) => void
}) {
  const t = useTranslations('marketAdmin')
  const label = useTranslations('qualificationDesk')
  const [note, setNote] = useState('')
  const [person, setPerson] = useState('')
  const detail = useQuery({
    ...checked,
    queryKey: ['qualification', actor, supervisor, item.id, item.revision, item.generation],
    queryFn: ({ signal }) => requestJson<Detail>(path + '/' + item.id + version(item), { signal }),
  })
  if (detail.isError)
    return (
      <p role="alert">
        {label('closed')}{' '}
        <Button variant="outline" onClick={() => detail.refetch()}>
          {label('refresh')}
        </Button>
      </p>
    )
  if (!detail.data) return <p role="status">{label('checking')}</p>
  const { publisher, license, documents, people, history } = detail.data
  const approved = item.stage === 'approved'
  const reason = note.trim()
  return (
    <div className="mt-3 space-y-3 border-t pt-3 text-sm wrap-anywhere">
      {publisher && (
        <>
          <h4 className="font-semibold">
            {publisher.name} · {t('kind.' + publisher.kind)}
          </h4>
          {detail.data.publisher_history?.length ? (
            <details>
              <summary>{label('publisherHistory')}</summary>
              {detail.data.publisher_history.map((entry, i) => (
                <p key={i}>
                  {entry.at.slice(0, 10)} · {entry.name} · {t('kind.' + entry.kind)}
                </p>
              ))}
            </details>
          ) : null}
          {license ? (
            <p>
              {[
                license.category.name,
                license.license_name,
                license.license_no,
                license.valid_until,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : (
            <p>
              {publisher.kind === 'individual'
                ? t('individual', {
                    name: publisher.real_name || '—',
                    masked: publisher.id_number_masked || '—',
                  })
                : t('organization', {
                    code: publisher.credit_code || '—',
                    legal: publisher.legal_person || '—',
                    contact: publisher.contact_name || '—',
                  })}
            </p>
          )}
          <div className="flex flex-wrap gap-4">
            {documents?.map((d) =>
              d.purged ? (
                <span key={d.document_id}>{t('purged')}</span>
              ) : (
                <a
                  key={d.document_id}
                  className="underline underline-offset-4"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={path + '/' + item.id + '/documents/' + d.document_id + version(item)}
                >
                  {t('document.' + d.kind)}
                </a>
              ),
            )}
          </div>
        </>
      )}
      {history.length > 0 && (
        <details>
          <summary className="cursor-pointer">{label('history')}</summary>
          {history.map((row) => (
            <p key={row.revision}>
              {row.at.slice(0, 16).replace('T', ' ')} UTC · {label('events.' + row.action)}
            </p>
          ))}
        </details>
      )}
      {supervisor && (
        <label className="block">
          {label('recipient')}
          <select
            className="mt-1 block w-full rounded-md border p-2"
            value={person}
            onChange={(e) => setPerson(e.target.value)}
          >
            <option value="">{people?.length ? label('select') : label('offline')}</option>
            {people?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      )}
      {approved && !supervisor && <p>{t('revokeLead')}</p>}
      <label className="block">
        {supervisor ? label('internal') : approved ? t('revokeNote') : label('reason')}
        <textarea
          className="mt-1 block w-full rounded-md border p-2"
          rows={2}
          maxLength={2000}
          value={note}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {supervisor ? (
          <Button
            disabled={busy || !reason || !people?.some((p) => p.id === person)}
            onClick={() => send('handover', reason, person)}
          >
            {label('handover')}
          </Button>
        ) : approved ? (
          <Button disabled={busy || !reason} onClick={() => send('revoke', reason)}>
            {t('revoke')}
          </Button>
        ) : (
          <>
            <Button disabled={busy} onClick={() => send('approve', reason)}>
              {t('approve')}
            </Button>
            <Button
              disabled={busy || !reason}
              variant="outline"
              onClick={() => send('reject', reason)}
            >
              {t('reject')}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

export function QualificationReview(props: Props) {
  return <Desk key={props.actor + String(props.supervisor)} {...props} />
}

function Desk({ csrfToken, actor, supervisor }: Props) {
  const locale = useLocale()
  const label = useTranslations('qualificationDesk')
  const t = useTranslations('marketAdmin')
  const views: View[] = supervisor ? ['supervise'] : ['mine', 'available', 'approved']
  const [view, setView] = useState<View>(views[0])
  const [page, setPage] = useState(1)
  const [soon, setSoon] = useState(false)
  const [expanded, open] = useState('')
  const [retry, setRetry] = useState<Command | null>(null)
  const [saving, setSaving] = useState(false)
  const [info, setInfo] = useState('')
  const queue = useQuery({
    ...checked,
    queryKey: ['qualification-queue', actor, view, page, soon],
    queryFn: ({ signal }) =>
      requestJson<Queue>(path + '?view=' + view + '&page=' + page + '&soon=' + soon, { signal }),
  })
  function navigate(v: View, p = 1) {
    setView(v)
    setPage(p)
    open('')
    setInfo('')
  }
  async function execute(command: Command) {
    setSaving(true)
    setInfo('')
    open('')
    try {
      const done = await requestJson<Receipt>(path + '/' + command.id, {
        method: 'POST',
        csrfToken,
        body: command.body,
        signal: AbortSignal.timeout(15000),
      })
      setRetry(null)
      if (command.body.action === 'claim') {
        const next = view === 'approved' ? 'approved' : 'mine'
        setView(next)
        setPage(1)
        open(command.id)
      }
      setInfo(
        label('receipt', {
          id: done.receipt,
          revision: done.revision,
          action: label('events.' + command.body.action),
        }),
      )
    } catch (e) {
      if (e instanceof ApiClientError && e.status >= 400 && e.status < 500) {
        setRetry(null)
        setInfo(e.status === 409 ? label('changed') : label('closed'))
      } else setRetry(command)
    } finally {
      await queue.refetch()
      setSaving(false)
    }
  }
  function command(row: Item, action: Action, note?: string, recipient?: string) {
    if (saving || retry) return
    void execute({
      id: row.id,
      body: {
        action,
        operation: randomUUID(),
        revision: row.revision,
        generation: row.generation,
        note,
        recipient,
      },
    })
  }
  const disabled = saving || !!retry
  const q = queue.isError ? undefined : queue.data
  const groups = new Map<string, Item[]>()
  for (const item of q?.items ?? []) {
    groups.set(item.publisher_id, [...(groups.get(item.publisher_id) ?? []), item])
  }
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {views.map((v) => (
          <Button
            key={v}
            disabled={disabled}
            aria-pressed={v === view}
            variant={view === v ? 'default' : 'outline'}
            onClick={() => navigate(v)}
          >
            {v === 'approved' ? t('approvedPublishers') : label(v)}
          </Button>
        ))}
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            disabled={disabled}
            checked={soon}
            onChange={(e) => {
              setSoon(e.target.checked)
              navigate(view)
            }}
          />
          {label('soon')}
        </label>
        <Button disabled={saving} variant="outline" onClick={() => queue.refetch()}>
          {label('refresh')}
        </Button>
      </div>
      {info && (
        <p className="text-sm wrap-anywhere" role="status">
          {info}
        </p>
      )}
      {retry && (
        <div role="alert">
          {label('unknown')}{' '}
          <Button disabled={saving} onClick={() => execute(retry)}>
            {label('recheck')}
          </Button>
        </div>
      )}
      {queue.isError ? (
        <p role="alert">{label('unavailable')}</p>
      ) : !q ? (
        <p role="status">{label('checking')}</p>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {label('summary', { count: q.total, time: new Date(q.at).toLocaleTimeString(locale) })}
          </p>
          {!q.items.length && <p>{t('nothing')}</p>}
          {Array.from(groups, ([publisher, items]) => (
            <section key={publisher} className="space-y-3 rounded-lg border p-4">
              <h3 className="text-muted-foreground text-sm wrap-anywhere">
                {label('publisherId', { id: publisher })}
              </h3>
              {items.map((item) => (
                <div key={item.id + '-' + item.revision}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <strong>
                        {item.kind === 'license' ? t('licenses') : t('publishers')} ·{' '}
                        {label(item.stage)}
                      </strong>
                      <p className="text-muted-foreground text-sm">
                        {label('round', { round: item.generation, version: item.revision })} ·{' '}
                        {new Date(item.received_at).toLocaleString(locale)} ·{' '}
                        {label(item.assigned ? 'assigned' : 'unassigned')}
                      </p>
                      {item.due_at && (
                        <p>
                          {label('due', { date: new Date(item.due_at).toLocaleString(locale) })}
                        </p>
                      )}
                    </div>
                    {!supervisor && !item.assigned ? (
                      <Button disabled={disabled} onClick={() => command(item, 'claim')}>
                        {label('claim')}
                      </Button>
                    ) : (
                      <Button
                        disabled={disabled}
                        variant="outline"
                        aria-expanded={item.id === expanded}
                        onClick={() => open(item.id === expanded ? '' : item.id)}
                      >
                        {label(
                          item.id === expanded ? 'close' : supervisor ? 'dispatch' : 'inspect',
                        )}
                      </Button>
                    )}
                  </div>
                  {expanded === item.id && (
                    <CasePanel
                      item={item}
                      actor={actor}
                      supervisor={supervisor}
                      busy={disabled}
                      send={(...args) => command(item, ...args)}
                    />
                  )}
                </div>
              ))}
            </section>
          ))}
          {(page > 1 || q.more) && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={page === 1 || disabled}
                onClick={() => navigate(view, page - 1)}
              >
                {label('prev')}
              </Button>
              <Button disabled={!q.more || disabled} onClick={() => navigate(view, page + 1)}>
                {label('next')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
