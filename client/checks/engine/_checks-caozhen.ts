/**
 * 曹真 · 镇敌 / 明伐（第二十五批，2026-12-14）。
 *
 * 覆盖：定义与池成员；镇敌出牌阶段开始询问、选定目标摸一张并封其出牌（用牌 / 打出都被拒）、
 * 体力改变或回合推进即解禁；明伐只挑体力>1 的角色、造成 1 点伤害，随后失效直到该角色死亡或回复体力。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { maybeCaozhenZhendi, mingfaAvailable, zhendiBlocks } from '../../src/engine/game-actions/caozhen-skills'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const dodge = (id: string, suit: CardSuit = CardSuit.DIAMOND, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)

/** 曹真在 generals[3]（human 侧第一个）；generals[0] 是敌方 */
const setup = (seed: number) => {
    const s = build(['caozhen', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const cz = s.generals[3]
    const foe = s.generals[0]
    return { s, cz, foe }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('caozhen')!
    check('曹真：体力上限4、势力魏', def?.maxHp === 4 && def?.kingdom === 'wei', `${def?.maxHp}/${def?.kingdom}`)
    check('曹真：两个技能', def?.skills.map(s => s.id).join(',') === 'caozhen_zhendi,caozhen_mingfa',
        def?.skills.map(s => s.id))
    check('曹真在乱斗池', BRAWL_POOL_IDS.includes('caozhen'))
}

// ── ②：镇敌在出牌阶段开始时询问 ────────────────────────────
{
    const { s, cz } = setup(9401)
    maybeCaozhenZhendi(s, cz, 'phase')
    const ask = s.pendingResponseQueue[0]
    check('镇敌：出牌阶段开始询问', ask?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (ask.context as any)?.skillId === 'caozhen_zhendi', queue(s))
    check('镇敌：询问里记下了来源（phase）', !!ask && pendingCtx(ask).caozhen_zhendi_from === 'phase',
        ask && pendingCtx(ask).caozhen_zhendi_from)
}

// ── ③：确认后选目标 → 目标摸一张并被封出牌 ─────────────────
{
    const { s, cz, foe } = setup(9402)
    s.deck = [dodge('zd-drawn', CardSuit.HEART, 7)]
    foe.hand = [slash('zd-s1'), slash('zd-s2')]
    const before = foe.hand.length
    maybeCaozhenZhendi(s, cz, 'phase')
    handleRespond(s, cz.playerId, { action: 'confirm' } as any)
    const pick = s.pendingResponseQueue[0]
    check('镇敌：确认后进入选目标', pick?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (pick.context as any)?.skillId === 'caozhen_zhendi_target', queue(s))
    handleRespond(s, cz.playerId, { targetIndex: 0 } as any)
    check('镇敌：目标摸一张牌', foe.hand.length === before + 1, `${before}→${foe.hand.length}`)
    check('镇敌：目标被记上封牌标记', foe.zhendiBlockedTurn === s.turnSerial!, foe.zhendiBlockedTurn)
    check('镇敌：封牌判定生效', zhendiBlocks(s, foe))

    s.activeGeneralIndex = 0
    const denied = handleUseCard(s, foe.playerId, { cardId: 'zd-s1' } as any)
    check('镇敌：被封的角色不能用牌', !!denied && /镇敌/.test(String(denied.error)), denied)
    s.pendingResponseQueue = [{ type: ResponseType.DODGE, targetGeneralIndex: 0, context: {} } as any]
    const deniedPlay = handleRespond(s, foe.playerId, { cardId: 'zd-s2' } as any)
    check('镇敌：被封的角色也不能打出牌', !!deniedPlay && /镇敌/.test(String(deniedPlay.error)), deniedPlay)
}

// ── ④：体力改变 → 封牌解除 ─────────────────────────────────
{
    const { s, cz, foe } = setup(9403)
    s.deck = []
    maybeCaozhenZhendi(s, cz, 'damage')
    handleRespond(s, cz.playerId, { action: 'confirm' } as any)
    handleRespond(s, cz.playerId, { targetIndex: 0 } as any)
    check('镇敌：封牌已生效', zhendiBlocks(s, foe))
    foe.hp -= 1
    check('镇敌：目标体力改变后不再封牌', !zhendiBlocks(s, foe) && foe.zhendiBlockedTurn === undefined,
        foe.zhendiBlockedTurn)
}

// ── ⑤：回合结束 → 封牌解除（换回合即可） ───────────────────
{
    const { s, cz, foe } = setup(9404)
    s.deck = []
    maybeCaozhenZhendi(s, cz, 'phase')
    handleRespond(s, cz.playerId, { action: 'confirm' } as any)
    handleRespond(s, cz.playerId, { targetIndex: 0 } as any)
    check('镇敌：封牌已生效（换回合前）', zhendiBlocks(s, foe))
    s.turnSerial = (s.turnSerial ?? 0) + 1
    check('镇敌：回合推进后自动解禁', !zhendiBlocks(s, foe), s.turnSerial)
}

// ── ⑥：明伐 —— 只有体力>1 的角色可选 ──────────────────────
{
    const { s, cz, foe } = setup(9405)
    foe.hp = 1
    cz.hp = 1
    s.generals[1].hp = 1
    s.generals[2].hp = 1
    s.generals[4].hp = 1
    s.generals[5].hp = 1
    const r = handleUseSkill(s, cz.playerId, { skillId: 'caozhen_mingfa', cardIds: [], targetIndices: [] } as any)
    check('明伐：全场都是1体力时不能发动', !!r && /体力值大于1/.test(String(r.error)), r)
}

// ── ⑦：明伐 —— 造成 1 点伤害并进入失效期 ───────────────────
{
    const { s, cz, foe } = setup(9406)
    foe.hp = 3
    const before = foe.hp
    const started = handleUseSkill(s, cz.playerId, { skillId: 'caozhen_mingfa', cardIds: [], targetIndices: [] } as any)
    check('明伐：可以发动', !started || !(started as any).error, started)
    const pick = s.pendingResponseQueue[0]
    check('明伐：进入选目标询问', pick?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (pick.context as any)?.skillId === 'caozhen_mingfa_target', queue(s))
    handleRespond(s, cz.playerId, { targetIndex: 0 } as any)
    check('明伐：目标掉了 1 点体力', foe.hp === before - 1, `${before}→${foe.hp}`)
    check('明伐：进入失效期', !mingfaAvailable(s, cz), '仍可用')
    const again = handleUseSkill(s, cz.playerId, { skillId: 'caozhen_mingfa', cardIds: [], targetIndices: [] } as any)
    check('明伐：失效期内不能再发', !!again && /失效/.test(String(again.error)), again)
}

// ── ⑧：明伐 —— 目标回复体力后恢复可用 ──────────────────────
{
    const { s, cz, foe } = setup(9407)
    foe.hp = 3
    handleUseSkill(s, cz.playerId, { skillId: 'caozhen_mingfa', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, cz.playerId, { targetIndex: 0 } as any)
    check('明伐：失效中', !mingfaAvailable(s, cz))
    foe.hp += 1
    check('明伐：目标回复体力后恢复可用', mingfaAvailable(s, cz), foe.hp)
}

// ── ⑨：明伐 —— 目标死亡后恢复可用 ──────────────────────────
{
    const { s, cz, foe } = setup(9408)
    foe.hp = 3
    handleUseSkill(s, cz.playerId, { skillId: 'caozhen_mingfa', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, cz.playerId, { targetIndex: 0 } as any)
    check('明伐：失效中（死亡前）', !mingfaAvailable(s, cz))
    foe.alive = false
    check('明伐：目标死亡后恢复可用', mingfaAvailable(s, cz), foe.alive)
}

finishChecks('曹真·镇敌/明伐')