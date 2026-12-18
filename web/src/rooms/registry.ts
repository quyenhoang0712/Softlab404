import { ROOM_REGISTRY as SHARED_ROOM_REGISTRY } from '../../../shared/rooms.mjs'

export type RoomId = 'node_01' | 'node_02'
export type RoomStatus = 'active' | 'offline'

export interface RoomNode {
  id: RoomId
  code: string
  slug: string
  aliases: readonly string[]
  path: string
  shortPath: string
  displayLabel: string
  implemented: boolean
  description: {
    en: string
    vi: string
  }
  status: RoomStatus
  statusLabel: {
    en: string
    vi: string
  }
  capabilities: readonly string[]
}

export interface RoomStatusOverride {
  id: RoomId
  status?: RoomStatus
  description?: { en: string; vi: string }
}

export const ROOM_REGISTRY: readonly RoomNode[] = SHARED_ROOM_REGISTRY

export const ACTIVE_ROOMS: readonly RoomNode[] = ROOM_REGISTRY.filter(isRoomAvailable)

export const DEFAULT_ROOM_ID: RoomId = 'node_01'

export function getRoom(id: RoomId): RoomNode {
  return ROOM_REGISTRY.find(room => room.id === id) ?? ROOM_REGISTRY[0]
}

export function resolveRoomTarget(target: string, rooms: readonly RoomNode[] = ROOM_REGISTRY): RoomNode | null {
  const normalized = target.trim().toLowerCase()
  if (!normalized) return rooms.find(room => room.id === DEFAULT_ROOM_ID) ?? null
  return (
    rooms.find(
      room =>
        room.slug === normalized ||
        room.code === normalized ||
        String(Number(room.code)) === normalized ||
        room.id === normalized ||
        room.path.toLowerCase() === normalized ||
        room.shortPath.toLowerCase() === normalized ||
        room.aliases.some(alias => alias === normalized),
    ) ?? null
  )
}

export function isRoomAvailable(room: RoomNode): boolean {
  return room.implemented && room.status === 'active'
}

export function formatNodesSummary(rooms: readonly RoomNode[] = ROOM_REGISTRY): string {
  return rooms
    .map(room => `${room.code}/${room.slug} [${isRoomAvailable(room) ? 'online' : 'offline'}]`)
    .join(' · ')
}

/** Merges future server-provided room flags cleanly while keeping unimplemented rooms guarded. */
export function applyRoomOverrides(
  overrides: readonly RoomStatusOverride[],
  base: readonly RoomNode[] = ROOM_REGISTRY,
): RoomNode[] {
  const byId = new Map(overrides.map(o => [o.id, o]))
  return base.map(room => {
    const patch = byId.get(room.id)
    if (!patch) return room
    const status = room.implemented && patch.status ? patch.status : room.status
    return {
      ...room,
      status,
      statusLabel: status !== room.status && status === 'offline' ? { en: 'offline', vi: 'ngoại tuyến' } : room.statusLabel,
      description: patch.description ?? room.description,
    }
  })
}
