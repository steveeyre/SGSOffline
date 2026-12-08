/**
 * 塔防（TowerDefense）数据层检查（P0）。
 *
 * 只锁"数值与卡表"的静态口径：层的顺序、星级=费用=部署占用、速度与牵制值的推导、
 * 三组权重、术法 9+9 的配对、初始 8 张的组配与种子稳定性。
 * 战斗结算与 S/C 判定在 P1 起由 _checks-td-battle.ts 接管。
 */
import { check, finishChecks } from '../../harness'
import {
    CARD_COST,
    CONTENTION_DOUBLE_CATEGORIES,
    EVENT_CATEGORY_WEIGHTS,
    FEE_PER_ROUND,
    FLAG_DAMAGE,
    FLAG_HP,
    GOLD_BY_BATTLE,
    INITIAL_DEPLOY_VALUE,
    MAX_DEPLOY_VALUE,
    MAX_TACTICS_PER_FLOOR,
    NODE_WEIGHTS,
    NODE_WEIGHT_TOTAL,
    RING_BATTLES,
    SHOP_RINGS,
    TD_POOL_MIN,
    battleKindOfRing,
    contentionOf,
    deployCost,
    generalCost,
    isShopRing,
    speedOf,
    tdDifficultyModifiers,
} from '../../../src/modes/TowerDefense/td-tables'
import {
    TD_BASE_SPELLS,
    TD_SPELLS,
    copyCardInstance,
    createInitialPool,
    makeSkillCard,
    makeTacticCard,
    skillChoices,
    spellsOfFamily,
    tacticChoices,
    upgradedSpellOf,
} from '../../../src/modes/TowerDefense/td-cards'
import { TD_DEPLOY_FLOORS, TD_FLOORS, TD_FLOOR_LABEL } from '../../../src/modes/TowerDefense/td-types'
import type { TdCard } from '../../../src/modes/TowerDefense/td-types'
import type { ArchetypeCategory } from '../../../src/engine/general-archetypes'
import { ARCHETYPE_CATEGORIES } from '../../../src/engine/general-archetypes'
import { getGeneralById } from '../../../src/engine/generals'

const CATEGORIES: ArchetypeCategory[] = ARCHETYPE_CATEGORIES.map(c => c.category)

console.log('[层的顺序]')
{
    check('层序由低到高，帅旗在最后', TD_FLOORS.join(',') === 'lower,middle,upper,flag', TD_FLOORS.join(','))
    check('帅旗不能驻守', !TD_DEPLOY_FLOORS.includes('flag'), TD_DEPLOY_FLOORS.join(','))
    check('三个可部署层都有中文名', TD_DEPLOY_FLOORS.every(f => TD_FLOOR_LABEL[f].length > 0))
    check('每层初始部署值 3、上限 5', INITIAL_DEPLOY_VALUE === 3 && MAX_DEPLOY_VALUE === 5)
}

console.log('[星级、费用与部署占用]')
{
    for (const star of [1, 2, 3] as const) {
        check(`${star} 星武将费用等于星级`, generalCost(star) === star, String(generalCost(star)))
        check(`${star} 星武将部署占用等于星级`, deployCost(star) === star, String(deployCost(star)))
    }
    check('术法 / 战法 / 装备 / 额外手牌费用都是 1',
        CARD_COST.spell === 1 && CARD_COST.tactic === 1 && CARD_COST.equipment === 1 && CARD_COST.extraHand === 1)
    check('技能费用为 2', CARD_COST.skill === 2, String(CARD_COST.skill))
    check('每轮基础费用 3', FEE_PER_ROUND === 3)
}

console.log('[速度]')
{
    let min = 99
    let max = -1
    for (const c of CATEGORIES) {
        for (const star of [1, 2, 3] as const) {
            const v = speedOf(star, c)
            min = Math.min(min, v)
            max = Math.max(max, v)
        }
    }
    check('速度落在 1–7', min >= 1 && max <= 7, `min=${min} max=${max}`)
    check('三星菜刀达到上限 7', speedOf(3, '菜刀') === 7, String(speedOf(3, '菜刀')))
    for (const c of CATEGORIES) {
        const s1 = speedOf(1, c)
        const s2 = speedOf(2, c)
        const s3 = speedOf(3, c)
        check(`${c}：升星必然提速`, s2 > s1 && s3 > s2, `${s1}/${s2}/${s3}`)
    }
    check('同定位同星级的速度唯一（无随机项）', speedOf(2, '辅助') === speedOf(2, '辅助'))
}

console.log('[牵制值]')
{
    for (const c of CATEGORIES) {
        const expect = CONTENTION_DOUBLE_CATEGORIES.includes(c) ? 2 : 1
        check(`${c} 按 ${expect}×星级`, contentionOf(3, c) === 3 * expect, String(contentionOf(3, c)))
    }
    check('特殊类一律 1×', contentionOf(2, '特殊') === 2)
    check('双倍清单恰好是 辅助/控制/防御/回复',
        CONTENTION_DOUBLE_CATEGORIES.join(',') === '辅助,控制,防御,回复',
        CONTENTION_DOUBLE_CATEGORIES.join(','))
}

console.log('[地图与权重]')
{
    check('共 10 环', RING_BATTLES.length === 10, String(RING_BATTLES.length))
    check('第 10 环是首领', battleKindOfRing(10) === 'boss')
    check('精英环是 3 / 6 / 9',
        [3, 6, 9].every(r => battleKindOfRing(r) === 'elite'),
        [3, 6, 9].map(r => battleKindOfRing(r)).join(','))
    check('普通环是 1 / 2 / 4 / 5 / 7 / 8',
        [1, 2, 4, 5, 7, 8].every(r => battleKindOfRing(r) === 'normal'))
    check('商店固定在第 3 / 6 / 10 环',
        SHOP_RINGS.join(',') === '3,6,10' && isShopRing(3) && isShopRing(10) && !isShopRing(2),
        SHOP_RINGS.join(','))
    const shares = {
        event: NODE_WEIGHTS.event / NODE_WEIGHT_TOTAL,
        camp: NODE_WEIGHTS.camp / NODE_WEIGHT_TOTAL,
        chest: NODE_WEIGHTS.chest / NODE_WEIGHT_TOTAL,
    }
    check('非商店节点权重归一后约为 52.8 / 27.8 / 19.4',
        Math.abs(shares.event - 0.5278) < 0.002
        && Math.abs(shares.camp - 0.2778) < 0.002
        && Math.abs(shares.chest - 0.1944) < 0.002,
        `${(shares.event * 100).toFixed(1)}/${(shares.camp * 100).toFixed(1)}/${(shares.chest * 100).toFixed(1)}`)
    const eventTotal = Object.values(EVENT_CATEGORY_WEIGHTS).reduce((a, b) => a + b, 0)
    check('事件六类小类权重和为 100', eventTotal === 100, String(eventTotal))
}

console.log('[帅旗与战法上限]')
{
    check('帅旗耐久 10', FLAG_HP === 10)
    check('漏首领直接打满 10 点（漏首领即输）', FLAG_DAMAGE[3] === 10, String(FLAG_DAMAGE[3]))
    check('精英 / 普通分别为 2 / 1', FLAG_DAMAGE[2] === 2 && FLAG_DAMAGE[1] === 1)
    check('每层最多 3 个战法', MAX_TACTICS_PER_FLOOR === 3)
    check('战斗收入 普通35 / 精英80 / 首领150',
        GOLD_BY_BATTLE.normal === 35 && GOLD_BY_BATTLE.elite === 80 && GOLD_BY_BATTLE.boss === 150)
}

console.log('[术法表]')
{
    check('术法共 18 张', TD_SPELLS.length === 18, String(TD_SPELLS.length))
    check('基础 9 张、进阶 9 张',
        TD_SPELLS.filter(s => s.tier === 'base').length === 9
        && TD_SPELLS.filter(s => s.tier === 'plus').length === 9)
    check('基础表恰好 9 张', TD_BASE_SPELLS.length === 9, String(TD_BASE_SPELLS.length))
    check('所有术法费用为 1', TD_SPELLS.every(s => s.cost === 1), TD_SPELLS.filter(s => s.cost !== 1).map(s => s.name).join(','))
    const families = new Set(TD_SPELLS.map(s => s.family))
    check('9 个术法家族', families.size === 9, String(families.size))
    for (const family of families) {
        const pair = spellsOfFamily(family)
        check(`${family} 基础与进阶各一张且成对`,
            pair.length === 2 && pair.some(s => s.tier === 'base') && pair.some(s => s.tier === 'plus'),
            pair.map(s => s.name).join('/'))
        const base = pair.find(s => s.tier === 'base')!
        const plus = pair.find(s => s.tier === 'plus')!
        check(`${family} 进阶版命名为「${base.name}+」`, plus.name === `${base.name}+`, plus.name)
        check(`${family} 进阶版可由基础版升级得到`, upgradedSpellOf(base)?.name === plus.name)
        check(`${family} 进阶版不改费用`, plus.cost === base.cost)
        check(`${family} 进阶版文本与基础版不同`, plus.text !== base.text)
    }
    check('断桥不再单列（退驻已包含"对敌方降层"）',
        !TD_SPELLS.some(s => s.name.includes('断桥')))
    check('鸣金只能指定己方',
        TD_SPELLS.filter(s => s.family === 'mingjin').every(s => s.target === 'allyUnit'))
    check('没有直接加牵制值的术法（护城河 / 犄角已删）',
        TD_SPELLS.every(s => (s.effect as { type: string }).type !== 'contention'))
}

console.log('[初始卡池]')
{
    const poolPrimary = createInitialPool(4242)
    const counts = poolPrimary.reduce<Record<string, number>>((acc, c) => {
        acc[c.kind] = (acc[c.kind] ?? 0) + 1
        return acc
    }, {})
    check('初始 8 张', poolPrimary.length === 8, String(poolPrimary.length))
    check('3 武将 / 2 术法 / 2 装备 / 1 额外手牌',
        counts.general === 3 && counts.spell === 2 && counts.equipment === 2 && counts.extraHand === 1,
        JSON.stringify(counts))
    check('初始张数等于删卡下限', poolPrimary.length === TD_POOL_MIN, `${poolPrimary.length} vs ${TD_POOL_MIN}`)
    const generalIds = poolPrimary.filter((c): c is Extract<TdCard, { kind: 'general' }> => c.kind === 'general')
        .map(c => c.generalId)
    check('三名初始武将互不相同', new Set(generalIds).size === 3, generalIds.join(','))
    check('初始武将为 1 星、费用与部署占用都是 1',
        poolPrimary.filter(c => c.kind === 'general').every(c => c.cost === 1 && (c as { deploy?: number }).deploy === 1))

    const again = createInitialPool(4242)
    check('同种子得到同一组卡牌名序',
        again.map(c => c.name).join('|') === poolPrimary.map(c => c.name).join('|'),
        again.map(c => c.name).join('|'))
    const other = createInitialPool(5150)
    check('不同种子会换一批（至少一张不同）',
        other.map(c => c.name).join('|') !== poolPrimary.map(c => c.name).join('|'))
}

console.log('[技能卡与宝箱候选]')
{
    const card = makeSkillCard('guojia', 'guojia_tiandu')
    check('技能卡取到技能名、费用 2、卡种 skill',
        card?.kind === 'skill' && card.name === '天妒' && card.cost === CARD_COST.skill,
        `${card?.kind}/${card?.name}/${card?.cost}`)
    check('技能卡带上技能原文与原属武将',
        card?.text === getGeneralById('guojia')?.skills.find(s => s.id === 'guojia_tiandu')?.description
        && card?.generalId === 'guojia',
        card?.text ?? '')
    check('未知技能返回 null', makeSkillCard('guojia', 'no_such_skill') === null)
    check('未知武将返回 null', makeSkillCard('no_such_general', 'guojia_tiandu') === null)

    const choices = skillChoices()
    check('候选表非空', choices.length > 0, String(choices.length))
    check('候选按 skillId 去重', new Set(choices.map(c => c.skillId)).size === choices.length,
        `${choices.length}`)
    check('每条候选都能构出技能卡', choices.every(c => makeSkillCard(c.generalId, c.skillId) !== null))
    check('技能候选带稀有度且只有 common / rare',
        choices.every(c => c.rarity === 'common' || c.rarity === 'rare'),
        choices.map(c => c.rarity).join(','))

    const tactic = makeTacticCard('danliang')
    check('战法卡取到 TACTICS 的名字 / 效果 / 费用 1',
        tactic?.kind === 'tactic' && tactic.name === '胆量剥夺' && tactic.cost === CARD_COST.tactic
        && tactic.text.includes('出【杀】'),
        `${tactic?.name}/${tactic?.cost}`)
    check('未知战法键返回 null', makeTacticCard('no_such_tactic') === null)
    check('战法候选非空且键唯一',
        tacticChoices().length > 0 && new Set(tacticChoices().map(t => t.key)).size === tacticChoices().length,
        String(tacticChoices().length))
    check('战法候选每条都能构出卡',
        tacticChoices().every(t => makeTacticCard(t.key) !== null))

    const base = TD_BASE_SPELLS[0]
    const copy = copyCardInstance(base)
    check('复制术法模板只换实例 id，模板 id 不被改动',
        copy.id !== base.id && copy.family === base.family && base.id === `td_spell_${base.family}_base`,
        `${base.id} → ${copy.id}`)
}

console.log('[难度修正表]')
{
    const m = [0, 1, 2, 3, 4, 5].map(d => tdDifficultyModifiers(d))
    check('难度 0：只有战后回 1 点体力',
        m[0].healAfterBattle === 1 && m[0].enemyStartHand === 0 && m[0].enemyDraw === 0
        && m[0].enemyMaxHp === 0 && !m[0].eliteBossExtraTactic && !m[0].sealOneSkillAtBoss,
        JSON.stringify(m[0]))
    check('难度 1：敌人初始手牌 +1，之后不再回血',
        m[1].enemyStartHand === 1 && m[1].healAfterBattle === 0)
    check('难度 2：再 +1 摸牌', m[2].enemyDraw === 1 && m[2].enemyStartHand === 1)
    check('难度 3：再 +1 体力上限', m[3].enemyMaxHp === 1 && m[3].enemyDraw === 1)
    check('难度 4：精英 / 首领多一条战法', m[4].eliteBossExtraTactic && !m[4].sealOneSkillAtBoss)
    check('难度 5：再封印我方一个技能，且包含前 4 级全部修正',
        m[5].sealOneSkillAtBoss && m[5].enemyStartHand === 1 && m[5].enemyDraw === 1
        && m[5].enemyMaxHp === 1 && m[5].eliteBossExtraTactic)
    check('难度越界按 0 / 5 夹取',
        tdDifficultyModifiers(-3).enemyStartHand === 0 && tdDifficultyModifiers(9).sealOneSkillAtBoss)
}

finishChecks('塔防数据层')
