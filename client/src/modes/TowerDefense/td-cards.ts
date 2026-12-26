/**
 * 塔防模式：军团卡的数据表与初始卡池。
 *
 * 军团卡池 = 武将 / 术法 / 战法 / 技能 / 装备 / 额外手牌（设计稿 §2.3–§2.4）。
 * 武将、战法、技能、装备、额外手牌的取数沿用爬塔的池子；本文件只新建"术法"这一类的卡表，
 * 以及初始 8 张的组配口径（3 武将 / 2 术法 / 2 装备 / 1 额外手牌）。
 */
import {
    BasicCardName,
    EquipSlot,
    EquipmentCardName,
    SkillType,
    TrickCardName,
} from 'sgsoffline-shared'
import { getGeneralById } from '../../engine/generals'
import { randomInt, setRandomSeed, shuffleInPlace } from '../../engine/rng'
import { TACTICS, normalRecruitPoolIds, rareRecruitPoolIds } from '../Roguelike/roguelike-run'
import { CARD_COST, TD_POOL_MIN } from './td-tables'
import type {
    TdCard,
    TdEquipmentCard,
    TdExtraHandCard,
    TdGeneralCard,
    TdSkillCard,
    TdSpellCard,
    TdSpellEffect,
    TdSpellTarget,
    TdStar,
    TdTacticCard,
    TdTier,
} from './td-types'

let cardSeq = 0
function nextId(): string {
    return `td_card_${++cardSeq}`
}

// ── 术法 ────────────────────────────────────────────────

interface SpellDef {
    family: string
    name: string
    target: TdSpellTarget
    text: string
    effect: TdSpellEffect
}

function makeSpell(def: SpellDef, tier: TdTier): TdSpellCard {
    return {
        id: `td_spell_${def.family}_${tier}`,
        kind: 'spell',
        name: tier === 'plus' ? `${def.name}+` : def.name,
        cost: CARD_COST.spell,
        family: def.family,
        tier,
        target: def.target,
        text: def.text,
        effect: def.effect,
    }
}

/** 9 张基础术法；进阶版由 plus 字段给出，名字统一为「基础名+」，费用不变 */
const SPELL_DEFS: ReadonlyArray<SpellDef & { plus: Omit<SpellDef, 'family' | 'name'> }> = [
    {
        family: 'yiying', name: '移营', target: 'unit',
        text: '令一名武将上移一层。敌我均可。',
        effect: { type: 'move', direction: 'up', maxTargets: 1, side: 'any' },
        plus: {
            target: 'unit',
            text: '令至多两名武将各上移一层。敌我均可。',
            effect: { type: 'move', direction: 'up', maxTargets: 2, side: 'any' },
        },
    },
    {
        family: 'tuizhu', name: '退驻', target: 'unit',
        text: '令一名武将下移一层。敌我均可。',
        effect: { type: 'move', direction: 'down', maxTargets: 1, side: 'any' },
        plus: {
            target: 'unit',
            text: '令至多两名武将各下移一层。敌我均可。',
            effect: { type: 'move', direction: 'down', maxTargets: 2, side: 'any' },
        },
    },
    {
        family: 'chefang', name: '撤防', target: 'allyUnit',
        text: '令一名我方武将移动至下层（跨任意层数）。',
        effect: { type: 'move', direction: 'down', maxTargets: 1, side: 'ally', toLower: true },
        plus: {
            target: 'allyUnit',
            text: '令本层所有我方武将移动至下层。',
            effect: { type: 'move', direction: 'down', maxTargets: 'all', side: 'ally', toLower: true },
        },
    },
    {
        family: 'mingjin', name: '鸣金', target: 'allyUnit',
        text: '令一名我方武将回到手牌。只能指定己方。',
        effect: { type: 'recall', maxTargets: 1, freeNextDeploy: false },
        plus: {
            target: 'allyUnit',
            text: '令至多两名我方武将回到手牌，且其本场下一次部署费用为 0。只能指定己方。',
            effect: { type: 'recall', maxTargets: 2, freeNextDeploy: true },
        },
    },
    {
        family: 'zhulei', name: '筑垒', target: 'floor',
        text: '对某一层使用，令其部署值 +1（上限 5）。',
        effect: { type: 'deployValue', delta: 1 },
        plus: {
            target: 'floor',
            text: '对某一层使用，令其部署值 +2（上限 5）。',
            effect: { type: 'deployValue', delta: 2 },
        },
    },
    {
        family: 'kaogong', name: '犒功', target: 'floor',
        text: '对某一层使用，我方武将击杀敌方武将时该层部署值 +1（本场累计）。',
        effect: { type: 'killDeploy', healOnKill: false },
        plus: {
            target: 'floor',
            text: '同上，且击杀时该层我方武将回复 1 点体力。',
            effect: { type: 'killDeploy', healOnKill: true },
        },
    },
    {
        family: 'yibing', name: '疑兵', target: 'floor',
        text: '对某一层使用，本层敌人在本轮不参与上行判定。',
        effect: { type: 'blockAscend', rounds: 1 },
        plus: {
            target: 'floor',
            text: '对某一层使用，本层敌人在连续两轮内不参与上行判定。',
            effect: { type: 'blockAscend', rounds: 2 },
        },
    },
    {
        family: 'huanbing', name: '缓兵', target: 'wave',
        text: '本波次敌人推迟一轮到场。',
        effect: { type: 'delayWave', rounds: 1 },
        plus: {
            target: 'wave',
            text: '本波次敌人推迟两轮到场。',
            effect: { type: 'delayWave', rounds: 2 },
        },
    },
    {
        family: 'zengzao', name: '增灶', target: 'none',
        text: '本轮获得 2 点费用。',
        effect: { type: 'fee', delta: 2 },
        plus: {
            target: 'none',
            text: '本轮获得 3 点费用。',
            effect: { type: 'fee', delta: 3 },
        },
    },
]

/** 基础 9 张 + 进阶 9 张，按表序一一对应 */
export const TD_SPELLS: readonly TdSpellCard[] = SPELL_DEFS.flatMap(def => {
    const family = def.family
    const base = makeSpell({ family, name: def.name, target: def.target, text: def.text, effect: def.effect }, 'base')
    const plus = makeSpell(
        { family, name: def.name, target: def.plus.target, text: def.plus.text, effect: def.plus.effect },
        'plus',
    )
    return [base, plus]
})

export const TD_BASE_SPELLS: readonly TdSpellCard[] = TD_SPELLS.filter(s => s.tier === 'base')

export function spellsOfFamily(family: string): TdSpellCard[] {
    return TD_SPELLS.filter(s => s.family === family)
}

/** 基础术法升进阶：按 family 配对，找不到返回 undefined */
export function upgradedSpellOf(card: TdSpellCard): TdSpellCard | undefined {
    return TD_SPELLS.find(s => s.family === card.family && s.tier === 'plus')
}

// ── 装备与额外手牌的取数池 ────────────────────────────────

/** 初始 / 商店可出的装备（武器与防具各一组） */
export const TD_EQUIPMENT_POOL: ReadonlyArray<{ name: EquipmentCardName; slot: EquipSlot.WEAPON | EquipSlot.ARMOR }> = [
    { name: EquipmentCardName.CROSSBOW, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.DOUBLE_SWORDS, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.QINGGANG_SWORD, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.ICE_SWORD, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.ZHANGBA_SPEAR, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.GREEN_DRAGON, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.STONE_AXE, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.FANGTIAN_HALBERD, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.KYLIN_BOW, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.GUDING_BLADE, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.ZHUQUE_FAN, slot: EquipSlot.WEAPON },
    { name: EquipmentCardName.EIGHT_TRIGRAMS, slot: EquipSlot.ARMOR },
    { name: EquipmentCardName.NIOH_SHIELD, slot: EquipSlot.ARMOR },
    { name: EquipmentCardName.VINE, slot: EquipSlot.ARMOR },
    { name: EquipmentCardName.SILVER_LION, slot: EquipSlot.ARMOR },
]

/**
 * 敌方单位可携带的开局装备：只收录 `roguelike-cards` 的 `ADD_POOL` 里能直接造出来的牌，
 * 由 `td-layer-runner` 转成引擎牌（不占公有牌堆）；`key` 是 `ADD_POOL` 的构造键。
 */
export const TD_ENEMY_EQUIPMENT_POOL: ReadonlyArray<{ name: EquipmentCardName; key: string }> = [
    { name: EquipmentCardName.CROSSBOW, key: 'crossbow_add' },
    { name: EquipmentCardName.DOUBLE_SWORDS, key: 'cixiong' },
    { name: EquipmentCardName.QINGGANG_SWORD, key: 'qinggang' },
    { name: EquipmentCardName.ICE_SWORD, key: 'hanbing' },
    { name: EquipmentCardName.GREEN_DRAGON, key: 'qinglong' },
    { name: EquipmentCardName.FANGTIAN_HALBERD, key: 'fangtian' },
    { name: EquipmentCardName.KYLIN_BOW, key: 'kylin' },
    { name: EquipmentCardName.ZHUQUE_FAN, key: 'zhuque' },
    { name: EquipmentCardName.EIGHT_TRIGRAMS, key: 'bagua_add' },
    { name: EquipmentCardName.NIOH_SHIELD, key: 'nioh' },
    { name: EquipmentCardName.VINE, key: 'vine_add' },
    { name: EquipmentCardName.SILVER_LION, key: 'silver_lion_add' },
]

/** 额外手牌可出的牌：给武将一张实牌，用后照常进弃牌堆 */
export const TD_EXTRA_HAND_POOL: ReadonlyArray<BasicCardName | TrickCardName> = [
    BasicCardName.ATTACK,
    BasicCardName.DODGE,
    BasicCardName.PEACH,
    BasicCardName.WINE,
    TrickCardName.DRAW_TWO,
    TrickCardName.DISMANTLE,
    TrickCardName.STEAL,
]

const EQUIPMENT_LABEL: Record<EquipmentCardName, string> = {
    [EquipmentCardName.CROSSBOW]: '诸葛连弩',
    [EquipmentCardName.DOUBLE_SWORDS]: '雌雄双股剑',
    [EquipmentCardName.QINGGANG_SWORD]: '青釭剑',
    [EquipmentCardName.ICE_SWORD]: '寒冰剑',
    [EquipmentCardName.ZHANGBA_SPEAR]: '丈八蛇矛',
    [EquipmentCardName.GREEN_DRAGON]: '青龙偃月刀',
    [EquipmentCardName.STONE_AXE]: '贯石斧',
    [EquipmentCardName.FANGTIAN_HALBERD]: '方天画戟',
    [EquipmentCardName.KYLIN_BOW]: '麒麟弓',
    [EquipmentCardName.GUDING_BLADE]: '古锭刀',
    [EquipmentCardName.ZHUQUE_FAN]: '朱雀羽扇',
    [EquipmentCardName.EIGHT_TRIGRAMS]: '八卦阵',
    [EquipmentCardName.NIOH_SHIELD]: '仁王盾',
    [EquipmentCardName.VINE]: '藤甲',
    [EquipmentCardName.SILVER_LION]: '白银狮子',
    [EquipmentCardName.PLUS_HORSE]: '+1 马',
    [EquipmentCardName.MINUS_HORSE]: '-1 马',
    [EquipmentCardName.MUNIU_LIUMA]: '木牛流马',
    [EquipmentCardName.YUXI]: '玉玺',
    [EquipmentCardName.DINGLAN_PEARL]: '定澜夜明珠',
    [EquipmentCardName.LIULONG_CANJIA]: '六龙骖驾',
    [EquipmentCardName.ZHAOGU_MIRROR]: '照骨镜',
}

const EXTRA_HAND_LABEL: Record<string, string> = {
    [BasicCardName.ATTACK]: '杀',
    [BasicCardName.DODGE]: '闪',
    [BasicCardName.PEACH]: '桃',
    [BasicCardName.WINE]: '酒',
    [TrickCardName.DRAW_TWO]: '无中生有',
    [TrickCardName.DISMANTLE]: '过河拆桥',
    [TrickCardName.STEAL]: '顺手牵羊',
}

export function equipmentLabel(name: EquipmentCardName): string {
    return EQUIPMENT_LABEL[name] ?? String(name)
}

export function extraHandLabel(name: BasicCardName | TrickCardName): string {
    return EXTRA_HAND_LABEL[name] ?? String(name)
}

// ── 卡构造 ──────────────────────────────────────────────

export function makeGeneralCard(generalId: string, star: TdStar): TdGeneralCard {
    const def = getGeneralById(generalId)
    return {
        id: nextId(),
        kind: 'general',
        name: def?.name ?? generalId,
        cost: star,
        generalId,
        star,
        deploy: star,
    }
}

export function makeEquipmentCard(entry: { name: EquipmentCardName; slot: EquipSlot.WEAPON | EquipSlot.ARMOR }): TdEquipmentCard {
    return {
        id: nextId(),
        kind: 'equipment',
        name: equipmentLabel(entry.name),
        cost: CARD_COST.equipment,
        cardName: entry.name,
        slot: entry.slot,
        text: entry.slot === EquipSlot.WEAPON ? '武器' : '防具',
    }
}

export function makeExtraHandCard(name: BasicCardName | TrickCardName): TdExtraHandCard {
    return {
        id: nextId(),
        kind: 'extraHand',
        name: extraHandLabel(name),
        cost: CARD_COST.extraHand,
        cardName: name,
        text: '交给一名武将作为临时手牌',
    }
}

// ── 技能卡与宝箱候选 ──────────────────────────────────────

/**
 * 宝箱 / 商店的候选全集：普通 + 稀有招募池里所有武将的技能，按 `skillId` 去重。
 *
 * 只给"哪个武将的哪个技能"，卡面文本由 `makeSkillCard` 现取；
 * 同一技能挂在多名武将身上时取池子里先出现的那个（`generalId` 只用于显示原属）。
 * 稀有度按技能池口径：`rarity: 'rare'` 或限定 / 觉醒技算稀有，其余算普通。
 */
export function skillChoices(): Array<{ generalId: string; skillId: string; rarity: 'common' | 'rare' }> {
    const seen = new Set<string>()
    const out: Array<{ generalId: string; skillId: string; rarity: 'common' | 'rare' }> = []
    for (const generalId of [...normalRecruitPoolIds(), ...rareRecruitPoolIds()]) {
        for (const skill of getGeneralById(generalId)?.skills ?? []) {
            if (seen.has(skill.id)) continue
            seen.add(skill.id)
            const rare = skill.rarity === 'rare'
                || skill.type === SkillType.LIMITED
                || skill.type === SkillType.AWAKENED
            out.push({ generalId, skillId: skill.id, rarity: rare ? 'rare' : 'common' })
        }
    }
    return out
}

/**
 * 技能卡：`generalId` 只决定卡面取自哪名武将，与装载目标无关；
 * 装载上限与"同名不重复"由 `td-pool.attachSkill` 保证，宝箱侧不再拦。
 *
 * 找不到技能时返回 null；宝箱候选都来自 `skillChoices()`，正常路径不会命中。
 */
export function makeSkillCard(generalId: string, skillId: string): TdSkillCard | null {
    const def = getGeneralById(generalId)
    const skill = def?.skills.find(s => s.id === skillId)
    if (!def || !skill) return null
    return {
        id: nextId(),
        kind: 'skill',
        name: skill.name,
        cost: CARD_COST.skill,
        skillId,
        generalId,
        text: skill.description,
    }
}

/**
 * 复制一张模板卡进卡池：只换实例 id，其余原样。
 * 术法模板用固定 id（`td_spell_<family>_<tier>`），不能直接进池，必须复制。
 */
export function copyCardInstance<T extends TdCard>(card: T): T {
    return { ...card, id: nextId() } as T
}

/** 战法候选全集：爬塔 `TACTICS` 的键，稀有度取表里的 `rarity` */export function tacticChoices(): Array<{ key: string; name: string; text: string; rarity: 'common' | 'rare' }> {
    return TACTICS.map(t => ({
        key: t.key,
        name: t.label,
        text: t.desc,
        rarity: t.rarity === 'rare' ? 'rare' : 'common',
    }))
}

/**
 * 战法卡：卡面取自爬塔 `TACTICS` 的同一条定义（名字与效果文字只此一处）。
 * 找不到键返回 null；商店 / 事件都从 `tacticChoices()` 取候选，正常路径不会命中。
 */
export function makeTacticCard(key: string): TdTacticCard | null {
    const def = TACTICS.find(t => t.key === key)
    if (!def) return null
    return {
        id: nextId(),
        kind: 'tactic',
        name: def.label,
        cost: CARD_COST.tactic,
        tacticKey: def.key,
        text: def.desc,
    }
}

// ── 初始卡池 ────────────────────────────────────────────

/** 1 星武将的候选池：普通招募池，取不到时退回空表（调用方应保证池非空） */
export function oneStarGeneralPool(): string[] {
    return normalRecruitPoolIds()
}

/**
 * 初始 8 张：3 武将（互不相同）/ 2 术法 / 2 装备 / 1 额外手牌。
 *
 * 同一种子必然得到同一个卡池，便于自对弈复现；卡实例 id 取自全局递增计数，
 * 只保证"卡池内唯一"——术法模板用固定 id（`td_spell_<family>_<tier>`），两者不冲突。
 */
export function createInitialPool(seed: number): TdCard[] {
    setRandomSeed(seed)
    const generals = shuffleInPlace([...oneStarGeneralPool()]).slice(0, 3)
    const spells = shuffleInPlace([...TD_BASE_SPELLS]).slice(0, 2)
    const equipment = shuffleInPlace([...TD_EQUIPMENT_POOL]).slice(0, 2)
    const extraHand = TD_EXTRA_HAND_POOL[randomInt(TD_EXTRA_HAND_POOL.length)]
    return [
        ...generals.map(id => makeGeneralCard(id, 1)),
        ...spells.map(s => ({ ...s, id: nextId() })),
        ...equipment.map(e => makeEquipmentCard(e)),
        makeExtraHandCard(extraHand),
    ]
}

/** 初始张数必须等于删卡下限，任何一侧改动都要同步 */
export const INITIAL_POOL_SIZE = 8

export function poolIsValid(pool: TdCard[]): boolean {
    return pool.length >= TD_POOL_MIN
}
