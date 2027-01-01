/**
 * 第一百零九批：张昌蒲【省身】/ 族杨众·族杨修【去惑】/ 蔡瑁【精舟】/ 界简雍【纵适】攻略专用 AI。
 * 覆盖确认 / 选目标取舍；人工选择窗口保持原样。断言在补齐 AI 前会失败。
 *
 * 作者口径落地（后续修订）：省身、纵适按文本“可以”改为可选择不发动，已补人工确认窗口与 AI 确认分支；
 * 结算窗口中不发动时分别不摸牌/不累计严教，或保留拼点牌于弃牌堆。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零九批：省身 / 去惑 / 精舟 / 纵适 AI]')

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
        g.chained = false
        g.skillsUsedThisTurn = []
    }
    return s
}
const slash = (id: string, v = 7, suit = CardSuit.SPADE) => card(id, BasicCardName.ATTACK, suit, v)

// ── 精舟（caimao_jingzhou）：受伤后选至多体力值名角色——未横置的敌方连上铁索配合属性传导，
//    已横置的己方解除连环；不给敌方解除连环、不把己方连上；无可取目标则放弃 ──
// 攻略：配合属性杀队友把自己与多名敌人连上铁索传导伤害；目标数按受伤后体力值算；
// 不要为连人主动卖血到残血（卖血时机由出牌层把控，这里只定询问内取舍）。
{
    // 敌方 idx3/5 未横置、idx4 已横置；己方 idx2 已横置、idx1 未横置；self 未横置，体力 3
    const s1 = prep(147100, ['caimao', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 3; s1.generals[0].maxHp = 4
    s1.generals[1].chained = false
    s1.generals[2].chained = true
    s1.generals[3].chained = false
    s1.generals[4].chained = true
    s1.generals[5].chained = false
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'caimao_jingzhou', caimao_jingzhou_max: 3,
    } as any, 0, p1)
    check('精舟 AI：有未横置敌方时确认发动', p1.action === 'confirm', p1)
    check('精舟 AI：选目标优先连未横置敌方（3、5）',
        Array.isArray(p1.targetIndices) && p1.targetIndices.includes(3) && p1.targetIndices.includes(5), p1)
    check('精舟 AI：不给已横置敌方解除连环（不选 4）',
        Array.isArray(p1.targetIndices) && !p1.targetIndices.includes(4), p1)
    check('精舟 AI：不把未横置己方连上（不选 1）',
        Array.isArray(p1.targetIndices) && !p1.targetIndices.includes(1), p1)
    check('精舟 AI：目标数不超过体力值上限 3',
        Array.isArray(p1.targetIndices) && p1.targetIndices.length <= 3, p1)

    // 敌方全部已横置、己方全部未横置：无可取目标，放弃发动
    const s2 = prep(147101, ['caimao', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 3; s2.generals[0].maxHp = 4
    s2.generals[1].chained = false
    s2.generals[2].chained = false
    s2.generals[3].chained = true
    s2.generals[4].chained = true
    s2.generals[5].chained = true
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'caimao_jingzhou', caimao_jingzhou_max: 3,
    } as any, 0, p2)
    check('精舟 AI：无可取目标（敌方已横置 / 己方未横置）时放弃', p2.action === 'decline', p2)

    // 体力 2：敌方三人未横置、己方 idx1 已横置；目标只取敌方且不超过 2 名
    const s3 = prep(147102, ['caimao', 'liubei', 'zhangfei'])
    s3.generals[0].hp = 2; s3.generals[0].maxHp = 4
    s3.generals[1].chained = true
    s3.generals[2].chained = false
    s3.generals[3].chained = false
    s3.generals[4].chained = false
    s3.generals[5].chained = false
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caimao_jingzhou', caimao_jingzhou_max: 2,
    } as any, 0, p3)
    check('精舟 AI：体力 2 时目标数不超过 2',
        p3.action === 'confirm' && Array.isArray(p3.targetIndices) && p3.targetIndices.length <= 2, p3)
    check('精舟 AI：上限受限时优先连敌方、不选已横置己方',
        Array.isArray(p3.targetIndices) && p3.targetIndices.every((i: number) => [3, 4, 5].includes(i)), p3)

    // 体力 1：仅一名敌方未横置，其余敌方已横置；只连这名敌方
    const s4 = prep(147103, ['caimao', 'liubei', 'zhangfei'])
    s4.generals[0].hp = 1; s4.generals[0].maxHp = 4
    s4.generals[1].chained = false
    s4.generals[2].chained = false
    s4.generals[3].chained = false
    s4.generals[4].chained = true
    s4.generals[5].chained = true
    const p4: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, {
        skillId: 'caimao_jingzhou', caimao_jingzhou_max: 1,
    } as any, 0, p4)
    check('精舟 AI：体力 1 时只连唯一未横置敌方',
        p4.action === 'confirm' && Array.isArray(p4.targetIndices) && p4.targetIndices.length === 1 && p4.targetIndices[0] === 3, p4)
}

// ── 去惑（yang_zu_quhuo，族杨众 / 族杨修共用）：在合法同族受伤角色里优先救缺体力最多的己方；
//    没有受伤己方可回时放弃，不把回复浪费在满血角色或敌方身上 ──
// 攻略：每回合只触发一次；回复前确认目标未满血，别让回复溢出；优先给己方同族。
function quhuoOptions(s: any) {
    return s.generals.map((g: any, idx: number) => g.alive
        ? { action: `quhuo_${idx}`, label: `令【${g.generalId}】回复1点体力` }
        : null).filter(Boolean)
}
{
    // 己方 idx1 缺 2 血、idx2 满血；敌方 idx3 缺 3 血：救己方缺最多的 idx1
    const s1 = prep(147110, ['yangzhong_zu', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 3; s1.generals[0].maxHp = 4
    s1.generals[1].hp = 2; s1.generals[1].maxHp = 4
    s1.generals[2].hp = 4; s1.generals[2].maxHp = 4
    s1.generals[3].hp = 1; s1.generals[3].maxHp = 4
    s1.generals[4].hp = 4; s1.generals[4].maxHp = 4
    s1.generals[5].hp = 4; s1.generals[5].maxHp = 4
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'yang_zu_quhuo', options: quhuoOptions(s1),
    } as any, 0, p1)
    check('去惑 AI：优先救缺体力最多的己方同族', p1.action === 'quhuo_1', p1)

    // 己方都满血，只有敌方受伤：放弃，不把回复送给敌人
    const s2 = prep(147111, ['yangzhong_zu', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 4; s2.generals[0].maxHp = 4
    s2.generals[1].hp = 4; s2.generals[1].maxHp = 4
    s2.generals[2].hp = 4; s2.generals[2].maxHp = 4
    s2.generals[3].hp = 1; s2.generals[3].maxHp = 4
    s2.generals[4].hp = 4; s2.generals[4].maxHp = 4
    s2.generals[5].hp = 2; s2.generals[5].maxHp = 4
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'yang_zu_quhuo', options: quhuoOptions(s2),
    } as any, 0, p2)
    check('去惑 AI：只有敌方受伤时放弃发动', p2.action === 'decline', p2)

    // 自己受伤、己方队友满血、敌方受伤：可以回自己
    const s3 = prep(147112, ['yangxiu_zu', 'liubei', 'zhangfei'])
    s3.generals[0].hp = 2; s3.generals[0].maxHp = 3
    s3.generals[1].hp = 3; s3.generals[1].maxHp = 3
    s3.generals[2].hp = 3; s3.generals[2].maxHp = 3
    s3.generals[3].hp = 1; s3.generals[3].maxHp = 4
    s3.generals[4].hp = 4; s3.generals[4].maxHp = 4
    s3.generals[5].hp = 4; s3.generals[5].maxHp = 4
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'yang_zu_quhuo', options: quhuoOptions(s3),
    } as any, 0, p3)
    check('去惑 AI：自己受伤且队友满血时回自己', p3.action === 'quhuo_0', p3)

    // 作者口径：所有杨族武将的【去惑】保持共用分支，不按武将拆分
    const yangOwners = ['yangbiao_zu', 'yangzhong_zu', 'yangxiu_zu', 'yangci_zu']
        .map((gid) => getGeneralById(gid))
    check('去惑：杨族四将的【去惑】均使用 _quhuo 共用技能 id 后缀（不拆武将分支）',
        yangOwners.every((def) => def?.skills.some((sk) => sk.name === '去惑' && sk.id.endsWith('_quhuo'))),
        yangOwners.map((def) => def?.skills.filter((sk) => sk.name === '去惑').map((sk) => sk.id).join('/')).join(','))
    const p4: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'yangbiao_zu_quhuo', options: quhuoOptions(s3),
    } as any, 0, p4)
    check('去惑 AI：族杨彪与族杨众/族杨修共享同一 _quhuo 决策分支', p4.action === 'quhuo_0', p4)
}

// ── 作者口径落地：省身 / 纵适改为可选择不发动后的 AI 确认 ──
{
    const s1 = prep(147120, ['zhangchangpu', 'liubei', 'zhangfei'])
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'zhangchangpu_shenshen_confirm',
        options: [
            { action: 'confirm', label: '发动：摸2张牌并令下次严教+2' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, p1)
    check('省身 AI：受损后纯收益确认发动', p1.action === 'confirm', p1)

    const s2 = prep(147121, ['jianyong', 'liubei', 'zhangfei'])
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'jianyong_zongshi_confirm',
        options: [
            { action: 'confirm', label: '获得较小牌' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, p2)
    check('纵适 AI：赢后确认获得较小拼点牌', p2.action === 'confirm', p2)

    const p3: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'jianyong_zongshi_confirm',
        options: [
            { action: 'confirm', label: '收回自己的拼点牌' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, p3)
    check('纵适 AI：没赢时确认收回自己的拼点牌', p3.action === 'confirm', p3)
}

finishChecks('第一百零九批：省身 / 去惑 / 精舟 / 纵适 AI 检查')
