/**
 * 操作坞注册表检查：`pages/game/dock/respond/` 下的响应块与注册表必须自洽。
 *
 * 背景：这些响应块原来是 `GamePage.tsx` 里 2,254 行并列 JSX，兜底块（出牌/放弃）靠**手写清单**
 * 排除掉所有专属类型。新增一个专属块却忘了补清单，就会出现两层按钮同时亮——这种错
 * 类型系统看不出来、构建也通过，只有玩到那个技能才暴露。拆成注册表后，把这条约束写成检查：
 *
 * 1. 每个块（除兜底块）守卫里声明的 `ResponseType.X`，必须登记进 `handled-types.ts`；
 * 2. 同一个 `ResponseType` 被多个块认领，必须出现在下面的多块白名单里（同类型按技能二次分流）；
 * 3. `index.ts` 的导入与 `RESPOND_BLOCKS` 数组必须一一对应（漏登记 = 块永远不渲染）。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const dir = join(process.cwd(), 'src/pages/game/dock/respond')
const fallbackFile = 'respond-fallback.tsx'

/** 同类型多块的合法情形：按 `skillId` 二次分流 */
const MULTI_BLOCK_TYPES = new Set([
    'SKILL_PICK_CARD',
])

const files = readdirSync(dir).filter((f) => f.endsWith('.tsx'))
const handledText = readFileSync(join(dir, 'handled-types.ts'), 'utf8')
const handled = new Set([...handledText.matchAll(/ResponseType\.(\w+),/g)].map((m) => m[1]))

const claimed = new Map<string, string[]>()
for (const file of files) {
    if (file === fallbackFile) continue
    const text = readFileSync(join(dir, file), 'utf8')
    // 守卫必须从导出组件函数里找起：块文件顶部可能有带 return 的小工具函数，
    // 直接从全文件第一个 return 截断会把组件的 ResponseType 守卫整段漏掉。
    // 去掉注释后再找首个 return：注释里写「提前 return」或工具函数里的 return 都不能截断组件守卫。
    const stripped = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
    const fnStart = stripped.indexOf('export function')
    const guardEnd = stripped.indexOf('return', fnStart < 0 ? 0 : fnStart)
    const guard = guardEnd < 0 ? stripped : stripped.slice(0, guardEnd)
    const types = new Set([...guard.matchAll(/ResponseType\.(\w+)/g)].map((m) => m[1]))
    for (const type of types) {
        const list = claimed.get(type) ?? []
        list.push(file)
        claimed.set(type, list)
    }
}

const unhandled = [...claimed.keys()].filter((t) => !handled.has(t))
check(
    '响应块声明的类型都登记进 handled-types',
    unhandled.length === 0,
    `未登记：${unhandled.join(', ')}（新增块后要补 handled-types.ts，否则兜底块会重复渲染）`
)

const duplicated = [...claimed].filter(([type, list]) => list.length > 1 && !MULTI_BLOCK_TYPES.has(type))
check(
    '同一询问类型只有一个块认领',
    duplicated.length === 0,
    duplicated.map(([type, list]) => `${type}: ${list.join(' / ')}`).join('；')
)

/** 不属于操作坞响应块、由血战面板自己处理的类型 */
const NON_RESPOND_BLOCK_HANDLED = new Set(['BLOODY_REPLACE_GENERAL', 'BLOODY_KEEP_HAND'])
const unclaimed = [...handled].filter((t) => !claimed.has(t) && !NON_RESPOND_BLOCK_HANDLED.has(t))
check(
    'handled-types 里的每个类型都有响应块认领',
    unclaimed.length === 0,
    `无块认领：${unclaimed.join(', ')}（从块守卫里删掉类型会让兜底块也跳过它，界面直接空白）`
)

// index.ts：导入数、数组元素数、文件数三者对齐
const indexText = readFileSync(join(dir, 'index.ts'), 'utf8')
const imported = [...indexText.matchAll(/from '\.\/([\w-]+)'/g)].map((m) => m[1])
const registered = [...indexText.matchAll(/^\s{4}(\w+),/gm)].map((m) => m[1])
check(
    'index.ts 的导入与登记一一对应',
    imported.length === registered.length,
    `导入 ${imported.length} 条、登记 ${registered.length} 条`
)
check(
    '每个块文件都在注册表里',
    files.filter((f) => f !== 'index.ts' && !imported.includes(f.replace(/\.tsx$/, ''))).length === 0,
    `未登记：${files.filter((f) => f !== 'index.ts' && !imported.includes(f.replace(/\.tsx$/, ''))).join(', ')}`
)

finishChecks('操作坞响应块注册表')
