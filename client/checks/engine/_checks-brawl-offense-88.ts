/**
 * 第一百一十批：曹爽【托孤】攻略取舍 AI；闪王濬【舰楼】/ 刘协【坠庭】/ 闪张郃【穷途】回归断言。
 *
 * 覆盖：
 * - 托孤（caoshuang_tuogu）：其他角色死亡时拿其一个技能，优先挑输出/防御/卖血类强技；
 *   尸体只剩明显废技或无可拿技能时放弃；已持上次托孤技时，新技评分不高于旧技不替换。
 * - 舰楼（wangjun_shan_jianlou）：②已改为手动发动（人工确认获得 + 非首次人工选牌弃置），
 *   并补 AI 决策（首张必拿 / 非首次空栏或牌值不低于最差手牌才拿 / 弃牌挑最低价值）断言；
 *   回归手动流程规则（未确认不自动获得、首次不弃牌、不同副类别各拿一张、非首次手牌由玩家自选弃置）。
 * - 坠庭（liuxie_zhuiting）：主公技无懈转化，候选已纳入共享 negateOptions（同色手牌转化）；
 *   本批回归候选口径（同色可候选、异色不可、主公本人手牌不可作为坠庭候选）。
 * - 穷途（zhanghe_shan_qiongtu）：已有专属无懈响应分支（local-ai.ts，无实体无懈时按威胁值
 *   门槛启用）；本批回归资格口径（群势力可用、每回合限一次、转魏后不可用、阵亡不可用）。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { negateOptions } from '../../src/engine/ai-respond-helpers'
import { canUseQiongtu } from '../../src/engine/card-utils'
import { handleRespond } from '../../src/engine/game-actions'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { maybeJianlouGain } from '../../src/engine/game-actions/wangjun-shan-skills'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百一十批：托孤 AI / 舰楼 · 坠庭 · 穷途 回归]')

function prep(seed: number, aiIds: string[]) {
    const s = build(['caocao', 'guojia', 'machao'], aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.judgeZone = []
        g.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
        g.skillsUsedThisTurn = []
    }
    return s
}

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 7) => card(id, BasicCardName.ATTACK, suit, value)
const peach = (id: string, suit: CardSuit = CardSuit.HEART, value = 3) => card(id, BasicCardName.PEACH, suit, value)
const equip = (id: string, name: string, suit: CardSuit, value: number, equipSlot: string) =>
    card(id, name, suit, value, CardCategory.EQUIPMENT, { equipSlot, discardTurn: 148130 })

// ── 托孤（caoshuang_tuogu）：尸体技能按评分取最强；废技 / 无可拿技 / 旧技更强则放弃 ──
{
    // 攻略：优先挑阵亡武将身上的强发动技、防御技或卖血技。
    // 华佗：急救（12）/ 青囊（14），AI 取评分更高的青囊。
    const s1 = prep(148100, ['caoshuang', 'huatuo', 'zhenji'])
    const victim1 = s1.generals[1]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'caoshuang_tuogu',
        caoshuang_tuogu_victimIndex: 1,
        options: [
            { action: 'huatuo_jijiu', label: '急救' },
            { action: 'huatuo_qingnang', label: '青囊' },
        ],
    } as any, 0, p1)
    check('托孤 AI：尸体有两个可用技时取评分更高的强技（青囊）',
        p1.action === 'huatuo_qingnang', { action: p1.action, victim: victim1.generalId })

    // 攻略：辅助将的普通技能 / 明显废技不如输出生存技值得交。
    // 岑昏只剩链祸（锁定废技，在弱技名单内）→ 放弃。
    const s2 = prep(148101, ['caoshuang', 'cenhun', 'zhenji'])
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'caoshuang_tuogu',
        caoshuang_tuogu_victimIndex: 1,
        options: [{ action: 'cenhun_lianhuo', label: '链祸' }],
    } as any, 0, p2)
    check('托孤 AI：尸体只剩明显废技时放弃，不拿弱技', p2.action === 'decline', p2)

    // 阵亡角色身上只有被禁类型技能时无技可拿 → 放弃。
    const s3 = prep(148102, ['caoshuang', 'zhenji', 'machao'])
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoshuang_tuogu',
        caoshuang_tuogu_victimIndex: 1,
        options: [],
    } as any, 0, p3)
    check('托孤 AI：无可拿技能时放弃', p3.action === 'decline', p3)

    // 已持上次托孤技（制衡 22）时，尸体新技（青囊 14）评分不高于旧技 → 不替换。
    const s4 = prep(148103, ['caoshuang', 'huatuo', 'zhenji'])
    ;(s4.generals[0] as any).tuoguSkillId = 'sunquan_zhiheng'
    const p4: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, {
        skillId: 'caoshuang_tuogu',
        caoshuang_tuogu_victimIndex: 1,
        options: [
            { action: 'huatuo_jijiu', label: '急救' },
            { action: 'huatuo_qingnang', label: '青囊' },
        ],
    } as any, 0, p4)
    check('托孤 AI：旧托孤技强于尸体新技时放弃替换', p4.action === 'decline', p4)

    // 旧技弱（天妒 8）时，尸体青囊（14）更强 → 替换。
    const s5 = prep(148104, ['caoshuang', 'huatuo', 'zhenji'])
    ;(s5.generals[0] as any).tuoguSkillId = 'guojia_tiandu'
    const p5: any = {}
    respondSkillActivateConfirm(s5, AI_PLAYER_ID, {
        skillId: 'caoshuang_tuogu',
        caoshuang_tuogu_victimIndex: 1,
        options: [
            { action: 'huatuo_jijiu', label: '急救' },
            { action: 'huatuo_qingnang', label: '青囊' },
        ],
    } as any, 0, p5)
    check('托孤 AI：尸体新技强于旧托孤技时替换为新技', p5.action === 'huatuo_qingnang', p5)
}

// ── 坠庭（liuxie_zhuiting）：共享无懈候选口径回归 ──
{
    // COOL 席 0=华佗（群）、1=刘协（主公）、2=甄姬；无懈窗口针对刘协，锦囊黑色。
    const zt = prep(148110, ['huatuo', 'liuxie', 'zhenji'])
    zt.generals[0].hand = [slash('zt-black'), peach('zt-red', CardSuit.DIAMOND, 5)]
    zt.generals[1].hand = [slash('zt-lord-black')]
    zt.negateWindow = {
        trickCardId: 'zt-trick', trickCardColor: 'black', trickTargetIndex: 1,
        isCurrentlyNegated: false, fuqiBlockedIndices: [],
    } as any
    const ztOpts = negateOptions(zt, AI_PLAYER_ID)
    const huatuoOpts = ztOpts.find((o) => o.index === 0)
    check('坠庭回归：群势力其他角色的同色手牌进入无懈候选',
        !!huatuoOpts && huatuoOpts.cards.some((c) => c.id === 'zt-black'),
        ztOpts.map((o) => ({ i: o.index, cards: o.cards.map((c) => c.id) })))
    check('坠庭回归：异色手牌不进入坠庭候选',
        !huatuoOpts?.cards.some((c) => c.id === 'zt-red'),
        huatuoOpts?.cards.map((c) => c.id))
    check('坠庭回归：主公本人手牌不作为坠庭候选',
        !ztOpts.some((o) => o.index === 1),
        ztOpts.map((o) => o.index))
}

// ── 穷途（zhanghe_shan_qiongtu）：资格口径回归 ──
{
    const qt = prep(148120, ['zhanghe_shan', 'liubei', 'zhangfei'])
    const qier = qt.generals[0]
    check('穷途回归：群势力存活且本回合未用过 → 可用', canUseQiongtu(qt, qier) === true)

    const qtUsed = prep(148121, ['zhanghe_shan', 'liubei', 'zhangfei'])
    qtUsed.generals[0].qiongtuTurn = qtUsed.turnSerial
    check('穷途回归：本回合已用过 → 不可再用', canUseQiongtu(qtUsed, qtUsed.generals[0]) === false)

    const qtWei = prep(148122, ['zhanghe_shan', 'liubei', 'zhangfei'])
    ;(qtWei.generals[0] as any).kingdomOverride = 'wei'
    check('穷途回归：转魏势力后 → 不可用', canUseQiongtu(qtWei, qtWei.generals[0]) === false)

    const qtDead = prep(148123, ['zhanghe_shan', 'liubei', 'zhangfei'])
    qtDead.generals[0].alive = false
    check('穷途回归：阵亡后 → 不可用', canUseQiongtu(qtDead, qtDead.generals[0]) === false)
}

// ── 舰楼（wangjun_shan_jianlou）：手动确认 / 选牌流程与 AI 策略 ──
{
    // 修复前会失败：调用 maybeJianlouGain 后不应自动获得，应先挂确认窗口。
    const jl1 = prep(148130, ['wangjun_shan', 'liubei', 'zhangfei'])
    const jlSelf1 = jl1.generals[0]
    jl1.deck = [peach('jl-deck-1'), peach('jl-deck-2')]
    const jlWeapon = equip('jl-w1', '青釭剑', CardSuit.SPADE, 6, 'weapon')
    jl1.discard.push(jlWeapon)
    markCentralCard(jl1, jlWeapon)
    const handBefore1 = jlSelf1.hand.length
    maybeJianlouGain(jl1)
    const jlAsk1 = jl1.pendingResponseQueue[0]
    check('舰楼①：装备牌进弃牌堆先挂人工确认窗口，不自动获得装备',
        String(jlAsk1?.context?.skillId ?? '') === 'wangjun_shan_jianlou_gain_confirm'
            && !jlSelf1.hand.some((c) => c.id === 'jl-w1')
            && !Object.values(jlSelf1.equip).some((c: any) => c?.id === 'jl-w1')
            && jl1.discard.some((c) => c.id === 'jl-w1'),
        { pending: jlAsk1?.context?.skillId, hand: jlSelf1.hand.map((c) => c.id), equip: Object.values(jlSelf1.equip).filter(Boolean).map((c: any) => c.id) })
    handleRespond(jl1, AI_PLAYER_ID, { action: 'confirm' } as any)
    const held1 = [...jlSelf1.hand, ...Object.values(jlSelf1.equip).filter(Boolean)]
    check('舰楼②：确认后首次获得装备牌，牌被收进手牌或空装备栏',
        held1.some((c: any) => c.id === 'jl-w1') && jlSelf1.hand.length >= handBefore1,
        { hand: jlSelf1.hand.map((c) => c.id), equip: Object.values(jlSelf1.equip).filter(Boolean).map((c: any) => c.id) })

    // 不同副类别每回合各可拿一张：每张都要确认，确认后都在身上。
    const jl2 = prep(148131, ['wangjun_shan', 'liubei', 'zhangfei'])
    const jlSelf2 = jl2.generals[0]
    jl2.deck = [peach('jl-deck-3'), peach('jl-deck-4'), peach('jl-deck-7'), peach('jl-deck-8')]
    const jlWeapon2 = equip('jl-w2', '青龙偃月刀', CardSuit.SPADE, 5, 'weapon')
    const jlArmor2 = equip('jl-a2', '八卦阵', CardSuit.CLUB, 2, 'armor')
    jl2.discard.push(jlWeapon2, jlArmor2)
    markCentralCard(jl2, jlWeapon2)
    markCentralCard(jl2, jlArmor2)
    maybeJianlouGain(jl2)
    check('舰楼②：多张候选逐张询问，首次确认前不自动收牌',
        jl2.pendingResponseQueue.length === 1
            && !jlSelf2.hand.some((c) => c.id === 'jl-w2' || c.id === 'jl-a2')
            && !Object.values(jlSelf2.equip).some((c: any) => c?.id === 'jl-w2' || c?.id === 'jl-a2'),
        { queue: jl2.pendingResponseQueue.map((p) => p.context?.skillId), hand: jlSelf2.hand.map((c) => c.id) })
    handleRespond(jl2, AI_PLAYER_ID, { action: 'confirm' } as any)
    maybeJianlouGain(jl2)
    handleRespond(jl2, AI_PLAYER_ID, { action: 'confirm' } as any)
    const held2 = [...jlSelf2.hand, ...Object.values(jlSelf2.equip).filter(Boolean)]
    check('舰楼②：武器与防具副类别不同，各确认一次各拿一张',
        held2.some((c: any) => c.id === 'jl-w2') && held2.some((c: any) => c.id === 'jl-a2'),
        held2.map((c: any) => c.id))

    // 非首次获得：需先弃一张手牌；必须由玩家在选牌窗口选，不自动弃最低价值牌。
    const jl3 = prep(148132, ['wangjun_shan', 'liubei', 'zhangfei'])
    const jlSelf3 = jl3.generals[0]
    jl3.deck = [peach('jl-deck-5'), peach('jl-deck-6')]
    jlSelf3.hand = [slash('jl-hand-1'), peach('jl-hand-2', CardSuit.HEART, 9)]
    ;(jlSelf3 as any).jianlouTurn = jl3.turnSerial
    ;(jlSelf3 as any).jianlouCount = 1
    ;(jlSelf3 as any).jianlouSubtypes = ['weapon']
    const jlArmor3 = equip('jl-a3', '仁王盾', CardSuit.CLUB, 3, 'armor')
    jl3.discard.push(jlArmor3)
    markCentralCard(jl3, jlArmor3)
    maybeJianlouGain(jl3)
    handleRespond(jl3, AI_PLAYER_ID, { action: 'confirm' } as any)
    const jlPick3 = jl3.pendingResponseQueue[0]
    check('舰楼②：非首次获得后挂选牌窗口，不自动弃牌',
        String(jlPick3?.context?.skillId ?? '') === 'wangjun_shan_jianlou_discard'
            && jlSelf3.hand.some((c) => c.id === 'jl-hand-1')
            && jlSelf3.hand.some((c) => c.id === 'jl-hand-2')
            && jlSelf3.hand.some((c) => c.id === 'jl-a3'),
        { pending: jlPick3?.context?.skillId, hand: jlSelf3.hand.map((c) => c.id), discard: jl3.discard.map((c) => c.id) })
    // 手选弃【杀】保留桃：验证按玩家选择结算而非自动挑最低价值。
    handleRespond(jl3, AI_PLAYER_ID, { cardIds: ['jl-hand-1'] } as any)
    const held3 = [...jlSelf3.hand, ...Object.values(jlSelf3.equip).filter(Boolean)]
    const discarded3 = jl3.discard.map((c) => c.id)
    check('舰楼②：非首次获得需手选弃一张手牌（选中的杀进弃牌堆，桃保留）',
        held3.some((c: any) => c.id === 'jl-a3')
            && discarded3.includes('jl-hand-1')
            && jlSelf3.hand.some((c) => c.id === 'jl-hand-2'),
        { hand: jlSelf3.hand.map((c) => c.id), discard: discarded3 })

    // ── 舰楼② AI：首张必确认；非首次空栏或牌值不低于最差手牌才确认；弃牌挑最低价值 ──
    const jlAi1 = prep(148133, ['wangjun_shan', 'liubei', 'zhangfei'])
    const jlAiCard1 = equip('jl-ai-w1', '青釭剑', CardSuit.SPADE, 6, 'weapon')
    jlAi1.discard.push(jlAiCard1)
    markCentralCard(jlAi1, jlAiCard1)
    const pJl1: any = {}
    respondSkillActivateConfirm(jlAi1, AI_PLAYER_ID, {
        skillId: 'wangjun_shan_jianlou_gain_confirm',
        wangjun_shan_jianlou_cardId: 'jl-ai-w1',
        wangjun_shan_jianlou_slot: 'weapon',
        wangjun_shan_jianlou_first: true,
        options: [{ action: 'confirm', label: '获得' }, { action: 'decline', label: '不获得' }],
    } as any, 0, pJl1)
    check('舰楼 AI：本回合首次获得装备牌无代价，确认发动', pJl1.action === 'confirm', pJl1)

    const jlAi2 = prep(148134, ['wangjun_shan', 'liubei', 'zhangfei'])
    const jlAiSelf2 = jlAi2.generals[0]
    jlAiSelf2.hand = [slash('jl-ai-h1'), peach('jl-ai-h2', CardSuit.HEART, 9)]
    ;(jlAiSelf2 as any).jianlouTurn = jlAi2.turnSerial
    ;(jlAiSelf2 as any).jianlouCount = 1
    ;(jlAiSelf2 as any).jianlouSubtypes = ['weapon']
    const jlAiCard2 = equip('jl-ai-a2', '八卦阵', CardSuit.CLUB, 2, 'armor')
    jlAi2.discard.push(jlAiCard2)
    markCentralCard(jlAi2, jlAiCard2)
    const pJl2: any = {}
    respondSkillActivateConfirm(jlAi2, AI_PLAYER_ID, {
        skillId: 'wangjun_shan_jianlou_gain_confirm',
        wangjun_shan_jianlou_cardId: 'jl-ai-a2',
        wangjun_shan_jianlou_slot: 'armor',
        wangjun_shan_jianlou_first: false,
        options: [{ action: 'confirm', label: '获得' }, { action: 'decline', label: '不获得' }],
    } as any, 0, pJl2)
    check('舰楼 AI：非首次但对应装备栏为空（可立即使用）时确认获得', pJl2.action === 'confirm', pJl2)

    const jlAi3 = prep(148135, ['wangjun_shan', 'liubei', 'zhangfei'])
    const jlAiSelf3 = jlAi3.generals[0]
    jlAiSelf3.hand = [slash('jl-ai-h3'), peach('jl-ai-h4', CardSuit.HEART, 9)]
    ;(jlAiSelf3 as any).jianlouTurn = jlAi3.turnSerial
    ;(jlAiSelf3 as any).jianlouCount = 1
    ;(jlAiSelf3 as any).jianlouSubtypes = ['armor']
    ;(jlAiSelf3 as any).equip.weapon = equip('jl-ai-w-old', '青釭剑', CardSuit.SPADE, 6, 'weapon')
    const jlAiCard3 = equip('jl-ai-w3', '青釭剑', CardSuit.SPADE, 6, 'weapon')
    jlAi3.discard.push(jlAiCard3)
    markCentralCard(jlAi3, jlAiCard3)
    const pJl3: any = {}
    respondSkillActivateConfirm(jlAi3, AI_PLAYER_ID, {
        skillId: 'wangjun_shan_jianlou_gain_confirm',
        wangjun_shan_jianlou_cardId: 'jl-ai-w3',
        wangjun_shan_jianlou_slot: 'weapon',
        wangjun_shan_jianlou_first: false,
        options: [{ action: 'confirm', label: '获得' }, { action: 'decline', label: '不获得' }],
    } as any, 0, pJl3)
    check('舰楼 AI：非首次且栏位已有牌、装备价值低于最差手牌时放弃（不白弃好牌）', pJl3.action === 'decline', pJl3)

    const jlAi4 = prep(148136, ['wangjun_shan', 'liubei', 'zhangfei'])
    jlAi4.generals[0].hand = [slash('jl-ai-h5'), peach('jl-ai-h6', CardSuit.HEART, 9)]
    const pJl4: any = {}
    respondSkillPickCard(jlAi4, AI_PLAYER_ID, {
        skillId: 'wangjun_shan_jianlou_discard',
        candidateCardIds: ['jl-ai-h5', 'jl-ai-h6'],
    } as any, 0, pJl4)
    check('舰楼 AI：非首次弃牌挑保留价值最低的手牌（弃杀留桃）',
        Array.isArray(pJl4.cardIds) && pJl4.cardIds.length === 1 && pJl4.cardIds[0] === 'jl-ai-h5', pJl4)
}

finishChecks('brawl-offense-88')
