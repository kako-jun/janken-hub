// RpsBaseScene — ClassicRpsScene / IdoJankenScene の共通基底クラス (Issue #21)。
//
// countdown → reveal → flash → countdown ... → matchEnd の state machine を共通化。
// 差分はサブクラスが abstract メソッドで提供する:
//   - playerCardSpecs()   : プレイヤー側カード定義
//   - npcHandMeta(hand)   : NPC の手に対応する emoji/label
//   - judge(p, npc)       : 勝敗判定
//   - ruleKey()           : AI の chooseHand に渡すルールキー

import { Graphics, Text } from 'pixi.js'
import { Scene } from '../Scene'
import {
  BG_COLOR_BOTTOM,
  BG_COLOR_TOP,
  COLOR_DRAW,
  COLOR_LOSE,
  COLOR_WIN,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from '../constants'
import { InputAction, InputManager, InputPointerEvent } from '../input'
import { CharacterDisplay, NPC_CHARACTERS, createAIFromCharacter } from '../npc'
import type { AIRandomSource, NpcAI, NpcCharacter } from '../npc'
import type { Hand, IdoHand, GameRuleType, RoundResult } from '../types'
import {
  SelectionCard,
  SELECTION_CARD_W,
  SELECTION_CARD_H,
} from '../SelectionCard'

export type RpsPhase = 'countdown' | 'reveal' | 'flash' | 'forfeit' | 'matchEnd'

const COUNTDOWN_STEP_MS = 500
const COUNTDOWN_TEXTS = ['最初はグー', 'ジャン', 'ケン', 'ポン!']
export const COUNTDOWN_TOTAL_MS = COUNTDOWN_STEP_MS * COUNTDOWN_TEXTS.length
const REVEAL_HOLD_MS = 600
const FLASH_MS = 700
const FORFEIT_HOLD_MS = 1200 // forfeit 表示後、次ラウンドまたは matchEnd に遷移
const MATCH_END_MS = 1200
const BEST_OF_WINS = 2
const BEST_OF_MAX_ROUNDS = BEST_OF_WINS * 2 - 1
const NPC_CARD_Y = 130
const PLAYER_CARDS_CENTER_Y = STAGE_HEIGHT - 80
const CARD_GAP_DEFAULT = 20

// --- テキストスタイル（共通） ---
const HEADER_STYLE = {
  fill: 0xffffff,
  fontSize: 20,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const SCORE_STYLE = {
  fill: 0xffffff,
  fontSize: 30,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const COUNTDOWN_STYLE = {
  fill: 0xffffff,
  fontSize: 68,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const AREA_LABEL_STYLE = {
  fill: 0xffffff,
  fontSize: 15,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
  alpha: 0.75,
} as const

const MATCH_END_STYLE = {
  fill: 0xffffff,
  fontSize: 68,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const FORFEIT_STYLE = {
  fill: 0xef4444,
  fontSize: 36,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const RESULT_LABEL_STYLE = {
  fill: 0xffffff,
  fontSize: 28,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

// --- 型 ---
export interface CardSpec<T extends string> {
  hand: T
  emoji: string
  label: string
  keyHint: string
}

export interface RpsBaseOptions {
  random?: AIRandomSource
  ai?: NpcAI
  character?: NpcCharacter
  inputTarget?: HTMLElement | Window
}

export interface RpsDebugSnapshot<T extends string> {
  phase: RpsPhase
  round: number
  score: { p1: number; p2: number }
  playerHand?: T
  npcHand?: T
  lastResult?: RoundResult
  countdownStep: number
}

export abstract class RpsBaseScene<T extends Hand | IdoHand> extends Scene {
  // --- DI ---
  private input: InputManager | null = null
  private readonly inputTarget: HTMLElement | Window
  protected readonly random: AIRandomSource
  protected ai!: NpcAI
  protected character!: NpcCharacter
  private characterDisplay: CharacterDisplay | null = null

  // --- state ---
  protected phase: RpsPhase = 'countdown'
  protected round = 1
  protected score = { p1: 0, p2: 0 }
  protected playerHand?: T
  protected npcHand?: T
  protected lastResult?: RoundResult
  private countdownStep = 0
  private elapsed = 0

  // --- UI ---
  private bgFlash!: Graphics
  private roundText!: Text
  private scoreText!: Text
  private countdownText!: Text
  private matchEndText!: Text
  private forfeitText!: Text
  private resultLabelText!: Text
  protected playerCards: SelectionCard[] = []
  protected npcCard!: SelectionCard

  // --- abstract ---
  protected abstract playerCardSpecs(): CardSpec<T>[]
  protected abstract npcHandMeta(hand: T): { emoji: string; label: string }
  protected abstract judge(player: T, npc: T): RoundResult
  protected abstract ruleKey(): GameRuleType
  protected abstract chooseNpcHand(): T
  /** カード列の gap（枚数が多い Ido は狭める）。デフォルト 20px。 */
  protected cardGap(): number {
    return CARD_GAP_DEFAULT
  }

  constructor(opts: RpsBaseOptions = {}) {
    super()
    this.random = opts.random ?? { next: () => Math.random() }
    this.inputTarget = opts.inputTarget ?? window

    if (opts.character) {
      this.character = opts.character
    } else {
      const idx = Math.floor(this.random.next() * NPC_CHARACTERS.length)
      this.character = NPC_CHARACTERS[Math.min(idx, NPC_CHARACTERS.length - 1)]
    }
    this.ai = opts.ai ?? createAIFromCharacter(this.character, this.random)
    this.buildUi()
  }

  private buildUi(): void {
    const bgTop = new Graphics()
      .rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_TOP })
    const bgBottom = new Graphics()
      .rect(0, STAGE_HEIGHT / 2, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_BOTTOM })
    this.addChild(bgTop)
    this.addChild(bgBottom)

    this.bgFlash = new Graphics()
      .rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT)
      .fill({ color: 0xffffff })
    this.bgFlash.alpha = 0
    this.addChild(this.bgFlash)

    // HUD
    this.roundText = new Text({
      text: `ROUND ${this.round} / ${BEST_OF_MAX_ROUNDS}`,
      style: HEADER_STYLE,
    })
    this.roundText.position.set(20, 16)
    this.addChild(this.roundText)

    this.scoreText = new Text({
      text: `あなた ${this.score.p1} - ${this.score.p2} 相手`,
      style: SCORE_STYLE,
    })
    this.scoreText.anchor.set(0.5, 0)
    this.scoreText.position.set(STAGE_WIDTH / 2, 14)
    this.addChild(this.scoreText)

    // NPC エリア
    const npcAreaLabel = new Text({ text: '相手', style: AREA_LABEL_STYLE })
    npcAreaLabel.position.set(20, NPC_CARD_Y + SELECTION_CARD_H / 2 - 8)
    this.addChild(npcAreaLabel)

    this.characterDisplay = new CharacterDisplay(this.character)
    this.characterDisplay.position.set(STAGE_WIDTH - 100, 90)
    this.addChild(this.characterDisplay)

    this.npcCard = new SelectionCard({ emoji: '?', label: '', keyHint: '' })
    this.npcCard.setState('hidden')
    this.npcCard.position.set(
      STAGE_WIDTH / 2 - SELECTION_CARD_W / 2,
      NPC_CARD_Y
    )
    this.addChild(this.npcCard)

    // テキスト類
    this.countdownText = new Text({
      text: COUNTDOWN_TEXTS[0],
      style: COUNTDOWN_STYLE,
    })
    this.countdownText.anchor.set(0.5)
    this.countdownText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - 10)
    this.addChild(this.countdownText)

    this.resultLabelText = new Text({ text: '', style: RESULT_LABEL_STYLE })
    this.resultLabelText.anchor.set(0.5)
    this.resultLabelText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - 10)
    this.resultLabelText.visible = false
    this.addChild(this.resultLabelText)

    this.forfeitText = new Text({
      text: '選ばなかった！負け！',
      style: FORFEIT_STYLE,
    })
    this.forfeitText.anchor.set(0.5)
    this.forfeitText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - 10)
    this.forfeitText.visible = false
    this.addChild(this.forfeitText)

    this.matchEndText = new Text({ text: '', style: MATCH_END_STYLE })
    this.matchEndText.anchor.set(0.5)
    this.matchEndText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2)
    this.matchEndText.visible = false
    this.addChild(this.matchEndText)

    // プレイヤーカード
    const specs = this.playerCardSpecs()
    const gap = this.cardGap()
    const rowW = SELECTION_CARD_W * specs.length + gap * (specs.length - 1)

    const youLabel = new Text({ text: 'あなた', style: AREA_LABEL_STYLE })
    youLabel.anchor.set(0, 1)
    youLabel.position.set(
      (STAGE_WIDTH - rowW) / 2,
      PLAYER_CARDS_CENTER_Y - SELECTION_CARD_H / 2 - 8
    )
    this.addChild(youLabel)

    const startX = (STAGE_WIDTH - rowW) / 2
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i]
      const card = new SelectionCard({
        emoji: spec.emoji,
        label: spec.label,
        keyHint: spec.keyHint,
      })
      card.position.set(
        startX + i * (SELECTION_CARD_W + gap),
        PLAYER_CARDS_CENTER_Y - SELECTION_CARD_H / 2
      )
      card.eventMode = 'static'
      card.cursor = 'pointer'
      const hand = spec.hand
      card.on('pointertap', () => {
        if (this.phase === 'countdown') this.setPlayerHand(hand)
      })
      this.addChild(card)
      this.playerCards.push(card)
    }
  }

  override enter(): void {
    this.input = new InputManager({ target: this.inputTarget })
    this.input.onAction(this.handleAction)
    this.input.onPointer(this.handlePointer)
  }

  override update(deltaMs: number): void {
    this.elapsed += deltaMs
    for (const card of this.playerCards) card.tick(deltaMs)

    switch (this.phase) {
      case 'countdown':
        this.tickCountdown()
        break
      case 'reveal':
        this.tickReveal()
        break
      case 'flash':
        this.tickFlash()
        break
      case 'forfeit':
        this.tickForfeit()
        break
      case 'matchEnd':
        this.tickMatchEnd()
        break
    }
  }

  override destroyScene(): void {
    this.input?.dispose()
    this.input = null
    this.characterDisplay = null
    super.destroyScene()
  }

  protected handleAction = (action: InputAction): void => {
    if (this.phase !== 'countdown') return
    this.onSelectAction(action)
  }

  /** サブクラスが 1-4 のキー入力を手に変換してオーバーライドする */
  protected abstract onSelectAction(action: InputAction): void

  protected handlePointer = (_ev: InputPointerEvent): void => {
    void _ev
  }

  protected setPlayerHand(hand: T): void {
    this.playerHand = hand
    const specs = this.playerCardSpecs()
    for (let i = 0; i < specs.length; i++) {
      this.playerCards[i].setState(specs[i].hand === hand ? 'selected' : 'idle')
    }
  }

  private tickCountdown(): void {
    const nextStep = Math.min(
      Math.floor(this.elapsed / COUNTDOWN_STEP_MS),
      COUNTDOWN_TEXTS.length
    )
    if (nextStep > this.countdownStep) {
      this.countdownStep = nextStep
      if (nextStep < COUNTDOWN_TEXTS.length) {
        this.countdownText.text = COUNTDOWN_TEXTS[nextStep]
      }
    }
    if (this.elapsed >= COUNTDOWN_TOTAL_MS) {
      this.enterReveal()
    }
  }

  private enterReveal(): void {
    if (!this.playerHand) {
      this.enterForfeit()
      return
    }

    this.npcHand = this.chooseNpcHand()
    this.lastResult = this.judge(this.playerHand, this.npcHand)

    const specs = this.playerCardSpecs()
    for (let i = 0; i < specs.length; i++) {
      this.playerCards[i].setState(
        specs[i].hand === this.playerHand ? 'confirmed' : 'idle'
      )
    }

    const meta = this.npcHandMeta(this.npcHand)
    const newNpcCard = new SelectionCard({
      emoji: meta.emoji,
      label: meta.label,
      keyHint: '',
    })
    newNpcCard.setState('confirmed')
    newNpcCard.position.set(STAGE_WIDTH / 2 - SELECTION_CARD_W / 2, NPC_CARD_Y)
    this.npcCard.destroy({ children: true })
    this.addChild(newNpcCard)
    this.npcCard = newNpcCard

    this.characterDisplay?.setHand(this.npcHand)

    const resultLabel =
      this.lastResult === 'win'
        ? '✨ 勝ち！'
        : this.lastResult === 'lose'
          ? '💀 負け...'
          : '🤝 引き分け'
    this.resultLabelText.text = resultLabel
    this.resultLabelText.style = {
      ...RESULT_LABEL_STYLE,
      fill:
        this.lastResult === 'win'
          ? COLOR_WIN
          : this.lastResult === 'lose'
            ? COLOR_LOSE
            : COLOR_DRAW,
    }

    this.phase = 'reveal'
    this.elapsed = 0
    this.countdownText.visible = false
    this.resultLabelText.visible = true
  }

  private enterForfeit(): void {
    this.lastResult = 'lose'
    this.score.p2++
    this.scoreText.text = `あなた ${this.score.p1} - ${this.score.p2} 相手`
    this.phase = 'forfeit'
    this.elapsed = 0
    this.countdownText.visible = false
    this.forfeitText.visible = true
  }

  private tickForfeit(): void {
    if (this.elapsed >= FORFEIT_HOLD_MS) {
      if (this.score.p1 >= BEST_OF_WINS || this.score.p2 >= BEST_OF_WINS) {
        this.enterMatchEnd()
      } else {
        this.round++
        this.roundText.text = `ROUND ${this.round} / ${BEST_OF_MAX_ROUNDS}`
        this.resetForNextRound()
      }
    }
  }

  private tickReveal(): void {
    if (this.elapsed >= REVEAL_HOLD_MS) this.enterFlash()
  }

  private enterFlash(): void {
    this.phase = 'flash'
    this.elapsed = 0
    const color =
      this.lastResult === 'win'
        ? COLOR_WIN
        : this.lastResult === 'lose'
          ? COLOR_LOSE
          : COLOR_DRAW
    this.bgFlash.clear()
    this.bgFlash.rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT).fill({ color })
    this.bgFlash.alpha = 0.45
  }

  private tickFlash(): void {
    const t = Math.min(this.elapsed / FLASH_MS, 1)
    this.bgFlash.alpha = 0.45 * (1 - t)
    if (this.elapsed >= FLASH_MS) this.afterFlash()
  }

  private afterFlash(): void {
    if (this.lastResult === 'win') this.score.p1++
    else if (this.lastResult === 'lose') this.score.p2++
    this.scoreText.text = `あなた ${this.score.p1} - ${this.score.p2} 相手`

    if (this.score.p1 >= BEST_OF_WINS || this.score.p2 >= BEST_OF_WINS) {
      this.enterMatchEnd()
      return
    }
    this.round++
    this.roundText.text = `ROUND ${this.round} / ${BEST_OF_MAX_ROUNDS}`
    this.resetForNextRound()
  }

  private resetForNextRound(): void {
    this.phase = 'countdown'
    this.elapsed = 0
    this.countdownStep = 0
    this.playerHand = undefined
    this.npcHand = undefined
    this.lastResult = undefined
    this.countdownText.text = COUNTDOWN_TEXTS[0]
    this.countdownText.visible = true
    this.resultLabelText.visible = false
    this.forfeitText.visible = false

    for (const card of this.playerCards) card.setState('idle')

    const resetNpc = new SelectionCard({ emoji: '?', label: '', keyHint: '' })
    resetNpc.setState('hidden')
    resetNpc.position.set(STAGE_WIDTH / 2 - SELECTION_CARD_W / 2, NPC_CARD_Y)
    this.npcCard.destroy({ children: true })
    this.addChild(resetNpc)
    this.npcCard = resetNpc

    this.characterDisplay?.setHand(undefined)
  }

  private enterMatchEnd(): void {
    this.phase = 'matchEnd'
    this.elapsed = 0
    const win = this.score.p1 >= BEST_OF_WINS
    this.matchEndText.text = win ? '🎉 YOU WIN!' : '💀 YOU LOSE...'
    this.matchEndText.style = {
      ...MATCH_END_STYLE,
      fill: win ? COLOR_WIN : COLOR_LOSE,
    }
    this.matchEndText.visible = true
    this.countdownText.visible = false
    this.resultLabelText.visible = false
    this.forfeitText.visible = false
  }

  private tickMatchEnd(): void {
    if (this.elapsed >= MATCH_END_MS) {
      const result: RoundResult =
        this.score.p1 >= BEST_OF_WINS
          ? 'win'
          : this.score.p2 >= BEST_OF_WINS
            ? 'lose'
            : 'draw'
      this.exit({ next: 'result', result })
    }
  }

  /** @internal */
  getDebugSnapshot(): RpsDebugSnapshot<T> {
    return {
      phase: this.phase,
      round: this.round,
      score: { p1: this.score.p1, p2: this.score.p2 },
      playerHand: this.playerHand,
      npcHand: this.npcHand,
      lastResult: this.lastResult,
      countdownStep: this.countdownStep,
    }
  }
}
