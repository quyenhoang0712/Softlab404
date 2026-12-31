import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CornerDownLeft, X } from 'lucide-react'
import { adminCommands, parseAdminCommand } from './commands'
import { adminCopy, type AdminLang, type Page } from './i18n'

export default function CommandLine({
  lang,
  navigate,
  refresh,
  logout,
  onClose,
}: {
  lang: AdminLang
  navigate: (page: Page) => void
  refresh: () => void
  logout: () => Promise<void>
  onClose?: () => void
}) {
  const [input, setInput] = useState('')
  const [lines, setLines] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
  }, [])
  const vi = lang === 'vi'
  function run(event: FormEvent) {
    event.preventDefault()
    if (!input.trim()) return
    const result = parseAdminCommand(input)
    setInput('')
    const print = (message: string) => setLines((old) => [...old, message].slice(-4))
    if (!result)
      return print(
        vi
          ? 'Lệnh không hợp lệ. Gõ help để xem danh sách.'
          : 'Unknown command. Type help for available commands.',
      )
    const { command, page } = result
    if (page) {
      navigate(page)
      print(command + ' → ' + adminCopy[lang].pages[page].label)
      return
    }
    switch (command) {
      case 'help':
        print(adminCommands.join('  ·  '))
        break
      case 'clear':
        setLines([])
        break
      case 'refresh':
        refresh()
        print(vi ? 'Đã yêu cầu tải lại báo cáo.' : 'Report refresh requested.')
        break
      case 'exit':
      case 'logout':
        void logout()
        break
    }
  }
  return (
    <section className="root-console" aria-label={vi ? 'Dòng lệnh quản trị' : 'Administrator console'}>
      <div className="root-output" role="log" aria-live="polite">
        {lines.map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>
      <form onSubmit={run}>
        <label htmlFor="root-command">root@softlab:~#</label>
        <input
          ref={inputRef}
          id="root-command"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          aria-label={vi ? 'Lệnh quản trị' : 'Administrator command'}
          placeholder={vi ? 'Gõ help để xem lệnh' : 'Type help for commands'}
        />
        <button aria-label={vi ? 'Chạy lệnh' : 'Run command'}>
          <CornerDownLeft size={15} />
        </button>
        {onClose && (
          <button type="button" aria-label={vi ? 'Đóng dòng lệnh' : 'Close command line'} onClick={onClose}>
            <X size={15} />
          </button>
        )}
      </form>
    </section>
  )
}
