import { track } from '../../../../analytics/events'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, List } from 'lucide-react'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

import { CATEGORIES, TOPICS, type Topic } from '../../../../config/libraryTopics'
import { usePublicControls } from '../../../../config/publicControls'
function TopicDiagram({ kind }: { kind: Topic['diagram'] }) {
  return (
    <svg viewBox="0 0 360 116" className="cvlib-diagram-svg" aria-hidden="true">
      {kind === 'pixels' && (
        <>
          {[0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => (
            <rect
              key={`${r}-${c}`}
              x={40 + c * 22}
              y={19 + r * 19}
              width={20}
              height={17}
              rx={2}
              fill={['#4C4236', '#8F806E', '#D9C4A5', '#91A187'][(r + c) % 4]}
            />
          )))}
          <text x={164} y={50} fill="#E8DECE" fontSize="11.5" fontFamily="monospace">Tensor [H × W × 3]</text>
          <text x={164} y={70} fill="#BAA78C" fontSize="10.5" fontFamily="monospace">0..255 → [0.0, 1.0]</text>
        </>
      )}
      {kind === 'conv' && (
        <>
          <rect x={30} y={22} width={72} height={72} rx={3} fill="none" stroke="#BAA78C" strokeWidth="1.5" />
          <rect x={46} y={34} width={36} height={36} rx={2} fill="rgb(145 161 135 / 0.28)" stroke="#91A187" />
          <line x1={86} y1={52} x2={156} y2={52} stroke="#D9C4A5" strokeDasharray="3 3" />
          <rect x={162} y={30} width={56} height={56} rx={3} fill="rgb(217 196 165 / 0.18)" stroke="#E8DECE" />
          <text x={236} y={55} fill="#D9C4A5" fontSize="11" fontFamily="monospace">Feature Map</text>
          <text x={236} y={73} fill="#8F806E" fontSize="10" fontFamily="monospace">(I * K)(x, y)</text>
        </>
      )}
      {kind === 'edges' && (
        <>
          <rect x={44} y={25} width={76} height={64} fill="none" stroke="#D9C4A5" strokeWidth="2" />
          <circle cx={44} cy={25} r={5} fill="#91A187" />
          <circle cx={120} cy={25} r={5} fill="#91A187" />
          <circle cx={120} cy={89} r={5} fill="#91A187" />
          <text x={152} y={52} fill="#E8DECE" fontSize="11" fontFamily="monospace">∇x, ∇y corners</text>
          <text x={152} y={72} fill="#BAA78C" fontSize="10" fontFamily="monospace">min eigenvalue λ &gt; τ</text>
        </>
      )}
      {(kind === 'bbox' || kind === 'yolo') && (
        <>
          <rect x={38} y={24} width={104} height={68} rx={3} fill="none" stroke="#91A187" strokeWidth="1.8" strokeDasharray="4 2" />
          <rect x={38} y={13} width={78} height={15} fill="#91A187" rx={2} />
          <text x={44} y={23} fill="#171410" fontSize="9.5" fontFamily="monospace">object 0.94</text>
          <text x={164} y={50} fill="#E8DECE" fontSize="11" fontFamily="monospace">[xc, yc, w, h]</text>
          <text x={164} y={70} fill="#BAA78C" fontSize="10" fontFamily="monospace">class + conf score</text>
        </>
      )}
      {(kind === 'iou' || kind === 'nms') && (
        <>
          <rect x={46} y={24} width={70} height={54} rx={2} fill="rgb(217 196 165 / 0.14)" stroke="#D9C4A5" strokeWidth="1.5" />
          <rect x={78} y={38} width={70} height={54} rx={2} fill="rgb(145 161 135 / 0.24)" stroke="#91A187" strokeWidth="1.5" />
          <text x={172} y={50} fill="#E8DECE" fontSize="11" fontFamily="monospace">Overlap ∩ / Union ∪</text>
          <text x={172} y={70} fill="#BAA78C" fontSize="10" fontFamily="monospace">Keep highest p(c)</text>
        </>
      )}
      {kind === 'landmarks' && (
        <>
          {[[76, 90], [70, 58], [56, 35], [76, 22], [95, 29], [108, 46]].map(([x, y], i, arr) => (
            <g key={i}>
              {i > 0 && <line x1={arr[0][0]} y1={arr[0][1]} x2={x} y2={y} stroke="#BAA78C" strokeWidth="1.5" />}
              <circle cx={x} cy={y} r={3.8} fill={i === 0 ? '#D9C4A5' : '#91A187'} />
            </g>
          ))}
          <text x={152} y={50} fill="#E8DECE" fontSize="11" fontFamily="monospace">21 landmarks (x,y,z)</text>
          <text x={152} y={70} fill="#BAA78C" fontSize="10" fontFamily="monospace">hand kinematic graph</text>
        </>
      )}
      {kind === 'optical' && (
        <>
          {[0, 1, 2].map(r => [0, 1, 2, 3].map(c => (
            <g key={`${r}-${c}`}>
              <circle cx={44 + c * 30} cy={28 + r * 28} r={2.2} fill="#BAA78C" />
              <line x1={44 + c * 30} y1={28 + r * 28} x2={60 + c * 30} y2={19 + r * 28} stroke="#91A187" strokeWidth="1.6" />
            </g>
          )))}
          <text x={182} y={58} fill="#E8DECE" fontSize="11" fontFamily="monospace">Motion field (u, v)</text>
        </>
      )}
      {kind === 'calibration' && (
        <>
          {[0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => (
            <rect
              key={`${r}-${c}`}
              x={38 + c * 17}
              y={23 + r * 17}
              width={17}
              height={17}
              fill={(r + c) % 2 === 0 ? '#E8DECE' : '#352D25'}
            />
          )))}
          <text x={148} y={50} fill="#E8DECE" fontSize="10.5" fontFamily="monospace">Intrinsics K (fx, fy, cx, cy)</text>
          <text x={148} y={70} fill="#BAA78C" fontSize="10" fontFamily="monospace">Distortion k1, k2, p1, p2</text>
        </>
      )}
      {kind === 'neural' && (
        <>
          {[28, 57, 86].map(y1 => [40, 74].map(y2 => (
            <line key={`${y1}-${y2}`} x1={62} y1={y1} x2={126} y2={y2} stroke="#4C4236" strokeWidth="1.4" />
          )))}
          {[28, 57, 86].map(y => <circle key={`a-${y}`} cx={62} cy={y} r={5.2} fill="#D9C4A5" />)}
          {[40, 74].map(y => <circle key={`b-${y}`} cx={126} cy={y} r={6.2} fill="#91A187" />)}
          <text x={160} y={50} fill="#E8DECE" fontSize="11" fontFamily="monospace">Forward y = f(x; θ)</text>
          <text x={160} y={70} fill="#BAA78C" fontSize="10" fontFamily="monospace">Backprop −η∇L</text>
        </>
      )}
    </svg>
  )
}

export default function CVLibraryModal() {
  const { controls } = usePublicControls()
  const { lang } = useVision()
  const topics = TOPICS.flatMap(topic => {
    const patch = controls[`chapter-${topic.id}`]
    if (patch?.published === false) return []
    return [{ ...topic, title: patch?.title ?? topic.title, note: patch?.note ?? topic.note }]
  })
  if (!topics.length) return <WorkspaceDialog slug="cv_library" title={lang === 'vi' ? 'Thư viện CV' : 'Vision Library'}>
    <p>{lang === 'vi' ? 'Chưa có chương nào được xuất bản.' : 'No chapters are published.'}</p>
  </WorkspaceDialog>
  return <LibraryReader topics={topics} />
}
function LibraryReader({topics}: {topics: Topic[]}) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const [selectedId, setSelectedId] = useState(topics[0].id)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const visibleId = topics.some(topic => topic.id === selectedId) ? selectedId : topics[0].id
  const reportedChapter = useRef('')
  useEffect(() => {
    if (reportedChapter.current === visibleId) return
    reportedChapter.current = visibleId
    track('library_chapter_opened', visibleId)
  }, [visibleId])
  const readerRef = useRef<HTMLDivElement>(null)

  const activeIdx = Math.max(0, topics.findIndex(t => t.id === visibleId))
  const topicIndexMap = useMemo(() => new Map(topics.map((t, i) => [t.id, i + 1])), [topics])
  const active = topics[activeIdx]
  const prevTopic = activeIdx > 0 ? topics[activeIdx - 1] : null
  const nextTopic = activeIdx < topics.length - 1 ? topics[activeIdx + 1] : null
  const activeCategory = CATEGORIES.find(c => c.id === active.category)
  const progressPct = Math.round(((activeIdx + 1) / topics.length) * 100)

  const selectTopic = (id: string) => {
    setSelectedId(id)
    setMobileMenuOpen(false)
    readerRef.current?.scrollTo({ top: 0, behavior: 'auto' })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      if (e.key === 'ArrowLeft' && prevTopic) {
        e.preventDefault()
        setSelectedId(prevTopic.id)
        readerRef.current?.scrollTo({ top: 0, behavior: 'auto' })
      } else if (e.key === 'ArrowRight' && nextTopic) {
        e.preventDefault()
        setSelectedId(nextTopic.id)
        readerRef.current?.scrollTo({ top: 0, behavior: 'auto' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prevTopic, nextTopic])

  const progressBadge = (
    <div className="cvlib-progress-pill" aria-label={vi ? `Bài ${activeIdx + 1} trên ${topics.length}` : `Module ${activeIdx + 1} of ${topics.length}`}>
      <span className="cvlib-progress-text">
        {String(activeIdx + 1).padStart(2, '0')} / {topics.length}
      </span>
      <span className="cvlib-progress-bar" aria-hidden="true">
        <span className="cvlib-progress-fill" style={{ width: `${progressPct}%` }} />
      </span>
    </div>
  )

  return (
    <WorkspaceDialog
      title={vi ? 'Thư viện Thị giác Máy tính' : 'Computer Vision Handbook'}
      wide
      headerExtra={progressBadge}
    >
      {/* Mobile collapsible chapter picker */}
      <div className="cvlib-mobile-picker">
        <button
          type="button"
          className="cvlib-picker-trigger"
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen(o => !o)}
        >
          <span className="cvlib-picker-left">
            <List size={15} aria-hidden="true" />
            <span className="cvlib-picker-num">{String(activeIdx + 1).padStart(2, '0')}</span>
            <span className="cvlib-picker-title">{active.title[lang]}</span>
          </span>
          <ChevronDown
            size={16}
            className={`cvlib-picker-chevron ${mobileMenuOpen ? 'is-open' : ''}`}
            aria-hidden="true"
          />
        </button>

        {mobileMenuOpen && (
          <nav className="cvlib-mobile-drawer" aria-label={vi ? 'Mục lục chuyên đề' : 'Handbook chapters'}>
            {CATEGORIES.map(cat => {
              const catTopics = topics.filter(t => t.category === cat.id)
              return (
                <div key={cat.id} className="cvlib-cat-group">
                  <div className="cvlib-cat-label">{cat.label[lang]}</div>
                  {catTopics.map(topic => {
                    const num = topicIndexMap.get(topic.id) ?? 1
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        className="cvlib-nav-item"
                        aria-current={topic.id === active.id ? 'true' : undefined}
                        onClick={() => selectTopic(topic.id)}
                      >
                        <span className="cvlib-nav-num">{String(num).padStart(2, '0')}</span>
                        <span className="cvlib-nav-title">{topic.title[lang]}</span>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </nav>
        )}
      </div>

      <div className="cvlib-layout">
        {/* Desktop categorized chapter sidebar */}
        <nav className="cvlib-sidebar" aria-label={vi ? 'Mục lục chuyên đề' : 'Handbook chapters'}>
          {CATEGORIES.map(cat => {
            const catTopics = topics.filter(t => t.category === cat.id)
            return (
              <div key={cat.id} className="cvlib-cat-group">
                <div className="cvlib-cat-label">{cat.label[lang]}</div>
                {catTopics.map(topic => {
                  const num = topicIndexMap.get(topic.id) ?? 1
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      className="cvlib-nav-item"
                      aria-current={topic.id === active.id ? 'true' : undefined}
                      onClick={() => selectTopic(topic.id)}
                    >
                      <span className="cvlib-nav-num">{String(num).padStart(2, '0')}</span>
                      <span className="cvlib-nav-title">{topic.title[lang]}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </nav>

        {/* Main reading column */}
        <article ref={readerRef} className="cvlib-reader">
          <div className="cvlib-reader-inner">
            <div className="cvlib-eyebrow-row">
              <span className="cvlib-eyebrow">
                {activeCategory?.label[lang]} · {active.tag}
              </span>
              <BookOpen size={15} className="cvlib-eyebrow-icon" aria-hidden="true" />
            </div>

            <h2 className="cvlib-lesson-title">{active.title[lang]}</h2>

            <p className="cvlib-summary">{active.summary[lang]}</p>

            <figure className="cvlib-figure">
              <TopicDiagram kind={active.diagram} />
              <figcaption className="cvlib-figcaption">{active.diagramCaption[lang]}</figcaption>
            </figure>

            <section className="cvlib-formula-section" aria-label={vi ? 'Biểu thức toán học' : 'Mathematical formulation'}>
              <span className="cvlib-section-label">
                {vi ? 'Biểu thức / Biểu diễn' : 'Formulation'}
              </span>
              <div className="cvlib-formula-box">{active.formula}</div>
            </section>

            <aside className="cvlib-note">
              <span className="cvlib-note-label">{vi ? 'Ghi chú thực hành' : 'Applied Note'}</span>
              <p>{active.note[lang]}</p>
            </aside>

            <nav className="cvlib-pager" aria-label={vi ? 'Điều hướng bài học' : 'Lesson navigation'}>
              <button
                type="button"
                className="cvlib-pager-btn"
                disabled={!prevTopic}
                onClick={() => prevTopic && selectTopic(prevTopic.id)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span className="cvlib-pager-meta">
                  <small>{vi ? 'Bài trước' : 'Previous'}</small>
                  <strong>{prevTopic ? prevTopic.title[lang] : '—'}</strong>
                </span>
              </button>

              <button
                type="button"
                className="cvlib-pager-btn is-next"
                disabled={!nextTopic}
                onClick={() => nextTopic && selectTopic(nextTopic.id)}
              >
                <span className="cvlib-pager-meta">
                  <small>{vi ? 'Bài tiếp' : 'Next'}</small>
                  <strong>{nextTopic ? nextTopic.title[lang] : '—'}</strong>
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </nav>
          </div>
        </article>
      </div>
    </WorkspaceDialog>
  )
}
