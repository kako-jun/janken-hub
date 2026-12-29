// assets.ts — 手・方向の PNG Sprite アセット定義 (Issue #24)。
//
// Phase 1: 配置構成とファイル名規則の正本は DESIGN.md「アセット戦略」。
//   配置先: public/assets/hands/<key>.png
//   <key> は下記 HAND_IMAGE_KEYS のいずれか (小文字英字のみ)。
//   rock / scissors / paper は classic_rps・ido_janken・
//   achi_muite_hoi (じゃんけん段階) で共用し、ルールごとの複製は置かない。
//
// Phase 2: SelectionCard は imageKey がここに登録済みのキーなら Sprite、
//   未登録・未指定なら従来の絵文字 Text にフォールバックする。
//   実 PNG の配置は本モジュールの責務外 (パス定義と読み込み経路まで)。

import { Assets, Texture, TextureSource } from 'pixi.js'

/** PNG が用意される手・方向のキー一覧 (Issue #24 の対象絵文字と 1:1) */
export const HAND_IMAGE_KEYS = [
  'rock',
  'scissors',
  'paper',
  'well',
  'up',
  'down',
  'left',
  'right',
] as const

export type HandImageKey = (typeof HAND_IMAGE_KEYS)[number]

/** 公開パス (Vite の public/ はルート配信。base: '/' 前提) */
export const HAND_ASSET_DIR = '/assets/hands'

/** キー → 公開パス。ファイル名規則: `<key>.png` */
export const HAND_ASSETS: Record<HandImageKey, string> = {
  rock: `${HAND_ASSET_DIR}/rock.png`,
  scissors: `${HAND_ASSET_DIR}/scissors.png`,
  paper: `${HAND_ASSET_DIR}/paper.png`,
  well: `${HAND_ASSET_DIR}/well.png`,
  up: `${HAND_ASSET_DIR}/up.png`,
  down: `${HAND_ASSET_DIR}/down.png`,
  left: `${HAND_ASSET_DIR}/left.png`,
  right: `${HAND_ASSET_DIR}/right.png`,
}

export function isHandImageKey(key: string): key is HandImageKey {
  return (HAND_IMAGE_KEYS as readonly string[]).includes(key)
}

/**
 * imageKey から公開パスを引く。
 * 未指定・未登録のキーは undefined (= 絵文字フォールバック)。
 */
export function getHandAssetPath(
  imageKey: string | undefined
): string | undefined {
  if (imageKey === undefined) return undefined
  return isHandImageKey(imageKey) ? HAND_ASSETS[imageKey] : undefined
}

/**
 * imageKey に対応する Texture を返す。
 * 未指定・未登録なら undefined (= 絵文字フォールバック)。
 *
 * 優先順位:
 * 1. preloadHandAssets() で読み込み済みの Assets キャッシュ
 * 2. Texture.from(path) (画像ソースが登録済みの環境)
 * 3. パスを読み込む Image を resource に持つ Texture
 *    (実表示前に preloadHandAssets() を呼ぶのが推奨 — DESIGN.md 参照)
 */
export function getHandTexture(
  imageKey: string | undefined
): Texture | undefined {
  const path = getHandAssetPath(imageKey)
  if (path === undefined) return undefined
  const cached = Assets.get<Texture>(path)
  if (cached !== undefined) return cached
  const fromPath = Texture.from(path)
  if (fromPath !== undefined) return fromPath
  const image = new Image()
  image.src = path
  return new Texture({ source: new TextureSource({ resource: image }) })
}

/**
 * 登録済み PNG を PixiJS Assets API で事前読み込みする。
 * シーン側が imageKey を使い始める前に呼ぶ想定。
 * 個別ファイルが未配置でも、呼び出し元がゲームを継続できるよう
 * 失敗は握りつぶさずそのまま伝播させる (配置漏れに気付けるように)。
 */
export async function preloadHandAssets(
  keys: readonly string[] = HAND_IMAGE_KEYS
): Promise<void> {
  const paths = keys
    .map(key => getHandAssetPath(key))
    .filter((path): path is string => path !== undefined)
  if (paths.length === 0) return
  for (const path of paths) {
    if (Assets.get(path) === undefined) {
      try {
        Assets.add({ alias: path, src: path })
      } catch {
        // 既に登録済みの alias は無視する (二重登録ガード)
      }
    }
  }
  await Assets.load(paths)
}
