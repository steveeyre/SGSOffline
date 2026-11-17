/**
 * 武将流派表的一致性检查。
 *
 * 分类是引擎、AI 与界面共用的口径，写在 general-archetypes.ts 里。这里防止两类漂移：
 * 一是表里出现 generals.ts 已经没有的 id（改名/删除后残留），
 * 二是同一名武将出现在两个流派里（重复会导致「按流派找武将」结果不稳定）。
 */
import { check, finishChecks } from '../harness'
import { GENERALS } from '../../src/engine/generals'
import {
    ARCHETYPE_CATEGORIES,
    archetypeOf,
    GENERAL_ARCHETYPE_LIST,
    generalsOfArchetype,
} from '../../src/engine/general-archetypes'

/** 设计稿给出的分档人数，改分类时同步改这里 */
const EXPECTED: Record<string, number> = {
    特殊: 2,
    辅助: 44,
    牌差: 59,
    菜刀: 46,
    直伤: 29,
    控制: 37,
    防御: 23,
    回复: 8,
}

const generalIds = new Set(GENERALS.map((g) => g.id))
const ids = GENERAL_ARCHETYPE_LIST.map(([id]) => id)

check('流派表条数 248', GENERAL_ARCHETYPE_LIST.length === 248, GENERAL_ARCHETYPE_LIST.length)
check('武将 id 不重复', new Set(ids).size === ids.length)

const unknown = ids.filter((id) => !generalIds.has(id))
check('流派表里的 id 都存在于 generals.ts', unknown.length === 0, unknown)

const badCategory = GENERAL_ARCHETYPE_LIST.filter(([, cat]) => !(cat in EXPECTED))
check('大类都在约定范围内', badCategory.length === 0, badCategory)

const badSub = GENERAL_ARCHETYPE_LIST.filter(([, cat, sub]) => {
    const declared = ARCHETYPE_CATEGORIES.find((c) => c.category === cat)
    return !declared || (sub !== '' && !declared.subs.includes(sub))
})
check('子流派都在 ARCHETYPE_CATEGORIES 中声明', badSub.length === 0, badSub)

for (const { category } of ARCHETYPE_CATEGORIES) {
    const got = generalsOfArchetype(category).length
    check(`${category} 人数 = ${EXPECTED[category]}`, got === EXPECTED[category], got)
}

check(
    'archetypeOf 与列表一致',
    ids.every((id) => archetypeOf(id) !== undefined),
)

const uncovered = [...generalIds].filter((id) => archetypeOf(id) === undefined)
console.log(`\n未纳入乱斗版分类的武将：${uncovered.length} 名（如需归类，在对应流派下补一行）`)

finishChecks('武将流派检查')
