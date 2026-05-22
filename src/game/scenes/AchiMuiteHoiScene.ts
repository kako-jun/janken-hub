// Achi Muite Hoi (あっちむいてホイ) シーン (Issue #9)。
//
// じゃんけん → 方向選択の 2 段階フロー。
// 全ての選択肢（手・方向）を SelectionCard で統一表現する。
// 未選択のまま締め切り = 即負け（forfeit）。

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
import type { Direction, Hand, RoundResult } from '../types'
import { judgeClassicRps } from '../rules/classic_rps'
import { judgeAchiPhase } from '../rules/achi_muite_hoi'
import {
  SelectionCard,
  SELECTION_CARD_W,
  SELECTION_CARD_H,
} from '../SelectionCard'

type Phase =
  | 'jankenCountdown'
  | 'jankenReveal'
  | 'jankenFlash'
  | 'achiCountdown'
  | 'achiReveal'
  | 'achiFlash'
  | 'matchEnd'

const COUNTDOWN_STEP_MS = 500
const JANKEN_COUNTDOWN_TEXTS = ['最初はグー', 'ジャン', 'ケン', 'ポン!']
const ACHI_COUNTDOWN_TEXTS = ['あっちむいて', 'ホイ!']
export const JANKEN_COUNTDOWN_TOTAL_MS =
  COUNTDOWN_STEP_MS * JANKEN_COUNTDOWN_TEXTS.length
export const ACHI_COUNTDOWN_TOTAL_MS = COUNTDOWN_STEP_MS * 3
const REVEAL_HOLD_MS = 600
const FLASH_MS = 700
const MATCH_END_MS = 1200
const BEST_OF_WINS = 2

// --- ジャンケンカード定義 ---
const JANKEN_CARDS: {
  hand: Hand
  emoji: string
  label: string
  keyHint: string
}[] = [
  { hand: 'rock', emoji: '✊', label: 'グー', keyHint: '[1]' },
  { hand: 'scissors', emoji: '✌', label: 'チョキ', keyHint: '[2]' },
  { hand: 'paper', emoji: '✋', label: 'パー', keyHint: '[3]' },
]

const JANKEN_NPC_META: Record<Hand, { emoji: string; label: string }> = {
  rock: { emoji: '✊', label: 'グー' },
  scissors: { emoji: '✌', label: 'チョキ' },
  paper: { emoji: '✋', label: 'パー' },
}

// --- 方向カード定義（十字配置） ---
// キー: ↑=up ↓=down ←=left →=right
const DIR_CARDS: {
  dir: Direction
  emoji: string
  label: string
  keyHint: string
}[] = [
  { dir: 'up', emoji: '☝', label: '上', keyHint: '↑' },
  { dir: 'left', emoji: '👈', label: '左', keyHint: '←' },
  { dir: 'right', emoji: '👉', label: '右', keyHint: '→' },
  { dir: 'down', emoji: '👇', label: '下', keyHint: '↓' },
]

const DIR_NPC_META: Record<Direction, { emoji: string; label: string }> = {
  up: { emoji: '☝', label: '上' },
  down: { emoji: '👇', label: '下' },
  left: { emoji: '👈', label: '左' },
  right: { emoji: '👉', label: '右' },
}

// --- レイアウト ---
const CARD_GAP = 20
const JANKEN_ROW_W = SELECTION_CARD_W * 3 + CARD_GAP * 2
const PLAYER_CARDS_CENTER_Y = STAGE_HEIGHT - 80
const NPC_CARD_Y = 130

// 方向カードは十字配置（中心座標を基準に上下左右）
const DIR_CENTER_X = STAGE_WIDTH / 2
const DIR_CENTER_Y = STAGE_HEIGHT - 100
const DIR_GAP = SELECTION_CARD_W + CARD_GAP

// --- テキストスタイル ---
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

const ROLE_STYLE = {
  fill: 0xfbbf24,
  fontSize: 22,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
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

export interface AchiMuiteHoiSceneOptions {
  random?: AIRandomSource
  ai?: NpcAI
  character?: NpcCharacter
  inputTarget?: HTMLElement | Window
}

export interface DebugSnapshot {
  phase: Phase
  score: { p1: number; p2: number }
  attacker?: 'p1' | 'p2'
  playerHand?: Hand
  npcHand?: Hand
  playerDir?: Direction
  npcDir?: Direction
  lastJankenResult?: RoundResult
  lastAchiResult?: RoundResult
  countdownStep: number
}

export class AchiMuiteHoiScene extends Scene {
  private input: InputManager | null = null
  private inputTarget: HTMLElement | Window
  private random: AIRandomSource
  private ai!: NpcAI
  private character!: NpcCharacter
  private characterDisplay: CharacterDisplay | null = null

  private phase: Phase = 'jankenCountdown'
  private score = { p1: 0, p2: 0 }
  private attacker?: 'p1' | 'p2'
  private playerHand?: Hand
  private npcHand?: Hand
  private playerDir?: Direction
  private npcDir?: Direction
  private lastJankenResult?: RoundResult
  private lastAchiResult?: RoundResult
  private countdownStep = 0
  private elapsed = 0

  // UI
  private bgFlash!: Graphics
  private scoreText!: Text
  private countdownText!: Text
  private roleText!: Text
  private resultLabelText!: Text
  private forfeitText!: Text
  private matchEndText!: Text

  // ジャンケンカード（プレイヤー3枚 + NPC1枚）
  private jankenPlayerCards: SelectionCard[] = []
  private jankenNpcCard!: SelectionCard

  // 方向カード（プレイヤー4枚 + NPC1枚）
  private dirPlayerCards: SelectionCard[] = []
  private dirNpcCard!: SelectionCard

  constructor(opts: AchiMuiteHoiSceneOptions = {}) {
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
    // 背景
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
    const headerText = new Text({
      text: `先取 ${BEST_OF_WINS} ポイント`,
      style: HEADER_STYLE,
    })
    headerText.position.set(20, 16)
    this.addChild(headerText)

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

    // NPC ジャンケンカード（hidden）
    this.jankenNpcCard = new SelectionCard({
      emoji: '?',
      label: '',
      keyHint: '',
    })
    this.jankenNpcCard.setState('hidden')
    this.jankenNpcCard.position.set(
      STAGE_WIDTH / 2 - SELECTION_CARD_W / 2,
      NPC_CARD_Y
    )
    this.addChild(this.jankenNpcCard)

    // NPC 方向カード（hidden、初期非表示）
    this.dirNpcCard = new SelectionCard({ emoji: '?', label: '', keyHint: '' })
    this.dirNpcCard.setState('hidden')
    this.dirNpcCard.position.set(
      STAGE_WIDTH / 2 - SELECTION_CARD_W / 2,
      NPC_CARD_Y
    )
    this.dirNpcCard.visible = false
    this.addChild(this.dirNpcCard)

    // カウントダウン
    this.countdownText = new Text({
      text: JANKEN_COUNTDOWN_TEXTS[0],
      style: COUNTDOWN_STYLE,
    })
    this.countdownText.anchor.set(0.5)
    this.countdownText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - 40)
    this.addChild(this.countdownText)

    // ロール表示（あっちむいてホイフェーズ）
    this.roleText = new Text({ text: '', style: ROLE_STYLE })
    this.roleText.anchor.set(0.5)
    this.roleText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - 40)
    this.roleText.visible = false
    this.addChild(this.roleText)

    // 勝敗ラベル
    this.resultLabelText = new Text({ text: '', style: RESULT_LABEL_STYLE })
    this.resultLabelText.anchor.set(0.5)
    this.resultLabelText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2 + 20)
    this.resultLabelText.visible = false
    this.addChild(this.resultLabelText)

    // 没収テキスト
    this.forfeitText = new Text({
      text: '選ばなかった！負け！',
      style: FORFEIT_STYLE,
    })
    this.forfeitText.anchor.set(0.5)
    this.forfeitText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - 40)
    this.forfeitText.visible = false
    this.addChild(this.forfeitText)

    // matchEnd
    this.matchEndText = new Text({ text: '', style: MATCH_END_STYLE })
    this.matchEndText.anchor.set(0.5)
    this.matchEndText.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2)
    this.matchEndText.visible = false
    this.addChild(this.matchEndText)

    // ===== プレイヤー ジャンケンカード 3枚（横一列） =====
    const youLabelJanken = new Text({ text: 'あなた', style: AREA_LABEL_STYLE })
    youLabelJanken.anchor.set(0, 1)
    youLabelJanken.position.set(
      (STAGE_WIDTH - JANKEN_ROW_W) / 2,
      PLAYER_CARDS_CENTER_Y - SELECTION_CARD_H / 2 - 8
    )
    this.addChild(youLabelJanken)

    const jankenStartX = (STAGE_WIDTH - JANKEN_ROW_W) / 2
    for (let i = 0; i < JANKEN_CARDS.length; i++) {
      const spec = JANKEN_CARDS[i]
      const card = new SelectionCard({
        emoji: spec.emoji,
        label: spec.label,
        keyHint: spec.keyHint,
      })
      card.position.set(
        jankenStartX + i * (SELECTION_CARD_W + CARD_GAP),
        PLAYER_CARDS_CENTER_Y - SELECTION_CARD_H / 2
      )
      card.eventMode = 'static'
      card.cursor = 'pointer'
      const hand = spec.hand
      card.on('pointertap', () => {
        if (this.phase === 'jankenCountdown') this.setPlayerHand(hand)
      })
      this.addChild(card)
      this.jankenPlayerCards.push(card)
    }

    // ===== プレイヤー 方向カード 4枚（十字配置） =====
    // 十字の中心は DIR_CENTER_X, DIR_CENTER_Y
    // 上: (center, center - gap)  左: (center - gap, center)
    // 右: (center + gap, center)  下: (center, center + gap)
    const dirPositions: Record<Direction, { x: number; y: number }> = {
      up: { x: DIR_CENTER_X, y: DIR_CENTER_Y - DIR_GAP },
      left: { x: DIR_CENTER_X - DIR_GAP, y: DIR_CENTER_Y },
      right: { x: DIR_CENTER_X + DIR_GAP, y: DIR_CENTER_Y },
      down: { x: DIR_CENTER_X, y: DIR_CENTER_Y + DIR_GAP },
    }

    for (const spec of DIR_CARDS) {
      const card = new SelectionCard({
        emoji: spec.emoji,
        label: spec.label,
        keyHint: spec.keyHint,
      })
      const pos = dirPositions[spec.dir]
      card.position.set(
        pos.x - SELECTION_CARD_W / 2,
        pos.y - SELECTION_CARD_H / 2
      )
      card.visible = false // 初期は非表示
      card.eventMode = 'static'
      card.cursor = 'pointer'
      const dir = spec.dir
      card.on('pointertap', () => {
        if (this.phase === 'achiCountdown') this.setPlayerDir(dir)
      })
      this.addChild(card)
      this.dirPlayerCards.push(card)
    }
  }

  override enter(): void {
    this.input = new InputManager({ target: this.inputTarget })
    this.input.onAction(this.handleAction)
    this.input.onPointer(this.handlePointer)
  }

  override update(deltaMs: number): void {
    this.elapsed += deltaMs
    for (const card of this.jankenPlayerCards) card.tick(deltaMs)
    for (const card of this.dirPlayerCards) card.tick(deltaMs)

    switch (this.phase) {
      case 'jankenCountdown':
        this.tickJankenCountdown()
        break
      case 'jankenReveal':
        this.tickJankenReveal()
        break
      case 'jankenFlash':
        this.tickJankenFlash()
        break
      case 'achiCountdown':
        this.tickAchiCountdown()
        break
      case 'achiReveal':
        this.tickAchiReveal()
        break
      case 'achiFlash':
        this.tickAchiFlash()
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

  // ---------- 入力 ----------

  private handleAction = (action: InputAction): void => {
    if (this.phase === 'jankenCountdown') {
      switch (action) {
        case 'select1':
          this.setPlayerHand('rock')
          break
        case 'select2':
          this.setPlayerHand('scissors')
          break
        case 'select3':
          this.setPlayerHand('paper')
          break
        default:
          break
      }
    } else if (this.phase === 'achiCountdown') {
      switch (action) {
        case 'up':
          this.setPlayerDir('up')
          break
        case 'down':
          this.setPlayerDir('down')
          break
        case 'left':
          this.setPlayerDir('left')
          break
        case 'right':
          this.setPlayerDir('right')
          break
        default:
          break
      }
    }
  }

  private handlePointer = (_ev: InputPointerEvent): void => {
    void _ev
  }

  private setPlayerHand(hand: Hand): void {
    this.playerHand = hand
    for (let i = 0; i < JANKEN_CARDS.length; i++) {
      this.jankenPlayerCards[i].setState(
        JANKEN_CARDS[i].hand === hand ? 'selected' : 'idle'
      )
    }
  }

  private setPlayerDir(dir: Direction): void {
    this.playerDir = dir
    for (let i = 0; i < DIR_CARDS.length; i++) {
      this.dirPlayerCards[i].setState(
        DIR_CARDS[i].dir === dir ? 'selected' : 'idle'
      )
    }
  }

  // ---------- ジャンケンフェーズ ----------

  private tickJankenCountdown(): void {
    const nextStep = Math.min(
      Math.floor(this.elapsed / COUNTDOWN_STEP_MS),
      JANKEN_COUNTDOWN_TEXTS.length
    )
    if (nextStep > this.countdownStep) {
      this.countdownStep = nextStep
      if (nextStep < JANKEN_COUNTDOWN_TEXTS.length) {
        this.countdownText.text = JANKEN_COUNTDOWN_TEXTS[nextStep]
      }
    }
    if (this.elapsed >= JANKEN_COUNTDOWN_TOTAL_MS) {
      this.enterJankenReveal()
    }
  }

  private enterJankenReveal(): void {
    // 未選択 = forfeit（即負け）
    if (!this.playerHand) {
      this.enterForfeit('janken')
      return
    }

    const npcMove = this.ai.chooseHand('classic_rps')
    this.npcHand = npcMove === 'well' ? 'rock' : (npcMove as Hand)
    this.lastJankenResult = judgeClassicRps(this.playerHand, this.npcHand)

    // プレイヤーカード確定
    for (let i = 0; i < JANKEN_CARDS.length; i++) {
      this.jankenPlayerCards[i].setState(
        JANKEN_CARDS[i].hand === this.playerHand ? 'confirmed' : 'idle'
      )
    }

    // NPC カード開く
    const npcMeta = JANKEN_NPC_META[this.npcHand]
    const newNpcCard = new SelectionCard({
      emoji: npcMeta.emoji,
      label: npcMeta.label,
      keyHint: '',
    })
    newNpcCard.setState('confirmed')
    newNpcCard.position.set(STAGE_WIDTH / 2 - SELECTION_CARD_W / 2, NPC_CARD_Y)
    this.jankenNpcCard.destroy({ children: true })
    this.addChild(newNpcCard)
    this.jankenNpcCard = newNpcCard

    this.characterDisplay?.setHand(this.npcHand)

    const resultLabel =
      this.lastJankenResult === 'win'
        ? '✨ 勝ち！（攻め）'
        : this.lastJankenResult === 'lose'
          ? '💀 負け（受け）'
          : '🤝 引き分け'
    this.resultLabelText.text = resultLabel
    this.resultLabelText.style = {
      ...RESULT_LABEL_STYLE,
      fill:
        this.lastJankenResult === 'win'
          ? COLOR_WIN
          : this.lastJankenResult === 'lose'
            ? COLOR_LOSE
            : COLOR_DRAW,
    }
    this.resultLabelText.visible = true

    this.phase = 'jankenReveal'
    this.elapsed = 0
    this.countdownText.visible = false
  }

  private tickJankenReveal(): void {
    if (this.elapsed >= REVEAL_HOLD_MS) this.enterJankenFlash()
  }

  private enterJankenFlash(): void {
    this.phase = 'jankenFlash'
    this.elapsed = 0
    const color =
      this.lastJankenResult === 'win'
        ? COLOR_WIN
        : this.lastJankenResult === 'lose'
          ? COLOR_LOSE
          : COLOR_DRAW
    this.bgFlash.clear()
    this.bgFlash.rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT).fill({ color })
    this.bgFlash.alpha = 0.45
  }

  private tickJankenFlash(): void {
    const t = Math.min(this.elapsed / FLASH_MS, 1)
    this.bgFlash.alpha = 0.45 * (1 - t)
    if (this.elapsed >= FLASH_MS) this.afterJankenFlash()
  }

  private afterJankenFlash(): void {
    if (this.lastJankenResult === 'draw') {
      this.resetForJankenRound()
      return
    }
    this.attacker = this.lastJankenResult === 'win' ? 'p1' : 'p2'
    this.enterAchiCountdown()
  }

  // ---------- あっちむいてホイフェーズ ----------

  private enterAchiCountdown(): void {
    this.phase = 'achiCountdown'
    this.elapsed = 0
    this.countdownStep = 0
    this.playerDir = undefined
    this.npcDir = undefined

    // ジャンケンカード非表示 → 方向カード表示
    for (const card of this.jankenPlayerCards) card.visible = false
    this.jankenNpcCard.visible = false
    for (const card of this.dirPlayerCards) {
      card.setState('idle')
      card.visible = true
    }
    this.dirNpcCard.visible = true

    // ロール表示
    this.roleText.text =
      this.attacker === 'p1'
        ? '👆 あなたが攻め！ 方向を指せ'
        : '🛡 あなたが受け！ 別の方向を向け'
    this.roleText.visible = true
    this.resultLabelText.visible = false

    this.countdownText.text = ACHI_COUNTDOWN_TEXTS[0]
    this.countdownText.visible = true
  }

  private tickAchiCountdown(): void {
    const nextStep = Math.min(
      Math.floor(this.elapsed / COUNTDOWN_STEP_MS),
      ACHI_COUNTDOWN_TEXTS.length
    )
    if (nextStep > this.countdownStep) {
      this.countdownStep = nextStep
      if (nextStep < ACHI_COUNTDOWN_TEXTS.length) {
        this.countdownText.text = ACHI_COUNTDOWN_TEXTS[nextStep]
      }
    }
    if (this.elapsed >= ACHI_COUNTDOWN_TOTAL_MS) {
      this.enterAchiReveal()
    }
  }

  private enterAchiReveal(): void {
    // 未選択 = forfeit
    if (!this.playerDir) {
      this.enterForfeit('achi')
      return
    }

    this.npcDir = this.ai.chooseDirection()

    const attackerDir = this.attacker === 'p1' ? this.playerDir : this.npcDir
    const defenderDir = this.attacker === 'p1' ? this.npcDir : this.playerDir
    this.lastAchiResult = judgeAchiPhase(attackerDir, defenderDir)

    // プレイヤー方向カード確定
    for (let i = 0; i < DIR_CARDS.length; i++) {
      this.dirPlayerCards[i].setState(
        DIR_CARDS[i].dir === this.playerDir ? 'confirmed' : 'idle'
      )
    }

    // NPC 方向カード開く
    const npcDirMeta = DIR_NPC_META[this.npcDir]
    const newDirNpcCard = new SelectionCard({
      emoji: npcDirMeta.emoji,
      label: npcDirMeta.label,
      keyHint: '',
    })
    newDirNpcCard.setState('confirmed')
    newDirNpcCard.position.set(
      STAGE_WIDTH / 2 - SELECTION_CARD_W / 2,
      NPC_CARD_Y
    )
    this.dirNpcCard.destroy({ children: true })
    this.addChild(newDirNpcCard)
    this.dirNpcCard = newDirNpcCard

    // 一致判定の結果表示
    const hit = this.lastAchiResult === 'win'
    const playerView = hit ? (this.attacker === 'p1' ? 'win' : 'lose') : 'draw'
    const resultLabel =
      playerView === 'win'
        ? '✨ 一致！ポイント獲得！'
        : playerView === 'lose'
          ? '💀 一致...ポイント取られた'
          : '🔄 不一致。やり直し'
    this.resultLabelText.text = resultLabel
    this.resultLabelText.style = {
      ...RESULT_LABEL_STYLE,
      fill:
        playerView === 'win'
          ? COLOR_WIN
          : playerView === 'lose'
            ? COLOR_LOSE
            : COLOR_DRAW,
    }
    this.resultLabelText.visible = true

    this.phase = 'achiReveal'
    this.elapsed = 0
    this.countdownText.visible = false
    this.roleText.visible = false
  }

  private tickAchiReveal(): void {
    if (this.elapsed >= REVEAL_HOLD_MS) this.enterAchiFlash()
  }

  private enterAchiFlash(): void {
    this.phase = 'achiFlash'
    this.elapsed = 0
    const hit = this.lastAchiResult === 'win'
    const playerView = hit ? (this.attacker === 'p1' ? 'win' : 'lose') : 'draw'
    const color =
      playerView === 'win'
        ? COLOR_WIN
        : playerView === 'lose'
          ? COLOR_LOSE
          : COLOR_DRAW
    this.bgFlash.clear()
    this.bgFlash.rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT).fill({ color })
    this.bgFlash.alpha = 0.45
  }

  private tickAchiFlash(): void {
    const t = Math.min(this.elapsed / FLASH_MS, 1)
    this.bgFlash.alpha = 0.45 * (1 - t)
    if (this.elapsed >= FLASH_MS) this.afterAchiFlash()
  }

  private afterAchiFlash(): void {
    if (this.lastAchiResult === 'win') {
      if (this.attacker === 'p1') this.score.p1++
      else this.score.p2++
      this.scoreText.text = `あなた ${this.score.p1} - ${this.score.p2} 相手`
    }
    if (this.score.p1 >= BEST_OF_WINS || this.score.p2 >= BEST_OF_WINS) {
      this.enterMatchEnd()
      return
    }
    this.resetForJankenRound()
  }

  // ---------- forfeit ----------

  private enterForfeit(phase: 'janken' | 'achi'): void {
    this.score.p2++
    this.scoreText.text = `あなた ${this.score.p1} - ${this.score.p2} 相手`
    this.countdownText.visible = false
    this.roleText.visible = false
    this.forfeitText.visible = true

    // フェーズを reveal に倒して elapsed を使う
    this.phase = phase === 'janken' ? 'jankenReveal' : 'achiReveal'
    this.elapsed = 0
    this.lastJankenResult = 'lose'
    this.lastAchiResult = undefined

    if (this.score.p1 >= BEST_OF_WINS || this.score.p2 >= BEST_OF_WINS) {
      setTimeout(() => this.enterMatchEnd(), 800)
    } else {
      setTimeout(() => this.resetForJankenRound(), 1200)
    }
  }

  // ---------- リセット ----------

  private resetForJankenRound(): void {
    this.phase = 'jankenCountdown'
    this.elapsed = 0
    this.countdownStep = 0
    this.playerHand = undefined
    this.npcHand = undefined
    this.playerDir = undefined
    this.npcDir = undefined
    this.lastJankenResult = undefined
    this.lastAchiResult = undefined
    this.attacker = undefined

    this.countdownText.text = JANKEN_COUNTDOWN_TEXTS[0]
    this.countdownText.visible = true
    this.resultLabelText.visible = false
    this.roleText.visible = false
    this.forfeitText.visible = false

    // ジャンケンカード表示
    for (const card of this.jankenPlayerCards) {
      card.setState('idle')
      card.visible = true
    }
    // NPC ジャンケンカードをリセット
    const resetNpc = new SelectionCard({ emoji: '?', label: '', keyHint: '' })
    resetNpc.setState('hidden')
    resetNpc.position.set(STAGE_WIDTH / 2 - SELECTION_CARD_W / 2, NPC_CARD_Y)
    this.jankenNpcCard.destroy({ children: true })
    this.addChild(resetNpc)
    this.jankenNpcCard = resetNpc
    this.jankenNpcCard.visible = true

    // 方向カード非表示
    for (const card of this.dirPlayerCards) card.visible = false
    this.dirNpcCard.visible = false

    this.characterDisplay?.setHand(undefined)
  }

  // ---------- matchEnd ----------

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
    this.roleText.visible = false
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
  getDebugSnapshot(): DebugSnapshot {
    return {
      phase: this.phase,
      score: { p1: this.score.p1, p2: this.score.p2 },
      attacker: this.attacker,
      playerHand: this.playerHand,
      npcHand: this.npcHand,
      playerDir: this.playerDir,
      npcDir: this.npcDir,
      lastJankenResult: this.lastJankenResult,
      lastAchiResult: this.lastAchiResult,
      countdownStep: this.countdownStep,
    }
  }
}
