import { enterDiscardPile } from './card-loss-hooks'
/**
 * 选项类技能的第二阶段处理器（是否发动 / 选项目之后的结算）。
 *
 * 这些条目原先内联在 game-actions/index.ts 的 SKILL_OPTION_HANDLERS 里。迁出后由
 * createOptionHandlers 返回、index.ts 统一注册，index.ts 只保留尚未迁走的条目。
 *
 * 依赖方向：本文件不 import index；index.ts 在末尾把自己的结算函数注入进来，
 * 保持 index → options 单向（依赖方向守卫会检查这一点）。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, GamePhase, ResponseType, TurnPhase, type Card, type GeneralInstance, type GameState, type PendingResponse } from 'sgsoffline-shared'
import { resolveTargets, registerSkillResponse, type ResponseHandler, type SkillOptionHandler } from '../skill-registry'
import { kongchengBlocksTarget } from '../target-predicates'
import { pendingCtx, type PendingContext } from '../pending-context'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import { randomInt } from '../rng'
import { drawCards } from '../deck'
import { addLog, getActiveGeneral, getAttackRange, maybeChunlaoPickup } from '../game-state'
import { cardFullName, SUIT_SYMBOL } from '../card-utils'
import { continueFromPrepPhase, enterDiscardPhaseOrSkip, finishJudgePhaseAndContinue, finishTurn, runTurnStart } from '../turn-manager'
import { checkTuntian, changeMaxHp, clearCentralMark, clearEquipSlot, detachCardFromHandOrEquip, discardCardsOf, equipCardsOf, findCardInHandOrEquip, currentPhaseKey, hasCardInArea, hasCardInHandOrEquip, hasSkill, indexOfGeneral, pushReplacedEquip, recoverHp, spendRenjie, triggerLianying, triggerXiaoji, wineUsableThisTurn, markWineUsed } from './base'
import { askPickCard } from './responses/shared'
import { checkMingzhe, dealDamage, drawForGeneral, loseHp, maybeShangshi, removeCardFromHandOrEquip, triggerNishou } from './damage'
import { markDaili, settleJianbaiKeep } from './expansion-cards'
import { cancelActiveSkillUse } from './skill-use-cancel'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
/**
 * 依赖注入：本模块不反向 import index。index.ts 在末尾调用 createOptionHandlers
 * 并把自己的结算函数传进来，依赖方向保持 index → options 单向。
 */
export interface OptionDeps {
    advanceTurnGuarded: (state: GameState) => void
    applyJianzhuanOption: (state: GameState, general: GeneralInstance, option: number, x: number, targetIdx?: number) => void
    applyJieming: (state: GameState, who: GeneralInstance, mode: 1 | 2, ownerIdx?: number) => void
    discardRandomHandCardOf: (state: GameState, picker: GeneralInstance, victim: GeneralInstance) => Card | undefined
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
    gainRandomCardFrom: (state: GameState, picker: GeneralInstance, victim: GeneralInstance) => Card | undefined
    grantJieQingxiBonus: (attacker: GeneralInstance, cardId: string, targetIdx: number) => void
    handleBasicCard: (
        state: GameState, general: GeneralInstance, card: Card,
        cardIdx: number, targets: GeneralInstance[],
    ) => { error: string } | void
    isCardUsableAsAttack: (general: GeneralInstance, card: Card) => boolean
    jianyingSlashTargets: (state: GameState, general: GeneralInstance, card: Card) => number[]
    markBasicUsed: (general: GeneralInstance, name: string) => void
    pindianStart: (
        state: GameState, initiator: GeneralInstance, opponent: GeneralInstance,
        skillId: string, skillName: string, extra?: Record<string, unknown>,
    ) => boolean
    pingjianVisitorSkills: (generalId: string) => { id: string; name: string }[]
    pushFenchengStep: (state: GameState, order: number[], pos: number, need: number, userIndex: number) => void
    pushJieQingxiChoice: (
        state: GameState, attackerIdx: number, cardId: string,
        targetIndices: number[], pos: number, dropWeapon: boolean,
    ) => void
    runZhuzhiAnguoStep: (
        state: GameState, owner: GeneralInstance, targetIdx: number, step: number, gained: number,
    ) => void
    askZhuzhiAnguoSlash: (
        state: GameState, owner: GeneralInstance, targetIdx: number, step: number, gained: number,
    ) => void
    resolveZhuzhiAnguoSlashChoice: (
        state: GameState, pending: PendingResponse, action: string | undefined,
    ) => { error: string } | void
    resolveJiaozhaoVirtual: (state: GameState, owner: GeneralInstance, name: string, targetIdx?: number) => void
    useJiaozhaoDeclaredCard: (state: GameState, owner: GeneralInstance, targetIdx: number) => void
    resolveMoukui: (state: GameState, general: GeneralInstance, ctx: PendingContext, action: string) => void
    resolveMoukuiJing: (state: GameState, general: GeneralInstance, ctx: PendingContext, action: string) => void
    resolveZhuimingReveal: (
        state: GameState, owner: GeneralInstance | undefined, target: GeneralInstance,
        resume: { machao_shan_zhuiming_targetIndex: number; machao_shan_zhuiming_cardId: string; machao_shan_zhuiming_color: string },
    ) => void
    setJianmieColor: (state: GameState, generalIndex: number, color: string) => void
    takeJianmieColor: (state: GameState, generalIndex: number) => string | undefined
    triggerFenji: (state: GameState, victim: GeneralInstance, source: GeneralInstance) => void
    triggerJianying: (state: GameState, general: GeneralInstance, card: Card) => void
    useVirtualDuel: (state: GameState, source: GeneralInstance, targetIndex: number, label: string) => void
    useVirtualSlash: (
        state: GameState, source: GeneralInstance, targetIndex: number,
        opts?: {
            label?: string; nature?: 'normal' | 'fire' | 'thunder'
            noRange?: boolean; noLimit?: boolean
        },
    ) => { error: string } | void
    visitorWeakness: (generalId: string) => number
    xunyouZuDaojieOption: SkillOptionHandler
}

// 胆守①弃置目标哪张牌：由发动者从目标区域里自己选，再进入本次执行的弃牌代价
function askZhuranDanshouCost(state: GameState, general: GeneralInstance, item: number): void {
    const dsPool = [
        ...general.hand.map(c => c.id),
        ...Object.values(EquipSlot).map(slot => general.equip[slot]?.id),
    ].filter((id): id is string => !!id)
    const dsCost = Math.min(item, dsPool.length)
    if (dsCost > 0) {
        askPickCard(state, general, 'zhuran_danshou_cost', '胆守',
            `弃置${dsCost}张牌（本次执行的是第${item}项）`, {
                count: dsCost,
                mode: 'discard',
                candidateCardIds: dsPool,
                extra: { allowEquip: true, exactCount: true },
            })
    }
}

/** 秉正（董允）：目标手牌数调整后的后续——等于体力值时董允摸一张并可交给其一张牌 */
function finishDongyunBingzheng(state: GameState, owner: GeneralInstance | undefined, target: GeneralInstance | undefined): void {
    if (!owner?.alive || !target?.alive) return
    if (target.hand.length !== target.hp) return
    const name = getGeneralName(owner)
    const selfDraw = drawCards(state, 1)
    owner.hand.push(...selfDraw)
    addLog(state, `【${name}】【秉正】其手牌数等于体力值，摸${selfDraw.length}张牌`)
    if (owner.hand.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_GIVE_CARDS,
            targetGeneralIndex: state.generals.indexOf(owner),
            context: { skillId: 'dongyun_bingzheng', skillName: '秉正', toIndex: state.generals.indexOf(target), count: 1 },
        })
    }
}

// 秉正（董允）：令目标弃置一张手牌时必须由其本人挑选（不能用引擎自动拿第一张/装备）
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'dongyun_bingzheng_pick', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    const card = general.hand.find((c) => c.id === picked.ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    general.hand = general.hand.filter((c) => c.id !== card.id)
    discardCardsOf(state, general, [card])
    const owner = state.generals[(ctx.dongyun_bingzheng_ownerIndex as number | undefined) ?? -1]
    const target = state.generals[(ctx.dongyun_bingzheng_targetIndex as number | undefined) ?? -1]
    addLog(state, `【${getGeneralName(owner ?? general)}】发动【秉正】，令【${getGeneralName(general)}】弃置一张手牌`)
    finishDongyunBingzheng(state, owner, target)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhuran_danshou_discard', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[(ctx.zhuran_danshou_targetIndex as number) ?? -1]
    const item = Number(ctx.zhuran_danshou_item ?? 1)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择一张牌' }
    if (!target?.alive) { state.pendingResponseQueue.shift(); return }
    const pool = new Set([...target.hand, ...equipCardsOf(target)].map(c => c.id))
    if (!ids.every(id => pool.has(id))) return { error: '只能选择目标区域里的牌' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, target, ids[0])
    if (removed && typeof removed === 'object' && 'error' in removed) return
    addLog(state, `【${getGeneralName(general)}】发动【胆守①】，弃置【${getGeneralName(target)}】的${cardFullName(removed as Card)}`)
    askZhuranDanshouCost(state, general, item)
}) as ResponseHandler)

export function createOptionHandlers(deps: OptionDeps): Record<string, SkillOptionHandler> {
    const {
        advanceTurnGuarded, applyJianzhuanOption, applyJieming, discardRandomHandCardOf, flipGeneral,
        gainRandomCardFrom, grantJieQingxiBonus, handleBasicCard, isCardUsableAsAttack, jianyingSlashTargets,
        markBasicUsed, pindianStart, pingjianVisitorSkills, pushFenchengStep, pushJieQingxiChoice,
        resolveJiaozhaoVirtual, resolveMoukui, resolveMoukuiJing, resolveZhuimingReveal,
        useJiaozhaoDeclaredCard,
        setJianmieColor, takeJianmieColor, triggerFenji, triggerJianying,
        useVirtualDuel, useVirtualSlash, visitorWeakness, xunyouZuDaojieOption,
        runZhuzhiAnguoStep, askZhuzhiAnguoSlash, resolveZhuzhiAnguoSlashChoice,
    } = deps

    /** 怀异：两种颜色分支——弃一种颜色的所有手牌，再选至多 X 名角色各取一张 */
    const huaiyiColorOption: SkillOptionHandler = (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const selfIdx = state.generals.indexOf(general)
        const name = getGeneralName(general)
        const skillId = (ctx.skillId as string | undefined) ?? 'gongsunyuan_jie_huaiyi'
        state.pendingResponseQueue.shift()
        if (action !== 'red' && action !== 'black') {
            cancelActiveSkillUse(state, general, skillId, pending)
            addLog(state, `【${name}】【怀异】取消发动（不展示手牌、不消耗本阶段限次）`)
            return
        }
        general.huaiyiUsesPhase = (general.huaiyiUsesPhase ?? 0) + 1
        addLog(state, `【${name}】发动【怀异】，展示${general.hand.length}张手牌`)
        markDaili(state, general, [...general.hand])
        const isRed = action === 'red'
        const toDiscard = general.hand.filter(c => {
            const red = c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
            return isRed ? red : !red
        })
        for (const card of [...toDiscard]) {
            const idx = general.hand.indexOf(card)
            if (idx >= 0) general.hand.splice(idx, 1)
            enterDiscardPile(state, card)
            checkMingzhe(state, general, card)
        }
        const x = toDiscard.length
        addLog(state, `【${name}】【怀异】弃置了${x}张${isRed ? '红' : '黑'}色手牌`)
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== selfIdx
                && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
            .map(({ i }) => i)
        if (x === 0 || candidates.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId,
                skillName: '怀异',
                description: `选择至多${Math.min(x, candidates.length)}名其他角色，各获得其一张牌`,
                candidateIndices: candidates,
                multi: true,
                maxPicks: Math.min(x, candidates.length),
            },
        })
    }

    return {
    // 坚白（族陆郁生）：锁定技，只选保留的花色（选项由引擎给出），其余手牌重铸
    'luyusheng_zu_jianbai': (state, general, pending, action) => {
        state.pendingResponseQueue.shift()
        if (!action || !action.startsWith('keep:')) return
        settleJianbaiKeep(state, general, action.slice(5))
    },

    'jushou_jie_jianying_use': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const selfIdx = state.generals.indexOf(general)
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action === 'decline') {
            addLog(state, `【${name}】放弃发动【渐营】`)
            return
        }
        const jyCardId = ctx.jushou_jianying_cardId as string | undefined
        const jyCard = jyCardId ? findCardInHandOrEquip(general, jyCardId) : undefined
        if (!jyCard) return
        // 上一张牌有花色时，此牌花色视为与上一张相同；点数仍是这张牌自己的
        const prev = general.lastUsedCard
        const usedSuit = prev?.suit ?? jyCard.suit
        if (action === 'peach' || action === 'wine') {
            const removed = removeCardFromHandOrEquip(state, general, jyCard.id)
            if ('error' in removed) return removed
            general.jianyingUsePhase = currentPhaseKey(state)
            if (action === 'peach') {
                recoverHp(state, general, 1)
                markBasicUsed(general, BasicCardName.PEACH)
                addLog(state, `【${name}】发动【渐营】，将${cardFullName(jyCard)}当【桃】使用，回复至 ${general.hp}/${general.maxHp}`)
            } else {
                markWineUsed(state, general)
                addLog(state, `【${name}】发动【渐营】，将${cardFullName(jyCard)}当【酒】使用，下一张【杀】伤害+1`)
            }
            triggerJianying(state, general, { ...jyCard, suit: usedSuit })
            return
        }
        // 【杀】的目标要在付掉这张牌之后再选，候选按“牌已离开装备区”的口径核对一次
        const jyTargets = jianyingSlashTargets(state, general, jyCard)
        if (jyTargets.length === 0) {
            addLog(state, `【${name}】攻击范围内没有合法目标，放弃发动【渐营】`)
            return
        }
        const removed = removeCardFromHandOrEquip(state, general, jyCard.id)
        if ('error' in removed) return removed
        general.jianyingUsePhase = currentPhaseKey(state)
        addLog(state, `【${name}】发动【渐营】，将${cardFullName(jyCard)}当【杀】使用`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'jushou_jie_jianying_target',
                skillName: '渐营',
                description: '选择【杀】的目标（受距离限制）',
                candidateIndices: jyTargets,
                jushou_jie_jianying_target_nature: action === 'fire_slash' ? 'fire'
                    : action === 'thunder_slash' ? 'thunder' : 'normal',
                jushou_jie_jianying_target_suit: usedSuit,
                jushou_jie_jianying_target_value: jyCard.value,
            },
        })
        return
    },

    'dongzhuo_banghuai': (state, general, pending, action) => {
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action === 'reduceMaxHp') {
            changeMaxHp(state, general, -1)
            addLog(state, `【${name}】【崩坏】减1点体力上限`)
        } else {
            loseHp(state, general, 1)
            addLog(state, `【${name}】【崩坏】失去1点体力`)
        }
        advanceTurnGuarded(state)
        return
    },

    'zhugedan_benghuai': (state, general, pending, action) => {
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action === 'reduceMaxHp') {
            changeMaxHp(state, general, -1)
            addLog(state, `【${name}】【崩坏】减1点体力上限`)
        } else {
            loseHp(state, general, 1)
            addLog(state, `【${name}】【崩坏】失去1点体力`)
        }
        advanceTurnGuarded(state)
        return
    },

    'caoxiu_jie_qingxi': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const jqAtk = state.generals[ctx.caoxiu_jie_qingxi_jieAttackerIndex as number]
        const jqTgtIdx = ctx.caoxiu_jie_qingxi_jieTargetIndex as number
        const jqTgt = state.generals[jqTgtIdx]
        const jqTargets = ((ctx.caoxiu_jie_qingxi_targetIndices as number[]) ?? [jqTgtIdx])
        const jqPos = (ctx.caoxiu_jie_qingxi_pos as number) ?? 0
        const jqDropWeapon = !!ctx.caoxiu_jie_qingxi_dropWeapon
        if (!jqAtk || !jqTgt) {
            pushJieQingxiChoice(state, ctx.caoxiu_jie_qingxi_jieAttackerIndex as number,
                ctx.caoxiu_jie_qingxi_cardId as string, jqTargets, jqPos + 1, jqDropWeapon)
            return
        }
        const withBonus = action === 'damage' || action === 'both'
        if (withBonus) {
            grantJieQingxiBonus(jqAtk, ctx.caoxiu_jie_qingxi_cardId as string, jqTgtIdx)
            addLog(state, `【${getGeneralName(jqTgt)}】为【倾袭】选择令此【杀】伤害+1`)
        }
        const discardCount = Math.min(
            Math.max(0, (ctx.caoxiu_jie_qingxi_count as number) ?? 0),
            jqTgt.alive
                ? jqTgt.hand.length + Object.values(jqTgt.equip ?? {}).filter(Boolean).length
                : 0,
        )
        if ((action === 'discard' || action === 'both') && discardCount > 0 && jqTgt.alive) {
            // 文本「弃置你攻击范围张牌」包含手牌与装备区；具体弃哪几张由目标自己选（人工选牌）
            const pushed = pushPickOwnCardAsk(state, jqTgt, {
                skillId: 'caoxiu_jie_qingxi',
                skillName: '倾袭',
                description: `弃置${discardCount}张牌`,
                count: discardCount,
                allowEquip: true,
                extraContext: {
                    caoxiu_jie_qingxi_jieAttackerIndex: ctx.caoxiu_jie_qingxi_jieAttackerIndex,
                    caoxiu_jie_qingxi_jieTargetIndex: jqTgtIdx,
                    caoxiu_jie_qingxi_cardId: ctx.caoxiu_jie_qingxi_cardId,
                    caoxiu_jie_qingxi_targetIndices: jqTargets,
                    caoxiu_jie_qingxi_pos: jqPos,
                    caoxiu_jie_qingxi_dropWeapon: jqDropWeapon,
                },
            })
            if (pushed) return
        }
        pushJieQingxiChoice(state, ctx.caoxiu_jie_qingxi_jieAttackerIndex as number,
            ctx.caoxiu_jie_qingxi_cardId as string, jqTargets, jqPos + 1, jqDropWeapon)
        return
    },

    // ── 眩惑（界法正）：受牌角色选择视为使用【杀】/【决斗】，或交出所有手牌
    'fazheng_jie_xuanhuo_choice': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const owner = state.generals[ctx.fazheng_jie_xuanhuo_userIndex as number]
        const target = state.generals[ctx.fazheng_jie_xuanhuo_slashTargetIndex as number]
        const skipAction = ctx.fazheng_jie_xuanhuo_skipAction === true
        state.pendingResponseQueue.shift()
        const resume = () => {
            if (!owner?.alive) return
            if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'fazheng_jie_xuanhuo_resume')) return
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(owner),
                context: {
                    skillId: 'fazheng_jie_xuanhuo_resume',
                    autoExecute: true,
                    fazheng_jie_xuanhuo_resumeIndex: state.generals.indexOf(owner),
                    fazheng_jie_xuanhuo_skipAction: skipAction,
                },
            })
        }
        if (action === 'giveAll') {
            if (owner?.alive) {
                const moved = general.hand.splice(0)
                owner.hand.push(...moved)
                addLog(state, `【${getGeneralName(general)}】【眩惑】将所有手牌交给【${getGeneralName(owner)}】`)
            }
            resume()
            return
        }
        if (!target?.alive) {
            resume()
            return
        }
        if (action === 'attack' || action === 'fire_slash' || action === 'thunder_slash') {
            const nature = action === 'fire_slash' ? 'fire'
                : action === 'thunder_slash' ? 'thunder' : 'normal'
            // 原文「视为对你选择的角色使用一张…【杀】」，点名目标 ⇒ 无距离、不计次数
            const res = useVirtualSlash(state, general, state.generals.indexOf(target), {
                label: '【眩惑】', nature, noRange: true, noLimit: true,
            })
            if (res && 'error' in res) addLog(state, `【眩惑】${res.error}`)
            resume()
            return
        }
        if (action === 'duel') {
            useVirtualDuel(state, general, state.generals.indexOf(target), '眩惑')
            resume()
            return
        }
        resume()
    },

    'zhangchunhua_jianmie_opp': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const oppColor = action === 'red' ? 'red' : action === 'black' ? 'black' : undefined
        if (!oppColor) return { error: '请选择一种颜色' }
        state.pendingResponseQueue.shift()
        const jmOwner = state.generals[ctx.zhangchunhua_jianmie_ownerIndex as number]
        if (!jmOwner?.alive || !general.alive) return
        const discardByColor = (g: GeneralInstance, color: string): number => {
            const kept: Card[] = []
            const removed: Card[] = []
            for (const c of g.hand) {
                const isRed = c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                if ((color === 'red') === isRed) removed.push(c)
                else kept.push(c)
            }
            g.hand = kept
            if (removed.length > 0) {
                enterDiscardPile(state, ...removed)
                maybeChunlaoPickup(state, g, removed)
            }
            return removed.length
        }
        const ownerColor = takeJianmieColor(state, ctx.zhangchunhua_jianmie_ownerIndex as number) ?? 'red'
        const ownerCount = discardByColor(jmOwner, ownerColor)
        const oppCount = discardByColor(general, oppColor)
        addLog(state, `【翦灭】【${getGeneralName(jmOwner)}】弃置${ownerCount}张${ownerColor === 'red' ? '红' : '黑'}色手牌，【${getGeneralName(general)}】弃置${oppCount}张${oppColor === 'red' ? '红' : '黑'}色手牌`)
        // 弃牌属于失去手牌：先按当前回合方的座次结算双方的【伤逝】，再产生【决斗】
        const ownerAsked = maybeShangshi(state, jmOwner)
        const oppAsked = maybeShangshi(state, general)
        if (ownerCount === oppCount) {
            addLog(state, '【翦灭】：双方弃牌数相同，不产生【决斗】')
            return
        }
        const jmDuelUser = ownerCount > oppCount ? jmOwner : general
        const jmDuelTarget = ownerCount > oppCount ? general : jmOwner
        if (ownerAsked || oppAsked) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(jmDuelUser),
                context: {
                    skillId: 'zhangchunhua_jianmie_duel',
                    autoExecute: true,
                    zhangchunhua_jianmie_duel_userIndex: state.generals.indexOf(jmDuelUser),
                    zhangchunhua_jianmie_duel_targetIndex: state.generals.indexOf(jmDuelTarget),
                },
            })
            return
        }
        useVirtualDuel(state, jmDuelUser, state.generals.indexOf(jmDuelTarget), '翦灭')
        return
    },

    'simayi_shen_jizhi': (state, general, pending, action) => {
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        if (!spendRenjie(state, general)) return
        const jlJzDrawn = drawForGeneral(state, general, 1)
        general.hand.push(...jlJzDrawn)
        addLog(state, `【${name}】【极略·集智】摸${jlJzDrawn.length}张牌`)
        return
    },

    'huanggai_jiangji': (state, general, pending, action) => {
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (general.acquiredSkills.includes('huanggai_kurou')
            || general.acquiredSkills.includes('huanggai_jiangji_zhaxiang')) return
        const pickZhaxiang = action === 'zhaxiang'
        const skillId = pickZhaxiang ? 'huanggai_jiangji_zhaxiang' : 'huanggai_kurou'
        general.acquiredSkills.push(skillId)
        addLog(state, `【${name}】发动【将计】，获得【${pickZhaxiang ? '诈降' : '苦肉'}】`)
        return
    },

    'diaochan_jie_qiaoji': (state, general, pending, action) => {
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (general.qiaojiSkill) return
        const qjLihun = action === 'lihun'
        const qjSkill = qjLihun ? 'diaochan_jie_lihun' : 'diaochan_lijian'
        general.qiaojiSkill = qjSkill
        if (!general.acquiredSkills.includes(qjSkill)) general.acquiredSkills.push(qjSkill)
        addLog(state, `【${name}】发动【巧计】，获得【${qjLihun ? '离魂' : '离间'}】`)
        return
    },

    'jiangwan_jing_shoucheng': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const target = state.generals[(ctx.jiangwan_jing_shoucheng_targetIndex as number) ?? -1]
        if (!target?.alive) return
        const drawn = drawCards(state, 1)
        target.hand.push(...drawn)
        addLog(state, `【${name}】发动【守成】，令【${getGeneralName(target)}】摸${drawn.length}张牌`)
        return
    },

    'guanyu_jie_yijue_heal': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action !== 'heal') return
        const yjHealTarget = state.generals[ctx.guanyu_jie_yijue_healIndex as number]
        if (yjHealTarget?.alive && yjHealTarget.hp < yjHealTarget.maxHp) {
            recoverHp(state, yjHealTarget, 1)
            addLog(state, `【${name}】【义绝】令【${getGeneralName(yjHealTarget)}】回复1点体力（${yjHealTarget.hp}/${yjHealTarget.maxHp}）`)
        }
        return
    },

    'huangyueying_jizhi': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        const jzCardId = ctx.huangyueying_jizhi_cardId as string | undefined
        if (!jzCardId) return
        const jzCard = findCardInHandOrEquip(general, jzCardId)
        if (!jzCard) return
        const jzRemoved = removeCardFromHandOrEquip(state, general, jzCardId)
        if ('error' in jzRemoved) return
        general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
        addLog(state, `【${name}】【集智】弃置${cardFullName(jzCard)}，本回合手牌上限+1`)
        return
    },

    'caocao_jie_shuzhi': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        const choice = action === 'qingzheng' ? 'caocao_jie_qingzheng' : 'caocao_jie_jianxiong'
        general.shuzhiLimited = choice
        addLog(state, `【${name}】【述志】将【${choice === 'caocao_jie_qingzheng' ? '清正' : '奸雄'}】修改为限定技`)
        if (ctx.caocao_jie_shuzhi_start && state.phase === GamePhase.PLAYING
            && state.turnPhase === TurnPhase.TURN_START
            && state.activeGeneralIndex >= 0
            && state.pendingResponseQueue.length === 0) {
            runTurnStart(state)
        }
        return
    },

    'huangzhong_liegong': (state, general, pending, action) => {
        const ctx = pendingCtx(pending)
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const lgTargetIdx = ctx.huangzhong_liegong_targetIndex as number
        const lgVictim = state.generals[lgTargetIdx]
        if (ctx.huangzhong_liegong_noDodge) {
            const lgDodge = state.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
            if (lgDodge) pendingCtx(lgDodge).unavoidable = true
        }
        if (ctx.huangzhong_liegong_bonus) {
            const lgBonusTargets = general.liegongBonusTargets ?? []
            if (!lgBonusTargets.includes(lgTargetIdx)) general.liegongBonusTargets = [...lgBonusTargets, lgTargetIdx]
        }
        addLog(state, `【${name}】发动【烈弓】${ctx.huangzhong_liegong_noDodge ? '：其不能使用【闪】' : ''}${ctx.huangzhong_liegong_bonus ? '：此【杀】伤害+1' : ''}（目标：${lgVictim ? getGeneralName(lgVictim) : '?'}）`)
        return
    },

        'tianfeng_shi_sijian': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            if (action === 'beishui' && !ctx.tianfeng_shi_sijian_canBeishui) return
            state.pendingResponseQueue.shift()
            if (action === 'decline') return
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            const turn = state.turnSerial ?? 0
            if (general.sijianTurn !== turn) {
                general.sijianTurn = turn
                general.sijianUsed = 0
            }
            general.sijianUsed = (general.sijianUsed ?? 0) + 1
            const wantTarget = action === 'opt1' || action === 'beishui'
            const wantDraw = action === 'opt2' || action === 'beishui'
            if (wantDraw) {
                const current = getActiveGeneral(state)
                if (current?.alive) {
                    const drawn = drawCards(state, 2)
                    current.hand.push(...drawn)
                    addLog(state, `【${name}】【死谏】令【${getGeneralName(current)}】摸${drawn.length}张牌`)
                }
            }
            if (action === 'beishui') {
                // X 为此前发动过背水的次数：第一次背水失去 0 点体力
                const x = general.sijianBeishuiCount ?? 0
                general.sijianBeishuiCount = x + 1
                addLog(state, `【${name}】【死谏】背水，失去${x}点体力`)
                if (x > 0) loseHp(state, general, x)
            }
            if (!wantTarget) return
            const candidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== selfIdx)
                .map(({ i }) => i)
            if (candidates.length === 0) return
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'tianfeng_shi_sijian_target',
                    skillName: '死谏',
                    description: '选择一名其他角色：其使用下一张牌后需弃置一张牌',
                    candidateIndices: candidates,
                },
            })
        },
        // ── 却敌（文鸯）：选择获得手牌 / 弃基本牌加伤 / 两项都选
        'zumao_juedi': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline') {
                addLog(state, `【${name}】放弃发动【绝地】`)
                continueFromPrepPhase(state)
                return
            }
            if (action === 'give') {
                const candidates = ((ctx.zumao_juedi_candidates as number[]) ?? [])
                    .filter(idx => state.generals[idx]?.alive)
                if (candidates.length > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: selfIdx,
                        context: {
                            skillId: 'zumao_juedi_give',
                            skillName: '绝地',
                            description: '选择一名角色，其获得所有“引兵”牌',
                            candidateIndices: candidates,
                        },
                    })
                    return
                }
            }
            const pile = general.generalPile ?? []
            const count = pile.length
            enterDiscardPile(state, ...pile)
            general.generalPile = []
            const need = Math.max(0, general.maxHp - general.hand.length)
            const drawn = need > 0 ? drawCards(state, need) : []
            general.hand.push(...drawn)
            addLog(state, `【${name}】发动【绝地】，移去${count}张“引兵”牌，摸${drawn.length}张牌`)
            continueFromPrepPhase(state)
            return
        },

        // ── 仁德（界刘备）：第二张“仁德”牌后视为使用一张基本牌
        'yujin_mou_xiayuan': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            if (action !== 'confirm') return
            const xyTarget = state.generals[ctx.yujin_mou_xiayuan_targetIndex as number]
            if (!xyTarget || !xyTarget.alive || general.hand.length < 2) return
            // 弃置哪两张手牌是于禁本人的选择，不能由引擎按点数代选；选牌询问由 yujin-mou-skills 响应
            askPickCard(state, general, 'yujin_mou_xiayuan_cost', '狭援',
                '选择两张手牌弃置，令目标重新获得失去的护甲', {
                    count: 2,
                    mode: 'discard',
                    candidateCardIds: general.hand.map(c => c.id),
                    extra: {
                        yujin_mou_xiayuan_cost_targetIndex: ctx.yujin_mou_xiayuan_targetIndex,
                        yujin_mou_xiayuan_cost_armor: ctx.yujin_mou_xiayuan_armor,
                    },
                    immediate: true,
                })
            return
        },

        // ── 节钺（谋于禁）：结束阶段给一名其他角色护甲，其可以交给你一张牌
        'yujin_mou_jieyue': (state, general, pending, action) => {
            state.pendingResponseQueue.shift()
            if (action === 'confirm') {
                const selfIdx = state.generals.indexOf(general)
                const jyCandidates = state.generals
                    .map((g, i) => ({ g, i }))
                    .filter(({ g, i }) => g.alive && i !== selfIdx)
                    .map(({ i }) => i)
                // 「令一名其他角色获得1点护甲」由发动者选，不能由引擎代选
                if (jyCandidates.length > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: selfIdx,
                        context: {
                            skillId: 'yujin_mou_jieyue', skillName: '节钺',
                            description: '选择一名其他角色，令其获得1点护甲',
                            candidateIndices: jyCandidates,
                        },
                    })
                    return
                }
            }
            // 节钺发生在结束阶段开始时：结算完继续结束阶段（弃牌阶段已经过去）
            finishTurn(state)
            return
        },

        // ── 节钺：目标决定交牌后交给发动者，然后继续结束阶段
        'yujin_mou_jieyue_give': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            const owner = state.generals[ctx.yujin_mou_jieyue_ownerIndex as number]
            const cardId = action?.startsWith('give:') ? action.slice(5) : undefined
            const card = cardId ? findCardInHandOrEquip(general, cardId) : undefined
            if (card && owner?.alive) {
                const detached = detachCardFromHandOrEquip(state, general, card.id)
                if (!('error' in detached)) {
                    owner.hand.push(detached)
                    addLog(state, `【${getGeneralName(general)}】将${cardFullName(detached)}交给【${getGeneralName(owner)}】（节钺）`)
                }
            } else {
                addLog(state, `【${getGeneralName(general)}】选择不交牌（节钺）`)
            }
            finishTurn(state)
            return
        },

        // ── 良助（SP孙尚香）：摸一张牌，或令回复体力的角色摸两张牌
        'sp_sunshangxiang_liangzhu': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline' || !action) {
                addLog(state, `【${name}】放弃发动【良助】`)
                return
            }
            const lzHealer = state.generals[ctx.sp_sunshangxiang_liangzhu_healerIndex as number]
            if (action === 'target' && lzHealer?.alive) {
                // 返乡要求「发动过良助令其摸牌」的角色：只有选项二才算
                general.liangzhuHelped = [...general.liangzhuHelped ?? [], lzHealer.generalId]
                const lzDrawn = drawCards(state, 2)
                lzHealer.hand.push(...lzDrawn)
                addLog(state, `【${name}】发动【良助】，令【${getGeneralName(lzHealer)}】摸${lzDrawn.length}张牌`)
            } else {
                const lzDrawn = drawCards(state, 1)
                general.hand.push(...lzDrawn)
                addLog(state, `【${name}】发动【良助】，摸了${lzDrawn.length}张牌`)
            }
            return
        },

        // ── 魂姿②（界孙策）：觉醒回合的结束阶段选择一项
        'kanze_xiashu_gain': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            const xsOwner = state.generals[ctx.kanze_xiashu_ownerIndex as number]
            const xsTarget = state.generals[ctx.kanze_xiashu_targetIndex as number]
            if (!xsOwner?.alive || !xsTarget) return
            const xsShownSet = new Set((ctx.kanze_xiashu_gain_shownIds as string[]) ?? [])
            const xsTake = xsTarget.hand.filter(c => action === 'shown' ? xsShownSet.has(c.id) : !xsShownSet.has(c.id))
            for (const c of xsTake) {
                const ci = xsTarget.hand.indexOf(c)
                if (ci >= 0) xsTarget.hand.splice(ci, 1)
            }
            xsOwner.hand.push(...xsTake)
            addLog(state, `【${getGeneralName(xsOwner)}】发动【下书】，获得【${getGeneralName(xsTarget)}】${xsTake.length}张${action === 'shown' ? '展示的' : '未展示的'}手牌`)
            return
        },

        // ── 清正（界曹操）：选择自己弃置的花色 → 选择目标
        'caocao_jie_qingzheng': (state, general, pending, action) => {
            const selfIdx = state.generals.indexOf(general)
            state.pendingResponseQueue.shift()
            const qzSuit = action as CardSuit
            const qzCandidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
                .map(({ i }) => i)
            if (qzCandidates.length === 0) {
                addLog(state, '【清正】没有可观看手牌的角色')
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'caocao_jie_qingzheng', skillName: '清正',
                    description: `观看一名有手牌的其他角色，弃置其中一种花色的所有牌`,
                    candidateIndices: qzCandidates,
                    caocao_jie_qingzheng_suit: qzSuit,
                },
            })
            return
        },

        // ── 清正（界曹操）：选择目标要弃置的花色并结算
        'zhangzhao_guzheng': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline' || !action) {
                addLog(state, `【${name}】放弃发动【固政】`)
                return
            }
            const gzIds = (ctx.zhangzhao_guzheng_cardIds as string[]) ?? []
            const gzBackId = action.startsWith('return:') ? action.slice(7) : undefined
            const gzGiver = state.generals[ctx.zhangzhao_guzheng_giverIndex as number]
            const gzPiles = gzIds
                .map(id => state.discard.find(c => c.id === id))
                .filter((c): c is Card => !!c)
            const gzBack = gzPiles.find(c => c.id === gzBackId)
                ?? [...gzPiles].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
            for (const c of gzPiles) {
                const ci = state.discard.indexOf(c)
                if (ci >= 0) state.discard.splice(ci, 1)
                clearCentralMark(c)
            }
            if (gzGiver?.alive && gzBack) gzGiver.hand.push(gzBack)
            const gzGained = gzPiles.filter(c => c !== gzBack)
            general.hand.push(...gzGained)
            addLog(state, `【${name}】发动【固政】，将${gzBack ? cardFullName(gzBack) : '一张牌'}交还【${gzGiver ? getGeneralName(gzGiver) : '对方'}】，获得其余${gzGained.length}张牌`)
            return
        },

        // ── 神速（界夏侯渊）：选择跳过哪几个阶段，每项视为使用一张无距离限制的杀
        'caifuren_xianzhou': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const xzUser = state.generals[ctx.caifuren_xianzhou_userIndex as number]
            const xzCount = ctx.caifuren_xianzhou_count as number
            if (action === 'heal' && xzUser?.alive) {
                recoverHp(state, xzUser, xzCount)
                addLog(state, `【${name}】选择令【${getGeneralName(xzUser)}】回复 ${xzCount} 点体力（献州）`)
                return
            }
            if (action === 'damage') {
                const xzChooser = state.generals[ctx.caifuren_xianzhou_chooserIndex as number] ?? general
                const xzInRange = state.generals
                    .map((g, i) => ({ g, i }))
                    .filter(({ g }) => g.alive && g !== xzChooser
                        && getAttackRange(xzChooser, g, state.generals).inRange)
                    .map(({ i }) => i)
                if (xzInRange.length > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: selfIdx,
                        context: {
                            skillId: 'caifuren_xianzhou_damage',
                            skillName: '献州',
                            description: `选择至多${xzCount}名攻击范围内的角色，各造成1点伤害`,
                            candidateIndices: xzInRange,
                            multi: true,
                            maxPicks: Math.min(xzCount, xzInRange.length),
                            caifuren_xianzhou_count: xzCount,
                            caifuren_xianzhou_chooserIndex: ctx.caifuren_xianzhou_chooserIndex,
                        },
                    })
                    return
                }
            }
            return
        },

        // ── 倾袭（曹休）：弃牌还是令伤害+1
        'caoxiu_qingxi': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const atk = state.generals[ctx.caoxiu_jie_qingxi_attackerIndex as number]
            if (action === 'damage') {
                if (atk) {
                    dealDamage(state, atk, general, (ctx.caoxiu_jie_qingxi_amount as number) + 1,
                        ctx.caoxiu_jie_qingxi_cardId, { ...(ctx.caoxiu_jie_qingxi_resumeOpts ?? {}), skipQingxi: true })
                }
                return
            }
            const count = Math.min(ctx.caoxiu_jie_qingxi_count as number, general.hand.length)
            if (count <= 0) {
                if (atk) {
                    dealDamage(state, atk, general, ctx.caoxiu_jie_qingxi_amount as number,
                        ctx.caoxiu_jie_qingxi_cardId, { ...(ctx.caoxiu_jie_qingxi_resumeOpts ?? {}), skipQingxi: true })
                }
                return
            }
            addLog(state, `【${name}】选择【倾袭】：弃置${count}张手牌`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'caoxiu_qingxi',
                    skillName: '倾袭',
                    description: `弃置${count}张手牌，然后其弃置武器`,
                    count,
                    mode: 'discard',
                    caoxiu_jie_qingxi_attackerIndex: ctx.caoxiu_jie_qingxi_attackerIndex,
                    caoxiu_jie_qingxi_amount: ctx.caoxiu_jie_qingxi_amount,
                    caoxiu_jie_qingxi_cardId: ctx.caoxiu_jie_qingxi_cardId,
                    caoxiu_jie_qingxi_resumeOpts: ctx.caoxiu_jie_qingxi_resumeOpts,
                },
            })
            return
        },

        // ── 攻心（界吕蒙）：展示的♥牌弃置，或置于牌堆顶
        'lvmeng_jie_gongxin_choice': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const gxTarget = state.generals[ctx.lvmeng_jie_gongxin_targetIndex as number]
            const gxId = ctx.lvmeng_jie_gongxin_cardId as string | undefined
            const gxCard = gxId ? gxTarget?.hand.find(c => c.id === gxId) : undefined
            if (!gxCard) return
            gxTarget!.hand.splice(gxTarget!.hand.indexOf(gxCard), 1)
            if (action === 'top') {
                state.deck.unshift(gxCard)
                addLog(state, `【${name}】【攻心】将${cardFullName(gxCard)}置于牌堆顶`)
            } else {
                enterDiscardPile(state, gxCard)
                addLog(state, `【${name}】【攻心】弃置${cardFullName(gxCard)}`)
            }
            return
        },

        // ── 恩怨（法正）：交一张手牌，或失去1点体力
        'fazheng_enyuan': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            const owner = state.generals[ctx.fazheng_enyuan_targetIndex as number]
            state.pendingResponseQueue.shift()
            if (action === 'give') {
                if (!owner?.alive) return
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_GIVE_CARDS,
                    targetGeneralIndex: selfIdx,
                    context: {
                        skillId: 'fazheng_enyuan',
                        skillName: '恩怨',
                        toIndex: ctx.fazheng_enyuan_targetIndex,
                        count: 1,
                    },
                })
                return
            }
            addLog(state, `【${name}】选择不交牌，因【恩怨】失去1点体力`)
            loseHp(state, general, 1)
            return
        },

        // ── 邀名（界全琮）：赈赡追加的额外一次发动
        'quancong_yaoming_free': (state, general, pending, action) => {
            state.pendingResponseQueue.shift()
            if (action === 'decline') return
            const qfIdx = pending.targetGeneralIndex
            const qfOwner = state.generals[qfIdx]
            if (!qfOwner?.alive) return
            const qfCandidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== qfIdx)
                .map(({ i }) => i)
            if (qfCandidates.length === 0) return
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: qfIdx,
                context: {
                    skillId: 'quancong_yaoming',
                    skillName: '邀名',
                    description: '选择一名角色：其手牌数不少于你则弃其一张牌，不多于你则令其摸一张牌',
                    candidateIndices: qfCandidates,
                },
            })
            return
        },

        // ── 邀名（界全琮）：双方手牌数相同时由发动者二选一
        'luji_yili': (state, general, pending, action) => {
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'loseHp') {
                addLog(state, `【${name}】选择失去1点体力（遗礼）`)
                loseHp(state, general, 1)
            } else {
                general.orangeMarks = Math.max(0, (general.orangeMarks ?? 0) - 1)
                addLog(state, `【${name}】移去1个“橘”（剩余 ${general.orangeMarks} 个）`)
            }
            if (!general.alive) return
            const candidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== selfIdx)
                .map(({ i }) => i)
            if (candidates.length === 0) return
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'luji_yili',
                    skillName: '遗礼',
                    description: '令一名其他角色获得1个“橘”',
                    candidateIndices: candidates,
                },
            })
            return
        },

        // ── 解烦（韩当）：依次弃武器或令目标摸一张牌
        'handang_jiefan': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            const jfTarget = state.generals[ctx.handang_jiefan_targetIndex as number]
            const remaining: number[] = [...((ctx.handang_jiefan_remaining as number[]) ?? [])]
            state.pendingResponseQueue.shift()
            if (action === 'discard' && general.equip[EquipSlot.WEAPON]) {
                const weapon = general.equip[EquipSlot.WEAPON]!
                clearEquipSlot(state, general, EquipSlot.WEAPON)
                enterDiscardPile(state, weapon)
                triggerXiaoji(state, general)
                triggerNishou(state, general, weapon)
                addLog(state, `【${name}】因【解烦】弃置武器${cardFullName(weapon)}`)
            } else if (jfTarget?.alive) {
                const drawn = drawForGeneral(state, jfTarget, 1)
                jfTarget.hand.push(...drawn)
                addLog(state, `【${name}】选择令【${getGeneralName(jfTarget)}】摸${drawn.length}张牌（解烦）`)
            }
            if (remaining.length === 0) return
            const nextIdx = remaining.shift()!
            const nextGeneral = state.generals[nextIdx]
            if (!nextGeneral?.alive) {
                if (remaining.length === 0) return
            }
            const options: { action: string; label: string }[] = []
            if (nextGeneral?.equip[EquipSlot.WEAPON]) options.push({ action: 'discard', label: '弃置一张武器牌' })
            options.push({ action: 'draw', label: `令【${getGeneralName(jfTarget)}】摸一张牌` })
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: nextIdx,
                context: {
                    skillId: 'handang_jiefan',
                    skillName: '解烦',
                    description: options[0].action === 'discard'
                        ? `弃置一张武器牌，或令【${getGeneralName(jfTarget)}】摸一张牌`
                        : `令【${getGeneralName(jfTarget)}】摸一张牌`,
                    options,
                    handang_jiefan_targetIndex: ctx.handang_jiefan_targetIndex,
                    handang_jiefan_remaining: remaining,
                },
            })
            return
        },

        // ── 镇骨（郝昭）：摸至或弃至
        // ── 怀异（界公孙渊）：弃一种颜色的所有手牌，再各取至多 X 名角色一张牌
        'gongsunyuan_jie_huaiyi': huaiyiColorOption,

        // ── 贞烈（界王异）：获得其一张牌，或于本回合结束阶段发动一次“秘计”
        'wangyi_jie_zhenlie_choice': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'miji') {
                general.mijiExtraThisTurn = true
                addLog(state, `【${name}】【贞烈】将于本回合的结束阶段发动一次【秘计】`)
                return
            }
            const zlSrc = state.generals[ctx.wangyi_jie_zhenlie_choice_sourceIndex as number]
            if (zlSrc?.alive && hasCardInHandOrEquip(zlSrc)) {
                addLog(state, `【${name}】【贞烈】获得【${getGeneralName(zlSrc)}】一张牌`)
                state.pendingResponseQueue.unshift({
                    type: ResponseType.TRICK_TARGET_CARD_PICK,
                    targetGeneralIndex: state.generals.indexOf(general),
                    context: {
                        trickType: 'steal',
                        noJudge: true,
                        targetIndex: state.generals.indexOf(zlSrc),
                        label: '贞烈',
                    },
                })
            }
            return
        },

        // ── 窃听（界蔡夫人）：取其装备区一张牌 / 摸一张牌，可两项都选
        'sunxiu_yanzhu': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const yzOwner = state.generals[ctx.sunxiu_yanzhu_ownerIndex as number]
            if (action === 'equip' && yzOwner?.alive) {
                let gained = 0
                for (const slot of Object.values(EquipSlot)) {
                    const eq = general.equip[slot]
                    if (!eq) continue
                    clearEquipSlot(state, general, slot)
                    triggerXiaoji(state, general)
                    yzOwner.hand.push(eq)
                    gained++
                }
                yzOwner.yanzhuModified = true
                addLog(state, `【${name}】选择令【${getGeneralName(yzOwner)}】获得其装备区里的${gained}张牌，【${getGeneralName(yzOwner)}】修改【宴诛】`)
                return
            }
            addLog(state, `【${name}】【宴诛】选择弃置一张牌`)
            askPickCard(state, general, 'sunxiu_yanzhu', '宴诛', '弃置一张牌', { count: 1, mode: 'discard' })
            return
        },

        // ── 安国（界朱治）：选定起始项后依次执行 ──
        'zhuzhi_anguo': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            const owner = state.generals[(ctx.zhuzhi_anguo_ownerIndex as number) ?? -1]
            const target = state.generals[(ctx.zhuzhi_anguo_targetIndex as number) ?? -1]
            if (!owner?.alive || !target?.alive) return
            const step = Number(action)
            if (!Number.isInteger(step) || step < 1 || step > 4) return
            if (step === 1) {
                askZhuzhiAnguoSlash(state, owner, state.generals.indexOf(target), 1, 0)
                return
            }
            runZhuzhiAnguoStep(state, owner, state.generals.indexOf(target), step, 0)
            return
        },

        'zhuzhi_anguo_slash': (state, general, pending, action) => {
            return resolveZhuzhiAnguoSlashChoice(state, pending, action)
        },

        // ── 灭计（李儒）：目标选择交锦囊牌或依次弃置两张非锦囊牌
        'liru_mieji': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            const mjSelf = general
            const liru_mieji_ownerIndex = ctx.liru_mieji_ownerIndex as number
            if (action === 'give_trick') {
                const trickIds = mjSelf.hand.filter(c => c.category === CardCategory.TRICK).map(c => c.id)
                if (trickIds.length === 0) return
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: state.generals.indexOf(mjSelf),
                    context: {
                        skillId: 'liru_mieji_give', skillName: '灭计',
                        description: '交给其一张锦囊牌', count: 1, mode: 'discard',
                        candidateCardIds: trickIds,
                        liru_mieji_ownerIndex,
                    },
                })
                return
            }
            const mjNonTrickIds = [
                ...mjSelf.hand.filter(c => c.category !== CardCategory.TRICK).map(c => c.id),
                ...Object.values(mjSelf.equip).filter(Boolean).map(c => c!.id),
            ]
            if (mjNonTrickIds.length === 0) return
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: state.generals.indexOf(mjSelf),
                context: {
                    skillId: 'liru_mieji', skillName: '灭计', description: '弃置一张非锦囊牌',
                    count: 1, mode: 'discard', candidateCardIds: mjNonTrickIds,
                    liru_mieji_ownerIndex, liru_mieji_second: false,
                },
            })
            return
        },

        // ── 秉正（董允）：选择令其弃置一张手牌或摸一张牌
        'dongyun_bingzheng': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action !== 'discard' && action !== 'draw') {
                cancelActiveSkillUse(state, general, 'dongyun_bingzheng', pending)
                addLog(state, `【${name}】放弃发动【秉正】`)
                return
            }
            const bzT = state.generals[ctx.dongyun_bingzheng_targetIndex as number]
            if (!bzT?.alive) return
            if (action === 'draw') {
                const bzDraw = drawCards(state, 1)
                bzT.hand.push(...bzDraw)
                addLog(state, `【${name}】发动【秉正】，令【${getGeneralName(bzT)}】摸一张牌`)
                finishDongyunBingzheng(state, general, bzT)
                return
            }
            // 令其弃置一张手牌：只能弃手牌，且由本人选择弃哪一张
            if (bzT.hand.length === 0) {
                addLog(state, `【${name}】发动【秉正】，令【${getGeneralName(bzT)}】弃置一张手牌（无手牌可弃）`)
                finishDongyunBingzheng(state, general, bzT)
                return
            }
            askPickCard(state, bzT, 'dongyun_bingzheng_pick', '秉正', '弃置一张手牌', {
                count: 1,
                mode: 'discard',
                immediate: true,
                extra: {
                    dongyun_bingzheng_ownerIndex: state.generals.indexOf(general),
                    dongyun_bingzheng_targetIndex: state.generals.indexOf(bzT),
                },
            })
            return
        },

        // ── 焚城（李儒）：弃置至少 X 张牌，或受到2点火焰伤害
        'zhonghui_zili': (state, general, pending, action) => {
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (!general.awakened) {
                general.awakened = true
                general.maxHp = Math.max(0, general.maxHp - 1)
                if (general.hp > general.maxHp) general.hp = general.maxHp
                general.acquiredSkills = [...(general.acquiredSkills ?? []), 'zhonghui_paiyi']
                addLog(state, `【${name}】发动【自立】觉醒！减1点体力上限，获得【排异】`)
            }
            if (action === 'heal') {
                if (general.hp < general.maxHp) {
                    recoverHp(state, general, 1)
                    addLog(state, `【${name}】【自立】回复1点体力（${general.hp}/${general.maxHp}）`)
                }
            } else {
                const zlDrawn = drawForGeneral(state, general, 2)
                general.hand.push(...zlDrawn)
                addLog(state, `【${name}】【自立】摸了${zlDrawn.length}张牌`)
            }
            continueFromPrepPhase(state)
            return
        },

        // ── 献图（界张松）：摸至多两张牌然后交给其等量牌
        'zhangsong_xiantu': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline') {
                addLog(state, `【${name}】放弃发动【献图】`)
                return
            }
            const xtTargetIdx = ctx.zhangsong_xiantu_targetIndex as number
            const xtTarget = state.generals[xtTargetIdx]
            const xtCount = action === 'two' ? 2 : 1
            if (!xtTarget?.alive) return
            const xtDrawn = drawForGeneral(state, general, xtCount)
            general.hand.push(...xtDrawn)
            if (xtDrawn.length === 0) {
                addLog(state, `【${name}】【献图】：牌堆已空，无法发动`)
                return
            }
            addLog(state, `【${name}】发动【献图】，摸了${xtDrawn.length}张牌，须交给【${getGeneralName(xtTarget)}】等量牌`)
            askPickCard(state, general, 'zhangsong_xiantu_give', '献图',
                `交给【${getGeneralName(xtTarget)}】${xtDrawn.length}张手牌`, {
                count: xtDrawn.length,
                mode: 'give',
                extra: {
                    zhangsong_xiantu_giveToIndex: xtTargetIdx,
                    zhangsong_xiantu_giveCount: xtDrawn.length,
                    exactCount: true,
                },
            })
            return
        },

        // ── 惴恐（界伏皇后）：与回合角色拼点
        'caochong_chengxiang': (state, general, pending, action) => {
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const cxCount = Math.min(4 + (general.chengxiangBonus ?? 0), state.deck.length)
            if (cxCount === 0) return
            const cxCards = state.deck.splice(0, cxCount)
            addLog(state, `【${name}】发动【称象】，亮出牌堆顶${cxCount}张牌：${cxCards.map(c => cardFullName(c)).join('、')}`)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_GUANXING_ARRANGE,
                targetGeneralIndex: selfIdx,
                context: {
                    guanxingCards: cxCards,
                    mode: 'chengxiang',
                    caochong_chengxiang_sumLimit: 13,
                    guanxingTopLabel: '获得（点数之和≤13）',
                    guanxingBottomLabel: '置入弃牌堆',
                },
            })
            return
        },

        // ── 排异（界钟会）：令其摸两张牌 / 对其造成1点伤害，手牌数大于你则执行另一项
        'zhonghui_paiyi': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action !== 'draw' && action !== 'damage') {
                cancelActiveSkillUse(state, general, 'zhonghui_paiyi', pending)
                addLog(state, `【${name}】放弃发动【排异】`)
                return
            }
            const pyT = state.generals[ctx.zhonghui_paiyi_targetIndex as number]
            if (!pyT?.alive) return
            if ((general.generalPile?.length ?? 0) === 0) return
            general.paiyiUsesPhase = (general.paiyiUsesPhase ?? 0) + 1
            const pyCard = general.generalPile!.pop()!
            enterDiscardPile(state, pyCard)
            addLog(state, `【${name}】发动【排异】，移去一张“权”（剩余${general.generalPile?.length ?? 0}），选择【${getGeneralName(pyT)}】`)
            const runPaiyiItem = (draw: boolean) => {
                if (!pyT.alive) return
                if (draw) {
                    const pyDrawn = drawForGeneral(state, pyT, 2)
                    pyT.hand.push(...pyDrawn)
                    addLog(state, `【${name}】【排异】：【${getGeneralName(pyT)}】摸${pyDrawn.length}张牌`)
                } else {
                    addLog(state, `【${name}】【排异】：对【${getGeneralName(pyT)}】造成1点伤害`)
                    dealDamage(state, general, pyT, 1)
                }
            }
            const pyFirstDraw = action === 'draw'
            runPaiyiItem(pyFirstDraw)
            if (pyT.alive && pyT.hand.length > general.hand.length) {
                addLog(state, `【${name}】【排异】：【${getGeneralName(pyT)}】手牌数大于你，执行另一项`)
                runPaiyiItem(!pyFirstDraw)
                general.paiyiLimitPhase = 2
                addLog(state, `【${name}】【排异】本阶段改为限两次`)
            }
            return
        },

        // ── 翦灭（界张春华）：自己选好颜色后，由对方选择颜色（双方同时选，先选的不公开）
        'xunyou_zu_baichu_choice': (state, general, pending, action) => {
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'heal') {
                if (general.hp < general.maxHp) {
                    recoverHp(state, general, 1)
                    addLog(state, `【${name}】【百出】回复1点体力（${general.hp}/${general.maxHp}）`)
                } else {
                    const bdHealDraw = drawForGeneral(state, general, 1)
                    general.hand.push(...bdHealDraw)
                    addLog(state, `【${name}】【百出】已满体力，改为摸${bdHealDraw.length}张牌`)
                }
                return
            }
            if (action !== 'draw') return
            const bdDrawn = drawForGeneral(state, general, 1)
            general.hand.push(...bdDrawn)
            addLog(state, `【${name}】【百出】摸${bdDrawn.length}张牌`)
            return
        },

        // 蹈节（族荀彧 / 族荀攸 / 族荀采 / 族荀谌）：同名同文本，共用同一份结算
        'xunyu_zu_daojie': xunyouZuDaojieOption,

        // xunyou_zu_daojie / xuncai_zu_daojie / xunchen_zu_daojie：共用一份实现
        'caoshuang_mou_fudou': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline') return
            const fdTarget = state.generals[(ctx.caoshuang_mou_fudou_targetIndex as number) ?? -1]
            if (!fdTarget?.alive) return
            if (ctx.caoshuang_mou_fudou_mode === 'draw') {
                const fdSelf = drawForGeneral(state, general, 1)
                general.hand.push(...fdSelf)
                const fdOther = drawForGeneral(state, fdTarget, 1)
                fdTarget.hand.push(...fdOther)
                addLog(state, `【${name}】【覆斗】你与【${getGeneralName(fdTarget)}】各摸一张牌`)
                return
            }
            loseHp(state, fdTarget, 1)
            if (general.alive) loseHp(state, general, 1)
            addLog(state, `【${name}】【覆斗】你与【${getGeneralName(fdTarget)}】各失去1点体力`)
            return
        },

        // ── 品第（陈群）：令其摸 X 张牌或弃置 X 张牌
        'chenqun_pindi_effect': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline') return
            const pdVictim = state.generals[(ctx.chenqun_pindi_targetIndex as number) ?? -1]
            if (!pdVictim?.alive) return
            const pdTimes = Math.max(1, (ctx.chenqun_pindi_times as number) ?? 1)
            if (action === 'discard') {
                // 「令其弃置 X 张牌」：弃哪些由该角色自己挑；牌不足 X 张时按实际有的张数让其选
                const pdPool = [...pdVictim.hand, ...equipCardsOf(pdVictim)]
                const pdTake = Math.min(pdTimes, pdPool.length)
                if (pdTake > 0 && pushPickOwnCardAsk(state, pdVictim, {
                    skillId: 'chenqun_pindi_discard',
                    skillName: '品第',
                    description: `【${name}】【品第】：选择${pdTake}张牌弃置（手牌或装备区）`,
                    count: pdTake,
                })) {
                    addLog(state, `【${name}】发动【品第】，【${getGeneralName(pdVictim)}】选择要弃置的${pdTake}张牌`)
                    return
                }
                addLog(state, `【${name}】发动【品第】，【${getGeneralName(pdVictim)}】没有可弃置的牌`)
                return
            }
            const pdDrawn = drawForGeneral(state, pdVictim, pdTimes)
            pdVictim.hand.push(...pdDrawn)
            addLog(state, `【${name}】发动【品第】，【${getGeneralName(pdVictim)}】摸${pdDrawn.length}张牌`)
            return
        },

        'wenyang_quedi': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline') return
            const target = state.generals[(ctx.wenyang_quedi_targetIndex as number) ?? -1]
            const cardId = ctx.wenyang_quedi_cardId as string
            if (!target?.alive) return
            general.quediCount = (general.quediCount ?? 0) + 1
            const wantGain = action === 'gain' || action === 'both'
            const wantBonus = action === 'bonus' || action === 'both'
            if (wantGain && target.hand.length > 0) {
                const gained = target.hand.splice(randomInt(target.hand.length), 1)[0]
                general.hand.push(gained)
                triggerFenji(state, target, general)
                addLog(state, `【${name}】发动【却敌】，获得【${getGeneralName(target)}】的一张手牌`)
            }
            if (!wantBonus) return
            const basics = general.hand.filter(c => c.category === CardCategory.BASIC).map(c => c.id)
            if (basics.length === 0) {
                addLog(state, `【${name}】没有基本牌可弃置，【却敌】的伤害加成未生效`)
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'wenyang_quedi_discard',
                    skillName: '却敌',
                    description: '弃置一张基本牌，令此牌造成的伤害+1',
                    count: 1,
                    mode: 'discard',
                    candidateCardIds: basics,
                    wenyang_quedi_cardId: cardId,
                    wenyang_quedi_both: action === 'both',
                },
            })
            return
        },

        // ── 节命（界荀彧）：选择一项后指定一名角色

        'xunyu_jieming': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            state.pendingResponseQueue.shift()
            const jmMode = action === 'mode2' ? 2 : 1
            const jmIdx = ((ctx.xunyu_jieming_candidates as number[]) ?? [])
                .filter((i) => state.generals[i]?.alive)
            if (jmIdx.length === 0) return
            if (jmIdx.length === 1) {
                applyJieming(state, state.generals[jmIdx[0]], jmMode, selfIdx)
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'xunyu_jieming',
                    skillName: '节命',
                    description: jmMode === 2
                        ? '选择一名角色：其摸两张牌，然后若其手牌数小于体力上限，你可以摸一张牌'
                        : '选择一名角色：其摸X张牌，然后将手牌弃置至X张（X为其体力上限，至多5）',
                    candidateIndices: jmIdx,
                    xunyu_jieming_mode: jmMode,
                },
            })
            return
        },

        // ── 生息（蒋琬-竞）：弃置受伤角色X张牌，然后其回复1点体力

        'jiangwan_jing_shengxi': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            state.pendingResponseQueue.shift()
            if (action !== 'confirm') {
                advanceTurnGuarded(state)
                return
            }
            // 尽瘁（蒋琬-竞）：X 按本局生息发动次数扣减，先记下本次发动
            general.jiangwan_jing_shengxi_count = (general.jiangwan_jing_shengxi_count ?? 0) + 1
            const target = state.generals[(ctx.jiangwan_jing_shengxi_targetIndex as number) ?? -1]
            const count = (ctx.jiangwan_jing_shengxi_count as number) ?? 0
            if (!target?.alive || count <= 0) {
                advanceTurnGuarded(state)
                return
            }
            const pool = [
                ...target.hand.map(c => c.id),
                ...Object.values(target.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (pool.length < count) {
                advanceTurnGuarded(state)
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'jiangwan_jing_shengxi',
                    skillName: '生息',
                    description: `弃置【${getGeneralName(target)}】的${count}张牌，然后其回复1点体力`,
                    count,
                    mode: 'discard',
                    allowEquip: true,
                    candidateCardIds: pool,
                    jiangwan_jing_shengxi_targetIndex: state.generals.indexOf(target),
                },
            })
            return
        },

        // ── 绝地（祖茂）：移去所有“引兵”或交给一名体力不大于你的其他角色

        // ── 惊惧（曹芳）：选择视为使用的基本牌（杀/火杀/雷杀/桃/酒）
        'caofang_jingju_use': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            if (action === 'peach' && general.hp >= general.maxHp) return { error: '你已满血，不能使用【桃】' }
            if (action === 'wine' && !wineUsableThisTurn(state, general)) return { error: '本阶段已饮过酒' }
            const isSlash = action === 'attack' || action === 'fire_slash' || action === 'thunder_slash'
            const candidates = isSlash
                ? state.generals
                    .map((g, idx) => ({ g, idx }))
                    .filter(({ g, idx }) => g.alive && idx !== selfIdx
                        && getAttackRange(general, g, state.generals).inRange)
                    .map(({ idx }) => idx)
                : []
            if (isSlash && candidates.length === 0) return { error: '攻击范围内没有合法目标' }
            state.pendingResponseQueue.shift()
            if (!action || action === 'decline') {
                addLog(state, `【${name}】发动【惊惧】后放弃视为使用基本牌`)
                return
            }
            if (action === 'peach') {
                recoverHp(state, general, 1)
                markBasicUsed(general, BasicCardName.PEACH)
                addLog(state, `【${name}】发动【惊惧】，视为使用【桃】，回复至 ${general.hp}/${general.maxHp}`)
                return
            }
            if (action === 'wine') {
                markWineUsed(state, general)
                addLog(state, `【${name}】发动【惊惧】，视为使用【酒】`)
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'caofang_jingju_slash', skillName: '惊惧',
                    description: '选择视为使用【杀】的目标（受距离限制）',
                    candidateIndices: candidates,
                    caofang_jingju_basic: action === 'fire_slash' ? BasicCardName.FIRE_SLASH
                        : action === 'thunder_slash' ? BasicCardName.THUNDER_SLASH : BasicCardName.ATTACK,
                    caofang_jingju_suit: ctx.caofang_jingju_suit,
                    caofang_jingju_value: ctx.caofang_jingju_value,
                },
            })
            return
        },

        'liubei_jie_rende_use': (state, general, pending, action) => {
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
        // 先校验后出队：返回 error 时 pending 必须仍在队首，调用方才能改发 decline；
        // 先 shift 再报错会让兜底 decline 落到「当前没有待响应的事件」而被迫强制跳过。
            if (action === 'peach' && general.hp >= general.maxHp) return { error: '你已满血，不能使用【桃】' }
            if (action === 'wine' && !wineUsableThisTurn(state, general)) return { error: '本阶段已饮过酒' }
            const rendeSlash = action !== 'decline' && action !== 'peach' && action !== 'wine' && action !== 'jiedao'
            const rendeCandidates = rendeSlash
                ? state.generals
                    .map((g, idx) => ({ g, idx }))
                    .filter(({ g, idx }) => g.alive && idx !== selfIdx
                        && !(kongchengBlocksTarget(g))
                        && getAttackRange(general, g, state.generals).inRange)
                    .map(({ idx }) => idx)
                : []
            if (rendeSlash && rendeCandidates.length === 0) return { error: '攻击范围内没有合法目标' }
            const rendeJiedaoHolders = action === 'jiedao'
                ? state.generals
                    .map((g, idx) => ({ g, idx }))
                    .filter(({ g, idx }) => g.alive && idx !== selfIdx && !!g.equip.weapon
                        && state.generals.some(t => t.alive && t !== g))
                    .map(({ idx }) => idx)
                : []
            if (action === 'jiedao' && rendeJiedaoHolders.length === 0) return { error: '没有装备武器的合法目标' }
            state.pendingResponseQueue.shift()
            if (action === 'decline') {
                addLog(state, `【${name}】放弃以【仁德】视为使用基本牌或【借刀杀人】`)
                return
            }
            if (action === 'jiedao') {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_CHOOSE_TARGET,
                    targetGeneralIndex: selfIdx,
                    context: {
                        skillId: 'liubei_jie_rende_jiedao_first',
                        skillName: '仁德',
                        description: '选择装备区里有武器牌的角色（【借刀杀人】第一目标）',
                        candidateIndices: rendeJiedaoHolders,
                    },
                })
                return
            }
            if (action === 'peach') {
                recoverHp(state, general, 1)
                markBasicUsed(general, BasicCardName.PEACH)
                addLog(state, `【${name}】发动【仁德】，视为使用【桃】，回复至 ${general.hp}/${general.maxHp}`)
                return
            }
            if (action === 'wine') {
                markWineUsed(state, general)
                addLog(state, `【${name}】发动【仁德】，视为使用【酒】，下一张【杀】伤害+1`)
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'liubei_jie_rende_slash',
                    skillName: '仁德',
                    description: '选择【杀】的目标（受距离限制）',
                    candidateIndices: rendeCandidates,
                    liubei_jie_rende_slash_nature: action === 'fire_slash' ? 'fire'
                        : action === 'thunder_slash' ? 'thunder' : 'normal',
                },
            })
            return
        },

        // ── 狭援（谋于禁）：弃两张手牌，令目标重新获得失去的护甲（每轮限一次）

        // ── 勤学（界吕蒙·觉醒技）：减1点体力上限后，摸两张牌 或 回复1点体力，并获得【攻心】

        'lvmeng_jie_qinxue': (state, general, pending, action) => {
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'recover') {
                recoverHp(state, general, 1)
                addLog(state, `【${name}】【勤学】回复1点体力并获得【攻心】`)
            } else {
                const qxDrawn = drawCards(state, 2)
                general.hand.push(...qxDrawn)
                addLog(state, `【${name}】【勤学】摸了${qxDrawn.length}张牌并获得【攻心】`)
            }
            if (!general.acquiredSkills.includes('lvmeng_jie_gongxin')) {
                general.acquiredSkills.push('lvmeng_jie_gongxin')
            }
            return
        },

        // 魂姿（界孙策）：觉醒当场二选一，答完继续准备阶段
        'sunce_jie_hunzi': (state, general, pending, action) => {
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'recover') {
                recoverHp(state, general, 1)
                addLog(state, `【${name}】【魂姿】回复1点体力`)
            } else {
                const hzDrawn = drawCards(state, 2)
                general.hand.push(...hzDrawn)
                addLog(state, `【${name}】【魂姿】摸了${hzDrawn.length}张牌`)
            }
            continueFromPrepPhase(state)
            return
        },

        // ── 镇胆（闪赵云）：将一张非基本手牌当任意基本牌使用

        'zhaoyun_shan_zhendan_declare': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const zdId = general.zhendanCardId
            general.zhendanCardId = undefined
            const zdCard = zdId ? general.hand.find(c => c.id === zdId) : undefined
            if (!zdCard) {
                addLog(state, '【镇胆】的牌已不在手牌中')
                return
            }
            const zdNames: Record<string, BasicCardName> = {
                attack: BasicCardName.ATTACK, dodge: BasicCardName.DODGE,
                peach: BasicCardName.PEACH, wine: BasicCardName.WINE,
            }
            const zdName = zdNames[action]
            if (!zdName) return { error: '无效的牌名' }
            if (zdName === BasicCardName.DODGE) {
                addLog(state, '【闪】不能在出牌阶段主动使用')
                return
            }
            // 【酒】的每回合一张限制先查，避免报错时把镇胆自己的每轮额度也占掉
            if (zdName === BasicCardName.WINE && !wineUsableThisTurn(state, general)) {
                return { error: '本阶段已饮过酒' }
            }
            // 镇胆「本轮使用过的基本牌」：轮 = roundSerial
            const zdRound = state.roundSerial ?? 0
            const zdUsedBefore = general.basicUsedRound === zdRound ? (general.basicUsedThisRound ?? []) : []
            general.basicUsedThisRound = [...zdUsedBefore, zdName]
            general.basicUsedRound = zdRound
            if (zdName === BasicCardName.PEACH) {
                if (general.hp >= general.maxHp) return { error: '你已满血' }
                const zdRemoved = removeCardFromHandOrEquip(state, general, zdCard.id)
                if ('error' in zdRemoved) return zdRemoved
                recoverHp(state, general, 1)
                addLog(state, `【${name}】发动【镇胆】，将一张非基本牌当【桃】使用，回复1点体力`)
                return
            }
            if (zdName === BasicCardName.WINE) {
                const zdRemoved = removeCardFromHandOrEquip(state, general, zdCard.id)
                if ('error' in zdRemoved) return zdRemoved
                markWineUsed(state, general)
                addLog(state, `【${name}】发动【镇胆】，将一张非基本牌当【酒】使用`)
                return
            }
            const zdTargets = resolveTargets(state, { targetIndices: ctx.targetIndices as number[] })
            if (zdTargets.length === 0) return { error: '请选择【杀】的目标' }
            const zdRemoved = removeCardFromHandOrEquip(state, general, zdCard.id)
            if ('error' in zdRemoved) return zdRemoved
            const zdConverted: Card = {
                ...zdCard,
                id: `zhendan_${zdCard.id}_${state.log.length}`,
                name: BasicCardName.ATTACK,
                category: CardCategory.BASIC,
                nature: 'normal',
                virtual: true,
            }
            addLog(state, `【${name}】发动【镇胆】，将一张非基本牌当【杀】使用`)
            return handleBasicCard(state, general, zdConverted, -1, zdTargets)
        },

        // ── 下书（阚泽）：获得其展示的 / 未展示的手牌

        'caocao_jie_qingzheng_pick': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const qzOther = state.generals[ctx.caocao_jie_qingzheng_targetIndex as number]
            if (!qzOther?.alive) return
            const qzMySuit = ctx.caocao_jie_qingzheng_suit as CardSuit
            const qzTheirSuit = action as CardSuit
            const qzMine = general.hand.filter(c => c.suit === qzMySuit)
            let qzMineCount = 0
            for (const c of [...qzMine]) {
                const removed = removeCardFromHandOrEquip(state, general, c.id)
                if (!('error' in removed)) qzMineCount++
            }
            const qzTheirs = qzOther.hand.filter(c => c.suit === qzTheirSuit)
            let qzTheirCount = 0
            for (const c of qzTheirs) {
                const ci = qzOther.hand.indexOf(c)
                if (ci < 0) continue
                qzOther.hand.splice(ci, 1)
                enterDiscardPile(state, c)
                checkMingzhe(state, qzOther, c)
                checkTuntian(state, qzOther)
                triggerLianying(state, qzOther)
                qzTheirCount++
            }
            addLog(state, `【${name}】发动【清正】，弃置自己${qzMineCount}张${SUIT_SYMBOL[qzMySuit] ?? ''}牌，弃置【${getGeneralName(qzOther)}】${qzTheirCount}张${SUIT_SYMBOL[qzTheirSuit] ?? ''}牌`)
            if (qzTheirCount < qzMineCount) {
                dealDamage(state, general, qzOther, 1, undefined, { nature: 'normal' })
            }
            if (general.shuzhiLimited === 'caocao_jie_qingzheng' && !general.usedLimitedSkills.includes('caocao_jie_qingzheng')) {
                general.usedLimitedSkills.push('caocao_jie_qingzheng')
            }
            return
        },

        // ── 固政（界张昭张纮）：选择一张弃置的牌交还该角色，获得其余牌

        'xiahouyuan_shensu_jie': (state, general, pending, action) => {
            state.pendingResponseQueue.shift()
            const ssu = state.generals[pending.targetGeneralIndex]
            if (!ssu) return
            ssu.skillsUsedThisTurn = [...(ssu.skillsUsedThisTurn ?? []), 'xiahouyuan_shensu']
            const skipJudgeDraw = action === 'one' || action === 'one_two' || action === 'one_three' || action === 'all'
            let skipActionPhase = action === 'two' || action === 'one_two' || action === 'two_three' || action === 'all'
            const skipDiscard = action === 'three' || action === 'one_three' || action === 'two_three' || action === 'all'
            // ② 的成本：弃置一张装备牌（装备区或手牌均可）
            if (skipActionPhase) {
                const equipSlot = Object.values(EquipSlot).find(s => ssu.equip[s])
                const costCardId = (equipSlot ? ssu.equip[equipSlot]?.id : undefined)
                    ?? ssu.hand.find(c => c.category === CardCategory.EQUIPMENT)?.id
                if (costCardId) {
                    const removed = removeCardFromHandOrEquip(state, ssu, costCardId)
                    if (!('error' in removed)) {
                        addLog(state, `【${getGeneralName(ssu)}】【神速】弃置${cardFullName(removed)}`)
                    }
                } else {
                    skipActionPhase = false
                    addLog(state, `【${getGeneralName(ssu)}】【神速】没有装备牌可弃置，②无法执行`)
                }
            }
            const slashCount = [skipJudgeDraw, skipActionPhase, skipDiscard].filter(Boolean).length
            if (slashCount === 0) {
                continueFromPrepPhase(state)
                return
            }
            // 每项视为使用一张无距离限制的【杀】，由玩家逐张选择目标
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_SHENSU_TARGET,
                targetGeneralIndex: state.generals.indexOf(ssu),
                context: { xiahouyuan_shensu_remaining: slashCount },
            })
            // ③ 只翻面，弃牌阶段仍正常执行
            if (skipDiscard) flipGeneral(state, ssu, '神速')
            if (skipJudgeDraw) {
                finishJudgePhaseAndContinue(state, ssu, skipActionPhase, true)
            } else {
                // 未选①时阶段推进要经过后续【杀】的响应，标记后由出牌阶段入口消费
                if (skipActionPhase) ssu.shensuSkipActionPending = true
                continueFromPrepPhase(state)
            }
            return
        },

        // ── 倾袭（界曹休）：使用【杀】时，目标依次选择弃牌或令此【杀】伤害+1

        'caoxiu_jie_qingxi_use': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            const jqAtkIdx = ctx.caoxiu_jie_qingxi_jieAttackerIndex as number
            const jqAttacker = state.generals[jqAtkIdx]
            const jqTargets = ((ctx.caoxiu_jie_qingxi_targetIndices as number[]) ?? [])
                .filter(i => state.generals[i]?.alive)
            if (!jqAttacker?.alive || jqTargets.length === 0) return
            if (action === 'decline') {
                addLog(state, `【${getGeneralName(jqAttacker)}】放弃发动【倾袭】`)
                return
            }
            pushJieQingxiChoice(state, jqAtkIdx, ctx.caoxiu_jie_qingxi_cardId as string,
                jqTargets, 0, !!ctx.caoxiu_jie_qingxi_hasWeapon)
            return
        },

        // ── 献州（蔡夫人）：回复体力，还是对攻击范围内的角色造成伤害

        'quancong_yaoming_equal': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const qeTarget = state.generals[ctx.quancong_yaoming_targetIndex as number]
            if (!qeTarget?.alive) return
            if (action === 'discard') {
                const qeCard = discardRandomHandCardOf(state, general, qeTarget)
                if (qeCard) {
                    addLog(state, `【${name}】发动【邀名】，弃置【${getGeneralName(qeTarget)}】的${cardFullName(qeCard)}`)
                }
            } else {
                const qeDrawn = drawForGeneral(state, qeTarget, 1)
                qeTarget.hand.push(...qeDrawn)
                addLog(state, `【${name}】发动【邀名】，令【${getGeneralName(qeTarget)}】摸${qeDrawn.length}张牌`)
            }
            return
        },

        // ── 遗礼（陆绩）：失去1点体力或移去1个“橘”

        'haozhao_zhengu': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            const owner = state.generals[ctx.haozhao_zhengu_ownerIndex as number] ?? general
            // 镇骨：郝昭选择摸牌/弃牌，作用对象是 haozhao_zhengu_targetIndex（旧上下文退回询问对象本人）
            const zgTarget = state.generals[(ctx.haozhao_zhengu_targetIndex as number) ?? -1] ?? general
            if (!owner || !zgTarget?.alive) { advanceTurnGuarded(state); return }
            const name = getGeneralName(zgTarget)
            const ref = owner.hand.length
            if (action === 'draw') {
                const cap = Math.min(ref, 5)
                const need = Math.max(0, cap - zgTarget.hand.length)
                if (need > 0) {
                    const drawn = drawForGeneral(state, zgTarget, need)
                    zgTarget.hand.push(...drawn)
                }
                addLog(state, `【${name}】因【镇骨】将手牌摸至${Math.min(zgTarget.hand.length, cap)}张`)
            } else {
                const need = Math.max(0, zgTarget.hand.length - ref)
                for (let i = 0; i < need; i++) {
                    if (zgTarget.hand.length === 0) break
                    const card = zgTarget.hand.splice(randomInt(zgTarget.hand.length), 1)[0]
                    enterDiscardPile(state, card)
                    checkMingzhe(state, zgTarget, card)
                }
                if (need > 0) triggerLianying(state, zgTarget)
                addLog(state, `【${name}】因【镇骨】弃置至${zgTarget.hand.length}张手牌`)
            }
            advanceTurnGuarded(state)
            return
        },

        // ── 矫诏（司马懿-竞）：被指定的角色声明牌名

        'jiaozhao_declare': (state, general, pending, action, data) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const owner = state.generals[ctx.simayi_jing_jiaozhao_ownerIndex as number]
            if (!owner) return
            owner.jiaozhaoAs = action
            // 声明时已经点好的目标（界面上先点角色再点牌名）；不合法时各结算函数会自行兜底
            const preTarget = data?.targetIndices?.[0]
            const declareNames: Record<string, string> = {
                attack: '杀', fire_slash: '火杀', thunder_slash: '雷杀',
                dodge: '闪', peach: '桃', wine: '酒',
                draw_two: '无中生有', dismantle: '过河拆桥', steal: '顺手牵羊', duel: '决斗',
            }
            const declareName = declareNames[action] ?? action
            const shownCard = owner.jiaozhaoCardId
                ? [...owner.hand, ...Object.values(owner.equip).filter(Boolean)].find(c => c!.id === owner.jiaozhaoCardId)
                : undefined
            addLog(state, name === getGeneralName(owner) && shownCard
                ? `【${name}】【矫诏】展示${cardFullName(shownCard)}，声明【${declareName}】`
                : `【${name}】为【${getGeneralName(owner)}】的【矫诏】声明【${declareName}】`)
        // 修改二：由自己声明并直接视为使用该牌
            if (ctx.simayi_jing_jiaozhao_virtual) {
                owner.jiaozhaoAs = undefined
                resolveJiaozhaoVirtual(state, owner, action, preTarget)
                return
            }
            // 修改零/一：目标已提前点好，就把展示的实牌当声明牌用出去
            if (preTarget !== undefined) useJiaozhaoDeclaredCard(state, owner, preTarget)
            return
        },

        'caifuren_jie_qieting': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const jqEnding = state.generals[ctx.caifuren_qieting_endingIndex as number]
            if (!jqEnding?.alive) {
                advanceTurnGuarded(state)
                return
            }
            const colon = action.indexOf(':')
            const act = colon >= 0 ? action.slice(0, colon) : action
            const wantSlot = colon >= 0 ? action.slice(colon + 1) as EquipSlot : undefined
            const wantsEquip = act === 'equip' || act === 'both'
            const wantsDraw = act === 'draw' || act === 'both'
            if (wantsEquip) {
                const slot = wantSlot && jqEnding.equip[wantSlot]
                    ? wantSlot
                    : (Object.values(EquipSlot) as EquipSlot[]).find(s => jqEnding.equip[s])
                if (slot) {
                    const card = jqEnding.equip[slot]!
                    clearEquipSlot(state, jqEnding, slot)
                    triggerXiaoji(state, jqEnding)
                    const mySlot = card.equipSlot ?? slot
                    const old = general.equip[mySlot]
                    if (old) {
                        clearEquipSlot(state, general, mySlot)
                        pushReplacedEquip(state, old)
                        triggerXiaoji(state, general)
                        triggerNishou(state, general, old)
                    }
                    general.equip[mySlot] = card
                    addLog(state, `【${name}】【窃听】将【${getGeneralName(jqEnding)}】的${cardFullName(card)}置入自己的装备区`)
                }
            }
            if (wantsDraw) {
                const drawn = drawForGeneral(state, general, 1)
                general.hand.push(...drawn)
                addLog(state, `【${name}】【窃听】摸了${drawn.length}张牌`)
            }
            advanceTurnGuarded(state)
            return
        },

        // ── 窃听（蔡夫人）：取其装备区一张牌，或摸一张

        'caifuren_qieting': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline' || !action) {
                addLog(state, `【${name}】放弃发动【窃听】`)
                advanceTurnGuarded(state)
                return
            }
            const ending = state.generals[ctx.caifuren_qieting_endingIndex as number]
            const colon = action.indexOf(':')
            const act = colon >= 0 ? action.slice(0, colon) : action
            const wantSlot = colon >= 0 ? action.slice(colon + 1) as EquipSlot : undefined
            if (act === 'equip' && ending?.alive) {
                const slot = wantSlot && ending.equip[wantSlot]
                    ? wantSlot
                    : (Object.values(EquipSlot) as EquipSlot[]).find(s => ending.equip[s])
                if (slot) {
                    const card = ending.equip[slot]!
                    clearEquipSlot(state, ending, slot)
                    triggerXiaoji(state, ending)
                    const mySlot = card.equipSlot ?? slot
                    const old = general.equip[mySlot]
                    if (old) {
                        clearEquipSlot(state, general, mySlot)
                        pushReplacedEquip(state, old)
                        triggerXiaoji(state, general)
                        triggerNishou(state, general, old)
                    }
                    general.equip[mySlot] = card
                    addLog(state, `【${name}】【窃听】将【${getGeneralName(ending)}】的${cardFullName(card)}置入自己的装备区`)
                    advanceTurnGuarded(state)
                    return
                }
            }
            const drawn = drawForGeneral(state, general, 1)
            general.hand.push(...drawn)
            addLog(state, `【${name}】【窃听】摸了${drawn.length}张牌`)
            advanceTurnGuarded(state)
            return
        },

        // ── 宴诛（孙休）：弃置一张牌，或令孙休获得装备区所有牌并令其失去【宴诛】

        'liru_fencheng': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const fcOrder = (ctx.liru_fencheng_order as number[]) ?? []
            const fcPos = (ctx.liru_fencheng_pos as number) ?? 0
            const fcNeed = (ctx.liru_fencheng_need as number) ?? 1
            const fcUser = state.generals[ctx.liru_fencheng_userIndex as number] ?? null
            // 弃牌成本可由手牌或装备区的牌支付（结算层 detachCardFromHandOrEquip 本来就两处都认）
            const fcAreaIds = [
                ...general.hand.map(c => c.id),
                ...Object.values(general.equip).filter((c) => !!c).map(c => c!.id),
            ]
            if (action === 'discard' && fcAreaIds.length >= fcNeed) {
                askPickCard(state, general, 'liru_fencheng_discard', '焚城',
                    `弃置至少${fcNeed}张牌`, {
                        count: fcAreaIds.length,
                        mode: 'discard',
                        candidateCardIds: fcAreaIds,
                        extra: {
                            liru_fencheng_order: fcOrder,
                            liru_fencheng_pos: fcPos,
                            liru_fencheng_need: fcNeed,
                            liru_fencheng_userIndex: ctx.liru_fencheng_userIndex,
                        },
                    })
                return
            }
            addLog(state, `【${name}】【焚城】受到2点火焰伤害`)
            dealDamage(state, fcUser, general, 2, undefined, { nature: 'fire' })
            pushFenchengStep(state, fcOrder, fcPos, fcNeed, ctx.liru_fencheng_userIndex as number)
            return
        },

        // ══ 选项类技能 ══
        // ── 自立（界钟会觉醒技）：回复1点体力 或 摸两张牌，然后减1点体力上限并获得【排异】

        'fuhuanghou_zhuikong': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const ckOpp = state.generals[ctx.fuhuanghou_zhuikong_opponentIndex as number]
            if (!ckOpp?.alive) return
            if (!pindianStart(state, general, ckOpp, 'fuhuanghou_zhuikong', '惴恐')) {                addLog(state, `【${name}】【惴恐】：拼点双方须均有手牌，发动取消`)
            }
            return
        },

        // ── 胆守（界朱然）：选择一项执行

        'zhuran_danshou': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const dsTarget = state.generals[ctx.zhuran_danshou_targetIndex as number]
            const dsItem = Number(action)
            if (!dsTarget?.alive) return
            if (![1, 2, 3, 4].includes(dsItem)) {
                cancelActiveSkillUse(state, general, 'zhuran_danshou', pending)
                addLog(state, `【${name}】放弃发动【胆守】`)
                return
            }
            general.danshouItems = [...(general.danshouItems ?? []), dsItem]
            const dsName = getGeneralName(dsTarget)
            if (dsItem === 1) {
                const dsPool = [...dsTarget.hand, ...equipCardsOf(dsTarget)]
                if (dsPool.length > 0) {
                    // 弃置目标哪张牌由朱然自己选
                    askPickCard(state, general, 'zhuran_danshou_discard', '胆守',
                        `选择弃置【${dsName}】的一张牌`, {
                            count: 1,
                            mode: 'discard',
                            candidateCardIds: dsPool.map(c => c.id),
                            extra: {
                                allowEquip: true, mandatory: true,
                                zhuran_danshou_targetIndex: indexOfGeneral(state, dsTarget),
                                zhuran_danshou_item: 1,
                            },
                        })
                    return
                }
            } else if (dsItem === 2) {
                const dsGot = gainRandomCardFrom(state, general, dsTarget)
                if (dsGot) addLog(state, `【${name}】发动【胆守②】，获得【${dsName}】的${cardFullName(dsGot)}`)
            } else if (dsItem === 3) {
                addLog(state, `【${name}】发动【胆守③】，对【${dsName}】造成1点伤害`)
                dealDamage(state, general, dsTarget, 1)
            } else {
                const dsSelfDraw = drawForGeneral(state, general, 2)
                general.hand.push(...dsSelfDraw)
                const dsOtherDraw = drawForGeneral(state, dsTarget, 2)
                dsTarget.hand.push(...dsOtherDraw)
                addLog(state, `【${name}】发动【胆守④】，你与【${dsName}】各摸${Math.min(dsSelfDraw.length, dsOtherDraw.length)}张牌`)
            }
        // 然后弃置本次执行序号数张牌（技能中的“牌”含手牌与装备牌，不足则全弃）
            askZhuranDanshouCost(state, general, dsItem)
            return
        },

        // ── 称象（界曹冲）：亮出牌堆顶四张，获得点数之和不大于13的任意张

        'zhangchunhua_jianmie': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action !== 'red' && action !== 'black') {
                cancelActiveSkillUse(state, general, 'zhangchunhua_jianmie', pending)
                addLog(state, `【${name}】放弃发动【翦灭】`)
                return
            }
            const jmOpp = state.generals[ctx.zhangchunhua_jianmie_opponentIndex as number]
            if (!jmOpp?.alive) return
            setJianmieColor(state, state.generals.indexOf(general), action)
            addLog(state, `【${name}】发动【翦灭】，双方各选一种颜色`)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: ctx.zhangchunhua_jianmie_opponentIndex as number,
                context: {
                    skillId: 'zhangchunhua_jianmie_opp',
                    skillName: '翦灭',
                    description: '选择一种颜色，弃置该颜色的所有手牌',
                    mandatory: true,
                    options: [
                        { action: 'red', label: '红色' },
                        { action: 'black', label: '黑色' },
                    ],
                    zhangchunhua_jianmie_ownerIndex: state.generals.indexOf(general),
                },
            })
            return
        },

        // ── 谋溃（伏完）：摸一 / 弃一 / 两项都选（都选才在【杀】被抵消时反噬）

        'fuwan_moukui': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            resolveMoukui(state, general, ctx, action)
            return
        },

        // ── 谋溃（界伏完）：摸一 / 弃其一 / 两项都选，结算后按是否造成伤害反噬

        'fuwan_jie_moukui': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            resolveMoukuiJing(state, general, ctx, action)
            return
        },

        // ── 追命（转马超）：声明颜色后令目标弃一张牌，再展示其一张牌

        'machao_shan_zhuiming': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action !== 'red' && action !== 'black') return
            const zmTargetIdx = (ctx.machao_shan_zhuiming_targetIndex as number) ?? -1
            const zmTarget = state.generals[zmTargetIdx]
            if (!zmTarget?.alive) return
            const zmResume = {
                machao_shan_zhuiming_targetIndex: zmTargetIdx,
                machao_shan_zhuiming_cardId: ctx.machao_shan_zhuiming_cardId as string,
                machao_shan_zhuiming_color: action,
                machao_shan_zhuiming_ownerIndex: selfIdx,
            }
            addLog(state, `【${name}】发动【追命】，声明${action === 'red' ? '红' : '黑'}色`)
            const zmCandidates = [
                ...zmTarget.hand.map(c => c.id),
                ...Object.values(zmTarget.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (zmCandidates.length > 0) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: zmTargetIdx,
                    context: {
                        skillId: 'machao_shan_zhuiming_discard',
                        skillName: '追命',
                        description: '弃置一张牌（追命）',
                        count: 1,
                        mode: 'discard',
                        candidateCardIds: zmCandidates,
                        ...zmResume,
                    },
                })
                return
            }
            resolveZhuimingReveal(state, general, zmTarget, zmResume)
            return
        },

        // ── 百出（族荀攸）：摸一张牌或回复1点体力

        'xunyou_zu_daojie': xunyouZuDaojieOption,

        'xuncai_zu_daojie': xunyouZuDaojieOption,

        'xunchen_zu_daojie': xunyouZuDaojieOption,

        'xunshi_zu_daojie': xunyouZuDaojieOption,
        'xunshu_zu_daojie': xunyouZuDaojieOption,
        'xunguan_zu_daojie': xunyouZuDaojieOption,

        'xunshuang_zu_daojie': xunyouZuDaojieOption,
        'xuncan_zu_daojie': xunyouZuDaojieOption,

        // ── 评鉴（界许劭）：获得一名“访客”的技能，然后二选一移去“访客”

        'xushao_jie_pingjian': (state, general, pending, action) => {
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline') return
            const pjjParts = String(action).split(':')
            if (pjjParts.length < 3 || pjjParts[0] !== 'pingjian') return
            const pjjVisitorId = pjjParts[1]
            const pjjSkillId = pjjParts.slice(2).join(':')
            const pjjVisitors = general.yingmenVisitors ?? []
            if (!pjjVisitors.includes(pjjVisitorId)) return
            if (!pingjianVisitorSkills(pjjVisitorId).some(s => s.id === pjjSkillId)) return
            // 评鉴只是临时选定一名“访客”的技能，不进入 acquiredSkills（界许劭不能真正拥有这些技能）。
            // 同一时间只保留一个待发动的访客技能；等对应时机实际发动后，才询问移去哪一张访客。
            if ((general.xushaoJieGrants ?? []).length > 0) return
            general.xushaoJieGrants = [pjjSkillId]
            general.xushaoJieGrantVisitor = [pjjVisitorId]
            const pjjSkillName = getSkillDefById(pjjSkillId)?.name ?? pjjSkillId
            const pjjVisitorName = getGeneralById(pjjVisitorId)?.name ?? pjjVisitorId
            addLog(state, `【${name}】【评鉴】选定访客【${pjjVisitorName}】的【${pjjSkillName}】（不获得技能，于对应时机发动）`)
            return
        },

        // ── 评鉴（界许劭）：移去“访客”

        'xushao_jie_pingjian_remove': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const name = getGeneralName(general)
            state.pendingResponseQueue.shift()
            const prVisitorId = ctx.xushao_jie_pingjian_visitorId as string
            const prVisitors = [...(general.yingmenVisitors ?? [])]
            if (action === 'removeOther') {
                const prOthers = prVisitors.filter(id => id !== prVisitorId)
                if (prOthers.length === 0) return
                // 最弱的排在前面（visitorWeakness 分越高越弱）：玩家自选，AI 默认取第一项
                const prOptions = [...prOthers]
                    .sort((a, b) => visitorWeakness(b) - visitorWeakness(a))
                    .map(id => ({ action: `remove:${id}`, label: `移去“访客”【${getGeneralById(id)?.name ?? id}】` }))
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(general),
                    context: {
                        skillId: 'xushao_jie_pingjian_remove_pick', skillName: '评鉴',
                        description: '选择要移去的“访客”',
                        options: prOptions,
                        xushao_jie_pingjian_visitorId: prVisitorId,
                    },
                })
                return
            }
            if (action !== 'removeSelf') return
            if (!prVisitors.includes(prVisitorId)) return
            general.yingmenVisitors = prVisitors.filter(id => id !== prVisitorId)
            const prDrawn = drawForGeneral(state, general, 1)
            general.hand.push(...prDrawn)
            addLog(state, `【${name}】【评鉴】移去“访客”【${getGeneralById(prVisitorId)?.name ?? prVisitorId}】并摸${prDrawn.length}张牌`)
            return
        },

        // ── 评鉴（界许劭）：选择另一张“访客”移去

        'xushao_jie_pingjian_remove_pick': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            state.pendingResponseQueue.shift()
            const usedId = ctx.xushao_jie_pingjian_visitorId as string
            const pickId = String(action ?? '').replace(/^remove:/, '')
            const visitors = [...(general.yingmenVisitors ?? [])]
            if (pickId === usedId || !visitors.includes(pickId)) return
            general.yingmenVisitors = visitors.filter(id => id !== pickId)
            addLog(state, `【${getGeneralName(general)}】【评鉴】移去另一张“访客”【${getGeneralById(pickId)?.name ?? pickId}】`)
        },

        // ── 渐专（谋曹爽）：选择一项执行，X 为本阶段发动次数

        'caoshuang_mou_jianzhuan': (state, general, pending, action) => {
            const ctx = pendingCtx(pending)
            const selfIdx = state.generals.indexOf(general)
            state.pendingResponseQueue.shift()
            if (action === 'decline') return
            const option = Number(String(action).replace('jianzhuan_', ''))
            if (![1, 2, 3, 4].includes(option)) return
            if ((general.jianzhuanRemovedOptions ?? []).includes(option)) return
            if ((general.jianzhuanUsedOptions ?? []).includes(option)) return
            const jzX = (ctx.caoshuang_mou_jianzhuan_activateCount as number) ?? ((general.jianzhuanCount ?? 0) + 1)
            general.jianzhuanUsedOptions = [...(general.jianzhuanUsedOptions ?? []), option]
            general.jianzhuanCount = jzX
            if (option === 1) {
                const candidates = state.generals
                    .map((g, idx) => ({ g, idx }))
                    .filter(({ g, idx }) => g.alive && idx !== selfIdx && hasCardInHandOrEquip(g))
                    .map(({ idx }) => idx)
                if (candidates.length > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: selfIdx,
                        context: {
                            skillId: 'caoshuang_mou_jianzhuan_target',
                            skillName: '渐专',
                            description: `令一名角色弃置${jzX}张牌`,
                            candidateIndices: candidates,
                            caoshuang_mou_jianzhuan_activateCount: jzX,
                        },
                    })
                    return
                }
            }
            applyJianzhuanOption(state, general, option, jzX)
            return
        },

        // ── 覆斗（谋曹爽）：与其各摸一张牌（红牌）/ 各失去1点体力（黑牌）
}
}

// 品第②的弃牌落地：牌由被令的角色自己点（不再由引擎按价值代挑）
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chenqun_pindi_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    for (const id of picked.ids) removeCardFromHandOrEquip(state, general, id)
    addLog(state, `【品第】【${getGeneralName(general)}】弃置${picked.ids.length}张牌`)
}) as ResponseHandler)
