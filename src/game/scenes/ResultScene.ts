// 結果画面 (Issue #4 / #11)。
// You Win / You Lose / Draw を色付きで表示し、Space / クリックで Title へ戻る。
// Issue #11: 戦績を LocalStorage に記録し、今回の勝率変化を表示する。
//            入場時に SE（Web Audio）を鳴らす。

import { Graphics, Text } from 'pixi.js'
import { Scene } from '../Scene'
import {
  BG_COLOR_BOTTOM,
  BG_COLOR_TOP,
  COLOR_DRAW,
  COLOR_LOSE,
  COLOR_WIN,
  RULE_LABEL,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from '../constants'
import { InputEdgeDetector } from '../InputEdgeDetector'
import { GameRuleType, RoundResult } from '../types'
import { getStats, recordResult, winRate } from '../stats'
import { playSe } from '../se'

const TITLE_STYLE_BASE = {
  fontSize: 72,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
}
const STATS_STYLE = {
  fill: 0xffffff,
  fontSize: 20,
  fontFamily: 'Inter, system-ui, sans-serif',
}
const HINT_STYLE = {
  fill: 0xffffff,
  fontSize: 22,
  fontFamily: 'Inter, system-ui, sans-serif',
}
const resultMessage = (r: RoundResult): { text: string; color: number } => {
  switch (r) {
    case 'win':
      return { text: 'You Win!', color: COLOR_WIN }
    case 'lose':
      return { text: 'You Lose...', color: COLOR_LOSE }
    case 'draw':
      return { text: 'Draw', color: COLOR_DRAW }
  }
}

export class ResultScene extends Scene {
  private hint: Text
  private blinkMs = 0
  private input = new InputEdgeDetector({ initialDelayMs: 400 })
  private readonly _result: RoundResult
  private readonly _rule: GameRuleType

  constructor(result: RoundResult, rule: GameRuleType = 'classic_rps') {
    super()

    this._result = result
    this._rule = rule

    // enter() 時に記録するため、ここでは before 勝率を先読みしておく
    const before = getStats(rule)
    const beforeRate = winRate(before)

    // 記録後の見かけ上の戦績（enter() 前に UI を組み立てるため仮算出）
    // 実際の recordResult は enter() で呼ぶ
    const mockAfter = {
      win: before.win + (result === 'win' ? 1 : 0),
      lose: before.lose + (result === 'lose' ? 1 : 0),
      draw: before.draw + (result === 'draw' ? 1 : 0),
    }
    const afterRate = winRate(mockAfter)

    // 背景
    const bgTop = new Graphics()
      .rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_TOP })
    const bgBottom = new Graphics()
      .rect(0, STAGE_HEIGHT / 2, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_BOTTOM })
    this.addChild(bgTop)
    this.addChild(bgBottom)

    // 勝敗テキスト
    const msg = resultMessage(result)
    const title = new Text({
      text: msg.text,
      style: { ...TITLE_STYLE_BASE, fill: msg.color },
    })
    title.anchor.set(0.5)
    title.x = STAGE_WIDTH / 2
    title.y = STAGE_HEIGHT * 0.33
    this.addChild(title)

    // 戦績テキスト
    const ruleLabel = RULE_LABEL[rule]
    const total = mockAfter.win + mockAfter.lose + mockAfter.draw
    const rateStr =
      afterRate !== null ? `${(afterRate * 100).toFixed(1)}%` : '--'
    const prevRateStr =
      beforeRate !== null ? `${(beforeRate * 100).toFixed(1)}%` : '--'
    const rateDiff =
      afterRate !== null && beforeRate !== null ? afterRate - beforeRate : null
    const diffStr =
      rateDiff !== null
        ? rateDiff >= 0
          ? `(+${(rateDiff * 100).toFixed(1)}%)`
          : `(${(rateDiff * 100).toFixed(1)}%)`
        : beforeRate === null && afterRate !== null
          ? '(初戦)'
          : ''

    const statsText = new Text({
      text: [
        `【${ruleLabel}】`,
        `${mockAfter.win}勝 ${mockAfter.lose}敗 ${mockAfter.draw}分  全${total}戦`,
        `勝率: ${prevRateStr} → ${rateStr} ${diffStr}`,
      ].join('\n'),
      style: { ...STATS_STYLE, align: 'center' as const },
    })
    statsText.anchor.set(0.5)
    statsText.x = STAGE_WIDTH / 2
    statsText.y = STAGE_HEIGHT * 0.58
    this.addChild(statsText)

    // ヒント
    this.hint = new Text({
      text: 'タップ / Space でタイトルへ',
      style: HINT_STYLE,
    })
    this.hint.anchor.set(0.5)
    this.hint.x = STAGE_WIDTH / 2
    this.hint.y = STAGE_HEIGHT * 0.85
    this.addChild(this.hint)
  }

  override enter(): void {
    // 記録と SE は enter() で行う（コンストラクタ副作用を防止）
    recordResult(this._rule, this._result)
    playSe(this._result)

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('pointerdown', this.onPointerDown)
  }

  override update(deltaMs: number): void {
    this.blinkMs += deltaMs
    this.hint.alpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.blinkMs / 250))

    if (this.input.tick(deltaMs)) {
      this.go()
    }
  }

  private onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.code === 'Space' || ev.code === 'Enter') {
      this.input.setPressed(true)
      ev.preventDefault()
    }
  }
  private onKeyUp = (ev: KeyboardEvent): void => {
    if (ev.code === 'Space' || ev.code === 'Enter') {
      this.input.setPressed(false)
    }
  }
  private onPointerDown = (): void => {
    if (this.input.triggerOnce()) {
      this.go()
    }
  }

  private go(): void {
    this.input.disarm()
    this.cleanup()
    this.exit({ next: 'title' })
  }

  private cleanup(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('pointerdown', this.onPointerDown)
  }

  override destroyScene(): void {
    this.cleanup()
    super.destroyScene()
  }
}
