import { Suspense, useEffect, useState } from 'react'
import { I18nProvider } from './i18n'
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

function SoftlabShell() {
  const isAdminRoute = useIsAdminRoute()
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
          onExitToTerminal,
        }) => {
          const RoomComponent = getRoomComponent(roomId)
          if (!RoomComponent) return null
          return (
            <Suspense
              fallback={
                <div className="pip-room-loader" aria-live="polite">
                  <PipLoader size={42} label="Loading room…" />
                </div>
              }
              key={`${roomId}-${loadAttempt}`}
            >
              <RoomComponent
                visible={revealStage !== 'hidden'}
                revealStage={revealStage}
                reconstructionRef={reconstructionRef}
                onSceneReady={onSceneReady}
                onSceneError={onSceneError}
                onExitToTerminal={onExitToTerminal}
              />
            </Suspense>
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
