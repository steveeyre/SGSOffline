import { useEffect, useState } from 'react'
import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import type { Card } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { getAttackRange } from '../../../../engine/game-state'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { getSkillDefById } from '../../../../engine/generals'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'
import { AmountStepper } from '../amount-stepper'
import { WatchHandPanel } from '../watch-hand-panel'

type ActivateOption = {
    action: string
    label: string
    desc?: string
    disabled?: boolean
    disabledReason?: string
    amount?: number
}

/**
 * 「获得技能」类选项的悬停原文。
 *
 * 优先用引擎塞进来的 `desc`；没塞的老选项退一步按 action 猜技能 id
 * （评鉴的 action 形如 `pingjian:<访客武将id>:<技能id>`），猜不到就不给 title。
 */
function optionSkillDescOf(opt: { action: string; desc?: string }): string {
    if (opt.desc) return opt.desc
    const raw = opt.action.startsWith('pingjian:')
        ? opt.action.split(':').slice(2).join(':')
        : opt.action
    return getSkillDefById(raw)?.description ?? ''
}
/** 从 GamePage 的 action-dock 搬出（原 2765–3003 行）。 选项不跟随视角（切视角也要能点）；无懈窗口期间该询问会被引擎拒绝，先藏起来避免点空 */
export function RespondSkillActivateConfirmBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    // 称象：玩家手写算式。hooks 必须在任何提前 return 之前调用
    const [cxExpr, setCxExpr] = useState('')
    const [multiPicked, setMultiPicked] = useState<string[]>([])
    const multiPendingKey = dock.pendingResponse
        ? `${dock.pendingResponse.targetGeneralIndex}:${String(pendingCtx(dock.pendingResponse).skillId ?? '')}`
        : ''
    useEffect(() => { setMultiPicked([]) }, [multiPendingKey])
    // 称象没有 options，也不一定要切到响应者视角：显式放行，避免输入框被视角条件藏掉
    const cxExprAsk = pendingCtx(dock.pendingResponse ?? ({} as never)).skillId === 'caochong_shu_chengxiang'
    if (!(dock.myPendingResponse && (dock.isViewingResponding || dock.hasPendingOptions || cxExprAsk)
        && !dock.gameState.negateWindow && dock.pendingResponse?.type === ResponseType.SKILL_ACTIVATE_CONFIRM)) return null
    const actCtx = pendingCtx(dock.pendingResponse!)
    // 方案 A：强制选择窗（无放弃类选项 / 显式 mandatory）不显示「放弃」
    const canDecline = contextCanDecline(actCtx)
    const optTargets = (actCtx.optionTargetCandidates ?? {}) as Record<string, number[]>
    const optCardCounts = (actCtx.optionCardCounts ?? {}) as Record<string, number>
    const hasOptionTargetInputs = Object.keys(optTargets).length > 0
    const hasOptionCardInputs = Object.keys(optCardCounts).length > 0
    const hasOptions = ((actCtx.options as unknown[] | undefined)?.length ?? 0) > 0
    const selectParts = [
        dock.activationTargetSelect || hasOptionTargetInputs ? '目标' : '',
        dock.activationCardSelect || hasOptionCardInputs ? '牌' : '',
    ].filter(Boolean)
    const selectionPrompt = selectParts.length > 0
        ? (hasOptions
            ? `请先选择${selectParts.join('和')}，再点选项发动【${actCtx.skillName ?? ''}】`
            : `请选择${selectParts.join('和')}，再点“发动【${actCtx.skillName ?? ''}】”`)
        : null
    // 无选项的「是否发动」确认：引擎若给了一句效果说明（如闭月『没有手牌，摸两张牌』），
    // 附在问句后面，玩家不用翻技能面板也能判断该不该发动；本身是完整问句的（含“是否”/“？”）不重复
    const descText = typeof actCtx.description === 'string' ? actCtx.description.trim() : ''
    const plainDescHint = descText && !hasOptions && !/是否|[？?]/.test(descText) ? descText : ''
    return (
    <>
    <span className="skill-confirm-label">
        {actCtx.caopi_jie_fangzhu_stage === 'choice'
            || actCtx.simayi_shen_fangzhu_stage === 'choice'
            ? (actCtx.description as string | undefined) ?? '选择一项'
            : actCtx.skillId === 'jiangwei_zhiji_choice'
                ? '【志继】选择：'
                : dock.jianmiePromptOwner
                    ? `【${dock.jianmiePromptOwner}】发动技能【翦灭】`
                    : selectionPrompt ?? (
                        <>
                            {`是否发动【${pendingCtx(dock.pendingResponse!).skillName}】`}
                            {plainDescHint && <span className="skill-confirm-hint">（{plainDescHint}）</span>}
                        </>
                    )}
    </span>
    {(pendingCtx(dock.pendingResponse!).options as { action: string; label: string }[] | undefined)?.length ? (
        (() => {
            const optCtx = pendingCtx(dock.pendingResponse!)
            const allOptions = (optCtx.options as ActivateOption[] | undefined) ?? []
            // 数值型选项（1..N 张/个/点）用“- 数值 +”调节，其余选项（发动/放弃/不发动）仍按按钮呈现
            const watchCards = (optCtx.watchHandCards as Card[] | undefined) ?? []
            const watchOwnerIdx = Number(optCtx.watchHandOwnerIndex ?? -1)
            const watchOwner = watchOwnerIdx >= 0 ? dock.generals[watchOwnerIdx] : undefined
            const watchOwnerName = watchOwner ? (GENERAL_NAMES[watchOwner.generalId] ?? watchOwner.generalId) : '对方'
            const numericOptions = allOptions.filter((o): o is ActivateOption & { amount: number } =>
                typeof o.amount === 'number')
            const plainOptions = allOptions.filter(o => typeof o.amount !== 'number')
            const submitOption = (opt: ActivateOption, needCards?: number, pickedTargets?: number[]) =>
                dock.handleRespond(undefined, {
                    action: opt.action,
                    generalIndex: dock.pendingResponse!.targetGeneralIndex,
                    ...(needCards !== undefined && needCards > 0 && dock.selectedCardIds.length === needCards
                        ? { cardIds: dock.selectedCardIds }
                        : dock.selectedCardIds.length > 0
                            ? { cardIds: dock.selectedCardIds }
                            : {}),
                    ...(pickedTargets && pickedTargets.length > 0 ? { targetIndices: pickedTargets } : {}),
                })
            const submitMulti = () => dock.handleRespond(undefined, {
                action: multiPicked[0] ?? 'decline',
                actions: multiPicked,
                generalIndex: dock.pendingResponse!.targetGeneralIndex,
            })
            // 选项级输入：某些技能把「选项」当确认键用——目标/牌在点选项之前就选好，
            // 点下去一次性提交（秉纪按桃/杀分目标，制衡按选项定弃牌张数，矫诏按牌名分目标）
            const perOptionTargets = (optCtx.optionTargetCandidates ?? {}) as Record<string, number[]>
            const perOptionCardCounts = (optCtx.optionCardCounts ?? {}) as Record<string, number>
            const perOptionTargetMulti = (optCtx.optionTargetMulti ?? {}) as Record<string, boolean>
            const perOptionTargetSum = (optCtx.optionTargetSum ?? {}) as Record<string, number>
            const needTargetAny = Object.keys(perOptionTargets).length > 0
            const needCardCount = Object.keys(perOptionCardCounts).length > 0
                ? Object.values(perOptionCardCounts)[0] : undefined
            return (
        <>
            <WatchHandPanel cards={watchCards}
                title={`${optCtx.skillName ?? '技能'}：观看【${watchOwnerName}】的手牌`}
                hint={`共 ${watchCards.length} 张`} tag={`${watchOwnerName}·手牌`} />
            {numericOptions.length > 0 && (
                <AmountStepper
                    key={`${optCtx.skillId}:${numericOptions.map(o => `${o.action}:${o.amount}`).join(',')}`}
                    options={numericOptions}
                    onConfirm={(opt) => submitOption(opt)} />
            )}
            {needTargetAny && (
                <span className="skill-confirm-label">
                    先点选目标（已选 {dock.selectedTargets.length} 名），再点要使用的选项
                </span>
            )}
            {dock.activationCardSelect && (
                <span className="skill-confirm-label">
                    {needCardCount !== undefined
                        ? `先点选要弃置的牌（共 ${needCardCount} 张，已选 ${dock.selectedCardIds.length} 张）`
                        : `先点选要交出的手牌（数量与所选项相同，已选 ${dock.selectedCardIds.length} 张）`}
                </span>
            )}
            {!optCtx.multiSelect && plainOptions
                .map((opt) => {
                    // 义烈：当【杀】需要在发动时已经点选攻击范围内的目标
                    const needShaTarget = pendingCtx(dock.pendingResponse!).skillId === 'zhouchu_yilie_pick'
                        && opt.action === 'sha'
                    const ylTargetIdx = (pendingCtx(dock.pendingResponse!).zhouchu_yilie_targetIndices ?? [])[0]
                    const ylTarget = typeof ylTargetIdx === 'number' ? dock.generals[ylTargetIdx] : undefined
                    const ylOwner = dock.generals[dock.pendingResponse!.targetGeneralIndex]
                    const ylShaReady = !!ylTarget?.alive && !!ylOwner
                        && getAttackRange(ylOwner, ylTarget, dock.generals).inRange
                    // 选项级目标：单选项只点了一个且在清单内；多选项（党伐）所有已点目标都在清单内并满足手牌数之和
                    const allowedTargets = perOptionTargets[opt.action]
                    const multiTargetOpt = !!perOptionTargetMulti[opt.action]
                    const pickedTargets = allowedTargets
                        ? dock.selectedTargets.filter(i => allowedTargets.includes(i))
                        : dock.selectedTargets
                    const allTargetsAllowed = !allowedTargets
                        || dock.selectedTargets.every(i => allowedTargets.includes(i))
                    const needTargetSum = perOptionTargetSum[opt.action]
                    const pickedTargetSum = pickedTargets.reduce((sum, i) => sum + (dock.generals[i]?.handCount ?? 0), 0)
                    const targetReady = !allowedTargets || (allTargetsAllowed && (multiTargetOpt
                        ? pickedTargets.length > 0 && (needTargetSum === undefined || pickedTargetSum === needTargetSum)
                        : (pickedTargets.length === 1)))
                    // 选项级牌数：凑够这一步要求的张数才可点
                    const needCards = perOptionCardCounts[opt.action]
                    const cardsReady = needCards === undefined
                        || needCards === 0 || dock.selectedCardIds.length === needCards
                    // 条件付不出的选项不隐藏，只置灰：按钮还在，玩家能看见“还有这条路，只是现在走不了”
                    const optDisabled = !!opt.disabled || (needShaTarget && !ylShaReady) || !targetReady || !cardsReady
                    // 「获得技能」类选项（评荐 / 评鉴 / 相谶 / 新生…）把技能原文挂到悬停上：
                    // 这些技能平时不在自己将面上，光看名字选等于闭眼选
                    const optTitle = opt.disabled
                        ? (opt.disabledReason || opt.label)
                        : needShaTarget && !ylShaReady
                            ? '当【杀】需要先点选攻击范围内的目标'
                            : !targetReady
                                ? (needTargetSum !== undefined
                                    ? `先点选手牌数之和为 ${needTargetSum} 的目标（当前已选之和 ${pickedTargetSum}）`
                                    : multiTargetOpt ? '先点选至少一名这项能作用的目标' : '先点选一名这项能作用的目标')
                                : !cardsReady
                                    ? `先点选 ${needCards} 张牌（已选 ${dock.selectedCardIds.length} 张）`
                                    : optionSkillDescOf(opt) || undefined
                    // 选项说明改走页面统一的自绘 TooltipBubble（原先挂在原生 title 上，要等系统气泡）。
                    // 置灰按钮收不到鼠标事件，所以挂在外层 span 上，置灰原因也能悬停看到。
                    const optTip = optTitle ? { title: opt.label, items: [{ name: '', desc: optTitle }] } : null
                    const optBtn = (
                        <button className="btn btn-skill"
                            disabled={optDisabled}
                            onClick={() => submitOption(opt, needCards, allowedTargets
                                ? (multiTargetOpt ? pickedTargets : (pickedTargets.length === 1 ? pickedTargets : undefined))
                                : undefined)}>
                            {opt.label}
                        </button>
                    )
                    return optTip ? (
                        <span key={opt.action} className="skill-option-tip"
                            onMouseEnter={(e) => dock.tooltipEnter(e, optTip)}
                            onMouseMove={dock.tooltipMove}
                            onMouseLeave={dock.tooltipLeave}>
                            {optBtn}
                        </span>
                    ) : (
                        <span key={opt.action} className="skill-option-tip">{optBtn}</span>
                    )
                })}
            {optCtx.multiSelect && (
                <>
                    {plainOptions.map((opt) => {
                        const picked = multiPicked.includes(opt.action)
                        return (
                            <button key={opt.action} className={`btn btn-skill${picked ? ' active' : ''}`}
                                onClick={() => setMultiPicked(picked
                                    ? multiPicked.filter(a => a !== opt.action)
                                    : [...multiPicked, opt.action])}>
                                {opt.label}{picked ? ' ✓' : ''}
                            </button>
                        )
                    })}
                    <button className="btn" disabled={multiPicked.length === 0} onClick={submitMulti}>确定</button>
                </>
            )}
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, {
                        action: 'decline',
                        generalIndex: dock.pendingResponse!.targetGeneralIndex,
                    })}>放弃</button>
            )}
        </>
            )
        })()
    ) : pendingCtx(dock.pendingResponse!).skillId === 'caochong_shu_chengxiang' ? (() => {
        // 称象：输入算式 → 引擎按算式里的每个数字逐张要牌 → 取消任意个目标
        const cxValue = Number(pendingCtx(dock.pendingResponse!).caochong_shu_chengxiang_value ?? 0)
        return (
            <>
                <span className="skill-confirm-label">
                    【称象】输入一个算出 {cxValue} 的算式（算式里的每个数字都要弃一张对应点数的牌）
                </span>
                <input
                    className="chengxiang-expr-input"
                    value={cxExpr}
                    placeholder={`例如 ${cxValue}`}
                    inputMode="text"
                    onChange={(e) => setCxExpr(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter' || !cxExpr.trim()) return
                        dock.handleRespond(undefined, {
                            action: 'calc',
                            expr: cxExpr.trim(),
                            generalIndex: dock.pendingResponse!.targetGeneralIndex,
                        })
                    }}
                />
                <button className="btn btn-skill" disabled={!cxExpr.trim()}
                    onClick={() => dock.handleRespond(undefined, {
                        action: 'calc',
                        expr: cxExpr.trim(),
                        generalIndex: dock.pendingResponse!.targetGeneralIndex,
                    })}>按算式弃牌</button>
                {canDecline && (
                    <button className="btn"
                        onClick={() => dock.handleRespond(undefined, {
                            action: 'decline',
                            generalIndex: dock.pendingResponse!.targetGeneralIndex,
                        })}>不弃牌</button>
                )}
            </>
        )
    })() : pendingCtx(dock.pendingResponse!).skillId === 'pangtong_jie_lianhuan' ? (() => {
        const lhPrompt = boardTargetPromptOf(dock)
        return lhPrompt ? <BoardTargetBar prompt={lhPrompt} /> : null
    })() : pendingCtx(dock.pendingResponse!).skillId === 'jiangwei_zhiji_choice' ? (
        <>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'heal' })}>回复体力</button>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'draw' })}>摸2张牌</button>
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'sunjian_yinghun' ? (
        <>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'confirm' })}>模式A（摸X弃1）</button>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'modeB' })}>模式B（摸1弃X）</button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
            )}
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'wangyi_miji_give' ? (
        <>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'confirm' })}>交给队友</button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>不交</button>
            )}
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'sp_sunshangxiang_liangzhu' ? (
        <>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'confirm' })}>自己摸1张</button>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'target' })}>令其摸2张</button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
            )}
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'zhugejin_jie_hongyuan' ? (
        <>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'confirm' })}>发动</button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
            )}
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'equip_stone_axe' ? (
        <>
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length < 2}
                onClick={() => emit.respond({ action: 'confirm', cardIds: dock.selectedCardIds.slice(0, 2) })}>
                弃{dock.selectedCardIds.length}/2张牌发动
            </button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
            )}
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'equip_green_dragon' ? (
        <>
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'confirm' })}>
                选杀牌追杀
            </button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
            )}
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'daqiao_liuli' ? (
        <>
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'confirm' })}>
                弃牌发动流离
            </button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
            )}
        </>
    ) : pendingCtx(dock.pendingResponse!).skillId === 'xiaoqiao_tianxiang' ? (() => {
        // 天香：点选♥手牌，并可同时点选伤害转移目标
        const selfIdx = dock.pendingResponse!.targetGeneralIndex
        const txTargets = dock.selectedTargets.filter(i => i !== selfIdx)
        return (
            <>
                <span className="skill-confirm-label">
                    点选一张♥手牌，可同时点选伤害转移目标（已选 {txTargets.length}/1）
                </span>
                <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                    onClick={() => dock.handleRespond(dock.selectedCardIds[0], {
                        action: 'confirm',
                        ...(txTargets.length > 0 ? { targetIndices: txTargets.slice(0, 1) } : {}),
                    })}>
                    选♥牌发动天香
                </button>
                {canDecline && (
                    <button className="btn"
                        onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
                )}
            </>
        )
    })() : pendingCtx(dock.pendingResponse!).skillId === 'chengong_mingce' ? (() => {
        const mingceCtx = pendingCtx(dock.pendingResponse!)
        const slashTargetIdx = mingceCtx.chengong_mingce_slashTargetIndex
        const slashTarget = typeof slashTargetIdx === 'number' && slashTargetIdx >= 0
            ? dock.generals[slashTargetIdx] : null
        return (
            <>
                {slashTarget && (
                    <button className="btn btn-skill"
                        onClick={() => dock.handleRespond(undefined, { action: 'mingce_slash' })}>
                        视为对{GENERAL_NAMES[slashTarget.generalId] ?? slashTarget.generalId}使用【杀】
                    </button>
                )}
                <button className="btn btn-skill"
                    onClick={() => dock.handleRespond(undefined, { action: 'mingce_draw' })}>
                    摸一张牌
                </button>
            </>
        )
    })() : pendingCtx(dock.pendingResponse!).skillId === 'fuwan_moukui' ? (() => {
        const moukuiCtx = pendingCtx(dock.pendingResponse!)
        const mkTargetIdx = moukuiCtx.fuwan_moukui_targetIndex
        const mkTarget = typeof mkTargetIdx === 'number' ? dock.generals[mkTargetIdx] : null
        const mkHasCard = !!mkTarget && (
            (mkTarget.handCount ?? 0) > 0
            || !!mkTarget.equip.weapon || !!mkTarget.equip.armor
            || !!mkTarget.equip.plus_horse || !!mkTarget.equip.minus_horse
        )
        return (
            <>
                <button className="btn btn-skill"
                    onClick={() => dock.handleRespond(undefined, { action: 'moukui_draw' })}>
                    摸一张牌
                </button>
                <button className="btn btn-skill" disabled={!mkHasCard}
                    onClick={() => dock.handleRespond(undefined, { action: 'moukui_discard' })}>
                    弃目标一张牌{mkTarget ? `（${GENERAL_NAMES[mkTarget.generalId] ?? mkTarget.generalId}）` : ''}
                </button>
                {canDecline && (
                    <button className="btn"
                        onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
                )}
            </>
        )
    })() : dock.activationTargetSelect || dock.activationCardSelect ? (() => {
        // 引擎在这条询问上声明了可提前选择的目标/手牌：选好后点“发动”一次提交
        const skillLabel = (dock.activationCtx?.skillName as string | undefined) ?? ''
        const candidateTargets = dock.activationTargetCandidates ?? []
        const pickedTargets = candidateTargets.length
            ? dock.selectedTargets.filter((i) => candidateTargets.includes(i))
            : dock.selectedTargets
        const enoughTargets = !dock.activationTargetSelect || pickedTargets.length >= dock.activationMinTargets
        const enoughCards = !dock.activationCardSelect || dock.selectedCardIds.length >= dock.activationMinCards
        return (
            <>
                <span className="skill-confirm-label">
                    {dock.activationTargetSelect && `点击角色选择目标（${dock.activationMinTargets}~${dock.activationMaxTargets === Infinity ? '不限' : dock.activationMaxTargets}名，已选${pickedTargets.length}名）`}
                    {dock.activationTargetSelect && dock.activationCardSelect && '，'}
                    {dock.activationCardSelect && `选择${pendingCtx(dock.pendingResponse!).skillId === 'chentai_zu_dongxu_damage' ? '装备' : '手牌'}（${dock.activationMinCards}~${dock.activationMaxCards}张，已选${dock.selectedCardIds.length}张）`}
                </span>
                <button className="btn btn-skill" disabled={!enoughTargets || !enoughCards}
                    onClick={() => dock.handleRespond(undefined, {
                        action: 'confirm',
                        ...(dock.activationTargetSelect ? { targetIndices: pickedTargets } : {}),
                        ...(dock.activationCardSelect && dock.selectedCardIds.length > 0 ? { cardIds: dock.selectedCardIds } : {}),
                    })}>发动{skillLabel}</button>
                {canDecline && (
                    <button className="btn"
                        onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
                )}
            </>
        )
    })() : (
        <>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'confirm' })}>发动</button>
            {canDecline && (
                <button className="btn"
                    onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
            )}
        </>
    )}
    </>
    )
}