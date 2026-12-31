import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, post, request } from './api'
import { adminCopy, type AdminLang, type Page } from './i18n'
import { ROOM_REGISTRY } from '../../room3d/registry'
import { TOOL_REGISTRY } from '../../shared/config/system'
import { TOPICS } from '../../shared/config/libraryTopics'
import type { AdminControls, LocalizedText, ToolSwitch } from '../../shared/config/controlTypes'
import { refreshPublicControls } from '../../shared/config/publicControls'

export const managementPages = ['availability', 'assistant', 'library', 'features'] as const
export type ManagementPage = typeof managementPages[number]
type Document = { controls: AdminControls; revision: number }
const emptyText = { en: '', vi: '' }

function TextPair({ label, value, max, required = false }: {
  label: string; value: LocalizedText; max: number; required?: boolean
}) {
  return <fieldset className="control-text-pair"><legend>{label}</legend>
    {(['en', 'vi'] as const).map(language => <label key={language}>
      <span lang={language}>{language === 'en' ? 'English' : 'Tiếng Việt'}</span>
      <textarea name={label + language} defaultValue={value[language]} rows={max > 240 ? 4 : 2}
        maxLength={max} required={required}/>
    </label>)}
  </fieldset>
}
function readPair(data: FormData, label: string): LocalizedText {
  return { en: String(data.get(label + 'en') ?? '').trim(), vi: String(data.get(label + 'vi') ?? '').trim() }
}

export function Management({ page, lang, onExpired, navigate }: {
  page: ManagementPage | 'settings'; lang: AdminLang; onExpired: () => void; navigate: (page: Page) => void
}) {
  const [doc, setDoc] = useState<Document | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [reload, setReload] = useState(0)
  const [chapter, setChapter] = useState(TOPICS[0].id)
  const t = adminCopy[lang]
  const vi = lang === 'vi'
  const [expired] = useState(() => onExpired)
  const fallbackRef = useRef(t.common.serviceUnavailable)
  fallbackRef.current = t.common.serviceUnavailable
  useEffect(() => {
    const controller = new AbortController()
    setMessage('')
    setFailed(false)
    request('control', fallbackRef.current, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setDoc(value) })
      .catch(error => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) expired()
        else { setFailed(true); setMessage(fallbackRef.current) }
      })
    return () => controller.abort()
  }, [reload, expired])

  async function save(key: string, value: unknown) {
    if (!doc || busy) return
    setBusy(true)
    setFailed(false)
    setMessage('')
    try {
      setDoc(await request('control', fallbackRef.current, post({ revision: doc.revision, key, value })))
      setMessage(t.settings.saved)
      void refreshPublicControls()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expired()
      else {
        setFailed(true)
        setMessage(error instanceof ApiError && error.status === 409
          ? (vi ? 'Cấu hình đã thay đổi ở phiên khác. Tải lại để xem bản mới.' : 'Another session changed this configuration. Reload to see the latest version.')
          : fallbackRef.current)
      }
    } finally { setBusy(false) }
  }
  function toggle(key: ToolSwitch | 'maintenance' | 'node_01', label: string) {
    return <label className="control-toggle" key={key}><span>{label}</span>
      <input type="checkbox" checked={doc?.controls[key] ?? key !== 'maintenance'} disabled={busy}
        onChange={event => void save(key, event.target.checked)}/></label>
  }
  const topic = TOPICS.find(item => item.id === chapter)!
  const patch = doc?.controls[`chapter-${chapter}`]
  const title = vi ? 'Tiêu đề' : 'Chapter title'
  const note = vi ? 'Ghi chú bài học' : 'Learning note'
  const textLabel = page === 'assistant' ? (vi ? 'Hướng dẫn dự thảo' : 'Draft instructions') : (vi ? 'Thông báo Terminal' : 'Terminal notice')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (page === 'library') void save('chapter-' + chapter, {
      published: data.has('published'), title: readPair(data, title), note: readPair(data, note),
    })
    else void save(page === 'assistant' ? 'assistant' : 'notice', readPair(data, textLabel))
  }
  return <section className="panel management">
    {!doc && !failed && <p role="status">{t.common.checkingSession}</p>}
    {doc && <>
      {page === 'availability' && ROOM_REGISTRY.map(room => room.implemented
        ? toggle('node_01', room.displayLabel)
        : <div key={room.id} className="control-toggle"><span>{room.displayLabel}</span><small>{room.statusLabel[lang]}</small></div>)}
      {page === 'features' && TOOL_REGISTRY.map(tool => toggle(tool.id as ToolSwitch, tool.title[lang]))}
      {page === 'assistant' && <><h2>{vi ? 'Trợ lý Terminal đang phát triển' : 'Terminal assistant in development'}</h2>
        <p>{vi ? 'Chưa kết nối nhà cung cấp AI. Số yêu cầu API, token và chi phí chưa khả dụng. Bản dự thảo chỉ hiển thị cho quản trị viên.' : 'No AI provider is connected. API requests, tokens and costs are unavailable. Only administrators can see the draft.'}</p>
        <button type="button" onClick={() => navigate('tools')}>{vi ? 'Xem lượt dùng công cụ trong Workspace' : 'View workspace tool usage'}</button></>}
      {page === 'settings' && <><h2>{vi ? 'Cấu hình website' : 'Website settings'}</h2>
        {toggle('maintenance', vi ? 'Bảo trì · tạm đóng tất cả phòng' : 'Maintenance · pause access to all rooms')}</>}
      {page === 'library' && <label>{vi ? 'Chọn chương' : 'Select chapter'}<select value={chapter} disabled={busy}
        onChange={event => {setChapter(event.target.value); setMessage('')}}>
        {TOPICS.map(item => <option key={item.id} value={item.id}>{doc.controls[`chapter-${item.id}`]?.title?.[lang] ?? item.title[lang]}</option>)}
      </select></label>}
      {['assistant', 'library', 'settings'].includes(page) && <form onSubmit={submit} key={`${page}-${chapter}-${reload}-${lang}-${doc.revision}`}>
        {page === 'library' ? <>
          <label className="control-toggle">{vi ? 'Xuất bản' : 'Published'}<input type="checkbox" name="published" defaultChecked={patch?.published !== false}/></label>
          <TextPair label={title} value={patch?.title ?? topic.title} max={120} required/>
          <TextPair label={note} value={patch?.note ?? topic.note} max={2000} required/>
        </> : <TextPair label={textLabel} value={doc.controls[page === 'assistant' ? 'assistant' : 'notice'] ?? emptyText} max={page === 'assistant' ? 2000 : 240}/>}
        <button className="primary" disabled={busy || failed}>{t.settings.save}</button>
      </form>}
    </>}
    {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
    {failed && <button type="button" onClick={() => {setDoc(null); setReload(value => value + 1)}}>{t.common.retry}</button>}
  </section>
}
