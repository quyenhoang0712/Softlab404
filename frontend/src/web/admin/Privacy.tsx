import { useState } from 'react'
import { Languages } from 'lucide-react'
import { consent, optedOut, saveConsent } from '../analytics/privacy'
import { adminCopy, readAdminLang, saveAdminLang, type AdminLang } from './i18n'
import '@fontsource-variable/jetbrains-mono'
import './admin.css'
import './privacy.css'

export default function Privacy() {
  const [lang, setLang] = useState<AdminLang>(readAdminLang),
    [enabled, setEnabled] = useState(consent),
    [status, setStatus] = useState('')
  const t = adminCopy[lang].privacy
  return (
    <main className="ac auth privacy-page">
      <section className="auth-card">
        <div className="auth-top">
          <a className="brand" href="/">
            softlab
          </a>
          <button
            type="button"
            className="lang-toggle"
            onClick={() => {
              const next = lang === 'en' ? 'vi' : 'en'
              saveAdminLang(next)
              setLang(next)
            }}
          >
            <Languages size={14} />
            {lang.toUpperCase()}
          </button>
        </div>
        <h1>{t.title}</h1>
        <p>{t.p1}</p>
        <p>{t.p2}</p>
        <p>{t.p3}</p>
        <p>{t.p4}</p>
        <label className="check">
          <input
            type="checkbox"
            checked={enabled}
            disabled={optedOut()}
            onChange={(e) => setEnabled(e.target.checked)}
          />{' '}
          {t.checkbox}
        </label>
        {optedOut() && <p>{t.optedOut}</p>}
        <button
          className="primary"
          onClick={() => {
            try {
              saveConsent(enabled)
              setStatus(t.saved)
            } catch {
              setStatus(t.storageError)
            }
          }}
        >
          {t.save}
        </button>
        <p role="status">{status}</p>
        <a
          href="/"
          onClick={(event) => {
            try {
              if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) {
                event.preventDefault()
                history.back()
              }
            } catch {
              // Ignore malformed referrer and follow the default "/" navigation.
            }
          }}
        >
          {t.back}
        </a>
      </section>
    </main>
  )
}
