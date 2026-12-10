/**
 * 界赵云 检查。
 *
 * 覆盖：竭战的询问条件（对方在其攻击范围内、同一回合只问一次）、发动后赵云摸一张且
 * 对方视为对赵云使用一张【杀】并计入次数、龙烬的濒死觉醒（体力回到 2 点、获得龙胆 / 冲阵、
 * 五个回合内距离视为 1）与五个回合后的收回。
 */
import { BasicCardName, CardSuit, EquipmentCardName, EquipSlot, CardCategory, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { handleRespond, loseHp, syncCardState } from '../../src/engine/game-actions'
import { maybeZhaoyunJieJiezhan, tickZhaoyunJieLongjin } from '../../src/engine/game-actions/zhaoyun-jie-skills'
import { hasSkill } from '../../src/engine/game-actions/base'
import { getAttackRange } from '../../src/engine/game-state'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[界赵云：竭战 / 龙烬]')
{
    check('界赵云在乱斗池', BRAWL_POOL_IDS.includes('zhaoyun_jie'))
    const s = build(['zhaoyun_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1901)
    s.pendingResponseQueue = []
    s.turnSerial = 4
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = [
        card('zj1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zj2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const zy = s.generals[3]
    const foe = s.generals[0]
    // 竭战：对方须在赵云攻击范围内
    zy.equip[EquipSlot.WEAPON] = card('zj-bow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 9 })
    const handBefore = zy.hand.length
    check('竭战：对方在攻击范围内时排上询问',
        maybeZhaoyunJieJiezhan(s, foe) === true && !!findPending(s, 'zhaoyun_jie_jiezhan'))
    check('竭战：同一回合只问一次', maybeZhaoyunJieJiezhan(s, foe) === false)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('竭战：赵云摸一张牌', zy.hand.length === handBefore + 1, [handBefore, zy.hand.length])
    check('竭战：视为使用的【杀】计入对方的使用次数', s.attackUsedThisTurn === 1, s.attackUsedThisTurn)
    check('竭战：对方得到一张【杀】的响应询问', s.pendingResponseQueue.length > 0,
        s.pendingResponseQueue.length)
    s.pendingResponseQueue = []

    // 攻击范围外不询问
    zy.equip[EquipSlot.WEAPON] = undefined
    const s2 = build(['zhaoyun_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1902)
    s2.pendingResponseQueue = []
    s2.turnSerial = 5
    const zy2 = s2.generals[3]
    check('竭战：对方不在攻击范围时不询问', maybeZhaoyunJieJiezhan(s2, s2.generals[0]) === false,
        getAttackRange(zy2, s2.generals[0], s2.generals).inRange)

    // 龙烬：濒死觉醒
    const s3 = build(['zhaoyun_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1903)
    s3.pendingResponseQueue = []
    s3.turnSerial = 6
    const zy3 = s3.generals[3]
    zy3.hp = 1
    loseHp(s3, zy3, 1)
    check('龙烬：濒死后体力回到 2 点', zy3.hp === 2, zy3.hp)
    check('龙烬：觉醒标记已置位', zy3.awakened === true, zy3.awakened)
    check('龙烬：获得龙胆与冲阵',
        hasSkill(zy3, 'zhaoyun_longdan') && hasSkill(zy3, 'zhaoyun_sp_chongzhen'),
        zy3.acquiredSkills)
    check('龙烬：剩余五个回合', zy3.longjinTurnsLeft === 5, zy3.longjinTurnsLeft)
    check('龙烬：计算与其他角色的距离视为 1',
        getAttackRange(zy3, s3.generals[0], s3.generals).distance === 1,
        getAttackRange(zy3, s3.generals[0], s3.generals).distance)
    for (let i = 0; i < 5; i++) tickZhaoyunJieLongjin(s3)
    check('龙烬：五个回合后收回龙胆 / 冲阵',
        !hasSkill(zy3, 'zhaoyun_longdan') && !hasSkill(zy3, 'zhaoyun_sp_chongzhen'),
        zy3.acquiredSkills)
    check('龙烬：距离恢复',
        getAttackRange(zy3, s3.generals[0], s3.generals).distance === 3,
        getAttackRange(zy3, s3.generals[0], s3.generals).distance)
}

finishChecks('界赵云')
