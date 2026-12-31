import type { TOOL_REGISTRY } from './system'

export type LocalizedText = { en: string; vi: string }
export type ToolSwitch = (typeof TOOL_REGISTRY)[number]['id']
type Chapter = { published: boolean; title: LocalizedText; note: LocalizedText }
export type PublicControls = {
  maintenance?: boolean
  node_01?: boolean
  notice?: LocalizedText
} & Partial<Record<ToolSwitch, boolean>> & Partial<Record<`chapter-${string}`, Partial<Chapter>>>
export type AdminControls = PublicControls & { assistant?: LocalizedText }
