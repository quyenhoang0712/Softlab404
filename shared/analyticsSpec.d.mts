export declare const eventGroups: {
  readonly website: readonly ['session_start', 'page_view', 'session_end', 'heartbeat']
  readonly terminal: readonly ['terminal_ready', 'terminal_command', 'command_not_found', 'room_selector_open']
  readonly room: readonly [
    'room_enter_requested',
    'room_entered',
    'room_exited',
    'transition_started',
    'transition_completed',
    'transition_skipped',
    'transition_failed',
  ]
  readonly tool: readonly ['tool_opened', 'tool_closed', 'tool_used', 'library_chapter_opened', 'vehicle_viewer_opened']
  readonly camera: readonly [
    'camera_permission_granted',
    'camera_permission_denied',
    'camera_started',
    'camera_stopped',
    'camera_error',
    'effect_selected',
  ]
  readonly preference: readonly ['language_changed', 'lighting_changed', 'mobile_dock_used']
  readonly error: readonly ['application_error', 'asset_load_failed', 'webgl_error', 'room_load_failed']
}
