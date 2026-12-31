// The 3D room PIP's body stands in: its shapes, its measures, and the map of where PIP can go.
export type { Beat } from '../../room3d/scene/beatClock'
export {
  BUDDY_PROPS,
  type BuddyActivity,
  type BuddyHideKind,
  type BuddyHideSpot,
  type BuddyPath,
  type BuddyPathKind,
  type BuddyPropKind,
  type BuddyStop,
  type BuddyZone,
  hasMoveRoom,
  hideSpotFor,
  overheadClearance,
} from '../../room3d/scene/buddyMap'
export { Model, type V3 } from '../../room3d/scene/geometry'
export { addHitbox, boundsIn } from '../../room3d/scene/hitbox'
export { deskWalnut } from '../../room3d/scene/interior'
export {
  buddyHeight,
  deskBack,
  deskHeight,
  deskToDock,
  deskToWorld,
  deskYaw,
  dockPosition,
  dockYaw,
  miniPosition,
  PIP_DOCK,
  PIP_DOCK_TIERS,
} from '../../room3d/scene/workstationLayout'
