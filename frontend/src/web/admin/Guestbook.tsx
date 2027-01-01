import { useEffect, useRef, useState } from 'react'
import { ApiError, post, request } from './api'
import { adminCopy, type AdminLang } from './i18n'

interface Entry {
  id: string
  name: string
  message: string
  created_at: string
}
type Kind = 'pending' | 'approved'
type Lists = Record<Kind, Entry[]>

const copy = {
  en: {
    pending: 'Waiting for approval', approved: 'In the guestbook', nonePending: 'Nothing is waiting.', noneApproved: 'Nothing approved yet.',
    approve: 'Approve', remove: 'Delete', sure: 'Delete for good?', keep: 'Keep',
    approvedNow: 'Approved. Visitors can read it now.', removedNow: 'Deleted.', gone: 'It was already handled. The list is up to date again.',
  },
  vi: {
    pending: 'Chờ duyệt', approved: 'Đang hiện trong sổ', nonePending: 'Không có câu nào đang chờ.', noneApproved: 'Chưa duyệt câu nào.',
    approve: 'Duyệt', remove: 'Xoá', sure: 'Xoá hẳn?', keep: 'Giữ lại',
    approvedNow: 'Đã duyệt. Khách đọc được rồi.', removedNow: 'Đã xoá.', gone: 'Câu này đã được xử lý rồi. Danh sách vừa được tải lại.',
  },
} as const

/** The guestbook's lines: those waiting to be approved first. They are strangers' words, and shown as plain text only. */
export function Guestbook({ lang, onExpired }: { lang: AdminLang; onExpired: () => void }) {
  const [lists, setLists] = useState<Lists | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState<string | null>(null)
  const [message, setMessage] = useState<{ text: string; failed?: boolean } | null>(null)
  const [reload, setReload] = useState(0)
  const t = copy[lang]
  const { common } = adminCopy[lang]
  const nowRef = useRef({ fallback: common.serviceUnavailable, onExpired })
  nowRef.current = { fallback: common.serviceUnavailable, onExpired }

  useEffect(() => {
    const controller = new AbortController()
    request('guestbook', nowRef.current.fallback, { signal: controller.signal })
      .then((value: Lists) => { if (!controller.signal.aborted) setLists(value) })
      .catch(error => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) nowRef.current.onExpired()
        else setMessage({ text: nowRef.current.fallback, failed: true })
      })
    return () => controller.abort()
  }, [reload])

  async function moderate(entry: Entry, action: 'approve' | 'delete') {
    if (busy) return
    setBusy(true)
    setMessage(null)
    try {
      await request('guestbook', nowRef.current.fallback, post({ id: entry.id, action }))
      setLists(now => now && {
        pending: now.pending.filter(({ id }) => id !== entry.id),
        approved: action === 'approve'
          ? [entry, ...now.approved].sort((a, b) => b.created_at.localeCompare(a.created_at))
          : now.approved.filter(({ id }) => id !== entry.id),
      })
      setMessage({ text: action === 'approve' ? t.approvedNow : t.removedNow })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired()
      else if (error instanceof ApiError && error.status === 404) {
        setMessage({ text: t.gone })
        setReload(n => n + 1)
      } else setMessage({ text: common.serviceUnavailable, failed: true })
    } finally {
      setBusy(false)
      setAsking(null)
    }
  }

  const list = (kind: Kind) => (
    <section className="panel guestbook" aria-labelledby={`guestbook-${kind}`}>
      <h2 id={`guestbook-${kind}`}>{t[kind]} ({lists![kind].length})</h2>
      {lists![kind].length === 0 && <p>{kind === 'pending' ? t.nonePending : t.noneApproved}</p>}
      <ul>
        {lists![kind].map(entry => (
          <li key={entry.id}>
            <p className="guestbook-message">{entry.message}</p>
            <p className="guestbook-from">
              <strong>{entry.name}</strong>
              <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</time>
            </p>
            <div className="guestbook-actions">
              {asking === entry.id ? (
                <>
                  <span>{t.sure}</span>
                  <button type="button" className="danger" disabled={busy} autoFocus onClick={() => void moderate(entry, 'delete')}>{t.remove}</button>
                  <button type="button" disabled={busy} onClick={() => setAsking(null)}>{t.keep}</button>
                </>
              ) : (
                <>
                  {kind === 'pending' && <button type="button" className="primary" disabled={busy} onClick={() => void moderate(entry, 'approve')}>{t.approve}</button>}
                  <button type="button" disabled={busy} onClick={() => setAsking(entry.id)}>{t.remove}</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <>
      {message && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'alert' : undefined}>
        {message.text}{' '}
        {message.failed && !lists && <button type="button" onClick={() => { setMessage(null); setReload(n => n + 1) }}>{common.retry}</button>}
      </p>}
      {!lists && !message && <p role="status">{common.loadingReport}</p>}
      {lists && <>{list('pending')}{list('approved')}</>}
    </>
  )
}
