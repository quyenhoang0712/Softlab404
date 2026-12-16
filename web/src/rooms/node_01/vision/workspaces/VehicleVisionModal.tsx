import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei/core/OrbitControls.js'
import * as T from 'three'
import { buildPorscheGT3RS } from '../../../../scene/porscheModel'
import { disposeModel } from '../../../../scene/geometry'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

interface OverlaySettings {
  show2D: boolean
  show3D: boolean
  wireframe: boolean
  axes: boolean
  overlayRef: React.RefObject<HTMLCanvasElement | null>
  onOrientation: (o: { yaw: number; pitch: number }) => void
}

const TARGET_ORIGIN = new T.Vector3(0, 0.2, 0)

class CanvasErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function VehicleScene({ show2D, show3D, wireframe, axes, overlayRef, onOrientation }: OverlaySettings) {
  const { camera, size, gl } = useThree()
  const car = useMemo(() => buildPorscheGT3RS(2.2), [])
  const boxHelper = useMemo(() => new T.Box3Helper(new T.Box3(), new T.Color('#87947D')), [])
  const axesHelper = useMemo(() => new T.AxesHelper(0.65), [])
  const bounds = useMemo(() => new T.Box3(), [])
  const scratchDir = useMemo(() => new T.Vector3(), [])
  const scratchCorners = useMemo(() => Array.from({ length: 8 }, () => new T.Vector3()), [])
  const lastEmitRef = useRef(0)
  const lastCamKeyRef = useRef('')

  useEffect(() => {
    car.updateWorldMatrix(true, true)
    bounds.setFromObject(car)
    boxHelper.box.copy(bounds)
    return () => {
      disposeModel(car)
      boxHelper.dispose()
      axesHelper.dispose()
      gl.dispose()
    }
  }, [car, bounds, boxHelper, axesHelper, gl])

  useEffect(() => {
    car.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
      mats.forEach(mat => {
        if ('wireframe' in mat) mat.wireframe = wireframe
      })
    })
  }, [car, wireframe])

  useEffect(() => {
    lastCamKeyRef.current = ''
    if (!show2D && overlayRef.current) {
      const ctx = overlayRef.current.getContext('2d')
      ctx?.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height)
    }
  }, [show2D, overlayRef])

  useFrame(() => {
    const now = performance.now()
    if (now - lastEmitRef.current > 140) {
      lastEmitRef.current = now
      scratchDir.subVectors(TARGET_ORIGIN, camera.position).normalize()
      const yaw = Math.round(T.MathUtils.radToDeg(Math.atan2(scratchDir.x, scratchDir.z)))
      const pitch = Math.round(T.MathUtils.radToDeg(Math.asin(T.MathUtils.clamp(scratchDir.y, -1, 1))))
      onOrientation({ yaw, pitch })
    }

    if (!show2D) return
    const camKey = `${camera.position.x.toFixed(3)},${camera.position.y.toFixed(3)},${camera.position.z.toFixed(3)},${size.width}x${size.height}`
    if (camKey === lastCamKeyRef.current) return
    lastCamKeyRef.current = camKey

    const canvas = overlayRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(size.width * dpr)
    const h = Math.round(size.height * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.width, size.height)

    const { min, max } = bounds
    scratchCorners[0].set(min.x, min.y, min.z)
    scratchCorners[1].set(min.x, min.y, max.z)
    scratchCorners[2].set(min.x, max.y, min.z)
    scratchCorners[3].set(min.x, max.y, max.z)
    scratchCorners[4].set(max.x, min.y, min.z)
    scratchCorners[5].set(max.x, min.y, max.z)
    scratchCorners[6].set(max.x, max.y, min.z)
    scratchCorners[7].set(max.x, max.y, max.z)

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const c of scratchCorners) {
      c.project(camera)
      const sx = (c.x + 1) * size.width * 0.5
      const sy = (1 - c.y) * size.height * 0.5
      minX = Math.min(minX, sx)
      maxX = Math.max(maxX, sx)
      minY = Math.min(minY, sy)
      maxY = Math.max(maxY, sy)
    }

    const label = '911_gt3rs · geometric projection'
    ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace'
    const textW = ctx.measureText(label).width
    const pillW = Math.ceil(textW + 14)
    const pillH = 20
    const pillX = Math.max(6, Math.min(size.width - pillW - 6, minX))
    const pillY = Math.max(6, Math.min(size.height - pillH - 6, minY - pillH - 4))

    ctx.strokeStyle = '#87947D'
    ctx.lineWidth = 1.6
    ctx.strokeRect(minX, minY, maxX - minX, maxY - minY)
    ctx.fillStyle = '#87947D'
    ctx.fillRect(pillX, pillY, pillW, pillH)
    ctx.fillStyle = '#181411'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, pillX + 7, pillY + pillH * 0.5 + 0.5)
  })

  return (
    <>
      <hemisphereLight color="#fff6e6" groundColor="#594438" intensity={1.75} />
      <directionalLight position={[3, 4, 4]} color="#ffebc9" intensity={2.15} />
      <directionalLight position={[-3, 2, -2]} color="#d8c3a5" intensity={0.95} />
      <primitive object={car} />
      {show3D && <primitive object={boxHelper} />}
      {axes && <primitive object={axesHelper} position={[0, 0.02, 0]} />}
      <OrbitControls enablePan={false} target={[0, 0.2, 0]} minDistance={1.05} maxDistance={3.2} />
    </>
  )
}

export default function VehicleVisionModal() {
  const { lang, webglStatus } = useVision()
  const vi = lang === 'vi'
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const [show2D, setShow2D] = useState(false)
  const [show3D, setShow3D] = useState(false)
  const [wireframe, setWireframe] = useState(false)
  const [axes, setAxes] = useState(false)
  const [orientation, setOrientation] = useState({ yaw: 41, pitch: -16 })

  const webglFallback = (
    <div className="ws-card" style={{ minHeight: 320, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <p className="ws-path">911 GT3 RS · 4.57m × 1.90m × 1.32m</p>
      <p className="ws-muted" style={{ maxWidth: '42ch', margin: 0 }}>
        {vi
          ? 'WebGL không khả dụng trên trình duyệt này. Mô hình 3D tương tác cần WebGL để hiển thị.'
          : 'WebGL is unavailable on this browser. The interactive 3D car study requires WebGL.'}
      </p>
    </div>
  )

  return (
    <WorkspaceDialog
      title="Porsche 911 GT3 RS"
      wide
      headerExtra={
        <span className="ws-path" aria-label={vi ? 'Góc camera' : 'Camera orientation'}>
          yaw {orientation.yaw}° · pitch {orientation.pitch}°
        </span>
      }
    >
      <div className="ws-viewport-box" style={{ minHeight: 360 }}>
        {webglStatus === 'unavailable' ? webglFallback : (
          <CanvasErrorBoundary fallback={webglFallback}>
            <Canvas camera={{ position: [1.32, 0.66, 1.48], fov: 35 }} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: false }}>
              <VehicleScene
                show2D={show2D}
                show3D={show3D}
                wireframe={wireframe}
                axes={axes}
                overlayRef={overlayRef}
                onOrientation={setOrientation}
              />
            </Canvas>
            <canvas ref={overlayRef} className="ws-overlay-canvas" aria-hidden="true" />
          </CanvasErrorBoundary>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div className="ws-chip-row">
          <button type="button" className="ws-chip" aria-pressed={show2D} onClick={() => setShow2D(v => !v)}>
            2D Box
          </button>
          <button type="button" className="ws-chip" aria-pressed={show3D} onClick={() => setShow3D(v => !v)}>
            3D Box
          </button>
          <button type="button" className="ws-chip" aria-pressed={wireframe} onClick={() => setWireframe(v => !v)}>
            {vi ? 'Khung dây' : 'Wireframe'}
          </button>
          <button type="button" className="ws-chip" aria-pressed={axes} onClick={() => setAxes(v => !v)}>
            {vi ? 'Trục XYZ' : 'Axes'}
          </button>
        </div>
        <span className="ws-muted" style={{ fontSize: 'var(--text-xs)' }}>
          {vi
            ? 'Kéo để xoay · Cuộn để thu phóng · Khung 2D/3D là chiếu hình học từ mesh'
            : 'Drag to orbit · Scroll to zoom · 2D/3D overlays are geometric mesh projections'}
        </span>
      </div>
    </WorkspaceDialog>
  )
}
