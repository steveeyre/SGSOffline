import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：界华佗【普济】。
 *
 * 文本（作者给定，`generals.ts` 为权威）：
 *   当你对一名角色使用【桃】后，你令目标角色选择是否重铸一张黑色牌，
 *   然后其可以展示所有手牌，若均为红色，你摸一张牌。
 *
 * 落地口径：
 *   - 触发点：救援流程里「成功对**其他**角色使用【桃】/【急救】」之后（`respond-confirm.ts` 的
 *     `action === 'peach'` 与 `action === 'jijiu'` 分支），对自己用【桃】不触发（文本是「一名角色」）。
 *   - 分两步询问，都用通用响应类型承载，不新增协议枚举：
 *     ① `huatuo_jie_puji_recast`（SKILL_ACTIVATE_CONFIRM，目标角色）：重铸 → `huatuo_jie_puji_pick`
 *        （SKILL_PICK_CARD，候选限定黑色手牌）→ 弃一张、摸一张；
 *     ② `huatuo_jie_puji_show`（SKILL_ACTIVATE_CONFIRM，目标角色）：展示手牌，若全为红色，普济主人摸一张。
 *   - 「展示所有手牌」把展示的牌写入 `revealedCardIds`（引擎公开明置通道，界面与 AI 均可见）。
 *   - 重铸按「弃一张 + 摸一张」实现（与引擎其它重铸同口径）。
 */
import { Card, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { pendingCtx } from '../pending-context'

export const HUATUO_JIE_PUJI = 'huatuo_jie_puji'

interface HuatuoJieDeps {
    askPickCard: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        opts: { count?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown> },
    ) => void
    drawForGeneral: (state: GameState, general: GeneralInstance, count: number) => Card[]
}

const deps: HuatuoJieDeps = {
    askPickCard: () => undefined,
    drawForGeneral: () => [],
}

export function initHuatuoJieSkills(d: Partial<HuatuoJieDeps>): void {
    Object.assign(deps, d)
}

const isBlack = (c: Card): boolean => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
const isRed = (c: Card): boolean => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND

function drawCards(state: GameState, general: GeneralInstance, n: number): number {
    const got = deps.drawForGeneral(state, general, n)
    general.hand.push(...got)
    return got.length
}

/** 第二步：请目标角色选择是否展示所有手牌 */
function askShowHands(state: GameState, target: GeneralInstance, ownerIndex: number): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: `${HUATUO_JIE_PUJI}_show`,
            skillName: '普济',
            description: '是否展示所有手牌？（若均为红色，普济的主人摸一张牌）',
            options: [
                { action: 'show', label: '展示所有手牌' },
                { action: 'decline', label: '不展示' },
            ],
            huatuo_jie_puji_ownerIndex: ownerIndex,
        },
    })
}

/**
 * 使用【桃】（含【急救】当【桃】）救活一名其他角色后调用。
 * 调用方需保证 `healer !== healed`。
 */
export function maybeHuatuoJiePuji(
    state: GameState,
    healer: GeneralInstance,
    healed: GeneralInstance,
): void {
    if (!hasSkill(healer, HUATUO_JIE_PUJI)) return
    if (healer === healed) return
    if (!healed.alive && healed.hp <= 0) return
    const blackIds = healed.hand.filter(isBlack).map((c) => c.id)
    if (blackIds.length === 0) {
        // 没有黑色牌可重铸：直接进入「是否展示」这一步
        addLog(state, `【${getGeneralName(healer)}】【普济】：【${getGeneralName(healed)}】没有黑色牌可重铸`)
        askShowHands(state, healed, indexOfGeneral(state, healer))
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, healed),
        context: {
            skillId: `${HUATUO_JIE_PUJI}_recast`,
            skillName: '普济',
            description: '是否重铸一张黑色牌？（弃一张黑色牌，摸一张牌）',
            options: [
                { action: 'recast', label: '重铸一张黑色牌' },
                { action: 'decline', label: '不重铸' },
            ],
            huatuo_jie_puji_ownerIndex: indexOfGeneral(state, healer),
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${HUATUO_JIE_PUJI}_recast`, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    const ownerIndex = Number(pendingCtx(pending).huatuo_jie_puji_ownerIndex ?? -1)
    const blackIds = general.hand.filter(isBlack).map((c) => c.id)
    if (action !== 'recast' || blackIds.length === 0) {
        askShowHands(state, general, ownerIndex)
        return
    }
    deps.askPickCard(state, general, `${HUATUO_JIE_PUJI}_pick`, '普济', '选择一张黑色牌重铸（弃置后摸一张牌）', {
        count: 1,
        mode: 'discard',
        candidateCardIds: blackIds,
        extra: { huatuo_jie_puji_ownerIndex: ownerIndex },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${HUATUO_JIE_PUJI}_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    const ctx = pendingCtx(pending)
    const want = Number(ctx.count ?? 1)
    if (ids.length !== want) return { error: `请选择 ${want} 张牌` }
    const picked: Card[] = []
    for (const id of ids) {
        const idx = general.hand.findIndex((c) => c.id === id)
        if (idx === -1) return { error: '手牌中没有这张牌' }
        const card = general.hand[idx]
        if (!isBlack(card)) return { error: '【普济】只能重铸黑色牌' }
        picked.push(card)
    }
    state.pendingResponseQueue.shift()
    for (const card of picked) {
        const idx = general.hand.findIndex((c) => c.id === card.id)
        if (idx === -1) continue
        general.hand.splice(idx, 1)
        enterDiscardPile(state, card)
    }
    const got = drawCards(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【普济】重铸${picked.length}张黑色牌，摸${got}张牌`)
    const ownerIndex = Number(ctx.huatuo_jie_puji_ownerIndex ?? -1)
    askShowHands(state, general, ownerIndex)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${HUATUO_JIE_PUJI}_show`, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'show') {
        addLog(state, `【${getGeneralName(general)}】【普济】选择不展示手牌`)
        return
    }
    const ctxOwner = Number(pendingCtx(pending).huatuo_jie_puji_ownerIndex ?? -1)
    const owner = state.generals[ctxOwner]?.alive
        ? state.generals[ctxOwner]
        : state.generals.find((g) => g.alive && hasSkill(g, HUATUO_JIE_PUJI))
    const allRed = general.hand.every(isRed)
    // 展示即公开：写入 revealedCardIds，界面与 AI 都能看到这些手牌
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), ...general.hand.map((c) => c.id)])]
    addLog(state, `【${getGeneralName(general)}】【普济】展示所有手牌（${general.hand.length} 张），${allRed ? '均为红色' : '并非全红'}`)
    if (allRed && owner) {
        const got = drawCards(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【普济】摸${got}张牌`)
    }
}) as ResponseHandler)
