/**
 * 杨奉 检查。
 *
 * 覆盖：乱斗池与 4 体力；谋杨奉 4→3 体力；【血途】普通阳回复 / 阴摸牌每阶段限一次并切换阴阳；
 * 【威命】出牌阶段开始记录未记录角色、被记录角色死亡使命失败并改写血途、杀死未记录角色使命成功、
 * 成功后血途改为每项限一次（回复 / 摸牌各自记录）。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { maybeYangfengWeimingStart } from '../../src/engine/game-actions/yangfeng-skills'
import { runDeathRecordedHooks } from '../../src/engine/game-actions/dying-hooks'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function activeWith(seed: number): { s: any; me: any; foe: any; ally: any } {
    const s: any = build(['yangfeng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 500 + seed
    s.actionPhaseSerial = 1
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 20 }, (_, i) => card(`yf-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const me = s.generals[3]
    for (let i = 0; i < s.generals.length; i += 1) {
        const g = s.generals[i]
        if (i === 3) continue
        g.skills = []
        g.hand = []
        g.hp = 4
        g.maxHp = 4
    }
    return { s, me, foe: s.generals[0], ally: s.generals[4] }
}

console.log('[杨奉：血途 / 威命]')
{
    check('杨奉在乱斗池', BRAWL_POOL_IDS.includes('yangfeng'))
    const def = getGeneralById('yangfeng')
    check('杨奉 群 男性 4 体力', def?.maxHp === 4 && (def?.startingHp ?? def?.maxHp) === 4 && def?.kingdom === 'qun' && def?.gender === 'male',
        `${def?.maxHp}/${def?.startingHp}/${def?.kingdom}/${def?.gender}`)
    check('杨奉拥有血途与威命', (def?.skills ?? []).some((x: any) => x.id === 'yangfeng_xuetu')
        && (def?.skills ?? []).some((x: any) => x.id === 'yangfeng_weiming'))
    const mou = getGeneralById('yangfeng_mou')
    check('谋杨奉体力改为 3', mou?.maxHp === 3 && (mou?.startingHp ?? mou?.maxHp) === 3, `${mou?.maxHp}/${mou?.startingHp}`)

    // 血途·普通：阳回复 1 点并转阴，本阶段第二次发动被拒；下阶段阴令一名角色摸两张
    {
        const { s, me, ally } = activeWith(501)
        me.hp = 2
        const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途：出牌阶段可发动', !used?.error, JSON.stringify(used))
        const ask = findPending(s, 'yangfeng_xuetu_target')
        check('血途：阳询问回复目标', !!ask)
        if (ask) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
        check('血途：阳回复 1 点体力', me.hp === 3, `${me.hp}/${me.maxHp}`)
        check('血途：发动后阴阳切换为阴', me.yangfengXuetuYang === false, `${me.yangfengXuetuYang}`)
        const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途：本阶段第二次发动被拒绝', !!again?.error, JSON.stringify(again))

        s.actionPhaseSerial = 2
        const handBefore = ally.hand.length
        const used2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途：下阶段可再次发动', !used2?.error, JSON.stringify(used2))
        const ask2 = findPending(s, 'yangfeng_xuetu_target')
        if (ask2) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
        check('血途：阴令一名角色摸两张牌', ally.hand.length === handBefore + 2, `${handBefore}->${ally.hand.length}`)
        check('血途：阴发动后切换回阳', me.yangfengXuetuYang === true, `${me.yangfengXuetuYang}`)
    }

    // 威命：出牌阶段开始记录一名未被记录过的其他角色
    {
        const { s, me } = activeWith(510)
        const started = maybeYangfengWeimingStart(s, me)
        check('威命：出牌阶段开始询问记录', started)
        const ask = findPending(s, 'yangfeng_weiming_target')
        check('威命：候选为未记录的其他存活角色', !!ask
            && JSON.stringify((ask.context as any).candidateIndices) === JSON.stringify([0, 1, 2, 4, 5]),
            JSON.stringify((ask.context as any)?.candidateIndices))
        if (ask) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
        check('威命：记录选中的其他角色', (me.yangfengWeimingRecorded ?? []).includes(1),
            JSON.stringify(me.yangfengWeimingRecorded))
        const started2 = maybeYangfengWeimingStart(s, me)
        const ask2 = findPending(s, 'yangfeng_weiming_target')
        check('威命：再次询问排除已记录角色', started2 && !!ask2
            && !((ask2.context as any).candidateIndices ?? []).includes(1),
            JSON.stringify((ask2?.context as any)?.candidateIndices))
    }

    // 威命失败：被记录角色死亡 → 血途改为失败形态（阳回复自己并令目标弃两张；阴摸一并对目标造成伤害）
    {
        const { s, me, foe } = activeWith(520)
        me.yangfengWeimingRecorded = [1]
        me.yangfengXuetuYang = true
        me.hp = 2
        foe.hand = [
            card('yf-fail-a', BasicCardName.DODGE, CardSuit.SPADE, 2),
            card('yf-fail-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
            card('yf-fail-c', BasicCardName.DODGE, CardSuit.HEART, 4),
        ]
        const dead = s.generals[1]
        dead.alive = false
        runDeathRecordedHooks(s, dead, null)
        check('威命：被记录角色死亡使命失败', me.yangfengWeimingResult === 'failure', `${me.yangfengWeimingResult}`)
        check('威命：失败日志', s.log.some((e: any) => String(e?.text ?? '').includes('使命失败')))

        const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途·失败：仍可出牌阶段发动', !used?.error, JSON.stringify(used))
        const ask = findPending(s, 'yangfeng_xuetu_target')
        if (ask) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('血途·失败阳：自己回复 1 点体力', me.hp === 3, `${me.hp}/${me.maxHp}`)
        const pick = findPending(s, 'yangfeng_xuetu_discard')
        check('血途·失败阳：弃牌由目标自己选', !!pick && pick.targetGeneralIndex === 0,
            JSON.stringify(pick?.context ?? null))
        if (pick) handleRespond(s, foe.playerId, { cardIds: ['yf-fail-a', 'yf-fail-b'] } as any)
        check('威命：失败·血途阳令目标弃置两张牌', foe.hand.length === 1, `${foe.hand.length}`)
        check('血途·失败阳：发动后转阴', me.yangfengXuetuYang === false)

        s.actionPhaseSerial = 2
        const handBefore = me.hand.length
        const foeHpBefore = foe.hp
        const used2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途·失败：下阶段可发动阴', !used2?.error, JSON.stringify(used2))
        const ask2 = findPending(s, 'yangfeng_xuetu_target')
        if (ask2) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('血途·失败阴：自己摸一张牌', me.hand.length === handBefore + 1, `${handBefore}->${me.hand.length}`)
        check('威命：失败·血途阴对目标造成1点伤害', foe.hp === foeHpBefore - 1, `${foeHpBefore}->${foe.hp}`)
    }

    // 威命成功：杀死未记录角色 → 血途改为每项限一次（回复 / 摸牌各自一次）
    {
        const { s, me, ally } = activeWith(530)
        me.yangfengWeimingRecorded = [1]
        me.yangfengXuetuYang = true
        const dead = s.generals[0]
        dead.alive = false
        runDeathRecordedHooks(s, dead, me)
        check('威命：杀死未记录角色使命成功', me.yangfengWeimingResult === 'success', `${me.yangfengWeimingResult}`)
        check('威命：成功日志', s.log.some((e: any) => String(e?.text ?? '').includes('使命成功')))

        const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途·成功：可发动且询问选项', !used?.error && !!findPending(s, 'yangfeng_xuetu_option'), JSON.stringify(used))
        if (findPending(s, 'yangfeng_xuetu_option')) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        }
        const ask = findPending(s, 'yangfeng_xuetu_target')
        const handBefore = ally.hand.length
        if (ask) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
        check('威命：成功·血途摸牌项令一名角色摸两张', ally.hand.length === handBefore + 2,
            `${handBefore}->${ally.hand.length}`)
        check('血途·成功：记录摸牌项本阶段已用', !!me.yangfengXuetuDrawPhaseKey)

        me.hp = 2
        const used2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途·成功：本阶段可再发动另一项', !used2?.error, JSON.stringify(used2))
        const ask2 = findPending(s, 'yangfeng_xuetu_target')
        if (ask2) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
        check('血途·成功：回复项回复 1 点体力', me.hp === 3, `${me.hp}/${me.maxHp}`)
        check('血途·成功：记录回复项本阶段已用', !!me.yangfengXuetuHealPhaseKey)

        const third = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途·成功：两项均已发动后本阶段被拒', !!third?.error, JSON.stringify(third))

        s.actionPhaseSerial = 2
        const nextPhase = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangfeng_xuetu' } as any) as any
        check('血途·成功：下阶段两项重新可用', !nextPhase?.error && !!findPending(s, 'yangfeng_xuetu_option'),
            JSON.stringify(nextPhase))
    }
}

finishChecks('杨奉')