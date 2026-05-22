// ルール選択画面 (Issue #4)。
// - 4 ルール (classic_rps / ido_janken / achi_muite_hoi / glico) を 2×2 グリッドで表示
// - 1-4 キーまたはクリック/タップで GameScene へ遷移
// - hover/selected 時は金枠（SelectionCard と同じ COLOR_SELECTED_BORDER）

import { Graphics, Rectangle, Text } from 'pixi.js'
import { Scene } from '../Scene'
import {
  BG_COLOR_BOTTOM,
  BG_COLOR_TOP,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from '../constants'
import { GameRuleType } from '../types'

interface RuleCardSpec {
  rule: GameRuleType
  title: string
  description: string
  icon: string
  key: string
}

const RULES: RuleCardSpec[] = [
  {
    rule: 'classic_rps',
    title: 'Classic RPS',
    description: '通常じゃんけん',
    icon: '✊✋✌️',
    key: '1',
  },
  {
    rule: 'ido_janken',
    title: 'Ido Janken',
    description: '井戸じゃんけん',
    icon: '🪨📄✂️🕳️',
    key: '2',
  },
  {
    rule: 'achi_muite_hoi',
    title: 'Achi Muite Hoi',
    description: 'あっちむいてホイ',
    icon: '👆👇👈👉',
    key: '3',
  },
  {
    rule: 'glico',
    title: 'Glico',
    description: '階段じゃんけん',
    icon: '🏃👣🪜',
    key: '4',
  },
]

const HEADING_STYLE = {
  fill: 0xffffff,
  fontSize: 36,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
}
const CARD_TITLE_STYLE = {
  fill: TEXT_PRIMARY,
  fontSize: 22,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
}
const CARD_DESC_STYLE = {
  fill: TEXT_SECONDARY,
  fontSize: 16,
  fontFamily: 'Inter, system-ui, sans-serif',
}
const CARD_ICON_STYLE = {
  fill: TEXT_PRIMARY,
  fontSize: 40,
  fontFamily: 'sans-serif',
}
const KEY_HINT_STYLE = {
  fill: 0x888888,
  fontSize: 14,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
}

const CARD_W = 320
const CARD_H = 180
const GRID_GAP = 32
const COLOR_SELECTED_BORDER = 0xf5c842
const BORDER_THICKNESS = 3

export class RuleSelectScene extends Scene {
  private armed = true
  private selectedIndex = 0
  private cardBodies: Graphics[] = []
  private readonly onKey: (e: KeyboardEvent) => void

  constructor() {
    super()

    const bgTop = new Graphics()
      .rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_TOP })
    const bgBottom = new Graphics()
      .rect(0, STAGE_HEIGHT / 2, STAGE_WIDTH, STAGE_HEIGHT / 2)
      .fill({ color: BG_COLOR_BOTTOM })
    this.addChild(bgTop)
    this.addChild(bgBottom)

    const heading = new Text({ text: 'ルールを選ぶ', style: HEADING_STYLE })
    heading.anchor.set(0.5, 0)
    heading.x = STAGE_WIDTH / 2
    heading.y = 32
    this.addChild(heading)

    // 2x2 グリッドの左上座標
    const gridW = CARD_W * 2 + GRID_GAP
    const gridH = CARD_H * 2 + GRID_GAP
    const originX = (STAGE_WIDTH - gridW) / 2
    const originY = (STAGE_HEIGHT - gridH) / 2 + 30

    RULES.forEach((spec, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const x = originX + col * (CARD_W + GRID_GAP)
      const y = originY + row * (CARD_H + GRID_GAP)
      const { body } = this.makeCard(spec, x, y, i)
      this.cardBodies.push(body)
    })

    this.refreshBorders()

    // キーボード操作：enter() で登録、destroyScene() で解除
    this.onKey = (e: KeyboardEvent) => {
      if (this.destroyed || !this.armed) return
      if (e.key >= '1' && e.key <= '4') {
        const idx = parseInt(e.key) - 1
        if (idx < RULES.length) {
          this.selectedIndex = idx
          this.refreshBorders()
          this.confirm()
        }
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        this.selectedIndex = (this.selectedIndex + 1) % RULES.length
        this.refreshBorders()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        this.selectedIndex =
          (this.selectedIndex + RULES.length - 1) % RULES.length
        this.refreshBorders()
      } else if (e.key === 'Enter' || e.key === ' ') {
        this.confirm()
      }
    }
  }

  override enter(): void {
    window.addEventListener('keydown', this.onKey)
  }

  private makeCard(
    spec: RuleCardSpec,
    x: number,
    y: number,
    _index: number
  ): { body: Graphics } {
    const shadow = new Graphics()
      .roundRect(4, 6, CARD_W, CARD_H, 12)
      .fill({ color: 0x000000, alpha: 0.25 })
    shadow.x = x
    shadow.y = y
    this.addChild(shadow)

    const body = new Graphics()
    body.x = x
    body.y = y
    this.addChild(body)
    this.drawBody(body, false)

    const icon = new Text({ text: spec.icon, style: CARD_ICON_STYLE })
    icon.anchor.set(0.5, 0)
    icon.x = x + CARD_W / 2
    icon.y = y + 16
    this.addChild(icon)

    const title = new Text({ text: spec.title, style: CARD_TITLE_STYLE })
    title.anchor.set(0.5, 0)
    title.x = x + CARD_W / 2
    title.y = y + 88
    this.addChild(title)

    const desc = new Text({ text: spec.description, style: CARD_DESC_STYLE })
    desc.anchor.set(0.5, 0)
    desc.x = x + CARD_W / 2
    desc.y = y + 124
    this.addChild(desc)

    const keyHint = new Text({ text: `[${spec.key}]`, style: KEY_HINT_STYLE })
    keyHint.x = x + 10
    keyHint.y = y + 8
    this.addChild(keyHint)

    // pointer events
    body.eventMode = 'static'
    body.cursor = 'pointer'
    body.hitArea = new Rectangle(0, 0, CARD_W, CARD_H)
    body.on('pointertap', () => {
      if (!this.armed) return
      this.selectedIndex = _index
      this.refreshBorders()
      this.confirm()
    })
    body.on('pointerover', () => {
      this.selectedIndex = _index
      this.refreshBorders()
    })
    body.on('pointerout', () => {
      // hover 外れても選択は維持
    })

    return { body }
  }

  private drawBody(body: Graphics, selected: boolean): void {
    body.clear()
    body.roundRect(0, 0, CARD_W, CARD_H, 12).fill({ color: 0xffffff })
    if (selected) {
      body
        .roundRect(
          -BORDER_THICKNESS,
          -BORDER_THICKNESS,
          CARD_W + BORDER_THICKNESS * 2,
          CARD_H + BORDER_THICKNESS * 2,
          14
        )
        .stroke({ color: COLOR_SELECTED_BORDER, width: BORDER_THICKNESS })
    }
  }

  private refreshBorders(): void {
    for (let i = 0; i < this.cardBodies.length; i++) {
      this.drawBody(this.cardBodies[i], i === this.selectedIndex)
    }
  }

  private confirm(): void {
    if (!this.armed) return
    this.armed = false
    this.exit({ next: 'game', rule: RULES[this.selectedIndex].rule })
  }

  override destroyScene(): void {
    window.removeEventListener('keydown', this.onKey)
    super.destroyScene()
  }
}
