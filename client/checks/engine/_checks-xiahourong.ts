/**
 * 夏侯荣 · 奋剑。
 *
 * 覆盖：定义与池成员；【决斗】分支只能指向其他角色、发动后不弃牌即视为使用一张【决斗】
 * 且令自己本回合受到的伤害+1、同回合不能再用；帷幕拦不住无色【决斗】（目标因空城等被拒时仍不算发动）；
 * 回合推进后两条分支各自恢复；【桃】分支在其他角色濒死时询问、确认后回复 1 点体力并撤回濒死询问、
 * 同回合不能再用，自己濒死时不会问自己。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill, negateWindowTimeout } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { clearDyingRescuePrompts } from '../../src/engine/game-actions/dying'
import { pendingCtx } from '../../src/engine/pending-context'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)

const findDuel = (state: any) =>
    state.pendingResponseQueue.find((p: any) => p.type === ResponseType.ATTACK_DUEL)
const findPeachAsk = (state: any) =>
    state.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK)

// build(humanIds, aiIds)：generals[0..2] 是第一个参数的对手，[3..5] 是第二个参数（己方）
const setup = () => {
    const s: any = build(['xiahourong', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'])
    const xr = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 21
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    return { s, xr, foe: s.generals[0] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('xiahourong')!
    check('夏侯荣：体力上限4、势力魏', def?.maxHp === 4 && def?.kingdom === 'wei', `${def?.maxHp}/${def?.kingdom}`)
    check('夏侯荣：一个技能', def?.skills.map(s => s.id).join(',') === 'xiahourong_fenjian',
        def?.skills.map(s => s.id))
    check('夏侯荣在乱斗池', BRAWL_POOL_IDS.includes('xiahourong'))
}

// ── ②：决斗分支——目标只能是其他角色 ────────────────────
{
    const { s, xr } = setup()
    const noTarget = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahourong_fenjian', targetIndices: [] } as any)
    check('奋剑【决斗】：不选目标被拒', !!(noTarget && 'error' in noTarget), noTarget)
    const selfTarget = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahourong_fenjian', targetIndices: [3] } as any)
    check('奋剑【决斗】：不能选自己', !!(selfTarget && 'error' in selfTarget), selfTarget)
    check('奋剑【决斗】：被拒不留代价', xr.fenjianPenaltyTurn === undefined && xr.fenjianDuelTurn === undefined,
        `${xr.fenjianDuelTurn}/${xr.fenjianPenaltyTurn}`)
}

// ── ③：决斗分支——不弃牌即视为使用【决斗】，并挂上+1代价 ──
{
    const { s, xr, foe } = setup()
    xr.hand = [dodge('xr-h1', CardSuit.HEART), dodge('xr-h2', CardSuit.DIAMOND)]
    foe.hand = [dodge('foe-h1', CardSuit.CLUB)]
    const handBefore = xr.hand.length
    const result = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahourong_fenjian', targetIndices: [0] } as any)
    check('奋剑【决斗】：发动成功', !(result && 'error' in result), result)
    // 虚拟【决斗】同样要过无懈窗口；这里全部放弃
    negateWindowTimeout(s)
    check('奋剑【决斗】：不需要弃牌', xr.hand.length === handBefore, `${handBefore} -> ${xr.hand.length}`)
    const duel = findDuel(s)
    check('奋剑【决斗】：生成了视为使用的【决斗】', !!duel, queue(s))
    check('奋剑【决斗】：决斗交给目标先响应', duel?.targetGeneralIndex === 0, duel?.targetGeneralIndex)
    check('奋剑【决斗】：记下本回合的代价与次数',
        xr.fenjianPenaltyTurn === 21 && xr.fenjianDuelTurn === 21,
        `${xr.fenjianDuelTurn}/${xr.fenjianPenaltyTurn}`)
    // 目标没有【杀】→ 放弃 → 受到 1 点伤害
    const foeHp = foe.hp
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('奋剑【决斗】：目标答不出【杀】受到1点伤害', foe.hp === foeHp - 1, `${foeHp} -> ${foe.hp}`)
    // 同回合第二次被拒
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahourong_fenjian', targetIndices: [0] } as any)
    check('奋剑【决斗】：本回合限一次', !!(again && 'error' in again), again)
}

// ── ④：+1 代价——本回合受到的伤害+1，回合推进后失效 ──────
{
    const { s, xr, foe } = setup()
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahourong_fenjian', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    // 决斗询问留着，直接结算伤害
    s.pendingResponseQueue = []
    const hpBefore = xr.hp
    dealDamage(s, foe, xr, 1)
    check('奋剑：本回合受到的伤害+1（1 点变 2 点）', xr.hp === hpBefore - 2, `${hpBefore} -> ${xr.hp}`)
    // 换回合：代价失效
    s.turnSerial = 22
    const hpAfter = xr.hp
    dealDamage(s, foe, xr, 1)
    check('奋剑：回合推进后伤害不再+1', xr.hp === hpAfter - 1, `${hpAfter} -> ${xr.hp}`)
}

// ── ⑤：帷幕拦不住无色【决斗】（原文「你视为使用之」⇒ 凭空视为使用，无色）──
{
    // 己方（humanIds）在 3..5，对手（aiIds）在 0..2：发动者必须是 3 号位的夏侯荣
    const s: any = build(['xiahourong', 'huatuo', 'sunquan'], ['jiaxu', 'zhenji', 'guojia'])
    const xr = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 23
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahourong_fenjian', targetIndices: [0] } as any)
    check('奋剑【决斗】：帷幕角色也能被无色【决斗】指定', !(res && 'error' in res), res)
    check('奋剑【决斗】：对帷幕发动照常挂代价',
        xr.fenjianPenaltyTurn === 23 && xr.fenjianDuelTurn === 23,
        `${xr.fenjianDuelTurn}/${xr.fenjianPenaltyTurn}`)
    negateWindowTimeout(s)
    check('奋剑【决斗】：对帷幕也生成了【决斗】询问', !!findDuel(s), queue(s))
}

// ── ⑥：桃分支——其他角色濒死时询问 ─────────────────────
{
    const { s, xr } = setup()
    const ally = s.generals[0]
    ally.hp = 1
    ally.hand = []
    dealDamage(s, s.generals[1], ally, 1)
    check('奋剑【桃】：其他角色濒死时询问持技能者', !!findPending(s, 'xiahourong_fenjian'), queue(s))
    check('奋剑【桃】：询问里带濒死者下标',
        pendingCtx(findPending(s, 'xiahourong_fenjian')).xiahourong_fenjian_dyingIndex === 0,
        pendingCtx(findPending(s, 'xiahourong_fenjian')).xiahourong_fenjian_dyingIndex)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('奋剑【桃】：确认后濒死者回复至 1 点体力', ally.hp === 1, ally.hp)
    check('奋剑【桃】：救回后濒死询问一并撤回', !findPeachAsk(s), queue(s))
    check('奋剑【桃】：记下本回合的代价与次数',
        xr.fenjianPenaltyTurn === 21 && xr.fenjianPeachTurn === 21,
        `${xr.fenjianPeachTurn}/${xr.fenjianPenaltyTurn}`)
}

// ── ⑦：桃分支的两种边界 ─────────────────────────────────
{
    const { s } = setup()
    const ally = s.generals[0]
    // 已用过【桃】分支 → 同回合不再问
    s.generals[3].fenjianPeachTurn = 21
    ally.hp = 1
    ally.hand = []
    dealDamage(s, s.generals[1], ally, 1)
    check('奋剑【桃】：本回合用过后不再询问', !findPending(s, 'xiahourong_fenjian'), queue(s))
}
{
    const { s, xr } = setup()
    // 自己濒死不会问自己（技能只对其他角色用【桃】）
    xr.hp = 1
    xr.hand = []
    dealDamage(s, s.generals[0], xr, 1)
    check('奋剑【桃】：自己濒死时不询问自己', !findPending(s, 'xiahourong_fenjian'), queue(s))
}

// ── ⑧：两条分支次数互不占用 ────────────────────────────
{
    const { s, xr } = setup()
    xr.fenjianDuelTurn = 21
    const ally = s.generals[0]
    ally.hp = 1
    ally.hand = []
    dealDamage(s, s.generals[1], ally, 1)
    check('奋剑：用过【决斗】分支仍可使用【桃】分支', !!findPending(s, 'xiahourong_fenjian'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('奋剑：两条分支各记各的次数',
        xr.fenjianDuelTurn === 21 && xr.fenjianPeachTurn === 21,
        `${xr.fenjianDuelTurn}/${xr.fenjianPeachTurn}`)
}

// ── ⑨：别人救回后，奋剑的救援询问要一并撤回 ───────────
{
    const { s } = setup()
    const ally = s.generals[0]
    ally.hp = 1
    ally.hand = []
    dealDamage(s, s.generals[1], ally, 1)
    check('奋剑【桃】：濒死时排上询问', !!findPending(s, 'xiahourong_fenjian'), queue(s))
    clearDyingRescuePrompts(s, 0)
    check('奋剑【桃】：别人救回后询问被撤回', !findPending(s, 'xiahourong_fenjian'), queue(s))
}

// ── ⑩：完杀（界贾诩）期间不询问 ────────────────────────
{
    const s: any = build(['jiaxu_jie', 'zhenji', 'guojia'], ['xiahourong', 'huatuo', 'sunquan'])
    const jj = s.generals[3] // 界贾诩（第一个参数落在 3..5）
    s.activeGeneralIndex = 3
    s.turnSerial = 31
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    const ally = s.generals[1]
    ally.hp = 1
    ally.hand = []
    dealDamage(s, jj, ally, 1)
    check('奋剑【桃】：界贾诩完杀期间不询问', !findPending(s, 'xiahourong_fenjian'), queue(s))
}

finishChecks('夏侯荣·奋剑')
