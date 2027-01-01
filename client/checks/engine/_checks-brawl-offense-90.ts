/**
 * 第一百一十二批：SP郭嘉【论世】/ 司马懿-竞【藏器】/ 闪司马懿【鹰视】/ 徐夫人【至柔】AI 策略。
 * 覆盖确认 / 选牌 / 排列 / 主动报价取舍；人工选择窗口保持原样。断言在补齐 AI 前会失败。
 *
 * 归属核对：
 * - 论世（guojia_sp_lunshi）：已有专属无懈响应分支（local-ai.ts 无懈窗口），本批只补资格回归断言。
 * - 藏器（simayi_jing_cangqi）：确认与拿牌复用共享 simayi_fankui 分支（pending context 沿用 fankui 入口），
 *   本批补共享分支回归断言；矫诏升级在确认结算内自动完成，AI 无可选口径。
 * - 鹰视（simayi_shan_yingshi）：排列分支按下家阵营取舍——队友置顶留好牌，敌人置顶塞废牌。
 * - 至柔（xufuren_zhiro）：出牌阶段把【闪】转成【杀】/【桃】/【无中生有】，按局面收益报价。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { canUseGuojiaSpLunshiAsNegate } from '../../src/engine/card-utils'
import { XUFUREN_DONGGANG, XUFUREN_ZHIRU } from '../../src/engine/game-actions/zaozhi-skills'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百一十二批：论世 / 藏器 / 鹰视 / 至柔 AI]')

/** 3v3 夹具：冷方 0/1/2（AI_PLAYER_ID，己方），暖方 3/4/5（敌人），空牌堆。 */
function prep(seed: number, aiIds: string[]) {
    const s: any = build(['caocao', 'guojia', 'machao'], aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.phase = 'playing' as any
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.attackUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.chained = false
        g.skillsUsedThisTurn = []
    }
    return s
}

const slash = (id: string, suit = CardSuit.SPADE, v = 7) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit = CardSuit.CLUB, v = 4) => card(id, BasicCardName.DODGE, suit, v)
const peach = (id: string, suit = CardSuit.HEART, v = 3) => card(id, BasicCardName.PEACH, suit, v)

/** 直接调 respondSkillInteractions，返回 payload。 */
const interact = (s: any, type: ResponseType, ctx: Record<string, unknown>, targetIndex = 0): any => {
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID,
        { type, targetGeneralIndex: targetIndex } as any, ctx as any, targetIndex, payload, [], {})
    return payload
}

// ── 论世（guojia_sp_lunshi）：资格回归——黑色手牌数=红色手牌数、无懈窗口有效、未被退势封死才可发动 ──
{
    // ① 黑红各一张 + 窗口有效 → 可发动
    const s1 = prep(150100, ['guojia_sp', 'liubei', 'zhangfei'])
    s1.generals[0].hand = [slash('ls-b1', CardSuit.SPADE, 7), peach('ls-r1', CardSuit.HEART, 3)]
    s1.negateWindow = { lunshiEligible: true }
    check('论世 AI：黑红手牌数相等且窗口有效时可响应',
        canUseGuojiaSpLunshiAsNegate(s1, s1.generals[0]) === true)

    // ② 黑色两张、红色零张 → 不可发动
    const s2 = prep(150101, ['guojia_sp', 'liubei', 'zhangfei'])
    s2.generals[0].hand = [slash('ls-b2a', CardSuit.SPADE, 7), slash('ls-b2b', CardSuit.CLUB, 8)]
    s2.negateWindow = { lunshiEligible: true }
    check('论世 AI：黑红手牌数不等时不可发动',
        canUseGuojiaSpLunshiAsNegate(s2, s2.generals[0]) === false)

    // ③ 窗口未标记 eligible → 不可发动
    const s3 = prep(150102, ['guojia_sp', 'liubei', 'zhangfei'])
    s3.generals[0].hand = [slash('ls-b3', CardSuit.SPADE, 7), peach('ls-r3', CardSuit.HEART, 3)]
    s3.negateWindow = { lunshiEligible: false }
    check('论世 AI：无懈窗口未生效时不可发动',
        canUseGuojiaSpLunshiAsNegate(s3, s3.generals[0]) === false)

    // ④ 手牌为空 → 不可发动
    const s4 = prep(150103, ['guojia_sp', 'liubei', 'zhangfei'])
    s4.negateWindow = { lunshiEligible: true }
    check('论世 AI：空手牌时不可发动',
        canUseGuojiaSpLunshiAsNegate(s4, s4.generals[0]) === false)
}

// ── 藏器（simayi_jing_cangqi）：复用共享 fankui 分支——敌方来源确认拿牌，队友来源放弃；拿牌挑高价值 ──
{
    // ① 伤害来源为敌方且有牌 → 确认发动
    const s1 = prep(150110, ['simayi_jing', 'liubei', 'zhangfei'])
    s1.generals[3].hand = [slash('cq-f3a'), peach('cq-f3b')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID,
        { skillId: 'simayi_fankui', sourceGeneralIndex: 3 } as any, 0, p1)
    check('藏器 AI：伤害来源为敌方时确认拿牌', p1.action === 'confirm', p1)

    // ② 伤害来源为队友（有牌）→ 放弃，不拿队友的牌
    const s2 = prep(150111, ['simayi_jing', 'liubei', 'zhangfei'])
    s2.generals[1].hand = [peach('cq-a1')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID,
        { skillId: 'simayi_fankui', sourceGeneralIndex: 1 } as any, 0, p2)
    check('藏器 AI：伤害来源为队友时放弃', p2.action === 'decline', p2)

    // ③ 敌方来源拿牌：优先取保留价值更高的【桃】
    const s3 = prep(150112, ['simayi_jing', 'liubei', 'zhangfei'])
    s3.generals[3].hand = [slash('cq-p3a'), peach('cq-p3b')]
    const p3 = interact(s3, ResponseType.SKILL_FANKUI_PICK,
        { skillId: 'simayi_fankui', sourceGeneralIndex: 3 })
    check('藏器 AI：从敌方优先拿保留价值更高的牌', p3.cardId === 'cq-p3b', p3)
}

// ── 鹰视（simayi_shan_yingshi）：观星排列按下家阵营取舍——队友摸到好牌，敌人摸到废牌 ──
{
    // ① 下家（座位 1）是队友：高价值【桃】置顶留给队友，杀置底
    const s1 = prep(150120, ['simayi_shan', 'liubei', 'zhangfei'])
    s1.generals[1].alive = true
    s1.generals[2].alive = true
    const cards1 = [peach('ys-peach'), slash('ys-slash')]
    s1.generals[0].hand = cards1
    const p1 = interact(s1, ResponseType.SKILL_GUANXING_ARRANGE,
        { mode: 'yingshi', guanxingCards: cards1 })
    check('鹰视 AI：下家为队友时高价值牌置顶', p1.topCardIds?.[0] === 'ys-peach', p1)

    // ② 队友 1/2 均阵亡，下家（座位 3）是敌人：低价值【杀】置顶塞给敌人，桃置底
    const s2 = prep(150121, ['simayi_shan', 'liubei', 'zhangfei'])
    s2.generals[1].alive = false
    s2.generals[2].alive = false
    const cards2 = [peach('ys2-peach'), slash('ys2-slash')]
    s2.generals[0].hand = cards2
    const p2 = interact(s2, ResponseType.SKILL_GUANXING_ARRANGE,
        { mode: 'yingshi', guanxingCards: cards2 })
    check('鹰视 AI：下家为敌人时低价值牌置顶', p2.topCardIds?.[0] === 'ys2-slash', p2)
}

// ── 至柔（xufuren_zhiro）：把【闪】转成杀 / 桃 / 无中，按局面收益报价 ──

/** 枚举当前出牌阶段候选，返回 key 含 xufuren_zhiro 的选项。 */
function zhiruOptions(s: any): any[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    return (aiState.collectedPlayOptions ?? [])
        .filter((o: any) => String(o.key).includes('xufuren_zhiro'))
}

function zhiruOption(s: any, asName: string): any | undefined {
    return zhiruOptions(s).find((o: any) => o.act?.extra?.xufurenAs === asName)
}

{
    // ① 残血、本回合出杀次数已满：把闪当【桃】自救，目标自己
    const s1 = prep(150130, ['xufuren', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 2; s1.generals[0].maxHp = 3
    s1.generals[0].hand = [dodge('zr-dodge1')]
    s1.attackUsedThisTurn = 99
    const o1 = zhiruOption(s1, BasicCardName.PEACH)
    check('至柔 AI：残血且出杀次数已满时报价【桃】自救', !!o1,
        zhiruOptions(s1).map((o: any) => `${o.key}:${JSON.stringify(o.act)}`))
    if (o1) {
        check('至柔 AI：桃目标为自己', o1.act.targetIndices?.[0] === 0, o1.act)
        check('至柔 AI：支付的牌为所选【闪】', o1.act.cardIds?.[0] === 'zr-dodge1', o1.act)
    }
}

{
    // ② 健康、有可打到的敌人、出杀次数未满：把闪当【杀】打敌人
    const s2 = prep(150131, ['xufuren', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 3; s2.generals[0].maxHp = 3
    s2.generals[0].hand = [dodge('zr-dodge2')]
    // 座位 5 与 0 相邻，默认距离 1 可达
    s2.generals[5].hp = 3; s2.generals[5].hand = [slash('zr-foe5')]
    const o2 = zhiruOption(s2, BasicCardName.ATTACK)
    check('至柔 AI：有可达敌人时报价【杀】', !!o2,
        zhiruOptions(s2).map((o: any) => `${o.key}:${JSON.stringify(o.act)}`))
    if (o2) {
        check('至柔 AI：杀目标为敌方角色', Number(o2.act.targetIndices?.[0]) >= 3, o2.act)
        check('至柔 AI：支付的牌为所选【闪】', o2.act.cardIds?.[0] === 'zr-dodge2', o2.act)
    }
}

{
    // ③ 健康、出杀次数已满：把闪当【无中生有】过牌，目标自己
    const s3 = prep(150132, ['xufuren', 'liubei', 'zhangfei'])
    s3.generals[0].hp = 3; s3.generals[0].maxHp = 3
    s3.generals[0].hand = [dodge('zr-dodge3')]
    s3.attackUsedThisTurn = 99
    const o3 = zhiruOption(s3, TrickCardName.DRAW_TWO)
    check('至柔 AI：健康且无杀可出时报价【无中生有】', !!o3,
        zhiruOptions(s3).map((o: any) => `${o.key}:${JSON.stringify(o.act)}`))
    if (o3) check('至柔 AI：无中目标为自己', o3.act.targetIndices?.[0] === 0, o3.act)
}

{
    // ④ 至柔已被自身失效效果封死：不再报价
    const s4 = prep(150133, ['xufuren', 'liubei', 'zhangfei'])
    s4.generals[0].hp = 3; s4.generals[0].maxHp = 3
    s4.generals[0].hand = [dodge('zr-dodge4')]
    s4.generals[0].xufurenDisableSkill = XUFUREN_ZHIRU
    s4.generals[0].xufurenDisableRemaining = 1
    check('至柔 AI：技能被封死时不报价', zhiruOptions(s4).length === 0)
}

// ── 至柔扩展（作者新口径）：补齐酒/决斗/拆顺/借刀等转化出口；失效技能按局面选择而非固定动刚 ──
{
    const s = prep(150134, ['xufuren', 'liubei', 'zhangfei'])
    s.generals[0].hp = 3; s.generals[0].maxHp = 3
    s.generals[0].hand = [dodge('zr-x-dodge'), slash('zr-x-slash')]
    s.attackUsedThisTurn = 0
    s.generals[3].hp = 2; s.generals[3].hand = [slash('zr-x-f3')]
    s.generals[3].equip = { weapon: card('zr-x-w3', '青釭剑' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: 'weapon' }) } as any
    s.generals[4].hp = 4; s.generals[4].hand = [slash('zr-x-f4')]
    s.generals[5].hp = 2; s.generals[5].hand = [slash('zr-x-f5'), slash('zr-x-f5b')]
    const w = zhiruOption(s, BasicCardName.WINE)
    check('至柔 AI：有额外【杀】且敌人残血时报价【酒】', !!w,
        zhiruOptions(s).map((o: any) => `${o.key}:${JSON.stringify(o.act?.extra)}`))
    check('至柔 AI：补齐【决斗】转化报价并指向敌方', !!zhiruOption(s, TrickCardName.DUEL)
        && zhiruOption(s, TrickCardName.DUEL)!.act.targetIndices?.[0] >= 3, zhiruOption(s, TrickCardName.DUEL)?.act)
    check('至柔 AI：补齐【过河拆桥】转化报价并指向有牌敌方', !!zhiruOption(s, TrickCardName.DISMANTLE)
        && zhiruOption(s, TrickCardName.DISMANTLE)!.act.targetIndices?.[0] >= 3, zhiruOption(s, TrickCardName.DISMANTLE)?.act)
    check('至柔 AI：补齐【顺手牵羊】转化报价并指向距离 1 敌方', !!zhiruOption(s, TrickCardName.STEAL)
        && zhiruOption(s, TrickCardName.STEAL)!.act.targetIndices?.[0] === 5, zhiruOption(s, TrickCardName.STEAL)?.act)
    const bw = zhiruOption(s, TrickCardName.BORROW_SWORD)
    check('至柔 AI：补齐【借刀杀人】转化报价并选带武器敌方 + 另一敌人',
        !!bw && bw.act.targetIndices?.[0] === 3 && bw.act.targetIndices?.length === 2 && bw.act.targetIndices?.[1] !== 3, bw?.act)
    check('至柔 AI：牌堆顶无可用牌时失效对象选【动刚】而非固定口径',
        !!w && w.act.extra?.xufurenDisableSkill === XUFUREN_DONGGANG, w?.act.extra)

    // 牌堆顶是【桃】（动刚有用）且手里没有第二张【闪】：失效对象改选【至柔】，保留动刚
    const s2 = prep(150135, ['xufuren', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 3; s2.generals[0].maxHp = 3
    s2.generals[0].hand = [dodge('zr-y-dodge')]
    s2.attackUsedThisTurn = 99
    s2.discard = [peach('zr-y-top-peach')]
    const o2 = zhiruOption(s2, TrickCardName.DRAW_TWO)
    check('至柔 AI：牌堆顶【桃】可用且有动刚价值时，失效对象按局面改选【至柔】',
        !!o2 && o2.act.extra?.xufurenDisableSkill === XUFUREN_ZHIRU, o2?.act.extra)
}

finishChecks('第一百一十二批：论世 / 藏器 / 鹰视 / 至柔 AI 检查')
