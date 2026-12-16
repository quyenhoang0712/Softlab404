// Shared Core: Analytics Event Allowlist (Node.js & Frontend compatible)
export const eventGroups = {
  website: ['session_start', 'page_view', 'session_end', 'heartbeat'],
  terminal: ['terminal_ready', 'terminal_command', 'command_not_found', 'room_selector_open'],
  room: [
    'room_enter_requested',
    'room_entered',
    'room_exited',
    'transition_started',
    'transition_completed',
    'transition_skipped',
    'transition_failed',
  ],
  tool: ['tool_opened', 'tool_closed', 'tool_used', 'library_chapter_opened', 'vehicle_viewer_opened'],
  camera: [
    'camera_permission_granted',
    'camera_permission_denied',
    'camera_started',
    'camera_stopped',
    'camera_error',
    'effect_selected',
  ],
  preference: ['language_changed', 'lighting_changed', 'mobile_dock_used'],
  error: ['application_error', 'asset_load_failed', 'webgl_error', 'room_load_failed'],
}
