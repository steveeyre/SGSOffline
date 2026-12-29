/**
 * 第一百零五批：闪诸葛诞【坐瞻/阑干】、诸葛果【祈禳】、谋诸葛瑾【厚德/讨州】攻略专用运行期 AI。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零五批：闪诸葛诞 / 诸葛果 / 谋诸葛瑾]')

function prep(seed: number, aiIds: string[]) {
    const s = build(['caocao', 'guojia', 'machao'], aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
    }
    return s
}
const atk = (id: string, v = 7) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, v)
const dodge = (id: string, v = 2) => card(id, BasicCardName.DODGE, CardSuit.HEART, v)

// 闪诸葛诞
{
    const s = prep(145001, ['zhugedan_shan', 'chentai', 'yangwan'])
    s.generals[1].hp = s.generals[1].maxHp
    s.generals[2].hp = 1
    s.generals[3].hp = s.generals[3].maxHp
    const p0: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhugedan_shan_zuozhan_first', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p0)
    check('坐瞻选人 AI：优先选体力高的队友抬攻击范围', p0.targetIndex === 1, p0)

    s.generals[0].hp = 2
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhugedan_shan_langan_choose',
        options: [{ action: 'recover', label: '回血' }, { action: 'draw', label: '摸牌' }],
    } as any, 0, p1)
    check('阑干 AI：残血时优先回血保命', p1.action === 'recover', p1)

    s.generals[0].hp = 3
    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhugedan_shan_langan_choose',
        options: [{ action: 'recover', label: '回血' }, { action: 'draw', label: '摸牌' }],
    } as any, 0, p2)
    check('阑干 AI：血线安全时选择摸两张补牌', p2.action === 'draw', p2)
}

// 诸葛果
{
    const s = prep(145002, ['zhugeguo', 'chentai', 'yangwan'])
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhugeguo_qirang_ask',
        options: [{ action: 'confirm', label: '拿锦囊' }, { action: 'decline', label: '不拿' }],
    } as any, 0, p0)
    check('祈禳 AI：装备进区有锦囊可拿时发动', p0.action === 'confirm', p0)
}

// 谋诸葛瑾
{
    const s = prep(145003, ['zhugejin_mou', 'chentai', 'yangwan'])
    s.generals[3].hand = [atk('zj-u-a')]
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_houde', zhugejin_mou_houde_userIndex: 3,
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p0)
    check('厚德确认 AI：双方有牌可弃时发动令牌无效', p0.action === 'confirm', p0)

    s.generals[0].hand = [dodge('zj-o-d'), atk('zj-o-a')]
    s.generals[3].hand = [atk('zj-u-a')]
    const p1: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_houde_pay', count: 1, zhugejin_mou_houde_userIndex: 3,
        candidateCardIds: ['zj-o-d', 'zj-o-a', 'zj-u-a'],
    } as any, 0, p1)
    check('厚德弃牌 AI：优先弃敌方使用者的牌，保留自己防御牌',
        JSON.stringify(p1.cardIds) === JSON.stringify(['zj-u-a']), p1)

    s.generals[3].hand = [atk('zj-e1')]
    s.generals[4].hand = [atk('zj-e2'), atk('zj-e3'), atk('zj-e4')]
    s.generals[1].hand = [atk('zj-a1'), atk('zj-a2')]
    const p2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_taozhou_target', candidateIndices: [1, 3, 4],
    } as any, 0, p2)
    check('讨州目标 AI：优先手牌最少、容易落入加伤圈的敌人', p2.targetIndex === 3, p2)

    ;(s.generals[0] as any).taozhouTargetIndex = 3
    const p3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_taozhou_num',
        options: [{ action: 'num1', label: '1' }, { action: 'num2', label: '2' }, { action: 'num3', label: '3' }],
    } as any, 0, p3)
    check('讨州选数 AI：对敌人选大数3套加伤/自矜', p3.action === 'num3', p3)

    ;(s.generals[0] as any).taozhouTargetIndex = 1
    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_taozhou_num',
        options: [{ action: 'num1', label: '1' }, { action: 'num2', label: '2' }, { action: 'num3', label: '3' }],
    } as any, 0, p4)
    check('讨州选数 AI：对队友选小数1保证双方各摸一张', p4.action === 'num1', p4)

    s.generals[3].hand = [atk('zj-g1'), atk('zj-g2'), atk('zj-g3')]
    ;(s.generals[0] as any).taozhouNumber = 3
    const p5: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_taozhou_pick', count: 3,
        candidateCardIds: ['zj-g1', 'zj-g2', 'zj-g3'],
    } as any, 3, p5)
    check('讨州交牌 AI：敌人被讨州时尽量不给牌触发加伤',
        Array.isArray(p5.cardIds) && p5.cardIds.length === 0, p5)

    s.generals[1].hand = [atk('zj-ag1'), atk('zj-ag2')]
    ;(s.generals[0] as any).taozhouNumber = 3
    const p6: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_taozhou_pick', count: 2,
        candidateCardIds: ['zj-ag1', 'zj-ag2'],
    } as any, 1, p6)
    check('讨州交牌 AI：队友被讨州时交足手牌换双方摸牌',
        Array.isArray(p6.cardIds) && p6.cardIds.length === 2, p6)
}

finishChecks('闪诸葛诞 / 诸葛果 / 谋诸葛瑾 AI 检查')