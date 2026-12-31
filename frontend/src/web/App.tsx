import { Component, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { I18nProvider, useI18n } from '../shared/i18n'
import { PipCompanion, PipLoader, PipProvider } from '../pip'
import { getRoomComponent } from '../room3d/roomLoader'
import { inAdminMode } from './terminal/adminMode'
import { TerminalIntro } from './terminal/TerminalIntro'
import { TransitionController } from './transition/TransitionController'

function useIsAdminRoute(): boolean {
  const [isAdmin, setIsAdmin] = useState(() =>
    typeof window !== 'undefined' && /^\/admin(?:\/|$)/.test(window.location.pathname),
  )
  useEffect(() => {
    const check = () => setIsAdmin(/^\/admin(?:\/|$)/.test(window.location.pathname))
    const origPush = window.history.pushState.bind(window.history)
    const origReplace = window.history.replaceState.bind(window.history)
    window.history.pushState = (...args) => {
      origPush(...args)
      check()
    }
    window.history.replaceState = (...args) => {
      origReplace(...args)
      check()
    }
    window.addEventListener('popstate', check)
    return () => {
      window.history.pushState = origPush
      window.history.replaceState = origReplace
      window.removeEventListener('popstate', check)
    }
  }, [])
  return isAdmin
}

/**
 * Catches a room chunk that failed to load (or threw while mounting) and reports it,
 * so the Terminal shows its Retry / Back box instead of the whole app unmounting.
 */
class RoomLoadBoundary extends Component<{ onError: (message: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error instanceof Error && error.message ? error.message : 'Room failed to load')
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function SoftlabShell({ behindIntro }: { behindIntro: boolean }) {
  const isAdminRoute = useIsAdminRoute()
  const { t } = useI18n()
  return (
    <>
      <TransitionController
        behindIntro={behindIntro}
        onRenderRoom={({
          roomId,
          loadAttempt,
          revealStage,
          reconstructionRef,
          onSceneReady,
          onSceneError,
          onAssetsProgress,
          onExitToTerminal,
        }) => {
          const RoomComponent = getRoomComponent(roomId, loadAttempt)
          if (!RoomComponent) return null
          return (
            <RoomLoadBoundary key={`${roomId}-${loadAttempt}`} onError={onSceneError}>
              <Suspense
                fallback={
                  <div className="pip-room-loader" aria-live="polite">
                    <PipLoader size={42} label={t.room.loadingRoomLabel} />
                  </div>
                }
              >
                <RoomComponent
                  visible={revealStage !== 'hidden'}
                  revealStage={revealStage}
                  reconstructionRef={reconstructionRef}
                  onSceneReady={onSceneReady}
                  onSceneError={onSceneError}
                  onAssetsProgress={onAssetsProgress}
                  onExitToTerminal={onExitToTerminal}
                />
              </Suspense>
            </RoomLoadBoundary>
          )
        }}
      />
      {!isAdminRoute && !behindIntro && <PipCompanion />}
    </>
  )
}

/**
 * Every load of "/" starts with the intro. The Terminal mounts under it once its errors start, and waits
 * there: its boot and PIP begin when the intro is over. It stays over until the page is loaded again
 * (coming back from the room does not replay it), and a page loaded on /admin never shows it.
 */
export default function App() {
  const [intro, setIntro] = useState<'greeting' | 'errors' | 'over'>(() => (inAdminMode() ? 'over' : 'greeting'))
  const startErrors = useCallback(() => setIntro('errors'), [])
  const endIntro = useCallback(() => setIntro('over'), [])
  return (
    <I18nProvider>
      {intro !== 'greeting' && (
        <PipProvider>
          <SoftlabShell behindIntro={intro === 'errors'} />
        </PipProvider>
      )}
      {intro !== 'over' && <TerminalIntro onErrors={startErrors} onDone={endIntro} />}
    </I18nProvider>
  )
}
