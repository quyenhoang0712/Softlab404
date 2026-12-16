import { Suspense, lazy } from 'react'
import { useVision } from './VisionContext'

const DevTerminalModal = lazy(() => import('./workspaces/DevTerminalModal'))
const CVLibraryModal = lazy(() => import('./workspaces/CVLibraryModal'))
const PorscheGalleryModal = lazy(() => import('./workspaces/PorscheGalleryModal'))
const VehicleVisionModal = lazy(() => import('./workspaces/VehicleVisionModal'))
const JerseyFrameModal = lazy(() => import('./workspaces/JerseyFrameModal'))
const MusicPlayerModal = lazy(() => import('./workspaces/MusicPlayerModal'))
const ClockModal = lazy(() => import('./workspaces/ClockModal'))
const LightingModal = lazy(() => import('./workspaces/LightingModal'))
const ChangelogModal = lazy(() => import('./workspaces/ChangelogModal'))
const HiddenArchiveModal = lazy(() => import('./workspaces/HiddenArchiveModal'))

function WorkspaceLoadingFallback({ lang }: { lang: 'en' | 'vi' }) {
  return (
    <div className="ws-loading-pill" role="status" aria-live="polite">
      <span className="ws-loading-dot" aria-hidden="true" />
      <span>{lang === 'vi' ? 'Đang mở...' : 'Loading workspace...'}</span>
    </div>
  )
}

export function WorkspaceHost({ onExitRoom }: { onExitRoom: () => void }) {
  const { activeWorkspace, lang } = useVision()
  if (!activeWorkspace || activeWorkspace === 'vision_workspace' || activeWorkspace === 'coffee_break') return null

  return (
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
    </Suspense>
  )
}
