import { useVision } from './VisionContext'

/** What the main display shows once the Mac Studio's power button has turned it on. Its content is still to come: it goes in here, 642 × 270 pixels of it. */
export function VisionScreen() {
  const vi = useVision().lang === 'vi'
  return (
    <div className="vision-screen">
      <p className="vision-screen-title">COMPUTER VISION</p>
      <p>{vi ? 'Máy đã bật. Nội dung đang được chuẩn bị.' : 'The machine is on. Its content is being prepared.'}</p>
    </div>
  )
}
