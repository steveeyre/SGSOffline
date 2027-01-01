/**
 * 「点武将卡选目标」的统一出口。
 *
 * 以前这类询问是在操作坞里把候选角色**印成一排按钮**：雷击、刚烈、奇制、说盟、点虎、
 * 乱武、流离、秘计、连环……每个块自己 map 一遍 `candidateIndices`，玩家要从手牌条上方的
 * 按钮里读名字再点。牌桌中央明明就摆着这些武将卡，反而是最不顺手的那条路。
 *
 * 现在：询问期把候选座位卡点亮（`.general-panel.targetable`），点卡即选；
 * 操作坞只留一句"点谁"的提示，以及多选时的「确认」和「放弃」。
 *
 * 规则集中在这一个文件里——各块只负责 `boardTargetPromptOf(ctx)` 渲染同一条提示；
 * 页面负责把候选卡点亮、把点击转给 `pick()`。加一种新的选目标询问只改这里。
 */
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../engine/pending-context'
import { contextCanDecline } from '../../../engine/ask-policy'
import { emit } from '../../../actions'
import type { DockCtx } from './context'

export interface BoardTargetPrompt {
    /** 可以点的座位下标（按座位序） */
    candidates: number[]
    /** 坞里那句提示：告诉玩家"点谁" */
    hint: string
    /** 已选中的（多选时用到） */
    picked: number[]
    /** 多选：点了先记下，再点「确认」 */
    multi: boolean
    maxPicks: number
    /** 点一张座位卡：单选直接提交，多选切换 */
    pick: (index: number) => void
    confirm?: () => void
    decline?: () => void
}

/** 全员可选的询问（`candidateIndices` 缺省时按全部存活角色算） */
function aliveOf(ctx: DockCtx): number[] {
    return ctx.generals.map((g, i) => (g.alive ? i : -1)).filter((i) => i >= 0)
}

export function boardTargetPromptOf(ctx: DockCtx): BoardTargetPrompt | null {
    const { pendingResponse } = ctx
    if (!ctx.myPendingResponse || !ctx.isViewingResponding || !pendingResponse) return null
    const pctx = pendingCtx(pendingResponse)
    const listed = Array.isArray(pctx?.candidateIndices) ? (pctx!.candidateIndices as number[]) : null
    const candidates = listed ?? aliveOf(ctx)

    /** 单选：点一张卡就把这次询问答掉 */
    const single = (
        hint: string,
        opts: { decline?: boolean; commit?: (index: number) => void; exclude?: number[] } = {},
    ): BoardTargetPrompt => ({
        candidates: opts.exclude ? candidates.filter((i) => !opts.exclude!.includes(i)) : candidates,
        hint,
        picked: [],
        multi: false,
        maxPicks: 1,
        pick: (index) => {
            if (opts.exclude && opts.exclude.includes(index)) return
            if (!ctx.generals[index]?.alive) return
            if (listed && !listed.includes(index)) return
            if (opts.commit) { opts.commit(index); return }
            ctx.handleRespond(undefined, { targetIndex: index })
        },
        decline: opts.decline && contextCanDecline(pctx) ? () => ctx.handleRespond(undefined, { action: 'decline' }) : undefined,
    })

    switch (pendingResponse.type) {
        case ResponseType.SKILL_CHOOSE_TARGET: {
            const multi = !!pctx?.multi
            const maxPicks = Math.max(1, Number(pctx?.maxPicks ?? 2))
            // 上一次询问选过的目标不跨询问复用：只认本次候选里的下标
            const picked = ctx.selectedTargets.filter((i) => candidates.includes(i))
            const hint = `${pctx?.skillName ?? '技能'}：${pctx?.description ?? '选择目标'}`
                + (multi ? `（点武将卡选，最多 ${maxPicks} 名，选完按确认）` : '（点武将卡选）')
            if (!multi) {
                return {
                    candidates, hint, picked: [], multi, maxPicks,
                    pick: (index) => {
                        if (!candidates.includes(index)) return
                        emit.respond({ targetIndex: index })
                        ctx.clearSelection()
                    },
                    decline: contextCanDecline(pctx) ? () => ctx.handleRespond(undefined, { action: 'decline' }) : undefined,
                }
            }
            return {
                candidates, hint, picked, multi, maxPicks,
                pick: (index) => { if (candidates.includes(index)) ctx.toggleTargetSelection(index) },
                confirm: () => {
                    emit.respond({ targetIndices: picked.slice(0, maxPicks) })
                    ctx.clearSelection()
                },
                decline: contextCanDecline(pctx) ? () => ctx.handleRespond(undefined, { action: 'decline' }) : undefined,
            }
        }
        case ResponseType.SKILL_SHENSU_TARGET:
            return single('神速：点击这张【杀】的目标（无距离限制）')

        case ResponseType.SKILL_GANGLIE_TARGET:
            return single('刚烈：点击一名敌方角色判定', { decline: true })
        case ResponseType.SKILL_QIZHI_TARGET:
            return single('奇制：点击一名角色，弃置他的一张牌', { decline: true })
        case ResponseType.SKILL_SHUOMENG_TARGET:
            return single('说盟：点击一名角色拼点', { decline: true })
        case ResponseType.SKILL_DIANHU_TARGET:
            return single('点虎：点击一名敌方角色，令其获得“筹进”')
        case ResponseType.SKILL_LUANWU_PICK_TARGET:
            return single('乱武：点击这张【杀】的目标')
        case ResponseType.SKILL_LUANWU_EXTRA_SLASH:
            return single('乱武：视为使用一张无距离限制的【杀】，点击目标', { decline: true })
        case ResponseType.SKILL_LIULI_REDIRECT:
            return single('流离：点击【杀】转移给谁', {
                commit: (index) => { emit.respond({ targetIndex: index }) },
            })
        case ResponseType.SKILL_TIANXIANG_CHOOSE:
            // 天香：转移给除自己以外的存活角色
            return single('天香：点击把伤害转移给谁', {
                exclude: [pendingResponse.targetGeneralIndex],
                commit: (index) => { emit.respond({ targetIndex: index }) },
            })
        case ResponseType.SKILL_MIJI_GIVE:
            if (pctx?.phase !== 'target') return null
            return single(`秘计：点击把 ${Number(pctx?.count ?? 0)} 张手牌交给谁`, { decline: true })
        case ResponseType.SKILL_LEIJI_TARGET:
            return single('雷击：点击一名其他角色作为判定者（♠2 点雷电伤害 / ♣回复 1 点并造成 1 点）', {
                decline: true,
            })
        case ResponseType.SKILL_ACTIVATE_CONFIRM:
            // 连环：先点若干角色，再按「确认增加」
            if (pctx?.skillId !== 'pangtong_jie_lianhuan') return null
            return {
                candidates,
                hint: `连环：点击要增加的目标（已选 ${ctx.selectedTargets.length}）`,
                picked: ctx.selectedTargets.filter((i) => candidates.includes(i)),
                multi: true,
                maxPicks: 99,
                pick: (index) => { if (candidates.includes(index)) ctx.toggleTargetSelection(index) },
                confirm: () => ctx.handleRespond(undefined, {
                    action: 'confirm',
                    targetIndices: ctx.selectedTargets,
                }),
                decline: contextCanDecline(pctx) ? () => ctx.handleRespond(undefined, {
                    action: 'decline',
                    generalIndex: pendingResponse.targetGeneralIndex,
                }) : undefined,
            }
        case ResponseType.SKILL_YINGHUN_CHOOSE: {
            // 英魂：第一步点武将卡选一名其他角色，第二步在操作坞里选摸X弃1 / 摸1弃X
            const lostHp = Number(pctx?.sunjian_yinghun_lostHp ?? 0)
            return {
                ...single(`英魂（已损失体力 X=${lostHp}）：点击一名其他角色`, {
                    exclude: [pendingResponse.targetGeneralIndex],
                    commit: (index) => { ctx.setYinghunTarget(index) },
                }),
                decline: contextCanDecline(pctx) ? () => {
                    ctx.setYinghunTarget(null)
                    ctx.handleRespond(undefined, { action: 'skip' })
                } : undefined,
            }
        }
        default:
            return null
    }
}

/** 操作坞里的那一行：提示 + 多选确认 + 放弃。没有候选按钮。 */
export function BoardTargetBar({ prompt }: { prompt: BoardTargetPrompt }) {
    return (
        <>
            <span className="skill-confirm-label">{prompt.hint}</span>
            {prompt.multi && (
                <button className="btn btn-primary btn-dock-primary"
                    disabled={prompt.picked.length === 0}
                    onClick={prompt.confirm}>
                    确认（已选 {prompt.picked.length}{prompt.maxPicks < 99 ? `/${prompt.maxPicks}` : ''}）
                </button>
            )}
            {prompt.decline && (
                <button className="btn btn-secondary btn-dock-cancel" onClick={prompt.decline}>放弃</button>
            )}
        </>
    )
}
