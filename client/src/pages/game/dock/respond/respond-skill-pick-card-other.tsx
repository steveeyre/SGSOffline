import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondSkillPickCardOtherBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId !== 'fazheng_xuanhuo_gain' && pendingCtx(dock.pendingResponse).skillId !== 'xizhicai_mou_jinjin_pick' && pendingCtx(dock.pendingResponse).skillId !== 'zhangsong_qiangshi' && pendingCtx(dock.pendingResponse).skillId !== 'zhangliao_mou_dengfeng_pick' && pendingCtx(dock.pendingResponse).skillId !== 'machao_mou_tieqi_gain' && pendingCtx(dock.pendingResponse).skillId !== 'zhujun_shan_fendi_pick' && !['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(dock.pendingResponse).skillId ?? ''))) return null
    const pctx = pendingCtx(dock.pendingResponse)
    const need = Math.max(1, pctx?.count ?? 1)
    const minNeed = Math.max(1, Math.min(need, Number(pctx?.minCount ?? 1)))
    const candidates: string[] = pctx?.candidateCardIds ?? []
    const picker = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
    const equipSlots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
    const equipChoices = pctx?.allowEquip
    ? equipSlots.map(slot => ({ slot, card: picker?.equip?.[slot] })).filter(e => !!e.card)
    : []
    const equipPickedIds = equipChoices
    .filter(e => dock.selectedEquipSlots.includes(e.slot))
    .map(e => e.card!.id)
    // ── 候选牌不在自己身上时（观看手牌 / 从队友手牌里挑）────────────────
    // 这类询问的候选是**别人**的牌：手牌区里点不到，引擎也不会替玩家挑，
    // 于是界面只剩一句“选择一张牌”却无牌可选。这里按归属把候选列成按钮。
    // 归属先看全桌手牌/装备区（同阵营手牌本来就公开），看不到的再用询问随带下来的
    // watchHandCards（观看手牌类效果把被观看的几张一并下发）。
    const responderIdx = dock.pendingResponse.targetGeneralIndex
    const me = dock.gameState.generals[responderIdx]
    const ownIds = new Set<string>([
        ...(me?.hand ?? []).map((c: Card) => c.id),
        ...Object.values(me?.equip ?? {}).filter((c): c is Card => !!c).map((c) => c.id),
    ])
    const ownerOf = new Map<string, { card: Card; ownerIdx: number; area: 'hand' | 'equip' }>()
    dock.gameState.generals.forEach((g, i) => {
        for (const c of g.hand ?? []) if (!ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: i, area: 'hand' })
        for (const c of Object.values(g.equip ?? {})) {
            if (c && !ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: i, area: 'equip' })
        }
    })
    const watchOwnerIdx = pctx?.watchHandOwnerIndex
    for (const c of pctx?.watchHandCards ?? []) {
        if (!ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: watchOwnerIdx ?? responderIdx, area: 'hand' })
    }
    const foreignGroups = new Map<number, { card: Card; area: 'hand' | 'equip' }[]>()
    for (const id of candidates) {
        if (ownIds.has(id)) continue
        const hit = ownerOf.get(id)
        if (!hit) continue
        const list = foreignGroups.get(hit.ownerIdx) ?? []
        list.push({ card: hit.card, area: hit.area })
        foreignGroups.set(hit.ownerIdx, list)
    }
    const toggleForeign = (id: string) => {
        const current = dock.selectedCardIds
        if (current.includes(id)) {
            dock.setSelection({ selectedCardIds: current.filter((x) => x !== id) })
            return
        }
        if (current.length >= need) {
            dock.setSelection({ selectedCardIds: [...current, id].slice(-need) })
            return
        }
        dock.setSelection({ selectedCardIds: [...current, id] })
    }
    const picked = [
    ...(candidates.length > 0
        ? dock.selectedCardIds.filter((id: string) => candidates.includes(id))
        : dock.selectedCardIds),
    ...equipPickedIds,
    ]
    const countOk = pctx?.exactCount
    ? picked.length === need
    : picked.length >= minNeed && picked.length <= need
    return (
    <>
        <span className="skill-confirm-label">
            {pctx?.skillName}：{pctx?.description ?? '选择一张牌'}
            {(pctx?.exactCount || minNeed > 1)
                ? `（${pctx?.exactCount ? `需选 ${need} 张` : `至少 ${minNeed} 张，至多 ${need} 张`}，已选 ${picked.length}）`
                : (need > 1
                    ? `（至多 ${need} 张，已选 ${picked.length}）`
                    : (candidates.length > 0 && !pctx?.allowEquip ? '（点击手牌后确认）' : '（点击手牌或装备后确认）'))}
        </span>
        {[...foreignGroups.entries()].map(([ownerIdx, ownerCards]) => {
            const owner = dock.gameState.generals[ownerIdx]
            const ownerName = owner
                ? (GENERAL_NAMES[owner.generalId] ?? owner.generalId)
                : (watchOwnerIdx !== undefined ? '对方' : '该角色')
            const onlyHand = ownerCards.every((e) => e.area === 'hand')
            return (
                <div key={`foreign-${ownerIdx}`} className="skill-watch-hand-row">
                    <span className="skill-confirm-label">【{ownerName}】的{onlyHand ? '手牌' : '牌'}：</span>
                    {ownerCards.map(({ card }) => (
                        <button key={card.id}
                            className={`btn ${dock.selectedCardIds.includes(card.id) ? 'btn-skill' : 'btn-secondary'}`}
                            style={{ margin: '2px', fontSize: '12px' }}
                            onClick={() => toggleForeign(card.id)}>
                            {suitSymbol(card.suit)}{valueName(card.value)}{cardNameOf(card.name)}
                        </button>
                    ))}
                </div>
            )
        })}
        {equipChoices.map(({ slot, card }) => (
            <button key={slot}
                className={`btn ${dock.selectedEquipSlots.includes(slot) ? 'btn-skill' : 'btn-secondary'}`}
                onClick={() => dock.setSelectedEquipSlots(prev =>
                    prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot])}>
                装备：{cardNameOf(card!.name)}
            </button>
        ))}
        <button className="btn btn-skill" disabled={!countOk}
            onClick={() => {
                dock.handleRespond(undefined, { cardIds: picked.slice(0, need) })
                dock.setSelectedEquipSlots([])
            }}>确认</button>
        {/* 刺【杀】的弃牌、放逐的「弃X张」是牌面写死的代价（不是「可以」），没有放弃分支 */}
        {pctx?.skillId !== 'stab_discard' && !pctx?.mandatory && (
            <button className="btn"
                onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
        )}
    </>
    )
}
