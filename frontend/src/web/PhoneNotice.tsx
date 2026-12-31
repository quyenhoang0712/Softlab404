import { useState } from 'react'
import { noticeLang } from './phone'
import { createNeutralPose } from '../pip/animation/pose'
import { PipCharacterSvg } from '../pip/svg/PipCharacterSvg'
import './style.css'
import './phoneNotice.css'

const TEXT = {
  vi: {
    title: 'Mở softlab trên thiết bị khác nhé',
    body: 'Căn phòng 3D này cần màn hình lớn, chuột và bàn phím nên không chạy trên điện thoại. Bạn mở bằng máy tính giúp tui nha, tui chờ ở đó!',
    copy: 'Chép đường link',
    copied: 'Đã chép, mở trên máy tính nha!',
  },
  en: {
    title: 'Open softlab on another device',
    body: "This 3D room needs a big screen, a mouse and a keyboard, so it doesn't run on phones. Open it on a computer and I'll be waiting there!",
    copy: 'Copy the link',
    copied: 'Copied. See you on the computer!',
  },
}

const savedLang = () => {
  try {
    return window.localStorage.getItem('softlab.lang')
  } catch {
    return null
  }
}

/** All a phone gets: the room, the Terminal and their models are not even loaded. */
export default function PhoneNotice() {
  const [lang] = useState(() => noticeLang(savedLang(), navigator.language))
  const [pose] = useState(createNeutralPose)
  const [copied, setCopied] = useState(false)
  const text = TEXT[lang]
  const link = window.location.origin
  return (
    <main className="phone-notice" lang={lang}>
      <PipCharacterSvg pose={pose} emotion3d="happy" timeSec={0} theme="night" reducedMotion size={112} decorative />
      <h1>{text.title}</h1>
      <p>{text.body}</p>
      <code>{link.replace(/^https?:\/\//, '')}</code>
      {/* No clipboard outside https; the address above can still be read off. */}
      {navigator.clipboard && (
        <button type="button" onClick={() => { void navigator.clipboard.writeText(link).then(() => setCopied(true), () => {}) }}>
          {text.copy}
        </button>
      )}
      <span role="status">{copied ? text.copied : ''}</span>
    </main>
  )
}
