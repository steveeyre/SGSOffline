import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'
import { WatchHandGroup } from '../watch-hand-panel'
const EQUIP_SLOT_LABEL: Record<'weapon' | 'armor' | 'plus_horse' | 'minus_horse', string> = {
    weapon: '武器', armor: '防具', plus_horse: '+1马', minus_horse: '-1马',
}
/** 观看手牌 / 从别人手牌或装备里挑牌：候选牌铺在中央牌面面板里，底栏只留确认与放弃 */
export function RespondSkillPickCardOtherBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId !== 'pindian' && pendingCtx(dock.pendingResponse).skillId !== 'fazheng_xuanhuo_gain' && pendingCtx(dock.pendingResponse).skillId !== 'xizhicai_mou_jinjin_pick' && pendingCtx(dock.pendingResponse).skillId !== 'zhangsong_qiangshi' && pendingCtx(dock.pendingResponse).skillId !== 'zhangliao_mou_dengfeng_pick' && pendingCtx(dock.pendingResponse).skillId !== 'machao_mou_tieqi_gain' && pendingCtx(dock.pendingResponse).skillId !== 'zhujun_shan_fendi_pick' && pendingCtx(dock.pendingResponse).skillId !== 'zhaoyun_shen_longhun_discard' && !['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(dock.pendingResponse).skillId ?? ''))) return null
    const pctx = pendingCtx(dock.pendingResponse)
    const need = Math.max(1, pctx?.count ?? 1)
    // 「任意张手牌」询问会显式下发 minCount: 0（未下发时默认至少 1 张）
    const minNeed = pctx?.exactCount ? need : Math.min(need, Math.max(0, Number(pctx?.minCount ?? 1)))
    const candidates: string[] = pctx?.candidateCardIds ?? []
    const picker = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
    const equipSlots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
    const rawCandidates: string[] = pctx?.candidateCardIds ?? []
    const equipChoices = pctx?.allowEquip
    ? equipSlots.map(slot => ({ slot, card: picker?.equip?.[slot] }))
        .filter(e => !!e.card && (rawCandidates.length === 0 || rawCandidates.includes(e.card!.id)))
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
    const ownerOf = new Map<string, { card: Card; ownerIdx: number; area: 'hand' | 'equip' | 'judge' | 'xumou' | 'discard' }>()
    dock.gameState.generals.forEach((g, i) => {
        for (const c of g.hand ?? []) if (!ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: i, area: 'hand' })
        for (const c of Object.values(g.equip ?? {})) {
            if (c && !ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: i, area: 'equip' })
        }
        for (const c of g.judgeZone ?? []) {
            if (c && !ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: i, area: 'judge' })
        }
        for (const c of ((g as { xumouCards?: Card[] }).xumouCards ?? [])) {
            if (c && !ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: i, area: 'xumou' })
        }
    })
    const watchOwnerIdx = pctx?.watchHandOwnerIndex
    const watchedCards: Card[] = pctx?.watchHandCards ?? []
    for (const c of watchedCards) {
        if (!ownerOf.has(c.id)) ownerOf.set(c.id, { card: c, ownerIdx: watchOwnerIdx ?? responderIdx, area: 'hand' })
    }
    const watchedOnly = watchedCards.filter((c) => !candidates.includes(c.id) && !ownIds.has(c.id))
    const watchedOwner = watchOwnerIdx !== undefined ? dock.gameState.generals[watchOwnerIdx] : undefined
    const watchedOwnerName = watchedOwner
        ? (GENERAL_NAMES[watchedOwner.generalId] ?? watchedOwner.generalId)
        : '对方'
    const foreignGroups = new Map<number, { card: Card; area: 'hand' | 'equip' | 'judge' | 'xumou' | 'discard' }[]>()
    for (const id of candidates) {
        if (ownIds.has(id)) continue
        const hit = ownerOf.get(id)
        if (!hit) continue
        const list = foreignGroups.get(hit.ownerIdx) ?? []
        list.push({ card: hit.card, area: hit.area })
        foreignGroups.set(hit.ownerIdx, list)
    }
    const discardChoices = (dock.discardPile ?? []).filter((c: Card) =>
    candidates.includes(c.id) && !ownIds.has(c.id) && !ownerOf.has(c.id))
    const hasPickPanel = foreignGroups.size > 0 || equipChoices.length > 0 || watchedOnly.length > 0 || discardChoices.length > 0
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
                : (minNeed === 0
                    ? `（可不选，至多 ${need} 张，已选 ${picked.length}）`
                    : need > 1
                        ? `（至多 ${need} 张，已选 ${picked.length}）`
                        : (candidates.length > 0 && !pctx?.allowEquip ? '（点击手牌后确认）' : '（点击手牌或装备后确认）'))}
        </span>
        {hasPickPanel && (
        <CardPickPanel
            title={foreignGroups.size === 0 && equipChoices.length === 0
                ? `${pctx?.skillName ?? '技能'}：观看【${watchedOwnerName}】的手牌`
                : `${pctx?.skillName ?? '选牌'}：选择${need > 1 ? ` ${need} 张` : '一张'}牌`}
            hint={`已选 ${picked.length}${need > 1 ? ` / ${need}` : ''}`}
        >
        <WatchHandGroup cards={watchedOnly}
            label={`${pctx?.skillName ?? '技能'}：观看【${watchedOwnerName}】的手牌`} />
        {[...foreignGroups.entries()].map(([ownerIdx, ownerCards]) => {
            const owner = dock.gameState.generals[ownerIdx]
            const sourceLabel = pctx?.guojia_sp_xianmou_source_label
                ?? (watchOwnerIdx !== undefined ? '对方' : '该角色')
            const ownerName = owner
                ? (GENERAL_NAMES[owner.generalId] ?? owner.generalId)
                : sourceLabel
            return ownerCards.map(({ card, area }) => (
                <CardPickFace key={card.id} card={card}
                    tag={`${ownerName}·${area === 'hand' ? '手牌' : area === 'equip' ? '装备' : area === 'xumou' ? '蓄谋区' : '判定区'}`}
                    selected={dock.selectedCardIds.includes(card.id)}
                    onClick={() => toggleForeign(card.id)} />
            ))
        })}
        {discardChoices.map((card: Card) => (
            <CardPickFace key={card.id} card={card}
                tag="弃牌堆"
                selected={dock.selectedCardIds.includes(card.id)}
                onClick={() => toggleForeign(card.id)} />
        ))}
        {equipChoices.map(({ slot, card }) => (
            <CardPickFace key={slot} card={card!}
                tag={`你的${EQUIP_SLOT_LABEL[slot]}`}
                selected={dock.selectedEquipSlots.includes(slot)}
                onClick={() => dock.setSelectedEquipSlots(prev =>
                    prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot])} />
        ))}
        </CardPickPanel>
        )}
        <button className="btn btn-skill" disabled={!countOk}
            onClick={() => {
                dock.handleRespond(undefined, { cardIds: picked.slice(0, need) })
                dock.setSelectedEquipSlots([])
            }}>确认</button>
        {/* 刺【杀】的弃牌、放逐的「弃X张」是牌面写死的代价（不是「可以」），没有放弃分支 */}
        {pctx?.skillId !== 'stab_discard' && contextCanDecline(pctx) && (
            <button className="btn"
                onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
        )}
    </>
    )
}
