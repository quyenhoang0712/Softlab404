import type { Lang } from '../../shared/i18n'
import type { PublicControlsSnapshot } from '../../shared/config/publicControls'
import type { TerminalLine } from './commands'
import type { TransitionPhase } from '../../shared/transition'

type Config = PublicControlsSnapshot
type Line = Omit<TerminalLine, 'id'>
type TerminalText = { connecting: string; reconstructing: string; mapping: string; calibrating: string }

/** A boot line as shown: the API line says what the service check found. */
export function bootLine(line: Line & { kind?: string }, config: Config, runtimeEnv: string, lang: Lang): Line {
  if (line.kind !== 'api') return line
  if (config.state === 'local' || config.state === 'lite') {
    return {
      text: lang === 'vi' ? `[ OK ] môi trường ${runtimeEnv} đã sẵn sàng` : `[ OK ] ${runtimeEnv} environment ready`,
      tone: 'sage',
    }
  }
  if (config.state === 'ready') {
    return {
      text: lang === 'vi'
        ? `[ OK ] ${runtimeEnv} · máy chủ điều khiển (API) đã kết nối`
        : `[ OK ] ${runtimeEnv} · control API connected`,
      tone: 'sage',
    }
  }
  if (config.state === 'error') {
    return {
      text: lang === 'vi'
        ? `[ OK ] môi trường ${runtimeEnv} đã sẵn sàng (API ngoại tuyến) · gõ 'status' để xem dịch vụ`
        : `[ OK ] ${runtimeEnv} workspace ready (API offline) · type 'status' for service status`,
      tone: 'sage',
    }
  }
  return line
}

/** The status in the Terminal's title bar: the transition's stage while one runs, else the service state. */
export function statusText(phase: TransitionPhase, terminal: TerminalText, config: Config, lang: Lang, runtimeEnv: string): string {
  if (phase === 'connecting') return terminal.connecting
  if (phase === 'wireframe') return terminal.reconstructing
  if (phase === 'materials') return terminal.mapping
  if (phase === 'lighting') return terminal.calibrating
  if (phase === 'failed') return lang === 'vi' ? 'lỗi' : 'error'
  if (config.state === 'local' || config.state === 'lite') return lang === 'vi' ? `${runtimeEnv} · sẵn sàng` : `${runtimeEnv} · ready`
  if (config.state === 'loading') return lang === 'vi' ? `${runtimeEnv} · đang kiểm tra api` : `${runtimeEnv} · checking api`
  if (config.state === 'error') {
    if (config.health.api === 'timeout') return lang === 'vi' ? `${runtimeEnv} · api quá giờ chờ` : `${runtimeEnv} · degraded`
    if (config.health.api === 'degraded') return lang === 'vi' ? `${runtimeEnv} · gián đoạn` : `${runtimeEnv} · degraded`
    return lang === 'vi' ? `${runtimeEnv} · api ngoại tuyến` : `${runtimeEnv} · api offline`
  }
  return lang === 'vi' ? `${runtimeEnv} · trực tuyến` : `${runtimeEnv} · online`
}

export function statusClass(phase: TransitionPhase, transitioning: boolean, config: Config): string {
  return phase === 'failed'
    ? 'is-critical'
    : transitioning || config.state === 'error' || config.state === 'loading'
      ? 'is-amber'
      : 'is-ready'
}

/** A line's text, its leading [ OK ] / [ WARN ] / [ OFFLINE ] tag coloured. */
export function renderLineTokens(text: string) {
  if (text.startsWith('[ OK ]')) {
    return (
      <>
        <span className="status-ok">[ OK ]</span>
        <span>{text.slice(6)}</span>
      </>
    )
  }
  if (text.startsWith('[ WARN ]')) {
    return (
      <>
        <span className="status-amber">[ WARN ]</span>
        <span>{text.slice(8)}</span>
      </>
    )
  }
  if (text.startsWith('[ OFFLINE ]')) {
    return (
      <>
        <span className="status-amber">[ OFFLINE ]</span>
        <span>{text.slice(11)}</span>
      </>
    )
  }
  return text
}
