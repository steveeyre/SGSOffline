/**
 * 技能实现：神吕布（狂暴 / 无谋 / 无前 / 神愤，☆无双为无前授予的衍生技）与郝昭「整备」。
 *
 * 断言目标：每条技能至少有一条「修复前会失败」的行为断言，而不是只查文本。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-lvbu-shen.ts
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { card, check, finishChecks, buildMatch as build, findPending, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { getGeneralById } from '../../src/engine/generals'
import { borrowSwordPairOk, cardUseInfo } from '../../src/engine/legal-actions'
import { slashQuota, wushuangHolderCount } from '../../src/engine/game-actions/base'
import { generalHasSkill } from '../../src/engine/skill-state'
import { respondSkillPickCard } from '../../src/engine/ai-respond-targets'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { triggerZhugeliangSpGameStart } from '../../src/engine/game-actions/setup'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'

console.log('[神吕布]')

{
    const def = getGeneralById('lvbu_shen')
    check('神吕布登记为 5 血群雄', !!def && def.maxHp === 5 && def.kingdom === 'qun',
        def && `${def.maxHp}/${def.kingdom}`)
    check('神吕布原生技能为狂暴/无谋/无前/神愤',
        !!def && ['shenlvbu_kuangbao', 'lvbu_shen_wumou', 'lvbu_shen_wuqian',
            'lvbu_shen_shenfen'].every((id) => def.skills.some((s) => s.id === id)),
        def?.skills.map((s) => s.id))
    check('☆无双是衍生技：只登记在 grantedSkills，不在原生技能里',
        !!def && def.skills.every((s) => s.id !== 'lvbu_wushuang')
            && (def.grantedSkills ?? []).some((s) => s.id === 'lvbu_wushuang'),
        (def?.grantedSkills ?? []).map((s) => s.id))
}

{
    // 狂暴：游戏开始时 +2 枚“暴怒”
    const s = build(['lvbu_shen', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const lvbu = s.generals[3]
    triggerZhugeliangSpGameStart(s)
    check('狂暴：开局获得 2 枚“暴怒”', lvbu.fanxinBaoNu === 2, lvbu.fanxinBaoNu)
    triggerZhugeliangSpGameStart(s)
    check('狂暴：开局只发一次', lvbu.fanxinBaoNu === 2, lvbu.fanxinBaoNu)
}

{
    // 无前：移去 2 枚标记，目标防具失效，杀次数 +X；无谋把锦囊变成杀
    const s = build(['lvbu_shen', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const lvbu = s.generals[3]
    const target = s.generals[0]
    target.equip.armor = card('wq-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: 'armor' })
    lvbu.fanxinBaoNu = 4
    s.deck = []
    check('无前发动前：目标防具有效', target.wuqianArmorIndex === undefined)

    const wq = handleUseSkill(s, lvbu.playerId, { skillId: 'lvbu_shen_wuqian', targetIndices: [0] } as any)
    check('无前可以正常结算', wq === undefined, wq)
    check('无前：移去 2 枚“暴怒”', lvbu.fanxinBaoNu === 2, lvbu.fanxinBaoNu)
    check('无前：目标防具失效',
        target.wuqianArmorIndex === 0 && target.wuqianArmorBy === 3,
        `${target.wuqianArmorIndex}/${target.wuqianArmorBy}`)
    check('无前：获得衍生技☆无双',
        generalHasSkill(lvbu, 'lvbu_wushuang') && lvbu.wuqianWushuang === true,
        `${generalHasSkill(lvbu, 'lvbu_wushuang')}/${lvbu.wuqianWushuang}`)
    // 失效持续到「下次使用伤害类卡牌未造成伤害」，换回合不会自己恢复
    s.turnSerial = (s.turnSerial ?? 0) + 1
    check('无前：防具失效跨回合持续', target.wuqianArmorIndex === 0, target.wuqianArmorIndex)
    check('无前②：杀次数 + 拥有无双的角色数',
        slashQuota(s, lvbu) === 1 + wushuangHolderCount(s), slashQuota(s, lvbu))

    // 无谋：普通锦囊只能当【杀】使用
    const draw = card('wm-draw', 'draw_two', CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' })
    lvbu.hand = [draw]
    s.attackUsedThisTurn = 0
    const info = cardUseInfo(s, lvbu.playerId, draw.id)
    check('无谋：普通锦囊按【杀】给出目标', info.usable && info.targets.length > 0, info)
    const used = handleUseCard(s, lvbu.playerId, { cardId: draw.id, targetIndices: [2] } as any)
    check('无谋：锦囊当【杀】使用成功', used === undefined, used)
    check('无谋：进入【闪】响应',
        s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE
            && (p.context as any)?.attackerGeneralIndex === 3), queue(s))

    // 目标出【闪】：此伤害牌未造成伤害 → 无前的防具失效与☆无双同时结束。
    // 无前期间神吕布有☆无双，一张【闪】不够，需连出两张。
    const zhenji = s.generals[2]
    zhenji.hand = [
        card('wm-dodge1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('wm-dodge2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    const dodge1 = handleRespond(s, zhenji.playerId, { cardId: 'wm-dodge1' } as any)
    check('☆无双：第一张【闪】不足以抵消', dodge1 === undefined
        && s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE), `${JSON.stringify(dodge1)} ${queue(s)}`)
    const dodge2 = handleRespond(s, zhenji.playerId, { cardId: 'wm-dodge2' } as any)
    check('无前：目标可以出两张【闪】抵消', dodge2 === undefined, JSON.stringify(dodge2))
    check('无前：伤害牌未造成伤害后失去☆无双',
        !generalHasSkill(lvbu, 'lvbu_wushuang') && lvbu.wuqianWushuang !== true,
        `${generalHasSkill(lvbu, 'lvbu_wushuang')}/${lvbu.wuqianWushuang} queue=${JSON.stringify(queue(s))}`)
    check('无前：伤害牌未造成伤害后防具恢复',
        target.wuqianArmorIndex === undefined && target.wuqianArmorBy === undefined,
        `${target.wuqianArmorIndex}/${target.wuqianArmorBy}`)
}

{
    // 无谋：借刀杀人当【杀】用，目标数应等于原锦囊的 2 个。
    // 修复前 handleSlashUse 按【杀】默认上限（1 个）判定，必然返回「需要指定一个目标」，
    // 自对弈里表现为 AI 报价被拒（seed 3005）。
    const s = build(['lvbu_shen', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const lvbu = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    s.generals[0].equip.weapon = card('wm-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: 'weapon', attackRange: 1 })
    // 两个目标分别在座次 0/1，距离 3/2：给神吕布一把麒麟弓才能都够得着
    lvbu.equip.weapon = card('wm-kylin', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: 'weapon', attackRange: 5 })
    const borrow = card('wm-borrow', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 7,
        CardCategory.TRICK, { trickType: 'instant' })
    lvbu.hand = [borrow]
    const used = handleUseCard(s, lvbu.playerId, { cardId: 'wm-borrow', targetIndices: [0, 1] } as any)
    check('无谋：借刀杀人当【杀】用可指定两个目标', used === undefined, used)
    check('无谋：两个目标各自进入【闪】响应',
        s.pendingResponseQueue.filter((p) => p.type === ResponseType.DODGE).length === 2, queue(s))

    // 借刀→杀 的报价口径：两名目标都要落在【杀】的距离内；「被杀者在持刀者范围内」不再相关。
    // 修复前这里对神吕布返回 true，AI 会报价一个引擎必然拒绝的组合（seed 3005）。
    const s2 = build(['lvbu_shen', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const lvbu2 = s2.generals[3]
    s2.generals[0].equip.weapon = card('wm-w2', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: 'weapon', attackRange: 1 })
    const borrow2 = card('wm-borrow2', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 7,
        CardCategory.TRICK, { trickType: 'instant' })
    check('无谋：够不着持刀者时借刀不能报价',
        borrowSwordPairOk(s2, lvbu2, borrow2, 0, 1) === false,
        borrowSwordPairOk(s2, lvbu2, borrow2, 0, 1))
    lvbu2.equip.weapon = card('wm-kylin2', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: 'weapon', attackRange: 5 })
    check('无谋：够得着时借刀的两个目标都可报价',
        borrowSwordPairOk(s2, lvbu2, borrow2, 0, 1) === true,
        borrowSwordPairOk(s2, lvbu2, borrow2, 0, 1))
}

{
    // 无谋限定的是「使用/打出」，重铸不算使用：铁索连环重铸不该被转成【杀】。
    // 修复前会带着空目标撞进 handleSlashUse，报「【杀】需要指定一个目标」（自对弈 seed 3002）。
    const s = build(['lvbu_shen', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const lvbu = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    s.deck = [card('wm-deck1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    lvbu.hand = [card('wm-chain', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 10,
        CardCategory.TRICK, { trickType: 'instant' })]
    const recast = handleUseCard(s, lvbu.playerId,
        { cardId: 'wm-chain', targetIndices: [], extra: { recast: true } } as any)
    check('无谋：铁索连环重铸不受无谋拦截', recast === undefined, recast)
    check('无谋：重铸后摸到牌且不进入【闪】响应',
        lvbu.hand.length === 1 && s.pendingResponseQueue.length === 0,
        `${lvbu.hand.length}/${queue(s)}`)
}

{
    // 神愤：6 枚标记换群体伤害 + 弃装备 + 弃 4 张手牌 + 翻面
    const s = build(['lvbu_shen', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const lvbu = s.generals[3]
    const victims = [s.generals[0], s.generals[1], s.generals[2]]
    for (const [i, v] of victims.entries()) {
        v.hp = 4
        v.maxHp = 4
        v.hand = Array.from({ length: 6 }, (_, k) => card(`sf-${i}-${k}`, BasicCardName.DODGE, CardSuit.HEART, (k % 9) + 1))
        v.equip.armor = card(`sf-a-${i}`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: 'armor' })
    }
    lvbu.fanxinBaoNu = 6
    s.deck = []
    const sf = handleUseSkill(s, lvbu.playerId, { skillId: 'lvbu_shen_shenfen' } as any)
    check('神愤可以正常结算', sf === undefined, sf)
    // 神愤的伤害也算吕布造成，狂暴②每点各回 1 枚：移 6 之后按全场对手数回满
    check('神愤：移去 6 枚“暴怒”', lvbu.fanxinBaoNu === s.generals.length - 1, lvbu.fanxinBaoNu)
    check('神愤：对所有其他角色造成 1 点伤害',
        victims.every((v) => v.hp === 3), victims.map((v) => v.hp))
    check('神愤：弃置装备区里的所有牌', victims.every((v) => !v.equip.armor))
    const sfPick = findPending(s, 'lvbu_shen_shenfen')
    check('神愤：手牌由受害者自行选择（引擎不再代选）',
        !!sfPick && sfPick.type === ResponseType.SKILL_PICK_CARD
            && (sfPick.context as any).count === 4,
        `${sfPick?.type}/${(sfPick?.context as any)?.count}`)
    check('神愤：先询问第一个受害者', sfPick?.targetGeneralIndex === 0, sfPick?.targetGeneralIndex)
    const sfAiPayload: any = {}
    respondSkillPickCard(s, victims[0].playerId, sfPick?.context ?? {}, 0, sfAiPayload)
    check('神愤：AI 会选满 4 张（不是只选 1 张）',
        (sfAiPayload.cardIds ?? []).length === 4, JSON.stringify(sfAiPayload))
    for (const [i, v] of victims.entries()) {
        const ids = v.hand.slice(0, 4).map((c) => c.id)
        const res = handleRespond(s, v.playerId, { cardIds: ids } as any)
        check(`神愤：第${i + 1}个受害者选牌弃置`, res === undefined, JSON.stringify(res))
    }
    check('神愤：弃置至多 4 张手牌', victims.every((v) => v.hand.length === 2),
        victims.map((v) => v.hand.length))
    check('神愤：发动者翻面', lvbu.flipped === true, lvbu.flipped)
    check('神愤：同阶段不能再次发动',
        handleUseSkill(s, lvbu.playerId, { skillId: 'lvbu_shen_shenfen' } as any) !== undefined)
}

console.log('[整备]')

{
    // 郝昭自己的结束阶段：已受伤时弃两张牌回复 1 点
    const s = build(['haozhao', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const haozhao = s.generals[3]
    haozhao.hp = 2
    haozhao.maxHp = 4
    haozhao.hand = [
        card('zb1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zb2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zb3', 'draw_two', CardSuit.HEART, 8, CardCategory.TRICK),
    ]
    runEndPhaseSkills(s, haozhao)
    const pending = findPending(s, 'haozhao_zhengbei')
    check('整备：结束阶段开始时询问', !!pending, queue(s))
    check('整备：受伤时提供弃两张回血选项',
        !!pending && ((pending.context as any).options as any[]).some((o) => o.action === 'discard'))
    check('整备：询问对象是郝昭', pending?.targetGeneralIndex === 3, pending?.targetGeneralIndex)
    // 同一结束阶段还可能压着【镇骨】的询问；这里只验证【整备】的结算，先把镇骨摘掉。
    s.pendingResponseQueue = s.pendingResponseQueue.filter((p) => pendingCtx(p).skillId !== 'haozhao_zhengu')
    handleRespond(s, haozhao.playerId, { action: 'discard' } as any)
    const zbPick = findPending(s, 'haozhao_zhengbei')
    check('整备：弃哪两张由郝昭自己选（引擎不再代选）',
        !!zbPick && zbPick.type === ResponseType.SKILL_PICK_CARD
            && (zbPick.context as any).count === 2,
        `${zbPick?.type}/${(zbPick?.context as any)?.count}`)
    const zbAiPayload: any = {}
    respondSkillPickCard(s, haozhao.playerId, zbPick?.context ?? {}, 3, zbAiPayload)
    check('整备：AI 会选满两张', (zbAiPayload.cardIds ?? []).length === 2, JSON.stringify(zbAiPayload))
    const zbRes = handleRespond(s, haozhao.playerId,
        { cardIds: ['zb1', 'zb3'] } as any)
    check('整备：选牌结算成功', zbRes === undefined, JSON.stringify(zbRes))
    check('整备：弃置两张手牌', haozhao.hand.length === 1, haozhao.hand.length)
    check('整备：已受伤回复 1 点体力', haozhao.hp === 3, haozhao.hp)
}

{
    // 镇骨角色的结束阶段：由郝昭选择整备
    const s = build(['haozhao', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const haozhao = s.generals[3]
    const other = s.generals[0]
    haozhao.hand = [
        card('zb4', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zb5', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    other.zhenguBy = 3
    runEndPhaseSkills(s, other)
    const pending = findPending(s, 'haozhao_zhengbei')
    check('整备：镇骨角色结束阶段也会询问', !!pending, queue(s))
    check('整备：由郝昭选择', pending?.targetGeneralIndex === 3, pending?.targetGeneralIndex)
}

finishChecks('神吕布 / 郝昭检查')
