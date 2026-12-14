/**
 * 闪黄忠：摧锋 / 登难 / 献馘。
 *
 * buildMatch 的席位是 aiIds 在前（0–2）、humanIds 在后（3–5），本片把闪黄忠放在 3 号位。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-huangzhong-shan.ts
 */
import { BasicCardName, CardSuit, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill, negateWindowTimeout } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    CUIZHONG, DENNAN, XIANGUO, dennanNames, maybeXianguoEnd,
} from '../../src/engine/game-actions/huangzhong-shan-skills'

console.log('[闪黄忠：登记]')

{
    const hz = getGeneralById('huangzhong_shan')
    check('闪黄忠登记为 4 血蜀势力男性', !!hz && hz.maxHp === 4 && hz.kingdom === 'shu' && hz.gender === 'male',
        hz && `${hz.maxHp}/${hz.kingdom}/${hz.gender}`)
    check('闪黄忠原生技能为摧锋/登难/献馘',
        !!hz && [CUIZHONG, DENNAN, XIANGUO].every((id) => hz.skills.some((s) => s.id === id)),
        hz?.skills.map((s) => s.id))
    check('闪黄忠在乱斗池', BRAWL_POOL_IDS.includes('huangzhong_shan'))
}

console.log('[摧锋：无距离、无次数限制的唯一目标伤害牌]')

{
    const s = build(['huangzhong_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6101)
    const hz = s.generals[3]
    // 黄忠在 3 号位，0 号位是距离 3 的敌人（无武器、无-1马）
    const target = s.generals[0]
    target.hand = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 61
    hz.hand = [card('hz-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]

    const used = handleUseSkill(s, hz.playerId, { skillId: CUIZHONG } as any) as any
    check('摧锋：出牌阶段可以发动', !used || !used.error, used)

    const pend = findPending(s, CUIZHONG)
    const options = ((pendingCtx(pend!) as any).options ?? []) as Array<{ action: string }>
    check('摧锋：给出【杀】/【决斗】/【火攻】三个选项', options.length === 3
        && options.some((o) => o.action === `cuifeng:${BasicCardName.ATTACK}`)
        && options.some((o) => o.action === `cuifeng:${TrickCardName.DUEL}`), options.map((o) => o.action))

    handleRespond(s, hz.playerId, { action: `cuifeng:${BasicCardName.ATTACK}` } as any)
    handleRespond(s, hz.playerId, { targetIndices: [0] } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    for (let i = 0; i < 6 && s.pendingResponseQueue.length > 0; i += 1) {
        handleRespond(s, target.playerId, { cardIds: [] } as any)
    }
    check('摧锋：距离 3 的敌人照样被砍中（无距离限制）', target.hp < target.maxHp, `${target.hp}/${target.maxHp}`)
    check('摧锋：用掉后记入限定技', (hz.usedLimitedSkills ?? []).includes(CUIZHONG), hz.usedLimitedSkills)

    const again = handleUseSkill(s, hz.playerId, { skillId: CUIZHONG } as any) as any
    check('摧锋：同局不能再次发动', !!again && !!again.error, again)
}

console.log('[登难：只能视为使用非伤害类普通锦囊]')

{
    const s = build(['huangzhong_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6102)
    const hz = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 62
    handleUseSkill(s, hz.playerId, { skillId: DENNAN } as any)
    const pend = findPending(s, DENNAN)
    const actions = ((pendingCtx(pend!) as any).options ?? []).map((o: any) => String(o.action))
    const damageNames = [TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS, TrickCardName.ARROWS]
        .map((n) => `dennan:${n}`)
    check('登难：选项里没有任何伤害牌', actions.length > 0 && !damageNames.some((a) => actions.includes(a)),
        actions.join('/'))
    check('登难：牌名池就是五张非伤害锦囊',
        dennanNames().length === 5 && !dennanNames().includes(TrickCardName.DUEL), dennanNames().join('/'))
}

{
    // 无中生有：自己摸两张
    const s = build(['huangzhong_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6103)
    const hz = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 63
    hz.hand = []
    s.deck = [
        card('hz-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hz-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('hz-d3', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('hz-d4', BasicCardName.DODGE, CardSuit.SPADE, 5),
    ]
    const before = hz.hand.length
    handleUseSkill(s, hz.playerId, { skillId: DENNAN } as any)
    handleRespond(s, hz.playerId, { action: `dennan:${TrickCardName.DRAW_TWO}` } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    check('登难：视为使用【无中生有】摸两张', hz.hand.length === before + 2,
        `${hz.hand.length}: ${hz.hand.map((c) => c.name).join(',')}`)
    check('登难：用掉后记入限定技', (hz.usedLimitedSkills ?? []).includes(DENNAN), hz.usedLimitedSkills)
}

console.log('[献馘：回合结束时按伤害量 / 登难目标受伤重置]')

{
    const s = build(['huangzhong_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6104)
    const hz = s.generals[3]
    hz.usedLimitedSkills = [CUIZHONG, DENNAN]
    hz.damageDealtThisTurn = 0
    hz.dennanTargets = [0]
    hz.dennanHit = [0]
    maybeXianguoEnd(s, hz)
    check('献馘：本回合未造成伤害 → 重置【摧锋】', !(hz.usedLimitedSkills ?? []).includes(CUIZHONG), hz.usedLimitedSkills)
    check('献馘：登难目标均已受伤 → 重置【登难】', !(hz.usedLimitedSkills ?? []).includes(DENNAN), hz.usedLimitedSkills)

    hz.usedLimitedSkills = [CUIZHONG]
    hz.damageDealtThisTurn = 1
    maybeXianguoEnd(s, hz)
    check('献馘：恰好造成 1 点伤害 → 不重置【摧锋】', (hz.usedLimitedSkills ?? []).includes(CUIZHONG), hz.usedLimitedSkills)

    hz.usedLimitedSkills = [CUIZHONG]
    hz.damageDealtThisTurn = 2
    maybeXianguoEnd(s, hz)
    check('献馘：造成伤害大于 1 → 重置【摧锋】', !(hz.usedLimitedSkills ?? []).includes(CUIZHONG), hz.usedLimitedSkills)
}

finishChecks('闪黄忠检查')
