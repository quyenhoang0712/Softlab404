/*
 * "PIP bảo": PIP calls out a hand sign. Do it when it began with "PIP says", and keep still when it did not. Every turn is
 * a little quicker; three mistakes end the game. No DOM, no clock of its own.
 */

import type { Level } from '../game/level'
import type { HandSign } from './handSigns'

export const SAYS_SIGNS = ['fist', 'open', 'two', 'thumb'] as const
export type SaysSign = (typeof SAYS_SIGNS)[number]

/** What the camera sees, as one of the four; null for anything else. */
export function asSaysSign(sign: HandSign): SaysSign | null {
  if (sign === 'rock') return 'fist'
  if (sign === 'scissors') return 'two'
  if (sign === 'thumbs_up') return 'thumb'
  return sign === 'paper' || sign === 'open_palm' || sign === 'waving' ? 'open' : null
}

/** How a turn went: done as told, kept still when fooled with, not done in time, or done without "PIP says". */
export type SaysResult = 'did' | 'still' | 'missed' | 'fooled'

export interface SaysTurn {
  sign: SaysSign
  /** Whether "PIP says" came with it. */
  says: boolean
  /** A trick that sounds like the real thing: which of the others "says" so, counted from 0. */
  lure?: number
}

export interface SaysState {
  phase: 'ready' | 'call' | 'told' | 'over'
  /** Turns called so far. */
  turn: number
  called: SaysTurn | null
  result: SaysResult | null
  score: number
  lives: number
  best: number
  /** This game beat the best one before it. */
  record: boolean
  /** When the phase began and when it ends by itself; 0 where it does not. */
  from: number
  until: number
}

export const SAYS_LIVES = 3
/**
 * Time to do as told: the first turn, what each turn takes off, and the least there ever is, which leaves a camera enough to
 * see a hand change. Then how many turns are honest at first, how many calls are tricks, and how many of those sound like the
 * real thing.
 */
const PACE: Readonly<Record<Level, { first: number; quicker: number; least: number; honest: number; tricks: number; lures: number }>> = {
  easy: { first: 4600, quicker: 80, least: 2600, honest: 4, tricks: 0.25, lures: 0 },
  normal: { first: 3600, quicker: 110, least: 1700, honest: 2, tricks: 0.38, lures: 0 },
  hard: { first: 2700, quicker: 100, least: 1500, honest: 1, tricks: 0.5, lures: 0.6 },
}
/** How many others there are to say so (saysLines.ts). */
export const LURES = 4
/** PIP has its say about a turn before the next one. */
const TOLD_MS = 1500
/** A sign on camera counts once it has been held this long: a hand on its way to another sign passes through some. */
const HOLD_MS = 280
/** No more than two tricks come in a row. */
const TRICKS_IN_A_ROW = 2

export const turnLength = (turn: number, level: Level = 'normal') => Math.max(PACE[level].least, PACE[level].first - PACE[level].quicker * (turn - 1))

export class SaysGame {
  private now: SaysState
  private level: Level = 'normal'
  private tricks = 0
  private held: { sign: SaysSign | null; since: number } = { sign: null, since: 0 }
  private readonly random: () => number

  constructor(best = 0, random: () => number = Math.random) {
    this.random = random
    this.now = { phase: 'ready', turn: 0, called: null, result: null, score: 0, lives: SAYS_LIVES, best, record: false, from: 0, until: 0 }
  }

  get state(): SaysState {
    return this.now
  }

  /** `best` is the best at that level. */
  start(at: number, level: Level = this.level, best = this.now.best): SaysState {
    this.level = level
    this.tricks = 0
    this.now = { ...this.now, best, turn: 0, called: null, result: null, score: 0, lives: SAYS_LIVES, record: false }
    return this.call(at)
  }

  /** Time goes by: a turn runs out, or the next one begins. */
  tick(at: number): SaysState {
    const { phase, until, called } = this.now
    if (at < until) return this.now
    if (phase === 'call') return this.tell(called!.says ? 'missed' : 'still', at)
    return phase === 'told' ? this.call(at) : this.now
  }

  /** What the camera sees now. A wrong sign is let be: the hand may still be on its way. */
  see(sign: SaysSign | null, at: number): SaysState {
    if (sign !== this.held.sign) this.held = { sign, since: at }
    const { phase, called, from } = this.now
    const counts = phase === 'call' && sign === called!.sign && at - Math.max(this.held.since, from) >= HOLD_MS
    return counts ? this.did(at) : this.now
  }

  /** A button or a key: meant as it is, so a wrong one is a mistake. */
  press(sign: SaysSign, at: number): SaysState {
    if (this.now.phase !== 'call') return this.now
    return sign === this.now.called!.sign ? this.did(at) : this.tell(this.now.called!.says ? 'missed' : 'fooled', at)
  }

  private did(at: number): SaysState {
    return this.tell(this.now.called!.says ? 'did' : 'fooled', at)
  }

  private call(at: number): SaysState {
    const turn = this.now.turn + 1
    // Never what was just asked for, nor what the hand is doing already.
    const signs = SAYS_SIGNS.filter(sign => sign !== this.now.called?.sign && sign !== this.held.sign)
    const sign = signs[Math.floor(this.random() * signs.length)]
    const { honest, tricks, lures } = PACE[this.level]
    const trick = turn > honest && this.tricks < TRICKS_IN_A_ROW && this.random() < tricks
    const lure = trick && lures > 0 && this.random() < lures ? Math.floor(this.random() * LURES) : undefined
    this.tricks = trick ? this.tricks + 1 : 0
    return this.now = { ...this.now, phase: 'call', turn, called: { sign, says: !trick, lure }, result: null, from: at, until: at + turnLength(turn, this.level) }
  }

  private tell(result: SaysResult, at: number): SaysState {
    const good = result === 'did' || result === 'still'
    const score = this.now.score + (good ? 1 : 0), lives = this.now.lives - (good ? 0 : 1)
    const over = lives === 0
    return this.now = {
      ...this.now, result, score, lives, from: at,
      phase: over ? 'over' : 'told',
      until: over ? 0 : at + TOLD_MS,
      best: Math.max(this.now.best, score),
      record: score > this.now.best || this.now.record,
    }
  }
}

/** Each level has a best of its own; the one from before there were levels is normal's. */
const bestKey = (level: Level) => `softlab.pip.says.v1${level === 'normal' ? '' : `.${level}`}`

export function loadSaysBest(level: Level = 'normal'): number {
  try {
    const best = Number(window.localStorage.getItem(bestKey(level)))
    return Number.isInteger(best) && best > 0 ? best : 0
  } catch {
    return 0
  }
}

export function saveSaysBest(best: number, level: Level = 'normal'): void {
  try {
    window.localStorage.setItem(bestKey(level), String(best))
  } catch {
    // Private browsing: the best is forgotten with the page.
  }
}
