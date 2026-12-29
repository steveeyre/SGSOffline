import {
    BasicCardName, CardSuit, ResponseType, TrickCardName, CardCategory, EquipmentCardName, TurnPhase,
} from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill, handleUseCard, negateWindowTimeout } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'

// ids[0] 是暖方主将（index 3，HUMAN）；ids[1]、ids[2] 是冷方对手（index 0、1，AI）
function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 300 + seed
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 30 }, (_, i) => card(`nd-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const pidOf = (s: any, p: any) => (s.generals[p.targetGeneralIndex]?.playerId ?? HUMAN_PLAYER_ID)
void ['furong_duanju', 'zhugedan_gongao', 'zhugedan_juyi']

console.log('[傅肜·益烈]')
{
    const s: any = stateWith(['furong', 'machao', 'zhangfei'], 901)
    const me = s.generals[3]
    const foe1 = s.generals[0]
    const foe2 = s.generals[1]
    me.hp = 5
    me.maxHp = 5
    me.hand = [
        card('yl1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('yl2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yl3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'furong_yilie' } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'furong_yilie')
    check('益烈：主动技给出多目标选择', !!ask && pendingCtx(ask).maxPicks === 3, queue(s))
    const res: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('益烈：多目标虚拟杀可发起', !(res && 'error' in res), JSON.stringify(res))
    check('益烈：所有手牌被当作杀使用并进入弃牌堆', me.hand.length === 0, me.hand.length)
    let guard = 0
    while (s.pendingResponseQueue.length > 0 && guard++ < 12) {
        const p = s.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            handleRespond(s, pidOf(s, p), { action: 'decline' } as any)
        } else break
    }
    check('益烈：每个目标各受 1 点伤害', foe1.hp === 3 && foe2.hp === 3, `${foe1.hp}/${foe2.hp}`)
    const follow = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'furong_yilie_followup')
    check('益烈：结算后询问是否减上限并摸牌', !!follow, queue(s))
    if (follow) {
        handleRespond(s, pidOf(s, follow), { action: 'confirm' } as any)
        check('益烈：减1上限并摸至上限', me.maxHp === 4 && me.hand.length === 4,
            `maxHp=${me.maxHp} hand=${me.hand.length}`)
    }
}

console.log('[诸葛诞·功獒]')
{
    const s: any = stateWith(['zhugedan', 'machao', 'zhangfei'], 902)
    const me = s.generals[3]
    const foe = s.generals[0]
    me.hp = 3
    me.maxHp = 4
    foe.hp = 1
    dealDamage(s, s.generals[1], foe, 1)
    check('功獒：其他角色首次进入濒死时加1上限并回复1体力', me.maxHp === 5 && me.hp === 4,
        `maxHp=${me.maxHp} hp=${me.hp}`)
    check('功獒：记录已触发过的角色', (me.zhugedanGongaoSeats ?? []).includes(0), JSON.stringify(me.zhugedanGongaoSeats))
    me.maxHp = 5
    // 直接走 changeMaxHp 的可观察路径：觉醒后获得威重，再用装备/上限变化验证由 turn-start-phase 授予
}

console.log('[诸葛诞·举义/崩坏/威重]')
{
    const s: any = stateWith(['zhugedan', 'machao', 'zhangfei'], 907)
    const me = s.generals[3]
    s.generals[0].alive = false
    me.hp = 2
    me.maxHp = 6
    me.hand = []
    s.activeGeneralIndex = 3
    runTurnStart(s)
    check('举义：已受伤且上限大于存活角色数时觉醒，摸至上限并获得崩坏/威重',
        me.awakened === true && me.hand.length === 8
        && me.acquiredSkills.includes('zhugedan_benghuai') && me.acquiredSkills.includes('zhugedan_weizhong'),
        `awakened=${me.awakened} hand=${me.hand.length} skills=${JSON.stringify(me.acquiredSkills)}`)
    const s2: any = stateWith(['zhugedan', 'machao', 'zhangfei'], 908)
    const zd = s2.generals[3]
    zd.acquiredSkills = ['zhugedan_benghuai', 'zhugedan_weizhong']
    zd.hp = 4
    zd.maxHp = 5
    zd.hand = []
    s2.generals[0].alive = false
    s2.generals[1].hp = 2
    s2.turnPhase = TurnPhase.TURN_END
    s2.activeGeneralIndex = 3
    const handBefore = zd.hand.length
    runEndPhaseSkills(s2, zd)
    const bh = s2.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'zhugedan_benghuai')
    check('崩坏：结束阶段体力值不为最小时询问失去体力或减上限', !!bh && bh.targetGeneralIndex === 3, queue(s2))
    if (bh) {
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'reduceMaxHp' } as any)
        check('崩坏：减1点体力上限并由威重摸两张牌', zd.maxHp === 4 && zd.hand.length === handBefore + 2,
            `maxHp=${zd.maxHp} hand=${handBefore}->${zd.hand.length}`)
    }
}

console.log('[谋黄盖·烈计]')
{
    const s: any = stateWith(['huanggai_mou', 'machao', 'zhangfei'], 903)
    const me = s.generals[3]
    const foe = s.generals[2]
    me.hand = [
        card('lj1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
        card('lj2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lj1', targetIndices: [3] } as any)
    let guard = 0
    while (s.pendingResponseQueue.length > 0 && guard++ < 10) {
        if (s.negateWindow) { negateWindowTimeout(s); continue }
        const p = s.pendingResponseQueue[0]
        if (pendingCtx(p).skillId === 'huanggai_mou_lieji') {
            handleRespond(s, pidOf(s, p), { action: 'confirm' } as any)

        } else break
    }
    check('烈计：使用锦囊后可发动并给手牌伤害牌+1', (me.huanggaiMouLiejiBonus?.['lj2'] ?? 0) === 1,
        JSON.stringify(me.huanggaiMouLiejiBonus ?? {}))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lj2', targetIndices: [2] } as any)
    guard = 0
    while (s.pendingResponseQueue.length > 0 && guard++ < 10) {
        const p = s.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) handleRespond(s, pidOf(s, p), { action: 'decline' } as any)
        else break
    }
    check('烈计：加成后的杀造成2点伤害', foe.hp === 2, `foeHp=${foe.hp}`)
}

console.log('[谋黄盖·趋舟]')
{
    const s: any = stateWith(['huanggai_mou', 'machao', 'zhangfei'], 904)
    const me = s.generals[3]
    const foe = s.generals[2]
    me.hand = []
    s.deck = [
        card('qz1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qz2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('qz3', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('qz4', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_mou_quzhou' } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'huanggai_mou_quzhou')
    check('趋舟：翻到杀后进入选目标', !!ask, queue(s))
    if (ask) {
        handleRespond(s, pidOf(s, ask), { targetIndex: 2 } as any)
        let guard = 0
        while (s.pendingResponseQueue.length > 0 && guard++ < 8) {
            const p = s.pendingResponseQueue[0]
            if (p.type === ResponseType.DODGE) handleRespond(s, pidOf(s, p), { action: 'decline' } as any)
            else break
        }
        check('趋舟：翻到杀则使用之（目标受伤）', foe.hp === 3, `hp=${foe.hp}`)
        check('趋舟：最后亮出的杀已使用离手', !me.hand.some((c: any) => c.id === 'qz3'), me.hand.map((c: any) => c.id).join(','))
    }
}

console.log('[傅肜·断拒]')
{
    const s: any = stateWith(['furong', 'machao', 'zhangfei'], 905)
    const me = s.generals[3]
    me.hand = [
        card('dj1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('dj2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    s.deck = [card('djd1', BasicCardName.DODGE, CardSuit.HEART, 2), card('djd2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[0].equip.weapon = card('eq1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: 'weapon', attackRange: 2 } as any)
    const slash = card('dj-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.pendingResponseQueue.push({
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, dodgesReceived: 0, requiredDodges: 1, attackCard: slash },
    })
    const res: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'duanju_dodge' } as any)
    check('断拒：可将所有手牌当闪响应杀', !(res && 'error' in res) && me.futongDuanjuTurn === s.turnSerial,
        JSON.stringify(res))
    check('断拒：摸等量减一张牌', me.hand.length === 1, `hand=${me.hand.length}`)
    const follow = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'furong_duanju_followup')
    check('断拒：然后询问使用牌或弃装备', !!follow, queue(s))
    if (follow) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'discardEquip' } as any)
        const targetAsk = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'furong_duanju_target')
        check('断拒：选择有装备的其他角色', !!targetAsk, queue(s))
        if (targetAsk) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
            const pick = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'furong_duanju_equip')
            check('断拒：选择其装备区一张牌', !!pick, queue(s))
            if (pick) {
                handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'eq1' } as any)
                check('断拒：弃置了其装备区的牌', !s.generals[0].equip.weapon, JSON.stringify(s.generals[0].equip))
            }
        }
    }
}

console.log('[李肃·馈珠 二选一伤害]')
{
    const s: any = stateWith(['lisu', 'machao', 'zhangfei'], 906)
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'lisu_kuizhu_option', skillName: '馈珠', description: '',
            options: [{ action: 'damage', label: '伤害' }],
            lisu_kuizhu_victimFrom: 0,
            lisu_kuizhu_option_victims: [1],
            lisu_kuizhu_kuizhuOwnerIndex: 3,
        },
    })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'damage' } as any)
    const pick = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'lisu_kuizhu_damage')
    check('馈珠：伤害项由李肃选择其攻击范围内的角色', !!pick && pick.targetGeneralIndex === 3, queue(s))
    if (pick) {
        const hpBefore = s.generals[1].hp
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
        check('馈珠：伤害来源为被选的“其”', s.generals[1].hp === hpBefore - 1, `hp=${s.generals[1].hp}`)
    }
}

finishChecks('新批次 1229：傅肜 / 诸葛诞 / 谋黄盖 / 李肃')