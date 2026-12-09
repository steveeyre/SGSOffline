import { Faction, type GeneralDefinition } from 'sgsoffline-shared'
import { getGeneralPool, type GeneralPoolVersion } from '../../src/engine/generals'
import { POSITION_ROLE_BY_ID, POSITION_ROLE_LABEL, hasPositionRoleSource, roleOfGeneral } from '../../src/engine/position-roles'
import { positionScore, type Position } from '../../src/engine/position-score'
import { hasTags } from '../../src/engine/tag-score'

const POSITIONS: Position[] = ['commander', 'flankA', 'flankB']
const POS_LABEL: Record<Position, string> = {
    commander: '主帅',
    flankA: '前锋A',
    flankB: '前锋B',
}

const POOLS: Array<{ version: GeneralPoolVersion; label: string }> = [
    { version: 'classic2013', label: '2013 版' },
    { version: 'balance', label: '平衡版' },
    { version: 'balance_ext', label: '平衡扩展版' },
    { version: 'brawl', label: '乱斗版' },
]

type ScoreSet = Record<Position, number>

function scoresFor(def: GeneralDefinition, faction: Faction): ScoreSet {
    return {
        commander: positionScore(def, 'commander', { faction }).total,
        flankA: positionScore(def, 'flankA', { faction }).total,
        flankB: positionScore(def, 'flankB', { faction }).total,
    }
}

function bestOf(scores: ScoreSet): { position: Position; value: number } {
    return POSITIONS
        .map((position) => ({ position, value: scores[position] }))
        .sort((a, b) => b.value - a.value)[0]
}

function fmt(value: number): string {
    return value.toFixed(1)
}

console.log('# 统率三军武将位置评分')
console.log('')
console.log('> 生成命令：`npm run report:position > ../docs/reports/position-scores.md`')
console.log('> 口径：位置适配分，不含武将基础强度（`scoreGeneral`）、配合（`team`）与对位（`rival`）。')
console.log('> 位置职责：冷主帅=先手限制暖二连；暖 B=暖二连先手爆发；冷 B=承接冷四连；暖主帅=回合外支援。')
console.log('> 数据来源：乱斗池武将按 `generals-tags.xlsx` 十维 + 13 座位权重（分母统一 40）；表外武将按七类定位八维回退，两处不混算。')
console.log('> 冷方先行动前锋 A，暖方先行动前锋 B；两套分数按各自先手/后手职责分别计算。')
console.log('> 分数越高，越适合该位置；同分时按武将名称排序。')
console.log('')

for (const pool of POOLS) {
    const generals = getGeneralPool(pool.version)
    const rows = generals.map((def) => {
        const cold = scoresFor(def, Faction.COOL)
        const warm = scoresFor(def, Faction.WARM)
        const coldBest = bestOf(cold)
        const warmBest = bestOf(warm)
        const bestValue = Math.max(...POSITIONS.map((p) => Math.max(cold[p], warm[p])))
        // 覆盖表只登记偏离/缺项，定位一律走 roleOfGeneral 解析；派生来的标注「派生」，
        // 两者都没有的才叫「未登记」（此时值只能落 card 兜底）。
        const role = roleOfGeneral(def.id)
        const roles = POSITION_ROLE_BY_ID[def.id]
            ? POSITION_ROLE_LABEL[role]
            : hasPositionRoleSource(def.id)
                ? `${POSITION_ROLE_LABEL[role]}（派生）`
                : `未登记（${POSITION_ROLE_LABEL[role]}）`
        return { def, cold, warm, coldBest, warmBest, bestValue, roles }
    }).sort((a, b) => b.bestValue - a.bestValue || a.def.name.localeCompare(b.def.name, 'zh'))

    console.log(`## ${pool.label}（${rows.length} 将）`)
    console.log('')
    console.log('| 武将 | 体力 | 定位 | 冷·主帅 | 冷·前锋A | 冷·前锋B | 暖·主帅 | 暖·前锋A | 暖·前锋B | 最佳位置 |')
    console.log('| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |')
    for (const row of rows) {
        const best = `冷 ${POS_LABEL[row.coldBest.position]} / 暖 ${POS_LABEL[row.warmBest.position]}`
        console.log(`| ${row.def.name} \`${row.def.id}\` | ${row.def.maxHp} | ${row.roles} | ${fmt(row.cold.commander)} | ${fmt(row.cold.flankA)} | ${fmt(row.cold.flankB)} | ${fmt(row.warm.commander)} | ${fmt(row.warm.flankA)} | ${fmt(row.warm.flankB)} | ${best} |`)
    }
    console.log('')
    console.log(`> 本池最高位置分：${rows[0]?.def.name ?? '—'}（${rows[0]?.bestValue.toFixed(1) ?? '—'}）`)
    const tagged = rows.filter((row) => hasTags(row.def.id)).length
    console.log(`> 来源：标签层 ${tagged} 名 / 八维回退 ${rows.length - tagged} 名`)
    console.log('')
}
