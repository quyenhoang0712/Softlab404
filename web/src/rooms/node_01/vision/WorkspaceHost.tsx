import { Component, Suspense, useState, type ReactNode } from 'react'
import { retryableLazy } from '../../../utils/retryableLazy'
import { useVision } from './VisionContext'
import { stationOfWorkspace } from './interactions'

const loadDevTerminalModal = retryableLazy(() => import('./workspaces/DevTerminalModal'))
const loadCVLibraryModal = retryableLazy(() => import('./workspaces/CVLibraryModal'))
const loadPorscheGalleryModal = retryableLazy(() => import('./workspaces/PorscheGalleryModal'))
const loadVehicleVisionModal = retryableLazy(() => import('./workspaces/VehicleVisionModal'))
const loadJerseyFrameModal = retryableLazy(() => import('./workspaces/JerseyFrameModal'))
const loadMusicPlayerModal = retryableLazy(() => import('./workspaces/MusicPlayerModal'))
const loadClockModal = retryableLazy(() => import('./workspaces/ClockModal'))
const loadLightingModal = retryableLazy(() => import('./workspaces/LightingModal'))
const loadChangelogModal = retryableLazy(() => import('./workspaces/ChangelogModal'))
const loadHiddenArchiveModal = retryableLazy(() => import('./workspaces/HiddenArchiveModal'))
const loadStationPreviewModal = retryableLazy(() => import('./workspaces/StationPreviewModal'))

function WorkspaceLoadingFallback({ lang }: { lang: 'en' | 'vi' }) {
  return (
    <div className="ws-loading-pill" role="status" aria-live="polite">
      <span className="ws-loading-dot" aria-hidden="true" />
      <span>{lang === 'vi' ? 'Đang mở...' : 'Loading workspace...'}</span>
    </div>
  )
}

interface ErrorBoundaryProps {
  workspaceKey: string
  lang: 'en' | 'vi'
  onClose: () => void
  onRetry: () => void
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class WorkspaceErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.workspaceKey !== this.props.workspaceKey && this.state.hasError) {
      this.setState({ hasError: false })
    }
  }

  render() {
    if (this.state.hasError) {
      const vi = this.props.lang === 'vi'
      return (
        <div className="ws-loading-pill is-error" role="alert">
          <span>{vi ? 'Không thể mở workspace này.' : 'Unable to load this workspace.'}</span>
          <button
            type="button"
            className="ui-btn ui-btn--secondary"
            style={{ marginLeft: 10, padding: '2px 10px', fontSize: '0.72rem' }}
            onClick={() => {
              this.setState({ hasError: false })
              this.props.onRetry()
            }}
          >
            {vi ? 'Thử lại' : 'Retry'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--secondary"
            style={{ marginLeft: 10, padding: '2px 10px', fontSize: '0.72rem' }}
            onClick={() => {
              this.setState({ hasError: false })
              this.props.onClose()
            }}
          >
            {vi ? 'Đóng' : 'Close'}
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export function WorkspaceHost({ onExitRoom }: { onExitRoom: () => void }) {
  const { activeWorkspace, closeWorkspace, lang } = useVision()
  // Bumped by Retry: every workspace chunk is then imported afresh.
  const [attempt, setAttempt] = useState(0)
  if (!activeWorkspace || activeWorkspace === 'vision_workspace' || activeWorkspace === 'coffee_break' || activeWorkspace === 'lab_exit' || activeWorkspace === 'room_action') return null
  const station = stationOfWorkspace(activeWorkspace)

  const DevTerminalModal = loadDevTerminalModal(attempt)
  const CVLibraryModal = loadCVLibraryModal(attempt)
  const PorscheGalleryModal = loadPorscheGalleryModal(attempt)
  const VehicleVisionModal = loadVehicleVisionModal(attempt)
  const JerseyFrameModal = loadJerseyFrameModal(attempt)
  const MusicPlayerModal = loadMusicPlayerModal(attempt)
  const ClockModal = loadClockModal(attempt)
  const LightingModal = loadLightingModal(attempt)
  const ChangelogModal = loadChangelogModal(attempt)
  const HiddenArchiveModal = loadHiddenArchiveModal(attempt)
  const StationPreviewModal = loadStationPreviewModal(attempt)

  return (
    <WorkspaceErrorBoundary workspaceKey={activeWorkspace} lang={lang} onClose={closeWorkspace} onRetry={() => setAttempt(n => n + 1)}>
      <Suspense fallback={<WorkspaceLoadingFallback lang={lang} />}>
        {activeWorkspace === 'dev_terminal' && <DevTerminalModal onExitRoom={onExitRoom} />}
        {activeWorkspace === 'cv_library' && <CVLibraryModal />}
        {activeWorkspace === 'porsche_gallery' && <PorscheGalleryModal />}
        {activeWorkspace === 'vehicle_vision' && <VehicleVisionModal />}
        {activeWorkspace === 'jersey_display' && <JerseyFrameModal />}
        {activeWorkspace === 'music_player' && <MusicPlayerModal />}
        {activeWorkspace === 'clock_panel' && <ClockModal />}
        {activeWorkspace === 'lighting_panel' && <LightingModal />}
        {activeWorkspace === 'changelog' && <ChangelogModal />}
        {activeWorkspace === 'hidden_archive' && <HiddenArchiveModal />}
        {station && <StationPreviewModal key={station} station={station} />}
      </Suspense>
    </WorkspaceErrorBoundary>
  )
}
