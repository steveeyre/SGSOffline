/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, TurnPhase, CardSuit, CardCategory, BasicCardName, TrickCardName, EquipSlot, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit, getAttackRange } from '../../src/engine/game-state'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, loseHp, syncCardState, maybeZongxuan, triggerKudu, triggerKuduDraw, triggerJueTu, triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd, triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge, noteExpansionCardUsed, triggerGaoshi, applyDongxuForm, currentPhaseKey } from '../../src/engine/game-actions'
import { cardNameLength } from '../../src/engine/card-name-length'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { finishJudgePhaseAndContinue, handleEndTurn, finishTurn, handleDiscard, runTurnStart, beginActionPhase } from '../../src/engine/turn-manager'
import { checkTiandu } from '../../src/engine/turn-judge-phase'
import { aiRespond } from '../../src/engine/local-ai'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { runResponseCardUseHooks } from '../../src/engine/game-actions/response-card-use-hooks'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { maybeLiubaZhubi } from '../../src/engine/game-actions/weizi-skills'

console.log('[族陈群 / 族陈泰]')
{
    // 革制：受伤后弃置双方各一张牌，类别不同则双方本回合只能使用这些类别
    const s = build(['chenqun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 861)
    const cq = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 30
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    cq.hand = [
        card('gez1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('gez2', TrickCardName.STEAL, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    foe.hand = [card('gez3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(s, foe, cq, 1)
    check('革制：受到伤害后询问', !!findPending(s, 'chenqun_zu_gezhi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('革制：询问弃置自己的一张牌', !!findPending(s, 'chenqun_zu_gezhi_self'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'gez1' } as any)
    check('革制：进入分配这些牌', !!findPending(s, 'chenqun_zu_gezhi_give'), queue(s))
    check('革制：类别不同则双方本回合受限',
        (cq.gezhiLockCategories ?? []).length === 2 && (foe.gezhiLockCategories ?? []).length === 2,
        `${cq.gezhiLockCategories} / ${foe.gezhiLockCategories}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_3' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_3' } as any)
    check('革制：两张弃置的牌均分配到自己手里',
        cq.hand.some((c) => c.id === 'gez1') && cq.hand.some((c) => c.id === 'gez3'),
        cq.hand.map((c) => c.id))
    check('革制：两张牌分配完毕', (cq.gezhiDistributeIds ?? []).length === 0, cq.gezhiDistributeIds)
}

{
    // 明典：重铸基本牌，重铸本回合用过的牌名后获得新牌名的基本牌
    const s = build(['chenqun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 862)
    const cq = s.generals[3]
    s.turnSerial = 31
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    cq.hand = [
        card('md1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('md2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    cq.usedCardNamesThisTurn = [String(BasicCardName.PEACH)]
    s.deck = [
        card('mdd1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('mdd2', BasicCardName.WINE, CardSuit.SPADE, 9),
        ...Array.from({ length: 10 }, (_, i) => card('mddx' + i, BasicCardName.PEACH, CardSuit.HEART, 4)),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_zu_mingdian', cardIds: ['md1'] } as any)
    check('明典：重铸一张并摸一张', cq.hand.length === 3, cq.hand.map((c) => c.id))
    check('明典：重铸本回合用过的牌名后获得新牌名基本牌',
        cq.hand.some((c) => c.name === BasicCardName.WINE), cq.hand.map((c) => c.name))
    check('明典：记录本轮已重铸牌名',
        (cq.mingdianNames ?? []).includes(String(BasicCardName.PEACH)), cq.mingdianNames)
    cq.hand.push(card('md3', BasicCardName.PEACH, CardSuit.HEART, 5))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_zu_mingdian', cardIds: ['md3'] } as any)
    check('明典：同一牌名每轮限一次', !!(again as any)?.error, again)
}

{
    // 士则：使用牌首次被响应后，令同族角色攻击范围+1，直到其下次受到伤害
    const s = build(['chenqun_zu', 'chentai_zu', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 863)
    const cq = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 32
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    cq.hand = [card('sz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    foe.hand = [card('sz2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sz1', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'sz2' } as any)
    check('士则：使用牌首次被响应后询问', !!findPending(s, 'chen_zu_shize'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'shize_3' } as any)
    check('士则：同族角色攻击范围+1', (cq.shizeBonus ?? 0) === 1, cq.shizeBonus)
    dealDamage(s, foe, cq, 1)
    check('士则：受到伤害后加成消失', !cq.shizeBonus, cq.shizeBonus)
}

{
    // 奋剑：按攻击范围比较选择一项，视为使用【杀】；造成伤害后本回合攻击范围-1
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 864)
    const ct = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 33
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ct.hand = [card('fj1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    foe.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_zu_fenjian', targetIndices: [2] } as any)
    const fjAsk = findPending(s, 'chentai_zu_fenjian_choice')
    check('奋剑：按攻击范围比较给出选项',
        !!fjAsk && (pendingCtx(fjAsk).options as any[]).some((o) => o.action === 'eq'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'eq' } as any)
    check('奋剑：视为使用【杀】进入响应',
        s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE), queue(s))
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('奋剑：造成伤害后本回合攻击范围-1', ct.fenjianRangePenalty === 1, ct.fenjianRangePenalty)
}

{
    // 动虚：改为响应时机触发。阳把装备移到其他角色装备区；阴将手牌摸至攻击范围
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 865)
    const ct = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 34
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 20 }, (_, i) => card('dxd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    ct.equip = {
        weapon: card('dxw', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    }
    applyDongxuForm(s, ct, 'dxw', 0)
    check('动虚（阳）：装备移到目标装备区', foe.equip.weapon?.id === 'dxw' && !ct.equip.weapon,
        `${foe.equip.weapon?.id}/${ct.equip.weapon?.id}`)
    check('动虚：形态切换为阴', ct.dongxuYang === false, ct.dongxuYang)
    const dongxuActive = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_zu_dongxu' } as any)
    check('动虚：不再是出牌阶段主动技', !!(dongxuActive as any)?.error, dongxuActive)
    // 阴形态：将手牌摸至当前攻击范围
    ct.hand = []
    ct.equip = {
        weapon: card('dxw2', 'qinggang_sword' as any, CardSuit.SPADE, 7, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 3 }),
    }
    applyDongxuForm(s, ct)
    check('动虚（阴）：将手牌摸至攻击范围', ct.hand.length === 3, ct.hand.length)
    // 【杀】被抵消后的询问：确认后依然造成伤害
    ct.dongxuYang = false
    const hpBefore = foe.hp
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'chentai_zu_dongxu_damage', skillName: '动虚',
            description: '令此【杀】依然造成伤害',
            chentai_zu_dongxu_pierceTarget: 0,
            attackCard: card('dxs', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        },
    } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('动虚：被抵消的【杀】依然造成伤害', foe.hp === hpBefore - 1, `${hpBefore} -> ${foe.hp}`)
}

{
    // 士则：南蛮入侵被出【杀】响应同样算“使用牌被响应”
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 866)
    const ct = s.generals[3]
    s.turnSerial = 35
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ct.hand = [card('szn1', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals.forEach((g, i) => {
        if (i !== 3) g.hand = [card('szn_slash' + i, BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'szn1' } as any)
    for (let step = 0; step < 10; step++) {
        const p = s.pendingResponseQueue[0]
        if (!p) break
        const g = s.generals[p.targetGeneralIndex]
        const slash = g?.hand.find((c: any) => c.name === BasicCardName.ATTACK)
        handleRespond(s, g.faction === Faction.WARM ? HUMAN_PLAYER_ID : AI_PLAYER_ID,
            { cardId: slash?.id } as any)
    }
    check('士则：南蛮入侵被【杀】响应后触发', (ct.shizeBonus ?? 0) === 1, ct.shizeBonus)
}

{
    // 士则：决斗中对方出【杀】响应同样触发
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 867)
    const ct = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 36
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ct.hand = [card('szd1', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    foe.hand = [card('szd2', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'szd1', targetIndices: [2] } as any)
    negateWindowTimeout(s)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'szd2' } as any)
    check('士则：决斗被响应后触发', (ct.shizeBonus ?? 0) === 1, ct.shizeBonus)
}

{
    // 动虚（响应时机）：人类玩家指定装备与目标，引擎按指定结算
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 868)
    const ct = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 37
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    }]
    ct.equip = {
        weapon: card('dxw3', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
        armor: card('dxa3', 'eight_trigrams' as any, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    }
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dongxu_dodge', cardId: 'dxa3', targetIndex: 2 } as any)
    check('动虚：按指定的装备与目标移动装备区牌',
        foe.equip.armor?.id === 'dxa3' && ct.equip.armor === undefined,
        `${foe.equip.armor?.id}/${ct.equip.armor?.id}`)
    check('动虚：响应后视为使用【闪】', !s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE),
        queue(s))
}

{
    // 制衡：可以弃置装备区的牌，并按弃置张数摸等量牌
    const s = build(['sunquan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 869)
    const sq = s.generals[3]
    s.turnSerial = 38
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('zhd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    sq.hand = [card('zh1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sq.equip = {
        weapon: card('zh2', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    }
    const zhRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_jing_zhiheng', cardIds: ['zh1', 'zh2'] } as any)
    check('制衡：可同时弃置手牌与装备区的牌',
        !(zhRes as any)?.error && !sq.equip.weapon && !sq.hand.some((c) => c.id === 'zh1'),
        `${JSON.stringify(zhRes)} ${sq.hand.map((c) => c.id)}`)
    check('制衡：按弃置张数摸等量牌', sq.hand.length >= 2, sq.hand.length)
}

console.log('[乱斗池调整：关银屏 / 刘禅 / 蒋琬-竞 / 马良]')
{
    // 雪恨：每回合首次受伤后展示至多X张手牌，这些牌只能当【杀】且不计次数
    const s = build(['guanyinping', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 880)
    const gy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 120
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    gy.hp = gy.maxHp - 1
    gy.hand = [
        card('xh1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xh2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('xh3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    dealDamage(s, foe, gy, 1)
    check('雪恨：每回合首次受伤后询问', !!findPending(s, 'guanyinping_xuehen'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xh1', 'xh2'] } as any)
    const xhShown = gy.hand.filter(c => c.id === 'xh1' || c.id === 'xh2')
    check('雪恨：展示的牌视为【杀】且不计入次数',
        xhShown.length === 2 && xhShown.every(c => c.name === BasicCardName.ATTACK && c.noAttackLimit === true),
        xhShown.map(c => `${c.name}/${c.noAttackLimit}`))
    check('雪恨：未展示的牌保持原样', gy.hand.find(c => c.id === 'xh3')?.name === BasicCardName.ATTACK,
        gy.hand.map(c => c.name))
    dealDamage(s, gy, foe, 1, 'xh1')
    check('雪恨：以此牌造成伤害后恢复原牌名',
        gy.hand.find(c => c.id === 'xh1')?.name === BasicCardName.PEACH
        && (gy.xuehenCardIds ?? []).length === 0,
        `${gy.hand.find(c => c.id === 'xh1')?.name}/${gy.xuehenCardIds}`)
}

{
    // 武继：限定技，修改雪恨直到本阶段结束；修改版以雪恨牌造成伤害后摸一张
    const s = build(['guanyinping', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 881)
    const gy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 121
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('wjd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    const wjRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyinping_wuji' } as any)
    check('武继：修改雪恨直到本阶段结束',
        !(wjRes as any)?.error && gy.xuehenPhaseKey === currentPhaseKey(s), `${JSON.stringify(wjRes)}/${gy.xuehenPhaseKey}`)
    gy.hp = gy.maxHp - 1
    gy.hand = [card('wj1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    dealDamage(s, foe, gy, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['wj1'] } as any)
    const wjBefore = gy.hand.length
    dealDamage(s, gy, foe, 1, 'wj1')
    check('武继：修改版雪恨造成伤害后摸一张牌', gy.hand.length === wjBefore + 1, `${wjBefore} -> ${gy.hand.length}`)
}

{
    // 虎啸：出牌阶段限一次，对体力值不小于你的角色造成1点火焰伤害，本回合用牌无距离限制
    const s = build(['guanyinping', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 882)
    const gy = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 122
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    gy.hp = gy.maxHp - 1
    const hxHp = foe.hp
    const hxRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyinping_huxiao', targetIndices: [2] } as any)
    check('虎啸：对体力值不小于你的角色造成1点火焰伤害',
        !(hxRes as any)?.error && foe.hp === hxHp - 1, `${JSON.stringify(hxRes)} ${hxHp} -> ${foe.hp}`)
    check('虎啸：本回合使用牌无距离限制', gy.huxiaoNoRangeTurn === s.turnSerial, gy.huxiaoNoRangeTurn)
    const hxAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyinping_huxiao', targetIndices: [2] } as any)
    check('虎啸：出牌阶段限一次', !!(hxAgain as any)?.error, hxAgain)
}

{
    // 放权：出牌阶段开始前跳过出牌阶段，本回合手牌上限等于体力上限
    const s = build(['liushan_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 883)
    const ls = s.generals[3]
    s.turnSerial = 123
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DRAW
    ls.hp = 2
    ls.hand = Array.from({ length: 5 }, (_, i) => card('fq' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    beginActionPhase(s, ls)
    check('放权：出牌阶段开始前询问', !!findPending(s, 'liushan_jie_fangquan_skip'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('放权：跳过出牌阶段', ls.fangquanTurn === s.turnSerial && (s.turnPhase as TurnPhase) !== TurnPhase.ACTION,
        `${ls.fangquanTurn}/${s.turnPhase}`)
    check('放权：本回合手牌上限等于体力上限', getHandLimit(ls) === ls.maxHp,
        `${getHandLimit(ls)}/${ls.maxHp}`)
}

{
    // 尽瘁：限定技，与一名其他角色交换位置，失去X点体力（X=体力值-本局生息次数）
    const s = build(['jiangwan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 884)
    const jw = s.generals[3]
    s.turnSerial = 124
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    jw.hp = 3
    jw.jiangwan_jing_shengxi_count = 1
    const jcRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwan_jing_jincui', targetIndices: [0] } as any)
    check('尽瘁：与目标交换位置', !(jcRes as any)?.error && s.generals[0] === jw,
        `${JSON.stringify(jcRes)}/${s.generals[0]?.generalId}`)
    check('尽瘁：失去X点体力（3-1=2）', jw.hp === 1, jw.hp)
    const jcAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwan_jing_jincui', targetIndices: [4] } as any)
    check('尽瘁：限定技只能发动一次', !!(jcAgain && 'error' in jcAgain), jcAgain)
}

{
    // 尽瘁：X = 当前体力 - 本局生息次数，减到 0 以下按 0 算（不掉体力）
    const s = build(['jiangwan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 887)
    const jw = s.generals[3]
    s.turnSerial = 126
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    jw.hp = 1
    jw.jiangwan_jing_shengxi_count = 3
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwan_jing_jincui', targetIndices: [0] } as any)
    check('尽瘁：体力减生息次数为负时不掉体力', !(res && 'error' in res) && jw.hp === 1, `${JSON.stringify(res)}/${jw.hp}`)
}

{
    // 尽瘁：统率三军模式中，换位不改变行动顺序（roundState 的行动顺序指向的人不变）
    const s: any = build(['jiangwan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 888)
    const jw = s.generals[3]
    s.turnSerial = 127
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.roundState = { firstMoverFlankOrder: [0, 3, 4], secondMoverFlankOrder: [1, 2, 5] }
    const orderBefore = [...s.roundState.firstMoverFlankOrder]
    const seatsBefore = orderBefore.map((i: number) => s.generals[i].generalId)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwan_jing_jincui', targetIndices: [0] } as any)
    // 交换后按下标取出的人：swapSeats 重映射过 order，行动顺序里的人员应保持原样
    const seatsAfter = s.roundState.firstMoverFlankOrder.map((i: number) => s.generals[i].generalId)
    check('尽瘁：统率三军换位不改变行动顺序', seatsBefore.join(',') === seatsAfter.join(','),
        `${seatsBefore} -> ${seatsAfter}`)
    check('尽瘁：统率三军换位后座次确实换了', s.generals[0] === jw, s.generals[0]?.generalId)
}

{
    // 应援：使用牌结算结束置入弃牌堆后，可将此牌交给一名其他角色（每种牌名每回合限一次）
    const s = build(['maliang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 885)
    const ml = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 125
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ml.hand = [card('yy1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 6 }, (_, i) => card('yyd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yy1' } as any)
    negateWindowTimeout(s)
    check('应援：使用牌置入弃牌堆后询问', !!findPending(s, 'maliang_yingyuan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('应援：把结算后的牌交给选定角色',
        s.generals[0].hand.some(c => c.id === 'yy1') && !s.discard.some(c => c.id === 'yy1'),
        `foe=${s.generals[0].hand.map(c => c.id)} discard=${s.discard.some(c => c.id === 'yy1')}`)
}

console.log('[族杨修 / 族杨众 / 族王凌]')
{
    // 捷悟：选择目标后使用同花色锦囊，展示其手牌并摸一张
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 871)
    const yx = s.generals[3]
    s.turnSerial = 50
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    yx.hand = [card('jw1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.generals[2].hand = [card('jw2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('jwd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangxiu_zu_jiewu' } as any)
    check('捷悟：询问手牌可见的角色', !!findPending(s, 'yangxiu_zu_jiewu_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const jwBefore = yx.hand.length
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jw1', targetIndices: [2] } as any)
    // 展示哪张手牌由玩家选（不再随机挑）
    const jwShowAsk = findPending(s, 'yangxiu_zu_jiewu_show')
    check('捷悟：使用牌后询问展示哪张手牌', !!jwShowAsk, queue(s))
    if (jwShowAsk) {
        const jwRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'jw2' } as any)
        check('捷悟：展示结算不报错', !(jwRes && 'error' in jwRes), jwRes)
        check('捷悟：展示同花色手牌后摸一张', yx.hand.length === jwBefore, `${jwBefore} -> ${yx.hand.length}`)
    }
}

{
    // 绝途：弃牌阶段先由族杨众选每种花色各留一张，再指定弃牌者，目标弃置异花色牌则受伤
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 872)
    const yz = s.generals[3]
    s.turnSerial = 51
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DISCARD
    yz.hand = [
        card('jt1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jt2', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('jt3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[2].hand = [card('jt4', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    s.pendingResponseQueue = []
    triggerJueTu(s, yz)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['jt1', 'jt3'] } as any)
    check('绝途：每种花色各留一张', yz.hand.length === 2, yz.hand.map(c => String(c.suit)))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['jt4'] } as any)
    check('绝途：目标弃置异花色牌后受到1点伤害',
        s.generals[2].hp === s.generals[2].maxHp - 1, s.generals[2].hp)
}

{
    // 苦渡：限定技重铸两张，记录剩余摸牌次数
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 873)
    const yz = s.generals[3]
    s.turnSerial = 52
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yz.hand = [
        card('kd1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('kd2', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    s.deck = Array.from({ length: 20 }, (_, i) => card('kdd' + i, BasicCardName.PEACH, CardSuit.CLUB, 7))
    triggerKudu(s, yz)
    check('苦渡：限定技记录剩余摸牌次数', (yz.kuduRemaining ?? 0) === 5, yz.kuduRemaining)
    check('苦渡：目标回合结束时摸一张', (() => {
        const target = s.generals[(yz.kuduTargetIndex as number)]
        const before = target.hand.length
        yz.kuduRemaining = 1
        triggerKuduDraw(s, target)
        return target.hand.length === before + 1 && (yz.kuduRemaining ?? 1) === 0
    })(), yz.kuduRemaining)
}

{
    // 中流：同族角色的手牌（含自己）不触发重置；未消耗同族手牌的牌（如驳龙视为使用的雷【杀】）才重置
    const s = build(['wangling_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 874)
    const wl = s.generals[3]
    s.turnSerial = 53
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    wl.skillsUsedThisTurn = ['wangling_zu_bolong']
    wl.hand = [card('zl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[2].hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zl1', targetIndices: [2] } as any)
    check('中流：同族手牌不重置技能',
        (wl.skillsUsedThisTurn ?? []).length === 1, wl.skillsUsedThisTurn)
    wl.skillsUsedThisTurn = ['wangling_zu_bolong']
    noteExpansionCardUsed(s, wl,
        { id: 'zl-virtual', name: BasicCardName.THUNDER_SLASH, category: CardCategory.BASIC, suit: CardSuit.SPADE, value: 7 } as any,
        [2], undefined, false, false)
    check('中流：虚拟牌使用后技能视为未发动过',
        (wl.skillsUsedThisTurn ?? []).length === 0, wl.skillsUsedThisTurn)
}

{
    // 高视：亮出至多 X 张，逐张询问使用；全部使用才摸两张
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 875)
    const yx = s.generals[3]
    s.turnSerial = 54
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yx.jiewuCount = 2
    yx.usedCardNamesThisTurn = []
    yx.hp = yx.maxHp - 2
    yx.hand = []
    s.deck = [
        card('gs1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gs2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('gs3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gs-draw1', BasicCardName.DODGE, CardSuit.CLUB, 8),
        card('gs-draw2', BasicCardName.DODGE, CardSuit.CLUB, 9),
    ]
    triggerGaoshi(s, yx)
    check('高视：结束阶段先询问是否发动', !!findPending(s, 'yangxiu_zu_gaoshi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('高视：逐张询问是否使用亮出的牌', !!findPending(s, 'yangxiu_zu_gaoshi_use'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    check('高视：亮出的牌全部使用后摸两张',
        yx.hp === yx.maxHp && yx.hand.length === 2, `${yx.hp}/${yx.hand.length}`)
}

{
    // 高视：只使用部分亮出的牌时不摸牌
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 876)
    const yx = s.generals[3]
    s.turnSerial = 55
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yx.jiewuCount = 2
    yx.usedCardNamesThisTurn = []
    yx.hp = yx.maxHp - 2
    yx.hand = []
    s.deck = [
        card('gs4', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('gs5', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    triggerGaoshi(s, yx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    check('高视：可以使用亮出的牌', yx.hp === yx.maxHp - 1, yx.hp)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('高视：未使用全部亮出牌时不摸牌', yx.hand.length === 0, yx.hand.length)
}

{
    // 高视：亮出的【杀】同样可以使用（结束阶段用牌要先选目标，不能被当成“用不了”跳过）
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 877)
    const yx = s.generals[3]
    s.turnSerial = 56
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yx.jiewuCount = 1
    yx.usedCardNamesThisTurn = []
    yx.hand = []
    s.deck = [card('gs6', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    triggerGaoshi(s, yx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('高视：亮出的【杀】进入使用询问',
        !!findPending(s, 'yangxiu_zu_gaoshi_use'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    const gsTargetAsk = findPending(s, 'yangxiu_zu_gaoshi_target')
    check('高视：使用【杀】时先询问目标', !!gsTargetAsk, queue(s))
    const gsCandidates = (pendingCtx(gsTargetAsk).candidateIndices as number[] | undefined) ?? []
    check('高视：【杀】的目标只给出攻击范围内的角色',
        gsCandidates.length > 0, gsCandidates)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: gsCandidates[0] } as any)
    // 亮出的【杀】确实被使用：目标进入选择【闪】流程，日志里也有【高视】的使用记录
    const gsUsedLog = s.log.some((l: any) => String(l?.text ?? l).includes('【高视】使用了亮出的'))
    check('高视：【杀】被真正使用出去',
        gsUsedLog && queue(s).some((q: string) => q.startsWith('dodge')),
        `${gsUsedLog}/${queue(s)}`)
}

{
    // 牌名字数工具：杀=1、决斗=2、过河拆桥=4、八卦阵=3、诸葛连弩=4
    check('牌名字数：杀/火杀/雷杀/冰杀/刺杀均为1、决斗2、过河拆桥4、八卦阵3、诸葛连弩4',
        cardNameLength({ name: BasicCardName.ATTACK } as any) === 1
        && cardNameLength({ name: BasicCardName.FIRE_SLASH } as any) === 1
        && cardNameLength({ name: BasicCardName.THUNDER_SLASH } as any) === 1
        && cardNameLength({ name: BasicCardName.ICE_SLASH } as any) === 1
        && cardNameLength({ name: BasicCardName.ASSASSINATE } as any) === 1
        && cardNameLength({ name: TrickCardName.DUEL } as any) === 2
        && cardNameLength({ name: TrickCardName.DISMANTLE } as any) === 4
        && cardNameLength({ name: EquipmentCardName.EIGHT_TRIGRAMS } as any) === 3
        && cardNameLength({ name: EquipmentCardName.CROSSBOW } as any) === 4)
}

{
    // 迂志：每轮开始展示+标记一张手牌并摸X张；每轮结束弃置标记牌，用牌数小于X须二选一
    const s = build(['zhonghui_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 900)
    const zh = s.generals[3]
    s.turnSerial = 40
    s.deck = Array.from({ length: 12 }, (_, i) => card('yzd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zh.hand = [
        card('yz1', TrickCardName.DISMANTLE, CardSuit.SPADE, 7),
        card('yz2', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    triggerYuzhiRoundStart(s)
    check('迂志：每轮开始时询问展示哪张手牌',
        !!findPending(s, 'zhonghui_zu_yuzhi_reveal'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'yz1' } as any)
    check('迂志：展示的牌被标记并按牌名字数摸牌',
        zh.yuzhiMarkedCardId === 'yz1' && zh.yuzhiX === 4 && zh.hand.length === 6,
        `${zh.yuzhiMarkedCardId}/${zh.yuzhiX}/${zh.hand.length}`)
    zh.roundCardsUsed = 0
    triggerYuzhiRoundEnd(s)
    check('迂志：每轮结束弃置标记牌并按条件询问二选一',
        !!findPending(s, 'zhonghui_zu_yuzhi') && s.discard.some((c: any) => c.id === 'yz1')
        && zh.hand.length === 5, queue(s))
    const yzHp = zh.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'thunder' } as any)
    check('迂志：选择受到1点雷电伤害', zh.hp === yzHp - 1, `${yzHp} -> ${zh.hp}`)
}

{
    // 挟术：受到牌造成的伤害后可横置并弃置伤害牌名字数张牌、摸已损失体力值数张牌
    const s = build(['zhonghui_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 901)
    const zh = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 41
    s.pendingResponseQueue = []
    zh.hp = 2
    s.deck = Array.from({ length: 12 }, (_, i) => card('xsd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zh.hand = [
        card('xs1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('xs2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('xs3', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('xs4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.discard.push(card('xsSlash', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    dealDamage(s, foe, zh, 1, 'xsSlash')
    check('挟术：受到牌造成的伤害后可发动', !!findPending(s, 'zhonghui_zu_xieshu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 弃置哪几张由玩家自己选（手牌或装备区）
    check('挟术：弃牌由玩家选择', !!findPending(s, 'zhonghui_zu_xieshu_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xs1'] } as any)
    // X=1（伤害牌「杀」的字数），已损失体力 3 → 摸 3 张
    check('挟术：弃置X张牌、摸已损失体力值张牌',
        zh.chained === true && !zh.hand.some(c => c.id === 'xs1') && zh.hand.length === 4 - 1 + 3,
        `${zh.chained}/${zh.hand.length}`)
}

{
    // 惶汗：受到牌造成的伤害后摸X弃已损体力；本回合第2次发动复原【保族】
    const s = build(['zhongyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 902)
    const zy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 42
    s.pendingResponseQueue = []
    zy.hp = 3
    zy.usedLimitedSkills = ['zhongyu_zu_baozu']
    s.deck = Array.from({ length: 12 }, (_, i) => card('hhd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.hand = [card('hh1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.discard.push(card('hhS1', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    dealDamage(s, foe, zy, 1, 'hhS1')
    check('惶汗：受到牌造成的伤害后可发动', !!findPending(s, 'zhongyu_zu_huanghan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 摸1后由玩家选弃1张（手牌或装备区）
    check('惶汗：选牌弃置询问', !!findPending(s, 'zhongyu_zu_huanghan_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hh1'] } as any)
    // X=1，已损失体力 1：摸1弃1（手牌 1+1=2，弃1 → 1）
    check('惶汗：摸X张牌并弃置已损失体力值张牌',
        (zy.huanghanCount ?? 0) === 1 && zy.hand.length === 1,
        `${zy.huanghanCount}/${zy.hand.length}`)
    check('惶汗：首次发动尚未复原【保族】', zy.usedLimitedSkills.includes('zhongyu_zu_baozu'))
    s.pendingResponseQueue = []
    s.deck.push(...Array.from({ length: 6 }, (_, i) => card('hhd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3)))
    s.discard.push(card('hhS2', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    dealDamage(s, foe, zy, 1, 'hhS2')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const hhPick2 = findPending(s, 'zhongyu_zu_huanghan_pick')
    const hhPickIds2 = ((hhPick2?.context as any)?.candidateCardIds ?? []).slice(0, 2)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: hhPickIds2 } as any)
    check('惶汗：本回合第2次发动复原技能【保族】',
        (zy.huanghanCount ?? 0) === 2 && !zy.usedLimitedSkills.includes('zhongyu_zu_baozu'),
        zy.usedLimitedSkills)
}

{
    // 保族：同族角色进入濒死状态时，令其横置并回复1点体力（限定技）
    const s = build(['zhongyao_zu', 'zhonghui_zu', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 903)
    const zy = s.generals[3]
    const zh = s.generals[4]
    s.turnSerial = 43
    s.pendingResponseQueue = []
    zh.hp = 1
    s.discard.push(card('bzSlash', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    dealDamage(s, s.generals[0], zh, 1, 'bzSlash')
    const bzAsk = s.pendingResponseQueue.find(
        (p: any) => String(pendingCtx(p).skillId ?? '').endsWith('_baozu'))
    check('保族：同族角色进入濒死状态时可发动', !!bzAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('保族：令其横置并回复1点体力，标记限定技已用',
        zh.chained === true && zh.hp === 1
        && (zy.usedLimitedSkills.some((id: string) => id.endsWith('_baozu'))
            || zh.usedLimitedSkills.some((id: string) => id.endsWith('_baozu'))),
        `${zh.chained}/${zh.hp}/${zy.usedLimitedSkills}`)
}

{
    // 捷谏：使用非装备牌指定目标后，若为本回合第X张牌，令其中一名目标摸X张
    const s = build(['zhongyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 904)
    const zy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 44
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.hand = [card('jj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    zy.usedCardsTurnNoResponse = 0
    foe.hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jj1', targetIndices: [2] } as any)
    check('捷谏：此牌为本回合第X张牌时询问', !!findPending(s, 'zhongyu_zu_jiejian'), queue(s))
    // 捷谏的询问排在【闪】响应之后：先让目标放弃出闪
    handleRespond(s, AI_PLAYER_ID, {} as any)
    const jjBefore = s.generals[2].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('捷谏：令其中一名目标角色摸X张牌', s.generals[2].hand.length === jjBefore + 1,
        `${jjBefore} -> ${s.generals[2].hand.length}`)
}

{
    // 诫厉：结束阶段观看一名角色牌名字数最大的手牌，并可用其中等量张交换牌堆顶的Y张
    const s = build(['zhongyao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 905)
    const zy = s.generals[3]
    const ally = s.generals[4]
    s.turnSerial = 45
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('jld' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.usedCardNamesThisTurn = [String(TrickCardName.DISMANTLE)]
    ally.hand = [
        card('jlMax', TrickCardName.DISMANTLE, CardSuit.CLUB, 6),
        card('jlLow', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    triggerJieliEnd(s, zy)
    check('诫厉：结束阶段按本回合最大牌名字数给出询问', !!findPending(s, 'zhongyao_zu_jieli'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('诫厉：确认后选择观看手牌的角色',
        !!findPending(s, 'zhongyao_zu_jieli_target'), queue(s))
    const jlBefore = ally.hand.length
    // 压一个占位询问，避免结束阶段立刻推进回合
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 5,
        context: { skillId: 'test_hold', skillName: '占位', description: '测试占位' },
    })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('诫厉：观看后由发动者选要交换的牌（可放弃）',
        !!findPending(s, 'zhongyao_zu_jieli_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jlMax'] } as any)
    check('诫厉：用牌名字数最大的手牌交换牌堆顶的等量牌',
        s.deck[0]?.id === 'jlMax' && ally.hand.length === jlBefore
        && ally.hand.some((c: any) => c.id === 'jld0'),
        `${s.deck[0]?.id}/${ally.hand.map((c: any) => c.id)}`)
    // 放弃交换：选择 0 张，牌堆与手牌都不变
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('jld2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    ally.hand = [card('jlMax2', TrickCardName.DISMANTLE, CardSuit.CLUB, 6)]
    zy.usedCardNamesThisTurn = [String(TrickCardName.DISMANTLE)]
    zy.usedLimitedSkills = []
    triggerJieliEnd(s, zy)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 5,
        context: { skillId: 'test_hold', skillName: '占位', description: '测试占位' },
    })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('诫厉：放弃交换不改动牌堆与目标手牌',
        s.deck[0]?.id === 'jld20' && ally.hand.some((c: any) => c.id === 'jlMax2'),
        `${s.deck[0]?.id}/${ally.hand.map((c: any) => c.id)}`)
}

{
    // 承启：至少两张手牌当任意一张牌名字数不大于X的基本牌/普通锦囊使用
    const s = build(['zhongyao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 906)
    const zy = s.generals[3]
    s.turnSerial = 46
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('cqd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.hand = [
        card('cq1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('cq2', BasicCardName.ATTACK, CardSuit.HEART, 4),
    ]
    zy.usedCardNamesThisTurn = []
    const cqUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhongyao_zu_chengqi', cardIds: ['cq1', 'cq2'] } as any)
    const cqAsk = findPending(s, 'zhongyao_zu_chengqi')
    const cqActions = (pendingCtx(cqAsk).options as { action: string }[] | undefined ?? []).map(o => o.action)
    check('承启：X=2 时只能选牌名字数不大于2的牌名',
        !(cqUse as any)?.error && cqActions.includes(String(TrickCardName.DUEL))
        && cqActions.includes(String(BasicCardName.ATTACK))
        && !cqActions.includes(String(TrickCardName.DISMANTLE)), `${cqActions}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: String(TrickCardName.DUEL) } as any)
    check('承启：选定牌名后选择目标', !!findPending(s, 'zhongyao_zu_chengqi_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const cqDrawAsk = findPending(s, 'zhongyao_zu_chengqi_draw')
    check('承启：牌名字数等于 X 时由发动者选择一名角色摸牌', !!cqDrawAsk, queue(s))
    const cqHandBefore = zy.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('承启：牌名字数等于X时令选定角色摸一张牌',
        zy.hand.length === cqHandBefore + 1 && s.discard.some((c: any) => c.id === 'cq1'),
        `${cqHandBefore} -> ${zy.hand.length}`)
}


{
    // 承启：无懈窗口里用玩家选的两张手牌当【无懈可击】
    const s = build(['sunquan', 'huatuo', 'zhouyu'], ['caocao', 'guojia', 'zhongyao_zu'], 931)
    const zy = s.generals[2]
    const target = s.generals[1]
    s.turnSerial = 47
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 5 }, (_, i) => card('cqnd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    s.generals[3].hand = [
        card('cqn1', TrickCardName.DISMANTLE, CardSuit.SPADE, 5, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    // 决斗（2 字）+ 火攻（2 字）= X4，与【无懈可击】同字数，应触发承启②摸牌
    zy.hand = [
        card('cqn2', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' }),
        card('cqn3', TrickCardName.FIRE_ATTACK, CardSuit.DIAMOND, 7, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    zy.usedCardNamesThisTurn = []
    target.hand = [card('cqn4', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const used = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cqn1', targetIndices: [2] } as any)
    check('承启：单目标锦囊开出无懈窗口', !(used && 'error' in used) && !!s.negateWindow, used)
    const handBefore = zy.hand.length
    const deckBefore = s.deck.length
    const cqNegate = handleNegateRespond(s, AI_PLAYER_ID, {
        generalIndex: 2, skillId: 'zhongyao_zu_chengqi', cardIds: ['cqn2', 'cqn3'],
    } as any)
    check('承启：可以用玩家选的两张牌当无懈', !(cqNegate && 'error' in cqNegate), cqNegate)
    negateWindowTimeout(s)
    check('承启：无懈窗口结束后询问摸牌角色', !!findPending(s, 'zhongyao_zu_chengqi_draw'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('承启：牌名字数等于 X 时摸一张',
        zy.hand.length === handBefore - 1 && s.deck.length === deckBefore - 1,
        `${handBefore} -> ${zy.hand.length}，牌堆 ${deckBefore} -> ${s.deck.length}`)
    check('承启：支付的两张牌进入弃牌堆',
        s.discard.some((c: any) => c.id === 'cqn2') && s.discard.some((c: any) => c.id === 'cqn3'),
        s.discard.map((c: any) => c.id).join(','))
    check('承启：无懈生效，过河拆桥被抵消',
        target.hand.length === 1 && zy.hand.length === handBefore - 1,
        `${target.hand.length}/${zy.hand.length}`)
}

console.log('[族王氏]')
{
    // 抚循（获得）：双方各变一张后手牌数相同，可转化基本牌
    const s = build(['wanghun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 920)
    const wh = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 60
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('fxd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wh.hand = [
        card('fx1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('fx2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    wh.phaseStartHandCount = 2
    target.hand = [
        card('fxt1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('fxt2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('fxt3', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('fxt4', BasicCardName.WINE, CardSuit.SPADE, 10),
    ]
    target.phaseStartHandCount = 4
    const fxUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wanghun_zu_fuxun' } as any)
    const fxActions = (pendingCtx(findPending(s, 'wanghun_zu_fuxun')).options as any[] ?? [])
        .map(o => o.action)
    check('抚循：提供获得/交给两个选项',
        !(fxUse as any)?.error && fxActions.includes('fuxun_gain') && fxActions.includes('fuxun_give'),
        `${fxActions}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuxun_gain' } as any)
    check('抚循：选择获得后挑选角色', !!findPending(s, 'wanghun_zu_fuxun_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('抚循：获得一张手牌后手牌数相同，可转化',
        wh.hand.length === 3 && target.hand.length === 3
        && !!findPending(s, 'wanghun_zu_fuxun_convert'),
        `${wh.hand.length}/${target.hand.length}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'wine' } as any)
    check('抚循：选择【酒】后选一张代价牌', !!findPending(s, 'wanghun_zu_fuxun_convert_cost'), queue(s))
    const fxHandBefore = wh.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fx1'] } as any)
    check('抚循：将一张牌当【酒】使用',
        wh.wineDrunk === true && wh.hand.length === fxHandBefore - 1,
        `${wh.wineDrunk}/${fxHandBefore} -> ${wh.hand.length}`)
}

{
    // 抚循（交给）：交给后双方手牌数相同，也可转化
    const s = build(['wanghun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 921)
    const wh = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 61
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('gvd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    wh.hand = [
        card('gv1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('gv2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('gv3', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('gv4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ]
    wh.phaseStartHandCount = 4
    target.hand = [
        card('gvt1', BasicCardName.DODGE, CardSuit.SPADE, 5),
        card('gvt2', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    target.phaseStartHandCount = 2
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wanghun_zu_fuxun' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuxun_give' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('抚循：交给时选择一张手牌', !!findPending(s, 'wanghun_zu_fuxun_give'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gv1'] } as any)
    check('抚循：交给后手牌数相同，可转化',
        wh.hand.length === 3 && target.hand.length === 3
        && target.hand.some((c: any) => c.id === 'gv1')
        && !!findPending(s, 'wanghun_zu_fuxun_convert'),
        `${wh.hand.length}/${target.hand.length}/${queue(s)}`)
}

{
    // 求心：目标选【杀】→ 使用者对其使用【杀】后奖励一张普通锦囊
    const s = build(['wanglun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 922)
    const wl = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 62
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('qxd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wl.hand = []
    target.hand = [card('qxt', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wanglun_zu_qiuxin' } as any)
    check('求心：选择一名其他角色', !!findPending(s, 'wanglun_zu_qiuxin_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('求心：由目标选择【杀】/普通锦囊', !!findPending(s, 'wanglun_zu_qiuxin_choice'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'qiuxin_slash' } as any)
    check('求心：记录目标与声明类别', wl.qiuxinDeclared === 'slash' && wl.qiuxinTargetIndex === 2,
        `${wl.qiuxinDeclared}/${wl.qiuxinTargetIndex}`)
    s.pendingResponseQueue = []
    wl.hand = [card('qx1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qx1', targetIndices: [2] } as any)
    check('求心：声明的【杀】结算后给出奖励选项', !!findPending(s, 'wanglun_zu_qiuxin_reward'), queue(s))
    // 先让目标放弃出【闪】，再结算奖励
    handleRespond(s, AI_PLAYER_ID, {} as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'reward_trick:dismantle' } as any)
    check('求心：视为使用【过河拆桥】进入无懈窗口',
        (s.negateWindow as any)?.trickCardName === TrickCardName.DISMANTLE,
        `${(s.negateWindow as any)?.trickCardName}`)
}

{
    // 离论：重铸两张同名牌，然后可使用其中一张；每种牌名每回合限一次
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 923)
    const wg = s.generals[3]
    s.turnSerial = 63
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('lld' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    wg.hand = [
        card('ll1', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('ll2', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：选择两张牌名相同的牌', !!findPending(s, 'wangguang_zu_lilun_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ll1', 'll2'] } as any)
    check('离论：重铸两张并记录牌名，提供使用选项',
        (wg.lilunNames ?? []).includes(String(TrickCardName.DRAW_TWO))
        && s.discard.some((c: any) => c.id === 'll1')
        && !!findPending(s, 'wangguang_zu_lilun_use'),
        `${wg.lilunNames}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use:ll1' } as any)
    check('离论：使用其中一张牌',
        s.log.some((l: any) => l.text.includes('【离论】使用了')), queue(s))
    // 同一牌名本回合已重铸过：换一组同名牌后无法再选
    wg.skillsUsedThisTurn = []
    wg.hand = [
        card('ll3', TrickCardName.DRAW_TWO, CardSuit.CLUB, 5, CardCategory.TRICK, { trickType: 'instant' }),
        card('ll4', TrickCardName.DRAW_TWO, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const llAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：每种牌名每回合限一次', !!(llAgain as any)?.error, llAgain)
    // 同一出牌阶段限一次：阶段键不变时第二次发动被拒
    const llSamePhase = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：同一出牌阶段内不能重复发动', !!(llSamePhase as any)?.error, llSamePhase)
    // 额外出牌阶段（殿军/贵相/观微）阶段键变化后可以再发动
    s.pendingResponseQueue = []
    // 换一对本回合未重铸过的牌名，避免撞上「每种牌名每回合限一次」
    wg.hand = [
        card('ll5', TrickCardName.BARBARIANS, CardSuit.CLUB, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('ll6', TrickCardName.BARBARIANS, CardSuit.SPADE, 8, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.actionPhaseSerial = (s.actionPhaseSerial ?? 0) + 1
    const llNextPhase = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：额外出牌阶段可以再次发动',
        !(llNextPhase as any)?.error && !!findPending(s, 'wangguang_zu_lilun_pick'), queue(s))
}

{
    // 移荣（族吴苋）：每阶段限两次，进入新的出牌阶段要重新计数
    const s = build(['wuxian_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 931)
    const wx = s.generals[3]
    s.turnSerial = 71
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    wx.yirongUsesPhase = 2
    beginActionPhase(s, wx)
    check('移荣：进入新的出牌阶段后次数清零、阶段序号递增',
        (wx.yirongUsesPhase ?? 0) === 0 && (s.actionPhaseSerial ?? 0) === 2,
        `${wx.yirongUsesPhase}/${s.actionPhaseSerial}`)
}

{
    // 见机：回合结束时相邻角色未用牌/未成为目标，两项效果各自可选
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 924)
    const wg = s.generals[3]
    const ender = s.generals[2]
    s.turnSerial = 64
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wg.equip.weapon = card('jjEq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const wgBefore = wg.hand.length
    const enderBefore = ender.hand.length
    triggerJianjiTurnEnd(s, ender)
    const jjPending = findPending(s, 'wangguang_zu_jianji')
    check('见机：回合结束时给出限定技询问',
        !!jjPending, queue(s))
    check('见机：两项效果分别作为可选项给出',
        ((jjPending?.context?.options as any[]) ?? []).map(o => o.action).join(',') === 'draw,slash,both',
        JSON.stringify(jjPending?.context?.options))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'both' } as any)
    check('见机：与回合角色各摸一张牌',
        wg.hand.length === wgBefore + 1 && ender.hand.length === enderBefore + 1,
        `${wgBefore}->${wg.hand.length} / ${enderBefore}->${ender.hand.length}`)
    const jjSlash = findPending(s, 'wangguang_zu_jianji_slash')
    check('见机：视为使用【杀】时要求选择目标', !!jjSlash, queue(s))
    const jjCands = (pendingCtx(jjSlash!).candidateIndices as number[]) ?? []
    check('见机：可选目标不含自己',
        jjCands.includes(2) && !jjCands.includes(3), `${jjCands}`)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('见机：选中的目标成为【杀】的目标',
        wg.usedLimitedSkills.includes('wangguang_zu_jianji')
        && ender.targetedBySlashDuelTurn === s.turnSerial,
        `${wg.usedLimitedSkills}/${ender.targetedBySlashDuelTurn}`)
}

{
    // 见机：只选摸牌不进入选目标；放弃发动不消耗限定技
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 927)
    const wg = s.generals[3]
    const ender = s.generals[2]
    s.turnSerial = 65
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjb' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wg.equip.weapon = card('jjEq2', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerJianjiTurnEnd(s, ender)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('见机：只选摸牌时不进入选目标',
        !findPending(s, 'wangguang_zu_jianji_slash')
        && ender.targetedBySlashDuelTurn !== s.turnSerial,
        queue(s))

    const s2 = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 928)
    const wg2 = s2.generals[3]
    const ender2 = s2.generals[2]
    s2.turnSerial = 66
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 12 }, (_, i) => card('jjc' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wg2.equip.weapon = card('jjEq3', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerJianjiTurnEnd(s2, ender2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('见机：放弃发动不消耗限定技',
        !wg2.usedLimitedSkills.includes('wangguang_zu_jianji'), `${wg2.usedLimitedSkills}`)
}

{
    // 见机：视为使用的【杀】只落在攻击范围内的目标
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 929)
    const wg = s.generals[3]
    const ender = s.generals[1]
    s.turnSerial = 67
    s.pendingResponseQueue = []
    s.generals[2].alive = false
    s.generals[4].alive = false
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjn' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    triggerJianjiTurnEnd(s, ender)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'slash' } as any)
    const jjSlashAsk = findPending(s, 'wangguang_zu_jianji_slash')
    const jjSlashCands = (pendingCtx(jjSlashAsk!).candidateIndices as number[]) ?? []
    check('见机：候选目标全部在攻击范围内',
        !!jjSlashAsk && jjSlashCands.every((i) => getAttackRange(wg, s.generals[i], s.generals).inRange),
        `${jjSlashCands}`)
}

{
    // 沉雅：其他角色发动主动技后，可令其重铸牌名字数=手牌数的牌
    const s = build(['wanghun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 925)
    const user = s.generals[4]
    s.turnSerial = 65
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('cyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    user.hand = [
        card('cy1', TrickCardName.DUEL, CardSuit.SPADE, 1),
        card('cy2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
    ]
    triggerJianyuanChenya(s, user, 'sunquan_zhiheng')
    check('沉雅：发动主动技后询问', !!findPending(s, 'wanghun_zu_chenya'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('沉雅：由技能发动者选择牌名字数为 X 的牌',
        !!findPending(s, 'wanghun_zu_chenya_pick'), queue(s))
    const cyZero = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('沉雅：重铸 0 张被拒绝且询问保留',
        !!cyZero && 'error' in cyZero && !!findPending(s, 'wanghun_zu_chenya_pick'),
        { res: cyZero, q: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cy1'] } as any)
    check('沉雅：重铸一张字数正确的牌',
        user.hand.length === 2 && s.discard.some((c: any) => c.id === 'cy1'),
        `${user.hand.length}/${user.hand.map((c: any) => c.id)}`)
}

{
    // 简远：X 改为发动者本阶段使用的牌数
    const s = build(['wanglun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 926)
    const user = s.generals[4]
    s.turnSerial = 66
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    user.hand = [card('jy1', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    user.cardsUsedPhaseCount = 1
    triggerJianyuanChenya(s, user, 'sunquan_zhiheng')
    check('简远：X 为本阶段使用牌数时询问', !!findPending(s, 'wanglun_zu_jianyuan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jyZero = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('简远：重铸 0 张被拒绝且询问保留',
        !!jyZero && 'error' in jyZero && !!findPending(s, 'wanglun_zu_jianyuan_pick'),
        { res: jyZero, q: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jy1'] } as any)
    check('简远：重铸一张牌名字数为 1 的牌',
        s.discard.some((c: any) => c.id === 'jy1') && user.hand.length === 1,
        user.hand.map((c: any) => c.id))
}

console.log('[族吴苋 / 族荀采 / 族荀谌]')
{
    // 穆荫：回合开始时，令手牌上限不为全场最大的同族角色手牌上限+1
    const s = build(['wuxian_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 950)
    const wx = s.generals[3]
    wx.hp = 2
    s.generals[0].hp = 4
    s.pendingResponseQueue = []
    runTurnStart(s)
    const ask = findPending(s, 'wuxian_zu_muyin_target')
    check('穆荫：回合开始时询问手牌上限非最大的同族角色',
        !!ask && (pendingCtx(ask).candidateIndices ?? []).includes(3), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('穆荫：选中角色手牌上限+1',
        wx.muyinBonus === 1 && getHandLimit(wx) === wx.hp + 1,
        `${wx.muyinBonus}/${getHandLimit(wx)}`)
}

{
    // 烈誓⑥：界面是「先点一名其他角色 → 确定发动 → 自己选一项 → 该角色选剩余项」，
    // 发动时已选好的目标要保留下来，不能再追问一次目标。
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 946)
    const xc = s.generals[3]
    const other = s.generals[2]
    s.turnSerial = 212
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.hand = [
        card('ls6-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ls6-2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    other.hand = [card('ls6-t', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi', targetIndices: [2] } as any)
    check('烈誓：先点目标再确认发动，进入自己的三选一',
        !!findPending(s, 'xuncai_zu_lieshi') && !findPending(s, 'xuncai_zu_lieshi_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_dodge' } as any)
    const choice = findPending(s, 'xuncai_zu_lieshi_choice')
    check('烈誓：发动时已选目标则选完自己选项后直接令其选择，不再二次询问目标',
        !findPending(s, 'xuncai_zu_lieshi_target') && !!choice && choice.targetGeneralIndex === 2,
        queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'lieshi_slash' } as any)
    check('烈誓：预先选定的目标执行剩余选项',
        other.hand.length === 0 && s.discard.some((c: any) => c.id === 'ls6-t'),
        other.hand.map((c: any) => c.id))
}

{
    // 烈誓①：弃置所有【闪】，然后目标只能在剩余两项中选择
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 941)
    const xc = s.generals[3]
    const other = s.generals[2]
    s.turnSerial = 210
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.hand = [
        card('ls1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ls2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('ls3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    other.hand = [card('lst1', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    const lsUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    const lsOptions = (pendingCtx(findPending(s, 'xuncai_zu_lieshi')).options as any[] ?? [])
        .map(o => o.action).filter((a: string) => a !== 'decline')
    check('烈誓：提供三项选择',
        !(lsUse as any)?.error && lsOptions.length === 3, `${JSON.stringify(lsUse)} ${lsOptions}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_dodge' } as any)
    check('烈誓：弃置所有【闪】',
        xc.hand.length === 1 && xc.hand[0].id === 'ls3' && s.discard.filter((c: any) => c.id.startsWith('ls')).length === 2,
        xc.hand.map((c: any) => c.id))
    check('烈誓：随后选择一名其他角色', !!findPending(s, 'xuncai_zu_lieshi_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const choice = findPending(s, 'xuncai_zu_lieshi_choice')
    const choiceActions = (pendingCtx(choice).options as any[] ?? []).map(o => o.action)
    check('烈誓：目标只能在剩余两项中选择',
        !!choice && choiceActions.length === 2 && !choiceActions.includes('lieshi_dodge'), `${choiceActions}`)
    const otherHp = other.hp
    handleRespond(s, AI_PLAYER_ID, { action: 'lieshi_judge' } as any)
    check('烈誓：目标废除判定区并受到1点火焰伤害',
        other.abolishedJudgeZone === true && other.hp === otherHp - 1,
        `${other.abolishedJudgeZone}/${otherHp}->${other.hp}`)
}

{
    // 烈誓②：使用者废除判定区并受到火焰伤害，判定区牌进入弃牌堆
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 942)
    const xc = s.generals[3]
    s.turnSerial = 211
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.judgeZone = [card('lsc', TrickCardName.OVERINDULGENCE, CardSuit.CLUB, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const hpBefore = xc.hp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_judge' } as any)
    check('烈誓：废除判定区、弃置判定牌并受到1点火焰伤害',
        xc.abolishedJudgeZone === true && xc.judgeZone.length === 0
        && xc.hp === hpBefore - 1 && s.discard.some((c: any) => c.id === 'lsc'),
        `${xc.abolishedJudgeZone}/${xc.hp}/${xc.judgeZone.length}`)
    check('烈誓：执行完后仍令其他角色选择剩余两项',
        !!findPending(s, 'xuncai_zu_lieshi_target'), queue(s))
}

{
    // 烈誓废除判定区后的提示应指明「烈誓」而非「雄乱」
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 944)
    const xc = s.generals[3]
    const user = s.generals[0]
    s.turnSerial = 213
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_judge' } as any)
    s.pendingResponseQueue = []
    check('烈誓：废除判定区记录来源技能', xc.abolishedJudgeZoneSource === '烈誓', xc.abolishedJudgeZoneSource)

    s.activeGeneralIndex = 0
    user.hand = [card('le-xc', TrickCardName.OVERINDULGENCE, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'delayed' })]
    const res = handleUseCard(s, AI_PLAYER_ID, { cardId: 'le-xc', targetIndices: [3] } as any) as any
    check('烈誓：延时锦囊拒绝提示为（烈誓）',
        !!res && typeof res.error === 'string' && res.error.includes('【族荀采】的判定区已废除（烈誓）')
        && !res.error.includes('雄乱'), res)
}

{
    // 借刀杀人：敌人逼族荀采砍队友时，宁可放弃出杀交出武器，也不能砍死队友触发【断肠】
    const s = build(['sunquan_sp', 'huatuo', 'zhugejin'], ['xuncai_zu', 'caiwenji_jie', 'caocao'], 945)
    const xc = s.generals[0]
    const victim = s.generals[1]
    const user = s.generals[3]
    s.turnSerial = 214
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    xc.hand = [card('bk-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    xc.equip.weapon = card('bk-weapon', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    victim.hp = 1
    user.hand = []
    s.pendingResponseQueue = [{
        type: ResponseType.BORROW_SWORD_RESPONSE,
        targetGeneralIndex: 0,
        context: { userIndex: 3, killTargetIndex: 1 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('借刀杀人：被敌人借刀砍队友时族荀采放弃出杀',
        xc.hand.some(c => c.id === 'bk-slash') && victim.hp === 1
        && !xc.equip.weapon && user.hand.some(c => c.id === 'bk-weapon'),
        `hand=${xc.hand.map(c => c.id)} victimHp=${victim.hp} user=${user.hand.map(c => c.id)} ${queue(s)}`)
}

{
    // 烈誓③：不限次，同一个出牌阶段可以再次发动
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 943)
    const xc = s.generals[3]
    s.turnSerial = 212
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.hand = [card('lsr1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const first = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_slash' } as any)
    check('烈誓：弃置所有【杀】', xc.hand.length === 0, xc.hand.map((c: any) => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'lieshi_judge' } as any)
    const second = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    check('烈誓：本阶段不限次，可再次发动',
        !(first as any)?.error && !(second as any)?.error && !!findPending(s, 'xuncai_zu_lieshi'),
        `${JSON.stringify(first)} ${JSON.stringify(second)} ${queue(s)}`)
}

{
    // 烈誓④：目标手里没有【闪】/【杀】时，这两项照样列出来、只置灰（不再整项藏掉）
    const setup = (seed: number, targetHand: any[]) => {
        const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        const xc = s.generals[3]
        s.turnSerial = 240
        s.activeGeneralIndex = 3
        s.turnPhase = TurnPhase.ACTION
        s.pendingResponseQueue = []
        xc.hand = [card('lx0', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.generals[0].hand = targetHand
        handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
        // 使用者先废除判定区，剩余两项为「弃置所有【闪】」「弃置所有【杀】」
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_judge' } as any)
        return s
    }
    {
        const s = setup(951, [])
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('烈誓：目标既无【闪】也无【杀】时不开选项询问（没有一项点得动）',
            !findPending(s, 'xuncai_zu_lieshi_choice'), queue(s))
    }
    {
        const s = setup(952, [card('lx-f', BasicCardName.DODGE, CardSuit.DIAMOND, 5)])
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const lxChoice = findPending(s, 'xuncai_zu_lieshi_choice')
        const lxOpts = (pendingCtx(lxChoice).options as any[] ?? [])
        const dod = lxOpts.find(o => o.action === 'lieshi_dodge')
        const sla = lxOpts.find(o => o.action === 'lieshi_slash')
        check('烈誓：目标只有【闪】时「弃置所有【杀】」仍列出但置灰',
            !!lxChoice && !!dod && !dod.disabled && !!sla?.disabled && !!sla?.disabledReason,
            `${lxOpts.map(o => `${o.action}${o.disabled ? '(灰)' : ''}`)}`)
    }
    {
        // 使用者自己那三项：手里只有【闪】，自己选「弃置所有【杀】」同样只置灰
        const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 953)
        const xc = s.generals[3]
        s.turnSerial = 241
        s.activeGeneralIndex = 3
        s.turnPhase = TurnPhase.ACTION
        s.pendingResponseQueue = []
        xc.hand = [card('lx5', BasicCardName.DODGE, CardSuit.HEART, 4)]
        handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
        const ownOpts = (pendingCtx(findPending(s, 'xuncai_zu_lieshi')).options as any[] ?? [])
        const ownDodge = ownOpts.find(o => o.action === 'lieshi_dodge')
        const ownSlash = ownOpts.find(o => o.action === 'lieshi_slash')
        check('烈誓：自己手里没有【杀】时「弃置所有【杀】」仍列出但置灰',
            ownOpts.filter(o => o.action !== 'decline').length === 3 && !!ownDodge && !ownDodge.disabled
            && !!ownSlash?.disabled && !!ownSlash?.disabledReason,
            ownOpts.map(o => `${o.action}${o.disabled ? '(灰)' : ''}`))
    }
}

{
    // 点盏：本轮首次使用一种花色后，横置唯一目标、重铸该花色手牌，均执行则摸一张
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 948)
    const xc = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 230
    s.roundSerial = 7
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('dzd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    xc.hand = [
        card('dz1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('dz2', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('dz3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    target.hand = [card('dzt', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    xc.daojieTurn = s.turnSerial // 本段只测点盏本身，关掉族荀采的蹈节询问
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz1', targetIndices: [2] } as any)
    negateWindowTimeout(s)
    // 族荀采带【蹈节】：非伤害锦囊结算后先进入蹈节询问，点盏延后到蹈节完成再算
    {
        const dj = findPending(s, 'xuncai_zu_daojie')
        if (dj) {
            s.pendingResponseQueue = [dj]
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        }
    }
    check('点盏：横置此牌的唯一目标', target.chained === true, String(target.chained))
    check('点盏：重铸该花色手牌并额外摸一张',
        xc.hand.length === 3 && !xc.hand.some((c: any) => c.suit === CardSuit.SPADE)
        && s.discard.some((c: any) => c.id === 'dz2'),
        `${xc.hand.length}/${xc.hand.map((c: any) => c.suit)}`)
    {
        const dzLog = s.log.map((l: any) => String(l.text ?? '')).find((t: string) => t.includes('【点盏】') && t.includes('重铸'))
        check('点盏：日志写出被重铸的牌面信息（花色点数牌名）',
            !!dzLog && dzLog.includes('重铸1张手牌：♠4【闪】'), String(dzLog))
    }
    check('点盏：记录本轮已触发的花色',
        (xc.dianzhanSuits ?? []).length === 1 && xc.dianzhanSuits![0] === CardSuit.SPADE
        && xc.dianzhanRound === 7, `${xc.dianzhanSuits}/${xc.dianzhanRound}`)
    // 同轮再次使用同花色牌：不再重铸
    xc.hand.push(card('dz5', TrickCardName.DISMANTLE, CardSuit.SPADE, 8, CardCategory.TRICK, { trickType: 'instant' }))
    xc.hand.push(card('dz6', BasicCardName.DODGE, CardSuit.SPADE, 9))
    target.hand.push(card('dzt2', BasicCardName.ATTACK, CardSuit.CLUB, 7))
    xc.daojieTurn = s.turnSerial
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz5', targetIndices: [2] } as any)
    negateWindowTimeout(s)
    {
        const dj = findPending(s, 'xuncai_zu_daojie')
        if (dj) {
            s.pendingResponseQueue = [dj]
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        }
    }
    check('点盏：本轮同花色只触发一次',
        xc.hand.length === 4 && xc.hand.some((c: any) => c.id === 'dz6')
        && !xc.hand.some((c: any) => c.id === 'dz5'),
        xc.hand.map((c: any) => c.id))
}

{
    // 烈誓⑤：判定区已废除的角色不能再选「废除判定区并受到1点火焰伤害」
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 954)
    const xc = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 242
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.abolishedJudgeZone = true
    xc.hand = [card('lsz1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    target.abolishedJudgeZone = true
    target.hand = [card('lsz2', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    const selfJudgeOpt = ((pendingCtx(findPending(s, 'xuncai_zu_lieshi')).options as any[]) ?? [])
        .find(o => o.action === 'lieshi_judge')
    check('烈誓：自己判定区已废除时选项1置灰并写明原因',
        !!selfJudgeOpt?.disabled && !!selfJudgeOpt?.disabledReason,
        JSON.stringify(selfJudgeOpt))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_dodge' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const targetJudgeOpt = ((pendingCtx(findPending(s, 'xuncai_zu_lieshi_choice')).options as any[]) ?? [])
        .find(o => o.action === 'lieshi_judge')
    check('烈誓：目标判定区已废除时选项1置灰并写明原因',
        !!targetJudgeOpt?.disabled && String(targetJudgeOpt?.disabledReason ?? '').includes('已废除'),
        JSON.stringify(targetJudgeOpt))
    const targetHpBefore = target.hp
    handleRespond(s, target.playerId, { action: 'lieshi_judge' } as any)
    check('烈誓：已废除判定区时即使强行提交选项1也不再受火伤',
        target.hp === targetHpBefore && target.abolishedJudgeZone === true,
        `${targetHpBefore}->${target.hp}`)
}

{
    // 点盏②：目标原本已横置 → 「横置唯一目标」不算执行，不触发额外摸一张
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 949)
    const xc = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 231
    s.roundSerial = 8
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('dzd2-' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    xc.hand = [
        card('dzb1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('dzb2', BasicCardName.DODGE, CardSuit.SPADE, 4),
    ]
    target.chained = true
    target.hand = [card('dztb', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    xc.daojieTurn = s.turnSerial
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dzb1', targetIndices: [2] } as any)
    negateWindowTimeout(s)
    {
        const dj = findPending(s, 'xuncai_zu_daojie')
        if (dj) {
            s.pendingResponseQueue = [dj]
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        }
    }
    check('点盏：目标原已横置时不额外摸牌（仍照常重铸）',
        xc.hand.length === 1 && xc.hand[0]?.id.startsWith('dzd2-') && target.chained === true
        && s.discard.some((c: any) => c.id === 'dzb2'),
        `hand=${xc.hand.map((c: any) => c.id)} discard=${s.discard.map((c: any) => c.id)}`)
}

{
    // 点盏③：没有同花色手牌可重铸 → 第二项无法执行，不触发额外摸一张
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 950)
    const xc = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 232
    s.roundSerial = 9
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('dzd3-' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    xc.hand = [
        card('dzc1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('dzc2', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    target.chained = false
    target.hand = [card('dztc', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    xc.daojieTurn = s.turnSerial
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dzc1', targetIndices: [2] } as any)
    negateWindowTimeout(s)
    {
        const dj = findPending(s, 'xuncai_zu_daojie')
        if (dj) {
            s.pendingResponseQueue = [dj]
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        }
    }
    check('点盏：无同花色手牌可重铸时不额外摸牌',
        xc.hand.length === 1 && !!target.chained && xc.hand[0]?.id === 'dzc2',
        `hand=${xc.hand.map((c: any) => c.id)} chained=${target.chained}`)
}

{
    // 还阴：进入濒死状态时手牌摸至四张
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 949)
    const xc = s.generals[3]
    xc.hp = 1
    xc.hand = [card('hy1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('hyd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = []
    dealDamage(s, null, xc, 1)
    check('还阴：进入濒死状态时将手牌摸至四张',
        xc.hp === 0 && xc.hand.length === 4, `${xc.hp}/${xc.hand.length}`)
}

{
    // 蹈节（族荀采）：首次非伤害普通锦囊结算后失去体力，并令同族获得此牌
    const s = build(['xuncai_zu', 'xunchen_zu', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 947)
    const xc = s.generals[3]
    const partner = s.generals[4]
    s.turnSerial = 220
    s.roundSerial = 2
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('djd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xc.hand = [
        card('dj1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('dj2', TrickCardName.DISMANTLE, CardSuit.HEART, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.generals[0].hand = [
        card('djt1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('djt2', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj1', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    const daoAsk = findPending(s, 'xuncai_zu_daojie')
    check('蹈节：首次非伤害普通锦囊结算后询问', !!daoAsk, queue(s))
    const hpBefore = xc.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
    check('蹈节：失去1点体力并令同族获得此牌',
        xc.hp === hpBefore - 1 && partner.hand.some((c: any) => c.id === 'dj1'),
        `${xc.hp}/${partner.hand.map((c: any) => c.id)}`)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('蹈节：每回合只触发一次', !findPending(s, 'xuncai_zu_daojie'), queue(s))
}

{
    // 三恇 / 卑势：目标按条件数交牌，失去最后手牌时回复体力
    const s = build(['xunchen_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 951)
    const xch = s.generals[3]
    const tgt = s.generals[2]
    s.turnSerial = 240
    s.roundSerial = 3
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xch.hp = 2
    xch.hand = [card('sk1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hand = [card('sk0', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    tgt.hp = 3
    tgt.hand = [card('skt1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    tgt.equip.weapon = card('skeq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sk1', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('三恇：本轮首次使用锦囊后先进入蹈节询问，三恇延后',
        !!findPending(s, 'xunchen_zu_daojie') && !findPending(s, 'xunchen_zu_sankuang_target'), queue(s))
    check('蹈节：族荀谌同样拥有此宗族技', !!findPending(s, 'xunchen_zu_daojie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseSkill' } as any)
    check('三恇：蹈节结算后询问目标', !!findPending(s, 'xunchen_zu_sankuang_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const skGive = findPending(s, 'xunchen_zu_sankuang_give')
    check('三恇：由被指定的角色自己选择交出的牌',
        !!skGive && skGive.targetGeneralIndex === 2
        && pendingCtx(skGive).minCount === 1
        && (pendingCtx(skGive).candidateCardIds ?? []).join() === 'skt1',
        `${queue(s)} ${JSON.stringify(pendingCtx(skGive))}`)
    check('三恇：AI 目标按需交牌',
        aiRespond(s, AI_PLAYER_ID) && !findPending(s, 'xunchen_zu_sankuang_give'), queue(s))
    check('三恇：目标交给X张牌；先蹈节收回所用牌后目标拿不到此牌',
        xch.hand.length === 2 && xch.hand.some((c: any) => c.id === 'skt1')
        && xch.hand.some((c: any) => c.id === 'sk1')
        && tgt.hand.length === 0,
        `${xch.hand.map((c: any) => c.id)}/${tgt.hand.map((c: any) => c.id)}`)
    check('卑势：三恇目标失去最后手牌后回复体力',
        xch.hp === 3 && xch.beishiDesignated === true && xch.beishiChosenIndex === 2,
        `${xch.hp}/${xch.beishiDesignated}/${xch.beishiChosenIndex}`)
    check('三恇：记录本轮已触发的类别',
        (xch.sankuangCategories ?? []).includes(CardCategory.TRICK) && xch.sankuangRound === 3,
        `${xch.sankuangCategories}`)
    // 同类别同轮不再触发
    xch.hand.push(card('sk2', TrickCardName.DISMANTLE, CardSuit.HEART, 5, CardCategory.TRICK, { trickType: 'instant' }))
    s.generals[0].hand = [card('sk0b', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sk2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('三恇：同类别同轮不重复触发', !findPending(s, 'xunchen_zu_sankuang_target'), queue(s))
    // 新类别（基本牌）再次触发：目标自己挑牌，X=2
    xch.hand.push(card('skw', BasicCardName.WINE, CardSuit.SPADE, 9))
    const sunq = s.generals[4]
    sunq.hp = 4
    sunq.maxHp = 4
    sunq.hand = [
        card('sq1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('sq2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sq3', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('sq4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('sq5', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    sunq.equip.armor = card('sq-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'skw', targetIndices: [] } as any)
    check('三恇：新的牌类别再次询问', !!findPending(s, 'xunchen_zu_sankuang_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const sqGive = findPending(s, 'xunchen_zu_sankuang_give')
    check('三恇：询问交给发动者的牌并给出下限X',
        !!sqGive && sqGive.targetGeneralIndex === 4
        && pendingCtx(sqGive).minCount === 2 && pendingCtx(sqGive).count === 5,
        `${queue(s)} ${JSON.stringify(pendingCtx(sqGive))}`)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sq2', 'sq5'] } as any)
    check('三恇：基本牌类别按目标所选交牌并收回所用牌',
        xch.hand.length === 4 && xch.hand.some((c: any) => c.id === 'sq2')
        && xch.hand.some((c: any) => c.id === 'sq5')
        && xch.hand.some((c: any) => c.id === 'sk1')
        && xch.hand.some((c: any) => c.id === 'skt1')
        && sunq.hand.length === 4 && sunq.hand.some((c: any) => c.id === 'skw'),
        `${xch.hand.map((c: any) => c.id)}/${sunq.hand.map((c: any) => c.id)}`)
    // 卑势：点名跨轮永久保留；再次失去最后手牌仍回复
    s.roundSerial = 4
    s.pendingResponseQueue = []
    tgt.hand = [card('bst-last', BasicCardName.DODGE, CardSuit.HEART, 8)]
    syncCardState(s)
    xch.hp = 2
    tgt.hand = []
    syncCardState(s)
    check('卑势：点名跨轮永久保留并再次回复',
        xch.hp === 3 && xch.beishiDesignated === true && xch.beishiChosenIndex === 2,
        `${xch.hp}/${xch.beishiDesignated}/${xch.beishiChosenIndex}`)
    // 卑势：之后的三恇不再重新点名
    s.turnSerial = 320
    s.roundSerial = 5
    s.pendingResponseQueue = []
    xch.sankuangRound = undefined
    xch.sankuangCategories = []
    xch.hand.push(card('ske', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ske', targetIndices: [] } as any)
    const skAsk2 = findPending(s, 'xunchen_zu_sankuang_target')
    check('卑势：后续三恇仍会询问目标', !!skAsk2, queue(s))
    if (skAsk2) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('卑势：点名角色保持首次选择',
        xch.beishiChosenIndex === 2 && xch.beishiDesignated === true,
        `${xch.beishiChosenIndex}/${xch.beishiDesignated}`)
}

{
    // 恃才（许攸）：本回合首次使用装备牌也应询问，并可将其从装备区置于牌堆顶
    const s = build(['xuyou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 616)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xy.hand = [card('sc-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    s.deck = [card('sc-draw', BasicCardName.PEACH, CardSuit.HEART, 8)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sc-eq', targetIndices: [] } as any)
    const scAsk = findPending(s, 'xuyou_shicai')
    check('恃才：首次使用装备牌后询问', !!scAsk, queue(s))
    if (scAsk) {
        s.pendingResponseQueue = [scAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('恃才：装备牌置于牌堆顶并摸一张',
        s.deck[0]?.id === 'sc-eq' && !xy.equip.weapon && xy.hand.some(c => c.id === 'sc-draw'),
        `${s.deck.map(c => c.id)}/${xy.equip.weapon?.id}/${xy.hand.map(c => c.id)}`)
}

console.log('[界顾雍 / 界甄姬]')
{
    // 界慎行：无次数限制，固定弃两张摸一张
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 953)
    const gy = s.generals[3]
    s.turnSerial = 301
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    gy.hp = 1
    gy.hand = ['sx1', 'sx2', 'sx3', 'sx4', 'sx5', 'sx6', 'sx7', 'sx8'].map((id, i) =>
        card(id, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.deck = Array.from({ length: 6 }, (_, i) => card('sxd' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guyong_jie_shenxing', cardIds: ['sx1', 'sx2'] } as any)
    check('界慎行：弃两张摸一张',
        gy.hand.length === 7 && s.discard.filter((c: any) => c.id.startsWith('sx')).length === 2,
        `${gy.hand.length}/${s.discard.map((c: any) => c.id)}`)
    for (let i = 0; i < 3; i++) {
        const ids = gy.hand.slice(0, 2).map((c: any) => c.id)
        handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guyong_jie_shenxing', cardIds: ids } as any)
    }
    check('界慎行：无次数限制（体力为1仍可多次发动）',
        gy.hand.length === 4 && s.discard.filter((c: any) => c.id.startsWith('sx')).length === 8,
        `${gy.hand.length}/${s.discard.filter((c: any) => c.id.startsWith('sx')).length}`)
}

{
    // 界秉壹：任意阶段因弃置触发，手牌颜色均相同则你与至多X名角色各摸一张
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 954)
    const gy = s.generals[3]
    s.turnSerial = 311
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    gy.hp = 2
    gy.hand = [
        card('by1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('by2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('by3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
    ]
    const byDiscarded = gy.hand.shift()!
    s.discard.push(byDiscarded)
    markCentralCard(s, byDiscarded)
    s.deck = Array.from({ length: 6 }, (_, i) => card('byd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    maybeZongxuan(s, gy, [byDiscarded])
    const byAsk = findPending(s, 'guyong_jie_bingyi')
    check('界秉壹：因弃置进入弃牌堆后询问', !!byAsk && byAsk.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
    check('界秉壹：选择上限为当前手牌数且不含自己',
        pendingCtx(byAsk).maxPicks === 2
        && !(pendingCtx(byAsk).candidateIndices ?? []).includes(3)
        && (pendingCtx(byAsk).candidateIndices ?? []).includes(5),
        pendingCtx(byAsk).candidateIndices)
    // 同一阶段再次弃置不重复询问
    const byExtra = card('byx', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.discard.push(byExtra)
    markCentralCard(s, byExtra)
    maybeZongxuan(s, gy, [byExtra])
    check('界秉壹：每阶段限一次',
        s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'guyong_jie_bingyi').length === 1,
        queue(s))
    const handsBefore = s.generals.map((g: any) => g.hand.length)
    const turnBefore = s.turnSerial
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4, 5] } as any)
    check('界秉壹：你与所选角色各摸一张牌',
        gy.hand.length === handsBefore[3] + 1
        && s.generals[4].hand.length === handsBefore[4] + 1
        && s.generals[5].hand.length === handsBefore[5] + 1
        && s.generals[0].hand.length === handsBefore[0],
        handsBefore.map((n: number, i: number) => `${i}:${n}->${s.generals[i].hand.length}`))
    check('界秉壹：非弃牌阶段结算后不推进回合',
        !findPending(s, 'guyong_jie_bingyi') && s.turnSerial === turnBefore,
        `${queue(s)}/${turnBefore}->${s.turnSerial}`)
    // 发动过后本阶段不再触发（即使再次弃置且颜色仍相同）
    const byAgain = card('byy', BasicCardName.ATTACK, CardSuit.HEART, 8)
    s.discard.push(byAgain)
    markCentralCard(s, byAgain)
    maybeZongxuan(s, gy, [byAgain])
    check('界秉壹：发动后本阶段内不再询问', !findPending(s, 'guyong_jie_bingyi'), queue(s))
}

{
    // 界秉壹：放弃发动不消耗本阶段次数，可再次询问
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 961)
    const gy = s.generals[3]
    s.turnSerial = 317
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    gy.hand = [
        card('bn1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bn2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    const bnFirst = card('bnx', BasicCardName.ATTACK, CardSuit.HEART, 5)
    s.discard.push(bnFirst)
    markCentralCard(s, bnFirst)
    maybeZongxuan(s, gy, [bnFirst])
    check('界秉壹：首次弃置询问', !!findPending(s, 'guyong_jie_bingyi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const bnSecond = card('bny', BasicCardName.ATTACK, CardSuit.DIAMOND, 6)
    s.discard.push(bnSecond)
    markCentralCard(s, bnSecond)
    maybeZongxuan(s, gy, [bnSecond])
    check('界秉壹：放弃后同阶段再次弃置仍询问', !!findPending(s, 'guyong_jie_bingyi'), queue(s))
}

{
    // 界秉壹：一批弃置多张时，上限取整批结束后的手牌数（5 张发动慎行弃 2 → 至多 3 名）
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 962)
    const gy = s.generals[3]
    s.turnSerial = 311
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    gy.hand = [
        card('bk1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bk2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('bk3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        card('bk4', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('bk5', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
    ]
    // 慎行（useCaseGuyongShenxing）逐张 removeCardFromHandOrEquip，每张都通知一次弃置钩子
    for (const _ of [0, 1]) {
        const c = gy.hand.shift()!
        s.discard.push(c)
        markCentralCard(s, c)
        maybeZongxuan(s, gy, [c])
    }
    const bkB = findPending(s, 'guyong_jie_bingyi')
    check('界秉壹：一批弃两张后的上限按最终手牌数（3）',
        !!bkB && pendingCtx(bkB).maxPicks === 3
        && String(pendingCtx(bkB).description).includes('3 名'),
        `${queue(s)} maxPicks=${pendingCtx(bkB).maxPicks} desc=${pendingCtx(bkB).description}`)
}

{
    // 界秉壹：弃牌阶段因弃置触发，放弃发动后照常结束回合
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 958)
    const gy = s.generals[3]
    s.turnSerial = 313
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.pendingResponseQueue = []
    gy.hp = 2
    gy.hand = [
        card('bd1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bd2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('bd3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        card('bd4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    s.deck = Array.from({ length: 4 }, (_, i) => card('bdd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleDiscard(s, HUMAN_PLAYER_ID, ['bd1', 'bd2'])
    check('界秉壹：弃牌阶段弃置后询问', !!findPending(s, 'guyong_jie_bingyi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('界秉壹：弃牌阶段放弃后结束回合', s.turnPhase !== TurnPhase.DISCARD || s.turnSerial !== 313,
        `${s.turnPhase}/${s.turnSerial}`)
}

{
    // 界秉壹：弃置后手牌颜色不同则不触发
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 955)
    const gy = s.generals[3]
    s.turnSerial = 312
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.pendingResponseQueue = []
    gy.hp = 2
    gy.hand = [
        card('bm1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bm2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('bm3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        card('bm4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = Array.from({ length: 4 }, (_, i) => card('bmd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleDiscard(s, HUMAN_PLAYER_ID, ['bm1', 'bm2'])
    check('界秉壹：颜色不同不触发', !findPending(s, 'guyong_jie_bingyi'), queue(s))
}

{
    // 界秉壹不再在结束阶段触发；基础顾雍的结束阶段秉壹保留
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 959)
    const gy = s.generals[3]
    s.turnSerial = 315
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    gy.hand = [
        card('be1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('be2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('界秉壹：结束阶段不再触发',
        !findPending(s, 'guyong_jie_bingyi') && !findPending(s, 'guyong_bingyi'), queue(s))

    const s2 = build(['guyong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 960)
    const gy2 = s2.generals[3]
    s2.turnSerial = 316
    s2.activeGeneralIndex = 3
    s2.activePlayerFaction = Faction.WARM
    s2.pendingResponseQueue = []
    gy2.hand = [
        card('be3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('be4', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    handleEndTurn(s2, HUMAN_PLAYER_ID)
    check('基础秉壹：结束阶段仍询问', !!findPending(s2, 'guyong_bingyi'), queue(s2))
}

{
    // 界洛神：获得生效后的判定牌，同色可重复，手牌上限 +X
    const s = build(['zhenji_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 956)
    const zj = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    zj.handLimitDelta = 0
    s.deck = [
        card('lsa', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lsb', BasicCardName.DODGE, CardSuit.CLUB, 8),
        card('lsc', BasicCardName.PEACH, CardSuit.SPADE, 9),
        card('lsd', BasicCardName.ATTACK, CardSuit.HEART, 10),
        card('lse', BasicCardName.DODGE, CardSuit.HEART, 11),
    ]
    runTurnStart(s)
    check('界洛神：准备阶段先询问是否发动',
        !!findPending(s, 'zhenji_luoshen') && !zj.hand.some((c: any) => c.id === 'lsa'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界洛神：判定黑色也获得判定牌',
        zj.hand.some((c: any) => c.id === 'lsa') && zj.luoshenGainedCount === 1 && zj.handLimitDelta === 1,
        `${zj.hand.map((c: any) => c.id)}/${zj.luoshenGainedCount}/${zj.handLimitDelta}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界洛神：获得红牌且同色时可继续',
        zj.hand.some((c: any) => c.id === 'lsb') && zj.luoshenGainedCount === 2 && zj.handLimitDelta === 2
        && !!findPending(s, 'zhenji_luoshen_continue'),
        `${zj.hand.map((c: any) => c.id)}/${zj.luoshenGainedCount}/${zj.handLimitDelta}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界洛神：累计三张后仍同色，继续询问',
        zj.luoshenGainedCount === 3 && zj.handLimitDelta === 3
        && !!findPending(s, 'zhenji_luoshen_continue'),
        `${zj.luoshenGainedCount}/${zj.handLimitDelta}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界洛神：颜色不同则停止',
        zj.hand.some((c: any) => c.id === 'lsd') && zj.luoshenGainedCount === 4
        && zj.handLimitDelta === 4 && !findPending(s, 'zhenji_luoshen_continue'),
        `${zj.hand.map((c: any) => c.id)}/${zj.luoshenGainedCount}/${zj.handLimitDelta}`)
}

{
    // 基础甄姬：洛神仍只获得黑色判定牌，且不增加手牌上限
    const s = build(['zhenji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji_jie'], 957)
    const zj = s.generals[3]
    s.pendingResponseQueue = []
    zj.handLimitDelta = 0
    s.deck = [card('ljx', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const ljRed = card('ljr', BasicCardName.PEACH, CardSuit.HEART, 5)
    s.discard = [ljRed]
    const contRed = resolveLuoshenJudge(s, zj, ljRed)
    check('基础洛神：红色判定不获得牌且不提高手牌上限',
        !contRed && !zj.hand.some((c: any) => c.id === 'ljr') && zj.handLimitDelta === 0
        && s.discard.some((c: any) => c.id === 'ljr'),
        `${zj.hand.map((c: any) => c.id)}/${zj.handLimitDelta}`)
    const ljBlack = card('ljb', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    s.discard = [ljBlack]
    const contBlack = resolveLuoshenJudge(s, zj, ljBlack)
    check('基础洛神：黑色判定获得并可继续',
        contBlack && zj.hand.some((c: any) => c.id === 'ljb') && zj.handLimitDelta === 0,
        `${zj.hand.map((c: any) => c.id)}/${zj.handLimitDelta}`)
}

console.log('[天妒]')
{
    // 天妒只有一份实现（turn-judge-phase），技能判定与延时锦囊判定共用。
    // 认牌按 id：弃牌堆里是同 id 的副本也要认（以前 judge.ts 那份用引用比较，改判后就漏触发）
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhangfei', 'zhenji'], 961)
    const gj = s.generals[5]
    const judged = card('td9', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    s.pendingResponseQueue = []
    s.discard = [{ ...judged }]
    checkTiandu(s, gj, judged)
    const tdAsk = findPending(s, 'guojia_tiandu')
    check('天妒：判定牌在弃牌堆（按 id 认）时询问获得',
        !!tdAsk && pendingCtx(tdAsk).tianduCardId === 'td9', queue(s))
    s.pendingResponseQueue = []
    s.discard = []
    checkTiandu(s, gj, judged)
    check('天妒：判定牌不在弃牌堆时不询问', s.pendingResponseQueue.length === 0, queue(s))
}

console.log('[吕范 / 孙邵 / 吾彦]')
{
    // 调度（吕范）：出牌阶段开始时询问，获得装备 → 交给另一名角色 → 其可使用
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1201)
    const lf = s.generals[3]
    s.turnSerial = 401
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 4 }, (_, i) => card('dd-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lf.hand = []
    lf.equip.weapon = card('dd-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.generals[4].equip.armor = card('dd-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    beginActionPhase(s, lf)
    check('调度：出牌阶段开始时询问', !!findPending(s, 'lvfan_diaodu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const ddSrc = findPending(s, 'lvfan_diaodu')
    const ddSrcCands = (pendingCtx(ddSrc).candidateIndices ?? []) as number[]
    check('调度：来源为距离1以内且有装备的角色',
        ddSrc?.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(ddSrc).lvfan_diaodu_stage === 'source'
        && ddSrcCands.includes(3) && ddSrcCands.includes(4) && !ddSrcCands.includes(0),
        ddSrcCands)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const ddPick = findPending(s, 'lvfan_diaodu')
    check('调度：从来源装备区选一张牌',
        ddPick?.type === ResponseType.SKILL_PICK_CARD
        && (pendingCtx(ddPick).candidateCardIds ?? []).includes('dd-a'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dd-a'] } as any)
    check('调度：牌被获得并离开原装备区',
        lf.hand.some((c: any) => c.id === 'dd-a') && !s.generals[4].equip.armor,
        `${lf.hand.map((c: any) => c.id)}/${s.generals[4].equip.armor}`)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 5 } as any)
    check('调度：牌交给另一名角色', s.generals[5].hand.some((c: any) => c.id === 'dd-a'), queue(s))
    const ddUse = findPending(s, 'lvfan_diaodu_use')
    check('调度：询问接受者使用此牌',
        ddUse?.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ddUse.targetGeneralIndex === 5,
        queue(s))
    const lfHandBefore = lf.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('调度：接受者使用后吕范摸一张',
        s.generals[5].equip.armor?.id === 'dd-a' && lf.hand.length === lfHandBefore + 1,
        `${s.generals[5].equip.armor?.id}/${lfHandBefore}->${lf.hand.length}`)
}

{
    // 调度：放弃后不产生任何变化
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1202)
    const lf = s.generals[3]
    s.turnSerial = 402
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    lf.equip.weapon = card('dd2-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    beginActionPhase(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('调度：放弃后无残留询问', !findPending(s, 'lvfan_diaodu') && !!lf.equip.weapon, queue(s))
}

{
    // 典财（吕范）：其他角色出牌阶段结束时，本阶段失去至少体力值张牌 → 摸至上限并可再次调度
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1205)
    const lf = s.generals[3]
    s.turnSerial = 405
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 4 }, (_, i) => card('dc-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lf.hp = 1
    lf.hand = [card('dc1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lf.equip.weapon = card('dc-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    lf.diancaiPhaseIds = ['dc1', 'dc2', 'dc-w']
    s.generals[4].equip.armor = card('dc-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.generals[0].hand = [card('dc0', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleEndTurn(s, AI_PLAYER_ID)
    check('典财：失去牌数达标时询问', !!findPending(s, 'lvfan_diancai'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('典财：手牌摸至体力上限',
        lf.hand.length === Math.min(5, lf.maxHp),
        `${lf.hand.length}/${Math.min(5, lf.maxHp)}`)
    const dcFollow = findPending(s, 'lvfan_diaodu')
    check('典财：摸牌后可再次发动调度',
        dcFollow?.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(dcFollow).lvfan_diaodu_afterEnd === true,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dc-w'] } as any)
    check('典财·调度：获得自己的装备', lf.hand.some((c: any) => c.id === 'dc-w') && !lf.equip.weapon)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const dcUse = findPending(s, 'lvfan_diaodu_use')
    check('典财·调度：交给另一名角色后询问使用',
        !!dcUse && s.generals[4].hand.some((c: any) => c.id === 'dc-w'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('典财·调度：不使用则接受者摸一张并结束出牌阶段',
        !findPending(s, 'lvfan_diaodu_use') && !findPending(s, 'lvfan_diancai'),
        queue(s))
}

{
    // 典财：本阶段失去的牌不足体力值 → 不询问
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1206)
    const lf = s.generals[3]
    s.turnSerial = 406
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    lf.hp = 2
    lf.hand = [card('dn1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lf.diancaiPhaseIds = ['dn1']
    s.generals[0].hand = [card('dn0', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleEndTurn(s, AI_PLAYER_ID)
    check('典财：失去牌数不足时不询问', !findPending(s, 'lvfan_diancai'), queue(s))
}

{
    // 弼政（孙邵）：出牌阶段限一次，令一名角色获得弃牌堆中的两张普通锦囊牌或装备牌
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1210)
    const ss = s.generals[3]
    const bzTargetG = s.generals[4]
    s.turnSerial = 410
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    ss.hand = []
    bzTargetG.hand = []
    const bzTrick = card('bzd-trick', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })
    const bzEquip = card('bzd-equip', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    const bzBasic = card('bzd-basic', BasicCardName.PEACH, CardSuit.HEART, 3)
    const bzDelay = card('bzd-delay', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' })
    s.discard = [bzTrick, bzEquip, bzBasic, bzDelay]
    const bzUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunshao_bizheng', targetIndices: [4] } as any)
    check('弼政：出牌阶段可发动，进入弃牌堆选两张牌的询问',
        !(bzUse as any)?.error && !!findPending(s, 'sunshao_bizheng_pick'), (bzUse as any)?.error ?? queue(s))
    const bzPick = findPending(s, 'sunshao_bizheng_pick')
    const bzCands = (pendingCtx(bzPick ?? ({} as any)).candidateCardIds ?? []) as string[]
    check('弼政：候选只包含弃牌堆中的普通锦囊牌与装备牌',
        bzCands.includes('bzd-trick') && bzCands.includes('bzd-equip')
        && !bzCands.includes('bzd-basic') && !bzCands.includes('bzd-delay'),
        bzCands)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bzd-trick', 'bzd-equip'] } as any)
    check('弼政：目标获得选中的两张牌并从弃牌堆移出',
        bzTargetG.hand.map((c: any) => c.id).sort().join(',') === 'bzd-equip,bzd-trick'
        && !s.discard.some((c: any) => c.id === 'bzd-trick' || c.id === 'bzd-equip')
        && !findPending(s, 'sunshao_bizheng_pick'),
        `hand=${bzTargetG.hand.map((c: any) => c.id)} discard=${s.discard.map((c: any) => c.id)}`)
    const bzAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunshao_bizheng', targetIndices: [4] } as any)
    check('弼政：出牌阶段限一次', !!(bzAgain as any)?.error, (bzAgain as any)?.error)
}

{
    // 弼政：弃牌堆中的普通锦囊牌或装备牌不足两张时不能发动
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1211)
    const ss = s.generals[3]
    s.turnSerial = 411
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.discard = [card('bn-e', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 1, CardCategory.EQUIPMENT),
        card('bn-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const bnRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunshao_bizheng', targetIndices: [4] } as any)
    check('弼政：弃牌堆不足两张普通锦囊牌或装备牌时拒绝发动',
        !!(bnRes as any)?.error && !findPending(s, 'sunshao_bizheng_pick'),
        (bnRes as any)?.error ?? queue(s))
}

{
    // 弼政（孙邵）：摸牌阶段不再触发旧版被动询问
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1212)
    const ss = s.generals[3]
    s.turnSerial = 412
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    s.pendingResponseQueue = []
    ss.hand = []
    s.deck = [card('nm-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('nm-d2', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    finishJudgePhaseAndContinue(s, ss, false, false)
    check('弼政：摸牌阶段结束时不再询问旧版被动效果',
        !findPending(s, 'sunshao_bizheng') && String(s.turnPhase) === TurnPhase.ACTION,
        `${s.turnPhase}/${queue(s)}`)
}

{
    // 佚典（孙邵）：铁索连环可额外指定一名目标（同一张牌一并结算）
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1215)
    const ss = s.generals[3]
    s.turnSerial = 415
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    ss.hand = [card('yd1', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.discard = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yd1', targetIndices: [0] } as any)
    const ydAsk = findPending(s, 'sunshao_yidian')
    const ydCands = (pendingCtx(ydAsk).candidateIndices ?? []) as number[]
    check('佚典：指定目标后询问额外目标',
        ydAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ydCands.includes(1) && ydCands.includes(4) && !ydCands.includes(0) && !ydCands.includes(3)
        && ss.hand.some((c: any) => c.id === 'yd1'),
        `${ydCands}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    negateWindowTimeout(s)
    check('佚典：铁索连环额外目标同次结算',
        !!s.generals[0].chained && !!s.generals[1].chained,
        `${s.generals[0].chained}/${s.generals[1].chained}`)
}

{
    // 佚典：弃牌堆已有同名牌时不询问
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1216)
    const ss = s.generals[3]
    s.turnSerial = 416
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    ss.hand = [card('yd2', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    s.discard = [card('yd-old', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yd2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    check('佚典：弃牌堆有同名牌不询问', !findPending(s, 'sunshao_yidian'), queue(s))
}

{
    // 佚典：放弃额外目标只结算原目标
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1217)
    const ss = s.generals[3]
    s.turnSerial = 417
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    ss.hand = [card('yd3', TrickCardName.IRON_CHAIN, CardSuit.HEART, 5, CardCategory.TRICK, { trickType: 'instant' })]
    s.discard = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yd3', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    negateWindowTimeout(s)
    check('佚典：放弃后只结算原目标',
        !!s.generals[0].chained && !s.generals[1].chained,
        `${s.generals[0].chained}/${s.generals[1].chained}`)
}

{
    // 澜疆（吾彦）：依次询问手牌数不小于自己的角色，自己自动令自己摸牌
    const s = build(['wuyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1220)
    const wy = s.generals[3]
    s.turnSerial = 420
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = Array.from({ length: 3 }, (_, i) => card('lj' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.generals[0].hand = Array.from({ length: 3 }, (_, i) => card('lj0-' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    s.generals[1].hand = Array.from({ length: 2 }, (_, i) => card('lj1-' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.generals[2].hand = Array.from({ length: 4 }, (_, i) => card('lj2-' + i, BasicCardName.DODGE, CardSuit.SPADE, (i % 9) + 1))
    s.generals[4].hand = Array.from({ length: 4 }, (_, i) => card('lj4-' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.generals[5].hand = [card('lj5-0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('lj-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    const ljAsk = findPending(s, 'wuyan_lanjiang')
    check('澜疆：结束阶段询问',
        ljAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (pendingCtx(ljAsk).wuyan_lanjiang_asked ?? []).join(',') === '3,4,0,2',
        `${pendingCtx(ljAsk).wuyan_lanjiang_asked}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('澜疆：自己自动令自己摸一张并继续询问',
        wy.hand.length === 4 && !!findPending(s, 'wuyan_lanjiang_ask')
        && (findPending(s, 'wuyan_lanjiang_ask')!.targetGeneralIndex === 4),
        `${wy.hand.length}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('澜疆：队友响应后再摸一张',
        wy.hand.length === 5 && !!findPending(s, 'wuyan_lanjiang_ask')
        && findPending(s, 'wuyan_lanjiang_ask')!.targetGeneralIndex === 0,
        `${wy.hand.length}/${queue(s)}`)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    const ljDraw = findPending(s, 'wuyan_lanjiang_draw')
    check('澜疆：无人同手牌数时直接进入补牌',
        !!ljDraw && !findPending(s, 'wuyan_lanjiang_damage'), queue(s))
    // 选索引 2（非下家）为摸牌目标，避免回合移交后下家摸牌阶段干扰断言
    const ljTargetBefore = s.generals[2].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('澜疆：令手牌数小于自己的角色摸一张',
        s.generals[2].hand.length === ljTargetBefore + 1 && !findPending(s, 'wuyan_lanjiang_draw'),
        `${ljTargetBefore}->${s.generals[2].hand.length}/${queue(s)}`)
}

{
    // 澜疆：可对同手牌数的角色造成1点伤害
    const s = build(['wuyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1221)
    const wy = s.generals[3]
    s.turnSerial = 421
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = [card('lk1', BasicCardName.PEACH, CardSuit.HEART, 3), card('lk2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[0].hand = [card('lk0', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.generals[1].hand = [card('lk1x', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.generals[2].hand = [card('lk2x', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    s.generals[4].hand = [card('lk4-0', BasicCardName.DODGE, CardSuit.HEART, 5), card('lk4-1', BasicCardName.DODGE, CardSuit.HEART, 6), card('lk4-2', BasicCardName.DODGE, CardSuit.HEART, 7)]
    s.generals[5].hand = [card('lk5', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('lk-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('澜疆：仅自己与同手牌队友被询问',
        (pendingCtx(findPending(s, 'wuyan_lanjiang_ask')).wuyan_lanjiang_asked ?? []).length === 0
        && wy.hand.length === 3,
        `${wy.hand.length}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const ljDamage = findPending(s, 'wuyan_lanjiang_damage')
    check('澜疆：手牌数相同者可造成伤害',
        !!ljDamage && (pendingCtx(ljDamage).candidateIndices ?? []).includes(4),
        queue(s))
    const huaHp = s.generals[4].hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('澜疆：造成1点伤害',
        s.generals[4].hp === huaHp - 1 && !findPending(s, 'wuyan_lanjiang_damage'),
        `${huaHp}->${s.generals[4].hp}/${queue(s)}`)
}

{
    // 澜疆：被询问的角色选「否」就不给吾彦牌——否分支必须有后果，不能点了拒绝照摸
    const s = build(['wuyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1223)
    const wy = s.generals[3]
    s.turnSerial = 423
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = [card('ln1', BasicCardName.PEACH, CardSuit.HEART, 3), card('ln2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    for (const [i, g] of s.generals.entries()) {
        if (i === 3) continue
        g.hand = Array.from({ length: 2 }, (_, k) =>
            card(`ln${i}-${k}`, BasicCardName.DODGE, CardSuit.DIAMOND, (k % 9) + 1))
    }
    s.deck = Array.from({ length: 10 }, (_, i) => card('ln-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    const ljStart = findPending(s, 'wuyan_lanjiang')
    check('澜疆：结束阶段先问是否发动', !!ljStart, queue(s))
    if (ljStart) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 吾彦自己也在「手牌数不小于自己」的列表里，这一次由引擎自动令自己摸一张
    const afterSelf = wy.hand.length
    check('澜疆：自己那一次自动摸牌', afterSelf === 3 && !!findPending(s, 'wuyan_lanjiang_ask'),
        `${afterSelf}/${queue(s)}`)
    let declined = 0
    for (let i = 0; i < 8; i++) {
        const ask = findPending(s, 'wuyan_lanjiang_ask')
        if (!ask) break
        handleRespond(s, s.generals[ask.targetGeneralIndex].playerId, { action: 'decline' } as any)
        declined++
    }
    check('澜疆：别人选「否」不给吾彦牌（否分支有后果）',
        declined > 0 && wy.hand.length === afterSelf, { declined, hand: wy.hand.length })
}

{
    // 澜疆：放弃发动不改变任何牌
    const s = build(['wuyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1222)
    const wy = s.generals[3]
    s.turnSerial = 422
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = [card('lm1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('lm-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('澜疆：放弃后不摸牌', wy.hand.length === 1 && !findPending(s, 'wuyan_lanjiang'), queue(s))
}

console.log('[吕范 / 孙邵 / 吾彦 AI]')
{
    // AI 调度：自动完成选来源、选牌、交给手牌最少的队友并使用
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['lvfan', 'guojia', 'caocao'], 1230)
    const lf = s.generals[0]
    s.turnSerial = 430
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    lf.hand = [card('aidd-lf', BasicCardName.PEACH, CardSuit.HEART, 4)]
    lf.equip[EquipSlot.WEAPON] = card('aidd0', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.generals[1].hand = []
    s.generals[2].hand = [card('aidd1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('aidd-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'lvfan_diaodu', skillName: '调度' },
    }]
    let steps = 0
    while (s.pendingResponseQueue.length > 0 && steps < 10) {
        aiRespond(s, AI_PLAYER_ID)
        steps++
    }
    const equipped = s.generals.findIndex(g => g.equip[EquipSlot.WEAPON]?.id === 'aidd0')
    check('AI 调度：交给队友并使用后吕范摸一张',
        steps < 10 && !findPending(s, 'lvfan_diaodu') && equipped === 1 && lf.hand.length === 2,
        `${steps}/${equipped}/${lf.hand.length}/${queue(s)}`)
}

{
    // AI 弼政：从弃牌堆挑选两张牌交给目标
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['sunshao', 'guojia', 'caocao'], 1231)
    const bzRecipient = s.generals[1]
    s.discard = [
        card('aib-t1', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('aib-e1', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 1, CardCategory.EQUIPMENT),
        card('aib-b1', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    bzRecipient.hand = []
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_PICK_CARD, targetGeneralIndex: 0,
        context: {
            skillId: 'sunshao_bizheng_pick', skillName: '弼政',
            count: 2, exactCount: true,
            candidateCardIds: ['aib-t1', 'aib-e1'],
            sunshao_bizheng_targetIndex: 1,
        },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('AI 弼政：自动从弃牌堆选两张牌交给目标',
        bzRecipient.hand.length === 2 && !findPending(s, 'sunshao_bizheng_pick')
        && !s.discard.some(c => c.id === 'aib-t1' || c.id === 'aib-e1'),
        `${bzRecipient.hand.map(c => c.id)}/${s.discard.map(c => c.id)}/${queue(s)}`)
}

{
    // AI 澜疆询问：受益者是队友时自动响应，令吾彦摸一张
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['wuyan', 'guojia', 'caocao'], 1232)
    const wy = s.generals[0]
    s.turnSerial = 432
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = [card('aic1', BasicCardName.PEACH, CardSuit.HEART, 3), card('aic2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[1].hand = [card('aic3', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[2].hand = [card('aic4', BasicCardName.DODGE, CardSuit.SPADE, 6), card('aic5', BasicCardName.DODGE, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('aic-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 1,
        context: {
            skillId: 'wuyan_lanjiang_ask', skillName: '澜疆', wuyan_lanjiang_ownerIndex: 0,
            wuyan_lanjiang_asked: [], wuyan_lanjiang_eligible: [0, 1, 2], wuyan_lanjiang_yesCount: 0,
        },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('AI 澜疆：队友响应令吾彦摸一张',
        wy.hand.length === 3 && !findPending(s, 'wuyan_lanjiang_ask'),
        `${wy.hand.length}/${queue(s)}`)

    // 点盏：使用♦花色装备牌（目标为自己）也应横置自己、重铸♦手牌并额外摸一张
    // 装备牌结算不传显式目标，targetIndices 为空，必须按使用者自己作为唯一目标处理
    const equipS = build(['xuncai_zu', 'guojia', 'huatuo'], ['caocao', 'sunquan', 'zhenji'], 1233)
    const equipXc = equipS.generals[3]
    equipS.turnSerial = 233
    equipS.roundSerial = 9
    equipS.activeGeneralIndex = 3
    equipS.turnPhase = TurnPhase.ACTION
    equipS.pendingResponseQueue = []
    equipS.deck = Array.from({ length: 10 }, (_, i) => card('dzq-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    equipXc.hand = [
        card('dzq-eq', 'zhuge_crossbow' as any, CardSuit.DIAMOND, 1, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
        card('dzq-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('dzq-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 6),
        card('dzq-c1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    equipXc.daojieTurn = equipS.turnSerial
    handleUseCard(equipS, HUMAN_PLAYER_ID, { cardId: 'dzq-eq', targetIndices: [] } as any)
    check('点盏：使用花色装备牌时横置自己（装备唯一目标为使用者）',
        equipXc.chained === true && equipXc.equip.weapon?.id === 'dzq-eq',
        `${equipXc.chained}/${equipXc.equip.weapon?.id}`)
    check('点盏：花色装备牌重铸同花色手牌并额外摸一张',
        equipXc.hand.length === 4
        && !equipXc.hand.some((c: any) => c.suit === CardSuit.DIAMOND)
        && equipS.discard.filter((c: any) => c.id === 'dzq-d1' || c.id === 'dzq-d2').length === 2,
        `${equipXc.hand.length}/${equipXc.hand.map((c: any) => c.suit)}`)

    // 点盏：无中生有的目标是使用者自己，未传显式 targetIndices 时也应横置自己
    const wzS = build(['xuncai_zu', 'guojia', 'huatuo'], ['caocao', 'sunquan', 'zhenji'], 1234)
    const wzXc = wzS.generals[3]
    wzS.turnSerial = 234
    wzS.roundSerial = 10
    wzS.activeGeneralIndex = 3
    wzS.turnPhase = TurnPhase.ACTION
    wzS.pendingResponseQueue = []
    wzS.deck = Array.from({ length: 10 }, (_, i) => card('dzw-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    wzXc.hand = [
        card('dzw-nt', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('dzw-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('dzw-c1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    wzXc.daojieTurn = wzS.turnSerial
    handleUseCard(wzS, HUMAN_PLAYER_ID, { cardId: 'dzw-nt', targetIndices: [] } as any)
    negateWindowTimeout(wzS)
    check('点盏：使用无中生有时横置自己（目标为使用者）',
        wzXc.chained === true
        && !wzXc.hand.some((c: any) => c.suit === CardSuit.DIAMOND)
        && wzS.discard.some((c: any) => c.id === 'dzw-d1'),
        `${wzXc.chained}/${wzXc.hand.length}/${wzXc.hand.map((c: any) => c.suit)}`)

    // 点盏：闪的目标是杀、无懈可击的目标是上一张锦囊牌，都不是角色，不能误横置使用者
    const bwS = build(['xuncai_zu', 'guojia', 'huatuo'], ['caocao', 'sunquan', 'zhenji'], 1235)
    const bwXc = bwS.generals[3]
    bwS.turnSerial = 235
    bwS.roundSerial = 11
    bwS.activeGeneralIndex = 3
    bwS.turnPhase = TurnPhase.ACTION
    bwS.pendingResponseQueue = []
    bwS.deck = Array.from({ length: 10 }, (_, i) => card('dzb-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    bwXc.hand = [card('dzb-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    bwXc.daojieTurn = bwS.turnSerial
    runResponseCardUseHooks(bwS, bwXc, card('dzb-sh', BasicCardName.DODGE, CardSuit.DIAMOND, 6))
    check('点盏：使用【闪】（目标为【杀】）不横置自己',
        bwXc.chained !== true && !bwS.generals.some((g: any) => g.chained),
        `${bwXc.chained}/${bwXc.hand.length}`)
    const bw2S = build(['xuncai_zu', 'guojia', 'huatuo'], ['caocao', 'sunquan', 'zhenji'], 1236)
    const bw2Xc = bw2S.generals[3]
    bw2S.turnSerial = 236
    bw2S.roundSerial = 12
    bw2S.activeGeneralIndex = 3
    bw2S.turnPhase = TurnPhase.ACTION
    bw2S.pendingResponseQueue = []
    bw2S.deck = Array.from({ length: 10 }, (_, i) => card('dzb2-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    bw2Xc.hand = [card('dzb2-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    bw2Xc.daojieTurn = bw2S.turnSerial
    runResponseCardUseHooks(bw2S, bw2Xc, card('dzb2-wx', TrickCardName.NEGATE, CardSuit.DIAMOND, 6, CardCategory.TRICK, { trickType: 'instant' }))
    check('点盏：使用【无懈可击】（目标为上一张锦囊牌）不横置自己',
        bw2Xc.chained !== true && !bw2S.generals.some((g: any) => g.chained),
        `${bw2Xc.chained}/${bw2Xc.hand.length}`)

    // 点盏：南蛮入侵按实际展开的目标判定唯一目标（残局只剩一名其他角色）
    const nmS = build(['xuncai_zu', 'guojia', 'huatuo'], ['caocao', 'sunquan', 'zhenji'], 1237)
    const nmXc = nmS.generals[3]
    nmS.turnSerial = 237
    nmS.roundSerial = 13
    nmS.activeGeneralIndex = 3
    nmS.turnPhase = TurnPhase.ACTION
    nmS.pendingResponseQueue = []
    for (const i of [1, 2, 4, 5]) {
        nmS.generals[i].alive = false
        nmS.generals[i].hp = 0
    }
    nmS.deck = Array.from({ length: 10 }, (_, i) => card('dnm-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    nmXc.hand = [
        card('dnm-1', TrickCardName.BARBARIANS, CardSuit.DIAMOND, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('dnm-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('dnm-c1', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    nmXc.daojieTurn = nmS.turnSerial
    handleUseCard(nmS, HUMAN_PLAYER_ID, { cardId: 'dnm-1', targetIndices: [] } as any)
    check('点盏：南蛮入侵只剩一名其他角色时视为唯一目标并横置',
        nmS.generals[0].chained === true && nmXc.chained !== true
        && !nmXc.hand.some((c: any) => c.suit === CardSuit.DIAMOND),
        `${nmS.generals[0].chained}/${nmXc.chained}/${nmXc.hand.map((c: any) => c.suit)}`)

    // 多目标南蛮入侵没有唯一目标：不横置任何角色
    const nm2S = build(['xuncai_zu', 'guojia', 'huatuo'], ['caocao', 'sunquan', 'zhenji'], 1238)
    const nm2Xc = nm2S.generals[3]
    nm2S.turnSerial = 238
    nm2S.roundSerial = 14
    nm2S.activeGeneralIndex = 3
    nm2S.turnPhase = TurnPhase.ACTION
    nm2S.pendingResponseQueue = []
    nm2S.deck = Array.from({ length: 10 }, (_, i) => card('dnm2-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    nm2Xc.hand = [
        card('dnm2-1', TrickCardName.BARBARIANS, CardSuit.DIAMOND, 7, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    nm2Xc.daojieTurn = nm2S.turnSerial
    handleUseCard(nm2S, HUMAN_PLAYER_ID, { cardId: 'dnm2-1', targetIndices: [] } as any)
    check('点盏：多目标南蛮入侵不视为唯一目标',
        !nm2S.generals.some((g: any) => g.chained),
        `${nm2S.generals.map((g: any) => !!g.chained)}`)
}

// 抚循：目标本阶段还因其他方式换过牌（最终张数碰巧相同），不能转化基本牌
{
    const s = build(['wanghun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 922)
    const wh = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 62
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('fxd2' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wh.hand = [
        card('fx21', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('fx22', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    wh.phaseStartHandCount = 2
    target.hand = [
        card('fxt21', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('fxt22', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('fxt23', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('fxt24', BasicCardName.WINE, CardSuit.SPADE, 10),
    ]
    target.phaseStartHandCount = 4
    // 阶段开始时是 fxt25（已被用掉），fxt24 是之后从别处得来的
    target.phaseStartHandIds = ['fxt21', 'fxt22', 'fxt23', 'fxt25']
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wanghun_zu_fuxun' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuxun_gain' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('抚循：目标本阶段还因其他方式换过牌时不提供转化',
        wh.hand.length === 3 && target.hand.length === 3
        && !findPending(s, 'wanghun_zu_fuxun_convert'),
        `${wh.hand.length}/${target.hand.length}/${queue(s)}`)
}
// 铸币（刘巴）：方块牌因弃置进弃牌堆后改为人工确认，确认才把【无中生有】置于牌堆顶
{
    const s = build(['liuba', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 923)
    const lb = s.generals.find((g: any) => g.generalId === 'liuba')!
    lb.playerId = 'me'
    const wz = card('lb-wz', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })
    s.discard.push(wz)
    const topBefore = s.deck[0]?.id
    maybeLiubaZhubi(s, [card('lb-dm', BasicCardName.DODGE, CardSuit.DIAMOND, 3)])
    const pend = findPending(s, 'liuba_zhubi')
    check('铸币：方块牌弃置后弹出是否发动确认', !!pend)
    handleRespond(s, 'me', { action: 'confirm' } as any)
    check('铸币：确认后把【无中生有】置于牌堆顶', s.deck[0]?.id === 'lb-wz' && topBefore !== 'lb-wz',
        `${s.deck[0]?.id}/${topBefore}`)
    // 放弃则牌堆顶不变
    const topBefore2 = s.deck[0]?.id
    const wz2 = card('lb-wz2', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' })
    s.discard.push(wz2)
    maybeLiubaZhubi(s, [card('lb-dm2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)])
    handleRespond(s, 'me', { action: 'decline' } as any)
    check('铸币：放弃后不改变牌堆顶', s.deck[0]?.id === topBefore2, `${s.deck[0]?.id}/${topBefore2}`)
}
finishChecks('检查')
