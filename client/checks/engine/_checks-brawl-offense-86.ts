/**
 * 第一百零八批：谋祝融【牙镰】/ 司马昭【荡异】/ SP吕蒙【博图】/ 界吕蒙【勤学】攻略专用 AI。
 * 覆盖确认 / 选项取舍；人工选择窗口保持原样。断言在补齐 AI 前会失败。
 *
 * 本轮作者口径：
 * - 牙镰（zhurong_mou_yalian）：改为人工确认 + 选目标窗口；AI 只在合格候选有敌人时确认并只打敌人；
 * - 荡异（simazhao_dangyi）：改为伤害前人工确认，确认后才扣次数并令伤害 +1；AI 只对敌方目标确认；
 * - 博图：SP吕蒙走独立技能 id lvmeng_sp_botu，界面/AI结算与界吕蒙 lvmeng_jie_botu 拆分。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { respondChooseTarget } from '../../src/engine/ai-respond-targets'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第一百零八批：牙镰 / 荡异 / 博图 / 勤学 AI]')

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
const slash = (id: string, v = 7, suit = CardSuit.SPADE) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 2)

// ── 勤学（界吕蒙）：残血回1点保命；血线健康或已满血时摸两张 ──
// 攻略：摸2还是回1看血线和手牌；回复溢出时不选回复。
{
    // 血线 1：回1点体力保命
    const s1 = prep(146100, ['lvmeng_jie', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 1
    s1.generals[0].maxHp = 4
    s1.generals[0].hand = [slash('qx-a1')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'lvmeng_jie_qinxue',
        options: [
            { action: 'draw', label: '摸两张牌' },
            { action: 'recover', label: '回复1点体力' },
        ],
    } as any, 0, p1)
    check('勤学 AI：残血（1血）选择回复1点体力', p1.action === 'recover', p1)

    // 血线 3：摸两张牌蓄爆
    const s2 = prep(146101, ['lvmeng_jie', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 3
    s2.generals[0].maxHp = 4
    s2.generals[0].hand = [slash('qx-b1'), dodge('qx-b2')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'lvmeng_jie_qinxue',
        options: [
            { action: 'draw', label: '摸两张牌' },
            { action: 'recover', label: '回复1点体力' },
        ],
    } as any, 0, p2)
    check('勤学 AI：血线健康时摸两张牌', p2.action === 'draw', p2)

    // 满血：回复溢出，改摸两张
    const s3 = prep(146102, ['lvmeng_jie', 'liubei', 'zhangfei'])
    s3.generals[0].hp = 4
    s3.generals[0].maxHp = 4
    s3.generals[0].hand = [slash('qx-c1')]
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'lvmeng_jie_qinxue',
        options: [
            { action: 'draw', label: '摸两张牌' },
            { action: 'recover', label: '回复1点体力' },
        ],
    } as any, 0, p3)
    check('勤学 AI：满血时回复溢出，选摸两张牌', p3.action === 'draw', p3)
}

// ── 勤学 AI（作者新口径）：不再固定低血阈值——有爆发/斩杀机会时低血也摸牌追求方差；求稳时血线未危也回复 ──
{
    // 自身 1 血但手握多张伤害牌且敌方有 1 血可斩杀：选摸两张追求爆发/方差
    const s1 = prep(146103, ['lvmeng_jie', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 1; s1.generals[0].maxHp = 4
    s1.generals[0].hand = [slash('qx-d1'), slash('qx-d2'), dodge('qx-d3')]
    s1.generals[3].hp = 1; s1.generals[3].maxHp = 4
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'lvmeng_jie_qinxue',
        options: [
            { action: 'draw', label: '摸两张牌' },
            { action: 'recover', label: '回复1点体力' },
        ],
    } as any, 0, p1)
    check('勤学 AI：低血但有立即斩杀机会时选摸牌求爆发', p1.action === 'draw', p1)

    // 自身 2 血、手里没有伤害牌且敌方血线健康：没有爆发机会，求稳回复（不是只在 1 血才回）
    const s2 = prep(146104, ['lvmeng_jie', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 2; s2.generals[0].maxHp = 4
    s2.generals[0].hand = [dodge('qx-e1'), dodge('qx-e2'), card('qx-e3', BasicCardName.PEACH, CardSuit.HEART, 6)]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'lvmeng_jie_qinxue',
        options: [
            { action: 'draw', label: '摸两张牌' },
            { action: 'recover', label: '回复1点体力' },
        ],
    } as any, 0, p2)
    check('勤学 AI：2 血且无爆发机会时求稳回复体力', p2.action === 'recover', p2)
}

// ── 博图：SP吕蒙独立技能 id lvmeng_sp_botu（不再复用界吕蒙的 lvmeng_jie_botu）；手牌/牌堆有牌时确认额外回合；两手空空且牌堆空时放弃 ──
// 攻略：额外回合前先确认牌堆与手牌，避免额外回合断杀断防御；凑不齐四花色的回合不强求（条件已由结算层筛除）。
{
    // 手牌与牌堆都有牌：确认发动额外回合
    const s1 = prep(146110, ['lvmeng_sp', 'liubei', 'zhangfei'])
    s1.generals[0].hand = [slash('bt-a1')]
    s1.deck = [dodge('bt-a2')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, { skillId: 'lvmeng_sp_botu' } as any, 0, p1)
    check('博图 AI（SP吕蒙）：独立入口 lvmeng_sp_botu 手牌/牌堆有牌时确认额外回合', p1.action === 'confirm', p1)

    // 两手空空且牌堆空：额外回合没有可打的牌，放弃
    const s2 = prep(146111, ['lvmeng_sp', 'liubei', 'zhangfei'])
    s2.generals[0].hand = []
    s2.deck = []
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, { skillId: 'lvmeng_sp_botu' } as any, 0, p2)
    check('博图 AI（SP吕蒙）：两手空空且牌堆空时放弃额外回合', p2.action === 'decline', p2)

    // 手牌空但牌堆有牌：额外回合仍可摸牌续上，确认发动
    const s3 = prep(146112, ['lvmeng_sp', 'liubei', 'zhangfei'])
    s3.generals[0].hand = []
    s3.deck = [slash('bt-b1'), dodge('bt-b2')]
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, { skillId: 'lvmeng_sp_botu' } as any, 0, p3)
    check('博图 AI（SP吕蒙）：手牌空但牌堆有牌时仍确认额外回合', p3.action === 'confirm', p3)

    // 界吕蒙仍走自己的 lvmeng_jie_botu 分支（确认与放弃两向都验证）
    const s4 = prep(146113, ['lvmeng_jie', 'liubei', 'zhangfei'])
    s4.generals[0].hand = [slash('bt-c1')]
    s4.deck = [dodge('bt-c2')]
    const p4: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, { skillId: 'lvmeng_jie_botu' } as any, 0, p4)
    check('博图 AI（界吕蒙）：走 lvmeng_jie_botu 分支，手牌/牌堆有牌时确认', p4.action === 'confirm', p4)
    const s5 = prep(146114, ['lvmeng_jie', 'liubei', 'zhangfei'])
    s5.generals[0].hand = []
    s5.deck = []
    const p5: any = {}
    respondSkillActivateConfirm(s5, AI_PLAYER_ID, { skillId: 'lvmeng_jie_botu' } as any, 0, p5)
    check('博图 AI（界吕蒙）：两手空空且牌堆空时放弃', p5.action === 'decline', p5)
}

// ── 牙镰（谋祝融）AI：只在合格候选里有敌人时确认，选目标只挑敌人 ──
{
    const s1 = prep(146120, ['zhurong_mou', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 4
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'zhurong_mou_yalian',
        candidateIndices: [1], // 只有己方队友
    } as any, 0, p1)
    check('牙镰 AI：合格候选只有队友时放弃（避免火杀烧队友）', p1.action !== 'confirm', p1)

    const s2 = prep(146121, ['zhurong_mou', 'liubei', 'zhangfei'])
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'zhurong_mou_yalian',
        candidateIndices: [3, 1], // 3 是敌方（人类队），1 是己方队友
    } as any, 0, p2)
    check('牙镰 AI：合格候选有敌人时确认发动', p2.action === 'confirm', p2)

    const s3 = prep(146122, ['zhurong_mou', 'liubei', 'zhangfei'])
    const p3: any = {}
    respondChooseTarget(s3, AI_PLAYER_ID, {
        skillId: 'zhurong_mou_yalian_target',
        candidateIndices: [3, 4, 1],
    } as any, 0, p3)
    check('牙镰 AI：选目标只挑候选里的敌方角色',
        Array.isArray(p3.targetIndices) && p3.targetIndices.length > 0
        && p3.targetIndices.every((i: number) => i >= 3), p3)
}

// ── 荡异（司马昭）：伤害结算前人工确认，确认后扣次数并 +1；AI 只对敌方目标确认 ──
{
    const s1 = prep(146130, ['simazhao', 'liubei', 'zhangfei'])
    const atk = s1.generals[0]
    const target = s1.generals[3]
    const hpBefore = target.hp
    atk.acquiredSkills = ['simazhao_dangyi']
    atk.dangyiLeft = 1
    dealDamage(s1, atk, target, 1)
    const ask = findPending(s1, 'simazhao_dangyi_confirm')
    check('荡异：造成伤害时先挂人工确认，不自动加伤', !!ask && target.hp === hpBefore,
        `${!!ask}/${target.hp}/${hpBefore}`)
    handleRespond(s1, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('荡异：确认后伤害 +1 且次数扣减',
        target.hp === hpBefore - 2 && atk.dangyiLeft === 0,
        `hp ${hpBefore}→${target.hp} left=${atk.dangyiLeft}`)

    const s2 = prep(146131, ['simazhao', 'liubei', 'zhangfei'])
    const atk2 = s2.generals[0]
    const target2 = s2.generals[3]
    const hpBefore2 = target2.hp
    atk2.acquiredSkills = ['simazhao_dangyi']
    atk2.dangyiLeft = 1
    dealDamage(s2, atk2, target2, 1)
    handleRespond(s2, AI_PLAYER_ID, { action: 'decline' } as any)
    check('荡异：放弃后伤害不 +1 且次数不扣',
        target2.hp === hpBefore2 - 1 && atk2.dangyiLeft === 1,
        `hp ${hpBefore2}→${target2.hp} left=${atk2.dangyiLeft}`)
}

{
    const s = prep(146132, ['simazhao', 'liubei', 'zhangfei'])
    s.generals[0].acquiredSkills = ['simazhao_dangyi']
    s.generals[0].dangyiLeft = 1
    const pEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'simazhao_dangyi_confirm',
        simazhao_dangyi_attackerIndex: 0,
        simazhao_dangyi_targetIndex: 3,
        simazhao_dangyi_amount: 1,
    } as any, 0, pEnemy)
    check('荡异 AI：确认对敌方目标加伤', pEnemy.action === 'confirm', pEnemy)

    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'simazhao_dangyi_confirm',
        simazhao_dangyi_attackerIndex: 0,
        simazhao_dangyi_targetIndex: 1,
        simazhao_dangyi_amount: 1,
    } as any, 0, pAlly)
    check('荡异 AI：不对己方目标确认加伤', pAlly.action !== 'confirm', pAlly)
}

finishChecks('第一百零八批：牙镰 / 荡异 / 博图 / 勤学 AI 检查')
