// index.html / main.ts の拡大方式の回帰テスト。
//
// Canvas は CSS で拡大せず、main.ts の renderer.resize() と stage.scale で
// viewport に合わせる。CSS 拡大は bitmap がぼける原因になる。

import { describe, it, expect } from 'vitest'
import indexHtml from '../index.html?raw'
import mainSource from './main.ts?raw'

describe('canvas resize policy', () => {
  it('canvas CSS は display のみでサイズ指定しない', () => {
    const match = indexHtml.match(/canvas\s*\{(?<body>[^}]*)\}/)
    expect(match?.groups?.body).toContain('display: block')
    expect(match?.groups?.body).not.toMatch(/\bwidth\s*:/)
    expect(match?.groups?.body).not.toMatch(/\bheight\s*:/)
    expect(match?.groups?.body).not.toMatch(/\bmax-width\s*:/)
    expect(match?.groups?.body).not.toMatch(/\bmax-height\s*:/)
    expect(match?.groups?.body).not.toMatch(/\baspect-ratio\s*:/)
  })

  it('renderer.resize と stage.scale で viewport に合わせる', () => {
    expect(mainSource).toMatch(/renderer\.resize\(displayW,\s*displayH\)/)
    expect(mainSource).toMatch(
      /stage\.scale\.set\(displayW\s*\/\s*STAGE_WIDTH\)/
    )
    expect(mainSource).toMatch(
      /window\.addEventListener\('resize',\s*resizeCanvas\)/
    )
  })
})
