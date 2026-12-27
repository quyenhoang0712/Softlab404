import { INTERACTIVE_REGISTRY } from './interactions'
import { useVision } from './VisionContext'
import { WorkspaceDialog } from './workspaces/WorkspaceDialog'

/** The popup of the object that was clicked: its name and a close button, nothing inside yet. */
export function WorkspaceHost() {
  const { openedObject, lang } = useVision()
  if (!openedObject) return null
  return <WorkspaceDialog key={openedObject} title={INTERACTIVE_REGISTRY[openedObject].name[lang]} compact />
}
