/**
 * 无懈可击面板：一个锦囊被指向时，问己方谁出无懈（或技能转化的「视为无懈」）。
 *
 * 从 `GamePage` 整块搬来（原 230 行内联 IIFE + 一个只被它读写的 `useState`：承启选牌）。
 * 这一块的特殊之处是**规则判断与按钮渲染混在一起**：谁持有无懈、谁能转化（看破/龙魂）、
 * 谁能用技能顶上（穷途/承启/盟谟/据守）、谁又不能使用无懈（侻失），都在 JSX 之前算。
 * 搬出来后这些判断留在组件内（只服务这一块），页面只负责「窗口开着就渲染」。
 */
import { useState } from 'react'
import { CardSuit, TrickCardName, type Card, type Faction, type GeneralClientView, type NegateWindowClientView } from 'sgsoffline-shared'
import { getGeneralById } from '../../../engine/generals'
import { cardNameLength } from '../../../engine/card-name-length'
import { cardNameOf, suitSymbol, valueName } from '../../../engine/card-utils'
import { negateAlertText } from '../../../engine/negate-alert'
import { GENERAL_NAMES } from '../display-parts'
import { generalHasSkill, generalIdHasSkill } from '../../../engine/skill-state'
import { CardPickFace, CardPickPanel } from './card-pick-panel'

/** 一次无懈响应：只出牌、或带技能 id（含可选目标/代价牌） */
export type NegateRespondPayload = {
    generalIndex: number
    cardId?: string
    skillId?: string
    cardIds?: string[]
    targetIndex?: number
}

export type NegatePanelProps = {
    window: NegateWindowClientView
    generals: GeneralClientView[]
    myFaction: Faction | null
    onRespond: (payload: NegateRespondPayload) => void
}

/** 承启正在为哪名武将挑代价牌（`ids` 为已选手牌） */
type ChengqiPick = { idx: number; ids: string[] }

/** 盟谟正在为哪名武将、与谁换牌挑弃牌（`ids` 为已选手牌） */
type MengmoPick = { idx: number; targetIndex: number; ids: string[] }

export function NegatePanel({ window: nw, generals, myFaction, onRespond }: NegatePanelProps) {
    const [chengqiPick, setChengqiPick] = useState<ChengqiPick | null>(null)
    const [lunshiPick, setLunshiPick] = useState<number | null>(null)
    const [longhunPick, setLonghunPick] = useState<ChengqiPick | null>(null)
    const [mengmoPick, setMengmoPick] = useState<MengmoPick | null>(null)
    const trickName = cardNameOf(nw.trickCardName)
    // 反制链编号：窗口里已经打出的无懈次数（0 = 首次询问，1 = 第一次反制……）
    const negateChain = nw.negateCount ?? 0

    const hasSkillOf = (g: GeneralClientView, id: string): boolean => generalHasSkill(g, id)

    /** 用「视为无懈」的技能把某张手牌转成无懈（看破黑牌 / 龙魂♠） */
    const convertCardsOf = (g: GeneralClientView): { card: Card; label: string }[] => {
        const out: { card: Card; label: string }[] = []
        for (const c of g.hand ?? []) {
            if (c.name === TrickCardName.NEGATE) continue
            if (hasSkillOf(g, 'wolong_kanpo') && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)) {
                out.push({ card: c, label: '看破' })
            } else if (hasSkillOf(g, 'zhaoyun_shen_longhun') && c.suit === CardSuit.SPADE) {
                out.push({ card: c, label: '龙魂' })
            }
        }
        return out
    }

    /** 穷途（闪张郃）：群势力、本回合未发动时可不打实体牌，视为使用【无懈可击】 */
    const canQiongtu = (g: GeneralClientView): boolean =>
        g.kingdom === 'qun' && !g.qiongtuUsed
        && generalIdHasSkill(g.generalId, 'zhanghe_shan_qiongtu')

    /** 承启（族钟繇）：至少两张手牌、字数之和能凑到【无懈可击】的 4 字 */
    const canChengqi = (g: GeneralClientView): boolean =>
        hasSkillOf(g, 'zhongyao_zu_chengqi') && (g.hand ?? []).length >= 2
        && (g.hand ?? [])
            .map((c) => cardNameLength(c))
            .sort((a, b) => b - a)
            .slice(0, 2)
            .reduce((sum, n) => sum + n, 0) >= 4

    /** 论世（SP郭嘉）：普通锦囊对除使用者以外的目标生效时，黑红手牌数相等即可将一张手牌当不可响应无懈 */
    const canLunshi = (g: GeneralClientView): boolean => {
        if (!nw.lunshiEligible || !hasSkillOf(g, 'guojia_sp_lunshi') || hasSkillOf(g, 'pengyang_tuishi')) return false
        const hand = g.hand ?? []
        if (hand.length === 0) return false
        const black = hand.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB).length
        const red = hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        return black === red
    }

    /**
     * 盟谟（SP鲁肃）：把手牌弃至与一名其他角色等量，视为【无懈可击】并与其换区。
     * 目标是「手牌数不多于你」的其他存活角色，所以这里要连目标一起给出来。
     */
    const mengmoPartners = (g: GeneralClientView, idx: number): number[] => {
        if (!hasSkillOf(g, 'lusu_sp_mengmo')) return []
        const myHand = (g.hand ?? []).length
        return generals
            .map((o, j) => (o.alive && j !== idx && (o.hand ?? []).length <= myHand ? j : -1))
            .filter((j) => j >= 0)
    }

    const myNegateGenerals = generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) =>
            g.faction === myFaction
            && g.alive
            // 侻失（彭羕）：你不能使用【无懈可击】
            && !hasSkillOf(g, 'pengyang_tuishi')
            && ((g.hand ?? []).some((c) => c.name === TrickCardName.NEGATE)
                || convertCardsOf(g).length > 0 || canQiongtu(g) || canChengqi(g)
                || canLunshi(g)
                || mengmoPartners(g, idx).length > 0
                || (hasSkillOf(g, 'caoren_mou_jushou')
                    && Object.values(g.equip ?? {}).some(Boolean)))
        )

    return (
        <div className={`negate-window-panel ${nw.isCurrentlyNegated ? 'negate-critical' : ''}`}>
            <div className="negate-header">
                {`【${trickName}】→ ${nw.trickTargetName}${nw.isCurrentlyNegated ? '（已被无懈）' : ''}`}
            </div>
            <div className={`negate-chain ${negateChain > 0 ? 'negate-chain-deep' : ''}`}>
                <span className="negate-chain-text">
                    {negateChain === 0 ? '无懈询问' : `无懈链 · 第 ${negateChain + 1} 次询问`}
                </span>
                <span className="negate-chain-dots" aria-hidden="true">
                    {Array.from({ length: negateChain + 1 }).map((_, i) => (
                        <span key={i} className={`negate-chain-dot ${i === negateChain ? 'current' : 'passed'}`} />
                    ))}
                </span>
            </div>
            {nw.isCurrentlyNegated && myNegateGenerals.length > 0 && (
                <div className="negate-alert">
                    {negateAlertText(
                        nw,
                        generals.map((g) => ({
                            generalId: g.generalId,
                            faction: g.faction,
                            name: GENERAL_NAMES[g.generalId] ?? g.generalId,
                        })),
                        myFaction,
                    )}
                </div>
            )}
            <div className="negate-sub">
                {nw.isCurrentlyNegated ? '是否反制无懈？' : '是否使用无懈可击？'}
            </div>
            {!nw.anyoneHasNegate && (
                <div className="negate-countdown">无人持有无懈可击，自动结算…</div>
            )}
            {myNegateGenerals.length > 0 && (
                <div className="negate-actions">
                    {myNegateGenerals.map(({ g, idx }) => {
                        const name = GENERAL_NAMES[g.generalId] ?? g.generalId
                        const negateCards = [
                            ...(g.hand ?? []).filter((c) => c.name === TrickCardName.NEGATE)
                                .map((card) => ({ card, label: '无懈' })),
                            ...convertCardsOf(g),
                        ]
                        // 承启：代价牌由玩家自己选（至少两张、字数和 ≥ 4），确认后才发出响应
                        const chengqiPickedIds = chengqiPick?.idx === idx
                            ? (g.hand ?? []).filter((c) => chengqiPick.ids.includes(c.id)).map((c) => c.id)
                            : []
                        const chengqiSum = (g.hand ?? [])
                            .filter((c) => chengqiPickedIds.includes(c.id))
                            .reduce((sum, c) => sum + cardNameLength(c), 0)
                        const chengqiButton = canChengqi(g) ? (
                            chengqiPick?.idx === idx ? (
                                <div key={`${idx}-chengqi-pick`} className="negate-chengqi-pick">
                                    <div className="negate-chengqi-hint">
                                        选至少两张手牌当【无懈可击】（字数和需 ≥ 4）
                                    </div>
                                    <CardPickPanel
                                        title={`${name}·承启：选择至少两张手牌当【无懈可击】`}
                                        hint={`已选 ${chengqiPickedIds.length} 张，字数和 ${chengqiSum}${chengqiSum === 4 ? '（等于 4，可触发承启摸牌）' : '（需 ≥ 4）'}`}>
                                        {(g.hand ?? []).map((c) => {
                                            const picked = chengqiPickedIds.includes(c.id)
                                            return (
                                                <CardPickFace key={c.id} card={c}
                                                    tag={`${cardNameLength(c)} 字`}
                                                    selected={picked}
                                                    onClick={() => setChengqiPick({
                                                        idx,
                                                        ids: picked
                                                            ? chengqiPick.ids.filter((id) => id !== c.id)
                                                            : [...chengqiPick.ids, c.id],
                                                    })} />
                                            )
                                        })}
                                    </CardPickPanel>
                                    <button className="btn btn-primary"
                                        disabled={chengqiPickedIds.length < 2 || chengqiSum < 4}
                                        onClick={() => {
                                            onRespond({
                                                generalIndex: idx,
                                                skillId: 'zhongyao_zu_chengqi',
                                                cardIds: chengqiPickedIds,
                                            })
                                            setChengqiPick(null)
                                        }}>
                                        确认承启
                                    </button>
                                    <button className="btn btn-secondary"
                                        onClick={() => setChengqiPick(null)}>取消</button>
                                </div>
                            ) : (
                                <button key={`${idx}-chengqi`} className="btn btn-skill"
                                    onClick={() => setChengqiPick({ idx, ids: [] })}>
                                    {name} - 承启（选牌当无懈）
                                </button>
                            )
                        ) : null
                        const lunshiButton = canLunshi(g) ? (
                            lunshiPick === idx ? (
                                <div key={`${idx}-lunshi-pick`} className="negate-chengqi-pick">
                                    <div className="negate-chengqi-hint">
                                        选择一张手牌当不能被响应的【无懈可击】（黑色手牌数 = 红色手牌数）
                                    </div>
                                    <CardPickPanel
                                        title={`${name}·论世：选择一张手牌当不可响应的【无懈可击】`}
                                        hint={`己方 ${name} 手牌`}>
                                        {(g.hand ?? []).map((c) => (
                                            <CardPickFace key={c.id} card={c}
                                                tag={`${suitSymbol(c.suit)}${valueName(c.value)} ${cardNameOf(c.name)}`}
                                                selected={false}
                                                onClick={() => {
                                                    onRespond({
                                                        generalIndex: idx,
                                                        skillId: 'guojia_sp_lunshi',
                                                        cardId: c.id,
                                                    })
                                                    setLunshiPick(null)
                                                }} />
                                        ))}
                                    </CardPickPanel>
                                    <button className="btn btn-secondary"
                                        onClick={() => setLunshiPick(null)}>取消</button>
                                </div>
                            ) : (
                                <button key={`${idx}-lunshi`} className="btn btn-skill"
                                    onClick={() => setLunshiPick(idx)}>
                                    {name} - 论世（手牌当不可响应无懈）
                                </button>
                            )
                        ) : null
                        const longhunSpades = hasSkillOf(g, 'zhaoyun_shen_longhun')
                            ? (g.hand ?? []).filter((c) => c.suit === CardSuit.SPADE && c.name !== TrickCardName.NEGATE)
                            : []
                        const longhunPickedIds = longhunPick?.idx === idx
                            ? longhunSpades.filter((c) => longhunPick.ids.includes(c.id)).map((c) => c.id)
                            : []
                        const longhunPairButton = longhunSpades.length >= 2 ? (
                            longhunPick?.idx === idx ? (
                                <div key={`${idx}-longhun-pick`} className="negate-chengqi-pick">
                                    <div className="negate-chengqi-hint">
                                        选2张♠手牌当【无懈可击】打出，并弃置当前回合角色一张牌（龙魂）
                                    </div>
                                    <CardPickPanel
                                        title={`${name}·龙魂：选择2张♠手牌当【无懈可击】`}
                                        hint={`已选 ${longhunPickedIds.length} / 2 张`}>
                                        {longhunSpades.map((c) => {
                                            const picked = longhunPickedIds.includes(c.id)
                                            return (
                                                <CardPickFace key={c.id} card={c}
                                                    tag={`${suitSymbol(c.suit)}${valueName(c.value)} ${cardNameOf(c.name)}`}
                                                    selected={picked}
                                                    onClick={() => setLonghunPick({
                                                        idx,
                                                        ids: picked
                                                            ? longhunPick.ids.filter((id) => id !== c.id)
                                                            : [...longhunPick.ids, c.id],
                                                    })} />
                                            )
                                        })}
                                    </CardPickPanel>
                                    <button className="btn btn-primary"
                                        disabled={longhunPickedIds.length !== 2}
                                        onClick={() => {
                                            onRespond({ generalIndex: idx, cardIds: longhunPickedIds })
                                            setLonghunPick(null)
                                        }}>
                                        确认龙魂
                                    </button>
                                    <button className="btn btn-secondary"
                                        onClick={() => setLonghunPick(null)}>取消</button>
                                </div>
                            ) : (
                                <button key={`${idx}-longhun`} className="btn btn-skill"
                                    onClick={() => setLonghunPick({ idx, ids: [] })}>
                                    {name} - 龙魂（选2张♠当无懈）
                                </button>
                            )
                        ) : null
                        const jushouEquips = hasSkillOf(g, 'caoren_mou_jushou')
                            ? Object.values(g.equip ?? {}).filter(Boolean) as Card[]
                            : []
                        const jushouButtons = jushouEquips.map((card) => (
                            <button key={`${idx}-jushou-${card.id}`} className="btn btn-skill"
                                onClick={() => onRespond({
                                    generalIndex: idx,
                                    skillId: 'caoren_mou_jushou',
                                    cardId: card.id,
                                })}>
                                {name} - 据守（{cardNameOf(card.name)}当无懈）
                            </button>
                        ))
                        const qiongtuButton = canQiongtu(g) ? (
                            <button key={`${idx}-qiongtu`} className="btn btn-skill"
                                onClick={() => onRespond({
                                    generalIndex: idx,
                                    skillId: 'zhanghe_shan_qiongtu',
                                })}>
                                {name} - 穷途（视为无懈并摸一张）
                            </button>
                        ) : null
                        const mengmoActive = mengmoPick?.idx === idx ? mengmoPick : null
                        const mengmoTarget = mengmoActive ? generals[mengmoActive.targetIndex] : undefined
                        const mengmoExcess = mengmoActive && mengmoTarget
                            ? (g.hand ?? []).length - (mengmoTarget.hand ?? []).length
                            : 0
                        const mengmoPickedIds = mengmoActive
                            ? (g.hand ?? []).filter((c) => mengmoActive.ids.includes(c.id)).map((c) => c.id)
                            : []
                        const mengmoPickPanel = mengmoActive && mengmoTarget ? (() => {
                            const partnerName = GENERAL_NAMES[mengmoTarget.generalId] ?? mengmoTarget.generalId
                            return (
                                <div key={`${idx}-mengmo-pick`} className="negate-chengqi-pick">
                                    <div className="negate-chengqi-hint">
                                        盟谟：与{partnerName}交换手牌、装备区与判定区，需弃置 {mengmoExcess} 张手牌（已选 {mengmoPickedIds.length}/{mengmoExcess}）
                                    </div>
                                    <CardPickPanel
                                        title={`${name}·盟谟：选择弃置的 ${mengmoExcess} 张手牌`}
                                        hint={`与${partnerName}手牌等量后视为使用【无懈可击】并交换区域内牌（手牌、装备区、判定区）`}>
                                        {(g.hand ?? []).map((c) => {
                                            const picked = mengmoPickedIds.includes(c.id)
                                            return (
                                                <CardPickFace key={c.id} card={c}
                                                    tag={`${suitSymbol(c.suit)}${valueName(c.value)} ${cardNameOf(c.name)}`}
                                                    selected={picked}
                                                    onClick={() => {
                                                        const cur = mengmoActive.ids
                                                        if (picked) {
                                                            setMengmoPick({ ...mengmoActive, ids: cur.filter((id) => id !== c.id) })
                                                        } else if (cur.length < mengmoExcess) {
                                                            setMengmoPick({ ...mengmoActive, ids: [...cur, c.id] })
                                                        }
                                                    }} />
                                            )
                                        })}
                                    </CardPickPanel>
                                    <button className="btn btn-primary"
                                        disabled={mengmoPickedIds.length !== mengmoExcess}
                                        onClick={() => {
                                            onRespond({
                                                generalIndex: idx,
                                                skillId: 'lusu_sp_mengmo',
                                                targetIndex: mengmoActive.targetIndex,
                                                cardIds: mengmoPickedIds,
                                            })
                                            setMengmoPick(null)
                                        }}>
                                        确认盟谟
                                    </button>
                                    <button className="btn btn-secondary"
                                        onClick={() => setMengmoPick(null)}>取消</button>
                                </div>
                            )
                        })() : null
                        const mengmoButtons = mengmoPartners(g, idx).map((partnerIdx) => {
                            const partner = generals[partnerIdx]
                            const partnerName = GENERAL_NAMES[partner.generalId] ?? partner.generalId
                            const excess = (g.hand ?? []).length - (partner.hand ?? []).length
                            return (
                                <button key={`${idx}-mengmo-${partnerIdx}`} className="btn btn-skill"
                                    onClick={() => {
                                        if (excess > 0) {
                                            setMengmoPick({ idx, targetIndex: partnerIdx, ids: [] })
                                        } else {
                                            onRespond({
                                                generalIndex: idx,
                                                skillId: 'lusu_sp_mengmo',
                                                targetIndex: partnerIdx,
                                                cardIds: [],
                                            })
                                        }
                                    }}>
                                    {name} - 盟谟（与{partnerName}换手牌与装备{excess > 0 ? `，需弃${excess}张` : ''}）
                                </button>
                            )
                        })
                        const mengmoControls = mengmoPickPanel ? [mengmoPickPanel] : mengmoButtons
                        if (negateCards.length === 1) {
                            return [
                                qiongtuButton,
                                chengqiButton,
                                longhunPairButton,
                                lunshiButton,
                                ...mengmoControls,
                                ...jushouButtons,
                                <button key={idx} className="btn btn-skill"
                                    onClick={() => onRespond({
                                        cardId: negateCards[0].card.id,
                                        generalIndex: idx,
                                    })}>
                                    {name} - 使用无懈可击
                                </button>,
                            ]
                        }
                        // 多张无懈可击：显示每张牌
                        return [
                            qiongtuButton,
                            chengqiButton,
                            longhunPairButton,
                            lunshiButton,
                            ...mengmoControls,
                            ...jushouButtons,
                            ...negateCards.map(({ card, label }) => (
                                <button key={card.id} className="btn btn-skill"
                                    onClick={() => onRespond({
                                        cardId: card.id,
                                        generalIndex: idx,
                                    })}>
                                    {name} - {suitSymbol(card.suit)}{valueName(card.value)}{label === '无懈'
                                        ? '无懈'
                                        : `${cardNameOf(card.name)}当无懈（${label}）`}
                                </button>
                            )),
                        ]
                    })}
                    <button className="btn btn-secondary"
                        onClick={() => onRespond({ generalIndex: myNegateGenerals[0].idx })}>
                        全部放弃
                    </button>
                </div>
            )}
            {myNegateGenerals.length === 0 && nw.anyoneHasNegate && (
                <div className="negate-countdown">等待对方决定...</div>
            )}
        </div>
    )
}
