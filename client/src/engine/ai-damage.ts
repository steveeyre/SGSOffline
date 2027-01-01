/**
 * 伤害价值模型：把“这一下打在谁身上到底赚不赚”拆成体力代价、卖血收益与
 * 目标自己想要的体力线。只服务 AI 评估，不参与引擎结算。
 */
import { Card, EquipmentCardName, GameState, SeatRole } from 'sgsoffline-shared'
import { generalHasSkillMaybe as hasSkill } from './skill-state'
import { isRedCard as isRed } from './card-utils'
import { isLordRole } from './lord-role'
import { effectiveArmorOf } from './game-actions/tongshang-core'

export type GeneralView = GameState['generals'][number]

export type DamageNature = 'normal' | 'fire' | 'thunder'

/** 一名角色最想停留的体力值：低于它不再主动换血，高于它挨一下相对能接受 */
export function bestHp(g: GeneralView): number {
    const max = Math.max(1, g.maxHp)
    const cardCount = g.hand.length + Object.values(g.equip).filter(Boolean).length

    // 龙魂需要手牌支撑；魂姿在觉醒前以 2 体力为安全线。
    if (hasSkill(g, 'zhaoyun_shen_longhun') && cardCount > 2) return 1
    if ((hasSkill(g, 'sunce_hunzi') || hasSkill(g, 'sunce_jie_hunzi')) && !g.awakened) {
        return Math.min(2, max)
    }

    // 英魂按已损失体力结算，低体力是收益来源；主帅仍保留 3 体力的安全底线。
    if (hasSkill(g, 'sunjian_yinghun')) {
        const floor = isLordRole(g.seatRole) ? 3 : 2
        return Math.min(max, Math.max(floor, max - 2))
    }

    let best = max
    // 这些技能在受伤后补牌或把失去的体力转成收益，愿意长期少 1 点体力。
    if (hasSkill(g, 'wangyi_miji') || hasSkill(g, 'wangyi_jie_miji')
        || hasSkill(g, 'liubei_rende') || hasSkill(g, 'liubei_jie_rende')
        || hasSkill(g, 'xunyu_jieming') || hasSkill(g, 'caochong_chengxiang')
        || hasSkill(g, 'guojia_yiji') || hasSkill(g, 'guojia_jie_yiji')
        || hasSkill(g, 'simayi_fankui')
        || hasSkill(g, 'xiahoudun_ganglie') || hasSkill(g, 'xiahoudun_jing_ganglie')
        || hasSkill(g, 'caocao_jianxiong') || hasSkill(g, 'caocao_jie_jianxiong')) {
        best = Math.min(best, max - 1)
    }
    if (((hasSkill(g, 'zhonghui_quanji') && hasSkill(g, 'zhonghui_zili'))
        || (hasSkill(g, 'simayi_shen_renjie') && hasSkill(g, 'simayi_shen_baiyin')))
        && !g.awakened) {
        best = Math.min(best, max - 1)
    }
    return Math.max(1, best)
}

/** 高于最佳体力线的部分折算成 0..1 的换血意愿 */
export function damageAppetite(g: GeneralView): number {
    if (g.hp <= 1) return 0
    const best = bestHp(g)
    if (g.hp <= best) return 0
    const span = Math.max(1, g.maxHp - best)
    return Math.min(0.9, (g.hp - best) / span)
}

export interface DamageContext {
    state?: GameState
    source?: GeneralView
    card?: Card
    /** 伤害点数；默认 1，调用方按酒杀/古锭刀等加成传入 */
    amount?: number
    nature?: DamageNature
    /** 青釭剑等无视防具的伤害不吃藤甲/白银狮子修正 */
    ignoresArmor?: boolean
    /** 伤害被改为失去体力（绝情）时，受伤类技能不会触发 */
    hpLoss?: boolean
}

/**
 * 经过防具修正后的实际伤害点数：
 * 白银狮子把大于 1 的伤害压到 1；火焰伤害打藤甲 +1。
 */
export function effectiveDamage(g: GeneralView, ctx: DamageContext = {}): number {
    if (ctx.hpLoss) return 0
    let amount = Math.max(0, ctx.amount ?? 1)
    // 同裳共享防具：由调用方传 state 时按生效防具算（自己的优先、没有才借伙伴的）
    const armor = ctx.state
        ? effectiveArmorOf(ctx.state, g)?.card.name
        : g.equip?.armor?.name
    if (amount > 0 && !ctx.ignoresArmor && armor) {
        if (armor === EquipmentCardName.SILVER_LION && amount > 1) amount = 1
        if (armor === EquipmentCardName.VINE && ctx.nature === 'fire') amount += 1
    }
    return amount
}

/** 按“每点伤害”结算的受伤技能：其余受伤技能每次伤害事件只触发一次 */
const PER_POINT_TRIGGERS = new Set([
    'guojia_yiji', 'guojia_jie_yiji', 'guojia_sp_yiji',
    'xunyu_jieming',
    'fazheng_enyuan',
])

/** 受伤后目标一侧能拿到的额外收益，单位与 1 点体力同量级（约 14 分） */
export function damageTriggerValue(g: GeneralView, ctx: DamageContext = {}): number {
    if (ctx.hpLoss) return 0
    const state = ctx.state
    const source = ctx.source
    const sourceCards = source
        ? source.hand.length + Object.values(source.equip).filter(Boolean).length
        : 0
    const hasDeck = !state || state.deck.length > 0
    const count = effectiveDamage(g, ctx)
    if (count <= 0) return 0
    let instanceValue = 0
    let pointValue = 0

    const add = (id: string, amount: number) => {
        if (!hasSkill(g, id)) return
        if (PER_POINT_TRIGGERS.has(id)) pointValue += amount
        else instanceValue += amount
    }

    if (hasDeck) {
        add('guojia_yiji', 8)
        add('guojia_jie_yiji', 9)
        add('guojia_sp_yiji', 9)
        add('xiahoudun_ganglie', 7)
        add('xiahoudun_jing_ganglie', 8)
        add('caochong_chengxiang', 9)
        add('caomao_qianlong', 5)
        add('caorui_huituo', 5)
        add('xizhicai_chouce', 4)
    }
    if (!source || sourceCards > 0) {
        add('simayi_fankui', 7)
    }
    add('caocao_jianxiong', 5)
    add('caocao_jie_jianxiong', 7)
    add('sunce_jiang', 4)
    add('sunce_jie_jiang', 4)
    add('xunyu_jieming', 8)
    add('fazheng_enyuan', 8)
    add('xunyou_zhiyu', 7)
    add('xunyou_jie_zhiyu', 8)
    add('chengyu_benyu', 4)
    add('chengyu_sp_benyu', 4)
    add('manchong_yuce', g.hand.length > 0 ? 5 : 0)
    add('zhonghui_quanji', 3)
    add('litong_tuifeng', 2)
    add('litong_jie_tuifeng', 2)
    add('quancong_yaoming', 2)
    add('baoxin_yimou', 2)
    add('zhonghui_zu_xieshu', 5)
    add('zhongyu_zu_huanghan', 4)
    add('simayi_shen_renjie', 2)
    add('simayi_shen_fangzhu', 5)
    // 死志：受伤后摸二拼点，输/非红可继续，属于明确的受伤收益。
    add('diaochan_sp_sizhi', 14)
    // 抚宁：每轮首次体力变化后交牌，同色回 1 体力，等于把这次伤害抹掉。
    if (g.funingRound === undefined || g.funingRound !== (state?.roundSerial ?? 0)) {
        add('xunyu_zu_funing', 16)
    }

    if (hasSkill(g, 'jushou_shibei') || hasSkill(g, 'jushou_jie_shibei')) {
        // 本回合第一次受伤立即回 1 体力，等于白挨；第二次开始额外失去 1 体力。
        instanceValue += (g.damageTakenThisTurn ?? 0) === 0 ? 14 : -14
    }
    if (hasSkill(g, 'zhaoyun_shan_zhendan')) {
        const round = state?.roundState?.roundNumber ?? 0
        if (g.zhendanDisabledRound === undefined || g.zhendanDisabledRound !== round) instanceValue += 5
    }
    if (hasSkill(g, 'huaxiong_yaowu') && ctx.card && !isRed(ctx.card)) {
        instanceValue += 2
    }
    return instanceValue + pointValue * count
}

/** 一次伤害对目标阵营的净损失（敌方越高越值得打，己方越高越要避开） */
export function damageSeverity(g: GeneralView, ctx: DamageContext = {}): number {
    if (!g.alive || g.hp <= 0) return 0
    const count = effectiveDamage(g, ctx)
    if (count <= 0) return 0
    if (g.hp <= count) return isLordRole(g.seatRole) ? 500 : 100

    const trigger = damageTriggerValue(g, ctx)
    const appetite = damageAppetite(g)
    // 卖血将的受伤收益可以抵消一部分伤害价值，但不会把伤害变成正收益；
    // 体力线以上的目标自己愿意换血，也从“打他”的价值里扣掉。
    return Math.max(0, 14 * count * (1 - 0.45 * appetite) - trigger)
}
