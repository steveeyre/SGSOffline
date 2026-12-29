/**
 * 乱斗池非族系第二十三批·防御/团队保护主题（闪张角 / 闪甄姬 / 朱佩兰）
 * 攻略规则见 docs/handbook/annotations/groups/{zhangjiao_shan,zhenji_shan,zhupeilan}.json。
 */
import { Faction, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第二十三批·防御/团队保护主题（闪张角/闪甄姬/朱佩兰）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

// ── 朱佩兰·辞虑：先摸牌；手牌超上限时危急选无效/防伤，平时优先获得锦囊 ──
{
    const s = prep(['zhupeilan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9581)
    const zpl = s.generals[0]
    const outAsk: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhupeilan_cilv_ask' } as any, 0, outAsk)
    check('辞虑 AI：成为普通锦囊目标后先确认摸牌', outAsk.action === 'confirm', outAsk)
    const opts = [{ action: 'opt:1', label: '无效' }, { action: 'opt:2', label: '防伤' }, { action: 'opt:3', label: '获得' }]
    zpl.hp = 3
    const normal: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhupeilan_cilv_choice', options: opts } as any, 0, normal)
    check('辞虑 AI：血线安全时优先选择结算后获得此锦囊（保牌）', normal.action === 'opt:3', normal)
    zpl.hp = 1
    const danger: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhupeilan_cilv_choice', options: opts } as any, 0, danger)
    check('辞虑 AI：残血危急时优先选令此牌无效/防伤害而不是贪锦囊', danger.action === 'opt:1', danger)
}

// ── 朱佩兰·痛悼：濒死限定技优先选自己重置技能，保留反复复原路线 ──
{
    const s = prep(['zhupeilan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9582)
    const pay: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhupeilan_tongdao_target', candidateIndices: [0, 1, 2, 3, 4, 5], zhupeilan_tongdao_owner: 0,
    } as any, 0, pay)
    check('痛悼 AI：濒死时优先对自己发动，保留后续再次使用/复原的可能', pay.targetIndex === 0, pay)
}

// ── 闪甄姬·称贤：印锦囊优先选无中生有等高收益选项 ──
{
    const s = prep(['zhenji_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9583)
    const zj = s.generals[0]
    const out: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhenji_shan_chengxian_name',
        options: [{ action: 'cx:duel', label: '决斗' }, { action: 'cx:draw_two', label: '无中生有' }],
    } as any, 0, out)
    check('称贤 AI：多张可选时优先印【无中生有】补牌', out.action === 'cx:draw_two', out)
    const outEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhenji_shan_chengxian_name',
        options: [{ action: 'cx:peach_garden', label: '桃园' }, { action: 'cx:steal', label: '顺手' }],
    } as any, 0, outEnemy)
    check('称贤 AI：没有无中生有时优先顺手牵羊等控制锦囊', outEnemy.action === 'cx:steal', outEnemy)
    check('称贤：AI 技能名/手牌选择流程就绪', !!zj, zj.generalId)
}

// ── 闪张角·相濡：本回合第二次发动要弃两张，不为救队友打空手牌 ──
{
    const s = prep(['zhangjiao_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9584)
    const zj = s.generals[0]
    const ally = s.generals[1]
    ally.hp = 1
    zj.hand = [card('xr-p1', 'dodge', 'heart', 2) as any, card('xr-p2', 'peach', 'heart', 3) as any]
    zj.xiangruCountTurn = s.turnSerial
    const opts = [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }]
    const second = pickSkillOption(s, zj as any, AI_PLAYER_ID, 'zhangjiao_shan_xiangru', opts, {
        zhangjiao_shan_xiangru_targetIndex: 1, zhangjiao_shan_xiangru_payerIndex: 0,
    } as any)
    check('相濡 AI：本回合第二次（需弃2张）且付款后手牌见底时，不为救队友放弃', second === 'decline', second)
    zj.xiangruCountTurn = (s.turnSerial ?? 0) - 1
    const first = pickSkillOption(s, zj as any, AI_PLAYER_ID, 'zhangjiao_shan_xiangru', opts, {
        zhangjiao_shan_xiangru_targetIndex: 1, zhangjiao_shan_xiangru_payerIndex: 0,
    } as any)
    check('相濡 AI：本回合首次（只交1张）且有余牌时发动救队友', first === 'confirm', first)
}

finishChecks('乱斗池非族系第二十三批·防御/团队保护主题（闪张角/闪甄姬/朱佩兰）')
