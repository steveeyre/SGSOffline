/**
 * 生成 checks/engine/_variant-text-data.ts（变体技能与基技能的文本差异对账快照）。
 *
 * 适用时机：新增/修改界版、竞版、谋版技能的描述，或改动基技能描述之后。
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_variant-text-gen.ts
 * 生成后跑 `npm run check -- variant` 确认对账一致。
 */
import { writeFileSync } from 'node:fs'
import { GENERALS, GRANTED_SKILL_DEFS, skillBaseId } from '../../src/engine/generals'
import { classifyVerdict, hashDesc } from './_variant-text-util'

const defs = new Map<string, { general: string; description: string }[]>()
for (const g of GENERALS) {
    for (const s of g.skills) {
        const list = defs.get(s.id) ?? []
        list.push({ general: g.id, description: s.description })
        defs.set(s.id, list)
    }
}
for (const s of GRANTED_SKILL_DEFS) {
    if (!defs.has(s.id)) defs.set(s.id, [{ general: '<granted>', description: s.description }])
}

const rows: { id: string; base: string; verdict: string; baseHash: string; textHash: string }[] = []
for (const [id, list] of defs) {
    if (!/_jie_|_jing_/.test(id)) continue
    const base = skillBaseId(id)
    if (base === id || !defs.has(base)) continue
    const variantText = list[0].description
    const baseText = defs.get(base)![0].description
    if (variantText === baseText) continue
    rows.push({
        id, base,
        verdict: classifyVerdict(baseText, variantText),
        baseHash: hashDesc(baseText),
        textHash: hashDesc(variantText),
    })
}
rows.sort((a, b) => a.id.localeCompare(b.id))

const body = rows
    .map(r => `    { id: '${r.id}', base: '${r.base}', verdict: '${r.verdict}', baseHash: '${r.baseHash}', textHash: '${r.textHash}' },`)
    .join('\n')

const out = `/**
 * 变体技能（\`<武将>_jie_<技能>\` / \`_jing_\`）与基技能文本差异的对账快照。
 *
 * 由 checks/engine/_variant-text-gen.ts 生成，_variant-check.ts 用它对账：
 * 变体或基技能的描述一旦改动而没重新生成，检查会失败——每一处差异都必须显式确认。
 *
 * verdict 的含义见 _variant-text-util.ts 的 classifyVerdict（number / wording / rewrite）。
 */
export interface VariantTextDiff {
    /** 变体技能 id（中缀形态） */
    id: string
    /** 归一后的基技能 id */
    base: string
    verdict: 'number' | 'wording' | 'rewrite'
    /** 基技能描述的短哈希 */
    baseHash: string
    /** 变体技能描述的短哈希 */
    textHash: string
}

export const VARIANT_TEXT_DIFFS: readonly VariantTextDiff[] = [
${body}
]
`
writeFileSync('checks/engine/_variant-text-data.ts', out, 'utf8')
console.log(`变体文本差异 ${rows.length} 条，已写入 checks/engine/_variant-text-data.ts`)
