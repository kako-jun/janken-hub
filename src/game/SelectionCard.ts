// SelectionCard — じゃんけんの手・方向を1枚のカードとして表現する汎用コンポーネント。
//
// バラトロ風のトランプカード型 UI。以下の4状態を持つ:
//   idle      : 未選択。暗い紺色のカード。タップ/クリックで selected へ
//   selected  : 予約済み（締め切り前）。金色の枠で明るく光る。確定していない
//   confirmed : 確定済み。白カード表向き（締め切り後に reveal される）
//   hidden    : 相手カード（伏せ状態）。裏面の菱形パターン + ? マーク
//
// 状態遷移:
//   idle → selected      : ユーザーが選択
//   selected → idle      : 別のカードを選んだとき、このカードは idle に戻る
//   countdown 終了時:
//     selected → confirmed : 締め切りで確定
//     idle のまま          : 未選択 = 即負け（forfeit）。シーン側が処理
//   enterReveal:
//     NPC カード (hidden) → confirmed に開く
//   resetForNextRound:
//     全カード idle/hidden に戻る
//
// じゃんけんの手にも方向にも使える汎用設計。
// emoji と label と keyHint を渡すだけで任意の選択肢に対応する。

import { Container, Graphics, Sprite, Text } from 'pixi.js'
import type { DestroyOptions } from 'pixi.js'
import { getHandTexture } from './assets'

export type SelectionCardState = 'idle' | 'selected' | 'confirmed' | 'hidden'

export const SELECTION_CARD_W = 90
export const SELECTION_CARD_H = 120
const CARD_RADIUS = 10

// --- カラー ---
const COLOR_IDLE_BG = 0x1e1b4b // 深い紺
const COLOR_IDLE_BORDER = 0x4338ca // インディゴ
const COLOR_SELECTED_BG = 0x1c3052 // 選択時の深青
const COLOR_SELECTED_GLOW = 0xfbbf24 // バラトロ金枠
const COLOR_CONFIRMED_BG = 0xffffff // 白カード（確定後）
const COLOR_HIDDEN_BG = 0x1e1b4b
const COLOR_HIDDEN_STRIPE = 0x312e81

// --- テキストスタイル ---
const EMOJI_IDLE = {
  fill: 0x4338ca,
  fontSize: 44,
  fontFamily: 'sans-serif',
} as const

const EMOJI_SELECTED = {
  fill: 0xffffff,
  fontSize: 50,
  fontFamily: 'sans-serif',
} as const

const EMOJI_CONFIRMED = {
  fill: 0x1f2937,
  fontSize: 50,
  fontFamily: 'sans-serif',
} as const

const LABEL_IDLE = {
  fill: 0x6366f1,
  fontSize: 12,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const LABEL_SELECTED = {
  fill: 0xfbbf24,
  fontSize: 12,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const LABEL_CONFIRMED = {
  fill: 0x1f2937,
  fontSize: 12,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

const KEY_HINT_STYLE = {
  fill: 0x6366f1,
  fontSize: 11,
  fontFamily: 'Inter, system-ui, sans-serif',
} as const

const QUESTION_STYLE = {
  fill: 0x6366f1,
  fontSize: 48,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold' as const,
} as const

/** Sprite 表示時の最大辺 (px)。DESIGN.md の表示最大 56×56px。 */
export const SELECTION_CARD_SPRITE_SIZE = 56

/** Sprite 表示サイズ (px): idle。絵文字 Text の EMOJI_IDLE (fontSize 44) と揃える。 */
export const SELECTION_CARD_SPRITE_SIZE_IDLE = 44

/** Sprite 表示サイズ (px): selected / confirmed。絵文字 Text の fontSize 50 と揃える。 */
export const SELECTION_CARD_SPRITE_SIZE_ACTIVE = 50

/** 状態に応じた Sprite 表示サイズ (px)。絵文字 Text の状態別 fontSize と同じ値。 */
export function spriteSizeForState(state: SelectionCardState): number {
  return state === 'selected' || state === 'confirmed'
    ? SELECTION_CARD_SPRITE_SIZE_ACTIVE
    : SELECTION_CARD_SPRITE_SIZE_IDLE
}

export class SelectionCard extends Container {
  private readonly cardEmoji: string
  private readonly cardLabel: string
  private readonly cardKeyHint: string
  private readonly cardImageKey: string | undefined

  private cardState: SelectionCardState = 'idle'
  private pulseMs = 0

  // UI ノード
  private bg!: Graphics
  private glowOuter!: Graphics
  private scanlines!: Graphics
  private backPattern!: Container
  private emojiText!: Text
  private handSprite: Sprite | null = null
  private labelText!: Text
  private keyHintText!: Text

  constructor(opts: {
    emoji: string
    label: string
    keyHint: string
    /**
     * 登録済みキー (src/game/assets.ts) で、かつ preloadHandAssets() で
     * 読み込み済みなら PNG Sprite で表示し、絵文字 Text は隠す。
     * 未指定・未登録・未読込なら従来の絵文字にフォールバック。
     */
    imageKey?: string
  }) {
    super()
    this.cardEmoji = opts.emoji
    this.cardLabel = opts.label
    this.cardKeyHint = opts.keyHint
    this.cardImageKey = opts.imageKey
    this.build()
    this.refresh()
  }

  /** 渡された imageKey (未指定なら undefined) */
  getImageKey(): string | undefined {
    return this.cardImageKey
  }

  /** Sprite 表示中かどうか (フォールバック中は false) */
  isSpriteShown(): boolean {
    return this.handSprite !== null && this.handSprite.visible
  }

  private build(): void {
    // 影
    const shadow = new Graphics()
      .roundRect(3, 5, SELECTION_CARD_W, SELECTION_CARD_H, CARD_RADIUS)
      .fill({ color: 0x000000, alpha: 0.45 })
    this.addChild(shadow)

    this.bg = new Graphics()
    this.addChild(this.bg)

    // glow 外枠（selected 時に金色で明滅）
    this.glowOuter = new Graphics()
    this.addChild(this.glowOuter)

    // バラトロ風デジタルノイズ横線オーバーレイ（全状態に適用）
    this.scanlines = new Graphics()
    const SCANLINE_STEP = 3 // 3px ごとに 1px の横線
    const SCANLINE_ALPHA = 0.1
    for (let y = 0; y < SELECTION_CARD_H; y += SCANLINE_STEP) {
      this.scanlines
        .moveTo(0, y)
        .lineTo(SELECTION_CARD_W, y)
        .stroke({ color: 0x000000, width: 1, alpha: SCANLINE_ALPHA })
    }
    // カード形状でクリップ
    const scanMask = new Graphics()
      .roundRect(0, 0, SELECTION_CARD_W, SELECTION_CARD_H, CARD_RADIUS)
      .fill({ color: 0xffffff })
    this.scanlines.mask = scanMask
    this.addChild(scanMask)
    this.addChild(this.scanlines)

    // 裏面パターン（hidden 時）
    this.backPattern = new Container()
    this.backPattern.visible = false
    this.addChild(this.backPattern)

    // 絵文字（中央）
    this.emojiText = new Text({ text: this.cardEmoji, style: EMOJI_IDLE })
    this.emojiText.anchor.set(0.5)
    this.emojiText.position.set(SELECTION_CARD_W / 2, SELECTION_CARD_H / 2 - 6)
    this.addChild(this.emojiText)

    // PNG Sprite（中央・絵文字と同位置）。登録済み imageKey で読み込み済みの
    // Texture が得られたときだけ作り、作れた場合は refresh() で絵文字の
    // 代わりに表示する。未読込なら Sprite を作らず絵文字にフォールバックする。
    const texture = getHandTexture(this.cardImageKey)
    if (texture !== undefined) {
      this.handSprite = new Sprite(texture)
      this.handSprite.anchor.set(0.5)
      this.handSprite.position.set(
        SELECTION_CARD_W / 2,
        SELECTION_CARD_H / 2 - 6
      )
      const size = spriteSizeForState(this.cardState)
      this.handSprite.width = size
      this.handSprite.height = size
      this.handSprite.visible = false
      this.addChild(this.handSprite)
    }

    // ラベル（下端）
    this.labelText = new Text({ text: this.cardLabel, style: LABEL_IDLE })
    this.labelText.anchor.set(0.5, 1)
    this.labelText.position.set(SELECTION_CARD_W / 2, SELECTION_CARD_H - 7)
    this.addChild(this.labelText)

    // キーヒント（左上）
    this.keyHintText = new Text({
      text: this.cardKeyHint,
      style: KEY_HINT_STYLE,
    })
    this.keyHintText.position.set(7, 6)
    this.addChild(this.keyHintText)
  }

  setState(state: SelectionCardState): void {
    this.cardState = state
    this.pulseMs = 0
    this.y = 0
    this.refresh()
  }

  getState(): SelectionCardState {
    return this.cardState
  }

  /** フレームごとに呼ぶ（selected の明滅・浮遊アニメ用）。deltaMs は ms。 */
  tick(deltaMs: number): void {
    if (this.cardState !== 'selected') return
    this.pulseMs += deltaMs
    const pulse = 0.65 + 0.35 * Math.sin(this.pulseMs / 180)
    this.glowOuter.alpha = pulse
    this.y = Math.sin(this.pulseMs / 320) * 2.5
  }

  private refresh(): void {
    this.bg.clear()
    this.glowOuter.clear()
    this.glowOuter.alpha = 0
    this.backPattern.visible = false
    this.backPattern.removeChildren()
    this.emojiText.visible = true
    this.labelText.visible = true
    this.keyHintText.visible = true
    this.y = 0

    switch (this.cardState) {
      case 'idle':
        this.drawIdle()
        break
      case 'selected':
        this.drawSelected()
        break
      case 'confirmed':
        this.drawConfirmed()
        break
      case 'hidden':
        this.drawHidden()
        break
    }

    // スキャンライン alpha を状態ごとに調整
    // confirmed（白カード）は薄め、hidden はほぼ非表示（裏面格子と重複するため）
    this.scanlines.alpha =
      this.cardState === 'confirmed'
        ? 0.35
        : this.cardState === 'hidden'
          ? 0.0
          : 1.0

    // Sprite / 絵文字の出し分け: hidden ではどちらも隠す (裏面を見せる)。
    // それ以外で Sprite がある場合は Sprite を出し、絵文字は隠す。
    // Sprite が無い (未指定・未登録キー) 場合は従来の絵文字フォールバック。
    if (this.handSprite !== null) {
      const showSprite = this.cardState !== 'hidden'
      this.handSprite.visible = showSprite
      // サイズは状態に応じて絵文字 Text の fontSize と揃える (idle=44 / selected・confirmed=50)
      const size = spriteSizeForState(this.cardState)
      this.handSprite.width = size
      this.handSprite.height = size
      if (showSprite) this.emojiText.visible = false
    }
  }

  private drawIdle(): void {
    this.bg
      .roundRect(0, 0, SELECTION_CARD_W, SELECTION_CARD_H, CARD_RADIUS)
      .fill({ color: COLOR_IDLE_BG, alpha: 0.85 })
      .stroke({ color: COLOR_IDLE_BORDER, width: 2 })
    this.emojiText.style = EMOJI_IDLE
    this.labelText.style = LABEL_IDLE
  }

  private drawSelected(): void {
    // 本体を少し拡張してアクティブ感
    this.bg
      .roundRect(
        -4,
        -6,
        SELECTION_CARD_W + 8,
        SELECTION_CARD_H + 6,
        CARD_RADIUS + 2
      )
      .fill({ color: COLOR_SELECTED_BG })
      .stroke({ color: COLOR_SELECTED_GLOW, width: 3 })

    // 外側の glow リング（alpha は tick() でアニメ）
    this.glowOuter
      .roundRect(
        -9,
        -11,
        SELECTION_CARD_W + 18,
        SELECTION_CARD_H + 14,
        CARD_RADIUS + 5
      )
      .fill({ color: 0x000000, alpha: 0 })
      .stroke({ color: COLOR_SELECTED_GLOW, width: 2, alpha: 0.55 })
    this.glowOuter.alpha = 1

    this.emojiText.style = EMOJI_SELECTED
    this.labelText.style = LABEL_SELECTED
  }

  private drawConfirmed(): void {
    this.bg
      .roundRect(0, 0, SELECTION_CARD_W, SELECTION_CARD_H, CARD_RADIUS)
      .fill({ color: COLOR_CONFIRMED_BG })
      .stroke({ color: 0xe2e8f0, width: 2 })
    this.emojiText.style = EMOJI_CONFIRMED
    this.labelText.style = LABEL_CONFIRMED
    this.keyHintText.visible = false
  }

  private drawHidden(): void {
    this.bg
      .roundRect(0, 0, SELECTION_CARD_W, SELECTION_CARD_H, CARD_RADIUS)
      .fill({ color: COLOR_HIDDEN_BG })
      .stroke({ color: COLOR_HIDDEN_STRIPE, width: 2 })

    // 裏面：斜め格子ストライプ
    this.backPattern.visible = true
    const stripes = new Graphics()
    const step = 12
    for (
      let x = -SELECTION_CARD_H;
      x < SELECTION_CARD_W + SELECTION_CARD_H;
      x += step
    ) {
      stripes
        .moveTo(x, 0)
        .lineTo(x + SELECTION_CARD_H, SELECTION_CARD_H)
        .stroke({ color: COLOR_HIDDEN_STRIPE, width: 1, alpha: 0.5 })
      stripes
        .moveTo(x + SELECTION_CARD_H, 0)
        .lineTo(x, SELECTION_CARD_H)
        .stroke({ color: COLOR_HIDDEN_STRIPE, width: 1, alpha: 0.5 })
    }
    // クリッピング代わり: 裏面パターンをカードと同サイズの矩形マスクで囲う
    const mask = new Graphics()
      .roundRect(0, 0, SELECTION_CARD_W, SELECTION_CARD_H, CARD_RADIUS)
      .fill({ color: 0xffffff })
    stripes.mask = mask
    this.backPattern.addChild(mask)
    this.backPattern.addChild(stripes)

    // 中央の「?」
    const q = new Text({ text: '?', style: QUESTION_STYLE })
    q.anchor.set(0.5)
    q.position.set(SELECTION_CARD_W / 2, SELECTION_CARD_H / 2)
    this.backPattern.addChild(q)

    this.emojiText.visible = false
    this.labelText.visible = false
    this.keyHintText.visible = false
  }

  override destroy(options?: DestroyOptions): void {
    super.destroy(options ?? { children: true })
  }
}
