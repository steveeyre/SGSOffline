/**
 * 乱斗池：来莺儿 / SP董昭 / 界袁绍 / 神貂蝉 / 何进 / 阎柔 / 谋袁术。
 *
 * 简化与边界（写入条款表）：
 * - SP董昭为 4v4 模式专属，身份与主公/忠臣判断使用 4v4 的 SeatRole.FOUR_LORD 与 faction：
 *   先略①在己方主公回合开始时触发；造王按己方忠臣（继位）/敌方忠臣（击杀获胜）记录身份效果。
 * - 谋袁术【伪帝】：4v4 落座后由 `lord-skill-rules.ts` 的 `grantWeidiLordSkills`
 *   把同阵营主公实际持有的主公技写入 acquiredSkills（视为拥有），其余模式主公技不生效。
 * - 神貂蝉【迷朦】的合法目标以“神貂蝉视角”取：按神貂蝉的攻击范围/距离与空城、帷幕等目标限制筛选。
 * - 来莺儿【绡舞】由方向上的每名角色各自选择一项（逐人询问，非操作者代选）。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    Faction,
    GameMode,
    GameState,
    GeneralInstance,
    ResponseType,
    SeatRole,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { addLog, isSlashLikeCard } from '../game-state'
import { getGeneralById, getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerSkillUseCase } from './use-case-registry'
import {
    discardCardsOf, hasSkill, indexOfGeneral, recoverHp,
} from './base'
import {
    currentPhaseKey, dealDamage, loseHp, virtualCardRegistry, drawToHand
} from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerCardUsedHook, registerSlashTargetsHook } from './card-used-hooks'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDeathAskHook, registerDeathSelfAskHook } from './dying-hooks'
import { registerDiscardBatchHook, registerHealHook } from './base'
import { askPickCard } from './skill-primitives'
import { cardLegalTargets } from '../legal-actions'

// ── 技能 id ───────────────────────────────────────────────────
export const LAIYINGER_XIAOWU = 'laiyinger_xiaowu'
export const LAIYINGER_HUAPING = 'laiyinger_huaping'
export const LAIYINGER_SHAWU = 'laiyinger_shawu'
export const DONGZHAO_SP_XIANLVE = 'dongzhao_sp_xianlve'
export const DONGZHAO_SP_ZAOWANG = 'dongzhao_sp_zaowang'
export const YUANSHAO_JIE_LUANJI = 'yuanshao_jie_luanji'
export const DIAOCHAN_SHEN_FEIHUO = 'diaochan_shen_feihuo'
export const DIAOCHAN_SHEN_SHENMEI = 'diaochan_shen_shenmei'
export const DIAOCHAN_SHEN_MIMENG = 'diaochan_shen_mimeng'
export const HEJIN_ZHAOBING = 'hejin_zhaobing'
export const HEJIN_ZHUHUAN = 'hejin_zhuhuan'
export const HEJIN_YANHUO = 'hejin_yanhuo'
export const YANROU_CHOUTAO = 'yanrou_choutao'
export const YANROU_XIANGXU = 'yanrou_xiangxu'
export const YUANSHU_MOU_JINMING = 'yuanshu_mou_jinming'
export const YUANSHU_MOU_XIAOSHI = 'yuanshu_mou_xiaoshi'

const ASK_XIAOWU_DIR = 'laiyinger_xiaowu_dir'
const ASK_XIAOWU_TERMINATOR = 'laiyinger_xiaowu_terminator'
const ASK_XIAOWU_PICK = 'laiyinger_xiaowu_pick'
const ASK_HUAPING = 'laiyinger_huaping_ask'
const ASK_HUAPING_GIVE = 'laiyinger_huaping_give'
const ASK_SHAWU = 'laiyinger_shawu_ask'
const ASK_SHAWU_PICK = 'laiyinger_shawu_pick'
const ASK_XIANLVE_RECORD = 'dongzhao_sp_xianlve_record'
const ASK_XIANLVE_GIVE = 'dongzhao_sp_xianlve_give'
const ASK_XIANLVE_GIVE_TARGET = 'dongzhao_sp_xianlve_give_target'
const ASK_ZAOWANG_TARGET = 'dongzhao_sp_zaowang_target'
const ASK_LUANJI_PICK = 'yuanshao_jie_luanji_pick'
const ASK_LUANJI_SKIP = 'yuanshao_jie_luanji_skip'
const ASK_LUANJI_SKIP_TARGET = 'yuanshao_jie_luanji_skip_target'
const ASK_SHENMEI_CONFIRM = 'diaochan_shen_shenmei_confirm'
const ASK_SHENMEI_MY_PICK = 'diaochan_shen_shenmei_my_pick'
const ASK_SHENMEI_HIS_PICK = 'diaochan_shen_shenmei_his_pick'
const ASK_MIMENG_CONFIRM = 'diaochan_shen_mimeng_confirm'
const ASK_MIMENG_TARGET = 'diaochan_shen_mimeng_target'
const ASK_ZHAOBING_TARGET = 'hejin_zhaobing_target'
const ASK_ZHAOBING_CHOICE = 'hejin_zhaobing_choice'
const ASK_ZHUHUAN_TARGET = 'hejin_zhuhuan_target'
const ASK_ZHUHUAN_CHOICE = 'hejin_zhuhuan_choice'
const ASK_CHOUTAO = 'yanrou_choutao_ask'
const ASK_XIANGXU_TARGET = 'yanrou_xiangxu_target'
const ASK_JINMING_CHOICE = 'yuanshu_mou_jinming_choice'
const ASK_XIAOSHI_CONFIRM = 'yuanshu_mou_xiaoshi_confirm'
const ASK_XIAOSHI_TARGET = 'yuanshu_mou_xiaoshi_target'
const ASK_XIAOSHI_SETTLE = 'yuanshu_mou_xiaoshi_settle'
const ASK_XIAOSHI_DRAW_TARGET = 'yuanshu_mou_xiaoshi_draw_target'

const XIANLVE_NAMES: Array<{ action: string; label: string; name: TrickCardName }> = [
    { action: 'dismantle', label: '过河拆桥', name: TrickCardName.DISMANTLE },
    { action: 'draw_two', label: '无中生有', name: TrickCardName.DRAW_TWO },
    { action: 'duel', label: '决斗', name: TrickCardName.DUEL },
    { action: 'steal', label: '顺手牵羊', name: TrickCardName.STEAL },
    { action: 'barbarians', label: '南蛮入侵', name: TrickCardName.BARBARIANS },
    { action: 'arrows', label: '万箭齐发', name: TrickCardName.ARROWS },
    { action: 'fire_attack', label: '火攻', name: TrickCardName.FIRE_ATTACK },
    { action: 'negate', label: '无懈可击', name: TrickCardName.NEGATE },
]

const JINMING_LABELS: Record<number, string> = {
    1: '本回合回复过1点体力',
    2: '本回合弃过两张牌',
    3: '本回合使用过三种类型的牌',
    4: '本回合造成过4点伤害',
}

let dispatchImpl: (state: GameState, general: GeneralInstance, card: Card, cardIdx: number, targets: GeneralInstance[], extra?: Record<string, unknown>) => void = () => {}
let handleTrickImpl: (state: GameState, general: GeneralInstance, card: Card, cardIdx: number, targets: GeneralInstance[], extra?: Record<string, unknown>) => { error: string } | void = () => {}

export function initLaiyingerSkills(deps: {
    dispatchCardUse: typeof dispatchImpl
    handleTrickCard: typeof handleTrickImpl
}): void {
    dispatchImpl = deps.dispatchCardUse
    handleTrickImpl = deps.handleTrickCard
}

const activeMimengCards = new Map<string, { card: Card; cardIdx: number; targets: GeneralInstance[]; extra?: Record<string, unknown> }>()
const activeLuanjiCards = new Map<string, { card: Card; cardIdx: number; targets: GeneralInstance[]; extra?: Record<string, unknown> }>()
const activeXiaoshiCards = new Map<string, { card: Card; cardIdx: number; targets: GeneralInstance[]; extra?: Record<string, unknown> }>()
const activeSlashCards = new Map<string, Card>()

function aliveOthers(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== self)
}
function pushAsk(
    state: GameState,
    target: GeneralInstance,
    key: string,
    name: string,
    desc: string,
    extra: Record<string, unknown> = {},
    options?: Array<{ action: string; label: string }>,
): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: key,
            skillName: name,
            description: desc,
            ...(options ? { options } : {}),
            ...extra,
        },
    })
}

function askTarget(
    state: GameState,
    general: GeneralInstance,
    key: string,
    name: string,
    desc: string,
    candidateIndices: number[],
    extra: Record<string, unknown> = {},
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId: key, skillName: name, description: desc, candidateIndices, ...extra },
    })
}

function targetIdxOf(data: any): number | undefined {
    const raw = data?.targetIndices?.[0] ?? data?.targetIndex
    if (raw === undefined || raw === null) return undefined
    const n = Number(raw)
    return Number.isFinite(n) ? n : undefined
}

function allCardIds(general: GeneralInstance): string[] {
    const ids = general.hand.map(c => c.id)
    for (const slot of Object.keys(general.equip ?? {})) {
        const c = (general.equip as any)[slot]
        if (c?.id) ids.push(c.id)
    }
    return ids
}

function tryDiscardCardById(state: GameState, owner: GeneralInstance, cardId: string): boolean {
    const hi = owner.hand.findIndex(c => c.id === cardId)
    if (hi >= 0) {
        const [c] = owner.hand.splice(hi, 1)
        discardCardsOf(state, owner, [c])
        return true
    }
    for (const slot of Object.keys(owner.equip ?? {})) {
        const c = (owner.equip as any)[slot]
        if (c?.id === cardId) {
            ;(owner.equip as any)[slot] = null
            discardCardsOf(state, owner, [c])
            return true
        }
    }
    return false
}

function findCardAnywhereById(state: GameState, id: string): Card | undefined {
    for (const g of state.generals) {
        const c = g.hand.find(x => x.id === id)
        if (c) return c
        for (const slot of Object.keys(g.equip ?? {})) {
            const e = (g.equip as any)[slot]
            if (e?.id === id) return e
        }
    }
    return state.discard.find(x => x.id === id) ?? virtualCardRegistry.get(id)
}

// ════════════════════════════════════════════════════════════
// 来莺儿：绡舞 / 化萍 / ☆沙舞
// ════════════════════════════════════════════════════════════

function xiaowuDirectionList(state: GameState, owner: GeneralInstance, dir: 'next' | 'prev'): number[] {
    const n = state.generals.length
    const start = indexOfGeneral(state, owner)
    const step = dir === 'next' ? 1 : -1
    const list: number[] = []
    for (let k = 1; k < n; k++) {
        const i = (start + step * k + n * 2) % n
        if (state.generals[i] && i !== start) list.push(i)
    }
    return list
}

registerSkillUseCase(LAIYINGER_XIAOWU, ((a: { state: GameState; general: GeneralInstance }) => {
    const { state, general } = a
    if (!hasSkill(general, LAIYINGER_XIAOWU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.laiyingerXiaowuPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【绡舞】' }
    if (aliveOthers(state, general).length === 0) return { error: '没有其他存活角色' }
    pushAsk(state, general, ASK_XIAOWU_DIR, '绡舞', '选择方向：下家或上家', {}, [
        { action: 'next', label: '下家' },
        { action: 'prev', label: '上家' },
    ])
}) as any)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIAOWU_DIR, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String((data as any)?.action ?? '')
    if (action !== 'next' && action !== 'prev') return
    if (!general.alive || !hasSkill(general, LAIYINGER_XIAOWU)) return
    if (general.laiyingerXiaowuPhaseKey === currentPhaseKey(state)) return
    const dirList = xiaowuDirectionList(state, general, action)
    if (dirList.length === 0) return
    askTarget(state, general, ASK_XIAOWU_TERMINATOR, '绡舞', '选择终止角色（沿所选方向到其为止）', dirList, {
        laiyinger_xiaowu_dirList: dirList,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIAOWU_TERMINATOR, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LAIYINGER_XIAOWU)
    const dirList = ctx.laiyinger_xiaowu_dirList ?? []
    const ti = targetIdxOf(data)
    if (ti === undefined || !dirList.includes(ti)) return { error: '请选择一名终止角色' }
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, LAIYINGER_XIAOWU)) return
    if (general.laiyingerXiaowuPhaseKey === currentPhaseKey(state)) return
    const participants = dirList.slice(0, dirList.indexOf(ti) + 1)
    general.laiyingerXiaowuPhaseKey = currentPhaseKey(state)
    askXiaowuPick(state, general, participants, 0, 0, 0, [])
}) as ResponseHandler)

function askXiaowuPick(
    state: GameState,
    owner: GeneralInstance,
    participants: number[],
    pos: number,
    youCount: number,
    selfCount: number,
    selfDrawers: number[],
): void {
    if (pos >= participants.length) {
        if (youCount > selfCount) {
            owner.laiyingerSha = (owner.laiyingerSha ?? 0) + 1
            addLog(state, `【${getGeneralName(owner)}】【绡舞】令你摸牌的角色较多，获得1个“沙”标记`)
        } else if (selfCount > youCount) {
            for (const idx of selfDrawers) {
                const t = state.generals[idx]
                if (t?.alive) dealDamage(state, owner, t, 1)
            }
            addLog(state, `【${getGeneralName(owner)}】【绡舞】对令自己摸牌的角色各造成1点伤害`)
        }
        return
    }
    const actor = state.generals[participants[pos]]
    if (!actor?.alive) {
        askXiaowuPick(state, owner, participants, pos + 1, youCount, selfCount, selfDrawers)
        return
    }
    pushAsk(state, actor, ASK_XIAOWU_PICK, '绡舞', '选择一项：令来莺儿摸一张牌，或自己摸一张牌', {
        laiyinger_xiaowu_owner: indexOfGeneral(state, owner),
        laiyinger_xiaowu_participants: participants,
        laiyinger_xiaowu_pos: pos,
        laiyinger_xiaowu_you: youCount,
        laiyinger_xiaowu_self: selfCount,
        laiyinger_xiaowu_selfDrawers: selfDrawers,
    }, [
        { action: 'you', label: '令来莺儿摸一张牌' },
        { action: 'self', label: '摸一张牌' },
    ])
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIAOWU_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, LAIYINGER_XIAOWU)
    const participants = ctx.laiyinger_xiaowu_participants ?? []
    const pos = Number(ctx.laiyinger_xiaowu_pos ?? 0)
    let youCount = Number(ctx.laiyinger_xiaowu_you ?? 0)
    let selfCount = Number(ctx.laiyinger_xiaowu_self ?? 0)
    const selfDrawers = (ctx.laiyinger_xiaowu_selfDrawers ?? []).slice()
    const ownerAlive = state.generals.find(g => g.alive && hasSkill(g, LAIYINGER_XIAOWU))
    const owner = ownerAlive ?? general
    if (String((data as any)?.action ?? 'you') === 'self') {
        selfCount++
        selfDrawers.push(indexOfGeneral(state, general))
        drawToHand(state, general, 1)
    } else {
        youCount++
        drawToHand(state, owner, 1)
    }
    askXiaowuPick(state, owner, participants, pos + 1, youCount, selfCount, selfDrawers)
}) as ResponseHandler)

function grantShawu(state: GameState, owner: GeneralInstance, heir: GeneralInstance): void {
    if (!heir.acquiredSkills) heir.acquiredSkills = []
    if (!heir.acquiredSkills.includes(LAIYINGER_SHAWU)) heir.acquiredSkills.push(LAIYINGER_SHAWU)
    const marks = owner.laiyingerSha ?? 0
    owner.laiyingerSha = 0
    heir.laiyingerSha = (heir.laiyingerSha ?? 0) + marks
    addLog(state, `【${getGeneralName(owner)}】【化萍】令【${getGeneralName(heir)}】获得【☆沙舞】并接受${marks}个“沙”标记`)
}

registerDeathAskHook(60, (state, dead) => {
    const deadIdx = indexOfGeneral(state, dead)
    for (const owner of state.generals) {
        if (dead === owner) continue
        if (!owner.alive || !hasSkill(owner, LAIYINGER_HUAPING)) continue
        if (owner.laiyingerHuapingUsed) continue
        pushAsk(state, owner, ASK_HUAPING, '化萍',
            `【${getGeneralName(dead)}】死亡：获得其当前所有武将技能并失去【绡舞】、移去所有“沙”标记并摸等量张牌`, {
                laiyinger_huaping_dead: deadIdx,
            }, [
                { action: 'take', label: '获得其当前所有武将技能' },
                { action: 'decline', label: '不发动' },
            ])
    }
})

// 来莺儿本人阵亡且化萍未发动：由阵亡者本人人工选择一名其他角色获得【☆沙舞】与所有“沙”
registerDeathSelfAskHook(60, ({ state, dead }) => {
    if (!hasSkill(dead, LAIYINGER_HUAPING) || dead.laiyingerHuapingUsed) return
    const cands = state.generals.filter(g => g.alive).map(g => indexOfGeneral(state, g))
    if (cands.length === 0) {
        dead.laiyingerHuapingUsed = true
        return
    }
    askTarget(state, dead, ASK_HUAPING_GIVE, '化萍',
        '你已阵亡：选择一名其他角色，其获得【☆沙舞】并获得你所有“沙”标记', cands)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HUAPING, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, LAIYINGER_HUAPING)
    const dead = state.generals[Number(ctx.laiyinger_huaping_dead ?? -1)]
    if (!dead || !general.alive || !hasSkill(general, LAIYINGER_HUAPING) || general.laiyingerHuapingUsed) return
    if (String((data as any)?.action ?? '') !== 'take') return
    general.laiyingerHuapingUsed = true
    const def = getGeneralById(dead.generalId)
    const skillIds: string[] = []
    for (const s of def?.skills ?? []) skillIds.push(s.id)
    for (const id of dead.acquiredSkills ?? []) skillIds.push(id)
    for (const id of dead.tempSkills ?? []) skillIds.push(id)
    if (!general.acquiredSkills) general.acquiredSkills = []
    for (const id of skillIds) {
        if (id === LAIYINGER_SHAWU || id === LAIYINGER_HUAPING) continue
        if (!general.acquiredSkills.includes(id)) general.acquiredSkills.push(id)
    }
    if (!general.lostSkills) general.lostSkills = []
    if (!general.lostSkills.includes(LAIYINGER_XIAOWU)) general.lostSkills.push(LAIYINGER_XIAOWU)
    const marks = general.laiyingerSha ?? 0
    general.laiyingerSha = 0
    if (marks > 0) drawToHand(state, general, marks)
    addLog(state, `【${getGeneralName(general)}】【化萍】获得【${getGeneralName(dead)}】的当前所有武将技能，失去【绡舞】并移去${marks}个“沙”标记、摸${marks}张牌`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_HUAPING_GIVE, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const heir = ti === undefined ? undefined : state.generals[ti]
    if (!heir?.alive || heir === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    if (!hasSkill(general, LAIYINGER_HUAPING) || general.laiyingerHuapingUsed) return
    general.laiyingerHuapingUsed = true
    grantShawu(state, general, heir)
}) as ResponseHandler)

function askShawuNext(state: GameState, general: GeneralInstance, remaining: number[]): void {
    const next = [...remaining]
    while (next.length > 0) {
        const target = state.generals[next[0]]
        if (target?.alive) break
        next.shift()
    }
    if (next.length === 0) return
    const hasCards = general.hand.length >= 2
    const hasMark = (general.laiyingerSha ?? 0) > 0
    if (!hasCards && !hasMark) return
    const targetIdx = next[0]
    const rest = next.slice(1)
    pushAsk(state, general, ASK_SHAWU, '☆沙舞',
        '当你使用【杀】指定目标后：可弃置两张手牌或移去1个“沙”标记，对其造成1点伤害', {
            laiyinger_shawu_target: targetIdx,
            laiyinger_shawu_remaining: rest,
        }, [
            ...(hasMark ? [{ action: 'mark', label: '移去1个“沙”标记，造成1点伤害并摸两张牌' }] : []),
            ...(hasCards ? [{ action: 'cards', label: '弃置两张手牌，造成1点伤害' }] : []),
            { action: 'decline', label: '不发动' },
        ])
}

registerSlashTargetsHook((state, general, card, targets) => {
    activeSlashCards.set(card.id, card)
    if (card.choutaoNoRespond || !targets.length || !general?.alive) return
    if (!hasSkill(general, LAIYINGER_SHAWU)) return
    const key = `laiyinger_shawu_${card.id}`
    if ((card as any)[key]) return
    ;(card as any)[key] = true
    const remaining = targets.filter(t => t?.alive).map(t => indexOfGeneral(state, t))
    askShawuNext(state, general, remaining)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHAWU, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, LAIYINGER_SHAWU)
    const target = state.generals[Number(ctx.laiyinger_shawu_target ?? -1)]
    if (!general.alive || !target?.alive || !hasSkill(general, LAIYINGER_SHAWU)) return
    const remaining = (ctx.laiyinger_shawu_remaining as number[] | undefined)?.slice() ?? []
    const action = String((data as any)?.action ?? 'decline')
    if (action === 'mark' && (general.laiyingerSha ?? 0) > 0) {
        general.laiyingerSha = (general.laiyingerSha ?? 0) - 1
        dealDamage(state, general, target, 1)
        drawToHand(state, general, 2)
        addLog(state, `【${getGeneralName(general)}】【☆沙舞】移去1个“沙”标记，对【${getGeneralName(target)}】造成1点伤害并摸两张牌`)
        askShawuNext(state, general, remaining)
    } else if (action === 'cards' && general.hand.length >= 2) {
        askPickCard(state, general, ASK_SHAWU_PICK, '☆沙舞', '选择两张手牌弃置，对目标造成1点伤害', {
            count: 2,
            candidateCardIds: general.hand.map(c => c.id),
            extra: {
                laiyinger_shawu_target: indexOfGeneral(state, target),
                laiyinger_shawu_remaining: remaining,
            },
            // 选「弃两张」后紧接着选牌：必须排在队里已有响应（目标的【闪】询问）之前。
            // 原来 push 到队尾，轮到它时手牌可能已被用掉一张 → 候选剩 1 张 → 引擎判「请选择两张手牌」→ 强制跳过
            immediate: true,
        })
    } else {
        askShawuNext(state, general, remaining)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_SHAWU_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LAIYINGER_SHAWU)
    // 手牌已不足两张（排队期间被用掉）：付不出「弃两张」，静默撤下询问，效果作废
    if (!general.alive || general.hand.length < 2) {
        state.pendingResponseQueue.shift()
        return
    }
    const ids = ((data as any)?.cardIds as string[] | undefined)
        ?? ((data as any)?.cardId ? [String((data as any).cardId)] : [])
    const uniq = [...new Set(ids)]
    if (uniq.length !== 2) return { error: '请选择两张手牌' }
    const cards: Card[] = []
    for (const id of uniq) {
        const c = general.hand.find(h => h.id === id)
        if (!c) return { error: '请选择两张手牌' }
        cards.push(c)
    }
    state.pendingResponseQueue.shift()
    const target = state.generals[Number(ctx.laiyinger_shawu_target ?? -1)]
    const remaining = (ctx.laiyinger_shawu_remaining as number[] | undefined)?.slice() ?? []
    if (!general.alive || !target?.alive || !hasSkill(general, LAIYINGER_SHAWU)) return
    for (const c of cards) {
        const i = general.hand.findIndex(h => h.id === c.id)
        if (i >= 0) general.hand.splice(i, 1)
    }
    discardCardsOf(state, general, cards)
    dealDamage(state, general, target, 1)
    addLog(state, `【${getGeneralName(general)}】【☆沙舞】弃置两张手牌，对【${getGeneralName(target)}】造成1点伤害`)
    askShawuNext(state, general, remaining)
}) as ResponseHandler)

// ════════════════════════════════════════════════════════════
// SP董昭：先略 / 造王（4v4 专属）

function xianlveOptions(): Array<{ action: string; label: string }> {
    return [...XIANLVE_NAMES.map(o => ({ action: o.action, label: o.label })), { action: 'skip', label: '不记录' }]
}

function askXianlveRecord(state: GameState, owner: GeneralInstance): void {
    pushAsk(state, owner, ASK_XIANLVE_RECORD, '先略', '记录一个普通锦囊牌的牌名（覆盖之前的记录）', {}, xianlveOptions())
}

function askXianlveGive(state: GameState, owner: GeneralInstance, remaining: string[]): void {
    if (!owner.alive) return
    if (remaining.length === 0) {
        if (hasSkill(owner, DONGZHAO_SP_XIANLVE)) askXianlveRecord(state, owner)
        return
    }
    pushAsk(state, owner, ASK_XIANLVE_GIVE, '先略', `将刚摸的牌中的任意张分配给任意角色（剩余${remaining.length}张），然后记录一个普通锦囊牌的牌名`, {
        dongzhao_sp_xianlve_drawn: remaining,
    }, [
        { action: 'give', label: '交给一名角色' },
        { action: 'keep', label: '保留此牌' },
    ])
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIANLVE_RECORD, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, DONGZHAO_SP_XIANLVE)) return
    const action = String((data as any)?.action ?? 'skip')
    const found = XIANLVE_NAMES.find(o => o.action === action)
    if (!found) {
        addLog(state, `【${getGeneralName(general)}】【先略】未记录牌名`)
        return
    }
    general.dongzhaoSpXianlveName = found.name
    addLog(state, `【${getGeneralName(general)}】【先略】记录普通锦囊牌名：${found.label}`)
}) as ResponseHandler)

registerCardUsedHook((state, user, card) => {
    for (const owner of state.generals) {
        if (!owner.alive || owner === user) continue
        if (!hasSkill(owner, DONGZHAO_SP_XIANLVE)) continue
        if (!owner.dongzhaoSpXianlveName || card.name !== owner.dongzhaoSpXianlveName) continue
        if (owner.dongzhaoSpXianlveTurn === (state.turnSerial ?? 0)) continue
        owner.dongzhaoSpXianlveTurn = state.turnSerial ?? 0
        const drawn = drawToHand(state, owner, 2) ?? []
        const drawnIds = (Array.isArray(drawn) ? drawn : []).map(c => c.id)
        addLog(state, `【${getGeneralName(owner)}】【先略】其他角色使用【${card.name}】结算后摸两张牌`)
        askXianlveGive(state, owner, drawnIds)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIANLVE_GIVE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, DONGZHAO_SP_XIANLVE)
    if (!general.alive) return
    const remaining = (ctx.dongzhao_sp_xianlve_drawn ?? []).slice()
    const action = String((data as any)?.action ?? 'keep')
    if (action === 'give' && remaining.length > 0) {
        const cands = state.generals.map((g, idx) => ({ g, idx })).filter(({ g }) => g.alive).map(({ idx }) => idx)
        if (cands.length > 0) {
            askTarget(state, general, ASK_XIANLVE_GIVE_TARGET, '先略', '选择获得一张牌的角色', cands, {
                dongzhao_sp_xianlve_drawn: remaining,
            })
            return
        }
    }
    askXianlveGive(state, general, remaining.slice(1))
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIANLVE_GIVE_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ti = targetIdxOf(data)
    const ctx = skillPendingCtx(pending, DONGZHAO_SP_XIANLVE)
    if (!general.alive) return
    const remaining = (ctx.dongzhao_sp_xianlve_drawn ?? []).slice()
    const firstId = remaining[0]
    const t = ti === undefined ? undefined : state.generals[ti]
    if (firstId && t?.alive) {
        const idx = general.hand.findIndex(c => c.id === firstId)
        if (idx >= 0) {
            if (t !== general) {
                const [card] = general.hand.splice(idx, 1)
                t.hand.push(card)
                addLog(state, `【${getGeneralName(general)}】【先略】将${cardFullName(card)}交给【${getGeneralName(t)}】`)
            } else {
                addLog(state, `【${getGeneralName(general)}】【先略】保留${cardFullName(general.hand[idx])}`)
            }
        }
    }
    askXianlveGive(state, general, remaining.slice(1))
}) as ResponseHandler)

registerSkillUseCase(DONGZHAO_SP_ZAOWANG, ((a: { state: GameState; general: GeneralInstance }) => {
    const { state, general } = a
    if (state.mode !== GameMode.FOUR_VS_FOUR) return { error: '【造王】仅在4v4模式可用' }
    if (!hasSkill(general, DONGZHAO_SP_ZAOWANG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.dongzhaoSpZaowangUsed) return { error: '【造王】已发动过' }
    const cands = state.generals.filter(g => g.alive).map(g => indexOfGeneral(state, g))
    if (cands.length === 0) return { error: '没有合法目标' }
    askTarget(state, general, ASK_ZAOWANG_TARGET, '造王', '选择一名角色：令其加1点体力上限，回复1点体力并摸三张牌', cands)
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ZAOWANG_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive) return { error: '请选择一名存活角色' }
    state.pendingResponseQueue.shift()
    if (!general.alive || general.dongzhaoSpZaowangUsed) return
    general.dongzhaoSpZaowangUsed = true
    general.dongzhaoSpZaowangTarget = ti
    target.maxHp = (target.maxHp ?? 0) + 1
    recoverHp(state, target, 1)
    drawToHand(state, target, 3)
    addLog(state, `【${getGeneralName(general)}】【造王】令【${getGeneralName(target)}】加1点体力上限、回复1点体力并摸三张牌`)
    if (state.mode === GameMode.FOUR_VS_FOUR) {
        const isLoyal = target.seatRole !== SeatRole.FOUR_LORD
        if (isLoyal) {
            if (target.faction === general.faction) {
                target.zaowangSuccessorFaction = general.faction
                addLog(state, `【造王】${getGeneralName(target)}为${general.faction === Faction.WARM ? '暖' : '冷'}方忠臣：己方主公死亡时与其交换身份牌`)
            } else {
                target.zaowangRewardFaction = general.faction
                addLog(state, `【造王】${getGeneralName(target)}为敌方忠臣：被${general.faction === Faction.WARM ? '暖' : '冷'}方主公或忠臣击杀时，该方获胜`)
            }
        }
    }
}) as ResponseHandler)
// ════════════════════════════════════════════════════════════
// 界袁绍：乱击
// ════════════════════════════════════════════════════════════

function luanjiSkipAsk(
    state: GameState,
    general: GeneralInstance,
    extra: Record<string, unknown>,
): void {
    pushAsk(state, general, ASK_LUANJI_SKIP, '乱击', '你使用【万箭齐发】时，可以少选择一个目标', extra, [
        { action: 'full', label: '对所有目标生效' },
        { action: 'skip', label: '少选择一个目标' },
    ])
}

registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra: any) => {
    if (extra?.__luanjiResume) {
        if (extra.__luanjiExclude !== undefined) general.aoeExclude = [Number(extra.__luanjiExclude)]
        return false
    }
    if (!hasSkill(general, YUANSHAO_JIE_LUANJI)) return false
    if (card.name !== TrickCardName.ARROWS || card.category !== CardCategory.TRICK) return false
    if (card.luanjiAsked || extra?.__luanjiResume) return false
    card.luanjiAsked = true
    activeLuanjiCards.set(card.id, { card, cardIdx, targets, extra })
    luanjiSkipAsk(state, general, { __luanjiHandCardId: card.id })
    return true
})

registerSkillUseCase(YUANSHAO_JIE_LUANJI, ((a: { state: GameState; general: GeneralInstance }) => {
    const { state, general } = a
    if (!hasSkill(general, YUANSHAO_JIE_LUANJI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const suitCounts = new Map<CardSuit, Card[]>()
    for (const c of general.hand) {
        if (!suitCounts.has(c.suit)) suitCounts.set(c.suit, [])
        suitCounts.get(c.suit)!.push(c)
    }
    const candIds: string[] = []
    for (const [, cards] of suitCounts) {
        if (cards.length >= 2) candIds.push(...cards.slice(0, 2).map(c => c.id))
    }
    if (candIds.length < 2) return { error: '没有两张花色相同的手牌' }
    askPickCard(state, general, ASK_LUANJI_PICK, '乱击', '选择两张花色相同的手牌，当作一张【万箭齐发】使用', {
        count: 2,
        mode: 'yuanshao_jie_luanji_pick',
        candidateCardIds: candIds,
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_LUANJI_PICK, ((state, general, _pending, data) => {
    const ids = ((data as any)?.cardIds as string[] | undefined) ?? ((data as any)?.cardId ? [String((data as any).cardId)] : [])
    const picked = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (picked.length < 2) return { error: '请选择两张花色相同的手牌' }
    if (picked[0].suit !== picked[1].suit) return { error: '两张牌花色必须相同' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    for (const c of picked) {
        const i = general.hand.findIndex(h => h.id === c.id)
        if (i >= 0) general.hand.splice(i, 1)
    }
    discardCardsOf(state, general, picked)
    addLog(state, `【${getGeneralName(general)}】【乱击】将两张花色相同的手牌当【万箭齐发】使用`)
    luanjiSkipAsk(state, general, {
        __luanjiVirtual: {
            id: `virtual_luanji_${state.log.length}_${indexOfGeneral(state, general)}_${state.turnSerial ?? 0}`,
            suit: picked[0].suit,
            value: 1,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_LUANJI_SKIP, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, YUANSHAO_JIE_LUANJI)
    const raw = ctx as unknown as Record<string, unknown>
    const virtual = raw.__luanjiVirtual as { id: string; suit: CardSuit; value: number } | undefined
    if (!general.alive) return
    const action = String((data as any)?.action ?? 'full')
    const cands = state.generals.filter(g => g.alive && g !== general).map(g => indexOfGeneral(state, g))
    if (virtual) {
        if (action === 'skip' && cands.length > 0) {
            askTarget(state, general, ASK_LUANJI_SKIP_TARGET, '乱击', '选择少选的一个目标', cands, {
                __luanjiVirtual: virtual,
            })
        } else {
            finishLuanjiVirtual(state, general, virtual, undefined)
        }
        return
    }
    const cardId = String(raw.__luanjiHandCardId ?? '')
    const entry = activeLuanjiCards.get(cardId)
    if (!entry) return
    if (action === 'skip' && cands.length > 0) {
        askTarget(state, general, ASK_LUANJI_SKIP_TARGET, '乱击', '选择少选的一个目标', cands, {
            __luanjiHandCardId: cardId,
        })
    } else {
        dispatchImpl(state, general, entry.card, entry.cardIdx, entry.targets, { ...(entry.extra ?? {}), __luanjiResume: true })
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_LUANJI_SKIP_TARGET, ((state, general, pending, data) => {
    const ti = targetIdxOf(data)
    const ctx = skillPendingCtx(pending, YUANSHAO_JIE_LUANJI)
    const raw = ctx as unknown as Record<string, unknown>
    const virtual = raw.__luanjiVirtual as { id: string; suit: CardSuit; value: number } | undefined
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const exclude = ti !== undefined && ti >= 0 ? ti : undefined
    if (virtual) {
        finishLuanjiVirtual(state, general, virtual, exclude)
        return
    }
    const cardId = String(raw.__luanjiHandCardId ?? '')
    const entry = activeLuanjiCards.get(cardId)
    if (!entry) return
    activeLuanjiCards.delete(cardId)
    dispatchImpl(state, general, entry.card, entry.cardIdx, entry.targets, {
        ...(entry.extra ?? {}),
        __luanjiResume: true,
        ...(exclude !== undefined ? { __luanjiExclude: exclude } : {}),
    })
}) as ResponseHandler)

function finishLuanjiVirtual(
    state: GameState,
    general: GeneralInstance,
    v: { id: string; suit: CardSuit; value: number },
    excludeIdx: number | undefined,
): void {
    const card: Card = {
        id: v.id,
        suit: v.suit,
        value: v.value,
        category: CardCategory.TRICK,
        name: TrickCardName.ARROWS,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    general.aoeExclude = excludeIdx !== undefined ? [excludeIdx] : undefined
    const res = handleTrickImpl(state, general, card, -1, [])
    if (res && 'error' in res) addLog(state, `【乱击】${res.error}`)
}

// ════════════════════════════════════════════════════════════
// 神貂蝉：绯祸 / 神魅 / 迷朦
// ════════════════════════════════════════════════════════════

/** 每轮开始：绯祸（所有其他存活角色获得“迷朦”） */
export function maybeFeihuoRoundStart(state: GameState): void {
    const round = state.roundSerial ?? 0
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DIAOCHAN_SHEN_FEIHUO)) continue
        if (owner.diaochanShenFeihuoRound === round) continue
        owner.diaochanShenFeihuoRound = round
        for (const g of state.generals) {
            if (!g.alive || g === owner) continue
            if (!g.acquiredSkills) g.acquiredSkills = []
            if (!g.acquiredSkills.includes(DIAOCHAN_SHEN_MIMENG)) g.acquiredSkills.push(DIAOCHAN_SHEN_MIMENG)
            if (g.mimengCount === undefined) g.mimengCount = 0
        }
        addLog(state, `【${getGeneralName(owner)}】【绯祸】令所有其他角色获得“迷朦”（可发动次数大于2者非锁定技失效）`)
    }
}

/** 回合开始：谋袁术【矜名】选一项；SP董昭【先略①】记录牌名 */
export function maybeJinmingXianlveTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    if (hasSkill(general, YUANSHU_MOU_JINMING)) {
        const removed = general.jinmingRemoved ?? []
        const keys = [1, 2, 3, 4].filter(k => !removed.includes(k))
        if (keys.length > 0) {
            general.jinmingTurn = state.turnSerial ?? 0
            general.jinmingHeal = 0
            general.jinmingDiscard = 0
            general.jinmingTypes = []
            general.jinmingTurnDamage = 0
            pushAsk(state, general, ASK_JINMING_CHOICE, '矜名', '选择一项（回合结束摸之前记录的数值张牌并记录本次序号）', {}, keys.map(k => ({
                action: String(k), label: JINMING_LABELS[k],
            })))
        }
    }
    // 先略①（SP董昭，4v4 专属）：己方主公的回合开始时，己方 SP董昭可记录一个普通锦囊牌名
    if (state.mode === GameMode.FOUR_VS_FOUR && general.seatRole === SeatRole.FOUR_LORD) {
        for (const owner of state.generals) {
            if (!owner.alive || !hasSkill(owner, DONGZHAO_SP_XIANLVE)) continue
            if (owner.faction !== general.faction) continue
            pushAsk(state, owner, ASK_XIANLVE_RECORD, '先略', '己方主公的回合开始：记录一个普通锦囊牌的牌名（覆盖之前的记录）', {}, xianlveOptions())
        }
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_JINMING_CHOICE, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const n = Number((data as any)?.action ?? 0)
    if (![1, 2, 3, 4].includes(n) || !general.alive) return
    if ((general.jinmingRemoved ?? []).includes(n)) return
    general.jinmingChosen = n
    general.jinmingTurn = state.turnSerial ?? 0
    general.jinmingHeal = 0
    general.jinmingDiscard = 0
    general.jinmingTypes = []
    general.jinmingTurnDamage = 0
    addLog(state, `【${getGeneralName(general)}】【矜名】选择第${n}项（${JINMING_LABELS[n]}）`)
}) as ResponseHandler)

/** 结束阶段：谋袁术【矜名】结算、何进【诏兵】、阎柔【襄戌】 */
export function maybeJinmingZhaobingXiangxuEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    if (hasSkill(general, YUANSHU_MOU_JINMING) && general.jinmingTurn === (state.turnSerial ?? 0) && general.jinmingChosen) {
        const oldRecord = general.jinmingRecord ?? 0
        if (oldRecord > 0) drawToHand(state, general, oldRecord)
        const chosen = general.jinmingChosen
        general.jinmingRecord = chosen
        let met = true
        if (chosen === 1) met = (general.jinmingHeal ?? 0) >= 1
        else if (chosen === 2) met = (general.jinmingDiscard ?? 0) >= 2
        else if (chosen === 3) met = (general.jinmingTypes ?? []).length >= 3
        else if (chosen === 4) met = (general.jinmingTurnDamage ?? 0) >= 4
        addLog(state, `【${getGeneralName(general)}】【矜名】回合结束摸${oldRecord}张牌，记录数值改为${chosen}（${JINMING_LABELS[chosen]}）`)
        if (!met) {
            const removed = general.jinmingRemoved ?? []
            if (!removed.includes(chosen)) removed.push(chosen)
            general.jinmingRemoved = removed
            addLog(state, `【${getGeneralName(general)}】【矜名】本回合未满足第${chosen}项，移除该选项`)
        }
        general.jinmingChosen = undefined
    }
    maybeHejinZhaobing(state, general)
    maybeYanrouXiangxu(state, general)
}

/** 任意角色出牌阶段开始：神貂蝉【神魅】 */
export function maybeShenmeiActionStart(state: GameState, activeGeneral: GeneralInstance): void {
    if (!activeGeneral?.alive) return
    const round = state.roundSerial ?? 0
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DIAOCHAN_SHEN_SHENMEI)) continue
        if (owner.diaochanShenShenmeiRound === round) continue
        pushAsk(state, owner, ASK_SHENMEI_CONFIRM, '神魅',
            `出牌阶段开始时，可与【${getGeneralName(activeGeneral)}】各弃置任意牌（每轮限一次）`, {
                diaochan_shen_active: indexOfGeneral(state, activeGeneral),
            }, [
                { action: 'confirm', label: '发动神魅' },
                { action: 'decline', label: '不发动' },
            ])
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHENMEI_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'diaochan_shen')
    const active = state.generals[ctx.diaochan_shen_active ?? -1]
    if (!general.alive || !active?.alive) return
    if (general.diaochanShenShenmeiRound === (state.roundSerial ?? 0)) return
    if (String((data as any)?.action ?? '') !== 'confirm') return
    general.diaochanShenShenmeiRound = state.roundSerial ?? 0
    const myIds = general.hand.map(c => c.id)
    if (myIds.length === 0) {
        askShenmeiHis(state, general, active, [])
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_SHENMEI_MY_PICK,
            skillName: '神魅',
            description: '选择要弃置的任意张手牌（可不选）',
            count: myIds.length,
            mode: 'diaochan_shen_shenmei_my_pick',
            candidateCardIds: myIds,
            diaochan_shen_shenmei_active: indexOfGeneral(state, active),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_SHENMEI_MY_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'diaochan_shen')
    const active = state.generals[ctx.diaochan_shen_shenmei_active ?? -1]
    if (!general.alive || !active?.alive) return
    const ids = ((data as any)?.cardIds as string[] | undefined) ?? ((data as any)?.cardId ? [String((data as any).cardId)] : [])
    const myCards = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    for (const c of myCards) {
        const i = general.hand.findIndex(h => h.id === c.id)
        if (i >= 0) general.hand.splice(i, 1)
    }
    discardCardsOf(state, general, myCards)
    askShenmeiHis(state, general, active, myCards.map(c => c.suit))
}) as ResponseHandler)

function askShenmeiHis(state: GameState, owner: GeneralInstance, active: GeneralInstance, mySuits: string[]): void {
    const hisIds = active.hand.map(c => c.id)
    if (hisIds.length === 0) {
        finishShenmei(state, owner, active, mySuits, [])
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, active),
        context: {
            skillId: ASK_SHENMEI_HIS_PICK,
            skillName: '神魅',
            description: '选择要弃置的任意张手牌（可不选）',
            count: hisIds.length,
            mode: 'diaochan_shen_shenmei_his_pick',
            candidateCardIds: hisIds,
            diaochan_shen_shenmei_owner: indexOfGeneral(state, owner),
            diaochan_shen_shenmei_mySuits: mySuits,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_SHENMEI_HIS_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'diaochan_shen')
    const raw = ctx as unknown as Record<string, unknown>
    const owner = state.generals[ctx.diaochan_shen_shenmei_owner ?? -1]
    if (!owner?.alive || !general.alive) return
    const ids = ((data as any)?.cardIds as string[] | undefined) ?? ((data as any)?.cardId ? [String((data as any).cardId)] : [])
    const hisCards = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    for (const c of hisCards) {
        const i = general.hand.findIndex(h => h.id === c.id)
        if (i >= 0) general.hand.splice(i, 1)
    }
    discardCardsOf(state, general, hisCards)
    const mySuits = (raw.diaochan_shen_shenmei_mySuits as string[] | undefined) ?? []
    finishShenmei(state, owner, general, mySuits, hisCards.map(c => c.suit))
}) as ResponseHandler)

function finishShenmei(
    state: GameState,
    owner: GeneralInstance,
    active: GeneralInstance,
    mySuits: string[],
    hisSuits: string[],
): void {
    let add = 0
    const reasons: string[] = []
    if (hisSuits.length <= mySuits.length) { add++; reasons.push('其弃置的牌不大于你') }
    if (mySuits.some(s => s === CardSuit.HEART || s === CardSuit.SPADE)) { add++; reasons.push('你弃置的牌包含♥或♠') }
    if ((owner as any).gender !== (active as any).gender) { add++; reasons.push('你们为异性') }
    addLog(state, `【${getGeneralName(owner)}】【神魅】与【${getGeneralName(active)}】各弃置${mySuits.length}/${hisSuits.length}张牌，满足${add}项`)
    if (add <= 0) return
    if (!active.acquiredSkills) active.acquiredSkills = []
    if (!active.acquiredSkills.includes(DIAOCHAN_SHEN_MIMENG)) active.acquiredSkills.push(DIAOCHAN_SHEN_MIMENG)
    active.mimengCount = (active.mimengCount ?? 0) + add
    addLog(state, `【${getGeneralName(active)}】“迷朦”可发动次数+${add}（${reasons.join('、')}）`)
}

registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra: any) => {
    if (extra?.__mimengResume) {
        activeMimengCards.delete(card.id)
        const picked = extra.__mimengPicked as number[] | undefined
        if (Array.isArray(picked) && picked.length > 0) {
            const newTargets = picked.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
            if (newTargets.length > 0) {
                targets.splice(0, targets.length, ...newTargets)
                card.mimengOwnerIdx = Number(extra.__mimengOwner ?? -1)
            }
        }
        return false
    }
    if ((general.mimengCount ?? 0) <= 0) return false
    if (!(general.acquiredSkills ?? []).includes(DIAOCHAN_SHEN_MIMENG)) return false
    if (!targets || targets.length === 0) return false
    if (card.mimengOwnerIdx !== undefined || card.mimengDrawn) return false
    if ((card as any).__mimengAsked) return false
    const owner = state.generals.find(g => g.alive && hasSkill(g, DIAOCHAN_SHEN_FEIHUO))
    if (!owner) return false
    const cands = cardLegalTargets(state, owner, card)
    if (cands.length < targets.length) return false
    ;(card as any).__mimengAsked = true
    activeMimengCards.set(card.id, { card, cardIdx, targets, extra })
    pushAsk(state, owner, ASK_MIMENG_CONFIRM, '迷朦',
        `【${getGeneralName(general)}】使用${cardFullName(card)}指定${targets.length}个目标：是否发动“迷朦”改由神貂蝉选择等量目标？`, {
            diaochan_shen_mimeng_user: indexOfGeneral(state, general),
            diaochan_shen_mimeng_need: targets.length,
            diaochan_shen_mimeng_cardId: card.id,
            __mimengCands: cands,
        }, [
            { action: 'confirm', label: '发动迷朦（改换目标）' },
            { action: 'decline', label: '不发动' },
        ])
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_MIMENG_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'diaochan_shen')
    const raw = ctx as unknown as Record<string, unknown>
    const user = state.generals[ctx.diaochan_shen_mimeng_user ?? -1]
    if (!general.alive || !user?.alive) return
    if (String((data as any)?.action ?? 'decline') !== 'confirm') return
    if ((user.mimengCount ?? 0) <= 0) return
    const need = ctx.diaochan_shen_mimeng_need ?? 1
    const cands = (raw.__mimengCands as number[] | undefined) ?? []
    if (cands.length === 0) return
    askMimengTarget(state, general, user, need, [], cands, String(ctx.diaochan_shen_mimeng_cardId ?? ''))
}) as ResponseHandler)

function askMimengTarget(
    state: GameState,
    owner: GeneralInstance,
    user: GeneralInstance,
    need: number,
    picked: number[],
    cands: number[],
    cardId: string,
): void {
    const candidates = cands.filter(i => !picked.includes(i))
    if (picked.length >= need || candidates.length === 0) {
        if (picked.length > 0) finishMimeng(state, owner, user, picked, cardId)
        else activeMimengCards.delete(cardId)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_MIMENG_TARGET,
            skillName: '迷朦',
            description: `选择第${picked.length + 1}/${need}个新目标`,
            candidateIndices: candidates,
            diaochan_shen_mimeng_need: need,
            diaochan_shen_mimeng_user: indexOfGeneral(state, user),
            diaochan_shen_mimeng_cardId: cardId,
            __mimengCands: cands,
            __mimengPicked: picked,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_MIMENG_TARGET, ((state, general, pending, data) => {
    const ti = targetIdxOf(data)
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'diaochan_shen')
    const raw = ctx as unknown as Record<string, unknown>
    if (!general.alive || ti === undefined) return
    const need = ctx.diaochan_shen_mimeng_need ?? 1
    const picked = ((raw.__mimengPicked as number[] | undefined) ?? []).slice()
    const cands = (raw.__mimengCands as number[] | undefined) ?? []
    if (!picked.includes(ti)) picked.push(ti)
    const user = state.generals[ctx.diaochan_shen_mimeng_user ?? -1]
    if (!user?.alive) return
    askMimengTarget(state, general, user, need, picked, cands, String(ctx.diaochan_shen_mimeng_cardId ?? ''))
}) as ResponseHandler)

function finishMimeng(state: GameState, owner: GeneralInstance, user: GeneralInstance, picked: number[], cardId: string): void {
    const entry = activeMimengCards.get(cardId)
    if (!entry) return
    if (!user.alive || (user.mimengCount ?? 0) <= 0) {
        activeMimengCards.delete(cardId)
        return
    }
    user.mimengCount = (user.mimengCount ?? 0) - 1
    dispatchImpl(state, user, entry.card, entry.cardIdx, entry.targets, {
        ...(entry.extra ?? {}),
        __mimengResume: true,
        __mimengPicked: picked,
        __mimengOwner: indexOfGeneral(state, owner),
    })
}

registerCardUsedHook((state, _user, card) => {
    const ownerIdx = card.mimengOwnerIdx
    if (ownerIdx !== undefined && ownerIdx >= 0 && !card.mimengDrawn) {
        card.mimengDrawn = true
        const owner = state.generals[ownerIdx]
        if (owner?.alive) {
            drawToHand(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【迷朦】${cardFullName(card)}结算后摸一张牌`)
        }
    }
})

registerDamageAftershock('afterDamageAlive', 880, ({ state, attacker, target }) => {
    if (!attacker?.alive || !target?.alive) return
    if (!hasSkill(target, DIAOCHAN_SHEN_FEIHUO)) return
    if (!(attacker.acquiredSkills ?? []).includes(DIAOCHAN_SHEN_MIMENG)) return
    const turn = state.turnSerial ?? 0
    if (attacker.mimengDamageTurn === turn) return
    attacker.mimengDamageTurn = turn
    attacker.mimengCount = (attacker.mimengCount ?? 0) + 1
    addLog(state, `【${getGeneralName(attacker)}】【迷朦】本回合首次对【${getGeneralName(target)}】造成伤害，可发动次数+1`)
})

// ════════════════════════════════════════════════════════════
// 何进：诏兵 / 诛宦 / 延祸
// ════════════════════════════════════════════════════════════

function performHejinZhaobing(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, HEJIN_ZHAOBING) || general.hand.length === 0) return
    const cards = general.hand.splice(0, general.hand.length)
    discardCardsOf(state, general, cards)
    const x = cards.length
    addLog(state, `【${getGeneralName(general)}】【诏兵】弃置全部手牌共${x}张`)
    if (x > 0) askZhaobingTarget(state, general, x, [])
}
function maybeHejinZhaobing(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, HEJIN_ZHAOBING) || general.hand.length === 0) return
    // 权威文本为「你可以弃置全部手牌」：保留人工确认窗口，不自动清空手牌
    pushAsk(state, general, 'hejin_zhaobing_ask', '诏兵',
        `是否弃置全部手牌（${general.hand.length}张）发动【诏兵】`,
        { hejin_zhaobing_x: general.hand.length },
        [
            { action: 'confirm', label: '发动' },
            { action: 'decline', label: '不发动' },
        ])
}

function askZhaobingTarget(state: GameState, owner: GeneralInstance, remaining: number, chosen: number[]): void {
    if (remaining <= 0) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && g !== owner && !chosen.includes(i))
        .map(({ i }) => i)
    if (cands.length === 0) return
    askTarget(state, owner, ASK_ZHAOBING_TARGET, '诏兵', `选择至多${remaining}名其他角色之一`, cands, {
        hejin_zhaobing_remaining: remaining,
        hejin_zhaobing_chosen: chosen,
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ZHAOBING_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, HEJIN_ZHAOBING)
    if ((data as any)?.action === 'decline') return
    if (!general.alive) return
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || target === general) return
    const chosen = (ctx.hejin_zhaobing_chosen ?? []).slice()
    const remaining = (ctx.hejin_zhaobing_remaining ?? 0) - 1
    chosen.push(ti as number)
    const hasSlash = target.hand.some(c => c.category === CardCategory.BASIC && isSlashLikeCard(c))
    pushAsk(state, target, ASK_ZHAOBING_CHOICE, '诏兵', '选择一项：展示并交给何进一张【杀】，或失去1点体力', {
        hejin_zhaobing_owner: indexOfGeneral(state, general),
        hejin_zhaobing_remaining: remaining,
        hejin_zhaobing_chosen: chosen,
    }, [
        ...(hasSlash ? [{ action: 'slash', label: '展示并交给何进一张【杀】' }] : []),
        { action: 'losehp', label: '失去1点体力' },
    ])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZHAOBING_CHOICE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, HEJIN_ZHAOBING)
    const owner = state.generals[ctx.hejin_zhaobing_owner ?? -1]
    if (!general.alive || !owner?.alive) return
    if (String((data as any)?.action ?? 'losehp') === 'slash') {
        const si = general.hand.findIndex(c => c.category === CardCategory.BASIC && isSlashLikeCard(c))
        if (si >= 0) {
            const [c] = general.hand.splice(si, 1)
            owner.hand.push(c)
            addLog(state, `【${getGeneralName(general)}】展示并交给【${getGeneralName(owner)}】${cardFullName(c)}`)
        } else {
            loseHp(state, general, 1)
        }
    } else {
        loseHp(state, general, 1)
    }
    const remaining = ctx.hejin_zhaobing_remaining ?? 0
    const chosen = (ctx.hejin_zhaobing_chosen ?? []).slice()
    if (remaining > 0) askZhaobingTarget(state, owner, remaining, chosen)
}) as ResponseHandler)

/** 准备阶段：诛宦 */
function performHejinZhuhuan(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, HEJIN_ZHUHUAN)) return
    const slashes = general.hand.filter(c => c.category === CardCategory.BASIC && isSlashLikeCard(c))
    if (slashes.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【诛宦】展示所有手牌并弃置其中${slashes.length}张【杀】`)
    for (const c of slashes) {
        const i = general.hand.findIndex(h => h.id === c.id)
        if (i >= 0) general.hand.splice(i, 1)
    }
    discardCardsOf(state, general, slashes)
    const x = slashes.length
    const cands = state.generals.filter(g => g.alive && g !== general).map(g => indexOfGeneral(state, g))
    if (cands.length === 0) return
    askTarget(state, general, ASK_ZHUHUAN_TARGET, '诛宦', '选择一名其他角色选择一项', cands, {
        hejin_zhuhuan_x: x,
    })
}
export function maybeZhuhuanPrepPhase(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, HEJIN_ZHUHUAN)) return
    const slashes = general.hand.filter(c => c.category === CardCategory.BASIC && isSlashLikeCard(c))
    if (slashes.length === 0) return
    // 权威文本为「你可以展示所有手牌并弃置其中所有的【杀】」：保留人工确认窗口
    pushAsk(state, general, 'hejin_zhuhuan_ask', '诛宦',
        `是否展示所有手牌并弃置其中${slashes.length}张【杀】发动【诛宦】`,
        { hejin_zhuhuan_x: slashes.length },
        [
            { action: 'confirm', label: '发动' },
            { action: 'decline', label: '不发动' },
        ])
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'hejin_zhaobing_ask', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'confirm') performHejinZhaobing(state, general)
}) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'hejin_zhuhuan_ask', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'confirm') performHejinZhuhuan(state, general)
}) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'hejin_zhuhuan_discard', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'hejin_zhuhuan_discard')
    const all = allCardIds(general)
    const x = Math.min((ctx as any).hejin_zhuhuan_x ?? 0, all.length)
    const raw = (data as any)?.cardIds ?? ((data as any)?.cardId ? [(data as any).cardId] : [])
    const ids = [...new Set(raw as string[])].filter(id => all.includes(id))
    if (ids.length !== x) return { error: `请弃置${x}张牌` }
    state.pendingResponseQueue.shift()
    for (const id of ids) tryDiscardCardById(state, general, id)
    addLog(state, `【${getGeneralName(general)}】【诛宦】弃置${ids.length}张牌`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ZHUHUAN_TARGET, ((state, general, pending, data) => {
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, HEJIN_ZHUHUAN)
    const x = ctx.hejin_zhuhuan_x ?? 0
    pushAsk(state, target, ASK_ZHUHUAN_CHOICE, '诛宦', '选择一项', {
        hejin_zhuhuan_owner: indexOfGeneral(state, general),
        hejin_zhuhuan_x: x,
    }, [
        { action: 'damage', label: '受到1点伤害，然后弃置X张牌' },
        { action: 'heal', label: '令何进回复1点体力，然后何进摸X张牌' },
    ])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZHUHUAN_CHOICE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, HEJIN_ZHUHUAN)
    const owner = state.generals[ctx.hejin_zhuhuan_owner ?? -1]
    if (!general.alive || !owner?.alive) return
    const x = ctx.hejin_zhuhuan_x ?? 0
    if (String((data as any)?.action ?? 'damage') === 'damage') {
        dealDamage(state, owner, general, 1)
        if (general.alive) {
            const ids = allCardIds(general)
            const need = Math.min(x, ids.length)
            if (need > 0) {
                // 权威文本：「受到1点伤害，然后弃置X张牌」由目标自行选牌，不自动替其弃
                askPickCard(state, general, 'hejin_zhuhuan_discard', '诛宦',
                    `受到1点伤害后，弃置${need}张牌`, {
                        count: need, minCount: need, mode: 'discard',
                        candidateCardIds: ids, extra: { hejin_zhuhuan_x: x }, immediate: true,
                    })
            }
        }
    } else {
        recoverHp(state, owner, 1)
        if (x > 0) drawToHand(state, owner, x)
        addLog(state, `【${getGeneralName(general)}】令【${getGeneralName(owner)}】回复1点体力并摸${x}张牌`)
    }
}) as ResponseHandler)

registerDeathAskHook(40, (state, dead) => {
    if (!hasSkill(dead, HEJIN_YANHUO) || dead.hejinYanhuoTriggered) return
    dead.hejinYanhuoTriggered = true
    state.hejinYanhuoAura = true
    addLog(state, `【${getGeneralName(dead)}】【延祸】死亡：场上获得“延祸无穷”光环，本局【杀】造成的伤害+1`)
})

// ════════════════════════════════════════════════════════════
// 阎柔：仇讨 / 襄戌
// ════════════════════════════════════════════════════════════

registerSlashTargetsHook((state, general, card, targets) => {
    activeSlashCards.set(card.id, card)
    if (!targets.length || !general?.alive || card.choutaoNoRespond) return
    if (hasSkill(general, YANROU_CHOUTAO) && allCardIds(general).some(id => id !== card.id)) {
        const key = `choutao_self_${card.id}`
        if (!(card as any)[key]) {
            ;(card as any)[key] = true
            pushAsk(state, general, ASK_CHOUTAO, '仇讨',
                '当你使用【杀】指定目标后：可弃置你的一张牌，令目标不能响应此【杀】，且此【杀】不计入次数', {
                    yanrou_choutao_user: indexOfGeneral(state, general),
                    yanrou_choutao_self: true,
                    yanrou_choutao_cardId: card.id,
                }, [
                    { action: 'confirm', label: '发动仇讨' },
                    { action: 'decline', label: '不发动' },
                ])
        }
    }
    for (const t of targets) {
        if (!t?.alive || t === general || !hasSkill(t, YANROU_CHOUTAO)) continue
        if (allCardIds(general).length === 0) continue
        const key = `choutao_target_${card.id}`
        if ((card as any)[key]) break
        ;(card as any)[key] = true
        pushAsk(state, t, ASK_CHOUTAO, '仇讨',
            `你成为【${getGeneralName(general)}】使用的【杀】的目标：可弃置其一张牌，令你不能响应此【杀】`, {
                yanrou_choutao_user: indexOfGeneral(state, general),
                yanrou_choutao_self: false,
                yanrou_choutao_cardId: card.id,
            }, [
                { action: 'confirm', label: '发动仇讨' },
                { action: 'decline', label: '不发动' },
            ])
        break
    }
})

function finishYanrouChoutao(state: GameState, general: GeneralInstance, ctx: any, user: GeneralInstance, cardId: string, victimCardId: string): void {
    tryDiscardCardById(state, user, victimCardId)
    const card = activeSlashCards.get(cardId) ?? findCardAnywhereById(state, cardId)
    if (card) {
        card.choutaoNoRespond = true
        card.unavoidable = true
    }
    addLog(state, `【${getGeneralName(general)}】【仇讨】弃置【${getGeneralName(user)}】一张牌，令目标不能响应此【杀】`)
    if (ctx.yanrou_choutao_self && card && card.attackCountedThisTurn && !card.choutaoRefunded) {
        card.choutaoRefunded = true
        card.attackCountedThisTurn = false
        state.attackUsedThisTurn = Math.max(0, (state.attackUsedThisTurn ?? 0) - 1)
        addLog(state, `【${getGeneralName(general)}】【仇讨】此【杀】不计入次数`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHOUTAO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, YANROU_CHOUTAO)
    if (String((data as any)?.action ?? 'decline') !== 'confirm') return
    if (!general.alive) return
    const user = state.generals[ctx.yanrou_choutao_user ?? -1]
    if (!user?.alive) return
    const cardId = String(ctx.yanrou_choutao_cardId ?? '')
    const candIds = allCardIds(user).filter(id => id !== cardId)
    if (candIds.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【仇讨】使用者已无牌可弃`)
        return
    }
    // 仇讨由发动者（仇讨拥有者）选择弃置使用者哪一张牌，不再由引擎自动取第一张
    askPickCard(state, general, 'yanrou_choutao_pick', '仇讨',
        `选择弃置【${getGeneralName(user)}】的一张牌`,
        {
            count: 1,
            candidateCardIds: candIds,
            extra: {
                yanrou_choutao_user: ctx.yanrou_choutao_user,
                yanrou_choutao_self: ctx.yanrou_choutao_self,
                yanrou_choutao_cardId: cardId,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'yanrou_choutao_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YANROU_CHOUTAO)
    const cardIds = (data.cardIds ?? []) as string[]
    if (cardIds.length !== 1) return { error: '请选择一张牌' }
    const victimCardId = cardIds[0]
    const allowed = ctx.candidateCardIds ?? []
    if (!allowed.includes(victimCardId)) return { error: '请选择一张合法的牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const user = state.generals[ctx.yanrou_choutao_user ?? -1]
    if (!user?.alive) return
    finishYanrouChoutao(state, general, ctx, user, String(ctx.yanrou_choutao_cardId ?? ''), victimCardId)
}) as ResponseHandler)
function maybeYanrouXiangxu(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, YANROU_XIANGXU) || general.yanrouXiangxuUsed) return
    if (general.yanrouDamageTurn !== (state.turnSerial ?? 0)) return
    const total = general.yanrouDamage ?? 0
    if (total <= 0) return
    const wounded = state.generals.filter(g => g.alive && (g.hp ?? 0) < (g.maxHp ?? 0)).map(g => indexOfGeneral(state, g))
    if (wounded.length === 0) return
    const x = Math.min(5, total)
    // 襄戌为“你可以”：先询问是否发动，交给 AI/玩家决定是否为这点伤害交出限定技
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'yanrou_xiangxu',
            skillName: '襄戌',
            description: `本回合已造成${x}点伤害：令一名已受伤角色回复${x}点体力并摸${x}张牌？`,
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yanrou_xiangxu', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'decline') !== 'confirm') return
    if (!hasSkill(general, YANROU_XIANGXU) || general.yanrouXiangxuUsed) return
    const total = Math.min(5, general.yanrouDamage ?? 0)
    if (total <= 0) return
    const wounded = state.generals.filter(g => g.alive && (g.hp ?? 0) < (g.maxHp ?? 0)).map(g => indexOfGeneral(state, g))
    if (wounded.length === 0) return
    askTarget(state, general, ASK_XIANGXU_TARGET, '襄戌', `令一名已受伤角色回复${total}点体力并摸${total}张牌`, wounded)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIANGXU_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || (target.hp ?? 0) >= (target.maxHp ?? 0)) return { error: '请选择一名已受伤的存活角色' }
    state.pendingResponseQueue.shift()
    if (!general.alive || general.yanrouXiangxuUsed) return
    general.yanrouXiangxuUsed = true
    const x = Math.min(5, general.yanrouDamage ?? 0)
    recoverHp(state, target, x)
    drawToHand(state, target, x)
    addLog(state, `【${getGeneralName(general)}】【襄戌】令【${getGeneralName(target)}】回复${x}点体力并摸${x}张牌`)
}) as ResponseHandler)

registerDamageAftershock('afterDamageAlive', 870, ({ state, attacker, amount }) => {
    if (amount <= 0 || !attacker?.alive) return
    const turn = state.turnSerial ?? 0
    if (hasSkill(attacker, YANROU_XIANGXU)) {
        if (attacker.yanrouDamageTurn !== turn) {
            attacker.yanrouDamageTurn = turn
            attacker.yanrouDamage = 0
        }
        attacker.yanrouDamage = (attacker.yanrouDamage ?? 0) + amount
    }
    if (hasSkill(attacker, YUANSHU_MOU_JINMING) && attacker.jinmingTurn === turn && attacker.jinmingChosen === 4) {
        attacker.jinmingTurnDamage = (attacker.jinmingTurnDamage ?? 0) + amount
    }
})

// ════════════════════════════════════════════════════════════
// 谋袁术：矜名 / 枭噬 / 伪帝
// ════════════════════════════════════════════════════════════

registerHealHook((state, target, healed) => {
    if (healed <= 0 || !target?.alive) return
    if (!hasSkill(target, YUANSHU_MOU_JINMING)) return
    if (target.jinmingTurn !== (state.turnSerial ?? 0)) return
    if (target.jinmingChosen === 1) target.jinmingHeal = (target.jinmingHeal ?? 0) + healed
})

registerDiscardBatchHook((state, general, count) => {
    if (!general?.alive || count <= 0) return
    if (!hasSkill(general, YUANSHU_MOU_JINMING)) return
    if (general.jinmingTurn !== (state.turnSerial ?? 0)) return
    if (general.jinmingChosen === 2) general.jinmingDiscard = (general.jinmingDiscard ?? 0) + count
})

registerCardUsedHook((state, user, card) => {
    if (!user?.alive || !hasSkill(user, YUANSHU_MOU_JINMING)) return
    if (user.jinmingTurn !== (state.turnSerial ?? 0)) return
    if (user.jinmingChosen !== 3) return
    const list = (user.jinmingTypes ?? []).slice()
    if (!list.includes(card.category)) list.push(card.category)
    user.jinmingTypes = list
})

function isXiaoshiCard(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return true
    return card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
}

registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra: any) => {
    if (extra?.__xiaoshiResume) {
        if (extra.__xiaoshiExtra !== undefined) {
            const t = state.generals[Number(extra.__xiaoshiExtra)]
            if (t?.alive && !targets.includes(t)) targets.push(t)
        }
        card.xiaoshiUsed = true
        card.xiaoshiUserIdx = indexOfGeneral(state, general)
        return false
    }
    if (!general.alive || !hasSkill(general, YUANSHU_MOU_XIAOSHI)) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    if (!isXiaoshiCard(card) || !targets || targets.length === 0) return false
    if (general.xiaoshiPhaseKey === currentPhaseKey(state)) return false
    if ((card as any).__xiaoshiAsked) return false
    const extraCands = state.generals.filter(g => g.alive && g !== general && !targets.includes(g)).map(g => indexOfGeneral(state, g))
    if (extraCands.length === 0) return false
    ;(card as any).__xiaoshiAsked = true
    activeXiaoshiCards.set(card.id, { card, cardIdx, targets, extra })
    pushAsk(state, general, ASK_XIAOSHI_CONFIRM, '枭噬',
        `使用${cardFullName(card)}时可额外指定一名目标（无距离限制）`, {
            yuanshu_mou_xiaoshi_targets: extraCands,
            yuanshu_mou_xiaoshi_cardId: card.id,
        }, [
            { action: 'confirm', label: '额外指定一名目标' },
            { action: 'decline', label: '不发动' },
        ])
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIAOSHI_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, YUANSHU_MOU_XIAOSHI)
    const cardId = String(ctx.yuanshu_mou_xiaoshi_cardId ?? '')
    const entry = activeXiaoshiCards.get(cardId)
    if (!entry || !general.alive) return
    if (String((data as any)?.action ?? 'decline') !== 'confirm') {
        general.xiaoshiPhaseKey = currentPhaseKey(state)
        dispatchImpl(state, general, entry.card, entry.cardIdx, entry.targets, { ...(entry.extra ?? {}), __xiaoshiResume: true })
        return
    }
    const cands = ctx.yuanshu_mou_xiaoshi_targets ?? []
    if (cands.length === 0) {
        general.xiaoshiPhaseKey = currentPhaseKey(state)
        dispatchImpl(state, general, entry.card, entry.cardIdx, entry.targets, { ...(entry.extra ?? {}), __xiaoshiResume: true })
        return
    }
    askTarget(state, general, ASK_XIAOSHI_TARGET, '枭噬', '选择额外指定的一名目标（无距离限制）', cands, {
        yuanshu_mou_xiaoshi_cardId: cardId,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIAOSHI_TARGET, ((state, general, pending, data) => {
    const ti = targetIdxOf(data)
    const ctx = skillPendingCtx(pending, YUANSHU_MOU_XIAOSHI)
    const cardId = String(ctx.yuanshu_mou_xiaoshi_cardId ?? '')
    state.pendingResponseQueue.shift()
    const entry = activeXiaoshiCards.get(cardId)
    if (!entry || !general.alive) return
    general.xiaoshiPhaseKey = currentPhaseKey(state)
    if (ti === undefined || !state.generals[ti]?.alive) {
        dispatchImpl(state, general, entry.card, entry.cardIdx, entry.targets, { ...(entry.extra ?? {}), __xiaoshiResume: true })
        return
    }
    addLog(state, `【${getGeneralName(general)}】【枭噬】为${cardFullName(entry.card)}额外指定【${getGeneralName(state.generals[ti])}】`)
    dispatchImpl(state, general, entry.card, entry.cardIdx, entry.targets, {
        ...(entry.extra ?? {}),
        __xiaoshiResume: true,
        __xiaoshiExtra: ti,
    })
}) as ResponseHandler)

registerCardUsedHook((state, _user, card) => {
    if (!card.xiaoshiUsed || card.xiaoshiSettled) return
    const uid = card.xiaoshiUserIdx
    if (uid === undefined || uid < 0) return
    const owner = state.generals[uid]
    if (!owner?.alive) return
    card.xiaoshiSettled = true
    if (card.dealtDamageTurn === (state.turnSerial ?? 0)) {
        activeXiaoshiCards.delete(card.id)
        return
    }
    const entry = activeXiaoshiCards.get(card.id)
    const targetIdxs = (card.resolvedTargetIndices ?? entry?.targets.map(t => indexOfGeneral(state, t)) ?? [])
        .filter(i => state.generals[i]?.alive)
    activeXiaoshiCards.delete(card.id)
    const record = owner.jinmingRecord ?? 0
    pushAsk(state, owner, ASK_XIAOSHI_SETTLE, '枭噬',
        `此牌未造成伤害：选择一项（1.失去1点体力；2.令其中一名目标摸${record}张牌）`, {
            __xiaoshiTargetIdxs: targetIdxs,
        }, [
            { action: 'losehp', label: '失去1点体力' },
            { action: 'draw', label: `令其中一名目标摸${record}张牌` },
        ])
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIAOSHI_SETTLE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, YUANSHU_MOU_XIAOSHI)
    const raw = ctx as unknown as Record<string, unknown>
    if (!general.alive) return
    const targets = (raw.__xiaoshiTargetIdxs as number[] | undefined) ?? []
    const record = general.jinmingRecord ?? 0
    if (String((data as any)?.action ?? 'losehp') === 'losehp' || record <= 0 || targets.length === 0) {
        loseHp(state, general, 1)
        return
    }
    if (targets.length === 1) {
        const t = state.generals[targets[0]]
        if (t?.alive) drawToHand(state, t, record)
        return
    }
    askTarget(state, general, ASK_XIAOSHI_DRAW_TARGET, '枭噬', `选择令其中一名目标摸${record}张牌`, targets)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIAOSHI_DRAW_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const t = ti === undefined ? undefined : state.generals[ti]
    if (!t?.alive) return
    const record = general.jinmingRecord ?? 0
    if (record > 0) drawToHand(state, t, record)
}) as ResponseHandler)

// ════════════════════════════════════════════════════════════
// 延祸光环：本局【杀】造成的伤害 +1
// ════════════════════════════════════════════════════════════
registerDamageModifyHook('amount', 260, (ctx) => {
    if (!ctx.state.hejinYanhuoAura) return 0
    const cardId = ctx.damageCardId
    if (!cardId) return 0
    const card = findCardAnywhereById(ctx.state, cardId)
    if (!card || !isSlashLikeCard(card)) return 0
    const key = `hejin_yanhuo_${cardId}_${ctx.state.generals.indexOf(ctx.target)}`
    if (ctx.staticDone.has(key)) return 0
    ctx.staticDone.add(key)
    addLog(ctx.state, `【延祸无穷】${cardFullName(card)}对【${getGeneralName(ctx.target)}】造成的伤害+1`)
    return 1
})