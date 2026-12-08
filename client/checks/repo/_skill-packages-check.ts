/**
 * 技能包注册检查。
 *
 * 每个技能包在自己的文件里往 skill-registry 登记，注册发生在模块求值时；
 * 漏加载不会报错，症状只是「这名武将永远白板」。这里把四件事写成断言：
 *  1. 目录里每个 `*-skills.ts` / `*-kuangao.ts` 都出现在 `skill-packs-load.ts`（唯一副作用加载点）里；
 *  2. loader 里每一项都对应真实文件，且没有重复；
 *  3. 除 loader 之外没有任何文件侧载技能包，`index.ts` 也不再直接侧载；
 *  4. 包导出的 `init*Skills` 都在 `registerSkillPackages` 里以 `deps` 调用，
 *     入口不再自己拼回调对象（否则回调会散回 index）。
 *
 * `skill-packages.ts` 里的名字数组（原 `SKILL_PACKAGES`）已删除：它没有消费者，
 * 只是与 loader 平行维护的第二份清单，漏登会静默通过（2026-12-09 实测 `brawl43-skills` 就是这种）。
 *
 * 只读源码文本、不 import 清单：技能包之间有求值顺序依赖，
 * 让检查去加载它们会把响应表提前求值。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const dir = join(process.cwd(), 'src', 'engine', 'game-actions')
const entries = readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && /-skills\.ts$|-kuangao\.ts$/.test(f) && f !== 'skill-packages.ts')
    .map((f) => f.slice(0, -3))

const manifestText = readFileSync(join(dir, 'skill-packages.ts'), 'utf8')
const indexText = readFileSync(join(dir, 'index.ts'), 'utf8')

// 唯一加载清单：skill-packs-load.ts（index.ts 不再直接副作用 import 任何技能包）
const loaderText = (() => {
    try {
        return readFileSync(join(dir, 'skill-packs-load.ts'), 'utf8')
    } catch {
        return ''
    }
})()
// 需要引擎回调的包导出 init*Skills(deps)，由 registerSkillPackages 统一调用
const initExporters = readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .flatMap((f) => {
        const src = readFileSync(join(dir, f), 'utf8')
        return [...src.matchAll(/export function (init[A-Za-z0-9]*Skills)\(/g)].map((m) => m[1])
    })
const body = manifestText.slice(
    manifestText.indexOf('export function registerSkillPackages'),
)
const notDispatched = initExporters.filter((n) => !body.includes(`${n}(deps)`))
check('包导出的 init 都由 registerSkillPackages 分发', notDispatched.length === 0, notDispatched.join(', '))
check(
    '入口不再自己拼技能包回调对象',
    !/init[A-Za-z0-9]*Skills\(\{/.test(indexText),
    indexText.match(/init[A-Za-z0-9]*Skills\(\{/)?.[0],
)
check('入口把依赖组装后交给 registerSkillPackages', /registerSkillPackages\(/.test(indexText))

// ── 唯一加载点：技能包只由 skill-packs-load.ts 侧载，且目录里每个包都在那张清单里 ──

const allowedLoaders = new Set(['engine/game-actions/skill-packs-load.ts'])
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = join(d, e.name)
    if (e.isDirectory()) return walk(p)
    return e.name.endsWith('.ts') ? [p] : []
})
const strayLoaders: string[] = []
for (const abs of walk(join(process.cwd(), 'src'))) {
    const rel = abs.replace(process.cwd() + '\\', '').replace(process.cwd() + '/', '').replace(/\\/g, '/')
    const srcAbs = rel.replace(/^src\//, '')
    if (allowedLoaders.has(srcAbs)) continue
    const text = readFileSync(abs, 'utf8')
    const hits = [...text.matchAll(/^import\s+'([^']+)'/gm)]
        .map((m) => m[1])
        .filter((s) => /-skills$|-kuangao$/.test(s))
    if (hits.length > 0) strayLoaders.push(`${rel}: ${hits.length} 行`)
}
check('技能包只由唯一加载点侧载',
    strayLoaders.length === 0,
    `${strayLoaders.join('；')} → 请改为 import './skill-packs-load'`)

// loader 声明的每个包都要有文件；反过来，目录里的每个包都必须在这张唯一清单里
const loaderTargets = [...loaderText.matchAll(/'\.\/([a-z0-9-]+)'/g)]
    .map((m) => m[1])
    .filter((n) => /-skills$|-kuangao$/.test(n))
const loaderMissing = loaderTargets.filter((n) => !entries.includes(n))
check('loader 里的技能包都有对应文件', loaderMissing.length === 0, loaderMissing.join(', '))
const loaderDup = loaderTargets.filter((n, i) => loaderTargets.indexOf(n) !== i)
check('唯一加载清单没有重复项', loaderDup.length === 0, [...new Set(loaderDup)].join(', '))
check('唯一加载清单非空', loaderTargets.length > 0, loaderTargets.length)
const unreachable = entries.filter((n) => !loaderTargets.includes(n))
check('目录里每个技能包都在唯一加载清单里（不必再改 index.ts）',
    unreachable.length === 0, unreachable.join(', '))
check('入口不再直接副作用 import 技能包',
    !/^import '\.\/[a-z0-9-]+(?:-skills|-kuangao)'/m.test(indexText),
    indexText.match(/^import '\.\/[a-z0-9-]+(?:-skills|-kuangao)'/m)?.[0])

finishChecks('技能包注册')
