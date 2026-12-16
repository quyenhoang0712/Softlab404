export declare const TOOL_REGISTRY: readonly {
  readonly id:
    | 'vision_workspace'
    | 'cv_library'
    | 'dev_terminal'
    | 'vehicle_vision'
    | 'porsche_gallery'
    | 'music_player'
    | 'clock_panel'
    | 'lighting_panel'
    | 'changelog'
    | 'coffee_break'
    | 'hidden_archive'
    | 'jersey_display'
  readonly roomId: 'node_01' | 'node_02'
  readonly slug: string
  readonly category: 'vision' | 'study' | 'utility' | 'archive'
  readonly featureFlag?: 'soundEnabledByDefault' | 'spatialReconstruction' | 'handTracking' | 'vehicleInspector' | 'cvLibrary' | 'adminControlCenter' | 'aiTerminalAssistant'
  readonly title: { readonly en: string; readonly vi: string }
}[]
