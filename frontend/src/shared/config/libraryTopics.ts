// Re-exported from Shared Core (single source of truth for Vision Library & Server).
import { TOPICS as SHARED_TOPICS } from '../../../../shared/libraryTopics.mjs'
import type { LibraryCategoryId } from '../../../../shared/libraryTopics.mjs'

type CategoryId = LibraryCategoryId

export interface Topic {
  id: string
  category: CategoryId
  title: { en: string; vi: string }
  tag: string
  summary: { en: string; vi: string }
  formula: string
  diagramCaption: { en: string; vi: string }
  note: { en: string; vi: string }
  diagram:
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
}

export const TOPICS: readonly Topic[] = SHARED_TOPICS
