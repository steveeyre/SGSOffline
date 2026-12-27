/**
 * 技能选目标 / 选牌的 AI 取值（`respondChooseTarget`、`respondSkillPickCard`）：按技能 id 分节，每个技能自己挑目标与牌。
 */
import {
    BasicCardName,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    ResponseType,
    SeatRole,
    TrickCardName,
} from 'sgsoffline-shared'
import type { Card, Faction, GameState, GeneralInstance, PendingResponse } from 'sgsoffline-shared'
import { controlsGeneral, getAttackRange, getHandLimit } from './game-state'
import { getGeneralById } from './generals'
import { isLordRole } from './lord-role'
import { isWeak } from './ai-policy'
import { buildKeepContext, keepValue, payCostList } from './ai-keep-context'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { currentPhaseKey, currentRound, getCentralCards, getDiscardPileCards, xianzhenIgnoresArmor } from './game-actions/base'
import { cardNameLength } from './card-name-length'
import { isPeachCard as isPeachPindian } from './card-utils'
import {
    canWeijing,
    fendiDodgeLimit,
    holdsLastHandForAoe,
    hongyuanDrawWorth,
    hongyuanPicks,
    pickDodge,
    pickSlash,
    pickYiliePair,
    pickZhenshanPartner,
    planPeachSave,
    takeAoeDamageByChoice,
} from './ai-respond-helpers'
import type { GeneralView } from './ai-respond-helpers'
import { pickSkillOption } from './ai-skill-option'
import { dodgeHoldValue, teamView } from './ai-forecast'
import { EQUIP_SLOTS, firstFilledSlot, firstHandEquipCard, otherAliveIndex, pickHarvestCard, pickYijiReceiverByNeed, rankEnemies } from './ai-respond-helpers'
import { stealSlotOf } from './ai-sim'
import { planGuanxing } from './ai-guanxing'
import { randomInt } from './rng'
import { isBlackCard, isSlashCard } from './card-utils'
import { damageBackfire, lossBenefit } from './ai-synergy'
import { experimentOn, noteExperiment } from './ai-variant'
import { rememberDeckTop } from './ai-memory'
import { kongchengGiftBlocked, pickAnranTargets, pickBolongTarget, pickDinganPartner, pickDunjiTarget, pickFuningPlan, pickFushenTarget, pickFuxunPlan, pickGaobianTarget, pickLieshiTarget, pickQingjueReceiver, pickSankuangTarget, pickYijiReceiver } from './general-playbook'
import { stealableEquipSlots } from './general-playbook'
import { EquipSlot } from 'sgsoffline-shared'
import type { PendingContext } from './pending-context'
import { equippedCards, isDodge, isEnemy, isPeach, isSlash, lowestValueCards, equipCardValue, zhimengTarget } from './ai-respond-branches'
import { JUEZHI_MIN_GAIN, planJuezhi, xiangfuItemOf, xiangfuItemWanted, xiangfuItemUsable } from './ai-quote-rules'

export { respondSkillPickCard } from './ai-respond-skill-pick'

/** 技能选目标（SKILL_CHOOSE_TARGET）：按 skillId 挑目标/目标组，写入 payload */
export function respondChooseTarget(
    state: GameState,
    playerId: string,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
): void {
    const skillId = ctx.skillId as string
    const candidates = (ctx.candidateIndices as number[]) ?? []
    // 隽谋·阳（谋陆逊）：把一张手牌当火【杀】使用，优先打敌方低血量角色
    if (skillId === 'luxun_mou_junmou_target') {
        const pool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g!, playerId))
        const pick = (foes.length > 0 ? foes : pool)
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) payload.targetIndex = pick.i
        return
    }
    // 先谋·阴（SP郭嘉）：观看并弃置敌方手牌，优先手牌数更多的敌人
    if (skillId === 'guojia_sp_xianmou_yin_target') {
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const foes = pool.filter(({ g }) => isEnemy(state, g!, playerId))
        const pick = [...foes].sort((a, b) => b.g.hand.length - a.g.hand.length
            || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 横槊（曹操 / 界曹操）：优先对敌方魏势力角色出杀
    if (skillId === 'caocao_hengshuo_target') {
        const pool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g!, playerId))
        const pick = (foes.length > 0 ? foes : pool)
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 血途（杨奉）：按当前形态选择最合适的目标
    if (skillId === 'yangfeng_xuetu_target') {
        const xtPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const xtAllies = xtPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const xtFoes = xtPool.filter(({ g }) => isEnemy(state, g, playerId))
        const xtMode = String(ctx.yangfeng_xuetu_mode ?? '')
        let xtPick: { i: number; g: GeneralInstance } | undefined
        if (xtMode === 'heal') {
            const wounded = xtAllies.filter(({ g }) => g.hp < g.maxHp)
            xtPick = (wounded.length > 0 ? wounded : xtAllies.length > 0 ? xtAllies : xtPool)
                .sort((a, b) => (a.g.hp / Math.max(1, a.g.maxHp)) - (b.g.hp / Math.max(1, b.g.maxHp)) || a.i - b.i)[0]
        } else if (xtMode === 'draw') {
            xtPick = (xtAllies.length > 0 ? xtAllies : xtPool)
                .sort((a, b) => a.g.hand.length - b.g.hand.length || (a.i === targetIndex ? -1 : 0) - (b.i === targetIndex ? -1 : 0) || a.i - b.i)[0]
        } else if (xtMode === 'fail_yang') {
            const cardCount = (g: GeneralInstance) => g.hand.length + equippedCards(g).length
            const nonSelf = xtPool.filter(({ i }) => i !== targetIndex)
            xtPick = (xtFoes.length > 0 ? xtFoes : nonSelf.length > 0 ? nonSelf : xtPool)
                .sort((a, b) => cardCount(b.g) - cardCount(a.g) || a.i - b.i)[0]
        } else if (xtMode === 'fail_yin') {
            xtPick = (xtFoes.length > 0 ? xtFoes : xtPool)
                .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        } else {
            xtPick = xtPool[0]
        }
        if (xtPick) {
            payload.targetIndex = xtPick.i
            payload.targetIndices = [xtPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 威命（杨奉）：优先记录己方高体力队友，避免其阵亡导致使命失败；没有队友则记录体力最高的其他角色
    if (skillId === 'yangfeng_weiming_target') {
        const wmPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const wmAllies = wmPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const wmPick = (wmAllies.length > 0 ? wmAllies : wmPool)
            .sort((a, b) => b.g.hp - a.g.hp || b.g.maxHp - a.g.maxHp || a.i - b.i)[0]
        if (wmPick) {
            payload.targetIndex = wmPick.i
            payload.targetIndices = [wmPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 乱斗池新增主动技的目标选择
    if (skillId === 'shu_zhangliang_jijun_damage' || skillId === 'wangrong_jizhan_target'
        || skillId === 'xinxianying_caijian_target' || skillId === 'xinxianying_jieji_target'
        || skillId === 'wangling_mibei') {
        const bPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const bFoes = bPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const bPick = (bFoes.length > 0 ? bFoes : bPool)
            .sort((a, b) => (a.g!.hp ?? 0) - (b.g!.hp ?? 0) || a.i - b.i)[0]
        if (bPick) {
            payload.targetIndex = bPick.i
            payload.targetIndices = [bPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 赋颂（王荣）：把技能传给体力上限更大的己方角色
    if (skillId === 'wangrong_fusong_target') {
        const fsPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const fsAlly = fsPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        const fsPick = (fsAlly.length > 0 ? fsAlly : fsPool)
            .sort((a, b) => (b.g!.maxHp ?? 0) - (a.g!.maxHp ?? 0) || a.i - b.i)[0]
        if (fsPick) {
            payload.targetIndex = fsPick.i
            payload.targetIndices = [fsPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 惩凶（张布）：优先牌最多的敌人，没有再退到牌最多的候选。
    if (skillId === 'zhangbu_chengxiong') {
        const cxArea = (g: { hand: unknown[]; equip?: Record<string, unknown> }) =>
            g.hand.length + Object.values(g.equip ?? {}).filter(Boolean).length
        const cxPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const cxFoes = cxPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const cxPick = (cxFoes.length > 0 ? cxFoes : cxPool)
            .sort((a, b) => cxArea(b.g! as never) - cxArea(a.g! as never) || a.i - b.i)[0]
        if (cxPick) {
            payload.targetIndex = cxPick.i
            payload.targetIndices = [cxPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 称象（SP曹冲）：成为他人用牌的目标后要取消哪些目标——先保自己和队友，敌方的目标不替他取消
    if (skillId === 'caochong_shu_chengxiang_targets') {
        const cxPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const cxKeep = cxPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        const cxPick = cxKeep.length > 0 ? cxKeep : cxPool.slice(0, 1)
        payload.targetIndices = cxPick.map(({ i }) => i)
        return
    }
    // 摧坚（张虎）：有【闪】/防具的敌人优先（拿走【闪】与防具后等量回给），同援①后也可挑无【闪】敌人摸两张；没有合适目标就放弃
    if (skillId === 'zhanghu_cuijian_target') {
        const zhPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId))
        const zhVal = (g: { hand: Array<{ name?: unknown; equipSlot?: unknown }>; equip?: Record<string, unknown> }) =>
            g.hand.filter((c) => String(c.name) === String(BasicCardName.DODGE)
                || String(c.equipSlot ?? '') === String(EquipSlot.ARMOR)).length
                + (g.equip?.[EquipSlot.ARMOR] ? 1 : 0)
        const zhBest = zhPool
            .sort((a, b) => zhVal(b.g! as never) - zhVal(a.g! as never) || a.i - b.i)[0]
        const self = state.generals[targetIndex]
        if (zhBest && (zhVal(zhBest.g! as never) > 0 || self?.zhanghuTongyuanTrickDone === true)) {
            payload.targetIndex = zhBest.i
            payload.targetIndices = [zhBest.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 淑慎（甘夫人）：摸两张给手牌最少的队友，回复体力给最残的队友
    if (skillId === 'ganfuren_shushen_target') {
        const ssKind = String(ctx.ganfuren_shushen_kind ?? 'heal') === 'gain' ? 'gain' : 'heal'
        let bestIdx = -1
        let bestScore = -Infinity
        for (const idx of candidates) {
            const g = state.generals[idx]
            if (!g?.alive) continue
            let score = isEnemy(state, g, playerId) ? 0 : 100
            if (ssKind === 'gain') score += (g.maxHp - g.hp) * 30
            else score += Math.max(0, 6 - g.hand.length) * 2
            if (score > bestScore) {
                bestScore = score
                bestIdx = idx
            }
        }
        if (bestIdx >= 0) {
            payload.targetIndex = bestIdx
            payload.targetIndices = [bestIdx]
        } else {
            payload.action = 'decline'
        }
        return
    }
    if (skillId === 'taishici_sp_zhenfeng_damage_target') {
        let bestIdx = -1
        let bestHp = Infinity
        for (const idx of candidates) {
            const g = state.generals[idx]
            if (!g?.alive || !isEnemy(state, g, playerId)) continue
            if (g.hp < bestHp) {
                bestHp = g.hp
                bestIdx = idx
            }
        }
        if (bestIdx >= 0) {
            payload.targetIndex = bestIdx
            payload.targetIndices = [bestIdx]
        } else {
            payload.action = 'decline'
        }
        return
    }    // 定叛（步骘）：挑「装备价值最高、血最低」的敌人——他会二选一，要么丢两张、要么收回装备吃 1 点伤害。
    // 三个口径必须对齐：① 引擎读 `targetIndex`（单数），只写 `targetIndices` 会判「请选择一名角色」；
    // ② 没有敌人时也不能 decline（引擎这条面板没有放弃项，seed 3549 连拒 16 次），退而挑候选里第一个；
    // ③ 候选可能随装备变动缩水，最终仍以 candidates 里的值为准。
    if (skillId === 'buzhi_dingpan_target') {
        const equipValueOf = (g: { equip?: Record<string, unknown> }) =>
            Object.values(g.equip ?? {})
                .reduce<number>((sum, c) => sum + (c ? keepValue(c as never) : 0), 0)
        const dpPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const dpFoes = dpPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const dpPick = (dpFoes.length > 0 ? dpFoes : dpPool)
            .sort((a, b) => (a.g!.hp - b.g!.hp)
                || (equipValueOf(b.g! as never) - equipValueOf(a.g! as never))
                || a.i - b.i)[0]
        if (dpPick) {
            payload.targetIndex = dpPick.i
            payload.targetIndices = [dpPick.i]
        }
        return
    }
    // 破军（徐盛）：挑「装备多、手牌多」的敌人——置上来的牌回合结束要还 X 张，
    // 所以取牌数取满 X 最划算（X = 其体力值），血厚的敌人可取张数更多。
    if (skillId === 'xusheng_pojun_target') {
        const pjPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const pjFoes = pjPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const equipNum = (g: { equip?: Record<string, unknown> }) =>
            Object.values(g.equip ?? {}).filter((c) => !!c).length
        const pjPick = (pjFoes.length > 0 ? pjFoes : pjPool)
            .sort((a, b) => (equipNum(b.g! as never) - equipNum(a.g! as never))
                || (b.g!.hand.length - a.g!.hand.length)
                || (a.i - b.i))[0]
        if (pjPick) {
            payload.targetIndex = pjPick.i
            payload.targetIndices = [pjPick.i]
        }
        return
    }
    // 明伐（曹真）：压残血敌人——体力越低越优先，体力 2 的直接打到濒死
    if (skillId === 'caozhen_mingfa_target') {
        const mfPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hp > 1)
        const mfFoes = mfPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const mfPick = (mfFoes.length > 0 ? mfFoes : mfPool)
            .sort((a, b) => (a.g!.hp - b.g!.hp) || (a.i - b.i))[0]
        if (mfPick) {
            payload.targetIndex = mfPick.i
            payload.targetIndices = [mfPick.i]
        }
        return
    }
    // 镇敌（曹真）：封敌人的出牌——手牌多（还有牌可打）的敌人优先，其次满血的
    if (skillId === 'caozhen_zhendi_target') {
        const zdPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const zdFoes = zdPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const zdPick = (zdFoes.length > 0 ? zdFoes : zdPool)
            .sort((a, b) => (b.g!.hand.length - a.g!.hand.length)
                || (b.g!.hp - a.g!.hp)
                || (a.i - b.i))[0]
        if (zdPick) {
            payload.targetIndex = zdPick.i
            payload.targetIndices = [zdPick.i]
        }
        return
    }
    // 问计（SP刘琦）：目标是敌人、手牌越多越值钱（问计就是抢一张牌）
    if (skillId === 'liuqi_sp_wenji_target') {
        const wjPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const wjFoes = wjPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const wjPick = (wjFoes.length > 0 ? wjFoes : wjPool)
            .sort((a, b) => (b.g!.hand.length - a.g!.hand.length) || (a.i - b.i))[0]
        if (wjPick) {
            payload.targetIndex = wjPick.i
            payload.targetIndices = [wjPick.i]
        }
        return
    }
    // 严教（徐母）：亮出的 4 张等分两组、自己一组、目标一组，所以只给队友，且优先手牌最少的那个。
    if (skillId === 'xumu_yanjiao_target') {
        const yjPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g!, playerId))
            .sort((a, b) => (a.g!.hand.length - b.g!.hand.length) || (a.i - b.i))
        if (yjPool[0]) payload.targetIndices = [yjPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 嚣獚（徐母）：挑衅目标挑「手牌 − 体力」差额最大的敌人——差额越大，他被逼弃牌/出杀的代价越高。
    if (skillId === 'xumu_xiaohuang_target') {
        const xhPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId))
            .sort((a, b) => ((b.g!.hand.length - b.g!.hp) - (a.g!.hand.length - a.g!.hp)) || (a.i - b.i))
        if (xhPool[0]) payload.targetIndices = [xhPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 攒和（费诗）：三次交换后补的那张【杀】——必须打在攻击范围内，否则用牌阶段判「距离太远」整条被拒
    // （seed 3496 的 2 次拒绝就是这里）。范围内按「血最少」挑，取集火目标。
    if (skillId === 'feishi_zanhe_target') {
        const zhSelf = state.generals[targetIndex]
        const zhPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId)
                && !!zhSelf && getAttackRange(zhSelf, g!, state.generals).inRange)
            .sort((a, b) => (a.g!.hp - b.g!.hp) || (a.g!.hand.length - b.g!.hand.length) || (a.i - b.i))
        if (zhPool[0]) payload.targetIndices = [zhPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 营盈（马伦）：调整手牌数后那一刀，同样只打集火目标（血最少），范围外不能选。
    if (skillId === 'malun_yingying_target') {
        const yySelf = state.generals[targetIndex]
        const yyPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId)
                && !!yySelf && getAttackRange(yySelf, g!, state.generals).inRange)
            .sort((a, b) => (a.g!.hp - b.g!.hp) || (a.g!.hand.length - b.g!.hand.length) || (a.i - b.i))
        if (yyPool[0]) payload.targetIndices = [yyPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 捐往（张嶷）：拼点要挑「拼输了也疼」的敌人——血最少的那位，他挨这一刀最划算；
    // 并列时挑手牌多的（他手里的牌点数未必小，拼输概率更高，正好是我们要的）。
    if (skillId === 'zhangni_juanwang_target') {
        const jwPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId))
            .sort((a, b) => (a.g!.hp - b.g!.hp) || (b.g!.hand.length - a.g!.hand.length) || (a.i - b.i))
        if (jwPool[0]) payload.targetIndices = [jwPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 辩眉（马伦）：优先挑敌人——拼点赢了选「摸 1」会把他那张拼点牌扣进弃牌堆，等于顺手拆一张。
    if (skillId === 'malun_bianmei_target') {
        const bmPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const bmFoe = bmPool.find(({ g }) => isEnemy(state, g!, playerId))
        const bmPick = bmFoe ?? bmPool[0]
        if (bmPick) payload.targetIndices = [bmPick.i]
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhongyao_sp_huomo_target') {
        const hmPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId))
            .sort((a, b) => (a.g!.hp - b.g!.hp) || (a.i - b.i))
        if (hmPool[0]) payload.targetIndices = [hmPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 辖命（刘辩）：把一张手牌交给队友——挑最缺牌的队友（手牌最少），绝不交给敌人。
    if (skillId === 'liubian_xiaming_target') {
        const xmPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && !isEnemy(state, g!, playerId) && !kongchengGiftBlocked(state, i))
            .sort((a, b) => (a.g!.hand.length - b.g!.hand.length) || (a.i - b.i))
        if (xmPool[0]) payload.targetIndices = [xmPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 果毅③（SP罗宪）：那 1 点伤害挑敌方血最少的收（候选已排除自己）；没有敌人就不打。
    if (skillId === 'luoxian_sp_guoyi_damage') {
        const gyFoes = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId))
            .sort((a, b) => (a.g!.hp - b.g!.hp) || (a.i - b.i))
        if (gyFoes[0]) payload.targetIndices = [gyFoes[0].i]
        else payload.action = 'decline'
        return
    }
    // 维律（向宠）：装备+回血是给队友的补给，先挑受伤的队友，其次任意队友；绝不送给敌人。
if (skillId === 'xiangchong_weilv_target') {
    const wlPool = candidates.map((i) => ({ i, g: state.generals[i] }))
        .filter(({ i, g }) => !!g?.alive && !isEnemy(state, g!, playerId) && !kongchengGiftBlocked(state, i))
    const wlPick = wlPool.sort((a, b) => (a.g!.maxHp - a.g!.hp) - (b.g!.maxHp - b.g!.hp) || a.i - b.i).pop()
    if (wlPick) payload.targetIndex = wlPick.i
    else payload.action = 'decline'
    return
}
// 辩眉（马伦）：拼点赢家摸牌，所以优先挑敌人；没有敌人候选时再挑队友（团队净赚一张）。
if (skillId === 'malun_bianmei_target') {
    const bmPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
    const bmPick = bmPool.find(({ g }) => isEnemy(state, g!, playerId)) ?? bmPool[0]
    if (bmPick) payload.targetIndex = bmPick.i
    else payload.action = 'decline'
    return
}
// 神君 / 反侧 / 暮锐 / 相赴的杀：目标全都指向敌人，按「血量最低、其次座次」挑。
    // 这几个面板不写分支时会落到通用兜底，碰到「相赴」这种可以选队友的面板就会乱挑。
    if (skillId === 'xunshu_zu_shenjun_target' || skillId === 'changxi_fance_target'
        || skillId === 'zhangyi_murui' || skillId === 'liulanzhi_xiangfu_slash') {
        const skSelf = state.generals[targetIndex]
        const skPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const skFoe = skPool.filter(({ g }) => isEnemy(state, g, playerId))
        // 神君转出来的若是【杀】（`xunshu_zu_shenjun_trick` 为空串），同样受攻击范围约束，否则会被判「距离太远」
        const skNeedRange = skillId === 'xunshu_zu_shenjun_target' && !ctx.xunshu_zu_shenjun_trick
        const skLegal = (pool: typeof skPool) => (skNeedRange
            ? pool.filter(({ g }) => !!skSelf && getAttackRange(skSelf, g, state.generals).inRange)
            : pool)
        const skFoeLegal = skLegal(skFoe)
        const skPick = (skFoeLegal.length > 0
            ? skFoeLegal
            : (skFoe.length > 0 ? skFoe : skLegal(skPool)))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (skPick) payload.targetIndex = skPick.i
        else payload.action = 'decline'
        return
    }
    // 相赴（刘兰芝）：只能选其他男性角色。对方手牌比自己多时是他给我一张（纯赚），
    // 比自己少时是自己给出一张——那种情况只挑队友，绝不把牌递给敌人。
    if (skillId === 'liulanzhi_xiangfu') {
        // 注意：一个玩家操控三名武将，`playerId` 不是唯一的，按 playerId 找会拿到同队的第一名武将
        // （seed 6013 的卡死就是这么来的：报价按真正的行动者算，选目标却按别人的手牌数算，
        //  于是永远挑到一个「换完仍是已用项」的目标，两名相赴持有者把同一张牌来回换到死循环）。
        const xfSelf = state.generals[targetIndex]
        const xfPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const xfSelfHand = xfSelf?.hand.length ?? 0
        const xfUsed = xfSelf && xfSelf.xiangfuTurn === state.turnSerial ? (xfSelf.xiangfuUsed ?? []) : []
        // 和报价同一套判定：先挑「这次能换到一张没用过、且有用的基本牌」的男性，
        // 挑不到才退到「他给我牌」的候选。选错目标会让 1 张牌在两人之间来回换而没有进展。
        const xfWounded = (xfSelf?.hp ?? 0) < (xfSelf?.maxHp ?? 3)
        const xfHasSlash = !!xfSelf?.hand.some((c) => isSlash(c))
        // 敌我按技能持有者自己的阵营判：playerId 可能同队共用或为夹具自定义值，
        // `state.players[playerId]` 查不到时 isEnemy 会把全场都当己方。
        const xfIsEnemy = (g: GeneralInstance): boolean =>
            xfSelf?.faction ? g.faction !== xfSelf.faction : isEnemy(state, g, playerId)
        const xfHasFoe = state.generals.some((g) => g.alive && xfIsEnemy(g))
        // 与报价侧同一顺序：先挑能兑现的项（队友给的酒 > 桃 > 杀 > 给敌人的酒），同档手牌多的优先。
        const xfRank = (g: GeneralInstance, i: number): number => {
            const item = xiangfuItemOf(xfSelfHand - g.hand.length)
            if (!xiangfuItemWanted(item, xfWounded) || xfUsed.includes(item)) return -1
            if (!xiangfuItemUsable(item, xfHasSlash, true, xfHasFoe, xfWounded)) return -1
            if (item === 2) return xfIsEnemy(g) ? 0 : 4
            if (item === 4) return 3
            if (item === 1) return 2
            return 0
        }
        const xfFresh = xfPool
            .map((x) => ({ ...x, rank: xfRank(x.g, x.i) }))
            .filter(({ rank }) => rank >= 0)
        const xfRich = xfPool.filter(({ g }) => g.hand.length > xfSelfHand)
        const xfAlly = xfPool.filter(({ g }) => !xfIsEnemy(g))
        const xfPick = xfFresh.sort((a, b) => b.rank - a.rank || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
            ?? xfRich.sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
            ?? xfAlly.sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
            ?? xfPool[0]
        if (xfPick) payload.targetIndex = xfPick.i
        else payload.action = 'decline'
        return
    }
    // 备战（审配）：给缺牌最多的一名己方角色补牌（含自己），没有己方时退到任意角色
    if (skillId === 'guanhai_xiewan_target' || skillId === 'guanhai_youque_target') {
        // 卸尾 / 诱阙：挑血量最低、手牌最多的敌人
        const ghPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ghFoe = ghPool.filter(({ g }) => isEnemy(state, g, playerId))
        const ghPick = (ghFoe.length > 0 ? ghFoe : ghPool)
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (ghPick) payload.targetIndex = ghPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhangyu_xiangchen_target') {
        // 相谶：选项里挑自己（群 3 体力的技能池自己最清楚），否则挑血量最低的队友
        const selfIdx = state.generals.findIndex(g => g.playerId === playerId)
        if (candidates.includes(selfIdx)) payload.targetIndex = selfIdx
        else {
            const xcPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
            const xcAlly = xcPool.filter(({ g }) => !isEnemy(state, g, playerId))
            const xcPick = (xcAlly.length > 0 ? xcAlly : xcPool).sort((a, b) => a.g.hp - b.g.hp)[0]
            if (xcPick) payload.targetIndex = xcPick.i
            else payload.action = 'decline'
        }
        return
    }
    if (skillId === 'dianwei_mou_kuangzhan_target') {
        // 狂战：优先挑有手牌的敌方角色拼点；没有敌方则任选一个有手牌的角色
        const kzPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const kzFoe = kzPool.filter(({ g }) => isEnemy(state, g, playerId))
        const kzPick = (kzFoe.length > 0 ? kzFoe : kzPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (kzPick) payload.targetIndex = kzPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'luxun_shan_yujin_target') {
        // 诱进：挑血量最低的敌人（赢家视为对其使用【杀】）
        const yjPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const yjFoe = yjPool.filter(({ g }) => isEnemy(state, g, playerId))
        const yjPick = (yjFoe.length > 0 ? yjFoe : yjPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (yjPick) payload.targetIndex = yjPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'xushu_jianyan_target') {
        // 荐言：亮出的牌交出去就是对方的资源，只给己方。优先血量最低（最需要救）的队友，
        // 同血量时主帅优先，再同则按座次——敌人永远不在候选里被选中。
        const jyPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jyAlly = jyPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const jyPick = (jyAlly.length > 0 ? jyAlly : jyPool)
            .sort((a, b) => a.g.hp - b.g.hp
                || Number(isLordRole(b.g.seatRole)) - Number(isLordRole(a.g.seatRole))
                || a.i - b.i)[0]
        if (jyPick) payload.targetIndex = jyPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'buzhi_hongde_target') {
        // 弘德：把牌给手牌最少的队友
        const hdPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const hdAlly = hdPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const hdPick = (hdAlly.length > 0 ? hdAlly : hdPool)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (hdPick) payload.targetIndex = hdPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'buzhi_dingpan_target') {
        // 定叛：优先挑装备多、血量低的敌人（收回装备要挨1点伤害）
        const dpPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const dpFoe = dpPool.filter(({ g }) => isEnemy(state, g, playerId))
        const equipCount = (g: any) => Object.values(g.equip ?? {}).filter((c) => !!c).length
        const dpPick = (dpFoe.length > 0 ? dpFoe : dpPool)
            .sort((a, b) => a.g.hp - b.g.hp || equipCount(b.g) - equipCount(a.g) || a.i - b.i)[0]
        if (dpPick) payload.targetIndex = dpPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'wenyang_sp_fuzhen_target') {
        // 覆阵：无距离、可打至多三名——铺满存活敌人，不足就用自己人凑（顺手摸牌也是收益）
        const wfMax = Math.max(1, (ctx.maxPicks as number) ?? 3)
        const wfPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const wfFoes = wfPool.filter(({ g }) => isEnemy(state, g, playerId))
        const wfPicks = (wfFoes.length > 0 ? wfFoes : wfPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)
            .slice(0, wfMax)
            .map(({ i }) => i)
        if (wfPicks.length > 0) payload.targetIndices = wfPicks
        else payload.action = 'decline'
        return
    }
    if (skillId === 'wenyang_sp_fuzhen_secret') {
        // 覆阵的秘密选择：挑手牌最多（最可能有【闪】）的目标，赌“未受伤”换来第二张雷【杀】
        const wsPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const wsPick = wsPool.sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (wsPick) payload.targetIndex = wsPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'guojia_mou_tiandu_use') {
        // 天妒阳：视为使用的锦囊目标，优先残血敌人
        const tdPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const tdFoe = tdPool.filter(({ g }) => isEnemy(state, g, playerId))
        const tdPick = (tdFoe.length > 0 ? tdFoe : tdPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (tdPick) payload.targetIndex = tdPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhuji_jiezhu_target') {
        // 竭逐：无距离的多目标【杀】，铺满敌人（maxPicks 由弃置数决定）
        const jzMax = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const jzPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jzFoes = jzPool.filter(({ g }) => isEnemy(state, g, playerId))
        const jzPicks = (jzFoes.length > 0 ? jzFoes : jzPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)
            .slice(0, jzMax)
            .map(({ i }) => i)
        if (jzPicks.length > 0) payload.targetIndices = jzPicks
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhuji_jianlv' || skillId === 'zhuji_jianlv_again') {
        // 兼虑：1 点直伤，优先补刀残血敌人
        const jlPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jlFoe = jlPool.filter(({ g }) => isEnemy(state, g, playerId))
        const jlPick = (jlFoe.length > 0 ? jlFoe : jlPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (jlPick) payload.targetIndex = jlPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'shenpei_beizhan_target') {
    const bzPool = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive)
    const bzAllies = bzPool.filter(({ g }) => controlsGeneral(state, playerId, g))
    const bzPick = (bzAllies.length > 0 ? bzAllies : bzPool)
        .sort((a, b) => (Math.min(5, b.g.maxHp) - b.g.hand.length)
            - (Math.min(5, a.g.maxHp) - a.g.hand.length) || a.i - b.i)[0]
    if (bzPick) payload.targetIndex = bzPick.i
    return
}
// 突袭（界张辽）：优先手牌最多的敌人（拿牌价值最高），其次任意持牌角色
if (skillId === 'zhangliao_jie_tuxi_target') {
    const txWant = Math.max(1, (ctx.maxPicks as number) ?? 1)
    const txPool = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive && g.hand.length > 0)
    const txFoes = txPool.filter(({ g }) => isEnemy(state, g, playerId))
    const txList = (txFoes.length > 0 ? txFoes : txPool)
        .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)
        .slice(0, txWant)
    if (txList.length > 0) payload.targetIndices = txList.map(({ i }) => i)
    else payload.action = 'decline'
    return
}
// 放逐（界曹丕 / 潜龙获得）：挑手牌最多的敌人——其要么翻面（跳过回合），要么弃牌失血
    if (skillId === 'caopi_jie_fangzhu') {
        const fzPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const fzFoe = fzPool.filter(({ g }) => isEnemy(state, g, playerId))
        const fzPick = (fzFoe.length > 0 ? fzFoe : fzPool)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (fzPick) payload.targetIndex = fzPick.i
        else payload.action = 'decline'
        return
    }
// 火厄（糜芳）：挑手牌最多的敌人铺火攻，最多四个
    if (skillId === 'mifang_huoe') {
        const huoePicks = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && g.hand.length > 0 && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
            .slice(0, Math.max(1, (ctx.maxPicks as number) ?? 4))
            .map(({ i }) => i)
        if (huoePicks.length > 0) payload.targetIndices = huoePicks
        else payload.action = 'decline'
        return
    }
    // 火厄的分配：展示的牌收进自己手里最稳（点数不足才扣 1 点体力）
    if (skillId === 'mifang_huoe_give') {
        const selfIdx = state.generals.findIndex((g) => g.playerId === playerId)
        if (selfIdx >= 0 && candidates.includes(selfIdx)) payload.targetIndex = selfIdx
        else if (candidates.length > 0) payload.targetIndex = candidates[0]
        else payload.action = 'decline'
        return
    }
    // 纵横（SP蒋干）：挑手牌最多的两名敌人观看，再从手牌最多的一人手里拿牌
    if (skillId === 'jianggan_sp_zongheng') {
        const zgPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const zgFoes = zgPool.filter(({ g }) => isEnemy(state, g, playerId))
        const zgList = (zgFoes.length >= 2 ? zgFoes : zgPool)
            .sort((a, b) => b.g.hand.length - a.g.hand.length).slice(0, 2)
        if (zgList.length === 2) payload.targetIndices = zgList.map(({ i }) => i)
        else payload.action = 'decline'
        return
    }
    if (skillId === 'jianggan_sp_zongheng_gain') {
        const zgPick = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (zgPick) payload.targetIndices = [zgPick.i]
        return
    }
    // 乘变（SP刘备）：挑手牌最多的敌人（决斗更容易赢、拼点牌也更厚）
    if (skillId === 'liubei_sp_chengbian_target') {
        const cbPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const cbFoe = cbPool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const cbPick = cbFoe ?? cbPool[0]
        if (cbPick) payload.targetIndices = [cbPick.i]
        return
    }
    // 犷骜（文钦）：令【杀】对己方目标无效（敌人照常吃伤害）
    if (skillId === 'wenqin_kuangao_invalid') {
        const kgAllies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
            .map(({ i }) => i)
        if (kgAllies.length > 0) payload.targetIndices = kgAllies
        else payload.action = 'decline'
        return
    }
    // 偕举（文钦）：能选几名就选几名，优先敌人（各自的【杀】目标由引擎按体力最低代选）
    if (skillId === 'wenqin_xieju') {
        const xjPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const xjFoes = xjPool.filter(({ g }) => isEnemy(state, g, playerId))
        const xjPicks = (xjFoes.length > 0 ? xjFoes : xjPool).map(({ i }) => i)
        if (xjPicks.length > 0) payload.targetIndices = xjPicks
        return
    }
    // 稽疑（管辂）：继续拼点挑手牌最少的敌人（他手里的牌越少，我越可能赢），
    // 实在没敌人再挑队友；队友有手牌也比直接结束组合要好。
    if (skillId === 'guanlu_jiyi_target') {
        const jyPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const jyFoe = jyPool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        const jyPick = jyFoe ?? jyPool[0]
        if (jyPick) payload.targetIndices = [jyPick.i]
        else payload.action = 'decline'
        return
    }
    // 无胁（卞玥）：换敌人的手牌最值，挑手牌最多的
    if (skillId === 'bianyue_wuxie') {
        const wxPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const wxFoe = wxPool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const wxPick = wxFoe ?? wxPool[0]
        if (wxPick) payload.targetIndices = [wxPick.i]
        else payload.action = 'decline'
        return
    }
    // 诈夺（赵云）：取牌挑手牌最多的敌人，承受【杀】挑最可能没有【闪】的敌人
    if (skillId === 'zhaoyun_zhaduo' || skillId === 'zhaoyun_zhaduo_slash') {
        const zdPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        if (zdPool.length === 0) {
            payload.action = 'decline'
            return
        }
        const zdFoes = zdPool.filter(({ g }) => isEnemy(state, g, playerId))
        const zdList = (zdFoes.length > 0 ? zdFoes : zdPool)
        if (skillId === 'zhaoyun_zhaduo_slash') {
            const zdPick = [...zdList].sort((a, b) => a.g.hand.length - b.g.hand.length
                || a.g.hp - b.g.hp || a.i - b.i)[0]
            payload.targetIndex = zdPick.i
            return
        }
        const zdPicks = [...zdList]
            .sort((a, b) => (a.g.hand.length + equippedCards(a.g).length)
                - (b.g.hand.length + equippedCards(b.g).length))
            .slice(0, 2)
            .map(({ i }) => i)
        if (zdPicks.length === 2) payload.targetIndices = zdPicks
        else payload.action = 'decline'
        return
    }
    // 狭策（SP陈宫）：只对自己用——手里有能靠“额外结算两次”翻倍的牌才发动
    if (skillId === 'chengong_sp_xiace') {
        const xcSelfIdx = state.generals.findIndex((g) => g.playerId === playerId)
        const xcSelf = state.generals[xcSelfIdx]
        const xcBomb = !!xcSelf?.alive && xcSelf.hand.some((c) =>
            isSlashCard(c) || c.name === BasicCardName.PEACH
            || c.name === TrickCardName.DRAW_TWO || c.name === TrickCardName.DUEL
            || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS
            || c.name === TrickCardName.PEACH_GARDEN)
        if (xcBomb && candidates.includes(xcSelfIdx)) payload.targetIndex = xcSelfIdx
        else payload.action = 'decline'
        return
    }
    // 突袭（谋张辽）：目标数由 X 决定，优先手牌最多的敌人
    if (skillId === 'zhangliao_mou_tuxi_target') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        const picks = (foes.length > 0 ? foes : pool).slice(0, max).map(({ i }) => i)
        if (picks.length > 0) payload.targetIndices = picks
        else payload.action = 'decline'
        return
    }
    // 登锋（谋张辽）：选项1 挑装备最多的敌人；选项2 与目标无关，按敌方优先
    if (skillId === 'zhangliao_mou_dengfeng_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        if (String(ctx.zhangliao_mou_dengfeng_mode ?? '') === 'equip') {
            const withEquip = pool
                .filter(({ g }) => isEnemy(state, g, playerId) && equippedCards(g).length > 0)
                .sort((a, b) => equippedCards(b.g).length - equippedCards(a.g).length)
            if (withEquip.length > 0) {
                payload.targetIndex = withEquip[0].i
                return
            }
        }
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = (foes.length > 0 ? foes : pool)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 节钺（谋于禁）：给一名其他角色 1 点护甲——只能给队友。
    // 候选是「所有其他角色」，兜底逻辑有敌人优先选敌人，用在这里等于替对面加防。
    if (skillId === 'yujin_mou_jieyue') {
        const jyMates = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => (a.g.armorPoints ?? 0) - (b.g.armorPoints ?? 0)
                || a.g.hp - b.g.hp || a.i - b.i)
        if (jyMates.length > 0) payload.targetIndex = jyMates[0].i
        else payload.action = 'decline'
        return
    }
    // 凶算（族李傕，限定技）：摸三张 + 可用一张【杀】+ 对一名角色 1 点伤害并**重置其一个限定技**。
    // 「重置」是双向的：落在敌人身上等于把对方的限定技还回去，所以主开关只在
    // 「有还没用过限定技的敌人」（纯赚 1 点伤害）或「有限定技已用完且体力够的队友」时才打开。
    if (skillId === 'lijue_guosi_xiongsuan') {
        const xsPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && i !== targetIndex)
        const xsFoeClean = xsPool
            .filter(({ g }) => isEnemy(state, g, playerId) && g.usedLimitedSkills.length === 0)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)
        const xsMateSpent = xsPool
            .filter(({ g }) => !isEnemy(state, g, playerId)
                && g.usedLimitedSkills.length > 0 && g.hp >= 2)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)
        const xsPick = xsFoeClean[0] ?? xsMateSpent[0]
        if (xsPick) payload.targetIndex = xsPick.i
        else payload.action = 'decline'
        return
    }
    // 凶算的伤害目标：优先「限定技没用过的敌人」（1 点伤害没有副作用），
    // 其次能一击斩杀（hp≤1）的敌人，最后才是「限定技已用完的队友」（重置换他的限定技，但吃 1 点伤害）
    if (skillId === 'lijue_guosi_xiongsuan_damage') {
        const xsPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && i !== targetIndex)
        const xsFoeClean = xsPool
            .filter(({ g }) => isEnemy(state, g, playerId) && g.usedLimitedSkills.length === 0)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)
        const xsFoeKill = xsPool
            .filter(({ g }) => isEnemy(state, g, playerId) && g.hp <= 1)
            .sort((a, b) => a.i - b.i)
        const xsMateSpent = xsPool
            .filter(({ g }) => !isEnemy(state, g, playerId)
                && g.usedLimitedSkills.length > 0 && g.hp >= 2)
            .sort((a, b) => b.g.hp - a.g.hp || a.i - b.i)
        const xsPick = xsFoeClean[0] ?? xsFoeKill[0] ?? xsMateSpent[0]
        if (xsPick) payload.targetIndex = xsPick.i
        else payload.action = 'decline'
        return
    }
    // 凶算附带的这张【杀】：打体力最低的敌人，没有敌人就跳过（不浪费在队友身上）
    if (skillId === 'lijue_guosi_xiongsuan_slash') {
        const xsFoe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && i !== targetIndex && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (xsFoe) payload.targetIndex = xsFoe.i
        else payload.action = 'decline'
        return
    }
    // 追忆（界步练师）：限定技，令一名其他角色摸三张并回 1 点体力——只能给队友。
    // 候选是「所有其他角色」，兜底优先挑敌人，等于把限定技的三张牌送给对面。
    if (skillId === 'bulianshi_zhuiyi') {
        const zyMates = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp)
                || a.g.hand.length - b.g.hand.length || a.i - b.i)
        if (zyMates.length > 0) payload.targetIndex = zyMates[0].i
        else payload.action = 'decline'
        return
    }
    // 恢拓（曹叡）：令一名角色判定，红回血、黑摸牌——只能给自己或队友。
    // 候选是所有存活角色，兜底逻辑优先挑敌人，等于替对面回血或补牌。
    if (skillId === 'caorui_huituo') {
        const htMates = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp) || a.i - b.i)
        if (htMates.length > 0) payload.targetIndex = htMates[0].i
        else payload.action = 'decline'
        return
    }
    // 谦雅（孙乾）：把牌交给一名其他角色——只能给队友，给敌人等于送牌。
    // 优先手牌少、再优先血少的队友（牌给最缺的人）。
    if (skillId === 'sunqian_qianya') {
        const qyMates = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)
        if (qyMates.length > 0) payload.targetIndex = qyMates[0].i
        else payload.action = 'decline'
        return
    }
    // 刚烈（夏侯惇-竞）：红色是1点伤害、黑色是弃一张牌，优先压血少的敌人，其次牌多的敌人
    if (skillId === 'xiahoudun_jing_ganglie') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = (foes.length > 0 ? foes : pool)
            .sort((a, b) => a.g.hp - b.g.hp
                || (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length))[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 眩惑（界法正）：收牌者优先给队友；另一名角色优先敌人
    if (skillId === 'fazheng_jie_xuanhuo') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        if (ctx.fazheng_jie_xuanhuo_stage === 'target') {
            const foe = pool
                .filter(({ g }) => isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp)[0]
            const pick = foe ?? pool[0]
            if (pick) payload.targetIndex = pick.i
            else payload.action = 'decline'
            return
        }
        const mates = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const pick = (mates.length > 0 ? mates : pool)
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 金烬 / 十计：虚拟锦囊的目标与持刀者
    if (skillId === 'xizhicai_mou_jinjin_target' || skillId === 'zhoubuyi_shiji_target') {
        const vtName = String(ctx.xizhicai_mou_jinjin_name ?? ctx.zhoubuyi_shiji_name ?? '')
        if (ctx.multi === true) {
            const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
            const unchained = candidates
                .filter((i) => state.generals[i] && isEnemy(state, state.generals[i], playerId)
                    && !state.generals[i].chained)
            payload.targetIndices = (unchained.length > 0 ? unchained : candidates).slice(0, max)
            if (payload.targetIndices.length === 0) payload.action = 'decline'
            return
        }
        const foes = candidates.filter((i) => state.generals[i] && isEnemy(state, state.generals[i], playerId))
        const pool = foes.length > 0 ? foes : candidates
        if (pool.length === 0) {
            payload.action = 'decline'
            return
        }
        payload.targetIndex = (vtName === TrickCardName.DISMANTLE || vtName === TrickCardName.STEAL)
            ? pool.slice().sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)[0]
            : pool.slice().sort((a, b) => state.generals[a].hp - state.generals[b].hp)[0]
        return
    }
    if (skillId === 'xizhicai_mou_jinjin_holder' || skillId === 'zhoubuyi_shiji_holder') {
        const foes = candidates.filter((i) => state.generals[i] && isEnemy(state, state.generals[i], playerId))
        const pick = (foes.length > 0 ? foes : candidates)[0]
        if (pick !== undefined) payload.targetIndex = pick
        else payload.action = 'decline'
        return
    }
    // 四论（周不疑）：装备交给己方，延时锦囊丢给敌人
    if (skillId === 'zhoubuyi_silun_field') {
        const isEquip = ctx.zhoubuyi_silun_fieldEquip === true
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const pick = isEquip
            ? (pool.filter(({ i, g }) => i === targetIndex && !isEnemy(state, g, playerId))[0]
                ?? pool.filter(({ g }) => !isEnemy(state, g, playerId)).sort((a, b) => a.g.hp - b.g.hp)[0]
                ?? pool[0])
            : (pool.filter(({ g }) => isEnemy(state, g, playerId)).sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                ?? pool[0])
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 金烬归还：自己先拿回技能，其次手牌最少的队友
    if (skillId === 'xizhicai_mou_jinjin_return') {
        const mates = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
        const pick = mates.find(({ i }) => i === targetIndex)
            ?? mates.sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 捷谏（族钟毓）：优先给自己人补牌
    if (skillId === 'zhongyu_zu_jiejian') {
        const jjPick = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => Number(isEnemy(state, a.g, playerId)) - Number(isEnemy(state, b.g, playerId))
                || a.g.hand.length - b.g.hand.length)[0]
        if (jjPick) payload.targetIndex = jjPick.i
        else payload.action = 'decline'
        return
    }
    // 佐军（谋沮授）：自己或手牌最少的队友，给敌方摸三张是纯亏
    if (skillId === 'jushou_mou_zuojun') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
        const pick = pool.find(({ i }) => i === targetIndex)
            ?? pool.sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 诫厉（族钟繇）：看手牌最多的自己人
    if (skillId === 'zhongyao_zu_jieli_target') {
        const jlPick = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (jlPick) payload.targetIndex = jlPick.i
        else payload.action = 'decline'
        return
    }
    // 高视（族杨修）：亮出的牌按常规打法挑目标，优先残血敌人
    if (skillId === 'yangxiu_zu_gaoshi_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foe = pool
            .filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        const pick = foe ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 节钺（谋于禁）：护甲给自己人，优先给已受伤的那个
    if (skillId === 'yujin_mou_jieyue') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
        const pick = pool.sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp)
            || a.g.hp - b.g.hp)[0]
        if (pick) payload.targetIndex = pick.i
        else if (candidates.length > 0) payload.targetIndex = candidates[0]
        else payload.action = 'decline'
        return
    }
    // 承启（族钟繇）：按牌名挑目标
    if (skillId === 'zhongyao_zu_chengqi_target') {
        const cqName = String(ctx.zhongyao_zu_chengqi_name ?? '')
        const cqEnemy = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (cqEnemy) payload.targetIndex = cqEnemy.i
        else if (candidates.length > 0) payload.targetIndex = candidates[0]
        else payload.action = 'decline'
        return
    }
    // 承启②（族钟繇）：牌名字数等于 X 时令一名角色摸一张牌——优先补自己/手牌最少的队友
    if (skillId === 'zhongyao_zu_chengqi_draw') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const pick = pool.find(({ i }) => i === targetIndex)
            ?? pool.filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 观骨·阴（族钟琰）：可观看自己的手牌；自己手牌有值得用的牌就选自己，否则看敌人的手牌
    if (skillId === 'zhongyan_zu_guangu_hand') {
        const self = state.generals[targetIndex]
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const selfGood = !!self && candidates.includes(targetIndex) && self.hand.some(c =>
            isSlash(c) || c.category === CardCategory.TRICK || isPeach(c) || c.name === BasicCardName.WINE)
        if (selfGood) {
            payload.targetIndex = targetIndex
            return
        }
        const foe = pool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const pick = foe ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 极略·放逐（神司马懿）：把摸牌+翻面给自己人只会翻面，手牌极少的队友才值得
    if (skillId === 'simayi_shen_fangzhu') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId) && g !== state.generals[targetIndex])
        const poor = pool
            .filter(({ g }) => g.hand.length <= 1)
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (poor) payload.targetIndex = poor.i
        else payload.action = 'decline'
        return
    }
    // 盟势（谋鲁肃）：给残血队友回血、削满血敌人；X 不小于自身体力时不发动（会把自己打空）
    if (skillId === 'lusu_mou_mengshi') {
        const msSelf = state.generals[targetIndex]
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const ally = pool.filter(({ g }) => !isEnemy(state, g, playerId)).sort((a, b) => a.g.hp - b.g.hp)[0]
        const foe = pool.filter(({ g }) => isEnemy(state, g, playerId)).sort((a, b) => b.g.hp - a.g.hp)[0]
        if (!msSelf || !ally || !foe || ally.i === foe.i) {
            payload.action = 'decline'
            return
        }
        const msX = Math.abs(ally.g.hp - foe.g.hp)
        if (msX <= 0 || msX >= msSelf.hp) {
            payload.action = 'decline'
            return
        }
        payload.targetIndices = [ally.i, foe.i]
        return
    }
    // 率俭（王元姬）：候选已经是“该区域牌数全场最多”的角色，优先压敌方的手牌/装备枢纽
    if (skillId === 'wangyuanji_shuaijian_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const foe = pool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const pick = foe ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 率俭：摸牌给自己（手牌区压缩换来的牌），自己不适合时给最缺牌的队友
    if (skillId === 'wangyuanji_shuaijian_draw') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const pick = pool.find(({ i }) => i === targetIndex)
            ?? pool.filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 率俭：回血给伤得最重的自己人
    if (skillId === 'wangyuanji_shuaijian_heal') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
        const pick = pool.sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp)
            || a.g.hp - b.g.hp)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 散谣（界马谡）：候选已是“体力值最大”的角色，尽量把名额都打给敌人
    if (skillId === 'masu_sanyao_target') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const picks = [...foes, ...pool.filter(({ g }) => !isEnemy(state, g, playerId))]
            .slice(0, max)
            .map(({ i }) => i)
        if (picks.length > 0) payload.targetIndices = picks
        else payload.action = 'decline'
        return
    }
    // 契心②（刘衿刘佩）：【杀】优先压残血敌人
    if (skillId === 'liujinliupei_qixin_target') {        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = (foes.length > 0 ? foes : pool).sort((a, b) => a.g.hp - b.g.hp)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 博名（许靖）：优先自己，再给手牌少的队友补牌（X 上限内）
    if (skillId === 'xujing_boming') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const picks: number[] = []
        if (pool.some(({ i }) => i === targetIndex)) picks.push(targetIndex)
        for (const { i, g } of pool
            .filter(({ i, g }) => i !== targetIndex && !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)) {
            if (picks.length >= max) break
            picks.push(i)
        }
        payload.targetIndices = picks
        if (picks.length === 0) payload.action = 'decline'
        return
    }
    // 赏誉（SP许靖）：标记的【杀】先自己留着（双方便利），否则给手牌最少的队友
    if (skillId === 'xujing_sp_shangyu_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const mate = pool
            .filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => Number(a.i !== targetIndex) - Number(b.i !== targetIndex)
                || a.g.hand.length - b.g.hand.length)[0]
        const pick = mate ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 恶荐（许靖）：给最缺牌的敌人塞黑桃（后续失去会反噬）
    if (skillId === 'xujing_ejian') {
        const picks = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foe = picks.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        const chosen = foe ?? picks[0]
        if (chosen) payload.targetIndex = chosen.i
        else payload.action = 'decline'
        return
    }
    // 兵略（王平）：打最脆的敌人
    if (skillId === 'wangping_binglue') {
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (foe) payload.targetIndex = foe.i
        else payload.action = 'decline'
        return
    }
    // 审时（蒯良蒯越）
    if (skillId === 'kuailiang_shenshi_choose') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        if (ctx.kuailiang_shenshi_yang as boolean) {
            const needy = pool
                .filter(({ g }) => !isEnemy(state, g, playerId) && g.hand.length < 4)
                .sort((a, b) => a.g.hand.length - b.g.hand.length)
            const picks = needy.slice(0, max).map((x) => x.i)
            payload.targetIndices = picks
            if (picks.length === 0) payload.action = 'decline'
            return
        }
        const foes = pool
            .filter(({ g }) => isEnemy(state, g, playerId) && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        payload.targetIndices = foes.slice(0, max).map((x) => x.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    // 知略（星张郃）：视为【杀】打最脆的敌人；移动牌则搬给自己
    if (skillId === 'zhanghe_xing_zhilue_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        if (ctx.zhanghe_xing_zhilue_slash === true) {
            const foe = pool.filter(({ g }) => isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp)[0]
            const chosen = foe ?? pool[0]
            if (chosen) payload.targetIndex = chosen.i
            else payload.action = 'decline'
            return
        }
        const own = pool.find(({ i }) => i === targetIndex)
        const ally = pool.filter(({ g }) => !isEnemy(state, g, playerId))[0]
        const chosen = own ?? ally ?? pool[0]
        if (chosen) payload.targetIndex = chosen.i
        else payload.action = 'decline'
        return
    }
    // 求心（族王沦）/ 抚循转化杀：都指向敌人
    if (skillId === 'wanglun_zu_qiuxin_target' || skillId === 'wanghun_zu_fuxun_slash_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const pick = (pool.filter(({ g }) => isEnemy(state, g, playerId)).length > 0
            ? pool.filter(({ g }) => isEnemy(state, g, playerId))
            : pool).sort((a, b) => a.g.hp - b.g.hp)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 抚循（族王浑）：优先按能凑「手牌相同且仅因此法变化」的转化路线选目标
    if (skillId === 'wanghun_zu_fuxun_target') {
        const mode = ctx.wanghun_zu_fuxun_mode as string
        const plan = pickFuxunPlan(state, targetIndex)
        if (plan && plan.mode === mode && candidates.includes(plan.targetIndex)) {
            payload.targetIndex = plan.targetIndex
            return
        }
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const pick = mode === 'gain'
            ? pool.filter(({ g }) => isEnemy(state, g, playerId))
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            : pool.filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 岸然（族王沈）：多选己方手牌最少者（可含自己），不把牌送给敌人
    if (skillId === 'wangchen_zu_anran_target') {
        const maxPicks = Math.max(1, Number(ctx.maxPicks ?? 1))
        const picks = pickAnranTargets(state, targetIndex, candidates, maxPicks)
        if (picks.length > 0) payload.targetIndices = picks
        else payload.action = 'decline'
        return
    }
    // 告变（族王沈）：受害者选能打到的残血敌人
    if (skillId === 'wangchen_zu_gaobian_target') {
        const pickIdx = pickGaobianTarget(state, targetIndex, candidates)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 驳龙（族王凌）：优先低手牌低血的敌人
    if (skillId === 'wangling_zu_bolong_target') {
        const pickIdx = pickBolongTarget(state, targetIndex, candidates)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 弹雀（族王明山）：优先打残血敌人，没有敌人再退回候选
    if (skillId === 'wangmingshan_zu_dianque_target') {
        const pool = candidates.map(i => ({ i, g: state.generals[i] })).filter(({ g }) => g?.alive)
        const pick = pool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
            ?? pool.filter(({ i }) => i !== targetIndex).sort((a, b) => b.g.hp - a.g.hp || a.i - b.i)[0]
            ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 剩墨（族王明山）：视为【杀】打残血敌人
    if (skillId === 'wangmingshan_zu_shengmo_target') {
        const pool = candidates.map(i => ({ i, g: state.generals[i] })).filter(({ g }) => g?.alive)
        const pick = pool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0] ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 铭戒②（族王允）：为复用的牌选目标，优先残血敌人
    if (skillId === 'wangyun_zu_mingjie_reuse_target') {
        const pool = candidates.map(i => ({ i, g: state.generals[i] })).filter(({ g }) => g?.alive)
        const pick = pool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0] ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 开济（族王昶）：优先选自己让 AI 稳定挑出可用牌；其次队友；最后敌人才是随机弃
    if (skillId === 'wangchang_zu_kaiji_target') {
        const pool = candidates.map(i => ({ i, g: state.generals[i] })).filter(({ g }) => g?.alive)
        const own = pool.find(({ i }) => i === targetIndex)
        const ally = pool.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const pick = own ?? ally ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 开济第二目标：按实际牌型挑合法目标（杀受距离；顺受距离；拆/决斗/火攻找有牌敌人）
    if (skillId === 'wangchang_zu_kaiji_target2') {
        const cardId = String(ctx.wangchang_zu_kaiji_cardId ?? '')
        const card = state.discard.find(c => c.id === cardId)
        const selfInst = state.generals[targetIndex]
        const pool = candidates.map(i => ({ i, g: state.generals[i] })).filter(({ g }) => g?.alive)
        const name = String(card?.name ?? '')
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const candidates2 = (foes.length > 0 ? foes : pool).filter(({ i, g }) => {
            if (!selfInst) return true
            if (!card) return true
            if (isSlashCard(card)) return getAttackRange(selfInst, g, state.generals).inRange && !(g.hand.length === 0 && knowsSkill(g, 'kongcheng'))
            if (name === TrickCardName.STEAL) return getAttackRange(selfInst, g, state.generals).distance <= 1
            if (name === TrickCardName.DISMANTLE) return g.hand.length + Object.values(g.equip).filter(Boolean).length + g.judgeZone.length > 0
            if (name === TrickCardName.FIRE_ATTACK) return g.hand.length > 0
            if (name === TrickCardName.DUEL) return !(g.hand.length === 0 && knowsSkill(g, 'kongcheng'))
            return true
        })
        const pick = (candidates2.length > 0 ? candidates2 : pool).sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 穆荫（族吴班 / 族吴苋共用）：先照顾自己（吴苋按当前上限规划贵相阶段序号；
    // 吴班先补上限再斩钉倾泻），其次给同族队友中手牌多、握着关键牌需要空间的人；
    // 有选择时优先不把目标顶成全场最多，给后续穆荫留成长空间。
    if (skillId === 'wuxian_zu_muyin_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const maxLimit = Math.max(...state.generals.filter(g => g.alive)
            .map(g => getHandLimit(g, state.generals)))
        const self = pool.find(({ i }) => i === targetIndex)
        const allies = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const pick = self ?? [...allies].sort((a, b) => {
            const la = getHandLimit(a.g, state.generals)
            const lb = getHandLimit(b.g, state.generals)
            const topA = la + 1 >= maxLimit ? 1 : 0
            const topB = lb + 1 >= maxLimit ? 1 : 0
            return topA - topB || b.g.hand.length - a.g.hand.length || la - lb || a.i - b.i
        })[0] ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 烈誓（族荀采）：按剩余选项算目标损失——缺对应杀/闪的敌人会被迫吃 1 点火焰伤害，
    // 手里对应牌多的则会被迫弃光；优先能斩杀或损失最大的敌人，而不是简单数杀闪总数。
    if (skillId === 'xuncai_zu_lieshi_target') {
        const remaining = (ctx.xuncai_zu_lieshi_remaining as string[]) ?? []
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const enemyPool = pool.filter(({ g }) => isEnemy(state, g, playerId)).map(({ i }) => i)
        const pickIdx = pickLieshiTarget(state, enemyPool.length > 0 ? enemyPool : pool.map(({ i }) => i), remaining)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 三恇（族荀谌）：选条件多、手牌刚好够交且容易打空的敌人；首次优先能触发卑势者。
    if (skillId === 'xunchen_zu_sankuang_target') {
        const enemyIdx = candidates.filter((i) => {
            const g = state.generals[i]
            return g?.alive && isEnemy(state, g, playerId)
        })
        const pool = enemyIdx.length > 0 ? enemyIdx : candidates.filter((i) => state.generals[i]?.alive)
        const pickIdx = pickSankuangTarget(state, targetIndex, pool)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 定安（族荀彧）：摸牌搭档优先缺牌的队友。
    if (skillId === 'xunyu_zu_dingan') {
        const pickIdx = pickDinganPartner(state, targetIndex, candidates)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 抚宁（族荀彧）：优先交给自己吃同色回血/补牌；否则交给手牌最少的队友。
    if (skillId === 'xunyu_zu_funing_target') {
        const plan = pickFuningPlan(state, targetIndex)
        const planned = plan && candidates.includes(plan.targetIndex) ? plan.targetIndex : null
        const fallback = pickDinganPartner(state, targetIndex, candidates)
        const pickIdx = planned ?? fallback
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 清绝（族荀莳）：把重复花色牌交给缺牌队友（产生萦香牌并让其尽快使用）。
    if (skillId === 'xunshi_zu_qingjue') {
        const pickIdx = pickQingjueReceiver(state, targetIndex, candidates)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 熨身（族荀粲）：优先残血队友；其次自己手少时让队友冰杀自己；否则冰杀敌人。
    if (skillId === 'xuncan_zu_fushen_target') {
        const pickIdx = pickFushenTarget(state, targetIndex, candidates)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 遁迹（族荀灌）：优先本回合已掉血的敌人，使其满足云影「扣减体力 + 失去手牌」两项。
    if (skillId === 'xunguan_zu_dunji') {
        // 不限敌我：按本回合谁扣过血、谁失去过手牌挑，让云影在结束阶段能触发；
        // 敌方仍因阵营分数优先，但满足条件的残血/失牌队友会压过无条件的敌人。
        const pickIdx = pickDunjiTarget(state, targetIndex, candidates)
        if (pickIdx !== null) payload.targetIndex = pickIdx
        else payload.action = 'decline'
        return
    }
    // 驱虎（荀彧）：让拼点对象去打人，优先挑残血的敌人收掉。
    // 候选里没有敌人时不能按候选顺序乱选——候选往往按座位排列，会先选到队友；
    // 优先让伤害落到自己身上（界荀彧还带【节命】卖血收益），自己会被打进濒死时再挑能扛住的队友。
    if (skillId === 'xunyu_quhu_damage') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foe = pool
            .filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        const selfPick = pool.find(({ i }) => i === targetIndex)
        const safeAlly = pool
            .filter(({ i, g }) => i !== targetIndex && g.hp > 1)
            .sort((a, b) => b.g.hp - a.g.hp)[0]
        const pick = foe
            ?? (selfPick && selfPick.g.hp > 1 ? selfPick : safeAlly ?? selfPick ?? pool[0])
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 渐专（谋曹爽）：第1项令敌方弃牌，优先手牌最多的敌人
    if (skillId === 'caoshuang_mou_jianzhuan_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foe = pool
            .filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const pick = foe ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 见机（族王广）：视为使用的【杀】打残血敌人
    if (skillId === 'wangguang_zu_jianji_slash') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foe = pool
            .filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        const pick = foe ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 素俭（邓芝）：逐张交给手牌最少的队友
    if (skillId === 'dengzhi_sujian_give') {
        const eligible = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !kongchengGiftBlocked(state, i))
        const allies = eligible
            .filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)
        const sjPick = allies[0]?.i ?? eligible[0]?.i
        if (sjPick !== undefined) payload.targetIndex = sjPick
        else payload.action = 'decline'
        return
    }
    if (skillId === 'wuyi_shibian_extra') {
        // 识变②：给这张锦囊补一个敌方目标；没有敌人就放弃（不替对面赚）
        const foes = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)
        if (foes.length > 0) payload.targetIndex = foes[0].i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'dongyun_sheyan') {
        // 舍宴：让使用者的同阵营角色也吃到这张锦囊（若是自己人则放弃）
        const casterIdx = ctx.dongyun_sheyan_casterIndex as number | undefined
        const caster = casterIdx === undefined ? undefined : state.generals[casterIdx]
        const casterSide = caster
            ? candidates.filter((idx) => {
                const g = state.generals[idx]
                return g?.alive && g.faction === caster.faction
            })
            : []
        if (casterSide.length > 0) payload.targetIndex = casterSide[0]
        else payload.action = 'decline'
        return
    }
    // 乱斗版扩展（十）
    if (skillId === 'qiaozhou_xingbu_target') {
        const mode = ctx.qiaozhou_xingbu_mode as 'three' | 'two' | 'low'
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const allies = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        if (mode === 'low') {
            if (foes.length > 0) payload.targetIndex = foes[0].i
            else if (pool.length > 0) payload.targetIndex = pool[0].i
            else payload.action = 'decline'
        } else {
            const pick = (allies.length > 0 ? allies : pool)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            if (pick) payload.targetIndex = pick.i
            else payload.action = 'decline'
        }
        return
    }
    // 利驭（界吕布）：由受伤者指定另一名角色；优先选吕布的队友与其决斗
    if (skillId === 'lvbu_jie_liyu_duel') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foesOfMine = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const nonFoes = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const pick = (nonFoes.length > 0 ? nonFoes : foesOfMine)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 乱斗版扩展（九）
    if (skillId === 'chenlin_bifa') {
        const foes = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        if (foes.length > 0) payload.targetIndex = foes[0].i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'lusu_jing_tamo') {
        payload.action = 'decline'
        return
    }
    if (skillId === 'lusu_jing_zhimeng') {
        // 智盟：优先与敌人换牌，把废牌塞过去（见 zhimengTarget）
        const zmPick = zhimengTarget(state, playerId, targetIndex, candidates)
        if (zmPick !== undefined) payload.targetIndex = zmPick
        else payload.action = 'decline'
        return
    }
    if (skillId === 'xizhicai_xianfu') {
        const allies = candidates.filter((i) => state.generals[i]?.alive
            && !isEnemy(state, state.generals[i], playerId) && i !== targetIndex)
        const pickAlly = allies[0] ?? candidates[0]
        if (pickAlly !== undefined) payload.targetIndex = pickAlly
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caochun_shanjia_slash') {
        const foes = candidates.filter((i) => state.generals[i]?.alive
            && isEnemy(state, state.generals[i], playerId))
        if (foes.length > 0) payload.targetIndex = foes[0]
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caiwenji_sp_chenqing') {
        const allies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        if (allies.length > 0) payload.targetIndex = allies[0].i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'baoxin_yimou_give') {
        const allies = candidates.filter((i) => state.generals[i]?.alive
            && !isEnemy(state, state.generals[i], playerId))
        if (allies.length > 0) payload.targetIndex = allies[0]
        else payload.action = 'decline'
        return
    }
    if (skillId === 'xizhicai_chouce_red') {
        const pickRed = candidates.includes(targetIndex) ? targetIndex : candidates[0]
        if (pickRed !== undefined) payload.targetIndex = pickRed
        return
    }
    if (skillId === 'xizhicai_chouce_black') {
        const foes = candidates.filter((i) => state.generals[i]?.alive
            && isEnemy(state, state.generals[i], playerId))
        if (foes.length > 0) payload.targetIndex = foes[0]
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caiwenji_sp_moshi_use') {
        const foes = candidates.filter((i) => state.generals[i]?.alive
            && isEnemy(state, state.generals[i], playerId))
        if (foes.length > 0) payload.targetIndex = foes[0]
        else payload.action = 'decline'
        return
    }
    if (skillId === 'guanqiujian_zhengrong') {
        const enemies = candidates
            .filter((idx) => {
                const g = state.generals[idx]
                return g?.alive && isEnemy(state, g, playerId)
            })
            .sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)
        // 征荣是锁定技，必须选择一名角色；优先敌人，没有敌人时按候选顺位取
        if (enemies.length > 0) payload.targetIndex = enemies[0]
        else if (candidates.length > 0) payload.targetIndex = candidates[0]
        return
    }
    if (skillId === 'guanqiujian_qingce') {
        const enemies = candidates
            .filter((idx) => {
                const g = state.generals[idx]
                return g?.alive && isEnemy(state, g, playerId)
            })
        // 同征荣：候选里没有敌人时不能留空 payload，否则引擎回
        // 「请选择一名角色」只能靠兜底强制跳过。
        if (enemies.length > 0) payload.targetIndex = enemies[0]
        else payload.action = 'decline'
        return
    }
    // 乱斗版扩展（七）
    if (skillId === 'hanhaoshihuan_shenduan') {
        const foes = candidates
            .filter(idx => { const g = state.generals[idx]; return g?.alive && isEnemy(state, g, playerId) })
            .sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)
        if (foes.length > 0) payload.targetIndex = foes[0]
        return
    }
    // 坚白②（族陆郁生）：优先交给队友（给敌人等于白送），没有队友时也必须选一个
    if (skillId === 'luyusheng_zu_jianbai_end') {
        const jbPool = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive)
        const jbMates = jbPool.filter(({ idx, g }) => !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, idx))
        const jbEligible = jbPool.filter(({ idx }) => !kongchengGiftBlocked(state, idx))
        const jbTarget = (jbMates.length > 0 ? jbMates : jbEligible)[0]
        if (jbTarget) payload.targetIndex = jbTarget.idx
        return
    }
    if (skillId === 'kanze_kuanshi') {
        const friend = candidates
            .filter(idx => { const g = state.generals[idx]; return g?.alive && !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, idx) })
            .sort((a, b) => state.generals[a].hp - state.generals[b].hp)[0]
        if (friend !== undefined) payload.targetIndex = friend
        return
    }
    if (skillId === 'caocao_jie_qingzheng') {
        const foes = candidates
            .filter(idx => { const g = state.generals[idx]; return g?.alive && isEnemy(state, g, playerId) })
            .sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)[0]
        // 只有队友可选时宁可不发动，避免弃掉己方手牌（空负载会让这一步无法推进）
        if (foes !== undefined) payload.targetIndex = foes
        else payload.action = 'decline'
        return
    }
    if (skillId === 'kanze_xiashu') {
        const foe = candidates.find(idx => isEnemy(state, state.generals[idx], playerId))
        if (foe !== undefined) payload.targetIndex = foe
        else if (candidates.length > 0) payload.targetIndex = candidates[0]
        return
    }
    if (skillId === 'caoren_lizhan') {
        payload.targetIndices = candidates.filter(idx => {
            const g = state.generals[idx]
            return g?.alive && g.hp < g.maxHp
        })
        return
    }
    if (skillId === 'lusu_haoshi') {
        // 好施：候选都是手牌最少者，优先交给队友
        const eligible = candidates.filter(idx => {
            const g = state.generals[idx]
            return g?.alive && !kongchengGiftBlocked(state, idx)
        })
        const ally = eligible.filter(idx => !isEnemy(state, state.generals[idx], playerId))[0]
        const pickIdx = ally ?? eligible[0]
        if (pickIdx !== undefined) payload.targetIndex = pickIdx
        return
    }
    if (skillId === 'xunyu_jieming') {
        // 节命：让自己或手牌最少的队友补牌；摸X再弃至X，牌少的收益最大
        const owner = state.generals[targetIndex]
        const best = candidates
            .filter(idx => {
                const g = state.generals[idx]
                return g?.alive && (idx === targetIndex || !isEnemy(state, g, playerId))
            })
            .sort((a, b) => state.generals[a].hand.length - state.generals[b].hand.length)[0]
        if (best !== undefined) payload.targetIndex = best
        else if (owner && candidates.length > 0) payload.targetIndex = candidates[0]
        return
    }
    if (skillId === 'quancong_yaoming') {
        const owner = state.generals[targetIndex]
        if (!owner) return
        let best = -1
        let bestScore = -1e9
        for (const idx of candidates) {
            const g = state.generals[idx]
            if (!g?.alive) continue
            const enemy = isEnemy(state, g, playerId)
            const diff = g.hand.length - owner.hand.length
            const score = diff > 0 ? (enemy ? 30 + diff : -20)
                : diff < 0 ? (enemy ? -10 : 20 - g.hand.length)
                    : (enemy ? 15 : 5)
            if (score > bestScore) {
                bestScore = score
                best = idx
            }
        }
        if (best >= 0) payload.targetIndex = best
        return
    }
    if (skillId === 'liubei_jie_rende_slash') {
        const foes = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)
        const pick = foes[0]?.idx ?? candidates[0]
        if (pick !== undefined) payload.targetIndex = pick
        return
    }
    if (skillId === 'jushou_jie_jianying_target') {
        const foes = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)
        const pick = foes[0]?.idx ?? candidates[0]
        if (pick !== undefined) payload.targetIndex = pick
        return
    }
    if (skillId === 'zhugejin_jie_hongyuan') {
        payload.targetIndices = hongyuanPicks(state, playerId, candidates, true)
        return
    }
    if (skillId === 'guyong_bingyi' || skillId === 'guyong_jie_bingyi') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const friends = candidates.filter((idx) => {
            const g = state.generals[idx]
            return g?.alive && !isEnemy(state, g, playerId)
        })
        payload.targetIndices = friends.slice(0, max)
        return
    }
    if (skillId === 'yufan_zhiyan' || skillId === 'yufan_jie_zhiyan') {
        const friends = candidates
            .map((idx) => state.generals[idx])
            .filter((g) => g?.alive && !isEnemy(state, g, playerId))
        const pick = friends.sort((a, b) => (a.hp - a.maxHp) - (b.hp - b.maxHp))[0]
        if (pick) payload.targetIndex = state.generals.indexOf(pick)
        return
    }
    if (skillId === 'liushan_jie_fangquan') {
        // 放权：把额外回合交给最适合爆发/最缺牌的队友
        const friend = candidates
            .filter((idx) => !kongchengGiftBlocked(state, idx))
            .map((idx) => state.generals[idx])
            .filter((g) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => (b.hand.length - b.hp) - (a.hand.length - a.hp))[0]
        if (friend) payload.targetIndex = state.generals.indexOf(friend)
        return
    }
    if (skillId === 'sunchen_shi_lulian') {
        // 戮连：优先烧血最少的敌人，没有敌人时只能打自己人
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        payload.targetIndex = foe ? foe.i : candidates[0]
        return
    }
    if (skillId === 'zhongyao_zuoding') {
        // 佐定是“令其中一名目标摸一张”：引擎只在候选非空时才发这条询问，
        // 所以 candidates[0] 一定合法。没有队友可选时若留空 payload，
        // 引擎会判“请选择一名合法角色”，整条询问连同摸牌一起作废。
        // 询问排队后目标可能已阵亡，先过滤掉再选。
        const zdAlive = candidates.filter((idx) => state.generals[idx]?.alive)
        const ally = zdAlive.find((idx) => !isEnemy(state, state.generals[idx], playerId))
        const zdPick = ally ?? zdAlive[0]
        if (zdPick !== undefined) payload.targetIndex = zdPick
        else payload.action = 'decline'
        return
    }
    if (skillId === 'sunjian_wulie') {
        // 烈是挡下一次伤害的护符，只值得给自己人；没有队友就不浪费限定技
        const wlMax = Math.max(1, (ctx.maxTargets as number) ?? 1)
        const mates = candidates.filter((idx) => {
            const g = state.generals[idx]
            return g?.alive && !isEnemy(state, g, playerId)
        })
        payload.targetIndices = mates.slice(0, wlMax)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    if (skillId === 'luji_yili') {
        // 遗礼的“橘”可以给任意其他角色：没有友方时退到第一个候选，
        // 留空 payload 会撞「请选择一名合法角色」再被兜底强制跳过。
        const ally = candidates.find((idx) => state.generals[idx] && !isEnemy(state, state.generals[idx], playerId))
        const yiliPick = ally ?? candidates[0]
        if (yiliPick !== undefined) payload.targetIndex = yiliPick
        else payload.action = 'decline'
        return
    }
    if (skillId === 'haozhao_zhengu') {
        const richest = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (richest) payload.targetIndex = richest.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'xiahoushi_yanyu_end') {
        const ally = candidates.find((idx) => state.generals[idx] && !isEnemy(state, state.generals[idx], playerId))
        const target = ally !== undefined ? ally : candidates[0]
        if (target !== undefined) payload.targetIndex = target
        return
    }
    if (skillId === 'gongsunyuan_jie_huaiyi') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const self = state.generals[targetIndex]
        // 获得多于一张要失去 1 点体力，换牌净收益为负，始终只取一张
        const want = 1
        const richest = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId)
                && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        payload.targetIndices = richest.slice(0, want).map((e) => e.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    if (skillId === 'zhangliao_shan_tuwei_target') {
        // 突围：攻击范围内的敌人都拿一张；队友不拿（未受伤会还牌）
        const twFoes = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId)
                && (g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0))
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length))
        payload.targetIndices = twFoes.map((e) => e.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    if (skillId === 'handang_jiefan') {
        const enemy = candidates.find((idx) => state.generals[idx] && isEnemy(state, state.generals[idx], playerId))
        const target = enemy !== undefined ? enemy : candidates[0]
        if (target !== undefined) payload.targetIndex = target
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caifuren_xianzhou_damage') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const victims = candidates
            .filter((idx) => state.generals[idx] && isEnemy(state, state.generals[idx], playerId))
        payload.targetIndices = victims.slice(0, max)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    if (skillId === 'cenhun_jishe_end') {
        // 极奢：横置敌人。已横置者不在候选里，全场都横置完时
        // 留空 payload / 发 decline 都会撞「请选择至少一名角色」，
        // 再被兜底强制跳过；这里显式放弃可正常生效。
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const unchained = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId) && !g.chained)
        payload.targetIndices = unchained.slice(0, max).map((e) => e.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    // 乱斗版扩展（四）：新增武将选目标
    if (skillId === 'zhuhuan_pingkou') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const victims = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)
        payload.targetIndices = victims.slice(0, max).map((e) => e.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    if (skillId === 'sunxiu_xingxue') {
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const friends = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))
        payload.targetIndices = friends.slice(0, max).map((e) => e.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    if (skillId === 'liru_juece') {
        const victim = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (victim) payload.targetIndex = victim.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhugezhan_zuilun_hp') {
        const victim = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        const target = victim?.i ?? candidates[0]
        if (target !== undefined) payload.targetIndex = target
        return
    }
    if (skillId === 'lisu_kuizhu') {
        // 馈珠：给队友补牌，挑手牌最多的队友（摸牌量最大）
        const ally = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (ally) payload.targetIndex = ally.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'lisu_kuizhu_damage') {
        // 馈珠：由受牌者对其攻击范围内最脆的敌人造成 1 点伤害
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        const pick = foe
            ?? candidates.map((i) => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g?.alive)
                .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhangxiu_congjian') {
        const eligible = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !kongchengGiftBlocked(state, i))
        const ally = eligible
            .filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        const pick = ally ?? eligible[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // ══ 乱斗版扩展（五）：新增武将选目标 ══
    if (skillId === 'zhangsong_qiangshi') {
        // 强识：优先观看敌方手牌最多者
        const victim = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
            .sort((a, b) => (Number(isEnemy(state, b.g, playerId)) - Number(isEnemy(state, a.g, playerId)))
                || b.g.hand.length - a.g.hand.length)[0]
        if (victim) payload.targetIndex = victim.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'fuhuanghou_xuanqiu') {
        // 求援：优先把敌方角色拖成额外目标。
        // 追加目标由伏皇后指定，引擎按 xuanqiuForcedTarget 放过短兵与攻击范围校验，
        // 所以这里不再按使用者射程过滤——否则超出射程的敌人永远选不到，求援的越距追加等于没用。
        const victim = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (victim) payload.targetIndex = victim.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caorui_huituo') {
        // 恢拓：判定给自己或伤最重的队友（红色回复体力）
        const ally = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]
        const htIdx = ally?.i ?? (candidates.includes(targetIndex) ? targetIndex : candidates[0])
        if (htIdx !== undefined) payload.targetIndex = htIdx
        else payload.action = 'decline'
        return
    }
    if (skillId === 'liufeng_xiansi') {
        // 陷嗣：取至多两名敌方角色的各一张牌
        const max = Math.max(1, (ctx.maxPicks as number) ?? 2)
        const victims = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        payload.targetIndices = victims.slice(0, max).map((v) => v.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    // 怀兵（SP刘封）：收益方向看刘封手里的红牌数——红牌少是强压制（对手摸得少、
    // 出杀少、手牌上限低），红牌多反而给对手补牌，这时让体力较少的队友去吃。
    if (skillId === 'liufeng_sp_huaibing') {
        const self = state.generals[targetIndex]
        const red = self
            ? self.hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
            : 0
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        const allies = pool.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)
        let picks: number[] = []
        if (red >= 5) {
            if (allies.length > 0 && foes.length > 0) picks = [allies[0].i, foes[0].i]
        } else {
            picks = [...foes, ...allies].slice(0, 2).map((x) => x.i)
        }
        if (picks.length === 2) payload.targetIndices = picks
        else payload.action = 'decline'
        return
    }
    if (skillId === 'liufeng_sp_huaibing_choose') {
        const self = state.generals[targetIndex]
        const red = self
            ? self.hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
            : 0
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const want = red >= 5
            ? pool.find(({ g }) => !isEnemy(state, g, playerId))
            : pool.find(({ g }) => isEnemy(state, g, playerId))
        const pick = want ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhanghe_qiaobian_draw') {
        // 巧变（跳过摸牌阶段）：获得至多两名敌方角色的各一张手牌
        const max = Math.max(1, (ctx.maxPicks as number) ?? 2)
        const victims = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId) && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        payload.targetIndices = victims.slice(0, max).map((v) => v.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    if (skillId === 'zhanghe_qiaobian_move') {
        // 巧变（跳过出牌阶段）：先选敌方装备牌最多的来源
        const src = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => equippedCards(b.g).length - equippedCards(a.g).length)[0]
        if (src) payload.targetIndex = src.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhanghe_qiaobian_move_to') {
        // 巧变：装备牌给自己或队友
        const dest = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
            .sort((a, b) => Number(b.i === targetIndex) - Number(a.i === targetIndex))[0]
        if (dest) payload.targetIndex = dest.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'cuiyan_zundi_move_dst') {
        // 尊嫡：移动来的装备留在自己装备区（自己可能在候选里，否则给最近的队友）
        const dest = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => Number(b.i === targetIndex) - Number(a.i === targetIndex))[0]
        if (dest) payload.targetIndex = dest.i
        else payload.action = 'decline'
        return
    }
    // 调度（吕范）：来源优先敌方装备多的角色；接收方交给手牌最少的队友
    if (skillId === 'lvfan_diaodu') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        if (ctx.lvfan_diaodu_stage === 'recipient') {
            const dest = pool
                .filter(({ i, g }) => !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            const pickDest = dest ?? pool.filter(({ i }) => !kongchengGiftBlocked(state, i))[0]
            if (pickDest) payload.targetIndex = pickDest.i
            else payload.action = 'decline'
        } else {
            const byEquip = [...pool].sort((a, b) => equippedCards(b.g).length - equippedCards(a.g).length)
            const enemySrc = byEquip.filter(({ g }) => isEnemy(state, g, playerId))[0]
            const pickSrc = enemySrc ?? byEquip[0]
            if (pickSrc) payload.targetIndex = pickSrc.i
            else payload.action = 'decline'
        }
        return
    }
    // 弼政（孙邵）：给手牌最少的队友补牌
    if (skillId === 'sunshao_bizheng') {
        const dest = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !kongchengGiftBlocked(state, i))
            .sort((a, b) => Number(isEnemy(state, a.g, playerId)) - Number(isEnemy(state, b.g, playerId))
                || a.g.hand.length - b.g.hand.length)[0]
        if (dest) payload.targetIndex = dest.i
        else payload.action = 'decline'
        return
    }
    // 佚典（孙邵）：增益锦囊加给队友，其余加给敌人
    if (skillId === 'sunshao_yidian') {
        const yidianName = String(ctx.sunshao_yidian_cardName ?? '')
        const yidianGood = yidianName === BasicCardName.PEACH
            || yidianName === TrickCardName.PEACH_GARDEN
            || yidianName === TrickCardName.DRAW_TWO
            || yidianName === TrickCardName.HARVEST
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const pickYidian = yidianGood
            ? (pool.filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                ?? pool[0])
            : (pool.filter(({ g }) => isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp)[0]
                ?? pool[0])
        if (pickYidian) payload.targetIndex = pickYidian.i
        else payload.action = 'decline'
        return
    }
    // 澜疆（吾彦）：伤害挑最脆的敌人；补牌给手牌最少的队友
    if (skillId === 'wuyan_lanjiang_damage') {
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (foe) payload.targetIndex = foe.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'wuyan_lanjiang_draw') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const ally = pool
            .filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        const pickDraw = ally ?? pool[0]
        if (pickDraw) payload.targetIndex = pickDraw.i
        else payload.action = 'decline'
        return
    }
    // 怀远（羊祜）/ 卫戍①：都是己方受益，给手牌最少的自己人
    if (skillId === 'yanghu_huaiyuan_target' || skillId === 'yanghu_huaiyuan_die'
        || skillId === 'yanghu_weishu_draw') {
        const allies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)
        if (allies.length > 0) payload.targetIndex = allies[0].i
        // 卫戍是锁定技，不给自己人也要给一个合法目标
        else if (skillId === 'yanghu_weishu_draw') payload.targetIndex = candidates[0]
        else payload.action = 'decline'
        return
    }
    // 卫戍②：拆敌方区域里牌最多的角色
    if (skillId === 'yanghu_weishu_discard') {
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length + b.g.judgeZone.length)
                - (a.g.hand.length + equippedCards(a.g).length + a.g.judgeZone.length))[0]
        if (foe) payload.targetIndex = foe.i
        else payload.action = 'decline'
        return
    }
    // 荐降（蒯良蒯越）：并列手牌最少时，优先让己方补牌
    if (skillId === 'kuailiang_jiandjiang_target') {
        const jtPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jtAlly = jtPool.find(({ g }) => !isEnemy(state, g, playerId))
        const jtPick = jtAlly ?? jtPool[0]
        if (jtPick) payload.targetIndex = jtPick.i
        else payload.action = 'decline'
        return
    }
    // 断肠（界蔡文姬）：指定敌方里最需要削弱的角色（手牌多、技能多的那种）
    if (skillId === 'caiwenji_jie_duanchang_target') {
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const pick = foe ?? candidates.map((i) => ({ i, g: state.generals[i] }))[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 死谏①：标记手牌最多的敌人
    if (skillId === 'tianfeng_shi_sijian_target') {
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (foe) payload.targetIndex = foe.i
        else payload.action = 'decline'
        return
    }
    // 明访①（谋蒋干）：把“受伤+1”标记挂到手牌最多的敌人身上
    if (skillId === 'jianggan_mou_mingfang_choose') {
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId) && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (foe) payload.targetIndex = foe.i
        else payload.action = 'decline'
        return
    }
    // 明访②（谋蒋干）：手里有足够大的拼点牌才找人拼，挑手牌最少的敌人
    if (skillId === 'jianggan_mou_mingfang_target' || skillId === 'jianggan_mou_mingfang_end') {
        const selfG = state.generals[targetIndex]
        const maxVal = (selfG?.hand ?? []).reduce((m, c) => Math.max(m, c.value), 0)
        const foe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (foe && maxVal >= 7) payload.targetIndex = foe.i
        else payload.action = 'decline'
        return
    }
    // 盗书（蒋干）：优先选已亮出目标花色手牌的敌人，否则手牌最多的敌人
    if (skillId === 'jianggan_daoshu_target') {
        const wantSuit = String(ctx.jianggan_daoshu_target_suit ?? '')
        const foes = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
        const hit = foes.find(({ g }) => g.hand.some((c) => String(c.suit) === wantSuit
            && (g.revealedCardIds ?? []).includes(c.id)))
        const pickFoe = hit
            ?? foes.sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (pickFoe) payload.targetIndex = pickFoe.i
        else payload.action = 'decline'
        return
    }
    // 同协（赵俨）：只给己方发“协”，优先手里有【杀】的队友（跟杀收益更高）
    if (skillId === 'zhaoyan_tongxie_targets') {
        const allies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.filter(isSlash).length - a.g.hand.filter(isSlash).length)
        if (allies.length > 0) payload.targetIndices = allies.slice(0, 2).map((x) => x.i)
        else payload.action = 'decline'
        return
    }
    // 秉纪（赵俨-竞）：【桃】给最残的队友，【杀】打最脆的敌人
    if (skillId === 'zhaoyan_sp_bingji_target') {
        const asPeach = ctx.zhaoyan_sp_bingji_asCard === 'peach'
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => a.g.hp - b.g.hp)
        const pickBj = asPeach
            ? pool.filter(({ g }) => !isEnemy(state, g, playerId))[0]
            : pool.filter(({ g }) => isEnemy(state, g, playerId))[0]
        if (pickBj) payload.targetIndex = pickBj.i
        else payload.action = 'decline'
        return
    }
    // 观骨（族钟琰）·借刀杀人：优先让队友持刀（砍敌人），没有队友再挑敌人
    if (skillId === 'zhongyan_zu_guangu_holder' || skillId === 'zhongyan_zu_guangu_use') {
        const guPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const guHolderIdx = ctx.zhongyan_zu_guangu_holderIndex as number | undefined
        if (skillId === 'zhongyan_zu_guangu_holder') {
            const guAllies = guPool.filter(({ i, g }) => i !== guHolderIdx && !isEnemy(state, g, playerId))
            const guHolder = (guAllies.length > 0 ? guAllies : guPool)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            if (guHolder) payload.targetIndex = guHolder.i
            else payload.action = 'decline'
            return
        }
        if (ctx.multi === true) {
            const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
            const guFoes = guPool.filter(({ i, g }) => i !== guHolderIdx && isEnemy(state, g, playerId))
            const guUnchained = guFoes.filter(({ g }) => !g.chained)
            const guPicks = (guUnchained.length > 0 ? guUnchained : guFoes).slice(0, max)
            if (guPicks.length > 0) payload.targetIndices = guPicks.map((x) => x.i)
            else payload.action = 'decline'
            return
        }
        const guFoes = guPool.filter(({ i, g }) => i !== guHolderIdx && isEnemy(state, g, playerId))
        const guPick = [...(guFoes.length > 0 ? guFoes : guPool)]
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length)[0]
        if (guPick) payload.targetIndex = guPick.i
        else payload.action = 'decline'
        return
    }
    // 嚣翻（彭羕）·借刀杀人：优先让队友持刀（砍敌人），没有队友再挑敌人
    if (skillId === 'pengyang_xiaofan_holder') {
        const holders = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const allyHolder = holders.find(({ g }) => !isEnemy(state, g, playerId))
        const pickHolder = allyHolder ?? holders[0]
        if (pickHolder) payload.targetIndex = pickHolder.i
        else payload.action = 'decline'
        return
    }
    // 嚣翻（彭羕）：按看到的牌类型选目标
    if (skillId === 'pengyang_xiaofan_target') {
        const picked = state.deck.find((c) => c.id === ctx.pengyang_xiaofan_pickedId)
        const holderIdx = ctx.pengyang_xiaofan_holderIndex as number | undefined
        const foes = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && isEnemy(state, g, playerId) && i !== holderIdx)
        // 放弃嚣翻不改变任何状态，AI 会立刻重新报价，同一个出牌阶段能空转上万步。
        // 记下阶段键，本阶段不再发动嚣翻。
        const declineXf = () => {
            payload.action = 'decline'
            const key = currentPhaseKey(state)
            for (const g of [state.generals[targetIndex], state.generals[state.activeGeneralIndex]]) {
                if (g && knowsSkill(g, 'pengyang_xiaofan')) g.xiaofanDeclinedPhaseKey = key
            }
        }
        if (ctx.multi === true && picked?.name === TrickCardName.IRON_CHAIN) {
            const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
            const unchained = foes.filter(({ g }) => !g.chained)
            const picks = (unchained.length > 0 ? unchained : foes).slice(0, max)
            if (picks.length > 0) payload.targetIndices = picks.map((x) => x.i)
            else declineXf()
            return
        }
        const richest = picked && (picked.name === TrickCardName.DISMANTLE || picked.name === TrickCardName.STEAL)
        const pickXf = richest
            ? foes.sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            : foes.sort((a, b) => a.g.hp - b.g.hp)[0]
        if (pickXf) payload.targetIndex = pickXf.i
        else declineXf()
        return
    }
    if (skillId === 'xizheng_wenkan_targets') {
        // 文灿：挑两名体力值不同的敌人
        const foes = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        const picks: number[] = []
        const hps = new Set<number>()
        for (const { i, g } of foes) {
            if (picks.length >= 2) break
            if (hps.has(g.hp)) continue
            hps.add(g.hp)
            picks.push(i)
        }
        if (picks.length > 0) payload.targetIndices = picks
        else payload.action = 'decline'
        return
    }
    // 定品（势陈群）：令本回合失去牌最多的一名角色摸两张牌，给队友
    if (skillId === 'chenqun_shi_dingpin') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const mates = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const pick = (mates.length > 0 ? mates : pool)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 密图（SP伏皇后）：选中至多三名角色（各摸一张牌并展示，可参与拼点）
    // 秘会（SP貂蝉）：额外回合给最缺牌的男性队友（自己那一份照拿）
    if (skillId === 'diaochan_sp_mihui') {
        const mhPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const mhMates = mhPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const mhPick = [...(mhMates.length > 0 ? mhMates : mhPool)]
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (mhPick) payload.targetIndex = mhPick.i
        else payload.action = 'decline'
        return
    }
    // 进趋（界王基）：这些伤害牌优先砸向敌方；没有敌方时也只打最脆的那个
    if (skillId === 'wangji_jie_jinqu_target') {
        const jqPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jqPick = jqPool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp)[0] ?? jqPool.sort((a, b) => a.g.hp - b.g.hp)[0]
        if (jqPick) payload.targetIndex = jqPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhangjiao_zhi_zhongxin') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = [...(foes.length > 0 ? foes : pool)]
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhangjiao_zhi_tianqi') {
        const usedZx = new Set(state.usedCardNamesThisTurn ?? [])
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.some((c) => usedZx.has(c.name)))
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = [...(foes.length > 0 ? foes : pool)]
            .sort((a, b) => b.g.hand.filter((c) => usedZx.has(c.name)).length
                - a.g.hand.filter((c) => usedZx.has(c.name)).length || a.i - b.i)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'fuhuanghou_sp_mitu') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)
        const mates = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const picks = mates.slice(0, 3).map(({ i }) => i)
        if (picks.length > 0) payload.targetIndices = picks
        else payload.action = 'decline'
        return
    }
    // 密图（SP伏皇后）：拼点对象挑手牌最少的敌人
    if (skillId === 'fuhuanghou_sp_mitu_opp') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = [...(foes.length > 0 ? foes : pool)]
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 探锋（族陆景）：无视防具的免费【杀】——按残血优先挑敌人；
    // 候选里没有敌人时退回通用兜底（会给队友来一刀，引擎允许但不划算）
    if (skillId === 'lujing_zu_tanfeng_target') {
        const tfPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const tfFoe = tfPool.filter(({ g }) => isEnemy(state, g, playerId))
        if (tfFoe.length > 0) {
            payload.targetIndex = tfFoe.sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0].i
            return
        }
    }
    // 清忠（鲁芝）：候选都是「手牌数并列最少的人」，换手牌＝我把手牌给他、把他的拿过来。
    // 优先队友（等于送牌）；只能选敌人时挑血最少的——低血敌人手里更容易压着桃/闪。
    if (skillId === 'luzhi_qingzhong') {
        const qzPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const qzPick = qzPool.filter(({ g }) => !isEnemy(state, g, playerId)).sort((a, b) => a.i - b.i)[0]
            ?? qzPool.sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (qzPick) payload.targetIndex = qzPick.i
        else payload.action = 'decline'
        return
    }
    // 孤城（族陆康）：拼点想输（X=1 才有弃牌＋【杀】不计次数），对手手牌越多越可能压着大点，
    // 所以挑手牌最多的敌人；牌少的敌人更容易和我拼平或被我赢过去。候选里没有敌人时才考虑队友。
    if (skillId === 'lukang_zu_gucheng_target') {
        const gkPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const gkFoes = gkPool.filter(({ g }) => isEnemy(state, g, playerId))
        const gkPick = (gkFoes.length > 0 ? gkFoes : gkPool)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (gkPick) payload.targetIndex = gkPick.i
        else payload.action = 'decline'
        return
    }
    // 奋钺·阴 / 伪谠：这两条都会「白用」一张手牌，选目标时必须自己判断射程——
    // 默认兜底只挑第一个敌人，够不到时【杀】会被引擎判「目标无效」，整张作废。
    if (skillId === 'huangfusong_fenyue_target' || skillId === 'sunziliufang_weidang_target') {
        const wtSelf = state.generals[targetIndex]
        const wtCardId = String((ctx as any).generals17CardId ?? '')
        const wtCard = wtSelf?.hand.find((c) => c.id === wtCardId)
        const wtPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const wtFoe = wtPool.filter(({ g }) => isEnemy(state, g, playerId))
        const wtReach = wtCard && isSlash(wtCard)
            ? wtFoe.filter(({ g }) => wtSelf && getAttackRange(wtSelf, g, state.generals).inRange)
            : wtFoe
        const wtPick = (wtReach.length > 0 ? wtReach : wtFoe).sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
            ?? wtPool[0]
        if (wtPick) payload.targetIndex = wtPick.i
        else payload.action = 'decline'
        return
    }
    // ── 技能实现：技能选目标 ──
    // 焰靖（皇甫嵩）：确认时已挑定「能打到 2 血以下」的人，这里在同一批里取最残的敌人
    if (skillId === 'huangfusong_yanjing_target') {
        const yjPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const yjFoe = yjPool.filter(({ g }) => isEnemy(state, g, playerId))
        const yjPick = [...(yjFoe.length > 0 ? yjFoe : yjPool)]
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (yjPick) payload.targetIndex = yjPick.i
        else payload.action = 'decline'
        return
    }
    // 狷狭（杨仪）：目标是「吃我们三张白嫖锦囊的人」——默认挑血最少的敌人；
    // 队友只在「故意让他挨欠账的【杀】卖血」时才选（郭嘉遗计 / 曹操奸雄 / 夏侯惇刚烈这类
    // 受伤有收益、且血够厚不会被打死的人），否则把三张锦囊白送给对手、还欠对手一刀。
    if (skillId === 'yangyi_xiaan_target') {
        const xaPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const xaFoe = xaPool.filter(({ g }) => isEnemy(state, g, playerId))
        const xaBloodBag = xaPool.filter(({ g }) => damageBackfire(g) >= 8 && g.hp >= g.maxHp)
        const xaPick = [...(xaFoe.length > 0 ? xaFoe : xaBloodBag)].sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
            // 已经确认发动就必须给一个目标（否则停在选目标上）：极端残局退到第一个存活角色
            ?? xaPool.sort((a, b) => a.i - b.i)[0]
        if (xaPick) {
            payload.targetIndex = xaPick.i
            payload.targetIndices = [xaPick.i]
        } else payload.action = 'decline'
        return
    }
    // 连诛（董白）：交给手牌最多的敌人——他要么让我们摸两张、要么从最厚的手牌里弃两张
    if (skillId === 'dongbai_lianzhu_target') {
        const lzPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const lzFoe = lzPool.filter(({ g }) => isEnemy(state, g, playerId))
        const lzPick = [...(lzFoe.length > 0 ? lzFoe : lzPool)]
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (lzPick) payload.targetIndex = lzPick.i
        else payload.action = 'decline'
        return
    }
    // 击虚（谋孟获）：【杀】要够得着，优先射程内最残的敌人；其余伤害牌无距离，随便挑残血
    if (skillId === 'menghuo_mou_jixu_target') {
        const jxSelf = state.generals[targetIndex]
        const jxCard = jxSelf?.hand.find((c) => c.id === (jxSelf as { jixuCardId?: string }).jixuCardId)
        const jxPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jxFoe = jxPool.filter(({ g }) => isEnemy(state, g, playerId))
        const jxSlash = !!jxCard && isSlash(jxCard)
        const jxReach = jxSlash
            ? (jxFoe.length > 0
                ? jxFoe.filter(({ g }) => jxSelf && getAttackRange(jxSelf, g, state.generals).inRange)
                : [])
            : jxFoe
        const jxPick = (jxReach.length > 0 ? jxReach : jxFoe)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (jxPick) payload.targetIndex = jxPick.i
        else payload.action = 'decline'
        return
    }
    // 再砺（谋孟获）：收给自己的手牌最划算（拿到【杀】还能重开击虚）
    if (skillId === 'menghuo_mou_zaili_target') {
        if (candidates.includes(targetIndex)) payload.targetIndex = targetIndex
        else payload.targetIndex = candidates[0]
        return
    }
    // 叛探（高定）：看手牌的人越厚越好（情报量大，牌名撞上的概率也高）
    if (skillId === 'gaoding_pantan_target') {
        const ptPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ptFoe = ptPool.filter(({ g }) => isEnemy(state, g, playerId))
        const ptPick = [...(ptFoe.length > 0 ? ptFoe : ptPool)]
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (ptPick) payload.targetIndex = ptPick.i
        else payload.action = 'decline'
        return
    }
    // 蛮异·伤害：只打敌人（打队友等于替对方省一张牌），挑最残的
    if (skillId === 'gaoding_manyi_damage') {
        const myCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const myPick = myCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
            ?? myCands[0]
        if (myPick) payload.targetIndex = myPick.i
        else payload.action = 'decline'
        return
    }
    // 蛮异·摸牌：优先给自己（摸两张就是净赚），自己不在候选时给手牌最少的队友
    if (skillId === 'gaoding_manyi_draw') {
        const mdCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const mdSelf = mdCands.find(({ i }) => i === targetIndex)
        const mdPick = mdSelf
            ?? mdCands.filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (mdPick) payload.targetIndex = mdPick.i
        else payload.action = 'decline'
        return
    }
    // 积善②（闪刘备）：候选已被引擎按「血量最少」过滤，直接挑第一个
    if (skillId === 'liubei_shan_jishan_heal') {
        const jsPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jsPick = jsPool.sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (jsPick) payload.targetIndex = jsPick.i
        else payload.action = 'decline'
        return
    }
    // 突围（闪张辽）：挑攻击范围内牌最多的敌人各拿一张
    if (skillId === 'zhangliao_shan_tuwei_pick') {
        const twCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const twFoes = twCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => (b.g.hand.length + Object.values(b.g.equip).filter(Boolean).length)
                - (a.g.hand.length + Object.values(a.g.equip).filter(Boolean).length) || a.i - b.i)
        const picked = (twFoes.length > 0 ? twFoes : twCands).slice(0, 3).map(({ i }) => i)
        if (picked.length > 0) payload.targetIndices = picked
        else payload.action = 'decline'
        return
    }
    // 筑围（闪陆抗）：移敌人的装备到你这边最划算；后半段挑最残的敌人
    if (skillId === 'lukang_shan_zhuwei_src') {
        const zwSrc = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const zwPick = zwSrc.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => Object.values(b.g.equip).filter(Boolean).length
                - Object.values(a.g.equip).filter(Boolean).length || a.i - b.i)[0]
            ?? zwSrc.sort((a, b) => a.i - b.i)[0]
        if (zwPick) payload.targetIndex = zwPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'lukang_shan_zhuwei_dest') {
        const selfIdx = state.generals.findIndex((g) => g.playerId === playerId)
        if (candidates.includes(selfIdx)) payload.targetIndex = selfIdx
        else payload.targetIndex = candidates[0]
        return
    }
    if (skillId === 'lukang_shan_zhuwei_who') {
        const zwWho = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const zwFoe = zwWho.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0] ?? zwWho[0]
        if (zwFoe) payload.targetIndex = zwFoe.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'lukang_shan_kuangjian_target') {
        const kjCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const kjFoe = kjCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0] ?? kjCands[0]
        if (kjFoe) payload.targetIndex = kjFoe.i
        else payload.action = 'decline'
        return
    }
    // 惊雷（闪张角）：先挑敌人里手牌最多的（可选帮手最多），再挑若干合计手牌更少的角色
    if (skillId === 'zhangjiao_shan_jinglei_target') {
        const jlCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jlPick = jlCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
            ?? jlCands.sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (jlPick) payload.targetIndex = jlPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhangjiao_shan_jinglei_group') {
        const targetIdx = ctx.zhangjiao_shan_jinglei_targetIndex ?? -1
        const targetHand = state.generals[targetIdx]?.hand.length ?? 0
        let budget = targetHand
        const picked: number[] = []
        for (const i of candidates) {
            const g = state.generals[i]
            if (!g?.alive) continue
            if (g.hand.length >= budget) continue
            picked.push(i)
            budget -= g.hand.length
        }
        if (picked.length > 0) payload.targetIndices = picked
        else payload.action = 'decline'
        return
    }
    // 蜕骨（闪司马懿）：令目标收回自己装备区的牌，对敌人是变相拆装备，对队友近似给牌。
    // 优先挑敌人（把护具/武器换成手牌，等于拆掉其防御），没有敌人才挑队友。
    if (skillId === 'simayi_shan_tuigu_target') {
        const tgCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const tgPick = tgCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => Object.values(b.g.equip).filter(Boolean).length
                - Object.values(a.g.equip).filter(Boolean).length || a.i - b.i)[0]
            ?? tgCands.sort((a, b) => a.i - b.i)[0]
        if (tgPick) payload.targetIndex = tgPick.i
        else payload.action = 'decline'
        return
    }
    // 摧锋（闪黄忠）：无距离的伤害牌，挑最残的敌人（能补刀就先补刀）
    if (skillId === 'huangzhong_shan_cuifeng_target') {
        const cfCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const cfPick = cfCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
            ?? cfCands[0]
        if (cfPick) payload.targetIndex = cfPick.i
        else payload.action = 'decline'
        return
    }
    // 登难（闪黄忠）：拆/顺要挑「牌最多」的敌人（拆到关键牌的期望最高）
    if (skillId === 'huangzhong_shan_dennan_target') {
        const dnCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const dnPick = [...dnCands.filter(({ g }) => isEnemy(state, g, playerId))]
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
            ?? dnCands.sort((a, b) => a.i - b.i)[0]
        if (dnPick) payload.targetIndex = dnPick.i
        else payload.action = 'decline'
        return
    }
    // 力激（留赞）：一点直伤，挑最残的敌人（能补刀就先补刀）
    if (skillId === 'liuzan_liji_target') {
        const ljCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ljPick = ljCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
            ?? ljCands[0]
        if (ljPick) payload.targetIndex = ljPick.i
        else payload.action = 'decline'
        return
    }
    // 去疾（司马朗）回复：给最残的己方（含自己）补血，不拿来喂敌人
    if (skillId === 'simalang_quji_heal') {
        const qjCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const qjAlly = qjCands.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp) || a.i - b.i)[0]
        if (qjAlly) payload.targetIndex = qjAlly.i
        else payload.action = 'decline'
        return
    }
    // 迎驾（董昭）：额外回合＝多一轮出牌，还先摸两张，给自己最划算；自己已阵亡才退给手牌最多的队友。
// 不写这条会落到通用兜底「优先第一个敌人」，等于把额外回合送给对手（探针里之所以没看到，是因为
// 询问侧一直放弃，一次都没走到选人）。
if (skillId === 'dongzhao_yingjia_target') {
    const yjCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
    const yjSelf = yjCands.find(({ i }) => i === targetIndex)
    const yjPick = yjSelf ?? [...yjCands].sort((a, b) => (b.g.hand.length - a.g.hand.length) || (a.i - b.i))[0]
    if (yjPick) {
        payload.targetIndex = yjPick.i
        payload.targetIndices = [yjPick.i]
    } else payload.action = 'decline'
    return
}
if (skillId === 'huangchengyan_zecai_target' || skillId === 'pangdegong_heqia_target') {
        const allyCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const allyPick = allyCands.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => (b.g.hand.length - a.g.hand.length) || (a.i - b.i))[0]
            ?? allyCands.sort((a, b) => a.i - b.i)[0]
        if (allyPick) {
            payload.targetIndex = allyPick.i
            payload.targetIndices = [allyPick.i]
        } else payload.action = 'decline'
        return
    }
    if (skillId === 'jiangwei_sp_youfu_first' || skillId === 'jiangwei_sp_youfu_second'
        || skillId === 'wufu_zhonge_target' || skillId === 'huangchengyan_jiezhen_target'
        || skillId === 'yanfuren_sp_channi_target' || skillId === 'yanfuren_sp_channi_duel_target'
        || skillId === 'zhangmancheng_luecheng_target') {
        const nwCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        if (skillId === 'jiangwei_sp_youfu_second') {
            const firstIdx = Number((ctx as any).jiangwei_sp_youfu_actor ?? -1)
            const filtered = nwCands.filter(({ i }) => i !== firstIdx)
            const nwPick = filtered.filter(({ g }) => isEnemy(state, g, playerId))[0] ?? filtered[0]
            if (nwPick) { payload.targetIndex = nwPick.i; payload.targetIndices = [nwPick.i] } else payload.action = 'decline'
            return
        }
        const nwPick = nwCands.filter(({ g }) => isEnemy(state, g, playerId))[0] ?? nwCands[0]
        if (nwPick) {
            payload.targetIndex = nwPick.i
            payload.targetIndices = [nwPick.i]
        } else payload.action = 'decline'
        return
    }
    if (skillId === 'yangzhong_zu_juetu_target') {
        // 绝途：优先逼敌方手牌多/核心角色弃牌
        const cands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const foes = cands.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = [...(foes.length > 0 ? foes : cands)]
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }
    if (skillId === 'yangci_zu_jiandzhi_give') {
        // 谏直：把判定牌交给手牌最少的队友（含自己），缺少牌时优先补队友
        const cands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const mine = cands.filter(({ g }) => !isEnemy(state, g, playerId))
        const pool2 = mine.length > 0 ? mine : cands
        const pick = [...pool2].sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }
    if (skillId === 'yangbiao_zu_jiannan_target') {
        // 间难：摸牌选项给己方缺牌者，弃牌/重铸/失去体力压给敌方
        const opt = Number(ctx.yangbiao_zu_jiannan_option ?? 0)
        const cands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        let pool2
        if (opt === 2) {
            const mine = cands.filter(({ g }) => !isEnemy(state, g, playerId))
            pool2 = (mine.length > 0 ? mine : cands)
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)
        } else {
            const foes = cands.filter(({ g }) => isEnemy(state, g, playerId))
            pool2 = (foes.length > 0 ? foes : cands).sort((a, b) => {
                const aEquip = Object.values(a.g.equip ?? {}).filter(Boolean).length
                    + a.g.hand.filter((c: any) => c.category === 'equipment').length
                const bEquip = Object.values(b.g.equip ?? {}).filter(Boolean).length
                    + b.g.hand.filter((c: any) => c.category === 'equipment').length
                if (opt === 3) return bEquip - aEquip || b.g.hand.length - a.g.hand.length || a.i - b.i
                if (opt === 4) return a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i
                return b.g.hand.length - a.g.hand.length || a.i - b.i
            })
        }
        const pick = pool2[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }
    const enemies = candidates.filter((idx) => isEnemy(state, state.generals[idx], playerId))
    const pick = (enemies.length > 0 ? enemies : candidates)[0]
    if (pick !== undefined) payload.targetIndex = pick
    else payload.action = 'decline'
    return
}





