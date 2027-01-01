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
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, SkillType, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { negateOptions } from '../../src/engine/ai-respond-helpers'
import { canUseQiongtu } from '../../src/engine/card-utils'
import { getGeneralById } from '../../src/engine/generals'
import { handleRespond } from '../../src/engine/game-actions'
import { handleSlashUse } from '../../src/engine/game-actions/card-play'
import { handleEquipCard } from '../../src/engine/game-actions/card-play-tricks'
import { handleDodgeResponse } from '../../src/engine/game-actions/dodge-response'
import { performSkillJudge } from '../../src/engine/game-actions/judge'
import { resolvePindian } from '../../src/engine/game-actions/pindian'
import { recastYanghuCard } from '../../src/engine/game-actions/respond-tail'
import { handleDeath } from '../../src/engine/game-actions/dying'
import { discardCardsOf, markCentralCard } from '../../src/engine/game-actions/base'
import { maybeJianlouEquipUse, maybeJianlouGain } from '../../src/engine/game-actions/wangjun-shan-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending, queue } from '../harness'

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

// ── 托孤（曹爽）：非限定技可重复发动；候选排除主公技；旧技由新技替换 ──
{
    const s = build(['caoshuang', 'huatuo', 'sunquan'], ['liubei', 'caocao', 'zhenji'], 148105)
    s.pendingResponseQueue = []
    const cs = s.generals[3]
    const tuoguDef = getGeneralById('caoshuang')!.skills.find((sk) => sk.id === 'caoshuang_tuogu')
    check('托孤：技能类型为非限定技（被动技）', tuoguDef?.type === SkillType.PASSIVE, tuoguDef?.type)

    const liubei = s.generals[0]
    const lordSkillIds = getGeneralById('liubei')!.skills
        .filter((sk) => /主公技/.test(sk.description)).map((sk) => sk.id)
    check('托孤：测试尸体的武将 definition 含主公技（前置）', lordSkillIds.length > 0, lordSkillIds.join(','))
    handleDeath(s, null, liubei)
    const ask1 = findPending(s, 'caoshuang_tuogu')
    check('托孤：其他角色死亡时挂出询问（第一次）', !!ask1, queue(s))
    const opts1 = ((ask1?.context as any)?.options as Array<{ action: string }> | undefined) ?? []
    check('托孤：候选技能排除主公技',
        opts1.length > 0 && !opts1.some((o) => lordSkillIds.includes(o.action)),
        `opts=${opts1.map((o) => o.action).join(',')} lord=${lordSkillIds.join(',')}`)
    const firstAction = opts1.find((o) => o.action === 'liubei_rende')?.action ?? opts1[0]?.action
    if (ask1 && firstAction) handleRespond(s, HUMAN_PLAYER_ID, { action: firstAction } as any)
    check('托孤：第一次确认后获得所选的第一个技能',
        !!firstAction && cs.tuoguSkillId === firstAction && (cs.acquiredSkills ?? []).includes(firstAction),
        `${cs.tuoguSkillId}/${(cs.acquiredSkills ?? []).join(',')}`)

    // 第二次其他角色死亡（用非主帅位的甄姬，避免击杀主帅直接结束游戏而跳过阵亡询问）
    s.pendingResponseQueue = []
    const zhenji = s.generals[2]
    handleDeath(s, null, zhenji)
    const ask2 = findPending(s, 'caoshuang_tuogu')
    check('托孤：第二次其他角色死亡仍可再次发动（非限定技可重复）', !!ask2, queue(s))
    const opts2 = ((ask2?.context as any)?.options as Array<{ action: string }> | undefined) ?? []
    const secondAction = opts2.find((o) => o.action === 'zhenji_qingguo')?.action ?? opts2[0]?.action
    if (ask2 && secondAction) handleRespond(s, HUMAN_PLAYER_ID, { action: secondAction } as any)
    check('托孤：第二次获得新技并移除上次以此法获得的旧技',
        !!secondAction && cs.tuoguSkillId === secondAction
        && (cs.acquiredSkills ?? []).includes(secondAction)
        && (!firstAction || !(cs.acquiredSkills ?? []).includes(firstAction)),
        `tuogu=${cs.tuoguSkillId} acquired=${(cs.acquiredSkills ?? []).join(',')}`)
    check('托孤：重复发动不写入限定技已用记录',
        !(cs.usedLimitedSkills ?? []).includes('caoshuang_tuogu'),
        (cs.usedLimitedSkills ?? []).join(','))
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
    // 确认获得武器后空装备栏立即使用 → 舰楼①人工确认摸牌 → 继续逐张询问防具
    handleRespond(jl2, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(jl2, AI_PLAYER_ID, { action: 'confirm' } as any)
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

    // ── 作者新口径：舰楼①手动确认；舰楼②装备进弃牌堆当刻立即询问 ──
    const jlUse = prep(148137, ['wangjun_shan', 'liubei', 'zhangfei'])
    jlUse.deck = [peach('jl-use-deck')]
    const jlUseSelf = jlUse.generals[0]
    maybeJianlouEquipUse(jlUse, jlUseSelf)
    check('舰楼①：使用装备牌后先挂人工确认窗口，未确认不自动摸牌',
        String(jlUse.pendingResponseQueue[0]?.context?.skillId ?? '') === 'wangjun_shan_jianlou_equip_confirm'
            && jlUseSelf.hand.length === 0,
        { pending: jlUse.pendingResponseQueue.map((p) => p.context?.skillId), hand: jlUseSelf.hand.map((c) => c.id) })
    handleRespond(jlUse, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('舰楼①：确认后才摸一张牌',
        jlUseSelf.hand.length === 1 && jlUseSelf.hand[0].id === 'jl-use-deck', jlUseSelf.hand.map((c) => c.id))

    const jlAiUse = prep(148138, ['wangjun_shan', 'liubei', 'zhangfei'])
    const pJlUse: any = {}
    respondSkillActivateConfirm(jlAiUse, AI_PLAYER_ID, {
        skillId: 'wangjun_shan_jianlou_equip_confirm',
        options: [{ action: 'confirm', label: '摸一张牌' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pJlUse)
    check('舰楼① AI：无代价摸牌确认发动', pJlUse.action === 'confirm', pJlUse)

    const jlImm = prep(148139, ['wangjun_shan', 'liubei', 'zhangfei'])
    const jlImmCard = equip('jl-imm-a', '八卦阵', CardSuit.CLUB, 2, 'armor')
    check('舰楼②即时触发：装备进入弃牌堆前没有待响应窗口',
        jlImm.pendingResponseQueue.length === 0)
    discardCardsOf(jlImm, jlImm.generals[1], [jlImmCard])
    check('舰楼②即时触发：装备牌一进入弃牌堆当刻立即挂确认窗口（无需等阶段/回合结束扫描）',
        String(jlImm.pendingResponseQueue[0]?.context?.skillId ?? '') === 'wangjun_shan_jianlou_gain_confirm'
            && jlImm.pendingResponseQueue[0]?.context?.wangjun_shan_jianlou_cardId === 'jl-imm-a',
        { pending: jlImm.pendingResponseQueue.map((p) => p.context?.skillId), discard: jlImm.discard.map((c) => c.id) })

    // ── 作者口径：所有进入弃牌堆的形式都要即时询问（使用/打出/判定/拼点/重铸/顶替装备/直接置入）──
    const hasJianlouAsk = (s: any, cardId: string) => s.pendingResponseQueue.some((p: any) =>
        String(p?.context?.skillId ?? '') === 'wangjun_shan_jianlou_gain_confirm'
        && p?.context?.wangjun_shan_jianlou_cardId === cardId)

    // 1) 使用结算后进入弃牌堆：装备牌作为【杀】使用结算后落弃牌堆（修复前直接 push 不触发钩子）
    {
        const s = prep(148140, ['wangjun_shan', 'liubei', 'zhangfei'])
        const actor = s.generals[1]
        const eq = equip('jl-use-eq', '青龙偃月刀', CardSuit.SPADE, 5, 'weapon')
        actor.hand = [eq]
        s.activeGeneralIndex = 1
        handleSlashUse(s, actor, eq as any, 0, [s.generals[2]], false)
        check('舰楼②覆盖-使用：装备牌作为【杀】使用结算后进入弃牌堆当刻挂询问',
            hasJianlouAsk(s, 'jl-use-eq') && s.discard.some((c) => c.id === 'jl-use-eq'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
    }

    // 2) 打出响应：神赵云【龙魂】将♣装备牌与♣牌当【闪】打出，装备牌进弃牌堆立即询问
    {
        const s = prep(148141, ['wangjun_shan', 'zhaoyun_shen', 'liubei'])
        const zy = s.generals[1]
        const eq = equip('jl-resp-eq', '八卦阵', CardSuit.CLUB, 2, 'armor')
        const mate = card('jl-resp-c2', BasicCardName.DODGE, CardSuit.CLUB, 4)
        zy.hand = [eq, mate]
        const pending: any = {
            type: ResponseType.DODGE,
            targetGeneralIndex: 1,
            context: { attackerGeneralIndex: 2, dodgesReceived: 0, requiredDodges: 2, attackCardId: 'jl-resp-slash' },
        }
        handleDodgeResponse(s, zy, pending, { cardIds: ['jl-resp-eq', 'jl-resp-c2'] } as any)
        check('舰楼②覆盖-打出：龙魂把装备牌当【闪】打出进弃牌堆当刻挂询问',
            hasJianlouAsk(s, 'jl-resp-eq') && s.discard.some((c) => c.id === 'jl-resp-eq'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), hand: zy.hand.map((c) => c.id), discard: s.discard.map((c) => c.id) })
    }

    // 3) 判定牌：牌堆顶装备牌作为判定牌进入弃牌堆立即询问
    {
        const s = prep(148142, ['wangjun_shan', 'liubei', 'zhangfei'])
        s.deck = [equip('jl-judge-eq', '仁王盾', CardSuit.CLUB, 2, 'armor')]
        performSkillJudge(s, s.generals[1], 'test_judge' as any, '舰楼测试判定', {})
        check('舰楼②覆盖-判定：判定牌（装备牌）进入弃牌堆当刻挂询问',
            hasJianlouAsk(s, 'jl-judge-eq') && s.discard.some((c) => c.id === 'jl-judge-eq'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
    }

    // 4) 拼点牌：装备牌作为拼点牌进入弃牌堆立即询问
    {
        const s = prep(148143, ['wangjun_shan', 'liubei', 'zhangfei'])
        const initiator = s.generals[1]
        const opponent = s.generals[2]
        const eq = equip('jl-pd-eq', '青龙偃月刀', CardSuit.SPADE, 8, 'weapon')
        const oppCard = card('jl-pd-other', BasicCardName.ATTACK, CardSuit.HEART, 6)
        s.pindian = { initiatorIndex: 1, opponentIndex: 2, skillId: 'test', skillName: '拼点', stage: 'compare' } as any
        resolvePindian(s, eq, oppCard)
        check('舰楼②覆盖-拼点：拼点牌（装备牌）进入弃牌堆当刻挂询问',
            hasJianlouAsk(s, 'jl-pd-eq') && s.discard.some((c) => c.id === 'jl-pd-eq'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
        void initiator; void opponent
    }

    // 5) 重铸：装备牌重铸进入弃牌堆立即询问
    {
        const s = prep(148144, ['wangjun_shan', 'liubei', 'zhangfei'])
        const owner = s.generals[1]
        const eq = equip('jl-recast-eq', '八卦阵', CardSuit.CLUB, 2, 'armor')
        owner.hand = [eq]
        s.deck = [peach('jl-recast-draw')]
        const ok = recastYanghuCard(s, owner, 'jl-recast-eq')
        check('舰楼②覆盖-重铸：装备牌重铸进入弃牌堆当刻挂询问',
            ok && hasJianlouAsk(s, 'jl-recast-eq') && s.discard.some((c) => c.id === 'jl-recast-eq'),
            { ok, pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
    }

    // 6) 顶替装备：使用新装备替换旧装备，旧装备牌进入弃牌堆立即询问
    {
        const s = prep(148145, ['wangjun_shan', 'liubei', 'zhangfei'])
        const user = s.generals[1]
        const oldEq = equip('jl-replace-old', '八卦阵', CardSuit.CLUB, 2, 'armor')
        const newEq = equip('jl-replace-new', '仁王盾', CardSuit.CLUB, 2, 'armor')
        user.equip.armor = oldEq as any
        user.hand = [newEq]
        handleEquipCard(s, user, newEq as any, 0)
        check('舰楼②覆盖-顶替装备：旧装备进入弃牌堆当刻挂询问',
            hasJianlouAsk(s, 'jl-replace-old') && s.discard.some((c) => c.id === 'jl-replace-old'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
    }

    // 7) 直接置入弃牌堆 / 技能弃置：非统一弃牌原语的直接技能弃牌也要触发
    {
        const s = prep(148146, ['wangjun_shan', 'liubei', 'zhangfei'])
        const eq = equip('jl-skill-eq', '白银狮子', CardSuit.SPADE, 1, 'armor')
        s.generals[1].hand = [eq]
        s.generals[1].hand = []
        discardCardsOf(s, s.generals[1], [eq])
        check('舰楼②覆盖-技能弃置：非装备区技能弃置装备牌立即挂询问',
            hasJianlouAsk(s, 'jl-skill-eq') && s.discard.some((c) => c.id === 'jl-skill-eq'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
    }

    // 8) 转化后的装备牌（原类别为装备）进入弃牌堆也认作装备牌
    {
        const s = prep(148147, ['wangjun_shan', 'liubei', 'zhangfei'])
        const eq = equip('jl-orig-eq', '八卦阵', CardSuit.CLUB, 2, 'armor')
        const converted = { ...eq, name: BasicCardName.ATTACK, category: CardCategory.BASIC, originalCategory: CardCategory.EQUIPMENT, virtual: false } as any
        delete converted.equipSlot
        s.generals[1].hand = [converted]
        handleSlashUse(s, s.generals[1], converted, 0, [s.generals[2]], false)
        check('舰楼②覆盖-转化牌：原为装备的转化牌进入弃牌堆仍按装备牌即时询问',
            hasJianlouAsk(s, 'jl-orig-eq') && s.discard.some((c) => c.id === 'jl-orig-eq'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
    }

    // 9) 技能转化的装备牌（直接 push 路径）：黄祖【精弓】将装备牌当【杀】使用，装备牌进弃牌堆立即询问
    {
        const s = prep(148148, ['wangjun_shan', 'huangzu', 'liubei'])
        const hz = s.generals[1]
        const eq = equip('jl-jinggong-eq', '青龙偃月刀', CardSuit.SPADE, 5, 'weapon')
        hz.hand = [eq]
        s.activeGeneralIndex = 1
        s.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: 1,
            context: {
                skillId: 'huangzu_jinggong_target',
                huangzu_jinggong_cardId: 'jl-jinggong-eq',
                candidateIndices: [0, 2],
            },
        } as any)
        handleRespond(s, AI_PLAYER_ID, { targetIndices: [2] } as any)
        check('舰楼②覆盖-技能转化：精弓把装备牌当【杀】使用进弃牌堆当刻挂询问',
            hasJianlouAsk(s, 'jl-jinggong-eq') && s.discard.some((c) => c.id === 'jl-jinggong-eq'),
            { pending: s.pendingResponseQueue.map((p) => p.context?.skillId), discard: s.discard.map((c) => c.id) })
    }
}

finishChecks('brawl-offense-88')
