/**
 * 乱斗池非族系第十三批·防御/肉盾主题（界曹冲 / 谋淳于琼 / 花鬘）
 *
 * 攻略依据：
 * - 界曹冲：称象凑 13 下次多亮 1 张（不可叠加、最多 5 张）；仁心优先救无法靠桃/酒自救的队友。
 * - 谋淳于琼：手里无【杀】时不要硬开顽抗（“抗”消不掉会阵亡）。
 * - 花鬘：嬉战通常弃牌打回合外收益；面对高爆发敌人且血量足够时失去 1 点体力保芳踪；
 *   花色 ♥无中 / ♦火杀 / ♣铁索 / ♠令目标视为使用酒，对敌人避免♠、能斩杀优先♦。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { aiRespond } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[乱斗池非族系第十三批·防御/肉盾主题（界曹冲/谋淳于琼/花鬘）]')

function stateWith(seed: number, cool: string[]) {
    const s = build(['caocao', 'guojia', 'machao'], cool, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    s.discard = []
    s.log = []
    s.deck = Array.from({ length: 20 }, (_, i) =>
        card(`df2-${seed}-d${i}`, BasicCardName.ATTACK, CardSuit.HEART, (i % 9) + 1))
    return s
}

// ── 界曹冲·称象：连续两次凑 13，标记不叠加（仍只 +1，最多亮 5 张）──
{
    const s = stateWith(9401, ['caochong_jie', 'sunquan', 'huatuo'])
    const cc = s.generals[0]
    const pendingCx = () => ({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'caochong_chengxiang', skillName: '称象' },
    }) as any
    // 第一次：4 张点数 1+3+4+5=13
    s.deck = [
        card('cx1-a', BasicCardName.ATTACK, CardSuit.HEART, 1),
        card('cx1-b', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('cx1-c', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
        card('cx1-d', BasicCardName.DODGE, CardSuit.SPADE, 5),
        ...s.deck,
    ]
    s.pendingResponseQueue = [pendingCx()]
    const c1 = handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const a1 = s.pendingResponseQueue[0] as any
    const picked1 = (a1?.context?.guanxingCards as any[] ?? []).map(c => c.id)
    handleRespond(s, AI_PLAYER_ID, { topCardIds: picked1, bottomCardIds: [] } as any)
    check('界曹冲称象：第一次凑 13 后记录下次多亮 1 张',
        !(c1 && 'error' in c1) && cc.chengxiangBonus === 1 && picked1.length === 4,
        { c1, bonus: cc.chengxiangBonus, picked1: picked1.length })
    // 第二次：应亮 5 张，点数 1+2+3+4+3=13，再次凑 13 后标记仍应为 1（旧实现叠到 2）
    s.deck = [
        card('cx2-a', BasicCardName.ATTACK, CardSuit.HEART, 1),
        card('cx2-b', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('cx2-c', BasicCardName.ATTACK, CardSuit.DIAMOND, 3),
        card('cx2-d', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('cx2-e', BasicCardName.ATTACK, CardSuit.HEART, 3),
        ...s.deck,
    ]
    s.pendingResponseQueue = [pendingCx()]
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const a2 = s.pendingResponseQueue[0] as any
    const picked2 = (a2?.context?.guanxingCards as any[] ?? []).map(c => c.id)
    handleRespond(s, AI_PLAYER_ID, { topCardIds: picked2, bottomCardIds: [] } as any)
    check('界曹冲称象：第二次亮 5 张且再次凑 13 后标记仍为 +1（不叠加、不超 5 张）',
        picked2.length === 5 && cc.chengxiangBonus === 1,
        { picked: picked2.length, bonus: cc.chengxiangBonus })
}

// ── 界曹冲·仁心 AI：队友自己能靠桃/酒救下时不盲目翻面；救不了才发动 ──
{
    const s = stateWith(9402, ['caochong_jie', 'sunquan', 'huatuo'])
    const cc = s.generals[0]
    const ally = s.generals[1]
    cc.hand = [card('rx-eq1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)]
    ally.hp = -1
    ally.alive = true
    ally.hand = [
        card('rx-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('rx-p2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'caochong_renxin', skillName: '仁心', caochong_renxin_targetIndex: 1 },
    }]
    const acted = aiRespond(s, AI_PLAYER_ID)
    check('仁心 AI：队友有两张桃可自救时不翻面（保留自己下回合）',
        acted && cc.flipped !== true && s.pendingResponseQueue.length === 0,
        { acted, flipped: cc.flipped, queue: s.pendingResponseQueue.length })
}
{
    const s = stateWith(9403, ['caochong_jie', 'sunquan', 'huatuo'])
    const cc = s.generals[0]
    const ally = s.generals[1]
    cc.hand = [card('rx2-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)]
    ally.hp = -1
    ally.alive = true
    ally.hand = []
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'caochong_renxin', skillName: '仁心', caochong_renxin_targetIndex: 1 },
    }]
    const acted = aiRespond(s, AI_PLAYER_ID)
    check('仁心 AI：队友无法自救时仍发动翻面救援',
        acted && cc.flipped === true,
        { acted, flipped: cc.flipped })
}

// ── 谋淳于琼·顽抗 AI：有【杀】才发动，没【杀】不硬开 ──
{
    const s = stateWith(9404, ['chunyuqiong_mou', 'sunquan', 'huatuo'])
    const cy = s.generals[0]
    cy.hp = 0
    cy.alive = true
    cy.hand = [card('wk-sha', BasicCardName.ATTACK, CardSuit.HEART, 6)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'chunyuqiong_mou_wankang', skillName: '顽抗' },
    }]
    const acted = aiRespond(s, AI_PLAYER_ID)
    check('顽抗 AI：手里有【杀】时发动，回复体力并获得“抗”摸两张',
        acted && cy.hp === 1 && (cy.wankangMarks ?? 0) === 1 && cy.hand.length === 3,
        { acted, hp: cy.hp, marks: cy.wankangMarks, hand: cy.hand.length })
}
{
    const s = stateWith(9405, ['chunyuqiong_mou', 'sunquan', 'huatuo'])
    const cy = s.generals[0]
    cy.hp = 0
    cy.alive = true
    cy.hand = [card('wk-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'chunyuqiong_mou_wankang', skillName: '顽抗' },
    }]
    const acted = aiRespond(s, AI_PLAYER_ID)
    check('顽抗 AI：手里没有【杀】时不硬开，不获得“抗”',
        acted && (cy.wankangMarks ?? 0) === 0 && cy.hp === 0,
        { acted, hp: cy.hp, marks: cy.wankangMarks })
}
{
    // 收尾：回合结束时仍有“抗”，停止出杀后 → 阵亡并清空标记
    const s = stateWith(9407, ['chunyuqiong_mou', 'sunquan', 'huatuo'])
    const cy = s.generals[0]
    const foe = s.generals[3]
    cy.hp = 1
    cy.alive = true
    cy.wankangTurn = s.turnSerial
    cy.wankangMarks = 1
    cy.wankangSources = [3]
    foe.alive = true
    runEndPhaseSkills(s, cy)
    const ask = findPending(s, 'chunyuqiong_mou_wankang_slash')
    check('顽抗：回合结束时挂出剩余“抗”的出杀询问', !!ask, queue(s))
    if (ask) {
        handleRespond(s, cy.playerId, { action: 'stop' } as any)
        check('顽抗：停止出杀后仍有“抗” → 阵亡并清空标记',
            !cy.alive && (cy.wankangMarks ?? 0) === 0 && cy.wankangTurn === undefined,
            { alive: cy.alive, marks: cy.wankangMarks, hp: cy.hp, queue: queue(s) })
    }
}

// ── 花鬘·嬉战 AI：高爆发敌人且血够 -> 失去体力保芳踪；普通敌人 -> 弃牌；选牌优先斩杀♦/过牌♥ ──
{
    const s = stateWith(9406, ['huaman', 'sunquan', 'huatuo'])
    const hm = s.generals[0]
    // 3 号位与花鬘距离超出无武器攻击范围；用相邻的 5 号位验证「能打到花鬘的高爆发敌人」
    const enemy = s.generals[5]
    enemy.hand = Array.from({ length: 5 }, (_, i) =>
        card(`hm-e${i}`, BasicCardName.ATTACK, CardSuit.HEART, i + 2))
    hm.hp = 4
    hm.hand = [card('hm-card', BasicCardName.ATTACK, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'huaman_xizhan_ask', skillName: '嬉战', huaman_xizhan_target: 5,
            options: [
                { action: 'discard', label: '弃置一张牌' },
                { action: 'losehp', label: '失去1点体力' },
            ],
        },
    }]
    const acted = aiRespond(s, AI_PLAYER_ID)
    check('嬉战 AI：面对高爆发敌人且血量充足时失去 1 点体力保芳踪',
        acted && hm.hp === 3 && hm.hand.length === 1 && hm.fangzongOffTurn !== s.turnSerial,
        { acted, hp: hm.hp, hand: hm.hand.length, offTurn: hm.fangzongOffTurn })
}
{
    const s = stateWith(9407, ['huaman', 'sunquan', 'huatuo'])
    const hm = s.generals[0]
    const enemy = s.generals[3]
    enemy.hp = 1
    enemy.alive = true
    hm.hand = [
        card('hm-heart', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('hm-diamond', BasicCardName.ATTACK, CardSuit.DIAMOND, 12),
        card('hm-spade', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: 0,
        context: {
            skillId: 'huaman_xizhan_pick', skillName: '嬉战', count: 1,
            candidateCardIds: hm.hand.map(c => c.id), huaman_xizhan_target: 3,
        },
    }]
    const acted = aiRespond(s, AI_PLAYER_ID)
    check('嬉战 AI：对 1 血敌人优先弃♦当火【杀】斩杀（不选♠送酒）',
        acted && !hm.hand.some(c => c.id === 'hm-diamond') && hm.hand.some(c => c.id === 'hm-spade'),
        { acted, hand: hm.hand.map(c => c.id) })
}

finishChecks('乱斗池非族系第十三批·防御/肉盾主题（界曹冲/谋淳于琼/花鬘）')