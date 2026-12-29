/**
 * 曹芳【惊惧】响应链：闪 / 万箭齐发 / 濒死桃酒响应中人工选牌、选项窗口、AI 选牌与选项。
 * 修复前：惊惧只能在曹芳出牌阶段主动发动，响应窗口不可用；本片断言在修复前会失败。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { respondDodgeOrAoe, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { bestSaveMethod } from '../../src/engine/ai-respond-helpers'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十二批：曹芳惊惧响应链 / 主公技 AI]')

function prep(humanIds: string[], aiIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) {
        g.hand = []
        g.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
        g.judgeZone = []
        g.xumouCards = []
        g.flipped = false; g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
        g.hp = g.maxHp
    }
    return s
}

const judgeCard = (id: string, name = TrickCardName.OVERINDULGENCE) =>
    card(id, name, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'delayed' })
const xumouCard = (id: string) => card(id, TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK)
const slashCard = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)

function pushDodge(s: any, targetIndex = 3) {
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: targetIndex,
        context: {
            attackerGeneralIndex: targetIndex === 3 ? 0 : 3,
            requiredDodges: 1,
            dodgesReceived: 0,
            attackCard: slashCard('slash-1'),
        },
    }]
}

function pushAoeDodge(s: any, targetIndex = 3) {
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_DODGE,
        targetGeneralIndex: targetIndex,
        context: {
            sourceGeneralIndex: targetIndex === 3 ? 0 : 3,
            sourceCardId: 'aoe-1',
            trickCardName: TrickCardName.ARROWS,
        },
    }]
}

function pushPeachAsk(s: any, askerIndex: number, dyingIndex: number) {
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: askerIndex,
        context: {
            attackerGeneralIndex: 0,
            dyingGeneralIndex: dyingIndex,
            remainingAskers: [],
            neededHp: 1,
        },
    }]
}

// ── 1. 闪响应：人工选牌 → 移牌 → 选项窗口 → 视为【闪】 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 120001)
    const cf = s.generals[3]
    const enemy = s.generals[0]
    enemy.judgeZone = [judgeCard('j1'), judgeCard('j2')]
    enemy.xumouCards = [xumouCard('xm1')]
    pushDodge(s)
    const start: any = handleRespond(s, 'human', { action: 'caofang_jingju' } as any)
    check('惊惧响应：闪响应可发起并打开人工选牌窗口',
        !(start && 'error' in start) && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD
        && (s.pendingResponseQueue[0] as any).context?.skillId === 'caofang_jingju_pick',
        { start, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    const pickP = s.pendingResponseQueue[0] as any
    check('惊惧响应：候选牌来自其他角色判定区/蓄谋区',
        ['j1', 'j2', 'xm1'].every(id => (pickP.context?.candidateCardIds ?? []).includes(id)),
        pickP.context?.candidateCardIds)
    // 人工选一张判定牌
    const pickRes: any = handleRespond(s, 'human', { cardIds: ['j2'] } as any)
    check('惊惧响应：人工所选判定牌被移入曹芳判定区',
        !(pickRes && 'error' in pickRes) && !enemy.judgeZone.some(c => c.id === 'j2') && cf.judgeZone.some(c => c.id === 'j2'),
        { pickRes, enemyJudge: enemy.judgeZone.map(c => c.id), cfJudge: cf.judgeZone.map(c => c.id) })
    const optP = s.pendingResponseQueue[0] as any
    check('惊惧响应：移牌后保留“视为使用基本牌”选项窗口',
        optP?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && optP.context?.skillId === 'caofang_jingju_response_use'
        && (optP.context?.options ?? []).some((o: any) => o.action === 'dodge')
        && (optP.context?.options ?? []).some((o: any) => o.action === 'decline'),
        optP?.context)
    const finish: any = handleRespond(s, 'human', { action: 'dodge' } as any)
    check('惊惧响应：选择视为【闪】后成功防御并恢复响应结算',
        !(finish && 'error' in finish)
        && s.log.some((e: any) => String(e.text ?? '').includes('【惊惧】视为使用【闪】'))
        && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        { finish, log: s.log.map((e: any) => e.text).slice(-4), queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

// ── 2. 选项窗口放弃：不自动出闪，原响应询问仍在 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 120002)
    const cf = s.generals[3]
    s.generals[0].judgeZone = [judgeCard('j1')]
    pushDodge(s)
    handleRespond(s, 'human', { action: 'caofang_jingju' } as any)
    handleRespond(s, 'human', { cardIds: ['j1'] } as any)
    const decline: any = handleRespond(s, 'human', { action: 'decline' } as any)
    check('惊惧响应：选项窗口放弃后保留原闪响应等待玩家决定',
        !(decline && 'error' in decline)
        && s.pendingResponseQueue[0]?.type === ResponseType.DODGE
        && cf.judgeZone.some(c => c.id === 'j1'),
        { decline, queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

// ── 3. 多来源人工选牌：可选队友蓄谋牌并移走 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 120003)
    const cf = s.generals[3]
    const ally = s.generals[4]
    s.generals[0].judgeZone = [judgeCard('j1')]
    ally.xumouCards = [xumouCard('ally-xm')]
    pushDodge(s)
    handleRespond(s, 'human', { action: 'caofang_jingju' } as any)
    const pickP = s.pendingResponseQueue[0] as any
    check('惊惧响应：多来源候选同时列出队友蓄谋牌',
        (pickP.context?.candidateCardIds ?? []).includes('ally-xm')
        && (pickP.context?.candidateCardIds ?? []).includes('j1'),
        pickP.context?.candidateCardIds)
    handleRespond(s, 'human', { cardIds: ['ally-xm'] } as any)
    check('惊惧响应：人工选队友蓄谋牌也会移入曹芳判定区',
        ally.xumouCards.length === 0 && cf.judgeZone.some(c => c.id === 'ally-xm'),
        { ally: ally.xumouCards, cf: cf.judgeZone.map(c => c.id) })
}

// ── 4. 万箭齐发闪响应：走同一套选牌与选项结算 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 120004)
    s.generals[0].xumouCards = [xumouCard('xm-aoe')]
    pushAoeDodge(s)
    const start: any = handleRespond(s, 'human', { action: 'caofang_jingju' } as any)
    check('惊惧响应：万箭齐发（AOE_DODGE）也可发起',
        !(start && 'error' in start) && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD,
        start)
    handleRespond(s, 'human', { cardIds: ['xm-aoe'] } as any)
    const optP = s.pendingResponseQueue[0] as any
    check('惊惧响应：万箭齐发选项窗口仍保留',
        optP?.context?.skillId === 'caofang_jingju_response_use'
        && (optP.context?.options ?? []).some((o: any) => o.action === 'dodge'),
        optP?.context)
    const finish: any = handleRespond(s, 'human', { action: 'dodge' } as any)
    check('惊惧响应：万箭齐发视为【闪】后结算并清除响应',
        !(finish && 'error' in finish)
        && s.log.some((e: any) => String(e.text ?? '').includes('抵挡万箭齐发'))
        && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.AOE_DODGE),
        { finish, log: s.log.map((e: any) => e.text).slice(-4), queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

// ── 5. 濒死自救：桃/酒选项窗口；选桃与选酒各自恢复体力 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 120005)
    const cf = s.generals[3]
    s.generals[0].judgeZone = [judgeCard('j-peach')]
    cf.hp = 0
    pushPeachAsk(s, 3, 3)
    const start: any = handleRespond(s, 'human', { action: 'caofang_jingju' } as any)
    check('惊惧响应：濒死求桃窗口可发起',
        !(start && 'error' in start) && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD,
        start)
    handleRespond(s, 'human', { cardIds: ['j-peach'] } as any)
    const optP = s.pendingResponseQueue[0] as any
    check('惊惧响应：自救濒死时选项窗口同时提供【桃】与【酒】',
        optP?.context?.skillId === 'caofang_jingju_response_use'
        && (optP.context?.options ?? []).some((o: any) => o.action === 'peach')
        && (optP.context?.options ?? []).some((o: any) => o.action === 'wine'),
        optP?.context)
    const done: any = handleRespond(s, 'human', { action: 'peach' } as any)
    check('惊惧响应：视为【桃】自救回复至 1 并清除询问',
        !(done && 'error' in done) && cf.hp === 1
        && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_SAVE_ASK),
        { done, hp: cf.hp, queue: s.pendingResponseQueue.map((p: any) => p.type) })
}
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 120006)
    const cf = s.generals[3]
    s.generals[0].judgeZone = [judgeCard('j-wine')]
    cf.hp = 0
    pushPeachAsk(s, 3, 3)
    handleRespond(s, 'human', { action: 'caofang_jingju' } as any)
    handleRespond(s, 'human', { cardIds: ['j-wine'] } as any)
    const done: any = handleRespond(s, 'human', { action: 'wine' } as any)
    check('惊惧响应：自救濒死时也可视为【酒】回复体力',
        !(done && 'error' in done) && cf.hp === 1
        && s.log.some((e: any) => String(e.text ?? '').includes('【惊惧】视为使用【酒】')),
        { done, hp: cf.hp, log: s.log.map((e: any) => e.text).slice(-3) })
}

// ── 6. 救援其他濒死队友：选项只给【桃】，不提供自救【酒】 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 120007)
    const ally = s.generals[4]
    ally.hp = 0
    s.generals[0].judgeZone = [judgeCard('j-ally')]
    pushPeachAsk(s, 3, 4)
    handleRespond(s, 'human', { action: 'caofang_jingju' } as any)
    handleRespond(s, 'human', { cardIds: ['j-ally'] } as any)
    const optP = s.pendingResponseQueue[0] as any
    check('惊惧响应：救队友时选项窗口不提供【酒】',
        optP?.context?.skillId === 'caofang_jingju_response_use'
        && (optP.context?.options ?? []).some((o: any) => o.action === 'peach')
        && !(optP.context?.options ?? []).some((o: any) => o.action === 'wine'),
        optP?.context?.options)
    const done: any = handleRespond(s, 'human', { action: 'peach' } as any)
    check('惊惧响应：视【桃】救活队友并清除询问',
        !(done && 'error' in done) && ally.hp === 1
        && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_SAVE_ASK),
        { done, hp: ally.hp })
}

// ── 7. AI：闪响应有敌方蓄谋牌时优先惊惧；AI 选牌与选项窗口 ──
{
    const s = prep(['caocao', 'zhenji', 'guojia'], ['caofang', 'liubei', 'guanyu'], 120008)
    const cf = s.generals[0]
    const enemy = s.generals[3]
    enemy.xumouCards = [xumouCard('ai-xm')]
    enemy.judgeZone = [judgeCard('ai-j')]
    cf.hand = [card('ai-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pending: any = {
        type: ResponseType.DODGE, targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0, attackCard: slashCard('ai-slash') },
    }
    const payload: any = {}
    respondDodgeOrAoe(s, AI_PLAYER_ID, pending, pending.context, 0, payload, [], {})
    check('惊惧 AI：手牌有闪但敌方有蓄谋牌时优先发动惊惧',
        payload.action === 'caofang_jingju', payload)

    const pickPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caofang_jingju_pick',
        caofang_jingju_response_mode: 'dodge',
        candidateCardIds: ['ai-xm', 'ai-j'],
    } as any, 0, pickPayload)
    check('惊惧 AI：响应选牌优先敌方蓄谋牌',
        Array.isArray(pickPayload.cardIds) && pickPayload.cardIds[0] === 'ai-xm', pickPayload)

    const optPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caofang_jingju_response_use',
        options: [{ action: 'dodge' }, { action: 'decline' }],
        caofang_jingju_response_mode: 'dodge',
    } as any, 0, optPayload)
    check('惊惧 AI：响应选项窗口选择视为【闪】', optPayload.action === 'dodge', optPayload)

    const winePayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caofang_jingju_response_use',
        options: [{ action: 'peach' }, { action: 'wine' }, { action: 'decline' }],
        caofang_jingju_response_mode: 'peach',
        caofang_jingju_response_selfDying: true,
    } as any, 0, winePayload)
    check('惊惧 AI：濒死自救且手里无杀时选择视为【酒】', winePayload.action === 'wine', winePayload)

    const saveMethod = bestSaveMethod(s, 0, 1, AI_PLAYER_ID)
    check('惊惧 AI：求桃时把惊惧列为可用救援方式',
        saveMethod?.action === 'caofang_jingju' || saveMethod?.label === '惊惧', saveMethod)
}

finishChecks('brawl-offense-60')