/**
 * 第一百零八批：谋祝融【牙镰】/ 司马昭【荡异】/ SP吕蒙【博图】/ 界吕蒙【勤学】攻略专用 AI。
 * 覆盖确认 / 选项取舍；人工选择窗口保持原样。断言在补齐 AI 前会失败。
 *
 * 已核无决策点（当前实现为自动结算，AI 无可选入口，不在本批硬造分支）：
 * - 牙镰（zhurong_mou_yalian）：阶段结束自动对全部合格目标视为火【杀】，
 *   引擎未挂确认 / 选目标 / 选项 / 选牌询问。
 * - 荡异（simazhao_dangyi）：伤害结算链内自动 +1 并扣减 dangyiLeft，未挂确认询问。
 */
import { BasicCardName, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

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

// ── 博图（SP吕蒙，复用界吕蒙确认入口 lvmeng_jie_botu）：手牌/牌堆有牌时确认额外回合；两手空空且牌堆空时放弃 ──
// 攻略：额外回合前先确认牌堆与手牌，避免额外回合断杀断防御；凑不齐四花色的回合不强求（条件已由结算层筛除）。
{
    // 手牌与牌堆都有牌：确认发动额外回合
    const s1 = prep(146110, ['lvmeng_sp', 'liubei', 'zhangfei'])
    s1.generals[0].hand = [slash('bt-a1')]
    s1.deck = [dodge('bt-a2')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, { skillId: 'lvmeng_jie_botu' } as any, 0, p1)
    check('博图 AI：手牌/牌堆有牌时确认额外回合', p1.action === 'confirm', p1)

    // 两手空空且牌堆空：额外回合没有可打的牌，放弃
    const s2 = prep(146111, ['lvmeng_sp', 'liubei', 'zhangfei'])
    s2.generals[0].hand = []
    s2.deck = []
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, { skillId: 'lvmeng_jie_botu' } as any, 0, p2)
    check('博图 AI：两手空空且牌堆空时放弃额外回合', p2.action === 'decline', p2)

    // 手牌空但牌堆有牌：额外回合仍可摸牌续上，确认发动
    const s3 = prep(146112, ['lvmeng_sp', 'liubei', 'zhangfei'])
    s3.generals[0].hand = []
    s3.deck = [slash('bt-b1'), dodge('bt-b2')]
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, { skillId: 'lvmeng_jie_botu' } as any, 0, p3)
    check('博图 AI：手牌空但牌堆有牌时仍确认额外回合', p3.action === 'confirm', p3)
}

finishChecks('第一百零八批：牙镰 / 荡异 / 博图 / 勤学 AI 检查')
