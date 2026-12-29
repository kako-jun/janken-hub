# DESIGN.md

Janken Hub — Design System (PixiJS 版)

> Tailwind 時代のカラー語彙はそのままに、PixiJS の `Graphics` / `Text` で
> 再構築している。本ドキュメントは「PixiJS で UI を組み立てるエージェント
> が参照する仕様書」を意図して、Tailwind クラスではなく **hex 値と
> PixiJS のスタイル指定** に揃えてある。

## 1. ビジュアルテーマ

賑やかなアーケードゲーム調。背景は青→紫のグラデで埋め、白いカードが影付きで
浮かぶ。絵文字を大胆に使い、テキストを読まなくても「グー / チョキ / パー」が
わかる UI。雰囲気はモバイルゲームのロビーや、お祭りの一画にあるアミューズメント。

インスピレーション: モバイルゲームのロビー、アーケード筐体、パーティゲーム。

## 2. カラーパレット

定数は `src/game/constants.ts` に集約。

| 役割           | 定数              | Hex        | 用途       |
| -------------- | ----------------- | ---------- | ---------- |
| 背景（上半分） | `BG_COLOR_TOP`    | `0x3b82f6` | blue-500   |
| 背景（下半分） | `BG_COLOR_BOTTOM` | `0x9333ea` | purple-600 |
| カード地       | `CARD_COLOR`      | `0xffffff` | 白カード   |
| 主テキスト     | `TEXT_PRIMARY`    | `0x1f2937` | gray-800   |
| 補助テキスト   | `TEXT_SECONDARY`  | `0x4b5563` | gray-600   |
| 勝利           | `COLOR_WIN`       | `0x22c55e` | green-500  |
| 敗北           | `COLOR_LOSE`      | `0xef4444` | red-500    |
| 引き分け       | `COLOR_DRAW`      | `0xeab308` | yellow-500 |

ダーク版なし、ライト版のみ。PixiJS の Graphics で塗りを当てる場合は
`.fill({ color: BG_COLOR_TOP })` のように 16 進整数で渡す。

### グラデ背景の描き方

シーン側で 2 枚の矩形 (上半分 / 下半分) を `Graphics().rect(...).fill()` で
描いて重ねる近似でよい。本物のグラデが必要になったら Mesh + Shader だが、
現状の DESIGN コンセプト的に 2 色矩形で十分。

## 3. タイポグラフィ

### フォント

| 用途   | family                                        |
| ------ | --------------------------------------------- |
| 既定   | `'Inter, system-ui, sans-serif'`              |
| 絵文字 | `'sans-serif'`（system emoji フォールバック） |

### サイズ

| 要素           | fontSize | weight | 備考                               |
| -------------- | -------- | ------ | ---------------------------------- |
| 大タイトル     | 72       | bold   | TitleScene の「JankenHub」         |
| 見出し         | 36       | bold   | RuleSelect の「ルールを選ぶ」      |
| カードタイトル | 22       | bold   | ルール名                           |
| 補助テキスト   | 16       | normal | カードの説明文                     |
| ヒント         | 22-28    | bold   | 「PRESS SPACE / TAP TO START」など |
| 絵文字         | 40+      | n/a    | カードアイコン                     |

PixiJS の Text は `new Text({ text, style })` で組む。anchor は `0.5`
（中央寄せ）か `0.5, 0`（上端 + 横中央）が基本。

## 4. コンポーネントスタイル

### ルールカード（白カード）

```
Graphics
  .roundRect(0, 0, CARD_W, CARD_H, 12)
  .fill({ color: 0xffffff })
```

- 角丸: 12px
- サイズ: 320 × 180（RuleSelectScene 既定）
- シャドウ近似: `Graphics.roundRect(4, 6, w, h, 12).fill({ color: 0x000000, alpha: 0.25 })`
  を本体の **裏側** に重ねる（PixiJS にネイティブの box-shadow は無い）

### ハンドボタン（SelectionCard）

手・方向・ルール選択など「何かを選ぶ」操作はすべて `SelectionCard` コンポーネントで統一する。
バラトロ風トランプカード型 UI。`src/game/SelectionCard.ts` 参照。

#### サイズ

| 定数               | 値    |
| ------------------ | ----- |
| `SELECTION_CARD_W` | 90px  |
| `SELECTION_CARD_H` | 120px |
| `CARD_RADIUS`      | 10px  |

#### 4 状態

| 状態        | 外観                      | 用途           |
| ----------- | ------------------------- | -------------- |
| `idle`      | 深い紺 + インディゴ枠     | 未選択         |
| `selected`  | 金枠 + 浮遊アニメ（明滅） | 選択済・未確定 |
| `confirmed` | 白カード（表向き）        | 締め切り後     |
| `hidden`    | 裏面格子パターン + ?      | NPC 未公開     |

#### カラー（SelectionCard 専用）

| 役割              | Hex                      |
| ----------------- | ------------------------ |
| idle 背景         | `0x1e1b4b`（深紺）       |
| idle 枠           | `0x4338ca`（インディゴ） |
| selected 背景     | `0x1c3052`               |
| selected 枠・glow | `0xfbbf24`（バラトロ金） |
| confirmed 背景    | `0xffffff`               |
| 裏面ストライプ    | `0x312e81`               |

#### バラトロ風デジタルノイズ横線オーバーレイ

全カードに一括適用。個別アセットではなく `SelectionCard.build()` 内で Graphics を生成。

- 3px ステップで 1px の黒横線、`alpha=0.10`
- rounded rect マスクでカード形状にクリップ
- 状態別 alpha: idle/selected=1.0、confirmed=0.35、hidden=0.0

#### アニメ

- `selected` 状態: `tick(deltaMs)` を毎フレーム呼ぶことで金枠明滅 + 上下浮遊（±2.5px）
- `idle` → `selected`: ユーザー選択時。同じグループの他カードは `idle` に戻す

#### API

```ts
const card = new SelectionCard({ emoji: '✊', label: 'グー', keyHint: '[1]' })
// PNG が用意された手は imageKey を渡すと Sprite 表示になる (Issue #24)
const spriteCard = new SelectionCard({
  emoji: '✊',
  label: 'グー',
  keyHint: '[1]',
  imageKey: 'rock',
})
card.setState('idle' | 'selected' | 'confirmed' | 'hidden')
card.tick(deltaMs) // selected アニメのため毎フレーム呼ぶ
card.getState() // 現在状態の読み出し
card.getImageKey() // 渡された imageKey (未指定なら undefined)
card.isSpriteShown() // Sprite 表示中かどうか (フォールバック中は false)
```

#### RuleSelectScene のルールカード

320×180 の大カードは SelectionCard とは別 Graphics だが、選択中に同じ金枠（`0xfbbf24`, 3px）を適用して統一感を出す。キーヒント `[1]`〜`[4]` を左上に表示。矢印キー移動・Enter 確定対応。

### 結果表示

| 結果 | テキスト色              | サイズ |
| ---- | ----------------------- | ------ |
| WIN  | `COLOR_WIN` (0x22c55e)  | 48-72  |
| LOSE | `COLOR_LOSE` (0xef4444) | 48-72  |
| DRAW | `COLOR_DRAW` (0xeab308) | 48-72  |

### スコア

白カードに `TEXT_PRIMARY` で player 名と数字。
中央に「VS」を `TEXT_SECONDARY` で添える。

## 5. レイアウト

ステージは固定 `STAGE_WIDTH = 800 / STAGE_HEIGHT = 600` (4:3)。
`src/main.ts` の `renderer.resize()` と `stage.scale` で viewport に合わせる。
CSS は canvas のサイズを指定せず、ブラウザの bitmap 拡大によるぼけを避ける。

### グリッド

- ルール選択: 2 × 2 グリッド
- カード間 gap: 32px
- 中央配置: `(STAGE - gridSize) / 2`

### 余白

| 用途               | 値      |
| ------------------ | ------- |
| 画面端から         | 32px    |
| カード間           | 32px    |
| カード内パディング | 16-24px |

## 6. 奥行きと階層

PixiJS は z-index ではなく `addChild` の順序で奥行きを表現する。

- 背景 Graphics（青/紫 2 枚）→ 最初に addChild
- カード（影 → 本体 → アイコン → テキスト）の順に重ねる
- 効果テキスト（FLASH / 勝敗アニメ）は最後に addChild

シャドウは Graphics の半透明矩形をオフセットして敷く。
モーダルや重ね合わせは現状なし（必要になったら `app.stage` の最後尾に
覆い隠す Graphics を追加する）。

## 7. インタラクション

### スケール変化（カード）

| 状態  | scale |
| ----- | ----- |
| 既定  | 1.0   |
| hover | 1.05  |
| 押下  | 0.95  |

`card.on('pointerover' / 'pointerdown' / 'pointerup' / 'pointerout' /
'pointerupoutside')` でハンドリング。`scale.set(...)` で変化させる。
モバイルは hover を持たないので `pointerdown` → `pointerup` の 0.95 →
1.0 だけが効く（pointerover が同時に発火する WebKit/Chromium 実装も
あるので、不要な拡大が残らないよう `pointerout` で必ず 1.0 へ戻す）。

### 入力エッジ検出

タイトル等の「押しっぱなしですり抜ける」現象を防ぐため、
`InputEdgeDetector` を経由して **状態遷移直後にもう一度離してから押す**
ことを要求する。`triggerOnce()` / `setPressed(true|false)` / `disarm()`
の 3 API のみ。

## 8. レスポンシブ挙動

ステージの論理サイズは固定し、renderer resize で実 canvas サイズを viewport
に合わせる方針。

- スマホ縦持ち: 横幅にフィット、上下にレターボックス
- スマホ横持ち: 縦にフィット、左右にレターボックス
- デスクトップ: viewport に収まる最大サイズで表示

タッチターゲットは絵文字 + カード全面が反応するので、320 × 180px
（拡大時）= スマホ実機でも 100 × 60px 以上は確保される。

## 9. やる / やらない

### やる

- 青→紫グラデ背景は全シーン共通
- 白カード + 影で要素を浮かせる
- 絵文字を大きく使う（fontSize 40+）
- カードは hover/press でスケール変化
- 勝敗カラーは緑/赤/黄の 3 色だけ
- ステージ固定 + renderer resize でレスポンシブ

### やらない

- ダーク版を作る
- 凝った遷移アニメ（scale/alpha 以外を増やす）
- ボーダー線（影で表現する）
- カスタムフォントの読み込み（system font で十分）
- z-index 制御（PixiJS では addChild 順）

## 10. エージェント向けクイックリファレンス

```ts
// 16 進カラー
BG_COLOR_TOP = 0x3b82f6 // blue-500
BG_COLOR_BOTTOM = 0x9333ea // purple-600
CARD_COLOR = 0xffffff
TEXT_PRIMARY = 0x1f2937
TEXT_SECONDARY = 0x4b5563
COLOR_WIN = 0x22c55e
COLOR_LOSE = 0xef4444
COLOR_DRAW = 0xeab308

// ステージ
STAGE_WIDTH = 800
STAGE_HEIGHT = 600

// 典型スタイル
const TITLE_STYLE = {
  fill: 0xffffff,
  fontSize: 72,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold',
}
const HINT_STYLE = {
  fill: 0xffffff,
  fontSize: 24,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold',
}
const CARD_STYLE = {
  fill: TEXT_PRIMARY,
  fontSize: 22,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontWeight: 'bold',
}
```

## 11. アーキテクチャ

### シーン基底クラス

| クラス              | 役割                                                       |
| ------------------- | ---------------------------------------------------------- |
| `Scene`             | 全シーン共通基底（enter/update/exit）                      |
| `RpsBaseScene<T>`   | じゃんけん系共通基底（countdown→reveal→flash→matchEnd SM） |
| `ClassicRpsScene`   | 3手じゃんけん（`RpsBaseScene<Hand>` 継承）                 |
| `IdoJankenScene`    | 井戸じゃんけん（`RpsBaseScene<IdoHand>` 継承）             |
| `AchiMuiteHoiScene` | あっちむいてホイ（独自 state machine）                     |
| `RuleSelectScene`   | ルール選択画面                                             |

### RpsBaseScene の共通 state machine

```
countdown → reveal → flash → countdown ... → matchEnd
    ↓（未選択）
 forfeit（即負け、p2++、FORFEIT_HOLD_MS=1200ms）
    ↓
 countdown（次ラウンド）or matchEnd（先取達成）
```

- 未選択のまま締め切り = `forfeit` フェーズに遷移し即 p2 スコア加算（救済ランダムなし）
- `forfeit` は独立フェーズ（`reveal` とは別）。`tickReveal` との並走なし
- `BEST_OF_WINS = 2`（先取 2 勝）

### 戦績永続化（stats.ts）

`src/game/stats.ts` が LocalStorage に戦績を永続化する。

```ts
interface RoundStats {
  win: number
  lose: number
  draw: number
}
type AllStats = Partial<Record<GameRuleType, RoundStats>>
```

- **DI 設計**: `StatsStorage` インターフェース（`getItem/setItem`）を引数に受け、デフォルト `localStorage`
- テスト時はインメモリ実装を差し込む（`localStorage` 不要）
- `saveAll` の quota exceeded は silent ignore（クラッシュよりゲーム継続を優先）
- `RULE_LABEL: Record<GameRuleType, string>` は `constants.ts` で一元定義し、`ResultScene` / `TitleScene` 双方が import する

#### ResultScene での表示

`enter()` で `recordResult()` を呼び出し（コンストラクタでは呼ばない）、前後の勝率変化を表示する。

```
【Classic RPS】
3勝 1敗 0分  全4戦
勝率: 66.7% → 75.0% (+8.3%)
```

初戦は `(初戦)` 表示（`beforeRate === null && afterRate !== null` の条件で判定）。

#### TitleScene での表示

`getAllStats()` で全ルールの累計を取得し、記録があるルールのみ勝率テーブルとして表示する。

| 勝率   | 色                 |
| ------ | ------------------ |
| ≥ 60%  | `COLOR_WIN`（緑）  |
| ≤ 40%  | `COLOR_LOSE`（赤） |
| その他 | `COLOR_DRAW`（黄） |

### SE（se.ts）

`src/game/se.ts` が Web Audio API オシレータで効果音を生成する。外部ファイル不要。

| 関数             | 音                        | 用途       |
| ---------------- | ------------------------- | ---------- |
| `playSe('win')`  | C5→G5 上昇2音（sine）     | 勝利       |
| `playSe('lose')` | E4→A3 下降2音（sawtooth） | 敗北       |
| `playSe('draw')` | A4 単音（triangle）       | 引き分け   |
| `playClick()`    | 880Hz 短音（square）      | カード選択 |

- `AudioContext` はユーザー操作後に遅延初期化（ブラウザポリシー対応）
- suspended 状態は `resume().then(play)` でチェーン発音（`void resume()` の競合を防止）
- `OscillatorNode.onended` で `gain.disconnect()` を呼び GC を促進

### アセット戦略

絵文字（Text）から PNG Sprite へ段階的に差し替える（Issue #24）。

#### Phase 1: PNG 配置構成・ファイル名規則

- 配置先: `public/assets/hands/`（Vite の `public/` はルート配信のため、公開パスは `/assets/hands/<key>.png`）
- ファイル名規則: **`<key>.png`**（小文字英字のみ、1 手 = 1 ファイル）
- キー一覧（`src/game/assets.ts` の `HAND_IMAGE_KEYS` / `HAND_ASSETS` が正本）:

  | key        | 対応する絵文字・手 | 使うルール                                                    |
  | ---------- | ------------------ | ------------------------------------------------------------- |
  | `rock`     | ✊ グー            | classic_rps / ido_janken / あっちむいてホイ（じゃんけん段階） |
  | `scissors` | ✌️ チョキ          | 同上                                                          |
  | `paper`    | ✋ パー            | 同上                                                          |
  | `well`     | 🕳️ 井戸            | ido_janken                                                    |
  | `up`       | 👆 上              | achi_muite_hoi（方向段階）                                    |
  | `down`     | 👇 下              | achi_muite_hoi（方向段階）                                    |
  | `left`     | 👈 左              | achi_muite_hoi（方向段階）                                    |
  | `right`    | 👉 右              | achi_muite_hoi（方向段階）                                    |

- `rock` / `scissors` / `paper` はルール間で **共用** する（ルールごとの複製ファイルは置かない）
- 画像仕様: 透過 PNG、正方形、推奨 112×112px 以上（表示は最大 56×56px、`SELECTION_CARD_SPRITE_SIZE`。実際の表示サイズは状態連動で idle=44px / selected・confirmed=50px（`SELECTION_CARD_SPRITE_SIZE_IDLE` / `SELECTION_CARD_SPRITE_SIZE_ACTIVE`）、絵文字 Text の fontSize と同一。2 倍解像度で用意する）
- 実 PNG が未配置の間は `public/assets/hands/.gitkeep` でディレクトリだけを保持する

#### Phase 2: 表示経路

- `SelectionCard` に `imageKey?: string` prop を追加済み。`emoji` prop はフォールバック用に維持する
- `imageKey` が `src/game/assets.ts` に登録済みのキーで、かつ `preloadHandAssets()` で読み込み済み（Assets キャッシュ済み）なら Sprite で表示し、絵文字 Text は隠す
- `imageKey` 未指定・未登録・未読込なら従来の絵文字 Text にフォールバックする（未読込のまま Texture を生成すると画像のない Sprite が絵文字を隠すため、`getHandTexture()` はキャッシュ済み Texture だけを返す）
- 状態との関係: `hidden` では Sprite・絵文字とも隠し裏面を見せる。それ以外の状態では Sprite 表示を維持する。Sprite サイズも絵文字と同様に状態で変わる（idle=44px / selected・confirmed=50px）
- 事前読み込み: シーン側が `imageKey` を使い始める前に `preloadHandAssets()`（PixiJS Assets API）を呼ぶ想定

- 青→紫: エネルギー、遊び、競技性
- 白カード: 明瞭さ、フォーカス、清潔なゲーム盤
- 緑: 勝利、達成、祝祭
- 赤: 敗北、再挑戦
- 黄: 引き分け、緊張、未決
