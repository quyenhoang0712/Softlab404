import { pipBondStore } from '../bond/bondStore'
import { createPipDiary } from './diaryStore'

export { diaryDate, diaryEntry } from './diaryLines'

/** PIP's diary in this browser. */
export const pipDiary = createPipDiary(pipBondStore)
