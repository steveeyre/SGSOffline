import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/**
 * 读取对局页样式的完整层叠内容：`src/pages/GamePage.css` 只是入口清单，
 * 按其中 `@import` 的声明顺序把 `src/pages/game/game-page/*.css` 展开后再交给选择器断言。
 */
export function readGamePageCss(): string {
    const entry = join(process.cwd(), 'src', 'pages', 'GamePage.css')
    const text = readFileSync(entry, 'utf8')
    return text.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_match, spec: string) => {
        return readFileSync(resolve(dirname(entry), spec), 'utf8')
    })
}