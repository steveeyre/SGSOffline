/**
 * 张裕 检查。
 *
 * 覆盖：相谶的询问链路（发动 → 选角色 → 三选一）、获得的技能进 acquiredSkills 与
 * zhangyuGainedSkills、回合结束时失去、体力变化后本阶段可再发动、已有三个时改为摸一张；
 * 命定的濒死接管（体力回到 1、全部技能失效、开启伤害免疫）与伤害免疫生效。
 */
import { Faction, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseSkill, loseHp } from '../../src/engine/game-actions'
import { maybeZhangyuTurnEnd } from '../../src/engine/game-actions/zhangyu-skills'
import { hasSkill } from '../../src/engine/game-actions/base'
import { HUMAN_PLAYER_ID, applyPointGenerals, createLocalMatch } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { BasicCardName, CardSuit } from 'sgsoffline-shared'

console.log('[张裕：相谶 / 命定]')
{
    check('张裕在乱斗池', BRAWL_POOL_IDS.includes('zhangyu'))
    const s = build(['zhangyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1801)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('zy1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zy2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('zy3', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    const zy = s.generals[3]
    const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangyu_xiangchen' } as any)
    check('相谶：排上选目标', !used && !!findPending(s, 'zhangyu_xiangchen_target'), used)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    const pick = findPending(s, 'zhangyu_xiangchen_pick') as any
    check('相谶：抽三个技能进入三选一', !!pick && (pick.context.options?.length ?? 0) === 3,
        pick?.context?.options?.length)
    const firstSkill = pick.context.options[0].action as string
    handleRespond(s, HUMAN_PLAYER_ID, { action: firstSkill } as any)
    check('相谶：获得的技能进 acquiredSkills', hasSkill(zy, firstSkill), firstSkill)
    check('相谶：进入以此法获得的技能表', (zy.zhangyuGainedSkills ?? []).includes(firstSkill),
        zy.zhangyuGainedSkills)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangyu_xiangchen' } as any)
    check('相谶：出牌阶段限一次', !!again?.error, again?.error)

    // 体力变化后本阶段可再次发动
    loseHp(s, zy, 1)
    const rearm = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangyu_xiangchen' } as any)
    check('相谶：体力变化后本阶段可再次发动', !rearm || !('error' in rearm),
        rearm && 'error' in rearm ? rearm.error : 'ok')
    s.pendingResponseQueue = []

    // 回合结束时失去以此法获得的技能
    maybeZhangyuTurnEnd(s, zy)
    check('相谶：回合结束时失去获得的技能', !hasSkill(zy, firstSkill), firstSkill)
    check('相谶：获得技能表清空', (zy.zhangyuGainedSkills ?? []).length === 0, zy.zhangyuGainedSkills)

    // 已有三个时改为摸一张
    const s2 = build(['zhangyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1802)
    s2.pendingResponseQueue = []
    s2.turnSerial = 4
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.deck = [card('zy4', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    const zy2 = s2.generals[3]
    zy2.zhangyuGainedSkills = ['a', 'b', 'c']
    const handBefore = zy2.hand.length
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'zhangyu_xiangchen' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('相谶：已有三个技能时改为摸一张', zy2.hand.length === handBefore + 1,
        [handBefore, zy2.hand.length])
    check('相谶：已有三个技能时不再三选一', !findPending(s2, 'zhangyu_xiangchen_pick'))

    // 命定：濒死接管
    const s3 = build(['zhangyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1803)
    s3.pendingResponseQueue = []
    s3.turnSerial = 6
    s3.deck = [
        card('zy5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zy6', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('zy7', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    const zy3 = s3.generals[3]
    zy3.zhangyuGainedCount = 2
    const handBefore3 = zy3.hand.length
    zy3.hp = 1
    loseHp(s3, zy3, 1)
    check('命定：濒死先询问是否发动，不自动接管',
        !!findPending(s3, 'zhangyu_mingding') && zy3.hp <= 0 && !zy3.zhangyuImmune,
        `${zy3.hp}/${(s3.pendingResponseQueue ?? []).length}`)
    handleRespond(s3, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('命定：濒死后体力回到 1', zy3.hp === 1, zy3.hp)
    check('命定：开启伤害免疫', zy3.zhangyuImmune === true, zy3.zhangyuImmune)
    check('命定：失去相谶', !hasSkill(zy3, 'zhangyu_xiangchen'), hasSkill(zy3, 'zhangyu_xiangchen'))
    check('命定：仍保留命定本身', hasSkill(zy3, 'zhangyu_mingding'))
    check('命定：摸相谶累计获得的技能数张牌', zy3.hand.length >= handBefore3 + 2,
        [handBefore3, zy3.hand.length])
    check('命定：随机获得三个技能', (zy3.acquiredSkills ?? []).length >= 3, zy3.acquiredSkills)
    const hpImmune = zy3.hp
    dealDamage(s3, s3.generals[0], zy3, 1)
    check('命定：免疫期间不受到伤害', zy3.hp === hpImmune, zy3.hp)

    // 点将（自对弈 / 复现用）：跳过选将，把指定武将钉进阵容
    const s4 = createLocalMatch(Faction.WARM, 1804, false, 'brawl')
    const pointed = applyPointGenerals(s4, ['zhangyu', 'luxun_shan'], 'both')
    check('点将：both 时点名武将先塞暖色方（最多三个）',
        !pointed && ['zhangyu', 'luxun_shan'].every(id => s4.pickState?.warmPicked.some(g => g.id === id)),
        [s4.pickState?.warmPicked.map(g => g.id), s4.pickState?.coolPicked.map(g => g.id)])
    const s4b = createLocalMatch(Faction.WARM, 1806, false, 'brawl')
    applyPointGenerals(s4b, ['zhangyu'], 'cool')
    check('点将：指定 cool 时塞进冷色方',
        !!s4b.pickState?.coolPicked.some(g => g.id === 'zhangyu') && s4b.phase === 'deploy',
        s4b.pickState?.coolPicked.map(g => g.id))
    check('点将：双方各选满三个且直接进入部署阶段',
        s4.pickState?.warmPicked.length === 3 && s4.pickState?.coolPicked.length === 3
        && s4.phase === 'deploy', [s4.pickState?.warmPicked.length, s4.phase])
    const badPoint = applyPointGenerals(createLocalMatch(Faction.WARM, 1805, false, 'brawl'), ['no_such_general'], 'both')
    check('点将：池里没有的武将直接报错', !!badPoint && 'error' in badPoint, badPoint)
}

finishChecks('张裕')
