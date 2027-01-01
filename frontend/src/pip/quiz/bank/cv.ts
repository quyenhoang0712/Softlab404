import type { QuizBankItem } from '../types'
import { CV_QUIZ_1 } from './cv1'
import { CV_QUIZ_2 } from './cv2'

/** Hand-written questions for Computer Vision (3 per lesson), in its two halves. */
export const CV_QUIZ: readonly QuizBankItem[] = [...CV_QUIZ_1, ...CV_QUIZ_2]
