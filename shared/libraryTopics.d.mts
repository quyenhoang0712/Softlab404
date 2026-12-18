export type LibraryCategoryId =
  | 'foundations'
  | 'image_processing'
  | 'object_detection'
  | 'tracking'
  | 'camera_geometry'
  | 'deep_learning'

export declare const CATEGORIES: readonly {
  readonly id: LibraryCategoryId
  readonly label: { readonly en: string; readonly vi: string }
}[]

export declare const TOPICS: readonly {
  readonly id: string
  readonly category: LibraryCategoryId
  readonly title: { readonly en: string; readonly vi: string }
  readonly tag: string
  readonly summary: { readonly en: string; readonly vi: string }
  readonly formula: string
  readonly diagramCaption: { readonly en: string; readonly vi: string }
  readonly note: { readonly en: string; readonly vi: string }
  readonly diagram:
    | 'pixels'
    | 'conv'
    | 'edges'
    | 'bbox'
    | 'iou'
    | 'nms'
    | 'yolo'
    | 'landmarks'
    | 'optical'
    | 'calibration'
    | 'neural'
}[]
