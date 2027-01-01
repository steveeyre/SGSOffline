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
    SkillTrigger,
    SkillType,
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
    enemyTargetScore,
    fendiDodgeLimit,
    holdsLastHandForAoe,
    hongyuanDrawWorth,
    hongyuanPicks,
    pickDodge,
    pickSharedTarget,
    type SharedTargetPurpose,
    pickSlash,
    pickYiliePair,
    pickZhenshanPartner,
    planPeachSave,
    takeAoeDamageByChoice,
} from './ai-respond-helpers'
import type { GeneralView } from './ai-respond-helpers'
import { pickSkillOption } from './ai-skill-option'
import { aiWeaponCard } from './ai-equip'
import { dodgeHoldValue, teamView } from './ai-forecast'
import { EQUIP_SLOTS, firstFilledSlot, firstHandEquipCard, otherAliveIndex, pickHarvestCard, pickYijiReceiverByNeed, rankEnemies, zhaduoDuelDanger } from './ai-respond-helpers'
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
import { handleReferenceVariantTarget } from './ai-reference-variants'
import { JUEZHI_MIN_GAIN, planJuezhi, xiangfuItemOf, xiangfuItemWanted, xiangfuItemUsable } from './ai-quote-rules'

export { respondSkillPickCard } from './ai-respond-skill-pick'

/** 把具体牌名映射为通用选目标策略（与武将无关；拆/顺、借刀、杀/伤害、其他默认伤害） */
function sharedPurposeOfCardName(name: unknown): SharedTargetPurpose {
    const n = String(name ?? '')
    if (n === String(TrickCardName.DISMANTLE) || n === String(TrickCardName.STEAL)
        || n === 'dismantle' || n === 'steal') return 'dismantle'
    if (n === String(TrickCardName.BORROW_SWORD) || n === 'borrow_sword') return 'borrowHolder'
    if (n === String(BasicCardName.ATTACK) || n === 'attack'
        || n === 'fire_slash' || n === 'thunder_slash') return 'slash'
    return 'damage'
}

/**
 * 同裳（向宠）目标：引擎强制指定一名其他角色（不能放弃）。
 * 优先己方装备最多/最好的队友（双方共享装备效果）；没有队友时必须落到候选敌人，
 * 挑装备最少的敌人，尽量少把己方装备效果送给对面。
 */
export function pickTongshangTarget(state: GameState, playerId: string, candidates: number[]): number | undefined {
    const pool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
    const scoreOf = (g: GeneralInstance): number => {
        const eq = equippedCards(g)
        return eq.length * 100 + eq.reduce((sum, c) => sum + keepValue(c, g), 0)
    }
    const allies = pool
        .filter(({ g }) => !isEnemy(state, g!, playerId))
        .sort((a, b) => scoreOf(b.g!) - scoreOf(a.g!) || a.i - b.i)
    if (allies[0]) return allies[0].i
    const foes = [...pool].sort((a, b) => scoreOf(a.g!) - scoreOf(b.g!) || a.i - b.i)
    return foes[0]?.i
}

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
    // 移势（谋董昭）：先选有场上牌的来源（优先敌方高价值），再选去向（优先自己/队友）
    if (skillId === 'dongzhao_mou_yishi_src') {
        const fieldScore = (idx: number) => {
            const g = state.generals[idx]
            if (!g?.alive) return -1
            const field = [...equippedCards(g), ...(g.judgeZone ?? [])]
            return field.reduce((sum, c) => sum + keepValue(c, g), 0)
        }
        const ranked = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => (isEnemy(state, b.g, playerId) ? 1 : 0) - (isEnemy(state, a.g, playerId) ? 1 : 0)
                || fieldScore(b.i) - fieldScore(a.i) || a.i - b.i)
        if (ranked[0]) { payload.targetIndex = ranked[0].i; payload.targetIndices = [ranked[0].i] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'dongzhao_mou_yishi_dest') {
        const ranked = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => {
                const aOwn = a.i === targetIndex ? 0 : (isEnemy(state, a.g, playerId) ? 2 : 1)
                const bOwn = b.i === targetIndex ? 0 : (isEnemy(state, b.g, playerId) ? 2 : 1)
                return aOwn - bOwn || a.i - b.i
            })
        if (ranked[0]) { payload.targetIndex = ranked[0].i; payload.targetIndices = [ranked[0].i] }
        else payload.action = 'decline'
        return
    }
    // 趋势（郭图）：把“趋”扣给最可能出牌的敌人（优先手牌多）
    if (skillId === 'guotu_qushi_target') {
        const ranked = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => (isEnemy(state, b.g, playerId) ? 1 : 0) - (isEnemy(state, a.g, playerId) ? 1 : 0)
                || b.g.hand.length - a.g.hand.length || a.i - b.i)
        if (ranked[0]) { payload.targetIndex = ranked[0].i; payload.targetIndices = [ranked[0].i] }
        else payload.action = 'decline'
        return
    }
    // 执谏（谋田丰）：优先交给手牌最多的敌人
    if (skillId === 'tianfeng_mou_zhijian_target') {
        const ranked = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => (isEnemy(state, b.g, playerId) ? 1 : 0) - (isEnemy(state, a.g, playerId) ? 1 : 0)
                || b.g.hand.length - a.g.hand.length || a.i - b.i)
        if (ranked[0]) { payload.targetIndex = ranked[0].i; payload.targetIndices = [ranked[0].i] }
        else payload.action = 'decline'
        return
    }
    // 效竭：上一张普通锦囊的合法目标，优先敌方残血/手牌多
    if (skillId === 'tianfeng_mou_xiaojie_resolve_target') {
        const ranked = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => (isEnemy(state, b.g, playerId) ? 1 : 0) - (isEnemy(state, a.g, playerId) ? 1 : 0)
                || a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)
        if (ranked[0]) { payload.targetIndex = ranked[0].i; payload.targetIndices = [ranked[0].i] }
        else payload.action = 'decline'
        return
    }
    // 尊位（闪郭照）：目标决定后续能用哪一项。选「摸牌差 / 搬装备（优先敌方）/ 回体力」
    // 中单项收益最高的角色，不再按座次兜底选到敌人或无用目标。
    if (skillId === 'guozhao_shan_zunwei_target') {
        const zwOwner = state.generals[targetIndex]
        if (!zwOwner?.alive) {
            payload.action = 'decline'
            return
        }
        const zwRemoved = zwOwner.zunweiRemoved ?? []
        const zwEqCount = (g: GeneralInstance) => Object.values(g.equip ?? {}).filter(Boolean).length
        const zwScore = (g: GeneralInstance): number => {
            let best = 0
            if (!zwRemoved.includes(1)) {
                const gain = Math.min(5, g.hand.length - zwOwner.hand.length)
                if (gain > 0) best = Math.max(best, gain * 7)
            }
            if (!zwRemoved.includes(2)) {
                const diff = zwEqCount(g) - zwEqCount(zwOwner)
                if (diff > 0) best = Math.max(best, diff * (isEnemy(state, g, playerId) ? 10 : 5))
            }
            if (!zwRemoved.includes(3)) {
                const delta = Math.min(zwOwner.maxHp - zwOwner.hp, g.hp - zwOwner.hp)
                if (delta > 0) best = Math.max(best, delta * 12 + (zwOwner.hp <= 2 ? 4 : 0))
            }
            return best
        }
        const zwPick = candidates
            .map((i) => ({ i, g: state.generals[i], score: state.generals[i] ? zwScore(state.generals[i]) : 0 }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => b.score - a.score || a.i - b.i)[0]
        if (zwPick) {
            payload.targetIndex = zwPick.i
            payload.targetIndices = [zwPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 劫营（神甘宁）：营不交给高爆发敌人；优先手牌较多的弱威胁敌人（回合结束可夺其手牌），
    // 其次给多刀/缺牌己方队友增援；没有合适目标就留着营（放弃），不硬塞给敌方。
    if (skillId === 'ganning_shen_jieying_give') {
        const jyPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        if (jyPool.length === 0) {
            payload.action = 'decline'
            return
        }
        const jyEnemy = jyPool
            .filter(({ g }) => isEnemy(state, g!, playerId))
            .filter(({ g }) => g!.hand.length >= 2)
            .map(({ i, g }) => {
                const threat = enemyTargetScore(state, g as any)
                    + g!.hand.filter((c) => isSlash(c)).length * 6
                return { i, g: g!, score: g!.hand.length * 10 - Math.max(0, threat - 28) * 0.9 }
            })
            .sort((a, b) => b.score - a.score || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (jyEnemy && jyEnemy.score >= 4) {
            payload.targetIndex = jyEnemy.i
            payload.targetIndices = [jyEnemy.i]
            return
        }
        const jyAlly = jyPool
            .filter(({ g }) => !isEnemy(state, g!, playerId))
            .map(({ i, g }) => {
                const slashN = g!.hand.filter((c) => isSlash(c)).length
                const need = g!.hand.length === 0 ? 6 : g!.hand.length <= 2 ? 2 : 0
                return { i, g: g!, score: slashN * 7 + need }
            })
            .sort((a, b) => b.score - a.score || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (jyAlly && jyAlly.score >= 6) {
            payload.targetIndex = jyAlly.i
            payload.targetIndices = [jyAlly.i]
            return
        }
        payload.action = 'decline'
        return
    }
    // 再起（界孟获）：只给己方角色（含自己）选择机会；敌方只会选摸牌白赚，不选敌方。
    // 至多 X 名，优先手牌少的己方补牌。
    if (skillId === 'menghuo_jie_zaiqi_pick') {
        const mzMax = Math.max(0, Number(ctx.maxPicks ?? ctx.menghuo_jie_zaiqi_count ?? 0))
        const mzAllies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => a.g!.hand.length - b.g.hand.length || a.g!.hp - b.g.hp || a.i - b.i)
            .slice(0, mzMax)
            .map(({ i }) => i)
        if (mzAllies.length > 0) payload.targetIndices = mzAllies
        else payload.action = 'decline'
        return
    }
    // 牙镰（谋祝融）：合格候选里只挑敌人，优先残血、其次手牌少（更难闪）
    if (skillId === 'zhurong_mou_yalian_target') {
        const yaPicks = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.idx - b.idx)
            .map(({ idx }) => idx)
        if (yaPicks.length > 0) payload.targetIndices = yaPicks
        else payload.action = 'decline'
        return
    }
    // 荐才（司马徽）：火计优先给自己，连环优先给另一名友方，避免同时持有两者导致隐士②失效
    if (skillId === 'sima_hui_jiancai') {
        const jcStage = Number(ctx.sima_hui_jiancai_stage ?? 1)
        const jcAlive = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        if (jcAlive.length === 0) return
        const jcScore = ({ i, g }: { i: number; g: NonNullable<typeof jcAlive[number]['g']> }) => {
            const friend = isEnemy(state, g, playerId) ? 0 : 100
            const self = i === targetIndex ? 50 : 0
            const richer = g.hand.length * 2
            const pref = jcStage === 1
                ? self + 20
                : (i === targetIndex ? -40 : self)
            return friend + pref + richer + g.hp
        }
        const pick = [...jcAlive].sort((a, b) => jcScore(b) - jcScore(a) || a.i - b.i)[0]
        payload.targetIndex = pick.i
        payload.targetIndices = [pick.i]
        return
    }
    // 泄机（唐周）第 1 项：优先选择有暗置手牌的敌方角色，其次任意有暗置手牌的候选
    if (skillId === 'tangzhou_xieji_reveal') {
        const txAlive = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        if (txAlive.length === 0) return
        const txScore = ({ i, g }: { i: number; g: NonNullable<typeof txAlive[number]['g']> }) => {
            const rev = new Set(g.revealedCardIds ?? [])
            const hidden = g.hand.filter(c => !rev.has(c.id)).length
            return (isEnemy(state, g, playerId) ? 100 : 0) + hidden * 5 + g.hand.length - i * 0.01
        }
        const pick = [...txAlive].sort((a, b) => txScore(b) - txScore(a) || a.i - b.i)[0]
        payload.targetIndex = pick.i
        payload.targetIndices = [pick.i]
        return
    }
    // 党伐（SP孙鲁班）：从候选里优先挑敌方、牌更多的角色；候选已按剩余手牌和筛过可行解
    if (skillId === 'sunluban_sp_dangfa_pick') {
        const ranked = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .map(({ i, g }) => ({
                i, g,
                enemy: isEnemy(state, g, playerId) ? 1 : 0,
                cards: g.hand.length
                    + Object.values(g.equip ?? {}).filter(Boolean).length
                    + (g.judgeZone?.length ?? 0),
            }))
            .sort((a, b) => b.enemy - a.enemy || b.cards - a.cards || a.i - b.i)
        const pick = ranked[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }
    if (handleReferenceVariantTarget(state, playerId, ctx, targetIndex, candidates, payload)) return
    // 遁世（管宁）：视为使用【杀】的目标由管宁本人选——只打敌人并优先残血，无敌人则放弃
    if (skillId === 'guanning_dunshi_slash_target') {
        const gnFoes = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        if (gnFoes[0]) {
            payload.targetIndex = gnFoes[0].i
            payload.targetIndices = [gnFoes[0].i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 缮垣（张特）：转化【顺手牵羊】只对敌人，优先牌最多的目标
    if (skillId === 'zhangte_shanyuan') {
        const zsPick = candidates.map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => (b.g!.hand.length + Object.values(b.g!.equip ?? {}).filter(Boolean).length)
                - (a.g!.hand.length + Object.values(a.g!.equip ?? {}).filter(Boolean).length) || a.i - b.i)[0]
            ?? candidates.map(i => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)[0]
        if (zsPick) {
            payload.targetIndex = zsPick.i
            payload.targetIndices = [zsPick.i]
        }
        return
    }
    // 益烈（傅肜）：所有手牌当一张多目标【杀】；目标只选敌人，优先残血、其次手牌少（难闪）
    if (skillId === 'furong_yilie') {
        const fyMax = Math.max(1, Number(ctx.maxPicks ?? 1))
        const fyPicks = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.idx - b.idx)
            .slice(0, fyMax)
            .map(({ idx }) => idx)
        if (fyPicks.length > 0) payload.targetIndices = fyPicks
        return
    }
    // 破虏（孙坚 / 界孙坚）：给任意名己方角色各摸牌，只选己方（含主公自己）
    if (skillId === 'sunjian_polu') {
        const plPicks = candidates.filter((idx) => {
            const g = state.generals[idx]
            return !!g?.alive && !isEnemy(state, g, playerId)
        })
        if (plPicks.length > 0) payload.targetIndices = plPicks
        else payload.action = 'decline'
        return
    }
    // 仇隙（陈祗）：卖血后优先补刀残血敌人（残血 > 手牌少难防 > 座次）
    if (skillId === 'chenzhi_chouxi') {
        const cxFoes = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.idx - b.idx)
        const pick = cxFoes[0]?.idx ?? candidates.find((idx) => state.generals[idx]?.alive && idx !== targetIndex)
        if (pick !== undefined) payload.targetIndex = pick
        return
    }
    // 诏兵（何进）：优先点手牌多、手里无【杀】可交的敌方核心，逼其失血或交杀；无合适敌人则放弃剩余次数
    if (skillId === 'hejin_zhaobing_target') {
        const hzChosen = (ctx.hejin_zhaobing_chosen as number[] | undefined) ?? []
        const hzRemaining = Number(ctx.hejin_zhaobing_remaining ?? 0)
        const hzFoes = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ idx, g }) => g?.alive && isEnemy(state, g, playerId) && !hzChosen.includes(idx))
            .map(({ idx, g }) => {
                const hasSlash = g.hand.some((c) => isSlash(c))
                return { idx, g, score: (hasSlash ? 0 : 24) + g.hand.length * 4 + g.hp }
            })
            .sort((a, b) => b.score - a.score || a.idx - b.idx)
        if (hzRemaining <= 0 || !hzFoes[0]) payload.action = 'decline'
        else payload.targetIndex = hzFoes[0].idx
        return
    }
    // 诛宦（何进）：优先选残血敌人（逼其治疗何进或直接斩杀），不误选队友
    if (skillId === 'hejin_zhuhuan_target') {
        const hzTargets = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.idx - b.idx)
        const pick = hzTargets[0]?.idx ?? candidates.find((idx) => state.generals[idx]?.alive && idx !== targetIndex)
        if (pick !== undefined) payload.targetIndex = pick
        return
    }
    // 备诛（孙峻）：剩余一项由 AI 分配——摸牌给己方（自己优先），伤害给敌方残血，弃牌给敌方牌多者
    if (skillId === 'sunjun_beizhu_other') {
        const bzPlan = (ctx.sunjun_beizhu_plan as number[] | undefined) ?? [0, 1, 2]
        const bzPos = Number(ctx.sunjun_beizhu_count ?? -1)
        const bzKind = bzPlan[bzPos] ?? 1
        const ok = candidates.filter((i) => state.generals[i]?.alive)
        const enemies = ok.filter((i) => isEnemy(state, state.generals[i], playerId))
        const friends = ok.filter((i) => !isEnemy(state, state.generals[i], playerId))
        let order: number[] = []
        if (bzKind === 2) {
            // 摸牌：自己优先，其次手牌最少的队友
            order = [...friends].sort((a, b) => (a === targetIndex ? -1 : 0) - (b === targetIndex ? -1 : 0)
                || state.generals[a].hand.length - state.generals[b].hand.length)
        } else if (bzKind === 0) {
            // 受伤：优先打残血敌人；无敌人则在队友里选体力最高的（尽量不伤自己）
            order = enemies.length > 0
                ? [...enemies].sort((a, b) => state.generals[a].hp - state.generals[b].hp
                    || state.generals[b].hand.length - state.generals[a].hand.length)
                : [...friends].sort((a, b) => (a === targetIndex ? 1 : 0) - (b === targetIndex ? 1 : 0)
                    || state.generals[b].hp - state.generals[a].hp)
        } else {
            // 弃牌：拆手牌/装备最多的敌人；无敌人选牌最少的队友
            const cardCount = (i: number) => state.generals[i].hand.length
                + Object.values(state.generals[i].equip).filter(Boolean).length
            order = enemies.length > 0
                ? [...enemies].sort((a, b) => cardCount(b) - cardCount(a) || a - b)
                : [...friends].sort((a, b) => cardCount(a) - cardCount(b))
        }
        const pickIdx = order[0] ?? ok[0]
        if (pickIdx !== undefined) {
            payload.targetIndex = pickIdx
            payload.targetIndices = [pickIdx]
        } else payload.action = 'decline'
        return
    }
    // 惊惧（曹芳）：视为使用的【杀】只打敌人，优先残血、手牌少
    if (skillId === 'caofang_jingju_slash') {
        const cjFoes = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        if (cjFoes[0]) {
            payload.targetIndex = cjFoes[0].i
            payload.targetIndices = [cjFoes[0].i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 抚蛮（马忠）：队友将抚蛮牌视为杀使用——只打敌人，优先残血/手牌少的；没有敌人就放弃
    if (skillId === 'mazhong_fuman_use') {
        const fmFoes = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        if (fmFoes[0]) {
            payload.targetIndex = fmFoes[0].i
            payload.targetIndices = [fmFoes[0].i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 晖云（胡班）：目标角色为被令使用的牌选目标——输出牌打残血敌人，拆/顺挑牌多的敌人
    if (skillId === 'huban_huiyun_use_target') {
        const hyUser = state.generals[targetIndex]
        const hyCard = hyUser?.hand.find(c => c.id === String(ctx.huban_huiyun_use_card ?? ''))
        const hyPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        if (hyPool.length === 0) return
        const hyFoes = hyPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const hyPickFrom = hyFoes.length > 0 ? hyFoes : hyPool.filter(({ i }) => i !== targetIndex)
        const hyBase = hyPickFrom.length > 0 ? hyPickFrom : hyPool
        const hyDismantleLike = hyCard && hyCard.category === CardCategory.TRICK
            && (hyCard.name === TrickCardName.DISMANTLE || hyCard.name === TrickCardName.STEAL)
        const hyPick = [...hyBase].sort((a, b) => {
            if (hyDismantleLike) {
                return (b.g!.hand.length + equippedCards(b.g!).length)
                    - (a.g!.hand.length + equippedCards(a.g!).length) || a.g!.hp - b.g!.hp || a.i - b.i
            }
            return a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i
        })[0]
        if (hyPick) {
            payload.targetIndex = hyPick.i
            payload.targetIndices = [hyPick.i]
        }
        return
    }
    // 化萍（来莺儿阵亡）：人工选继承人，AI 交给己方最强输出（手牌/攻击牌多、存活），不交给敌人
    if (skillId === 'laiyinger_huaping_give') {
        const hpPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const hpAllies = hpPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        const hpScore = (g: GeneralInstance) => g.hand.length * 2 + g.hp
            + g.hand.filter(c => c.category === CardCategory.BASIC && isSlashCard(c)).length * 3
        const hpPick = [...(hpAllies.length > 0 ? hpAllies : hpPool)]
            .sort((a, b) => hpScore(b.g!) - hpScore(a.g!) || a.i - b.i)[0]
        if (hpPick) {
            payload.targetIndex = hpPick.i
            payload.targetIndices = [hpPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 绡舞（来莺儿）：终止角色决定连续参与区间——优先选「令自己摸牌」更多（拿沙）或「敌方自摸」更多（直伤）的前缀
    if (skillId === 'laiyinger_xiaowu_terminator') {
        const dirList = (ctx.laiyinger_xiaowu_dirList as number[] | undefined) ?? candidates
        const owner = state.generals[targetIndex]
        if (dirList.length === 0 || !owner?.alive) return
        let bestIdx = dirList[dirList.length - 1]
        let bestScore = -Infinity
        for (let k = 0; k < dirList.length; k++) {
            let you = 0
            let self = 0
            let selfDrawers = 0
            for (const idx of dirList.slice(0, k + 1)) {
                const actor = state.generals[idx]
                if (!actor?.alive) continue
                const ally = !isEnemy(state, actor, playerId)
                const willSelf = !ally && actor.hp > 1
                if (willSelf) { self++; selfDrawers++ } else { you++ }
            }
            const score = you > self ? 3 + (you - self) : self > you ? 1.5 * selfDrawers + (self - you) : 0
            if (score > bestScore) { bestScore = score; bestIdx = dirList[k] }
        }
        payload.targetIndex = bestIdx
        payload.targetIndices = [bestIdx]
        return
    }
    // 礼赂（曹嵩）：给牌目标优先己方最缺牌的核心输出；没有己方时给敌方最不需要牌/威胁最低的
    if (skillId === 'caosong_lilu_target') {
        const llPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const llAllies = llPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        if (llAllies.length > 0) {
            const llPick = [...llAllies].sort((a, b) => {
                const sa = a.g!.hp + a.g!.hand.filter(c => c.category === CardCategory.BASIC && isSlashCard(c)).length * 2
                const sb = b.g!.hp + b.g!.hand.filter(c => c.category === CardCategory.BASIC && isSlashCard(c)).length * 2
                return a.g!.hand.length - b.g!.hand.length || sb - sa || a.i - b.i
            })[0]
            if (llPick) {
                payload.targetIndex = llPick.i
                payload.targetIndices = [llPick.i]
            }
        } else if (llPool.length > 0) {
            const llPick = [...llPool].sort((a, b) =>
                a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
            payload.targetIndex = llPick.i
            payload.targetIndices = [llPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 威风·阳（星张辽）：目标角色下次伤害 +1——只给敌方目标加伤，不误伤队友；可多选时全选敌方
    if (skillId === 'zhangliao_xing_weifeng') {
        const wfFoes = candidates.filter((i) => {
            const g = state.generals[i]
            return !!g?.alive && isEnemy(state, g, playerId)
        })
        if (wfFoes.length > 0) payload.targetIndices = wfFoes
        else payload.action = 'decline'
        return
    }
    // 威风·阴（星张辽）：优先偷敌方牌最少的目标（更容易拿到关键牌/仅剩的装备）
    if (skillId === 'zhangliao_xing_weifeng_gain') {
        const wgPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId)
                && g.hand.length + equippedCards(g).length > 0)
        const wp = [...wgPool].sort((a, b) => (a.g.hand.length + equippedCards(a.g).length)
            - (b.g.hand.length + equippedCards(b.g).length)
            || equippedCards(b.g).length - equippedCards(a.g).length || a.i - b.i)[0]
        if (wp) payload.targetIndex = wp.i
        else payload.action = 'decline'
        return
    }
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
    // 款塞（牵招）：从多目标牌的目标里选一名——满血时挑手牌最多的（拿牌）；受伤时优先队友（会回血），
    // 其次空手敌人（被迫回血），再其次手牌最多的敌人。
    if (skillId === 'qianzhao_kuansai_target') {
        const ownerIdx = ctx.qianzhao_kuansai_ownerIndex
        const owner = typeof ownerIdx === 'number' ? state.generals[ownerIdx] : undefined
        if (!owner?.alive) return
        const ksPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== owner)
        if (ksPool.length === 0) return
        const wounds = owner.maxHp - owner.hp
        const rankedKs = [...ksPool].sort((a, b) => {
            const allyA = !isEnemy(state, a.g!, playerId) ? 1 : 0
            const allyB = !isEnemy(state, b.g!, playerId) ? 1 : 0
            if (wounds > 0) {
                if (allyA !== allyB) return allyB - allyA
                const emptyA = a.g!.hand.length === 0 ? 1 : 0
                const emptyB = b.g!.hand.length === 0 ? 1 : 0
                if (emptyA !== emptyB) return emptyB - emptyA
            }
            return b.g!.hand.length - a.g!.hand.length || allyB - allyA || a.i - b.i
        })
        if (rankedKs[0]) {
            payload.targetIndex = rankedKs[0].i
            payload.targetIndices = [rankedKs[0].i]
        }
        return
    }
    // 旋风（凌统 / 界凌统）：优先拆敌人关键武器 / 防具与手牌；只挑手里还有牌的目标，
    // 空手敌人不碰；敌方都无牌时才兜底落到有牌队友。
    if (skillId === 'lingtong_xuanfeng') {
        const xfPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const xfCardCount = (g: GeneralInstance) => g.hand.length + equippedCards(g).length * 2
        const xfFoes = xfPool.filter(({ g }) => isEnemy(state, g!, playerId) && xfCardCount(g) > 0)
            .sort((a, b) => xfCardCount(b.g!) - xfCardCount(a.g!) || a.i - b.i)
        const xfAllies = xfPool.filter(({ g }) => !isEnemy(state, g!, playerId) && xfCardCount(g) > 0)
            .sort((a, b) => xfCardCount(b.g!) - xfCardCount(a.g!) || a.i - b.i)
        const xfPick = xfFoes[0] ?? xfAllies[0]
        if (xfPick) {
            payload.targetIndex = xfPick.i
            payload.targetIndices = [xfPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 横槊（曹操 / 界曹操）：优先对敌方魏势力角色出杀；无敌方魏将时，卖血队友（奸雄 / 遗计 /
    // 反馈 / 刚烈 等受伤后拿牌或反伤者）优先于普通队友。
    if (skillId === 'caocao_hengshuo_target') {
        const pool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const hengshuoSellBlood = (g: GeneralInstance): boolean => {
            const def = getGeneralById(g.generalId)
            return (def?.skills ?? []).some(sk => sk.trigger === SkillTrigger.ON_DAMAGE_RECEIVED
                || sk.trigger === SkillTrigger.ON_HP_CHANGED)
        }
        const foes = pool.filter(({ g }) => isEnemy(state, g!, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        const allies = pool.filter(({ g }) => !isEnemy(state, g!, playerId))
            .sort((a, b) => Number(hengshuoSellBlood(b.g!)) - Number(hengshuoSellBlood(a.g!))
                || a.g!.hp - b.g!.hp || a.i - b.i)
        const pick = foes[0] ?? allies[0]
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
    // 才鉴（辛宪英）：只在有手牌的敌人里挑，优先手牌最多者
    if (skillId === 'xinxianying_caijian_target') {
        const cjPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const cjFoes = cjPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const cjPick = (cjFoes.length > 0 ? cjFoes : cjPool)
            .sort((a, b) => b.g!.hand.length - a.g!.hand.length || a.g!.hp - b.g!.hp || a.i - b.i)[0]
        if (cjPick) {
            payload.targetIndex = cjPick.i
            payload.targetIndices = [cjPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 诫节（辛宪英）：高伤害威胁的敌人优先（后续选 deal），否则给残血己方（后续选 take）
    if (skillId === 'xinxianying_jieji_target') {
        const jjCands = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jjThreatOf = (g: GeneralInstance): number =>
            g.hand.filter((c) => isSlashCard(c) || c.name === TrickCardName.DUEL
                || c.name === TrickCardName.FIRE_ATTACK || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS).length * 10
            + (aiWeaponCard(state, g) ? 5 : 0)
        const jjNeedOf = (g: GeneralInstance): number =>
            (g.maxHp - g.hp) * 8 + (g.hp <= 2 ? 14 : 0) + (g.hand.length <= 2 ? 3 : 0)
        const jjPick = [...jjCands].sort((a, b) => {
            const sa = isEnemy(state, a.g, playerId) ? jjThreatOf(a.g) : jjNeedOf(a.g)
            const sb = isEnemy(state, b.g, playerId) ? jjThreatOf(b.g) : jjNeedOf(b.g)
            return sb - sa || a.i - b.i
        }).find(({ g }) => {
            const s = isEnemy(state, g, playerId) ? jjThreatOf(g) : jjNeedOf(g)
            return isEnemy(state, g, playerId) ? s >= 10 : s >= 14
        })
        if (jjPick) {
            payload.targetIndex = jjPick.i
            payload.targetIndices = [jjPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 乱斗池新增主动技的目标选择
    if (skillId === 'shu_zhangliang_jijun_damage' || skillId === 'wangrong_jizhan_target'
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
    // 赋颂（王荣）：只传给体力上限更大的己方队友，优先有爆发能力（杀/伤害牌/武器）的队友
    if (skillId === 'wangrong_fusong_target') {
        const fsPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const fsAlly = fsPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        const fsBurst = (g: any): number =>
            g.hand.filter((c: any) => isSlashCard(c) || c.name === TrickCardName.DUEL
                || c.name === TrickCardName.FIRE_ATTACK || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS).length + (g.equip?.weapon ? 1 : 0)
        const fsPick = fsAlly
            .sort((a, b) => fsBurst(b.g!) - fsBurst(a.g!)
                || (b.g!.maxHp ?? 0) - (a.g!.maxHp ?? 0) || a.i - b.i)[0]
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
    // 授符（张宝）：放置“箓”优先选择敌方，优先牌多/威胁大的敌人；无敌人时选代价最小的队友
    if (skillId === 'zhangbao_shoufu') {
        const sfRank = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => (isEnemy(state, b.g!, playerId) ? 1 : 0) - (isEnemy(state, a.g!, playerId) ? 1 : 0)
                || (b.g!.hand.length + Object.values(b.g!.equip ?? {}).filter(Boolean).length)
                - (a.g!.hand.length + Object.values(a.g!.equip ?? {}).filter(Boolean).length)
                || a.g!.hp - b.g!.hp || a.i - b.i)
        const sfPick = sfRank[0]
        if (sfPick) {
            payload.targetIndex = sfPick.i
            payload.targetIndices = [sfPick.i]
        }
        return
    }
    // 穆穆（孙鲁育）：获得防具挑敌方的防具；弃置装备挑敌方装备价值最高者
    if (skillId === 'sunluyu_mumu') {
        const mmMode = String((ctx as Record<string, unknown>).sunluyu_mumu_mode ?? '')
        const mmRank = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && i !== targetIndex
                && (mmMode === 'gainArmor'
                    ? !!g.equip?.[EquipSlot.ARMOR]
                    : Object.values(g.equip ?? {}).some(Boolean)))
            .map(({ i, g }) => ({
                i, g,
                enemy: isEnemy(state, g!, playerId) ? 1 : 0,
                val: mmMode === 'gainArmor'
                    ? equipCardValue(g!.equip![EquipSlot.ARMOR]!)
                    : Object.values(g!.equip ?? {}).filter(Boolean).reduce((m, c) => Math.max(m, equipCardValue(c!)), 0),
            }))
            .sort((a, b) => b.enemy - a.enemy || b.val - a.val || a.i - b.i)
        const mmPick = mmRank[0]
        if (mmPick) {
            payload.targetIndex = mmPick.i
            payload.targetIndices = [mmPick.i]
        }
        return
    }
    // 舌耕（徐母）：严教目标选择己方队友，优先手牌最少者（同严教）
    if (skillId === 'xumu_shegeng_target') {
        const sgPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g!, playerId))
            .sort((a, b) => (a.g!.hand.length - b.g!.hand.length) || (a.i - b.i))
        if (sgPool[0]) payload.targetIndices = [sgPool[0].i]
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
    // 卸尾（管亥）：视为使用【杀】——选攻击范围内血量最低的敌人，避免超出距离被引擎拒绝
    if (skillId === 'guanhai_xiewan_target') {
        const xwSelf = state.generals[targetIndex]
        const xwRank = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !!xwSelf
                && getAttackRange(xwSelf, g!, state.generals).inRange)
            .sort((a, b) => (isEnemy(state, b.g!, playerId) ? 1 : 0) - (isEnemy(state, a.g!, playerId) ? 1 : 0)
                || a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        if (xwRank[0]) payload.targetIndex = xwRank[0].i
        return
    }
    // 诱阙（管亥）：优先选手牌最多的敌人——若拼赢，他没赢时弃置点数大于拼点牌的手牌损失最大
    if (skillId === 'guanhai_youque_target') {
        const yqRank = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g!.hand.length > 0)
            .sort((a, b) => (isEnemy(state, b.g!, playerId) ? 1 : 0) - (isEnemy(state, a.g!, playerId) ? 1 : 0)
                || b.g!.hand.length - a.g!.hand.length || a.g!.hp - b.g!.hp || a.i - b.i)
        if (yqRank[0]) payload.targetIndex = yqRank[0].i
        return
    }
    // 伏间（曹婴）：观看手牌无代价，尽量看敌方手牌最多者（信息价值最高）
    if (skillId === 'caoying_fujian_target') {
        const fjRank = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => (isEnemy(state, b.g!, playerId) ? 1 : 0) - (isEnemy(state, a.g!, playerId) ? 1 : 0)
                || b.g!.hand.length - a.g!.hand.length || a.i - b.i)
        if (fjRank[0]) payload.targetIndex = fjRank[0].i
        return
    }

    // 踏浪（王濬）：与手牌比自己多 1 张的角色交换。取对方手牌总价值最高者（敌方再加权，
    // 等于把烂牌塞给敌人、换走好牌；无好牌可选时再按座位顺序）。
    if (skillId === 'wangjun_talang_target') {
        const tlRank = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .map(({ i, g }) => ({
                i, g,
                val: (isEnemy(state, g!, playerId) ? 40 : 0)
                    + g!.hand.reduce((sum, c) => sum + keepValue(c, g), 0),
            }))
            .sort((a, b) => b.val - a.val || a.i - b.i)
        if (tlRank[0]) payload.targetIndex = tlRank[0].i
        return
    }
    // 乘流（王濬）：优先与手牌最少的队友交换（把溢出手牌转给最缺牌的队友）；
    // 若只剩敌人可选，则挑手牌总价值最高者换走其好牌。
    if (skillId === 'wangjun_chengliu_target') {
        const clRank = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .map(({ i, g }) => ({
                i, g,
                enemy: isEnemy(state, g!, playerId) ? 1 : 0,
                hand: g!.hand.length,
                val: g!.hand.reduce((sum, c) => sum + keepValue(c, g), 0),
            }))
            .sort((a, b) => a.enemy - b.enemy
                || (a.enemy === 0 ? a.hand - b.hand : b.val - a.val)
                || a.i - b.i)
        if (clRank[0]) payload.targetIndex = clRank[0].i
        return
    }
    // 攒和（费诗）：每一跳的整手交换对象。候选已由引擎按手牌差值过滤；优先敌人，
    // 同阵营时挑手牌多的（换一手更多牌才是牌差收益）。
    if (skillId === 'feishi_zanhe_target') {
        const zhPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => Number(isEnemy(state, b.g!, playerId)) - Number(isEnemy(state, a.g!, playerId))
                || b.g!.hand.length - a.g!.hand.length || a.i - b.i)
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
    // 指逆（王必）：展示三张、重铸两张、弃一张。挑手牌最多的敌人，既保证能展示满三张，
    // 也更容易撞上三张伤害牌触发伤害并翻面；同为敌人时不送队友。
    if (skillId === 'wangbi_zhini') {
        const wzPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g!, playerId))
            .sort((a, b) => (b.g!.hand.length - a.g!.hand.length)
                || (a.g!.hp - b.g!.hp) || (a.i - b.i))
        if (wzPool[0]) payload.targetIndices = [wzPool[0].i]
        else payload.action = 'decline'
        return
    }
    // 辩眉（马伦）：优先挑敌人——拼点赢了选「摸 1」会把他那张拼点牌扣进弃牌堆，等于顺手拆一张；
    // 没有敌人候选时才挑队友（拼点输了损失自己的牌，不伤及队友手牌），取缺牌最少的队友。
    if (skillId === 'malun_bianmei_target') {
        const bmPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const bmFoes = bmPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const bmMates = bmPool.filter(({ g }) => !isEnemy(state, g!, playerId))
            .sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        const bmPick = bmFoes[0] ?? bmMates[0]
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
    if (skillId === 'zhongyao_sp_huomo_trick_target') {
        const hmPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const hmFoes = hmPool.filter(({ g }) => isEnemy(state, g!, playerId))
            .sort((a, b) => (a.g!.hp - b.g!.hp) || (a.i - b.i))
        const hmPick = hmFoes[0] ?? hmPool[0]
        if (hmPick) payload.targetIndices = [hmPick.i]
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
    // 维律（向宠）：装备+回血是给队友的补给，先挑受伤最重的队友，其次挑该装备栏空着的（不会被顶掉），
    // 绝不送给敌人。
    if (skillId === 'xiangchong_weilv_target') {
        const wlSlot = ctx.xiangchong_weilv_slot as EquipSlot | undefined
        const wlPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && !isEnemy(state, g!, playerId) && !kongchengGiftBlocked(state, i))
        const wlPick = wlPool.sort((a, b) => {
            const aw = a.g!.maxHp - a.g!.hp
            const bw = b.g!.maxHp - b.g!.hp
            const aEmpty = wlSlot && !a.g!.equip?.[wlSlot] ? 1 : 0
            const bEmpty = wlSlot && !b.g!.equip?.[wlSlot] ? 1 : 0
            return (bw - aw) || (bEmpty - aEmpty) || (a.i - b.i)
        })[0]
        if (wlPick) payload.targetIndex = wlPick.i
        else payload.action = 'decline'
        return
    }
    // 同裳（向宠）：装备效果与队友共享，优先己方装备最多/最好的队友；
    // 没有队友时引擎仍强制选择（放弃会被驳回），退回到装备最少的候选敌人，尽量少资敌。
    if (skillId === 'xiangchong_tongshang_target') {
        const tsPick = pickTongshangTarget(state, playerId, candidates)
        if (tsPick !== undefined) payload.targetIndex = tsPick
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
    if (skillId === 'lechen_porui_target') {
        // 破锐：选本回合失去牌最多的敌人（失牌越多，视为使用【杀】的张数越多）
        const lcPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
        const lcPick = lcPool.sort((a, b) => (b.g.cardLossCount ?? 0) - (a.g.cardLossCount ?? 0)
            || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (lcPick) payload.targetIndex = lcPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'jiangwei_mou_zhuri') {
        // 逐日：手牌少（≤1 张）时不硬拼；优先找手牌最少、最难有大点牌的敌人
        const zrSelf = state.generals[targetIndex]
        if (!zrSelf || zrSelf.hand.length <= 1) {
            payload.action = 'decline'
            return
        }
        const zrPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const zrFoe = zrPool.filter(({ g }) => isEnemy(state, g, playerId))
        const zrPick = [...zrFoe].sort((a, b) => a.g.hand.length - b.g.hand.length
            || b.g.hp - a.g.hp || a.i - b.i)[0]
        if (zrPick) payload.targetIndex = zrPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'gaolan_jungong_target') {
        // 峻攻：无距离次数限制的杀，优先挑残血、空手（无闪）的敌人，其次少手牌的
        const jgPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jgFoe = jgPool.filter(({ g }) => isEnemy(state, g, playerId))
        const jgPick = (jgFoe.length > 0 ? jgFoe : jgPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (jgPick) payload.targetIndex = jgPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'guanhai_xiewan_target') {
        // 卸尾：视为【杀】优先挑血量最低的敌人
        const ghPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ghFoe = ghPool.filter(({ g }) => isEnemy(state, g, playerId))
        const ghPick = (ghFoe.length > 0 ? ghFoe : ghPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (ghPick) payload.targetIndex = ghPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'guanhai_youque_target') {
        // 诱阙：利用“没赢者弃大点手牌”，优先拼点手牌最多、点大牌多的敌人
        const ghPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ghFoe = ghPool.filter(({ g }) => isEnemy(state, g, playerId))
        const ghPick = (ghFoe.length > 0 ? ghFoe : ghPool)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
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
        // 狂战：拼点收益看胜率与干扰，优先手牌薄的敌人（手牌越少越可能点数低/缺大点），
        // 同手牌数再压血量；已在本回合赢过的对手尽量不重复挑。只有队友有手牌时不硬拼。
        const kzLosers = state.generals[state.activeGeneralIndex]?.dianweiMouKuangzhanLosers ?? []
        const kzPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const kzFoe = kzPool.filter(({ g }) => isEnemy(state, g, playerId))
        const kzPick = kzFoe
            .sort((a, b) => Number(kzLosers.includes(a.i)) - Number(kzLosers.includes(b.i))
                || a.g.hand.length - b.g.hand.length
                || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (kzPick) payload.targetIndex = kzPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'huangzu_shi_duanyang_target') {
        // 断鞅：本阶段结束时用记下的【杀】；只选敌人（不误伤队友），
        // 优先残血可斩杀、其次手牌少（更可能命中）的目标。
        const dyPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const dyFoe = dyPool.filter(({ g }) => isEnemy(state, g, playerId))
        const dyPick = dyFoe
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (dyPick) payload.targetIndex = dyPick.i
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
        // 覆阵：无距离、可打至多三名——铺满存活敌人（横置可传导的优先），不足就用自己人凑（顺手摸牌也是收益）
        const wfMax = Math.max(1, (ctx.maxPicks as number) ?? 3)
        const wfPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const wfFoes = wfPool.filter(({ g }) => isEnemy(state, g, playerId))
        const wfPicks = (wfFoes.length > 0 ? wfFoes : wfPool)
            .sort((a, b) => Number(!!b.g.chained) - Number(!!a.g.chained)
                || a.g.hp - b.g.hp || a.i - b.i)
            .slice(0, wfMax)
            .map(({ i }) => i)
        if (wfPicks.length > 0) payload.targetIndices = wfPicks
        else payload.action = 'decline'
        return
    }
    if (skillId === 'wenyang_sp_fuzhen_secret') {
        // 覆阵的秘密选择：选最想压血/最可能命中的敌人（残血、手牌少优先），
        // 确保第一段打到他拿摸牌，而不是挑手牌最多的赌第二张雷杀落空
        const wsPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const wsFoes = wsPool.filter(({ g }) => isEnemy(state, g, playerId))
        const wsPick = (wsFoes.length > 0 ? wsFoes : wsPool)
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (wsPick) payload.targetIndex = wsPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'guojia_mou_tiandu_use') {
        // 天妒阳：视为使用的锦囊目标。
        // 顺手/过河优先挑牌最多的敌人（装备/判定区也算），决斗挑最脆弱敌人，其他取残血敌人。
        const tdTrick = String(ctx.guojia_mou_tiandu_trick ?? '')
        const tdPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const tdFoe = tdPool.filter(({ g }) => isEnemy(state, g, playerId))
        const tdCards = (x: { g: GeneralInstance }) => x.g.hand.length
            + Object.values(x.g.equip ?? {}).filter(Boolean).length * 3
            + (tdTrick === 'dismantle' ? x.g.judgeZone.length : 0)
        const tdPick = (tdFoe.length > 0 ? tdFoe : tdPool)
            .sort((a, b) => {
                if (tdTrick === 'steal' || tdTrick === 'dismantle') {
                    return tdCards(b) - tdCards(a) || a.g.hp - b.g.hp || a.i - b.i
                }
                if (tdTrick === 'duel') {
                    return a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i
                }
                return a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i
            })[0]
        if (tdPick) payload.targetIndex = tdPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'gongsunzan_mou_jiaodi_extra') {
        // 剿狄（目标范围不小于你）：额外指定一名敌人，优先残血/手牌少；没有敌人不误伤队友
        const jdPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jdFoes = jdPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const jdPick = [...jdFoes].sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
            ?? jdPool.sort((a, b) => b.g!.hp - a.g!.hp || a.i - b.i)[0]
        if (jdPick) payload.targetIndices = [jdPick.i]
        else payload.action = 'decline'
        return
    }
    if (skillId === 'gongsunzan_mou_baojing_target') {
        // 保京：优先把敌人攻击范围压到不大于自己（触发剿狄加伤+拿牌）；没有敌人再给队友加射程
        const bjMe = state.generals[targetIndex]
        const bjPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g, i }) => !!g?.alive && i !== targetIndex)
        if (!bjMe || bjPool.length === 0) return
        const bjFoes = bjPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const bjRange = (g: GeneralInstance) => getAttackRange(g, bjMe, state.generals).range
        if (bjFoes.length > 0) {
            const pick = [...bjFoes].sort((a, b) => {
                const ra = bjRange(a.g!), rb = bjRange(b.g!)
                const pa = (ra > bjMe.hp ? 20 : 0) + (ra - bjMe.hp === 1 ? 10 : 0) + ra
                const pb = (rb > bjMe.hp ? 20 : 0) + (rb - bjMe.hp === 1 ? 10 : 0) + rb
                return pb - pa || a.g!.hp - b.g!.hp || a.i - b.i
            })[0]
            if (pick) payload.targetIndex = pick.i
        } else {
            const pick = [...bjPool].sort((a, b) => bjRange(a.g!) - bjRange(b.g!)
                || b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
            if (pick) payload.targetIndex = pick.i
        }
        return
    }
    if (skillId === 'guanyu_mou_juao') {
        // 倨傲：出杀/AOE 选所有攻击范围内敌人；单点锦囊挑最脆/牌最多的敌人；回复类才选队友
        const jn = String(ctx.guanyu_mou_juao_name ?? 'slash')
        const juaoPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        if (juaoPool.length === 0) {
            payload.action = 'decline'
            return
        }
        const juaoFoes = juaoPool.filter(({ g }) => isEnemy(state, g!, playerId))
        const juaoAllies = juaoPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        let juaoPicks: number[] = []
        if (jn === 'slash' || jn === 'trick:barbarians' || jn === 'trick:arrows') {
            juaoPicks = (juaoFoes.length > 0 ? juaoFoes : juaoAllies)
                .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
                .map(({ i }) => i)
        } else if (jn === 'trick:dismantle' || jn === 'trick:steal') {
            const pick = [...(juaoFoes.length > 0 ? juaoFoes : juaoAllies)]
                .sort((a, b) => (b.g!.hand.length + equippedCards(b.g!).length)
                    - (a.g!.hand.length + equippedCards(a.g!).length) || a.g!.hp - b.g!.hp || a.i - b.i)[0]
            if (pick) juaoPicks = [pick.i]
        } else if (jn === 'trick:duel' || jn === 'trick:fire_attack') {
            const pick = [...(juaoFoes.length > 0 ? juaoFoes : juaoAllies)]
                .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
            if (pick) juaoPicks = [pick.i]
        } else {
            juaoPicks = (juaoAllies.length > 0 ? juaoAllies : juaoFoes).map(({ i }) => i)
        }
        if (juaoPicks.length > 0) {
            payload.targetIndices = juaoPicks
            payload.targetIndex = juaoPicks[0]
        } else {
            payload.action = 'decline'
        }
        return
    }
    if (skillId === 'caoying_lingren_target') {
        // 凌人：多目标时选最容易猜中/最值得加伤的敌人——有伏间明牌优先，其次残血、手牌多
        const lrPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const lrFoes = lrPool.filter(({ g }) => isEnemy(state, g, playerId))
        const lrRevealed = (g: any) => (g.hand ?? []).filter((c: any) => (g.revealedCardIds ?? []).includes(c.id)).length
        const lrPick = (lrFoes.length > 0 ? lrFoes : lrPool)
            .sort((a, b) => Number(lrRevealed(b.g) > 0) - Number(lrRevealed(a.g) > 0)
                || a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (lrPick) payload.targetIndex = lrPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhuji_jiezhu_target') {
        // 竭逐：无距离的多目标【杀】，只打敌人（不拉队友凑数）；优先手牌少/残血更可能命中或击杀的目标
        const jzMax = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const jzPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jzFoes = jzPool.filter(({ g }) => isEnemy(state, g, playerId))
        const jzPicks = jzFoes
            .sort((a, b) => a.g.hand.length - b.g.hand.length
                || a.g.hp - b.g.hp || a.i - b.i)
            .slice(0, jzMax)
            .map(({ i }) => i)
        if (jzPicks.length > 0) payload.targetIndices = jzPicks
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhuji_jianlv' || skillId === 'zhuji_jianlv_again') {
        // 兼虑：1 点直伤，只打残血敌人；没有敌人宁可放弃也不伤队友
        const jlPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jlFoe = jlPool.filter(({ g }) => isEnemy(state, g, playerId))
        const jlPick = jlFoe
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
    // 火厄的分配：展示的牌收进自己手里最稳（点数不足才扣 1 点体力）；
    // 自己不在候选（已阵亡）时补给最缺牌的队友，绝不按座次把牌送给敌人。
    if (skillId === 'mifang_huoe_give') {
        const selfIdx = state.generals.findIndex((g) => g.playerId === playerId)
        if (selfIdx >= 0 && candidates.includes(selfIdx)) {
            payload.targetIndex = selfIdx
            return
        }
        const hmMate = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g!, playerId))
            .sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (hmMate) payload.targetIndex = hmMate.i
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
    // 乘变（SP刘备）：延时拼点后视为决斗，目标只能挑敌人（手牌多的优先）；
    // 没有敌人候选则放弃，不把决斗指向队友。
    if (skillId === 'liubei_sp_chengbian_target') {
        const cbFoe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0 && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (cbFoe) payload.targetIndices = [cbFoe.i]
        else payload.action = 'decline'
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
    // 偕举（文钦）：优先让自己和队友（同阵营/自己）视为出杀，不能让敌方白嫖一次出杀；
    // 没有己方候选时才放弃（不选敌人）
    if (skillId === 'wenqin_xieju') {
        const xjPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const xjOwn = xjPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const xjPicks = xjOwn.map(({ i }) => i)
        if (xjPicks.length > 0) payload.targetIndices = xjPicks
        return
    }
    // 偕举（文钦）的每张虚拟【杀】：按出杀者自己的阵营选敌方目标，优先残血/手牌少的敌人；无敌人时可不出（handler 需要合法索引）
    if (skillId === 'wenqin_xieju_slash') {
        const xjsPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const xjsFoes = xjsPool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)
        const xjsPick = xjsFoes[0]
            ?? [...xjsPool].sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (xjsPick) payload.targetIndex = xjsPick.i
        return
    }
    // 稽疑（管辂）：继续拼点挑手牌最少的敌人（他手里的牌越少，我越可能赢）；
    // 拼点输了自己的牌进弃牌堆，没有敌人候选时直接进入组合，不拿队友陪拼。
    if (skillId === 'guanlu_jiyi_target') {
        const jyFoe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0 && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (jyFoe) payload.targetIndices = [jyFoe.i]
        else payload.action = 'decline'
        return
    }
    // 无胁（卞玥）：一般选敌方菜刀/强命核心换手牌，卸掉其下回合输出；按威胁而非单纯手牌数排序。
    if (skillId === 'bianyue_wuxie') {
        const wxPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const wxDamageNames = [BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
            TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS, TrickCardName.ARROWS]
        const wxThreat = (g: NonNullable<typeof state.generals[number]>) =>
            enemyTargetScore(state, g)
            + g.hand.filter(c => isSlashCard(c) || wxDamageNames.includes(c.name as any)).length * 12
            + g.hand.length * 2
        const wxFoe = wxPool.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => wxThreat(b.g) - wxThreat(a.g) || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        const wxPick = wxFoe ?? wxPool[0]
        if (wxPick) payload.targetIndices = [wxPick.i]
        else payload.action = 'decline'
        return
    }
    // 良姻（界周妃）：①摸牌给队友；②弃牌压敌人关键手牌。
    if (skillId === 'zhoufei_liangyin_out') {
        const lyFoes = candidates.map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        const lyPick = lyFoes ?? candidates.map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (lyPick) payload.targetIndex = lyPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhoufei_liangyin_in') {
        const lyFoe = candidates.map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g) || a.i - b.i)[0]
        if (lyFoe) payload.targetIndex = lyFoe.i
        else payload.action = 'decline'
        return
    }
    // 箜声（界周妃）：用扣置的牌时，伤害牌打敌人，其余配合牌给队友。
    if (skillId === 'zhoufei_kongsheng_use_target') {
        const ksHolder = state.generals[Number(ctx.zhoufei_kongsheng_holderIndex ?? -1)]
        const ksCardId = String(ctx.zhoufei_kongsheng_cardId ?? '')
        const ksCard = [...(ksHolder?.generalPile ?? []), ...(ksHolder?.hand ?? [])].find(c => c.id === ksCardId)
        const ksPool = candidates.map(i => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ksDamage = !!ksCard && (isSlashCard(ksCard)
            || ([TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.DISMANTLE, TrickCardName.STEAL] as string[]).includes(String(ksCard.name)))
        const ksPick = ksDamage
            ? ksPool.filter(({ g }) => isEnemy(state, g, playerId)).sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
                ?? ksPool[0]
            : ksPool.filter(({ g }) => !isEnemy(state, g, playerId)).sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
                ?? ksPool[0]
        if (ksPick) payload.targetIndex = ksPick.i
        else payload.action = 'decline'
        return
    }
    // 诈夺（赵云）：优先都选敌人并各拿一张牌；把更低血/缺手牌/更危险的决斗对象安排为【杀】目标，
    // 让另一名低决斗风险的敌人去发起【决斗】
    if (skillId === 'zhaoyun_zhaduo' || skillId === 'zhaoyun_zhaduo_slash') {
        const zdPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        if (zdPool.length === 0) {
            payload.action = 'decline'
            return
        }
        const zdFoes = zdPool.filter(({ g }) => isEnemy(state, g, playerId))
        // 至少要有两名敌人可拿牌；只有一名敌人时不拉队友凑数
        const zdList = zdFoes.length >= 2 ? zdFoes : []
        if (skillId === 'zhaoyun_zhaduo_slash') {
            const zdSlashScore = ({ g }: { g: GeneralView }) => {
                const cardCount = g.hand.length + equippedCards(g).length
                return (isEnemy(state, g, playerId) ? 20 : 0)
                    + (g.hp <= 1 ? 10 : 0)
                    - g.hp * 4 - cardCount * 2 + zhaduoDuelDanger(g) * 2
            }
            if (zdList.length === 0) { payload.action = 'decline'; return }
            const zdPick = [...zdList].sort((a, b) => zdSlashScore(b) - zdSlashScore(a)
                || a.i - b.i)[0]
            payload.targetIndex = zdPick.i
            return
        }
        const zdPicks = [...zdList]
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length)
                || zhaduoDuelDanger(a.g) - zhaduoDuelDanger(b.g)
                || a.i - b.i)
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
    // 登锋（谋张辽）：选项1/背水都是把敌人装备区的牌挪到其手牌区（削弱装备流），优先装备最多的敌人；
    // 兜底不再按座次取首个敌人，同样按装备数排序；选项2（拿【杀】）目标无关，仍只落敌人。
    if (skillId === 'zhangliao_mou_dengfeng_target') {
        const dfPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const dfRank = (a: { i: number; g: GeneralInstance }, b: { i: number; g: GeneralInstance }) =>
            equippedCards(b.g).length - equippedCards(a.g).length
            || a.g.hp - b.g.hp || a.i - b.i
        if (String(ctx.zhangliao_mou_dengfeng_mode ?? '') === 'equip') {
            const withEquip = dfPool
                .filter(({ g }) => isEnemy(state, g, playerId) && equippedCards(g).length > 0)
                .sort(dfRank)
            if (withEquip.length > 0) {
                payload.targetIndex = withEquip[0].i
                return
            }
        }
        const dfFoes = dfPool.filter(({ g }) => isEnemy(state, g, playerId)).sort(dfRank)
        const dfPick = dfFoes[0] ?? [...dfPool].sort(dfRank)[0]
        if (dfPick) payload.targetIndex = dfPick.i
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
    // 明鉴（曹叡）：全部手牌交给一名队友，优先给下回合能把牌转化为输出的核心（多刀/加伤牌/武器）
    if (skillId === 'caorui_mingjian') {
        const mjOwner = state.generals[targetIndex]
        const mjScore = (g: GeneralInstance) => {
            const burst = g.hand.filter(c => isSlash(c) || c.name === TrickCardName.DUEL
                || c.name === TrickCardName.FIRE_ATTACK || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS).length
            const overflowPenalty = g.hand.length > g.hp + 1 ? -6 : 4
            return burst * 4 + (g.equip?.weapon ? 4 : 0) + overflowPenalty + g.hp
        }
        const mjMates = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && g !== mjOwner && !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
            .sort((a, b) => mjScore(b.g) - mjScore(a.g) || a.i - b.i)
        if (mjMates.length > 0) payload.targetIndex = mjMates[0].i
        else payload.action = 'decline'
        return
    }    // 恢拓（曹叡）：令一名角色判定，红回血、黑摸牌——只能给自己或队友。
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
        const pick = pickSharedTarget(state, playerId, candidates, 'borrowHolder')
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
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        if (ctx.kuailiang_shenshi_yang as boolean) {
            // 阳：选 k 人时每人摸至 5-k 张——枚举人数取总补牌最大，只给缺牌的己方
            const allies = pool
                .filter(({ g }) => !isEnemy(state, g, playerId) && g.hand.length < 4)
                .sort((a, b) => a.g.hand.length - b.g.hand.length
                    || a.g.hp - b.g.hp || a.i - b.i)
            if (allies.length === 0) {
                payload.action = 'decline'
                return
            }
            let bestGain = 0
            let bestPicks: number[] = []
            for (let k = 1; k <= Math.min(4, allies.length); k++) {
                const goal = 5 - k
                const chosen = allies.slice(0, k)
                if (chosen.some(({ g }) => g.hand.length >= goal)) continue
                const gain = chosen.reduce((sum, { g }) => sum + (goal - g.hand.length), 0)
                if (gain > bestGain) {
                    bestGain = gain
                    bestPicks = chosen.map(({ i }) => i)
                }
            }
            if (bestPicks.length > 0) payload.targetIndices = bestPicks
            else payload.action = 'decline'
            return
        }
        // 阴：先弃牌再对其中手牌唯一最多者造成伤害。只选一名手牌最多者，
        // 其余只带上手牌至少少 2 张的敌人，避免弃牌后并列最多而丢掉伤害。
        const foes = pool
            .filter(({ g }) => isEnemy(state, g, playerId) && g.hand.length > 0)
        if (foes.length === 0) {
            payload.action = 'decline'
            return
        }
        const maxHand = Math.max(...foes.map(({ g }) => g.hand.length))
        const top = foes
            .filter(({ g }) => g.hand.length === maxHand)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        const extras = foes
            .filter(({ g }) => g.hand.length <= maxHand - 2)
            .sort((a, b) => b.g.hand.length - a.g.hand.length
                || a.g.hp - b.g.hp || a.i - b.i)
        payload.targetIndices = [top.i, ...extras.map(({ i }) => i)]
        return
    }
    // 伏匿（张任）：每轮分配【影】优先给自己（可弃影触发无距离/不可响应），其次手牌最少的队友。
    if (skillId === 'zhangren_funi_target') {
        const pool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const own = pool.find(({ i }) => i === targetIndex)
        const ally = pool.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        const pick = own ?? ally ?? pool[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 穿心（张任）：优先选择本回合回复过体力最多、其次残血/少手牌的敌方目标。
    if (skillId === 'zhangren_chuanxin_target') {
        const pool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const foe = pool.filter(({ g }) => isEnemy(state, g, playerId)).sort((a, b) => {
            const ha = (a.g as any).zhangrenHealTurn === state.turnSerial ? ((a.g as any).zhangrenHealAmount ?? 0) : 0
            const hb = (b.g as any).zhangrenHealTurn === state.turnSerial ? ((b.g as any).zhangrenHealAmount ?? 0) : 0
            return hb - ha || a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i
        })
        if (foe[0]) payload.targetIndex = foe[0].i
        else payload.action = 'decline'
        return
    }
    // 知略（星张郃）：视为【杀】打最脆的敌人（优先残血/少手牌）；
    // 移动牌时：己方/自己判定区的延时锦囊贴给敌方核心，敌方装备搬到己方（自己优先）。
    if (skillId === 'zhanghe_xing_zhilue_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        if (ctx.zhanghe_xing_zhilue_slash === true) {
            const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)
            const chosen = foes[0] ?? pool[0]
            if (chosen) payload.targetIndex = chosen.i
            else payload.action = 'decline'
            return
        }
        const srcIdx = Number((ctx as any).zhanghe_xing_zhilue_moveSource ?? -1)
        const cardId = String((ctx as any).zhanghe_xing_zhilue_moveCardId ?? '')
        const src = state.generals[srcIdx]
        const movedCard = src ? [...src.judgeZone, ...Object.values(src.equip).filter(Boolean) as any[]]
            .find((c: any) => c?.id === cardId) : undefined
        const srcIsEnemy = !!src && isEnemy(state, src, playerId)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const friends = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        let chosen: { i: number; g: any } | undefined
        if (srcIsEnemy) {
            const isJudge = !!src?.judgeZone.some((c) => c.id === cardId)
            // 敌方的延时锦囊只能转贴给其他敌方（不能接给自己）；敌方装备则搬给自己/友方
            chosen = isJudge
                ? [...foes].sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0] ?? friends[0]
                : friends.find(({ i }) => i === targetIndex) ?? friends[0] ?? pool[0]
        } else {
            const isJudge = !!src?.judgeZone.some((c) => c.id === cardId)
            chosen = isJudge
                ? [...foes].sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
                : friends.find(({ i }) => i === targetIndex) ?? friends[0] ?? pool[0]
        }
        if (chosen) payload.targetIndex = chosen.i
        else payload.action = 'decline'
        return
    }    // 求心（族王沦）/ 抚循转化杀：都指向敌人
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
    if (skillId === 'wuyi_benxi_target') {
        // 奔袭选角：选攻击范围能覆盖最多敌人的其他角色；同覆盖数优先队友，其次血量更稳者。
        // 本轮后续【杀】/普通锦囊的额外目标都只能落在该角色攻击范围内，所以不是随便选人。
        const pool = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => !!g?.alive && i !== targetIndex)
        const benxiScore = (_i: number, g: NonNullable<typeof state.generals[number]>): number => {
            const coveredFoes = state.generals.filter(t => t.alive && t !== g && t !== state.generals[targetIndex]
                && isEnemy(state, t, playerId)
                && getAttackRange(g, t, state.generals).inRange).length
            const coveredAllies = state.generals.filter(t => t.alive && t !== g && t !== state.generals[targetIndex]
                && !isEnemy(state, t, playerId)
                && getAttackRange(g, t, state.generals).inRange).length
            return coveredFoes * 10 - coveredAllies + (isEnemy(state, g, playerId) ? 0 : 2)
        }
        const pick = pool.sort((a, b) => benxiScore(b.i, b.g) - benxiScore(a.i, a.g)
            || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) payload.targetIndex = pick.i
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
        if (mode === 'three') {
            // 增益（摸牌+2、杀上限+1）：优先队友，挑手牌厚者（多摸牌 / 多杀上限给到有牌可用的人）；无队友才落到存活候选
            const pick = (allies.length > 0 ? allies : pool)
                .sort((a, b) => b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
            if (pick) payload.targetIndex = pick.i
            else payload.action = 'decline'
            return
        }
        // 负面效果：优先敌人。'two' 杀上限-1 对靠【杀】输出的菜刀最伤，叠加威胁分排序；
        // 'low' 准备阶段弃一张手牌，挑手牌厚的敌人削其手牌。无敌人时兜底到存活候选。
        const slashDeps = (g: GeneralInstance): number =>
            g.hand.filter(isSlash).length + (aiWeaponCard(state, g) ? 2 : 0)
        const foeRank = (a: { i: number; g: GeneralInstance | undefined }, b: { i: number; g: GeneralInstance | undefined }): number => {
            const ga = a.g!, gb = b.g!
            if (mode === 'two') {
                const score = (g: GeneralInstance) => enemyTargetScore(state, g) + slashDeps(g) * 3
                return score(gb) - score(ga) || gb.hand.length - ga.hand.length || a.i - b.i
            }
            return gb.hand.length - ga.hand.length || gb.hp - ga.hp || a.i - b.i
        }
        const pick = (foes.length > 0 ? foes : pool).sort(foeRank)[0]
        if (pick) payload.targetIndex = pick.i
        else payload.action = 'decline'
        return
    }
    // 营说（SP陈登）：只挑敌方角色，优先牌厚/装备多且残血的，逼其交牌或吃伤害
    if (skillId === 'chendeng_sp_yingshuo_target') {
        const ysOwner = state.generals[targetIndex]
        const ysPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const ysFoes = ysOwner ? ysPool.filter(({ g }) => g!.faction !== ysOwner.faction) : []
        const ysPick = [...(ysFoes.length > 0 ? ysFoes : ysPool)]
            .sort((a, b) => {
                const score = (g: GeneralInstance) => g.hand.length + equippedCards(g).length * 2 + (g.hp <= 1 ? 6 : 0)
                return score(b.g!) - score(a.g!) || a.i - b.i
            })[0]
        if (ysPick && (!ysOwner || ysPick.g!.faction !== ysOwner.faction)) {
            payload.targetIndex = ysPick.i
            payload.targetIndices = [ysPick.i]
        } else payload.action = 'decline'
        return
    }    // 共谋（势桓阶）：换牌对象——空手时白嫖敌方最多牌；否则只在能换到明显更厚/更防御的牌时发动，
// 优先敌人大手牌（削弱其防御）或手握多张防御牌的队友补强自己，手牌本来很好时不强行换。
    if (skillId === 'huanjie_shi_gongmou') {
        const gmSelf = state.generals[targetIndex]
        const gmPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g, i }) => !!g?.alive && i !== targetIndex)
        if (!gmSelf || gmPool.length === 0) {
            payload.action = 'decline'
            return
        }
        const gmDef = (g: GeneralInstance) => g.hand.filter((c) => isPeach(c) || isDodge(c)
            || c.name === TrickCardName.NEGATE).length
        const gmValue = (g: GeneralInstance) => g.hand.reduce((sum, c) => sum + keepValue(c), 0)
        const gmFoes = gmPool.filter(({ g }) => g!.faction !== gmSelf.faction)
        const gmAllies = gmPool.filter(({ g }) => g!.faction === gmSelf.faction)
        if (gmSelf.hand.length === 0) {
            const gmPickFoe = [...gmFoes].sort((a, b) => b.g!.hand.length - a.g!.hand.length
                || gmValue(b.g!) - gmValue(a.g!) || a.i - b.i)[0]
            if (gmPickFoe && gmPickFoe.g!.hand.length > 0) {
                payload.targetIndex = gmPickFoe.i
                payload.targetIndices = [gmPickFoe.i]
            } else payload.action = 'decline'
            return
        }
        const gmEnemyPick = gmFoes
            .map(({ i, g }) => ({
                i,
                score: (g!.hand.length - gmSelf.hand.length) * 10
                    + (gmValue(g!) - gmValue(gmSelf)) / 18,
            }))
            .filter(({ score }) => score >= 16)
            .sort((a, b) => b.score - a.score)[0]
        const gmMeDef = gmDef(gmSelf)
        const gmAllyPick = gmMeDef <= 1
            ? gmAllies.map(({ i, g }) => ({
                i,
                score: (gmDef(g!) - gmMeDef) * 12
                    + (g!.hand.length - gmSelf.hand.length) * 3
                    + (gmValue(g!) - gmValue(gmSelf)) / 25,
            })).filter(({ score }) => score >= 18)
                .sort((a, b) => b.score - a.score)[0]
            : undefined
        const gmBest = gmEnemyPick && (!gmAllyPick || gmEnemyPick.score >= gmAllyPick.score)
            ? { i: gmEnemyPick.i, score: gmEnemyPick.score }
            : gmAllyPick
        if (gmBest) {
            payload.targetIndex = gmBest.i
            payload.targetIndices = [gmBest.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
// 传舆（胡烈）：只把“舆”传给己方能配合出牌的队友（优先菜刀/有武器的核心），不传给敌人
    if (skillId === 'hulie_chuanyu_target') {
        const hlOwner = state.generals[targetIndex]
        const hlPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const hlAllies = hlOwner
            ? hlPool.filter(({ g, i }) => i !== targetIndex && g!.faction === hlOwner.faction)
            : []
        const hlPick = [...(hlAllies.length > 0 ? hlAllies : hlPool.filter(({ g }) => !hlOwner || g!.faction === hlOwner.faction))]
            .sort((a, b) => {
                const score = (g: GeneralInstance) => g.hand.filter((c) => isSlashCard(c)).length * 4
                    + (g.equip?.weapon ? 6 : 0) + g.hand.length
                return score(b.g!) - score(a.g!) || a.i - b.i
            })[0]
        if (hlPick && hlOwner && hlPick.g!.faction === hlOwner.faction) {
            payload.targetIndex = hlPick.i
            payload.targetIndices = [hlPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 传舆结束（胡烈）：所有拿过舆的角色依次出杀——只指定敌人，优先残血/手牌少的目标
    if (skillId === 'hulie_chuanyu_end_target') {
        const hlEndOwner = state.generals[targetIndex]
        const hlEndFoes = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !!hlEndOwner && g.faction !== hlEndOwner.faction)
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        if (hlEndFoes[0]) {
            payload.targetIndex = hlEndFoes[0].i
            payload.targetIndices = [hlEndFoes[0].i]
        } else {
            payload.action = 'decline'
        }
        return
    }
// 利驭（谋吕布）：由受伤角色指定另一名角色与谋吕布决斗。
    // 受伤角色当然挑自己的敌人（即谋吕布的队友）去撞决斗，优先手牌少/血少/断杀的人。
    if (skillId === 'lvbu_mou_liyu_duel') {
        const lyDuelVictim = state.generals[targetIndex]
        const lyDuelPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        if (!lyDuelVictim || lyDuelPool.length === 0) {
            payload.action = 'decline'
            return
        }
        const lyVictimFoes = lyDuelPool.filter(({ g }) => g.faction !== lyDuelVictim.faction)
        const lyDuelPick = [...(lyVictimFoes.length > 0 ? lyVictimFoes : lyDuelPool)]
            .sort((a, b) => {
                const slA = a.g!.hand.filter((c) => isSlashCard(c)).length
                const slB = b.g!.hand.filter((c) => isSlashCard(c)).length
                return slA - slB || a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i
            })[0]
        if (lyDuelPick) {
            payload.targetIndex = lyDuelPick.i
            payload.targetIndices = [lyDuelPick.i]
        } else {
            payload.action = 'decline'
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
        // 先辅：通常绑定己方核心队友（更耐打/手牌更厚），避免把自己和残血队友一起拖进濒死；无队友才考虑敌人
        const xfPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g, i }) => !!g?.alive && i !== targetIndex)
        const xfAllies = xfPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        const xfPick = [...(xfAllies.length > 0 ? xfAllies : xfPool)]
            .sort((a, b) => (b.g!.maxHp * 2 + b.g!.hp + b.g!.hand.length)
                - (a.g!.maxHp * 2 + a.g!.hp + a.g!.hand.length) || a.i - b.i)[0]
        if (xfPick) payload.targetIndex = xfPick.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caomao_fensi') {
        // 忿肆：2 血且未用决讨时主动打自己压到 1 血开限定技；否则优先打体力最高的敌人
        const fOwner = state.generals[(ctx.caomao_fensi_owner as number) ?? targetIndex]
        if (!fOwner?.alive) return
        const fSelfIdx = state.generals.indexOf(fOwner)
        const valid = candidates.filter((i) => state.generals[i]?.alive)
        const jtSpent = (fOwner.usedLimitedSkills ?? []).includes('caomao_juetao')
        if (fOwner.hp === 2 && !jtSpent && valid.includes(fSelfIdx)) {
            payload.targetIndex = fSelfIdx
            return
        }
        const foes = valid
            .filter((i) => isEnemy(state, state.generals[i], playerId))
            .sort((a, b) => state.generals[b].hp - state.generals[a].hp || a - b)
        if (foes.length > 0) payload.targetIndex = foes[0]
        else if (valid.includes(fSelfIdx)) payload.targetIndex = fSelfIdx
        else if (valid[0] !== undefined) payload.targetIndex = valid[0]
        return
    }
    if (skillId === 'caochun_shanjia_slash') {
        // 缮甲虚拟杀不计次数：优先补刀残血、手牌少的敌人，而不是按座位第一个
        const foes = candidates
            .filter((i) => state.generals[i]?.alive && isEnemy(state, state.generals[i], playerId))
            .map((i) => ({ i, g: state.generals[i] }))
            .sort((a, b) => (a.g.hp - b.g.hp) || (a.g.hand.length - b.g.hand.length) || (a.i - b.i))
        if (foes.length > 0) payload.targetIndex = foes[0].i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caiwenji_sp_chenqing') {
        // 陈情选人：优先有「摸牌/弃牌额外收益」的队友（孙尚香/步骘/诸葛瑾/凌统/邓艾/界夏侯惇等），
        // 其次手牌多、花色分散的队友（凑齐四花色救活概率高）；不给手牌空的敌人
        const synergyIds = [
            'sunshangxiang_xiaoji', 'sunshangxiang_jie_xiaoji', 'sunshangxiang_sp_xiaoji',
            'buzhi_dingpan', 'zhugejin_huanshi', 'lingtong_xuanfeng',
            'dengai_tuntian', 'xiahoudun_jie_qingjian',
        ]
        const allies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .map(({ i, g }) => {
                const synergy = synergyIds.filter((sid) => knowsSkill(g, sid)).length
                const suits = new Set((g.hand ?? []).map((c) => c.suit)).size
                return { i, g, synergy, suits }
            })
            .sort((a, b) => (b.synergy - a.synergy) || (b.suits - a.suits)
                || (b.g.hand.length - a.g.hand.length) || (a.i - b.i))
        if (allies.length > 0) payload.targetIndex = allies[0].i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'baoxin_yimou_give') {
        // 毅谋递牌：只交给队友，优先手牌更少、更需要补牌的队友，不把牌送给敌人
        const bxFrom = Number(ctx.baoxin_yimou_fromIndex ?? -1)
        const allies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => i !== bxFrom && g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)
        if (allies.length > 0) payload.targetIndex = allies[0].i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'xizhicai_chouce_red') {
        // 筹策红：优先令先辅目标摸两张（而不是任意角色摸一张）；先辅目标不在场再给自己，其次手牌最少的友方
        const czOwner = state.generals[targetIndex]
        const czXianfu = czOwner?.xianfuIndex
        let czRed: number | undefined
        if (czXianfu !== undefined && candidates.includes(czXianfu) && state.generals[czXianfu]?.alive) {
            czRed = czXianfu
        } else if (candidates.includes(targetIndex) && state.generals[targetIndex]?.alive) {
            czRed = targetIndex
        } else {
            czRed = candidates
                .map((i) => ({ i, g: state.generals[i] }))
                .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
                .sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]?.i
                ?? candidates.find(i => !!state.generals[i]?.alive)
        }
        if (czRed !== undefined) payload.targetIndex = czRed
        return
    }
    if (skillId === 'xizhicai_chouce_black') {
        // 筹策黑：优先拆敌方延时锦囊/关键装备/手牌，其次拆敌方一般牌；自己的牌是最后选项
        const czBlack = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .map(({ i, g }) => {
                const judge = g!.judgeZone?.length ?? 0
                const equips = equippedCards(g!).length
                const enemy = isEnemy(state, g!, playerId)
                const self = i === targetIndex
                const score = enemy ? 100 + judge * 50 + equips * 15 + g!.hand.length
                    : self ? 10 : 0
                return { i, g, score, enemy, judge, equips }
            })
            .sort((a, b) => b.score - a.score
                || (b.enemy ? 1 : 0) - (a.enemy ? 1 : 0)
                || b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
        if (czBlack) payload.targetIndex = czBlack.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'caiwenji_sp_moshi_use') {
        const moshiName = String(ctx.caiwenji_sp_moshi_name ?? '')
        const foes = candidates
            .filter((i) => state.generals[i]?.alive && isEnemy(state, state.generals[i], playerId))
            .map((i) => ({ i, g: state.generals[i] }))
        if (foes.length === 0) { payload.action = 'decline'; return }
        // 顺手/过河挑有牌可拿的敌人；杀/决斗/火攻/延时锦囊挑最脆（血少、牌少）的敌人
        const isStealLike = moshiName === TrickCardName.STEAL || moshiName === TrickCardName.DISMANTLE
        const ranked = foes.sort((a, b) => {
            if (isStealLike) {
                const ac = a.g.hand.length + EQUIP_SLOTS.filter(s => a.g.equip?.[s]).length
                const bc = b.g.hand.length + EQUIP_SLOTS.filter(s => b.g.equip?.[s]).length
                if (ac !== bc) return bc - ac
            } else {
                if (a.g.hp !== b.g.hp) return a.g.hp - b.g.hp
                if (a.g.hand.length !== b.g.hand.length) return a.g.hand.length - b.g.hand.length
            }
            return a.i - b.i
        })
        payload.targetIndex = ranked[0].i
        return
    }
    if (skillId === 'caiwenji_sp_linglong_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const allies = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const pick = (allies.length > 0 ? allies : pool)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else {
            payload.action = 'decline'
        }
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
    if (skillId === 'yujin_jie_zhenjun_target') {
        // 镇军：只挑敌人，优先手牌远超体力（X 大）且装备多的目标
        const yjScore = (g: any) => Math.max(1, g.hand.length - g.hp) * 10
            + Object.values(g.equip ?? {}).filter(Boolean).length * 6
        const fo = candidates
            .filter(idx => { const g = state.generals[idx]; return g?.alive && isEnemy(state, g, playerId) })
            .sort((a, b) => yjScore(state.generals[b]) - yjScore(state.generals[a])
                || state.generals[a].hp - state.generals[b].hp || a - b)
        if (fo.length > 0) payload.targetIndex = fo[0]
        return
    }
    if (skillId === 'ganning_sp_fenwei_target') {
        // 奋威：只选敌人，优先残血、手牌少（更缺【闪】）的目标
        const fo = candidates
            .filter(idx => { const g = state.generals[idx]; return g?.alive && isEnemy(state, g, playerId) })
            .sort((a, b) => state.generals[a].hp - state.generals[b].hp
                || state.generals[a].hand.length - state.generals[b].hand.length || a - b)
        if (fo.length > 0) payload.targetIndex = fo[0]
        return
    }
    if (skillId === 'hanhaoshihuan_shenduan') {
        // 慎断：兵粮寸断只给敌人；优先判定区没有同名兵粮的目标，其次手牌越多越怕被锁摸牌
        const foes = candidates
            .filter(idx => { const g = state.generals[idx]; return g?.alive && isEnemy(state, g, playerId) })
            .sort((a, b) => {
                const ga = state.generals[a], gb = state.generals[b]
                const da = (ga.judgeZone ?? []).some(c => c.name === TrickCardName.SUPPLY_SHORTAGE) ? 1 : 0
                const db = (gb.judgeZone ?? []).some(c => c.name === TrickCardName.SUPPLY_SHORTAGE) ? 1 : 0
                return da - db || gb.hand.length - ga.hand.length || a - b
            })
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
    // 残肆（笮融）：令敌人先回血再依次吃苦，优先手牌少（难响应）/体力低的目标；无敌人时选己方高血者
    if (skillId === 'zerong_cansi_target') {
        const csPool = candidates.filter((idx) => state.generals[idx]?.alive)
        const csFoes = csPool.filter((idx) => isEnemy(state, state.generals[idx], playerId))
            .sort((a, b) => state.generals[a].hand.length - state.generals[b].hand.length
                || state.generals[a].hp - state.generals[b].hp || a - b)[0]
        const csAlly = csPool.filter((idx) => !isEnemy(state, state.generals[idx], playerId))
            .sort((a, b) => state.generals[b].hp - state.generals[a].hp || a - b)[0]
        const csPick = csFoes ?? csAlly
        if (csPick !== undefined) payload.targetIndex = csPick
        return
    }
    // 绮胄（势贺齐）：优先标记敌人手牌（手牌最多者），无敌人有手牌时选自己/队友
    if (skillId === 'heqi_shi_qizhou_target') {
        const qzPool = candidates.filter((idx) => {
            const g = state.generals[idx]
            return !!g?.alive && g.hand.length > 0
        })
        const qzFoe = qzPool.filter((idx) => isEnemy(state, state.generals[idx], playerId))
            .sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length
                || state.generals[a].hp - state.generals[b].hp)[0]
        const qzSelf = qzPool.find((idx) => idx === state.activeGeneralIndex) ?? qzPool[0]
        const qzPick = qzFoe ?? qzSelf
        if (qzPick !== undefined) payload.targetIndex = qzPick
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
        // 节命：选项1要手牌少者补牌 / 手牌超多敌人弃到 X；选项2只给己方摸两张（并争取让荀彧再摸一张）
        const jmMode = (ctx.xunyu_jieming_mode as number | undefined) === 2 ? 2 : 1
        const owner = state.generals[targetIndex]
        const scored = candidates
            .map((idx) => {
                const g = state.generals[idx]
                if (!g?.alive) return null
                const friendly = idx === targetIndex || !isEnemy(state, g, playerId)
                const x = Math.min(g.maxHp, 5)
                if (jmMode === 2) {
                    if (!friendly) return null
                    return { idx, score: 2 + (g.hand.length + 2 < g.maxHp ? 1 : 0), friendly }
                }
                const score = friendly ? x - g.hand.length : g.hand.length - x
                return { idx, score, friendly }
            })
            .filter((x): x is { idx: number; score: number; friendly: boolean } => !!x)
        const best = scored
            .filter(x => x.score > 0)
            .sort((a, b) => b.score - a.score || Number(b.friendly) - Number(a.friendly) || a.idx - b.idx)[0]
        if (best) payload.targetIndex = best.idx
        else if (jmMode === 2) {
            const fallback = scored.find(x => x.idx === targetIndex) ?? scored[0]
            if (fallback) payload.targetIndex = fallback.idx
            else if (owner && candidates.length > 0) payload.targetIndex = candidates[0]
        } else if (owner && candidates.length > 0) payload.targetIndex = candidates[0]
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
        // 秉壹：只给己方，优先受伤/手牌少的队友（展示手牌后按需求补牌）
        const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
        const friends = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .map(({ idx, g }) => ({ idx, need: (g.maxHp - g.hp) * 3 + Math.max(0, 4 - g.hand.length) * 2 }))
            .sort((a, b) => b.need - a.need || a.idx - b.idx)
        payload.targetIndices = friends.slice(0, max).map(({ idx }) => idx)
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
        // 放权：把额外回合交给能打爆发的队友（手里有杀/锦囊优先），别给只有防御牌的不动白
        const friend = candidates
            .filter((idx) => !kongchengGiftBlocked(state, idx))
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .map(({ idx, g }) => ({
                idx,
                score: g.hand.filter(c => isSlashCard(c) || c.category === CardCategory.TRICK).length * 6
                    + g.hand.length * 2 + (g.maxHp - g.hp),
            }))
            .sort((a, b) => b.score - a.score || a.idx - b.idx)[0]
        if (friend) payload.targetIndex = friend.idx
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
        // 遗礼：优先给没有“橘”或“橘”最少的队友（团队防伤/摸牌收益最大）；
        // 没有友方时退到第一个候选，留空 payload 会撞「请选择一名合法角色」。
        const allyEntry = candidates
            .map((idx) => ({ idx, g: state.generals[idx] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => (a.g.orangeMarks ?? 0) - (b.g.orangeMarks ?? 0) || a.g.hand.length - b.g.hand.length)[0]
        const yiliPick = allyEntry?.idx ?? candidates[0]
        if (yiliPick !== undefined) payload.targetIndex = yiliPick
        else payload.action = 'decline'
        return
    }
    if (skillId === 'haozhao_zhengu') {
        // 镇骨：按自己手牌数算收益——手牌少时压敌方最多牌者弃牌；手牌多时选缺牌队友摸至自己手牌数（至多五张）
        const zgSelf = state.generals[targetIndex] ?? state.generals.find((g) => g.playerId === playerId)
        const zgMyHand = zgSelf?.hand.length ?? 0
        let zgBest: { i: number; score: number; ally: boolean } | undefined
        for (const i of candidates) {
            const g = state.generals[i]
            if (!g?.alive || g === zgSelf) continue
            const ally = !isEnemy(state, g, playerId)
            const gain = ally
                ? Math.max(0, Math.min(zgMyHand, 5) - g.hand.length)
                : Math.max(0, g.hand.length - zgMyHand)
            if (gain <= 0) continue
            if (!zgBest || gain > zgBest.score
                || (gain === zgBest.score && ally && !zgBest.ally)) {
                zgBest = { i, score: gain, ally }
            }
        }
        if (zgBest) payload.targetIndex = zgBest.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'xiahoushi_yanyu_end') {
        const allies = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)
        const target = allies[0]?.i ?? candidates[0]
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
                && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length))
        payload.targetIndices = twFoes.map((e) => e.i)
        if (payload.targetIndices.length === 0) payload.action = 'decline'
        return
    }
    // 解烦（韩当）：被选角色是「摸一张牌」的受益方，应挑受伤最重/最缺牌的队友；
    // 没有队友候选则放弃，不把摸牌机会送给敌人。
    if (skillId === 'handang_jiefan') {
        const jfMate = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g!, playerId))
            .sort((a, b) => ((b.g!.maxHp - b.g!.hp) - (a.g!.maxHp - a.g!.hp))
                || (a.g!.hand.length - b.g!.hand.length) || a.i - b.i)[0]
        if (jfMate) payload.targetIndex = jfMate.i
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
        // 绝策：候选均已本回合失去过牌；优先残血击杀，其次手牌/装备更少（更难防/更需压制）
        const victim = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || (a.g.hand.length + Object.values(a.g.equip ?? {}).filter(Boolean).length) - (b.g.hand.length + Object.values(b.g.equip ?? {}).filter(Boolean).length))[0]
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
        // 馈珠：优先挑手牌最多的队友（摸牌量最大），没有队友可选任意其他角色
        const all = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ i, g }) => g?.alive && !kongchengGiftBlocked(state, i))
            .sort((a, b) => {
                const aAlly = !isEnemy(state, a.g, playerId) ? 1 : 0
                const bAlly = !isEnemy(state, b.g, playerId) ? 1 : 0
                return bAlly - aAlly || b.g.hand.length - a.g.hand.length
            })
        if (all[0]) payload.targetIndex = all[0].i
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
        // 强识：优先看「手牌类别与本回合自己手牌最合拍」的目标（看一张同类别牌就能用一张摸一张），
        // 同类匹配数相同时再偏向敌方手牌多者获取信息
        const qsSelf = state.generals[targetIndex] ?? state.generals.find((g) => g.playerId === playerId)
        const qsScore = (g: any) => {
            let bestMatch = 0
            for (const cat of [CardCategory.BASIC, CardCategory.TRICK, CardCategory.EQUIPMENT]) {
                if (!g.hand.some((c: any) => c.category === cat)) continue
                const ownCount = qsSelf?.hand.filter((c: any) => c.category === cat).length ?? 0
                if (ownCount > bestMatch) bestMatch = ownCount
            }
            return bestMatch * 100 + (isEnemy(state, g, playerId) ? 20 : 0) + Math.min(10, g.hand.length)
        }
        const victim = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && g.hand.length > 0)
            .sort((a, b) => qsScore(b.g) - qsScore(a.g) || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (victim) payload.targetIndex = victim.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'fuhuanghou_xuanqiu') {
        // 求援：优先把“手牌多、握有同类别废牌”的敌人拖成额外目标：
        // 要么交一张同类别不同名的手牌给伏皇后、要么成为此牌额外目标，对敌方都是损失。
        const xqCat = ctx.fuhuanghou_xuanqiu_cardCategory as string
        const xqName = ctx.fuhuanghou_xuanqiu_cardName as string
        const xqScore = (g: any) => {
            const matching = g.hand.filter((c: any) => c.category === xqCat && c.name !== xqName).length
            return g.hand.length * 2 + matching * 10 + (g.hp <= 1 ? 6 : 0)
        }
        const victim = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => xqScore(b.g) - xqScore(a.g) || a.g.hp - b.g.hp || a.i - b.i)[0]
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
        // 陷嗣：取至多两名敌方角色的各一张牌；优先搬走武器/防具/关键装备，其次手牌厚者
        const max = Math.max(1, (ctx.maxPicks as number) ?? 2)
        const victimScore = (g: GeneralInstance) => {
            const eq = equippedCards(g)
            return eq.reduce((sum, c) => sum + equipCardValue(c) * 3, 0)
                + eq.length * 4 + g.hand.length * 2 + g.hp
        }
        const victims = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && isEnemy(state, g, playerId)
                && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => victimScore(b.g) - victimScore(a.g) || a.i - b.i)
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
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)
        // 红牌多时把限制值（红牌数）给残血队友当补牌；红牌少是压制，此时补充的第二目标应挑高体力队友，
        // 避免把低值限制落到队友身上（被限制的是两名目标中体力较少的一方）
        const alliesLowHp = pool.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)
        const alliesHighHp = pool.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hp - a.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)
        let picks: number[] = []
        if (red >= 5) {
            if (alliesLowHp.length > 0 && foes.length > 0) picks = [alliesLowHp[0].i, foes[0].i]
        } else {
            picks = [...foes, ...alliesHighHp].slice(0, 2).map((x) => x.i)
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
        // 巧变（跳过出牌阶段）：优先移走己方判定区的延时锦囊，其次搬走敌方高价值装备；不主动动敌方判定区
        const moveSrcScore = (g: GeneralInstance) => {
            const ally = !isEnemy(state, g, playerId)
            if (ally) return g.judgeZone.length > 0 ? 120 + g.judgeZone.length * 10 : -1
            const eq = equippedCards(g)
            return eq.length > 0 ? eq.reduce((sum, c) => sum + equipCardValue(c), 0) * 2 + eq.length * 4 : -1
        }
        const src = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive && moveSrcScore(g) > 0)
            .sort((a, b) => moveSrcScore(b.g) - moveSrcScore(a.g) || a.i - b.i)[0]
        if (src) payload.targetIndex = src.i
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhanghe_qiaobian_move_to') {
        // 巧变：移己方判定区延时锦囊→塞给敌方核心；搬敌方装备→给自己或己方队友
        const src = state.generals[Number(ctx.zhanghe_jie_qiaobian_moveSource ?? -1)]
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const srcIsAlly = !!src?.alive && !isEnemy(state, src, playerId)
        if (srcIsAlly && src!.judgeZone.length > 0) {
            const foe = pool
                .filter(({ g }) => isEnemy(state, g, playerId))
                .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length) - (a.g.hand.length + equippedCards(a.g).length) || a.i - b.i)[0]
            payload.targetIndex = foe?.i
            if (foe) return
        }
        const dest = pool
            .filter(({ i, g }) => !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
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
    // 苦肉（界黄盖）：把牌交给队友，优先手牌最少的队友
    if (skillId === 'huanggai_jie_kurou_target') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        const pickKurou = pool
            .sort((a, b) => Number(isEnemy(state, a.g, playerId)) - Number(isEnemy(state, b.g, playerId))
                || a.g.hand.length - b.g.hand.length)[0]
        if (pickKurou) payload.targetIndex = pickKurou.i
        else payload.action = 'decline'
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
    // 荐降（蒯良蒯越）：并列手牌最少时，优先让更危险的己方角色补牌；只有敌方候选就不给
    if (skillId === 'kuailiang_jiandjiang_target') {
        const jtPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const jtAlly = jtPool
            .filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (jtAlly) payload.targetIndex = jtAlly.i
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
    // 嚣翻（彭羕）·借刀杀人：按通用借刀口径优先敌方持武器者，队友持刀仅作兜底
    if (skillId === 'pengyang_xiaofan_holder') {
        const pickHolder = pickSharedTarget(state, playerId, candidates, 'borrowHolder')
        if (pickHolder !== undefined) payload.targetIndex = pickHolder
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
    // 定品（势陈群）：令本回合失去牌最多的一名角色摸两张牌——只给己方手牌最少者，只有敌方候选时不资敌
    if (skillId === 'chenqun_shi_dingpin') {
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const mates = pool
            .filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)
        if (mates[0]) payload.targetIndex = mates[0].i
        else payload.action = 'decline'
        return
    }
    // 密图（SP伏皇后）：选中至多三名角色（各摸一张牌并展示，可参与拼点）
    // 死志（SP貂蝉）：优先挑手牌最少的敌人拼点（其最大点数更难压过红色大点）
    if (skillId === 'diaochan_sp_sizhi_target') {
        const szPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const szFoes = szPool.filter(({ g }) => isEnemy(state, g, playerId))
        const szPick = [...(szFoes.length > 0 ? szFoes : szPool)]
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (szPick) payload.targetIndex = szPick.i
        else payload.action = 'decline'
        return
    }
    // 秘会（SP貂蝉）：优先选男性队友（额外回合给其补牌输出）；没有队友时选敌方手牌最多者，拆其行动节奏
    if (skillId === 'diaochan_sp_mihui') {
        const mhPool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const mhMates = mhPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const mhPick = mhMates.length > 0
            ? [...mhMates].sort((a, b) => b.g.hp - a.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
            : [...mhPool].sort((a, b) => b.g.hand.length - a.g.hand.length || b.g.hp - a.g.hp || a.i - b.i)[0]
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
        const tqOwner = state.generals[targetIndex]
        const tqRecorded = new Set(tqOwner?.zhongxinNames ?? [])
        // 攻略：优先封置敌人本回合用过的牌名牌；队友/自己若因此能摸至体力上限也可用
        const tqScore = (g: GeneralInstance) => {
            const placed = g.hand.filter((c) => usedZx.has(c.name))
            if (placed.length === 0) return -1
            const allHand = placed.length === g.hand.length
            const drawGain = (allHand || placed.some((c) => tqRecorded.has(c.name))) && g.hp < g.maxHp
                ? g.maxHp - g.hand.length : 0
            if (isEnemy(state, g, playerId)) return placed.length * 10 + (allHand ? 4 : 0)
            return drawGain * 10 - Math.min(6, placed.length)
        }
        const pool = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && tqScore(g) > 0)
        const pick = [...pool].sort((a, b) => tqScore(b.g) - tqScore(a.g) || a.i - b.i)[0]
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
    // 探锋（族陆景）：无视防具的免费【杀】——按攻略优先装备少、手牌少（闪少）、残血的敌人；
    // 候选里没有敌人时退回通用兜底（会给队友来一刀，引擎允许但不划算）
    if (skillId === 'lujing_zu_tanfeng_target') {
        const tfPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const tfFoe = tfPool.filter(({ g }) => isEnemy(state, g, playerId))
        if (tfFoe.length > 0) {
            const tfEquip = (g: GeneralInstance) => EQUIP_SLOTS.filter((slot) => !!g.equip[slot]).length
            payload.targetIndex = tfFoe.sort((a, b) =>
                tfEquip(a.g) - tfEquip(b.g)
                || a.g.hand.length - b.g.hand.length
                || a.g.hp - b.g.hp
                || a.i - b.i)[0].i
            return
        }
    }
    // 款曲（族陆昙）：获得一名角色一张牌并令其执行剩余项——优先敌人，其次手牌/装备厚的（能拿到的牌更多）
    if (skillId === 'lutan_zu_kuqu_target') {
        const kqPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const kqFoe = kqPool.filter(({ g }) => isEnemy(state, g, playerId))
        const kqPick = [...(kqFoe.length > 0 ? kqFoe : kqPool)]
            .sort((a, b) => (b.g.hand.length + EQUIP_SLOTS.filter((s) => !!b.g.equip[s]).length)
                - (a.g.hand.length + EQUIP_SLOTS.filter((s) => !!a.g.equip[s]).length)
                || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (kqPick) payload.targetIndex = kqPick.i
        else payload.action = 'decline'
        return
    }
    // 暗流（族陆昙）：至多 X 名角色各弃一张牌后摸 X 张（X 固定按发动时算）——只挑敌人下手，
    // 手牌越少越可能逼掉关键牌；没有敌人可选就放弃，不替队友/自己白弃牌。
    if (skillId === 'lutan_zu_anliu_target') {
        const alMax = Math.max(0, Number(ctx.maxPicks ?? 0))
        const alFoe = candidates
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)
            .slice(0, alMax)
        if (alFoe.length > 0) payload.targetIndices = alFoe.map(({ i }) => i)
        else payload.action = 'decline'
        return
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
    // 孤城（族陆康）：自己手里有大点（≥10）时优先挑牌少/点数小的敌人，提高连拼赢面多摸牌；
    // 自己点数不大时优先挑手牌多的敌人，争取第一拼就输拿 X=1 的拆牌＋【杀】不计次数收尾。
    if (skillId === 'lukang_zu_gucheng_target') {
        const gkPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const gkFoes = gkPool.filter(({ g }) => isEnemy(state, g, playerId))
        const gkSelf = state.generals[targetIndex]
        const gkXiubei = !!gkSelf && knowsSkill(gkSelf, 'lukang_zu_xiubei')
        const gkEquipOf = (g: GeneralInstance) =>
            EQUIP_SLOTS.map((s) => g.equip[s]).filter((c): c is Card => !!c)
        const gkSelfEquip = gkSelf ? gkEquipOf(gkSelf) : []
        const gkMaxVal = (cards: Card[]) => cards.reduce((m, c) => Math.max(m, c.value), 0)
        const gkPoolFor = (g: GeneralInstance): Card[] =>
            gkXiubei && gkSelfEquip.length > 0 && gkEquipOf(g).length > 0
                ? gkEquipOf(g)
                : g.hand
        const gkSelfMax = gkSelf
            ? gkMaxVal(gkXiubei && gkSelfEquip.length > 0 && gkPool.some(({ g }) => gkEquipOf(g).length > 0)
                ? gkSelfEquip : gkSelf.hand)
            : 0
        const gkCands = gkFoes.length > 0 ? gkFoes : gkPool
        const gkPick = [...gkCands].sort((a, b) => {
            const aCards = gkPoolFor(a.g)
            const bCards = gkPoolFor(b.g)
            if (gkSelfMax >= 10) {
                return aCards.length - bCards.length
                    || gkMaxVal(aCards) - gkMaxVal(bCards)
                    || a.g.hp - b.g.hp || a.i - b.i
            }
            return bCards.length - aCards.length
                || gkMaxVal(bCards) - gkMaxVal(aCards)
                || a.i - b.i
        })[0]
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
    // 击虚·决斗（谋孟获）：把每张牌当【决斗】打向最没有还手之力的敌人（手牌少、体力低优先），
    // 避免默认落到队友或满手【杀】的敌人身上
    if (skillId === 'menghuo_mou_jixu_duel_target') {
        const jxdPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jxdFoes = jxdPool.filter(({ g }) => isEnemy(state, g, playerId))
        const jxdPick = [...(jxdFoes.length > 0 ? jxdFoes : jxdPool)]
            .sort((a, b) => a.g.hand.length - b.g.hand.length
                || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (jxdPick) {
            payload.targetIndex = jxdPick.i
            payload.targetIndices = [jxdPick.i]
        } else payload.action = 'decline'
        return
    }    // 击虚（谋孟获）：【杀】要够得着，优先射程内最残的敌人；其余伤害牌无距离，随便挑残血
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
    // 凝准（凌烈）：选项 3 的人工选牌窗口 —— 先选来源（优先拆敌方装备，其次搬己方判定牌），
    // 再选去向（拆敌方牌给己方最划算，搬己方判定牌优先贴给敌方核心）。
    if (skillId === 'linglie_ningzhun_src') {
        const lnPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const lnScore = (g: any): number => {
            const equipCount = Object.values(g.equip ?? {}).filter(Boolean).length
            const judgeCount = g.judgeZone?.length ?? 0
            if (isEnemy(state, g, playerId)) {
                return equipCount > 0 ? 100 + equipCount * 10 + (g.equip?.weapon ? 3 : 0) + (g.equip?.armor ? 2 : 0) : 40 + judgeCount * 5
            }
            if (judgeCount > 0) return 90 + judgeCount * 10
            return equipCount > 0 ? 30 + equipCount * 5 : 0
        }
        const lnPick = lnPool.sort((a, b) => lnScore(b.g) - lnScore(a.g) || a.i - b.i)[0]
        if (lnPick) {
            payload.targetIndex = lnPick.i
            payload.targetIndices = [lnPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    if (skillId === 'linglie_ningzhun_dest') {
        const lnSrc = state.generals[(ctx.linglie_ningzhun_src as number | undefined) ?? -1]
        const selfIdx = state.generals.findIndex((g) => g.playerId === playerId)
        if (!lnSrc) return
        if (isEnemy(state, lnSrc, playerId)) {
            const ally = candidates.filter((i) => i !== selfIdx && !isEnemy(state, state.generals[i], playerId))
            const pick = candidates.includes(selfIdx) ? selfIdx : (ally[0] ?? candidates[0])
            if (pick !== undefined) {
                payload.targetIndex = pick
                payload.targetIndices = [pick]
            }
            return
        }
        const foes = candidates.filter((i) => isEnemy(state, state.generals[i], playerId))
            .sort((a, b) => (state.generals[b].hand.length - state.generals[a].hand.length)
                || (state.generals[a].hp - state.generals[b].hp) || a - b)
        const pick = foes[0] ?? candidates[0]
        if (pick !== undefined) {
            payload.targetIndex = pick
            payload.targetIndices = [pick]
        }
        return
    }    // 筑围（闪陆抗）：移敌人的装备到你这边最划算；后半段挑最残的敌人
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
    // 痛悼（朱佩兰）：濒死限定技优先选自己重置技能，保留后续再次使用/反复复原的路线
    if (skillId === 'zhupeilan_tongdao_target') {
        const tdOwner = state.generals[(ctx.zhupeilan_tongdao_owner as number | undefined) ?? -1]
        if (tdOwner?.alive && candidates.includes((ctx.zhupeilan_tongdao_owner as number | undefined) ?? -1)) {
            payload.targetIndex = ctx.zhupeilan_tongdao_owner as number
            payload.targetIndices = [ctx.zhupeilan_tongdao_owner as number]
            return
        }
        const tdPick = candidates.find((i) => !isEnemy(state, state.generals[i], playerId))
            ?? candidates[0]
        if (tdPick !== undefined) {
            payload.targetIndex = tdPick
            payload.targetIndices = [tdPick]
        } else {
            payload.action = 'decline'
        }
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
        const equipKeywords = ['枭姬', '旋风', '直谏', '固政', '装备']
        const eqCount = (g: GeneralInstance) => Object.values(g.equip).filter(Boolean).length
        const eqSynergy = (g: GeneralInstance) => (getGeneralById(g.generalId)?.skills ?? [])
            .reduce((sum: number, s: any) => sum + (equipKeywords.some((k) => String(s.name ?? '').includes(k) || String(s.description ?? '').includes(k)) ? 1 : 0), 0)
        // 攻略：优先帮己方装备流（孙尚香、凌统、二张）拿回装备重启；其次拆敌人装备
        const tgScore = (g: GeneralInstance) => {
            if (isEnemy(state, g, playerId)) return eqCount(g) * 3 - eqSynergy(g) * 2
            return eqCount(g) * 2 + eqSynergy(g) * 20
        }
        const tgCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const tgPick = [...tgCands].sort((a, b) => tgScore(b.g) - tgScore(a.g) || a.i - b.i)[0]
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
        // 择才/和洽：优先拿到能配合【集智】的队友——锦囊牌多者优先，其次手牌多
        const allyCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const trickCount = (g: GeneralInstance) =>
            g.hand.filter((c: Card) => c.category === CardCategory.TRICK).length
        const allyPick = allyCands.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => trickCount(b.g) - trickCount(a.g)
                || (b.g.hand.length - a.g.hand.length) || (a.i - b.i))[0]
            ?? allyCands.sort((a, b) => a.i - b.i)[0]
        if (allyPick) {
            payload.targetIndex = allyPick.i
            payload.targetIndices = [allyPick.i]
        } else payload.action = 'decline'
        return
    }
    // 协击（谋张飞）：协力对象优先队友（手牌多更易凑高协力点数和），无队友才找敌方
    if (skillId === 'zhangfei_mou_xieji') {
        const xjPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const xjAllies = xjPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const xjPick = (xjAllies.length > 0 ? xjAllies : xjPool)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (xjPick) { payload.targetIndex = xjPick.i; payload.targetIndices = [xjPick.i] }
        else payload.action = 'decline'
        return
    }
    // 积著（谋赵云）：协力对象优先离自己最近的下家队友，以延长协力有效期；无队友才找最近敌方
    if (skillId === 'zhaoyun_mou_jizhu') {
        const n = state.generals.length
        const jzDist = (i: number) => ((i - targetIndex + n) % n) || n
        const jzPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const jzAllies = jzPool.filter(({ g }) => !isEnemy(state, g, playerId))
        const jzPick = (jzAllies.length > 0 ? jzAllies : jzPool)
            .sort((a, b) => jzDist(a.i) - jzDist(b.i)
                || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (jzPick) { payload.targetIndex = jzPick.i; payload.targetIndices = [jzPick.i] }
        else payload.action = 'decline'
        return
    }
    // 襄戌（阎柔）：只给己方已受伤角色（优先血线最低/最危险），不把限定技的回复给敌人
    if (skillId === 'yanrou_xiangxu_target') {
        const xxPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hp < g.maxHp && !isEnemy(state, g, playerId))
        const xxPick = xxPool.sort((a, b) => a.g.hp - b.g.hp
            || (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp) || a.i - b.i)[0]
        if (xxPick) payload.targetIndex = xxPick.i
        else payload.action = 'decline'
        return
    }
    // 忠锷（伍孚）：状态好（血量≥3）找敌方手牌最少（闪桃不足）选对爆；残血/状态差找手牌最少的队友稳摸牌
    if (skillId === 'wufu_zhonge_target') {
        const ztOwner = state.generals[Number((ctx as any).wufu_zhonge_owner ?? targetIndex)]
        const ztAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ztFoes = ztAll.filter(({ g }) => isEnemy(state, g, playerId))
        const ztAllies = ztAll.filter(({ g }) => !isEnemy(state, g, playerId))
        if (ztOwner && (ztOwner.hp <= 2 || ztFoes.length === 0)) {
            const ztAlly = [...ztAllies].sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
            if (ztAlly) { payload.targetIndex = ztAlly.i; payload.targetIndices = [ztAlly.i] }
            else {
                const ztFallback = [...ztAll].sort((a, b) => b.g.hp - a.g.hp || a.i - b.i)[0]
                if (ztFallback) { payload.targetIndex = ztFallback.i; payload.targetIndices = [ztFallback.i] }
            }
        } else {
            const ztPick = [...ztFoes].sort((a, b) => a.g.hand.length - b.g.hand.length
                || a.g.hp - b.g.hp || a.i - b.i)[0]
            if (ztPick) { payload.targetIndex = ztPick.i; payload.targetIndices = [ztPick.i] }
            else payload.action = 'decline'
        }
        return
    }
    // 掠城（张曼成）：目标只挑敌方，优先残血 / 少手牌（争取回合内击杀，减少被其回合结束反打）
    if (skillId === 'zhangmancheng_luecheng_target') {
        const lcPool = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const lcFoes = lcPool.filter(({ g }) => isEnemy(state, g, playerId))
        const lcPick = [...(lcFoes.length > 0 ? lcFoes : lcPool)]
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (lcPick) { payload.targetIndex = lcPick.i; payload.targetIndices = [lcPick.i] }
        else payload.action = 'decline'
        return
    }    if (skillId === 'yanfuren_sp_channi_target') {
        // 谗逆给牌：优先高爆发/强命菜刀型队友（吕布、曹休、麴义类），不把牌塞给敌人
        const burstKeywords = ['无双', '铁骑', '必中', '强命', '决斗', '杀', '伤害', '咆哮', '龙胆']
        const burstScore = (g: GeneralInstance) => (getGeneralById(g.generalId)?.skills ?? [])
            .reduce((sum: number, s: any) => sum + (burstKeywords.some((k) => String(s.name ?? '').includes(k) || String(s.description ?? '').includes(k)) ? 1 : 0), 0)
        const cc = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const pick = cc.filter(({ g }) => !isEnemy(state, g, playerId))
            .sort((a, b) => burstScore(b.g) - burstScore(a.g)
                || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
            ?? cc.filter(({ g }) => !isEnemy(state, g, playerId))[0]
        if (pick) { payload.targetIndex = pick.i; payload.targetIndices = [pick.i] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'yanfuren_sp_channi_duel_target') {
        // 谗逆决斗目标：挑手牌最少、体力最低的敌人，更容易拼赢
        const dc = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const pick = dc.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
            ?? dc[0]
        if (pick) { payload.targetIndex = pick.i; payload.targetIndices = [pick.i] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'jiangwei_sp_youfu_first' || skillId === 'jiangwei_sp_youfu_second'
        || skillId === 'wufu_zhonge_target'
        || skillId === 'zhangmancheng_luecheng_target') {
        const nwCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const isYoufu = skillId === 'jiangwei_sp_youfu_first' || skillId === 'jiangwei_sp_youfu_second'
        // 幽复：被迫出杀/弃牌的损失随手牌厚度放大，优先挑手牌更厚的敌人
        const rankFoes = (list: { i: number; g: GeneralInstance }[]) => {
            const foes = list.filter(({ g }) => isEnemy(state, g, playerId))
            return isYoufu
                ? foes.sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)
                : foes
        }
        if (skillId === 'jiangwei_sp_youfu_second') {
            const firstIdx = Number((ctx as any).jiangwei_sp_youfu_actor ?? -1)
            const filtered = nwCands.filter(({ i }) => i !== firstIdx)
            const nwPick = rankFoes(filtered)[0] ?? filtered[0]
            if (nwPick) { payload.targetIndex = nwPick.i; payload.targetIndices = [nwPick.i] } else payload.action = 'decline'
            return
        }
        const nwPick = rankFoes(nwCands)[0] ?? nwCands[0]
        if (nwPick) {
            payload.targetIndex = nwPick.i
            payload.targetIndices = [nwPick.i]
        } else payload.action = 'decline'
        return
    }
    // 解阵（黄承彦）：优先封印敌方可替换技能多的核心，不只按座次取第一个敌人
    if (skillId === 'huangchengyan_jiezhen_target') {
        const jzCands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const jzSkillCount = (g: GeneralInstance) => (getGeneralById(g.generalId)?.skills ?? [])
            .filter((s: any) => s.type !== SkillType.LOCKED && s.type !== SkillType.LIMITED && !s.commanderOnly).length
        const jzPick = [...jzCands]
            .filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => jzSkillCount(b.g) - jzSkillCount(a.g) || a.i - b.i)[0]
            ?? jzCands[0]
        if (jzPick) {
            payload.targetIndex = jzPick.i
            payload.targetIndices = [jzPick.i]
        } else payload.action = 'decline'
        return
    }
    if (skillId === 'yangzhong_zu_juetu_target') {
        // 绝途：令一名角色弃置一张手牌，若其弃掉的牌花色不在族杨众手牌中则对其造成 1 点伤害。
        // 被指定的角色会挑「族杨众手里有的花色」弃掉来免伤（AI 弃牌也这么选），所以：
        // 只有对方手里没有任何我方手牌花色时才基本必吃 1 点伤害，其余情况按逼掉一张手牌的价值排。
        const owner = state.generals[targetIndex] ?? state.generals[state.activeGeneralIndex]
        const ownerSuits = new Set((owner?.hand ?? []).map(c => String(c.suit)))
        const cands = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const foes = cands.filter(({ g }) => isEnemy(state, g, playerId))
        const foesWithHand = foes.filter(({ g }) => g.hand.length > 0)
        const jtSkillCount = (g: GeneralInstance) => (getGeneralById(g.generalId)?.skills ?? [])
            .filter((s: any) => s.type !== SkillType.LOCKED && s.type !== SkillType.LIMITED && !s.commanderOnly).length
        const jtScore = ({ g }: { g: GeneralInstance }) => {
            if (g === owner) return -1
            const suits = new Set(g.hand.map(c => String(c.suit)))
            const unavoidable = g.hand.length > 0 && ![...suits].some(s => ownerSuits.has(s))
            return (unavoidable ? 12 : 0) + g.hand.length * 2 + jtSkillCount(g)
        }
        const pick = [...(foesWithHand.length > 0 ? foesWithHand : cands)]
            .filter(({ g }) => g.hand.length > 0 && g !== owner)
            .sort((a, b) => jtScore(b) - jtScore(a) || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }
    if (skillId === 'sunliang_jie_kuizhu_draw') {
        // 溃诛摸牌：给己方手牌最少的角色（含自己）补牌
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
        const pick = pool.sort((a, b) => a.g.hand.length - b.g.hand.length || Number(b.g === state.generals[targetIndex]) - Number(a.g === state.generals[targetIndex]) || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }
    if (skillId === 'sunliang_jie_kuizhu_damage') {
        // 溃诛伤害：只打敌方，优先残血；没有敌方就放弃剩余次数（「至多」）
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
        const pick = pool.sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }    if (skillId === 'yangzhi_wanyi_target') {
        // 婉嫕：展示手牌给队友共享，优先手牌最少的己方（最缺牌用），不给敌方
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== state.generals[targetIndex] && !isEnemy(state, g, playerId))
        const pick = pool.sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }
    if (skillId === 'yangzhi_wanyi_draw') {
        // 婉嫕摸牌：令手牌少于自己的己方角色摸一张，优先手牌最少的队友
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
        const pick = pool.sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'luxun_lianying_fire') {
        // 连营【火攻】：只选有手牌的敌方，优先手牌多的（更易凑同花色且收益更高）
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0 && isEnemy(state, g, playerId))
        const pick = pool.sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'liuling_xiaoye_target') {
        // 啸野：虚拟【杀】/单体锦囊优先选敌方，优先残血
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== state.generals[targetIndex])
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = (foes.length > 0 ? foes : pool)
            .sort((a, b) => (a.g.hp - b.g.hp) || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'fuqian_pojiang_target') {
        // 破降：牌交给己方队友，优先手牌最少的（最缺牌），无队友才退回其他候选
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== state.generals[targetIndex])
        const allies = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const pick = (allies.length > 0 ? allies : pool)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'jiangwei_shen_pingxiang') {
        // 平襄：视为使用至多九张火【杀】，全选攻击范围内的敌方
        const maxPicks = Number((ctx as any).maxPicks ?? 9)
        const foes = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .map(({ i }) => i)
        if (foes.length > 0) payload.targetIndices = foes.slice(0, Math.max(1, maxPicks))
        return
    }    if (skillId === 'liuhong_yujue') {
        // 鬻爵：选有手牌的敌方，优先手牌最多者，逼其交牌
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = (foes.length > 0 ? foes : pool)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'ruanji_yonghuai_target') {
        // 咏怀目标：桃园/五谷选自己，其余选敌方残血
        const cname = String((ctx as any).ruanji_yonghuai_cardName ?? '')
        const selfSeat = targetIndex
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        let pick
        if (cname === '桃园结义' || cname === '五谷丰登') {
            pick = pool.find(({ i }) => i === selfSeat)
                ?? pool.filter(({ g }) => !isEnemy(state, g, playerId)).sort((a, b) => (a.g.hp / a.g.maxHp) - (b.g.hp / b.g.maxHp))[0]
                ?? pool[0]
        } else {
            const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
            pick = (foes.length > 0 ? foes : pool).sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        }
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'zhugeliang_sp_bingqu_target') {
    // 并驱：优先选手牌最多的敌人（对方会用半数手牌转化），无敌人时选手牌最多的队友
    const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
    const pick = cands
        .map(i => ({ i, g: state.generals[i] }))
        .filter(x => x.g?.alive)
        .sort((a, b) => {
            const ea = isEnemy(state, a.g, playerId) ? 1 : 0
            const eb = isEnemy(state, b.g, playerId) ? 1 : 0
            if (ea !== eb) return eb - ea
            return b.g.hand.length - a.g.hand.length || a.i - b.i
        })[0]
    if (pick) payload.targetIndex = pick.i
    return
}
if (skillId === 'zhugeliang_sp_bingqu_use') {
    // 并驱：伤害/控制类锦囊指向敌人，补牌/回复类锦囊指向己方
    const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
    const tr = String(ctx.zhugeliang_sp_bingqu_trick ?? '')
    const friendly = ['draw_two', 'peach_garden', 'harvest'].includes(tr)
    const pick = cands
        .map(i => ({ i, g: state.generals[i] }))
        .filter(x => x.g?.alive)
        .sort((a, b) => {
            const ea = isEnemy(state, a.g, playerId) ? 1 : 0
            const eb = isEnemy(state, b.g, playerId) ? 1 : 0
            if (friendly) {
                if (ea !== eb) return ea - eb
                return a.g.hand.length - b.g.hand.length || a.i - b.i
            }
            if (ea !== eb) return eb - ea
            return a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i
        })[0]
    if (pick) payload.targetIndex = pick.i
    return
}if (skillId === 'huangquan_mou_qiaodui') {
    // 巧对：交牌对象优先队友（触发推诚回流），选手牌较多者
    const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
    const pick = cands
        .map(i => ({ i, g: state.generals[i] }))
        .filter(x => x.g?.alive)
        .sort((a, b) => {
            const ea = isEnemy(state, a.g, playerId) ? 1 : 0
            const eb = isEnemy(state, b.g, playerId) ? 1 : 0
            if (ea !== eb) return ea - eb
            return b.g.hand.length - a.g.hand.length || a.i - b.i
        })[0]
    if (pick) payload.targetIndex = pick.i
    return
}if (skillId === 'huangzu_jinggong_target') {
    // 精弓：无距离限制的【杀】，伤害 = min(3, 与目标距离)；优先敌方，能斩杀者优先、其次高伤害低血
    const hzSelf = state.generals[targetIndex]
    const hzPick = candidates
        .map(i => ({ i, g: state.generals[i] }))
        .filter(x => x.g?.alive && x.g !== hzSelf)
        .map(x => {
            const dist = hzSelf ? getAttackRange(hzSelf, x.g, state.generals).distance : 1
            const dmg = Math.min(3, Math.max(1, dist))
            const enemy = isEnemy(state, x.g, playerId) ? 1 : 0
            const lethal = enemy && dmg >= x.g.hp ? 1 : 0
            return { ...x, score: enemy * 1000 + lethal * 400 + dmg * 30 - x.g.hp * 8 }
        })
        .sort((a, b) => b.score - a.score || a.i - b.i)[0]
    if (hzPick) {
        payload.targetIndex = hzPick.i
        payload.targetIndices = [hzPick.i]
    }
    return
}if (skillId === 'xiahouba_huijia') {
    // 回驾：无距离/无次数限制【杀】，优先敌方中手牌最少（难闪）者，其次残血
    const hjPick = candidates
        .map(i => ({ i, g: state.generals[i] }))
        .filter(x => !!x.g?.alive)
        .map(x => ({ ...x, enemy: isEnemy(state, x.g, playerId) ? 1 : 0 }))
        .sort((a, b) => b.enemy - a.enemy || a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
    if (hjPick) {
        payload.targetIndex = hjPick.i
        payload.targetIndices = [hjPick.i]
    }
    return
}if (skillId === 'xiahouba_tuoxin') {
        // 托心：选敌方中牌最多（手牌+装备）的角色，抽其至少一张牌
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== state.generals[targetIndex]
                && (g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean)))
        const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
        const pick = [...(foes.length > 0 ? foes : pool)].sort((a, b) =>
            (b.g.hand.length + Object.values(b.g.equip ?? {}).filter(Boolean).length)
            - (a.g.hand.length + Object.values(a.g.equip ?? {}).filter(Boolean).length)
            || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'hanfu_jieying') {
        // 节应：优先给己方中【杀】/可主动用牌最多的角色（下回合无距离且可多指定目标）
        const pool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== state.generals[targetIndex] && !isEnemy(state, g, playerId))
        const score = (g: any) => g.hand.filter(isSlash).length * 2
            + g.hand.filter((c: any) => !isDodge(c) && !isPeach(c)).length
        const pick = pool.sort((a, b) => score(b.g) - score(a.g) || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'yanjun_guanchao') {
        // 观潮：把「潮汐」拨向有利面——自己当前为阴（下回合要弃2）先翻成阳；
        // 其次翻敌方潮汐阳为阴（逼其弃2），再次给己方无潮汐者送上阳（摸2）/把己方阴翻阳；
        // 都不满足才随便给敌方（强制选一名角色）
        const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
        const cxSelf = state.generals[targetIndex]
        const pool = cands.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const hasCx = (g: any) => knowsSkill(g, 'yanjun_chaoxi')
        const isYang = (g: any) => g.yanjunChaoxiYang !== false
        const pick = pool.find(({ g }) => g === cxSelf && hasCx(g) && !isYang(g))
            ?? pool.find(({ g }) => g !== cxSelf && isEnemy(state, g, playerId) && hasCx(g) && isYang(g))
            ?? pool.find(({ g }) => g !== cxSelf && !isEnemy(state, g, playerId) && hasCx(g) && !isYang(g))
            ?? pool.find(({ g }) => g !== cxSelf && !isEnemy(state, g, playerId) && !hasCx(g))
            ?? pool.find(({ g }) => isEnemy(state, g, playerId))
            ?? pool[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        }
        return
    }    if (skillId === 'luzhi_lu_kejian') {
        // 克坚选共同目标：优先敌方（拆敌牌并回收其中的【杀】），不拿队友开刀
        const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
        const pick = cands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }    if (skillId === 'wanniangongzhu_zhenge_choose') {
        // 枕戈选被加成者：只给己方（没有己方候选才退而求其次），优先带武器或手里【杀】多、加成层数少的队友
        const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
        const pool = cands.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const mine = pool.filter(({ g }) => !isEnemy(state, g, playerId))
        const pick = [...(mine.length > 0 ? mine : pool)].sort((a, b) =>
            Number(!!(b.g.equip as any)?.weapon) - Number(!!(a.g.equip as any)?.weapon)
            || b.g.hand.filter(isSlash).length - a.g.hand.filter(isSlash).length
            || (a.g.wannianZhengeRange ?? 0) - (b.g.wannianZhengeRange ?? 0)
            || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }
    if (skillId === 'wanniangongzhu_zhenge_slash_target') {
        // 枕戈追加杀：只杀敌方，优先残血敌人
        const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
        const pick = cands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }    if (skillId === 'luotong_mou_juce') {
        // 举策：额外目标优先选敌人（优先残血者），不把额外目标给队友
        const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
        const pick = cands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }    if (skillId === 'yangbiao_zu_yichi_target') {
        // 义叱：先确认是否发动并选拼点对象；X=0 时拼赢无后续收益，不拿队友/自己白送拼点牌。
        // X>0 时选敌方（优先残血敌人以配合间难选项四压血线，其次手牌多的敌人），无敌人则放弃。
        const x = Number(ctx.yangbiao_zu_yichi_x ?? 0)
        if (x <= 0) { payload.action = 'decline'; return }
        const cands = (ctx.candidateIndices as number[] | undefined) ?? candidates
        const foes = cands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0 && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)
        const pick = foes[0]
        if (pick) {
            payload.targetIndex = pick.i
            payload.targetIndices = [pick.i]
        } else payload.action = 'decline'
        return
    }    if (skillId === 'yangci_zu_jiandzhi_give') {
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
    // 抚驭（族诸葛诞）：敌方拿牌优先（X≥2 净赚，或 X=1 用废牌换关键牌）；队友则选能凑齐同类别牌触发回血/摸牌者
    if (skillId === 'zhugedan_zu_fuyu_target') {
        const fySelf = state.generals[targetIndex]
        if (!fySelf) return
        const fyX = Math.max(0, fySelf.maxHp - fySelf.hp)
        const fyOwn = [...fySelf.hand, ...equippedCards(fySelf)]
        const fyCheapest = [...fyOwn].sort((a, b) => keepValue(a, fySelf) - keepValue(b, fySelf))[0]
        const fyScored = candidates
            .filter(i => i !== targetIndex)
            .map((i) => {
                const g = state.generals[i]
                if (!g?.alive) return null
                const pool = [...g.hand, ...equippedCards(g)]
                if (pool.length === 0) return null
                const need = Math.min(Math.max(1, fyX), pool.length)
                if (isEnemy(state, g, playerId)) {
                    const maxV = Math.max(...pool.map(c => keepValue(c, fySelf)))
                    // 敌方：优先能拿满 X 张且含高价值牌者
                    return { i, score: (need >= 2 ? 100 : 45) + maxV * 0.2 - need * 2 }
                }
                const match = fyCheapest
                    ? pool.filter(c => c.category === fyCheapest.category).length
                    : 0
                return { i, score: match >= need ? 80 - need * 2 : 15 }
            })
            .filter((x): x is { i: number; score: number } => !!x)
            .sort((a, b) => b.score - a.score || a.i - b.i)
        const fyPick = fyScored[0]
        if (fyPick) {
            payload.targetIndex = fyPick.i
            payload.targetIndices = [fyPick.i]
        } else payload.action = 'decline'
        return
    }
    // 承望（族诸葛瞻）：只给己方受伤角色回血，优先伤势最重者；没有己方受伤角色则放弃
    if (skillId === 'zhugezhan_zu_chengwang_heal') {
        const cwCands = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g!, playerId) && g!.hp < g!.maxHp)
            .sort((a, b) => (b.g!.maxHp - b.g!.hp) - (a.g!.maxHp - a.g!.hp) || a.g!.hp - b.g!.hp || a.i - b.i)
        const cwPick = cwCands[0]
        if (cwPick) {
            payload.targetIndex = cwPick.i
            payload.targetIndices = [cwPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 扶摇（族诸葛果）：按视为使用的锦囊选择目标
    if (skillId === 'zhugeguo_zu_fuyao_target') {
        const fyName = String(ctx.zhugeguo_zu_fuyao_cardName ?? '')
        const fyCands = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const fyFoes = fyCands.filter(({ g }) => isEnemy(state, g!, playerId))
        const fyPool = fyFoes.length > 0 ? fyFoes : fyCands
        const fyPick = [...fyPool].sort((a, b) => {
            const poolA = [...a.g!.hand, ...equippedCards(a.g!)]
            const poolB = [...b.g!.hand, ...equippedCards(b.g!)]
            if (fyName === TrickCardName.DISMANTLE || fyName === TrickCardName.STEAL) {
                return poolB.length - poolA.length || b.g!.hand.length - a.g!.hand.length || a.i - b.i
            }
            if (fyName === TrickCardName.DUEL || fyName === TrickCardName.FIRE_ATTACK) {
                return a.g!.hp - b.g!.hp || poolA.length - poolB.length || a.i - b.i
            }
            if (fyName === TrickCardName.BORROW_SWORD) {
                return poolA.length - poolB.length || a.g!.hp - b.g!.hp || a.i - b.i
            }
            return a.g!.hp - b.g!.hp || a.i - b.i
        })[0]
        if (fyPick) {
            payload.targetIndex = fyPick.i
            payload.targetIndices = [fyPick.i]
        } else payload.action = 'decline'
        return
    }
    // 扶摇·借刀杀人第二目标：优先让敌人去砍敌人（不砍则交出武器）
    if (skillId === 'zhugeguo_zu_fuyao_borrow_target') {
        const fyVictims = candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const fyFoes = fyVictims.filter(({ g }) => isEnemy(state, g!, playerId))
        const fyPool = fyFoes.length > 0 ? fyFoes : fyVictims
        const fyPick = [...fyPool].sort((a, b) => a.g!.hp - b.g!.hp || b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
        if (fyPick) {
            payload.targetIndex = fyPick.i
            payload.targetIndices = [fyPick.i]
        } else payload.action = 'decline'
        return
    }
    // 督佐（势程普）：优先把火【杀】补给断杀的菜刀队友，其次其他队友/自己
    if (skillId === 'chengpu_shi_duzuo_target') {
        const dzPool = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
        const dzAllies = dzPool.filter(({ g }) => !isEnemy(state, g!, playerId))
        const dzNoSlash = dzAllies.filter(({ i, g }) => i !== targetIndex
            && !g!.hand.some(c => isSlash(c)))
        const dzOtherAllies = dzAllies.filter(({ i }) => i !== targetIndex)
        const dzPick = [...(dzNoSlash.length > 0 ? dzNoSlash : dzOtherAllies.length > 0 ? dzOtherAllies : dzAllies)]
            .sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (dzPick) {
            payload.targetIndex = dzPick.i
            payload.targetIndices = [dzPick.i]
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 理贤（谋黄月英）：无中生有对自己；铁索连环优先连敌人；其余进攻/控制锦囊选残血或手牌少的敌人
    // 忠允弃牌对象（卫瓘）：优先敌方装备/判定区关键牌最多的角色，其次手牌多的敌方
    if (skillId === 'weiguan_zhongyun_target') {
        const wyAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const wyFoes = wyAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const wyPool = wyFoes.length > 0 ? wyFoes : wyAll
        const wyScore = (g: any) => Object.values(g.equip ?? {}).filter(Boolean).length * 4
            + (g.judgeZone?.length ?? 0) * 5 + g.hand.length
        const wyPick = [...wyPool].sort((a, b) => wyScore(b.g) - wyScore(a.g) || a.i - b.i)[0]
        if (wyPick) { payload.targetIndex = wyPick.i; payload.targetIndices = [wyPick.i] }
        else payload.action = 'decline'
        return
    }
    // 坐瞻选人（闪诸葛诞）：挑体力高的队友抬高攻击范围；伙伴死亡时优先选存活的己方坐瞻对象
    if (skillId === 'zhugedan_shan_zuozhan_first' || skillId === 'zhugedan_shan_zuozhan_second' || skillId === 'zhugedan_shan_zuozhan_partner') {
        const zzSelf = state.generals[targetIndex]
        const zzAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const zzAllies = zzAll.filter(({ g }) => !!zzSelf && g!.faction === zzSelf.faction)
        const zzPool = zzAllies.length > 0 ? zzAllies : zzAll
        const zzPick = [...zzPool].sort((a, b) => b.g!.hp - a.g!.hp || b.g!.maxHp - a.g!.maxHp || a.i - b.i)[0]
        if (zzPick) { payload.targetIndex = zzPick.i; payload.targetIndices = [zzPick.i] }
        return
    }
    // 讨州目标（谋诸葛瑾）：优先手牌少、容易落入加伤圈的敌人；无敌人时选己方传递手牌
    if (skillId === 'zhugejin_mou_taozhou_target') {
        const tzAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const tzFoes = tzAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const tzAllies = tzAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        const tzPool = tzFoes.length > 0 ? tzFoes : tzAllies.length > 0 ? tzAllies : tzAll
        const tzPick = [...tzPool].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (tzPick) { payload.targetIndex = tzPick.i; payload.targetIndices = [tzPick.i] }
        return
    }
    // 救陷决斗目标（陈泰）：优先手牌最少、无杀可响应的敌人
    if (skillId === 'chentai_jiuxian_target') {
        const ctAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ctFoes = ctAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const ctPool = ctFoes.length > 0 ? ctFoes : ctAll
        const ctPick = [...ctPool].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.g!.hp - b.g!.hp || a.i - b.i)[0]
        if (ctPick) { payload.targetIndex = ctPick.i; payload.targetIndices = [ctPick.i] }
        else payload.action = 'decline'
        return
    }
    // 救陷回血（陈泰）：优先给决斗目标攻击范围内最残的队友回血；无受伤队友则放弃
    if (skillId === 'chentai_jiuxian_heal') {
        const chAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const chAllies = chAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        const chPick = [...chAllies].filter(({ g }) => g!.hp < g!.maxHp)
            .sort((a, b) => a.g!.hp - b.g!.hp || a.i - b.i)[0]
        if (chPick) { payload.targetIndex = chPick.i; payload.targetIndices = [chPick.i] }
        else payload.action = 'decline'
        return
    }
    // 枭噬额外目标（谋袁术）：记录值大时对敌方多指会资敌，改点残血/手少的队友补牌；记录值小时优先压残血敌人
    if (skillId === 'yuanshu_mou_xiaoshi_target') {
        const ysSelf = state.generals[targetIndex]
        const ysRecord = Number((ysSelf as any)?.jinmingRecord ?? 0)
        const ysAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ysAllies = ysAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        const ysFoes = ysAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const ysPool = ysRecord >= 2 && ysAllies.length > 0 ? ysAllies : ysFoes.length > 0 ? ysFoes : ysAll
        const ysPick = [...ysPool].sort((a, b) =>
            ysRecord >= 2 ? (a.g!.hand.length - b.g!.hand.length || a.i - b.i)
                : (a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i))[0]
        if (ysPick) { payload.targetIndex = ysPick.i; payload.targetIndices = [ysPick.i] }
        else payload.action = 'decline'
        return
    }
    // 枭噬摸牌目标（谋袁术）：令手牌最少的己方目标摸牌
    if (skillId === 'yuanshu_mou_xiaoshi_draw_target') {
        const ydAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ydAllies = ydAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        const ydPool = ydAllies.length > 0 ? ydAllies : ydAll
        const ydPick = [...ydPool].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (ydPick) { payload.targetIndex = ydPick.i; payload.targetIndices = [ydPick.i] }
        return
    }
    // 迷朦改目标（神貂蝉）：把敌方用牌的目标改到敌方（优先残血、手牌关键目标）
    if (skillId === 'diaochan_shen_mimeng_target') {
        const mmCands = ((ctx as any).__mimengCands as number[] | undefined)
            ?? ((ctx as any).candidateIndices as number[] | undefined) ?? candidates
        const mmPicked = ((ctx as any).__mimengPicked as number[] | undefined) ?? []
        const mmNeed = Number((ctx as any).diaochan_shen_mimeng_need ?? (ctx as any).need ?? 1)
        const mmAll = mmCands.map((i) => ({ i, g: state.generals[i] })).filter(({ i, g }) => !!g?.alive && !mmPicked.includes(i))
        const mmFoes = mmAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const mmPool = mmFoes.length > 0 ? mmFoes : mmAll
        const mmPick = [...mmPool].sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
            .slice(0, Math.max(1, mmNeed)).map(({ i }) => i)
        if (mmPick.length > 0) { payload.targetIndex = mmPick[0]; payload.targetIndices = mmPick }
        else payload.action = 'decline'
        return
    }
    // 谮毁目标（界孙鲁班）：选敌方手牌最多者施压（交牌损失最大或被迫成为额外目标）
    if (skillId === 'sunluban_jie_zengling_target') {
        const slAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const slFoes = slAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const slPool = slFoes.length > 0 ? slFoes : slAll
        const slPick = [...slPool].sort((a, b) => b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
        if (slPick) { payload.targetIndex = slPick.i; payload.targetIndices = [slPick.i] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'huangyueying_mou_lixian_target') {
        const hlName = String((ctx as any).huangyueying_mou_lixian_name ?? '')
        const hlAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        let hlPick: { i: number; g: GeneralInstance } | undefined
        if (hlName === String(TrickCardName.DRAW_TWO)) {
            hlPick = hlAll.find(({ i }) => i === targetIndex)
        } else {
            const foes = hlAll.filter(({ g }) => isEnemy(state, g!, playerId))
            const pool = foes.length > 0 ? foes : hlAll
            hlPick = [...pool].sort((a, b) => a.g!.hp - b.g!.hp
                || a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        }
        if (hlPick) { payload.targetIndex = hlPick.i; payload.targetIndices = [hlPick.i] }
        else payload.action = 'decline'
        return
    }
    // 承恩（董予安）：选敌人中手牌最少者拼点（更易拼赢且不资敌）
    if (skillId === 'dongyuan_chengen') {
        const cgAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const cgFoes = cgAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const cgPool = cgFoes.length > 0 ? cgFoes : cgAll
        const cgPick = [...cgPool].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (cgPick) { payload.targetIndex = cgPick.i; payload.targetIndices = [cgPick.i] }
        else payload.action = 'decline'
        return
    }
    // 应援（马良）：交牌优先给队友中手牌最少、最需要补给的队友，不资敌
    if (skillId === 'maliang_yingyuan') {
        const yyAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const yyAllies = yyAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        const yyPool = yyAllies.length > 0 ? yyAllies : yyAll
        const yyPick = [...yyPool].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (yyPick) { payload.targetIndex = yyPick.i; payload.targetIndices = [yyPick.i] }
        else payload.action = 'decline'
        return
    }
    // 呈策（谋马谡）：牌堆顶非伤害牌给队友、伤害牌导向敌人（按顶牌内容选目标）
    if (skillId === 'masu_mou_chengce_target') {
        const ccOwner = state.generals[Number((ctx as any).masu_mou_chengce_ownerIndex ?? targetIndex)]
        const ccAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const ccTop = ccOwner?.mashuMouChengceTop ?? []
        const dmgNames = ['attack', 'fire_slash', 'thunder_slash', 'ice_slash', 'assassinate',
            String(TrickCardName.DUEL), String(TrickCardName.BARBARIANS), String(TrickCardName.ARROWS),
            String(TrickCardName.FIRE_ATTACK)]
        const ccGivesDamage = ccTop.some((c) => dmgNames.includes(String(c.name)))
        let ccPool = ccGivesDamage
            ? ccAll.filter(({ g }) => isEnemy(state, g!, playerId))
            : ccAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        if (ccPool.length === 0) ccPool = ccAll
        const ccPick = [...ccPool].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (ccPick) { payload.targetIndex = ccPick.i; payload.targetIndices = [ccPick.i] }
        else payload.action = 'decline'
        return
    }
    // 寅谋（谋庞统）：阳牌给残血/缺牌队友；阴牌塞给手牌最多的敌方核心
    if (skillId === 'pangtong_mou_yinmou') {
        const ptStage = String((ctx as any).pangtong_mou_yinmou_stage ?? '')
        const ptOwner = state.generals[Number((ctx as any).pangtong_mou_yinmou_owner ?? targetIndex)] ?? state.generals[targetIndex]
        if (ptStage === 'choose_recipient') {
            const ptAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
            const mark = String((ctx as any).pangtong_mou_yinmou_mark ?? '')
            const yang = mark ? mark === 'yang' : ptOwner.pangtongMouYinmouYang !== false
            const allies = ptAll.filter(({ g }) => !isEnemy(state, g!, playerId))
            const foes = ptAll.filter(({ g }) => isEnemy(state, g!, playerId))
            let pick
            if (yang) {
                const pool = allies.length > 0 ? allies : ptAll
                pick = [...pool].sort((a, b) => a.g!.hp - b.g!.hp
                    || a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
            } else {
                const pool = foes.length > 0 ? foes : ptAll
                pick = [...pool].sort((a, b) => b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
            }
            if (pick) { payload.targetIndex = pick.i; payload.targetIndices = [pick.i] }
            else payload.action = 'decline'
            return
        }
    }
    // 宏策（谋庞统）：首轮/出牌阶段选自己执行；杀目标选残血敌人
    if (skillId === 'pangtong_mou_hongce') {
        const hcStage = String((ctx as any).pangtong_mou_hongce_stage ?? '')
        const hcAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        if (hcStage === 'choose_actor' || hcStage === 'active_actor') {
            const selfHit = hcAll.find(({ i }) => i === targetIndex) ?? hcAll.find(({ g }) => !isEnemy(state, g!, playerId))
                ?? hcAll[0]
            if (selfHit) { payload.targetIndex = selfHit.i; payload.targetIndices = [selfHit.i] }
            else payload.action = 'decline'
            return
        }
        if (hcStage === 'option1_target' || hcStage === 'option2_target') {
            const hcFoes = hcAll.filter(({ g }) => isEnemy(state, g!, playerId))
            const pick = [...(hcFoes.length > 0 ? hcFoes : hcAll)].sort((a, b) => a.g!.hp - b.g!.hp || a.i - b.i)[0]
            if (pick) { payload.targetIndex = pick.i; payload.targetIndices = [pick.i] }
            else payload.action = 'decline'
            return
        }
    }
    // 切谏拆牌对象（屈晃）：优先从敌人处拆装备/判定；否则拆自己废牌；都不合适才放弃
    if (skillId === 'quhuang_qiejian_holder') {
        const qjVictimIdx = Number((ctx as any).quhuang_qiejian_targetIndex ?? -1)
        const areaCount = (g: any) => (g?.equip ? Object.values(g.equip).filter(Boolean).length : 0)
            + (g?.judgeZone?.length ?? 0)
        const qjAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const qjEnemy = qjAll.find(({ i, g }) => i === qjVictimIdx && isEnemy(state, g!, playerId))
        const qjSelf = qjAll.find(({ i }) => i === targetIndex)
        const qjPick = (qjEnemy && areaCount(qjEnemy.g) > 0) ? qjEnemy
            : (qjSelf && areaCount(qjSelf.g) > 0) ? qjSelf : qjAll[0]
        if (qjPick) { payload.targetIndex = qjPick.i; payload.targetIndices = [qjPick.i] }
        else payload.action = 'decline'
        return
    }
    // 礼下（士燮）：有益牌（桃）追加残血/缺牌队友，不给敌人白回血；进攻牌（杀/伤害锦囊）只在
    // 敌人有破绽（残血或缺手牌）时追加，不无脑挂目标；减少目标仅用于撤下误指到己方的对象。
    if (skillId === 'shixie_lixia') {
        const lxAdd = ((ctx as any).shixie_lixia_addIndices as number[] | undefined) ?? []
        const lxRem = ((ctx as any).shixie_lixia_removeIndices as number[] | undefined) ?? []
        const lxCardId = String((ctx as any).shixie_lixia_cardId ?? '')
        const lxCaster = state.generals[targetIndex]
        const lxCard = lxCaster?.hand.find(c => c.id === lxCardId)
        const lxAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const lxAddAllies = lxAll.filter(({ i, g }) => lxAdd.includes(i) && !isEnemy(state, g!, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        const lxAddFoes = lxAll.filter(({ i, g }) => lxAdd.includes(i) && isEnemy(state, g!, playerId))
            .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        const lxRemoveAllies = lxAll.filter(({ i, g }) => lxRem.includes(i) && !isEnemy(state, g!, playerId))
        const lxRemoveFoes = lxAll.filter(({ i, g }) => lxRem.includes(i) && isEnemy(state, g!, playerId))
        const lxBeneficial = !!lxCard && isPeach(lxCard)
        const lxSlash = !!lxCard && isSlash(lxCard)
        let lxPick: { i: number } | undefined
        if (lxBeneficial) {
            // 桃：优先追加队友；没有可补的队友就撤下误指的敌人，绝不给敌人回血
            lxPick = lxAddAllies[0] ?? lxRemoveFoes[0]
        } else if (lxSlash) {
            // 杀：只追加有破绽的敌人（残血或缺牌）；敌人防得稳就不开礼下，也不撤己方目标
            const lxVulnerable = lxAddFoes.filter(({ g }) => g!.hp <= 2 || g!.hand.length <= 1)
            lxPick = lxVulnerable[0]
        } else {
            // 伤害/控制锦囊与未知牌：沿用进攻口径，优先敌人，其次撤下误指的己方目标
            lxPick = lxAddFoes[0] ?? lxRemoveAllies[0]
        }
        if (lxPick) { payload.targetIndex = lxPick.i; payload.targetIndices = [lxPick.i] }
        else payload.action = 'decline'
        return
    }
    // 谦吞（司马昭）：优先敌方手牌最多的核心，偷牌收益最大
    if (skillId === 'simazhao_qiantun') {
        const qtAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const qtFoes = qtAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const qtPool = qtFoes.length > 0 ? qtFoes : qtAll
        const qtPick = [...qtPool].sort((a, b) => b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
        if (qtPick) { payload.targetIndex = qtPick.i; payload.targetIndices = [qtPick.i] }
        else payload.action = 'decline'
        return
    }
    // 威肆（司马昭）：优先残血、缺手牌的敌方核心，易在决斗中打伤害并夺牌
    if (skillId === 'simazhao_weisi') {
        const wsAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const wsFoes = wsAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const wsPool = wsFoes.length > 0 ? wsFoes : wsAll
        const wsPick = [...wsPool].sort((a, b) => a.g!.hp - b.g!.hp
            || a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (wsPick) { payload.targetIndex = wsPick.i; payload.targetIndices = [wsPick.i] }
        else payload.action = 'decline'
        return
    }
    // 挟势（谋杨奉）：把本回合弃牌堆里的牌视为使用，目标策略统一走通用选目标（与具体武将无关）。
    if (skillId === 'yangfeng_mou_xieshi_target') {
        const yfActor = state.generals[targetIndex]
        const yfCardId = yfActor?.xieshiCardId
        const yfCard = yfCardId
            ? (getCentralCards(state).find((c) => c.id === yfCardId) ?? state.discard.find((c) => c.id === yfCardId))
            : undefined
        const yfPurpose = sharedPurposeOfCardName(yfCard?.name)
        const yfPick = pickSharedTarget(state, playerId, candidates, yfPurpose, { card: yfCard })
        if (yfPick !== undefined) { payload.targetIndex = yfPick; payload.targetIndices = [yfPick] }
        else payload.action = 'decline'
        return
    }
    // 佯疾（族荀双）：按牌名走通用选目标；无合法敌人目标时放弃。
    if (skillId === 'xunshuang_zu_banji_target') {
        const xsName = (ctx as any).xunshuang_zu_banji_cardName
        const xsPick = pickSharedTarget(state, playerId, candidates, sharedPurposeOfCardName(xsName))
        if (xsPick !== undefined) { payload.targetIndex = xsPick; payload.targetIndices = [xsPick] }
        else payload.action = 'decline'
        return
    }
    // 挟征（司马昭）：选目标各将一张手牌置于牌堆顶，然后视为使用【兵临城下】。
    // 为了打伤害（队友手牌里有【杀】可置顶）可优先选有【杀】的己方角色；不期望打伤害时优先选敌人。
    if (skillId === 'simazhao_xiezheng_pick') {
        const xzAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const xzSlashHolders = xzAll.filter(({ g }) => !isEnemy(state, g!, playerId)
            && g!.hand.some((c) => isSlashCard(c)))
            .sort((a, b) => {
                const av = Math.min(...a.g!.hand.filter((c) => isSlashCard(c)).map((c) => keepValue(c, a.g! as any)))
                const bv = Math.min(...b.g!.hand.filter((c) => isSlashCard(c)).map((c) => keepValue(c, b.g! as any)))
                return av - bv || a.i - b.i
            })
        let xzPick: number[]
        if (xzSlashHolders.length > 0) {
            xzPick = xzSlashHolders.slice(0, 3).map(({ i }) => i)
        } else {
            const xzFoes = xzAll.filter(({ g }) => isEnemy(state, g!, playerId))
            xzPick = [...(xzFoes.length > 0 ? xzFoes : xzAll)]
                .sort((a, b) => enemyTargetScore(state, b.g! as any) - enemyTargetScore(state, a.g! as any)
                    || b.g!.hand.length - a.g!.hand.length || a.i - b.i)
                .slice(0, 3).map(({ i }) => i)
        }
        if (xzPick.length > 0) payload.targetIndices = xzPick
        else payload.action = 'decline'
        return
    }
    // 挟征的兵临城下目标：通用杀/伤害目标策略，选己方集火敌人。
    if (skillId === 'simazhao_xiezheng_target') {
        const xzPick = pickSharedTarget(state, playerId, candidates, 'damage')
        if (xzPick !== undefined) { payload.targetIndex = xzPick; payload.targetIndices = [xzPick] }
        else payload.action = 'decline'
        return
    }
    // 问计（刘琦）：令一名其他角色交给你一张牌。优先选己方集火目标，或手牌数为 1 / 手牌全为高价值牌的目标
    // （对方会挑最低价值牌交出，手牌只剩 1 张或最低价值也高时收益最大）。
    if (skillId === 'liuqi_wenji_target') {
        const wjAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const wjFoes = state.generals.filter((g) => g.alive && isEnemy(state, g, playerId))
        const wjFocusScore = wjFoes.length > 0
            ? Math.max(...wjFoes.map((g) => enemyTargetScore(state, g as any)))
            : -Infinity
        const wjScore = ({ i, g }: { i: number; g: GeneralInstance }): number => {
            const pickable = [...g.hand, ...equippedCards(g)]
            if (pickable.length === 0) return -Infinity
            const minVal = Math.min(...pickable.map((c) => keepValue(c, g as any)))
            let score = 0
            if (isEnemy(state, g, playerId) && Math.abs(enemyTargetScore(state, g as any) - wjFocusScore) < 1e-6) {
                score += 1000
            }
            if (g.hand.length === 1) score += 800 + minVal * 2
            else score += minVal * 4
            if (!isEnemy(state, g, playerId)) score -= 250
            return score
        }
        const wjPick = [...wjAll].sort((a, b) => wjScore(b) - wjScore(a) || a.i - b.i)[0]
        if (wjPick) { payload.targetIndex = wjPick.i; payload.targetIndices = [wjPick.i] }
        else payload.action = 'decline'
        return
    }
    // 薪传（谋戏志才）：摸牌达到体力值的角色会把剩余流程交给下家；优先让己方
    // “体力-手牌”空档最大的队友先摸，吃满补牌，不能按座次送给敌人。
    if (skillId === 'xizhicai_mou_xinchuan_target') {
        const xcAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const xcAlly = xcAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        const xcPick = [...(xcAlly.length > 0 ? xcAlly : xcAll)]
            .sort((a, b) => (b.g!.hp - b.g!.hand.length) - (a.g!.hp - a.g!.hand.length)
                || a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (xcPick) { payload.targetIndex = xcPick.i; payload.targetIndices = [xcPick.i] }
        else payload.action = 'decline'
        return
    }
    // 玉玺/知己知彼 / 捷悟：观看或明置一名角色的手牌，挑手牌最多的敌人信息/收益最大。
    if (skillId === 'yuxi_zhibi_target' || skillId === 'yangxiu_zu_jiewu_target') {
        const infoAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const infoFoes = infoAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const infoPick = [...(infoFoes.length > 0 ? infoFoes : infoAll)]
            .sort((a, b) => b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
        if (infoPick) { payload.targetIndex = infoPick.i; payload.targetIndices = [infoPick.i] }
        else payload.action = 'decline'
        return
    }
    // 武圣（SP关羽）：令一名其他角色展示手牌，本阶段对其使用前 X 张【杀】无距离次数限制并摸牌。
    // 只应选择敌人（展示队友手牌没有进攻收益），在敌人中优先红色手牌/手牌多者。
    if (skillId === 'guanyu_sp_wusheng_target') {
        const wsFoes = candidates.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => {
                const ar = a.g!.hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
                const br = b.g!.hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
                return br - ar || b.g!.hand.length - a.g!.hand.length || a.i - b.i
            })
        const wsPick = wsFoes[0]
        if (wsPick) { payload.targetIndex = wsPick.i; payload.targetIndices = [wsPick.i] }
        else payload.action = 'decline'
        return
    }
    // 贤膺（秦朗）：视为使用牌的目标统一走通用选目标（拆/顺、杀/伤害、借刀持刀者/借刀目标）。
    if (skillId === 'qinlang_xianying_end_holder') {
        const xyPick = pickSharedTarget(state, playerId, candidates, 'borrowHolder')
        if (xyPick !== undefined) { payload.targetIndex = xyPick; payload.targetIndices = [xyPick] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'qinlang_xianying_end_target') {
        const xyActor = state.generals[targetIndex]
        const xyCardId = String((ctx as any).qinlang_xianying_endCardId ?? '')
        const xyCard = xyActor?.xianyingEndCards?.find((c) => c.id === xyCardId)
        const xyHolder = (ctx as any).qinlang_xianying_holderIndex as number | undefined
        const xyPurpose: SharedTargetPurpose = xyHolder !== undefined
            ? 'borrowVictim'
            : sharedPurposeOfCardName(xyCard?.name)
        const xyPick = pickSharedTarget(state, playerId, candidates, xyPurpose, { card: xyCard, holderIndex: xyHolder })
        if (xyPick !== undefined) { payload.targetIndex = xyPick; payload.targetIndices = [xyPick] }
        else payload.action = 'decline'
        return
    }
    // 玄注（鲁凯）：视为使用牌的目标统一走通用选目标（拆/顺、杀/伤害、借刀持刀者/借刀目标）。
    if (skillId === 'lukai_xuanzhu_slash_target') {
        const lkPick = pickSharedTarget(state, playerId, candidates, 'slash')
        if (lkPick !== undefined) { payload.targetIndex = lkPick; payload.targetIndices = [lkPick] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'lukai_xuanzhu_trick_target') {
        const lkName = (ctx as any).lukai_xuanzhu_cardName
        const lkPick = pickSharedTarget(state, playerId, candidates, sharedPurposeOfCardName(lkName))
        if (lkPick !== undefined) { payload.targetIndex = lkPick; payload.targetIndices = [lkPick] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'lukai_xuanzhu_holder') {
        const lkPick = pickSharedTarget(state, playerId, candidates, 'borrowHolder')
        if (lkPick !== undefined) { payload.targetIndex = lkPick; payload.targetIndices = [lkPick] }
        else payload.action = 'decline'
        return
    }
    if (skillId === 'lukai_xuanzhu_victim') {
        const lkHolder = (ctx as any).lukai_xuanzhu_holderIndex as number | undefined
        const lkPick = pickSharedTarget(state, playerId, candidates, 'borrowVictim', { holderIndex: lkHolder })
        if (lkPick !== undefined) { payload.targetIndex = lkPick; payload.targetIndices = [lkPick] }
        else payload.action = 'decline'
        return
    }
    // 暴袭（星董卓）：视为使用【杀】/【决斗】，按通用杀/伤害目标策略选己方集火敌人。
    if (skillId === 'dongzhuo_xing_baoxi_target') {
        const bxActor = state.generals[targetIndex]
        const bxCardId = String((ctx as any).dongzhuo_xing_baoxi_cardId ?? '')
        const bxCard = bxActor?.hand.find((c) => c.id === bxCardId)
        const bxMode = String((ctx as any).dongzhuo_xing_baoxi_mode ?? 'slash')
        const bxPick = pickSharedTarget(state, playerId, candidates, bxMode === 'slash' ? 'slash' : 'damage', { card: bxCard })
        if (bxPick !== undefined) { payload.targetIndex = bxPick; payload.targetIndices = [bxPick] }
        else payload.action = 'decline'
        return
    }
    // 矫诏（界司马懿）：视为使用【杀】/单体锦囊，按通用选目标策略（拆/顺 vs 杀/伤害）。
    if (skillId === 'jiaozhao_virtual') {
        const jzName = (ctx as any).simayi_jing_jiaozhao_virtualName
        const jzPick = pickSharedTarget(state, playerId, candidates, sharedPurposeOfCardName(jzName))
        if (jzPick !== undefined) { payload.targetIndex = jzPick; payload.targetIndices = [jzPick] }
        else payload.action = 'decline'
        return
    }
    // 追德（夏侯徽）：死亡时令一名其他角色摸四张不同牌名基本牌，必须挑己方补牌，
    // 优先手牌最少的队友，不能按座次把四张牌送给敌人。
    if (skillId === 'xiahouhui_zhuide') {
        const zdAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const zdAlly = zdAll.filter(({ g }) => !isEnemy(state, g!, playerId))
            .sort((a, b) => a.g!.hand.length - b.g!.hand.length || b.g!.hp - a.g!.hp || a.i - b.i)
        const zdPick = zdAlly[0] ?? zdAll.sort((a, b) => a.i - b.i)[0]
        if (zdPick) { payload.targetIndex = zdPick.i; payload.targetIndices = [zdPick.i] }
        else payload.action = 'decline'
        return
    }
    // 抚悼（丁夫人）：开局选同伴，互指摸牌/决裂都围绕同伴生效，必须选己方（优先体力厚、
    // 站得久的队友），不能把第一个座次的敌人当同伴。
    if (skillId === 'dingfuren_fudao_target') {
        const fdAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const fdAlly = fdAll.filter(({ g }) => !isEnemy(state, g!, playerId))
            .sort((a, b) => b.g!.hp - a.g!.hp || b.g!.maxHp - a.g!.maxHp || a.i - b.i)
        const fdPick = fdAlly[0] ?? fdAll.sort((a, b) => a.i - b.i)[0]
        if (fdPick) { payload.targetIndex = fdPick.i; payload.targetIndices = [fdPick.i] }
        else payload.action = 'decline'
        return
    }
    // 讽言（丁夫人）：交牌模式偷手牌最多的敌人；视为杀模式按敌方威胁/残血排序挑目标。
    if (skillId === 'dingfuren_fengyan_target') {
        const fyAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const fyFoes = fyAll.filter(({ g }) => isEnemy(state, g!, playerId))
        const fyMode = String((ctx as any).dingfuren_fengyan_mode ?? 'hand')
        const fyPool = fyFoes.length > 0 ? fyFoes : fyAll
        const fyPick = fyMode === 'hand'
            ? [...fyPool].sort((a, b) => b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
            : [...fyPool].sort((a, b) => enemyTargetScore(state, b.g!) - enemyTargetScore(state, a.g!)
                || a.g!.hp - b.g!.hp || a.i - b.i)[0]
        if (fyPick) { payload.targetIndex = fyPick.i; payload.targetIndices = [fyPick.i] }
        else payload.action = 'decline'
        return
    }
    // 暗织（薛灵芸）：黑色判定后把本回合两张弃牌交给一名非当前回合角色，优先己方手牌最少的队友。
    if (skillId === 'xuelingyun_anzhi_black_target') {
        const azAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const azAlly = azAll.filter(({ g }) => !isEnemy(state, g!, playerId))
            .sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)
        const azPick = azAlly[0] ?? [...azAll].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (azPick) { payload.targetIndex = azPick.i; payload.targetIndices = [azPick.i] }
        else payload.action = 'decline'
        return
    }
    // 镇舷（志孙权）：【桃】按牌规则只能对自己使用（若交进这里也只选自己，不选队友/敌人）；
    // 其余需要目标的进攻牌优先敌方（残血、少手牌）。
    if (skillId === 'sunquan_zhi_zhenxian_target') {
        const zxActor = state.generals[targetIndex]
        const zxCardId = String((ctx as any).sunquan_zhi_zhenxian_cardId ?? '')
        const zxCard = zxActor?.hand.find((c) => c.id === zxCardId) ?? state.discard.find((c) => c.id === zxCardId)
        const zxAll = candidates.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        let zxPick: { i: number; g: GeneralInstance } | undefined
        if (zxCard && String(zxCard.name) === String(BasicCardName.PEACH)) {
            zxPick = zxAll.find(({ i }) => i === targetIndex)
        } else {
            const zxFoes = zxAll.filter(({ g }) => isEnemy(state, g!, playerId))
                .sort((a, b) => a.g!.hp - b.g!.hp || a.g!.hand.length - b.g!.hand.length || a.i - b.i)
            zxPick = zxFoes[0] ?? zxAll[0]
        }
        if (zxPick) { payload.targetIndex = zxPick.i; payload.targetIndices = [zxPick.i] }
        else payload.action = 'decline'
        return
    }
    const enemies = candidates.filter((idx) => isEnemy(state, state.generals[idx], playerId))
    const pick = (enemies.length > 0 ? enemies : candidates)[0]
    if (pick !== undefined) payload.targetIndex = pick
    else payload.action = 'decline'
    return
}





