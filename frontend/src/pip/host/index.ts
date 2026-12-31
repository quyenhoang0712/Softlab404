/**
 * What PIP takes from softlab. PIP's own code reaches outside `src/pip` only through this folder, so to run PIP somewhere
 * else, copy `src/pip` and rewrite these files (see ../README.md). Here: what PIP needs everywhere, the Terminal included;
 * the heavier parts are apart, for the chunks that load them.
 */
export { TOOL_REGISTRY } from '../../../../shared/tools.mjs'
export { commandCategories, commandRegistry, TOP_LEVEL_COMMANDS } from '../../shared/config/commandNames'
export { SHELF_BOOKS, type ShelfBook, shelfBook } from '../../shared/config/shelfBooks'
export { type CoreEvent, type CoreEventMap, softlabCore } from '../../shared/core'
export { type Lang, useI18n } from '../../shared/i18n'
export {
  INTERACTIVE_LIST,
  INTERACTIVE_REGISTRY,
  type InteractiveId,
  isUnfinished,
  NO_POPUP,
  type WorkspaceId,
} from '../../room3d/lab/interactions'
export { isRoomAvailable, resolveRoomTarget, ROOM_REGISTRY } from '../../room3d/registry'
export { type Daypart, localDaypart } from '../../room3d/scene/lighting'
export type { TerminalLine } from '../../web/terminal/commands'
