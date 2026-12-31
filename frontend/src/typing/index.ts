export type {
  TypingLang,
  TypingMethod,
  LessonGroup,
  Lesson,
  Stroke,
  CharMark,
  TypingState,
  TypingSession,
  SwitchInfo,
  TypingEngine,
} from './contract'

import type { TypingEngine } from './contract'
import { LESSONS as lessons } from './lessons'
import { createSession as makeSession } from './session'
import { SWITCHES as switches } from './switches'
import { setSwitch as loadSwitch, playKey as triggerKey } from './sounds'

export const LESSONS = lessons satisfies TypingEngine['LESSONS']
export const createSession = makeSession satisfies TypingEngine['createSession']
export const SWITCHES = switches satisfies TypingEngine['SWITCHES']
export const setSwitch = loadSwitch satisfies TypingEngine['setSwitch']
export const playKey = triggerKey satisfies TypingEngine['playKey']
