import { Component, Suspense, useEffect, useState, type ReactNode } from 'react'
import { I18nProvider, useI18n } from './i18n'
import { PipCompanion, PipLoader, PipProvider } from './pip'
import { getRoomComponent } from './rooms/roomLoader'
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

function SoftlabShell() {
  const isAdminRoute = useIsAdminRoute()
  const { t } = useI18n()
  return (
    <>
      <TransitionController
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
      {!isAdminRoute && <PipCompanion />}
    </>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <PipProvider>
        <SoftlabShell />
      </PipProvider>
    </I18nProvider>
  )
}
