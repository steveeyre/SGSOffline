/**
 * AI 策略增强 G：技能确认/发动判断里按场面取值的补强断言。
 *
 * 对照来源：client/src/engine/ai-respond/skill-activate-confirm.ts
 * 本批修四处固定取值：拒战敌我、评荐技能强度排序、断肠技能关键度排序、绡舞方向邻位敌我。
 * 全部固定种子/固定手牌，不依赖随机。
 */
import { CardSuit, Faction } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const HUMAN_IDS = ['liubei', 'zhangfei', 'zhenji']
const AI_IDS = ['caocao', 'guojia', 'machao']

function freshMatch(): ReturnType<typeof build> {
    const s = build(HUMAN_IDS, AI_IDS, 1841)
    for (const g of s.generals) { g.hand = []; g.alive = true }
    return s
}

/** 把 i 号位设为敌方（WARM）或己方（COOL）；应答者固定坐 3 号位（冷方） */
function setFoe(s: ReturnType<typeof build>, i: number, foe: boolean): void {
    s.generals[i].faction = foe ? Faction.WARM : Faction.COOL
}

/** 寅谋夹具：3 号位自己、4/5 队友（COOL），0/1/2 敌方（WARM） */
function setYinmouTeams(s: ReturnType<typeof build>): void {
    for (const i of [0, 1, 2]) setFoe(s, i, true)
    for (const i of [3, 4, 5]) setFoe(s, i, false)
}

describeSection('拒战（严颜）：只对敌方发动，核对攻击者/目标敌我')
{
    // 阴面：自己出杀拿目标一张牌，目标是敌人且有牌才发动
    const yinFoe = freshMatch()
    setFoe(yinFoe, 0, true)
    yinFoe.generals[0].hand = [card('jz-yin-foe', 'slash', CardSuit.SPADE, 7)]
    const pYinFoe: any = {}
    respondSkillActivateConfirm(yinFoe, AI_PLAYER_ID,
        { skillId: 'yanyan_juzhan', yanyan_juzhan_phase: 'yin',
            slashTargetIndex: 0, slashSourceIndex: 3 } as any, 3, pYinFoe)
    check('拒战（阴）：目标是敌方且有牌时发动', pYinFoe.action === 'confirm', pYinFoe.action)

    const yinAlly = freshMatch()
    setFoe(yinAlly, 4, false)
    yinAlly.generals[4].hand = [card('jz-yin-ally', 'slash', CardSuit.SPADE, 7)]
    const pYinAlly: any = {}
    respondSkillActivateConfirm(yinAlly, AI_PLAYER_ID,
        { skillId: 'yanyan_juzhan', yanyan_juzhan_phase: 'yin',
            slashTargetIndex: 4, slashSourceIndex: 3 } as any, 3, pYinAlly)
    check('拒战（阴）：目标是队友时不拿队友的牌', pYinAlly.action === 'decline', pYinAlly.action)

    // 阳面：成为杀目标后与攻击者各摸一张，只对敌方的攻击者发动
    const yangFoe = freshMatch()
    setFoe(yangFoe, 0, true)
    const pYangFoe: any = {}
    respondSkillActivateConfirm(yangFoe, AI_PLAYER_ID,
        { skillId: 'yanyan_juzhan', yanyan_juzhan_phase: 'yang',
            slashTargetIndex: 3, slashSourceIndex: 0 } as any, 3, pYangFoe)
    check('拒战（阳）：攻击者是敌方时发动', pYangFoe.action === 'confirm', pYangFoe.action)

    const yangAlly = freshMatch()
    setFoe(yangAlly, 4, false)
    const pYangAlly: any = {}
    respondSkillActivateConfirm(yangAlly, AI_PLAYER_ID,
        { skillId: 'yanyan_juzhan', yanyan_juzhan_phase: 'yang',
            slashTargetIndex: 3, slashSourceIndex: 4 } as any, 3, pYangAlly)
    check('拒战（阳）：攻击者是队友时不发动', pYangAlly.action === 'decline', pYangAlly.action)
}

describeSection('评荐（许劭）：三个候选按技能强度排序，取最强')
{
    // 洛神（20）强于魂姿（6）；两个都不在旧的手写短名单里，旧兜底会取第一项
    const a = freshMatch()
    const pA: any = {}
    respondSkillActivateConfirm(a, AI_PLAYER_ID,
        { skillId: 'xushao_pingjian',
            options: [{ action: 'sunce_hunzi' }, { action: 'zhenji_luoshen' }] } as any, 3, pA)
    check('评荐：取评分更高的洛神', pA.action === 'zhenji_luoshen', pA.action)

    const b = freshMatch()
    const pB: any = {}
    respondSkillActivateConfirm(b, AI_PLAYER_ID,
        { skillId: 'xushao_pingjian',
            options: [{ action: 'zhenji_luoshen' }, { action: 'sunce_hunzi' }] } as any, 3, pB)
    check('评荐：顺序反转仍取洛神', pB.action === 'zhenji_luoshen', pB.action)
}

describeSection('断肠（界蔡文姬）：被迫失去技能时先放弃评分最低的')
{
    // 魂姿（6）弱于洛神（20）；旧实现固定取列表最后一项
    const a = freshMatch()
    const pA: any = {}
    respondSkillActivateConfirm(a, AI_PLAYER_ID,
        { skillId: 'caiwenji_jie_duanchang',
            options: [{ action: 'sunce_hunzi' }, { action: 'zhenji_luoshen' }] } as any, 3, pA)
    check('断肠：先放弃评分最低的魂姿', pA.action === 'sunce_hunzi', pA.action)

    const b = freshMatch()
    const pB: any = {}
    respondSkillActivateConfirm(b, AI_PLAYER_ID,
        { skillId: 'caiwenji_jie_duanchang',
            options: [{ action: 'zhenji_luoshen' }, { action: 'sunce_hunzi' }] } as any, 3, pB)
    check('断肠：顺序反转仍放弃魂姿', pB.action === 'sunce_hunzi', pB.action)
}

describeSection('绡舞（来莺儿）：方向按两侧首位存活参与者的敌我选择')
{
    // 应答者坐 3 号位：上家 2 号位是敌人、下家 4 号位是队友 → 走上家
    const prevFoe = freshMatch()
    setFoe(prevFoe, 2, true)
    setFoe(prevFoe, 4, false)
    const pPrev: any = {}
    respondSkillActivateConfirm(prevFoe, AI_PLAYER_ID,
        { skillId: 'laiyinger_xiaowu_dir' } as any, 3, pPrev)
    check('绡舞：上家邻位是敌人时选上家', pPrev.action === 'prev', pPrev.action)

    // 下家 4 号位是敌人、上家 2 号位是队友 → 走下家
    const nextFoe = freshMatch()
    setFoe(nextFoe, 4, true)
    setFoe(nextFoe, 2, false)
    const pNext: any = {}
    respondSkillActivateConfirm(nextFoe, AI_PLAYER_ID,
        { skillId: 'laiyinger_xiaowu_dir' } as any, 3, pNext)
    check('绡舞：下家邻位是敌人时选下家', pNext.action === 'next', pNext.action)
}

describeSection('寅谋（谋庞统）：开局阴阳按场面取舍')
{
    // 己方有残血/缺牌队友：先开阳，阳牌给队友、失去后摸体力值张牌补血线
    const needy = freshMatch()
    setYinmouTeams(needy)
    needy.generals[4].hp = 1
    needy.generals[4].maxHp = 4
    needy.generals[4].hand = [card('pt-needy', 'peach', CardSuit.HEART, 3)]
    for (const i of [0, 1, 2, 5]) {
        needy.generals[i].hand = [
            card(`pt-n${i}a`, 'slash', CardSuit.SPADE, 4),
            card(`pt-n${i}b`, 'dodge', CardSuit.CLUB, 5),
        ]
    }
    const pNeedy: any = {}
    respondSkillActivateConfirm(needy, AI_PLAYER_ID,
        { skillId: 'pangtong_mou_yinmou', pangtong_mou_yinmou_stage: 'game_start' } as any, 3, pNeedy)
    check('寅谋：己方有残血缺牌队友时开阳', pNeedy.action === 'yang', pNeedy.action)

    // 己方队友都健康不缺牌、敌方有手牌厚的核心：开阴塞阴牌、逼其失去后弃牌
    const richFoe = freshMatch()
    setYinmouTeams(richFoe)
    richFoe.generals[4].hp = 3
    richFoe.generals[4].hand = [card('pt-a', 'slash', CardSuit.SPADE, 3), card('pt-a2', 'dodge', CardSuit.CLUB, 4)]
    richFoe.generals[5].hp = 3
    richFoe.generals[5].hand = [card('pt-b', 'slash', CardSuit.CLUB, 4), card('pt-b2', 'dodge', CardSuit.SPADE, 5)]
    richFoe.generals[0].hand = [
        card('pt-c', 'slash', CardSuit.HEART, 5), card('pt-d', 'slash', CardSuit.DIAMOND, 6),
        card('pt-e', 'dodge', CardSuit.SPADE, 7), card('pt-f', 'peach', CardSuit.CLUB, 8),
        card('pt-g', 'slash', CardSuit.HEART, 9),
    ]
    const pRich: any = {}
    respondSkillActivateConfirm(richFoe, AI_PLAYER_ID,
        { skillId: 'pangtong_mou_yinmou', pangtong_mou_yinmou_stage: 'game_start' } as any, 3, pRich)
    check('寅谋：敌方手牌厚且己方不缺牌时开阴', pRich.action === 'yin', pRich.action)
}

finishChecks('AI 策略增强 G')

function describeSection(title: string): void {
    console.log(`\n[${title}]`)
}
