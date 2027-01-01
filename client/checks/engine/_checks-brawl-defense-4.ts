/**
 * 乱斗池非族系第十五批·防御/肉盾主题（界邓艾 / 界董卓 / 骆统）
 *
 * 攻略与权威文本依据：
 * - 界董卓【横征】：摸牌阶段，若没有手牌或体力值为 1，可放弃摸牌改为获得每名其他角色
 *   区域内一张牌。AI 仅在“至少能拿 2 张且其中有敌方区域牌”时放弃摸牌，避免只拿队友凑数。
 * - 界董卓【酒色】：一张手牌或女性角色装备区一张牌当【酒】。AI 在手里无真【酒】、
 *   有【杀】可接且目标值得酒杀时主动用酒色（优先低价值手牌或敌方女性装备，不碰队友装备）。
 * - 骆统【进谏】：受伤时可令此伤害-1；AI 在残血或本次伤害已达当前体力线（不减会濒死）时发动。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { respondDodgeOrAoe } from '../../src/engine/ai-respond/dodge-or-aoe'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond/skill-activate-confirm'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第十五批·防御/肉盾主题（界邓艾/界董卓/骆统）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.generals[0].hasActed = false
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

function aiConfirm(s: any, index: number, ctx: any): string {
    const out: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx as any, index, out)
    return String(out.action ?? '')
}

// ── 横征 AI：只拿队友凑数不发动；能拿 2 张且含敌方区域牌才发动 ──
{
    const s = prep(['dongzhuo', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9511)
    s.generals[1].hand = [card('hz-ally1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[2].hand = [card('hz-ally2', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    // 3 名敌方均无牌：只能拿队友 2 张，放弃摸牌不划算
    const allyOnly = aiConfirm(s, 0, { skillId: 'dongzhuo_hengzheng', dongzhuo_hengzheng_skipAction: false })
    check('横征 AI：只能拿队友的牌凑数时放弃发动', allyOnly === 'decline',
        { action: allyOnly, allyHands: [s.generals[1].hand.length, s.generals[2].hand.length] })
    s.generals[3].hand = [card('hz-foe1', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    const withFoe = aiConfirm(s, 0, { skillId: 'dongzhuo_hengzheng', dongzhuo_hengzheng_skipAction: false })
    check('横征 AI：能拿敌方区域牌且共 2 张以上时发动', withFoe === 'confirm',
        { action: withFoe, foeHand: s.generals[3].hand.length })
}

// ── 酒色 AI：无真酒后可用低价值手牌当酒，执行后进入酒状态 ──
{
    const s = prep(['dongzhuo', 'sunquan', 'huatuo'], ['caocao', 'xiahoudun', 'zhenji'], 9512)
    const dz = s.generals[0]
    const foe = s.generals[5]
    foe.hp = 2
    foe.equip = {
        weapon: { ...card('jc-foe-weapon', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT), equipSlot: 'weapon' } as any,
    }
    dz.hand = [
        card('jc-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jc-poison', BasicCardName.POISON, CardSuit.SPADE, 9),
    ]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const opt = opts.find((o: any) => o.key === 'skill:dongzhuo_jiuse')
    check('酒色 AI：无真【酒】但可酒杀时进入主动报价', !!opt,
        opts.map((o: any) => o.key))
    const ok = opt ? runPlayOption(s, AI_PLAYER_ID, opt.id) : false
    check('酒色 AI：优先取敌方女性装备当【酒】并进入酒状态',
        ok && dz.wineDrunk === true && !foe.equip.weapon
        && dz.hand.some((c: any) => c.id === 'jc-slash')
        && s.log.some((l: any) => l.text.includes('当【酒】使用')),
        { ok, drunk: dz.wineDrunk, foeWeapon: foe.equip.weapon?.id, hand: dz.hand.map((c: any) => c.id), log: s.log.map((l: any) => l.text) })
}

// ── 进谏受伤 AI：残血或伤害达体力线才发动 ──
{
    const s = prep(['luotong', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9513)
    const lt = s.generals[0]
    lt.hp = 3
    const light = aiConfirm(s, 0, {
        skillId: 'luotong_jinjian_def', luotong_jinjian_targetIndex: 0,
        luotong_jinjian_attackerIndex: 3, luotong_jinjian_amount: 1,
    })
    check('进谏 AI：减伤后触发仁政摸 1，净赚时应发动', light === 'confirm', light)
    const lethal = aiConfirm(s, 0, {
        skillId: 'luotong_jinjian_def', luotong_jinjian_targetIndex: 0,
        luotong_jinjian_attackerIndex: 3, luotong_jinjian_amount: 3,
    })
    check('进谏 AI：伤害达到当前体力线时发动减伤防濒死', lethal === 'confirm', lethal)
}

// ── 饰非 AI：当前回合角色摸一张是敌方收益，须纳入放弃阈值 ──
{
    const s = prep(['guotu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9514)
    const sf = s.generals[0]
    sf.hp = sf.maxHp
    sf.hand = []
    const makePending = () => ({
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('sf-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        },
    }) as any
    const pAlly = makePending()
    s.activeGeneralIndex = 1
    const payAlly: any = {}
    respondDodgeOrAoe(s, AI_PLAYER_ID, pAlly, pAlly.context, 0, payAlly, [], {})
    check('饰非 AI：己方回合时发动（摸牌收益归己方）', payAlly.action === 'shifei', payAlly)

    s.activeGeneralIndex = 3
    const pEnemyHealthy = makePending()
    const payHealthy: any = {}
    respondDodgeOrAoe(s, AI_PLAYER_ID, pEnemyHealthy, pEnemyHealthy.context, 0, payHealthy, [], {})
    check('饰非 AI：敌方回合且自身健康时放弃（不让敌方白摸一张）',
        payHealthy.action !== 'shifei', payHealthy)

    sf.hp = 2
    const pEnemyLow = makePending()
    const payLow: any = {}
    respondDodgeOrAoe(s, AI_PLAYER_ID, pEnemyLow, pEnemyLow.context, 0, payLow, [], {})
    check('饰非 AI：敌方回合但自身残血时仍发动保命', payLow.action === 'shifei', payLow)
}

finishChecks('乱斗池非族系第十五批·防御/肉盾主题（界邓艾/界董卓/骆统）')