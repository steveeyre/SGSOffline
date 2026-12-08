/**
 * 技能包注册清单检查。
 *
 * 每个技能包在自己的文件里往 skill-registry 登记，注册发生在模块求值时；
 * 漏加载不会报错，症状只是「这名武将永远白板」。这里把三件事写成断言：
 *  1. 目录里每个 `*-skills.ts` / `*-kuangao.ts` 都列在 `skill-packages.ts` 里；
 *  2. 清单里的每一项都对应真实文件，且没有重复；
 *  3. 清单里的每个包都被 `game-actions/index.ts` 的 import 表引用；
 *  4. 包导出的 `init*Skills` 都在 `registerSkillPackages` 里以 `deps` 调用，
 *     入口不再自己拼回调对象（否则回调会散回 index，清单形同虚设）。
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
const listed = [...manifestText.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1])
const indexText = readFileSync(join(dir, 'index.ts'), 'utf8')

const missing = entries.filter((n) => !listed.includes(n))
check('目录里的技能包都登记在清单里', missing.length === 0, missing.join(', '))
check('清单没有重复项', new Set(listed).size === listed.length)
const orphans = listed.filter((n) => !entries.includes(n))
check('清单里的技能包都有对应文件', orphans.length === 0, orphans.join(', '))
const unreferenced = listed.filter((n) => !indexText.includes(`'./${n}'`))
check('清单里的包都被入口引用', unreferenced.length === 0, unreferenced.join(', '))
check('清单非空', listed.length > 0, listed.length)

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

// ── P2：技能包只由 loader / index 侧载，且每个包都能被加载到 ──

const loaderText = (() => {
    try {
        return readFileSync(join(dir, 'skill-packs-load.ts'), 'utf8')
    } catch {
        return ''
    }
})()

const allowedLoaders = new Set(['engine/game-actions/index.ts', 'engine/game-actions/skill-packs-load.ts'])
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
check('技能包只由 loader 与 index 侧载',
    strayLoaders.length === 0,
    `${strayLoaders.join('；')} → 请改为 import './skill-packs-load'`)

// loader 声明的每个包都要有文件；反过来，清单里的每个包都要能被 loader / index / skill-packages 之一加载到
const loaderTargets = [...loaderText.matchAll(/'\.\/([a-z0-9-]+)'/g)].map((m) => m[1])
const loaderMissing = loaderTargets.filter((n) => !entries.includes(n))
check('loader 里的技能包都有对应文件', loaderMissing.length === 0, loaderMissing.join(', '))
const loadable = new Set([
    ...loaderTargets,
    ...[...indexText.matchAll(/'\.\/([a-z0-9-]+)'/g)].map((m) => m[1]),
    ...[...manifestText.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]),
])
const unreachable = entries.filter((n) => !loadable.has(n))
check('每个技能包都能被加载到（loader / index / skill-packages）',
    unreachable.length === 0, unreachable.join(', '))

finishChecks('技能包注册')
