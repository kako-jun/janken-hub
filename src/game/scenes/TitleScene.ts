// タイトル画面 (Issue #4)。
// - 「JankenHub」大タイトル + 「PRESS SPACE / TAP TO START」点滅
// - Space / Enter / クリック / タップで RuleSelect へ
//
// セルフレビュー後追い: 入力エッジ判定を InputEdgeDetector に統一。
// TitleScene 自体はディレイなしだが、コードパスを揃えると GameScene /
// ResultScene と同じ "押しっぱなしすり抜け" バグの再発を防げる。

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
import { InputEdgeDetector } from '../InputEdgeDetector'
import { getAllStats, winRate } from '../stats'
import type { GameRuleType } from '../types'

const TITLE_STYLE = {
  fill: 0xffffff,
  fontSize: 72,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
}
const SUBTITLE_STYLE = {
  fill: 0xe5e7eb,
  fontSize: 22,
  fontFamily: 'Inter, system-ui, sans-serif',
}
const HINT_STYLE = {
  fill: 0xffffff,
  fontSize: 24,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
}

const STATS_ROW_STYLE = {
  fill: 0xe5e7eb,
  fontSize: 15,
  fontFamily: 'Inter, system-ui, sans-serif',
} as const

const RULE_SHORT: Record<GameRuleType, string> = {
  classic_rps: 'Classic RPS',
  ido_janken: 'Ido Janken',
  achi_muite_hoi: 'Achi Muite Hoi',
  glico: 'Glico',
}

export class TitleScene extends Scene {
  private hint: Text
  private blinkMs = 0
  private input = new InputEdgeDetector()

  constructor() {
    super()

    // blue→purple グラデを近似する 2 色矩形 (DESIGN.md ブランド色)
    const bgTop = new Graphics()
      .rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_TOP })
    const bgBottom = new Graphics()
      .rect(0, STAGE_HEIGHT / 2, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_BOTTOM })
    this.addChild(bgTop)
    this.addChild(bgBottom)

    const title = new Text({ text: 'JankenHub', style: TITLE_STYLE })
    title.anchor.set(0.5)
    title.x = STAGE_WIDTH / 2
    title.y = STAGE_HEIGHT * 0.32
    this.addChild(title)

    const sub = new Text({
      text: '世界のじゃんけんを集めた対戦ハブ',
      style: SUBTITLE_STYLE,
    })
    sub.anchor.set(0.5)
    sub.x = STAGE_WIDTH / 2
    sub.y = STAGE_HEIGHT * 0.32 + 60
    this.addChild(sub)

    this.hint = new Text({
      text: 'PRESS SPACE / TAP TO START',
      style: HINT_STYLE,
    })
    this.hint.anchor.set(0.5)
    this.hint.x = STAGE_WIDTH / 2
    this.hint.y = STAGE_HEIGHT * 0.7
    this.addChild(this.hint)

    // 戦績テーブル（記録があるルールのみ表示）
    this.buildStatsTable()
  }

  private buildStatsTable(): void {
    const all = getAllStats()
    const rules = Object.keys(all) as GameRuleType[]
    if (rules.length === 0) return

    const startY = STAGE_HEIGHT * 0.78
    const ROW_H = 20

    rules.forEach((rule, i) => {
      const stats = all[rule]!
      const rate = winRate(stats)
      const rateStr = rate !== null ? `${(rate * 100).toFixed(0)}%` : '--'
      const total = stats.win + stats.lose + stats.draw
      const color =
        rate === null
          ? 0xe5e7eb
          : rate >= 0.6
            ? COLOR_WIN
            : rate <= 0.4
              ? COLOR_LOSE
              : COLOR_DRAW

      const row = new Text({
        text: `${RULE_SHORT[rule]}  ${stats.win}W ${stats.lose}L ${stats.draw}D  勝率${rateStr} (${total}戦)`,
        style: { ...STATS_ROW_STYLE, fill: color },
      })
      row.anchor.set(0.5, 0)
      row.x = STAGE_WIDTH / 2
      row.y = startY + i * ROW_H
      this.addChild(row)
    })
  }

  override enter(): void {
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
    this.exit({ next: 'rule_select' })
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
