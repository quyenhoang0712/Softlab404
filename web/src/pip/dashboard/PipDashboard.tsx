import { useEffect, useId, useRef, useState } from 'react'
import { Brain, Play, RotateCcw, Sparkles, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { useI18n } from '../../i18n'
import { PIP_EXPRESSION_IDS } from '../animation/expressions'
import { BOND_STAGES, MOMENT_LABELS, effectiveStage, stageInfoFor } from '../bond'
import { usePip } from '../PipContext'
import { PipLogo } from '../svg/PipIcons'
import { PIP_ANIMATION_IDS } from '../types'

interface PipDashboardProps {
  open: boolean
  onClose: () => void
}

/**
 * PIP Intelligence Dashboard — developer debug & telemetry dialog.
 * Uses native <dialog> (showModal, Esc dismissal, light dismiss, overscroll-behavior: contain).
 * Displays strictly real metrics computed by the on-device Disjoint LinUCB model.
 */
export function PipDashboard({ open, onClose }: PipDashboardProps) {
  const { lang } = useI18n()
  const {
    snapshot,
    currentAnimation,
    currentExpression,
    currentGoal,
    internalState,
    lastDecision,
    decisionHistory,
    longTermMemory,
    bond,
    autoMode,
    paused,
    reducedMotion,
    spatialDebugOverlay,
    theme,
    playAnimation,
    setExpression,
    runAutonomousCycle,
    runPredict,
    runLearn,
    giveFeedback,
    setSpatialDebugOverlay,
    resetModel,
  } = usePip()

  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Fallback light-dismiss for browsers without native dialog closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if ('closedBy' in HTMLDialogElement.prototype) return

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }
    let pressedOutside = false
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e)
    }
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close()
    }
    dialog.addEventListener('pointerdown', onDown)
    dialog.addEventListener('pointerup', onUp)
    return () => {
      dialog.removeEventListener('pointerdown', onDown)
      dialog.removeEventListener('pointerup', onUp)
    }
  }, [])

  const totalPulls = Object.values(snapshot.actionDistribution).reduce((acc, n) => acc + n, 0)
  const rewardPoints = snapshot.rewardHistory.slice(-24)
  const bondStage = effectiveStage(bond)
  const bondInfo = stageInfoFor(bondStage)
  const bondPct = Math.round(bond.friendship * 100)

  const handleReset = async () => {
    if (!confirmReset) {
      setConfirmReset(true)
      return
    }
    setConfirmReset(false)
    await resetModel()
  }

  return (
    <dialog
      ref={dialogRef}
      className={`pip-dashboard-dialog pip-theme-${theme}`}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        setConfirmReset(false)
        onClose()
      }}
    >
      <div className="pip-dash-shell">
        <header className="pip-dash-header">
          <div className="pip-dash-title-group">
            <PipLogo size={24} />
            <div>
              <h1 id={titleId} className="pip-dash-title">
                {lang === 'vi' ? 'PIP Intelligence Dashboard' : 'PIP Intelligence Dashboard'}
              </h1>
              <p className="pip-dash-subtitle">
                {snapshot.architecture} · <code>{snapshot.modelVersion}</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            className="pip-dash-close"
            onClick={() => dialogRef.current?.close()}
            aria-label={lang === 'vi' ? 'Đóng bảng debug' : 'Close debug dashboard'}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="pip-dash-notice">
          {lang === 'vi'
            ? 'Chỉ số bên dưới được tính trực tiếp từ dữ liệu tương tác thực tế trên trình duyệt (không giả lập accuracy). Hiệu ứng SVG của PIP là minh họa trực quan trạng thái hoạt động.'
            : 'Metrics below are computed directly from real on-device interactions (no fabricated accuracy). PIP SVG overlays are visual state indicators.'}
        </div>

        {/* Top Summary KPIs */}
        <section className="pip-dash-kpis" aria-label="Model summary">
          <div className="pip-kpi">
            <span className="pip-kpi-label">{lang === 'vi' ? 'Mẫu tương tác' : 'Interaction Samples'}</span>
            <strong className="pip-kpi-val">{snapshot.sampleCount}</strong>
            <span className="pip-kpi-sub">storage: {snapshot.storageBackend}</span>
          </div>
          <div className="pip-kpi">
            <span className="pip-kpi-label">{lang === 'vi' ? 'Reward trung bình' : 'Mean Reward'}</span>
            <strong className="pip-kpi-val">{snapshot.meanReward.toFixed(3)}</strong>
            <span className="pip-kpi-sub">sum: {snapshot.cumulativeReward.toFixed(2)}</span>
          </div>
          <div className="pip-kpi">
            <span className="pip-kpi-label">{lang === 'vi' ? 'Chấp nhận gợi ý' : 'Suggestion Accept'}</span>
            <strong className="pip-kpi-val">
              {snapshot.suggestionsShown > 0 ? `${Math.round(snapshot.acceptanceRate * 100)}%` : '—'}
            </strong>
            <span className="pip-kpi-sub">
              {snapshot.suggestionsAccepted}/{snapshot.suggestionsShown}
            </span>
          </div>
          <div className="pip-kpi">
            <span className="pip-kpi-label">{lang === 'vi' ? 'Trạng thái hoạt ảnh' : 'Animation State'}</span>
            <strong className="pip-kpi-val pip-kpi-mono">{currentAnimation}</strong>
            <span className="pip-kpi-sub">
              auto: {autoMode ? 'on' : 'off'} · {paused ? 'paused' : reducedMotion ? 'reduced' : '60fps'}
            </span>
          </div>
        </section>

        {/* Learning Maturity Progress */}
        <section className="pip-dash-card">
          <div className="pip-card-head">
            <h2>{lang === 'vi' ? 'Tiến độ hội tụ mẫu (Learning Progress)' : 'Sample Maturity (Learning Progress)'}</h2>
            <span className="pip-mono-badge">
              {snapshot.sampleCount}/30 ({snapshot.maturityProgress}%) · ||θ||₂ = {snapshot.parameterL2Norm.toFixed(3)}
            </span>
          </div>
          <div className="pip-progress-track" role="progressbar" aria-valuenow={snapshot.maturityProgress} aria-valuemin={0} aria-valuemax={100}>
            <div className="pip-progress-fill" style={{ width: `${snapshot.maturityProgress}%` }} />
          </div>
        </section>

        <div className="pip-dash-grid">
          {/* 8D Feature Vector */}
          <section className="pip-dash-card">
            <div className="pip-card-head">
              <h2>{lang === 'vi' ? 'Vector đặc trưng (8D Context)' : 'Feature Vector (8D Context)'}</h2>
              <span className="pip-mono-badge">α={snapshot.alpha} · λ={snapshot.lambda}</span>
            </div>
            <div className="pip-bar-list">
              {snapshot.featureNames.map((name, idx) => {
                const v = snapshot.lastFeatureVector[idx] ?? 0
                return (
                  <div key={name} className="pip-bar-row">
                    <span className="pip-bar-label">{name}</span>
                    <span className="pip-bar-track">
                      <span className="pip-bar-fill" style={{ width: `${Math.round(v * 100)}%` }} />
                    </span>
                    <span className="pip-bar-num">{v.toFixed(3)}</span>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Action Distribution */}
          <section className="pip-dash-card">
            <div className="pip-card-head">
              <h2>{lang === 'vi' ? 'Phân phối hành động' : 'Action Distribution'}</h2>
              <span className="pip-mono-badge">K={snapshot.armCount} arms</span>
            </div>
            <div className="pip-bar-list">
              {snapshot.armScores.map(item => {
                const pct = totalPulls > 0 ? Math.round((item.pulls / totalPulls) * 100) : 0
                return (
                  <div key={item.arm} className="pip-bar-row">
                    <span className="pip-bar-label">{item.arm}</span>
                    <span className="pip-bar-track">
                      <span className="pip-bar-fill pip-bar-warm" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="pip-bar-num">
                      {item.pulls} ({pct}%)
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* Prediction Scores Table */}
        <section className="pip-dash-card">
          <div className="pip-card-head">
            <h2>{lang === 'vi' ? 'Điểm dự đoán LinUCB (Prediction Scores)' : 'LinUCB Prediction Scores'}</h2>
            {snapshot.lastPrediction?.suggestedCommand && (
              <span className="pip-mono-badge">
                cmd: {snapshot.lastPrediction.suggestedCommand.command} ({Math.round(snapshot.lastPrediction.suggestedCommand.probability * 100)}%)
              </span>
            )}
          </div>
          <div className="pip-table-wrap">
            <table className="pip-table">
              <thead>
                <tr>
                  <th>Arm</th>
                  <th>E[r|x]</th>
                  <th>UCB Bonus</th>
                  <th>Total UCB</th>
                  <th>Pulls</th>
                  <th>Mean r</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.armScores.map(row => {
                  const isChosen = snapshot.lastPrediction?.chosenArm === row.arm
                  return (
                    <tr key={row.arm} className={isChosen ? 'is-chosen' : ''}>
                      <td><code>{row.arm}</code></td>
                      <td>{row.expectedReward.toFixed(3)}</td>
                      <td>+{row.uncertaintyBonus.toFixed(3)}</td>
                      <td><strong>{row.ucbScore.toFixed(3)}</strong></td>
                      <td>{row.pulls}</td>
                      <td>{row.meanReward.toFixed(3)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="pip-dash-grid">
          {/* Reward History Sparkline */}
          <section className="pip-dash-card">
            <div className="pip-card-head">
              <h2>{lang === 'vi' ? 'Lịch sử Reward' : 'Reward History'}</h2>
              <span className="pip-mono-badge">{snapshot.rewardHistory.length} events</span>
            </div>
            {rewardPoints.length === 0 ? (
              <p className="pip-empty-hint">
                {lang === 'vi'
                  ? 'Chưa có dữ liệu reward. Dùng nút +1 / -1 hoặc lệnh pip feedback.'
                  : 'No reward samples yet. Use +1 / -1 or run pip feedback.'}
              </p>
            ) : (
              <svg className="pip-sparkline" viewBox="0 0 240 68" role="img" aria-label="Reward history sparkline">
                <line x1="0" y1="34" x2="240" y2="34" stroke="currentColor" strokeOpacity="0.2" strokeDasharray="3 3" />
                <polyline
                  fill="none"
                  stroke="#91A187"
                  strokeWidth="2"
                  points={rewardPoints
                    .map((pt, i) => {
                      const x = rewardPoints.length === 1 ? 120 : (i / (rewardPoints.length - 1)) * 232 + 4
                      const y = 34 - pt.reward * 26
                      return `${x.toFixed(1)},${y.toFixed(1)}`
                    })
                    .join(' ')}
                />
                {rewardPoints.map((pt, i) => {
                  const x = rewardPoints.length === 1 ? 120 : (i / (rewardPoints.length - 1)) * 232 + 4
                  const y = 34 - pt.reward * 26
                  return (
                    <circle
                      key={`${pt.timestamp}-${i}`}
                      cx={x}
                      cy={y}
                      r="2.6"
                      fill={pt.reward >= 0 ? '#91A187' : '#C47869'}
                    />
                  )
                })}
              </svg>
            )}
          </section>

          {/* Learning History Log */}
          <section className="pip-dash-card">
            <div className="pip-card-head">
              <h2>{lang === 'vi' ? 'Lịch sử học (Learning History)' : 'Learning History'}</h2>
              <span className="pip-mono-badge">recent {Math.min(8, snapshot.learningHistory.length)}</span>
            </div>
            {snapshot.learningHistory.length === 0 ? (
              <p className="pip-empty-hint">
                {lang === 'vi' ? 'Chưa có sự kiện học nào.' : 'No learning events recorded yet.'}
              </p>
            ) : (
              <ul className="pip-log-list">
                {snapshot.learningHistory
                  .slice(-8)
                  .reverse()
                  .map((ev, i) => (
                    <li key={`${ev.timestamp}-${i}`}>
                      <span className={`pip-log-tag is-${ev.type}`}>{ev.type}</span>
                      <span className="pip-log-detail">{ev.detail}</span>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>

        {/* Autonomous Decision Inspector (V4) */}
        <section className="pip-dash-card">
          <div className="pip-card-head">
            <h2>{lang === 'vi' ? 'Decision Inspector (Vòng lặp tự chủ)' : 'Autonomous Decision Inspector'}</h2>
            <button type="button" className="pip-anim-chip" onClick={() => runAutonomousCycle()}>
              <Play size={10} aria-hidden="true" />
              <span>{lang === 'vi' ? 'Chạy 1 chu kỳ' : 'Step Cycle'}</span>
            </button>
          </div>
          <p className="pip-empty-hint">
            <strong>goal:</strong> <code>{currentGoal}</code> · <strong>expression:</strong> <code>{currentExpression}</code> ·{' '}
            <strong>reason:</strong> {lastDecision?.reason ?? (lang === 'vi' ? 'Chưa có chu kỳ tự chủ nào.' : 'No autonomous cycle run yet.')}
          </p>
          {lastDecision && (
            <div className="pip-table-wrap" style={{ marginTop: 8 }}>
              <table className="pip-table">
                <thead>
                  <tr>
                    <th>Candidate Goal</th>
                    <th>Base U</th>
                    <th>ML Bonus</th>
                    <th>Cost</th>
                    <th>Final U</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lastDecision.candidates.map(c => (
                    <tr key={c.goal} className={c.goal === lastDecision.chosenGoal ? 'is-chosen' : ''}>
                      <td><code>{c.goal}</code></td>
                      <td>{c.baseUtility.toFixed(2)}</td>
                      <td>+{c.mlBonus.toFixed(2)}</td>
                      <td>-{c.cost.toFixed(2)}</td>
                      <td><strong>{c.eligible ? c.finalUtility.toFixed(2) : '—'}</strong></td>
                      <td>{c.eligible ? 'eligible' : c.blockedReason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="pip-dash-grid">
          {/* Simulated Internal Personality State (clearly separated from ML weights) */}
          <section className="pip-dash-card">
            <div className="pip-card-head">
              <h2>{lang === 'vi' ? 'Trạng thái nội bộ (Simulated State)' : 'Internal Personality State (Simulated)'}</h2>
              <span className="pip-mono-badge">non-ML state</span>
            </div>
            <div className="pip-bar-list">
              {(Object.entries(internalState) as [string, number][]).map(([k, v]) => (
                <div key={k} className="pip-bar-row">
                  <span className="pip-bar-label">{k}</span>
                  <span className="pip-bar-track">
                    <span className="pip-bar-fill pip-bar-warm" style={{ width: `${Math.round(v * 100)}%` }} />
                  </span>
                  <span className="pip-bar-num">{v.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Decision History & Long-Term Memory Summary */}
          <section className="pip-dash-card">
            <div className="pip-card-head">
              <h2>{lang === 'vi' ? 'Lịch sử quyết định & Bộ nhớ dài hạn' : 'Decision History & Long-Term Memory'}</h2>
              <span className="pip-mono-badge">schema v{longTermMemory.memorySchemaVersion}</span>
            </div>
            <p className="pip-empty-hint" style={{ marginTop: 0, marginBottom: 6 }}>
              pats={longTermMemory.interactionPatterns.headPats} · clicks={longTermMemory.interactionPatterns.clicks} · hovers={longTermMemory.interactionPatterns.hovers} · style={longTermMemory.preferredGuidanceStyle}
            </p>
            {decisionHistory.length === 0 ? (
              <p className="pip-empty-hint">
                {lang === 'vi' ? 'Chưa có lịch sử quyết định.' : 'No autonomous decisions logged yet.'}
              </p>
            ) : (
              <ul className="pip-log-list">
                {decisionHistory.slice(-6).reverse().map((d, i) => (
                  <li key={`${d.timestamp}-${i}`}>
                    <span className="pip-log-tag is-feedback">{d.chosenGoal}</span>
                    <span className="pip-log-detail">{d.plan.targetAnchor} · {d.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Friendship & Long-Term Visitor Bond */}
        <section className="pip-dash-card">
          <div className="pip-card-head">
            <h2>{lang === 'vi' ? 'Tình bạn & Ký ức (Friendship & Bond)' : 'Friendship & Visitor Memory'}</h2>
            <span className="pip-mono-badge">
              {bondInfo[lang]} ({bondStage}/{BOND_STAGES.length}) · {bondPct}%
            </span>
          </div>
          <div className="pip-progress-track" role="progressbar" aria-valuenow={bondPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="pip-progress-fill" style={{ width: `${bondPct}%` }} />
          </div>
          <p className="pip-empty-hint" style={{ marginTop: 8, marginBottom: 6 }}>
            {lang === 'vi'
              ? `${bond.daysVisited} ngày bên nhau · ${bond.visitCount} lượt ghé · chuỗi ${bond.streak} ngày (kỷ lục ${bond.longestStreak})`
              : `${bond.daysVisited} days together · ${bond.visitCount} visits · ${bond.streak}-day streak (best ${bond.longestStreak})`}
            {bond.lastVisitEnd
              ? ` · ${lang === 'vi' ? 'lần trước' : 'last visit'}: ${bond.lastVisitEnd.feeling}${bond.lastVisitEnd.unforgivenHurt ? (lang === 'vi' ? ' (chưa huề)' : ' (unforgiven)') : ''}`
              : ''}
          </p>
          {bond.moments.length > 0 && (
            <ul className="pip-log-list">
              {bond.moments
                .slice(-6)
                .reverse()
                .map(m => (
                  <li key={m.kind}>
                    <span className="pip-log-tag is-feedback">{m.date}</span>
                    <span className="pip-log-detail">{MOMENT_LABELS[m.kind][lang]}</span>
                  </li>
                ))}
            </ul>
          )}
        </section>

        {/* 12 Emotional Expressions Tester */}
        <section className="pip-dash-card">
          <div className="pip-card-head">
            <h2>{lang === 'vi' ? '12 Biểu cảm hình học (Expressions)' : '12 Geometric Expressions'}</h2>
            <span className="pip-mono-badge">active: {currentExpression}</span>
          </div>
          <div className="pip-anim-chips">
            {PIP_EXPRESSION_IDS.map(expr => (
              <button
                key={expr}
                type="button"
                className={`pip-anim-chip ${currentExpression === expr ? 'is-active' : ''}`}
                onClick={() => setExpression(expr)}
              >
                <span>{expr}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 41-Animation Interactive Tester */}
        <section className="pip-dash-card">
          <div className="pip-card-head">
            <h2>{lang === 'vi' ? `Kiểm thử hoạt ảnh (${PIP_ANIMATION_IDS.length})` : `Animation Lab (${PIP_ANIMATION_IDS.length})`}</h2>
            <span className="pip-mono-badge">active: {currentAnimation}</span>
          </div>
          <div className="pip-anim-chips">
            {PIP_ANIMATION_IDS.map(animId => (
              <button
                key={animId}
                type="button"
                className={`pip-anim-chip ${currentAnimation === animId ? 'is-active' : ''}`}
                onClick={() => playAnimation(animId)}
              >
                <Play size={10} aria-hidden="true" />
                <span>{animId}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Action Footer */}
        <footer className="pip-dash-footer">
          <div className="pip-dash-actions">
            <button type="button" className="pip-dash-btn" onClick={() => runPredict()}>
              <Sparkles size={13} aria-hidden="true" />
              <span>{lang === 'vi' ? 'Dự đoán (Predict)' : 'Run Predict'}</span>
            </button>
            <button type="button" className="pip-dash-btn" onClick={() => runLearn()}>
              <Brain size={13} aria-hidden="true" />
              <span>{lang === 'vi' ? 'Củng cố (Learn)' : 'Consolidate'}</span>
            </button>
            <button type="button" className="pip-dash-btn" onClick={() => giveFeedback(true)}>
              <ThumbsUp size={13} aria-hidden="true" />
              <span>+1</span>
            </button>
            <button type="button" className="pip-dash-btn" onClick={() => giveFeedback(false)}>
              <ThumbsDown size={13} aria-hidden="true" />
              <span>-1</span>
            </button>
            <button
              type="button"
              className="pip-dash-btn"
              onClick={() => setSpatialDebugOverlay(!spatialDebugOverlay)}
            >
              <span>
                {spatialDebugOverlay
                  ? lang === 'vi'
                    ? 'Tắt Spatial Overlay'
                    : 'Hide Spatial Overlay'
                  : lang === 'vi'
                    ? 'Bật Spatial Overlay'
                    : 'Show Spatial Overlay'}
              </span>
            </button>
          </div>

          <button
            type="button"
            className={`pip-dash-btn pip-dash-danger ${confirmReset ? 'is-armed' : ''}`}
            onClick={() => void handleReset()}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>
              {confirmReset
                ? lang === 'vi'
                  ? 'Nhấn lại để xác nhận Reset'
                  : 'Click again to confirm Reset'
                : lang === 'vi'
                  ? 'Reset Model'
                  : 'Reset Model'}
            </span>
          </button>
        </footer>
      </div>
    </dialog>
  )
}
