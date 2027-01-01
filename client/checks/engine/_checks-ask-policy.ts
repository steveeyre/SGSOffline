/**
 * 询问窗口「能否取消」统一口径（方案 A）的断言。
 *
 * 规则：显式 mandatory ⇒ 强制；给了 options 但没有任何放弃类选项 ⇒ 强制（不显示取消）；
 * 无选项的「是否发动」确认、或选项里带 decline / 放弃 / 不发动 等 ⇒ 可取消。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-ask-policy.ts
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { buildMatch, card, check, findPending, finishChecks } from '../harness'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    contextCanDecline, isDeclineOption, isDeclineResponseData, pendingIsMandatory,
} from '../../src/engine/ask-policy'
import { forcedRespondPayload } from '../../src/engine/ai-forced-respond'

console.log('[询问窗口：能否取消]')

check('放弃类选项：decline / 放弃 / 不发动 均识别',
    isDeclineOption({ action: 'decline' }) && isDeclineOption({ action: 'x', label: '放弃' })
    && isDeclineOption({ action: 'y', label: '不发动' }))
check('非放弃类选项：confirm / 伤害+1 不识别',
    !isDeclineOption({ action: 'activate', label: '伤害+1' }) && !isDeclineOption({ action: 'yes', label: '是' }))

check('无 options 的确认窗：可取消（是否发动的默认形态）',
    !pendingIsMandatory({ skillId: 'x' }) && contextCanDecline({ skillId: 'x' }))

check('显式 mandatory：不可取消',
    pendingIsMandatory({ skillId: 'x', mandatory: true }))

check('「选择一项」无放弃选项：视为强制窗，界面不显示取消',
    pendingIsMandatory({
        skillId: 'x',
        options: [{ action: 'a', label: '选项A' }, { action: 'b', label: '选项B' }],
    }) && !contextCanDecline({
        skillId: 'x',
        options: [{ action: 'a', label: '选项A' }, { action: 'b', label: '选项B' }],
    }))

check('选项里带放弃项：可取消',
    contextCanDecline({
        skillId: 'x',
        options: [{ action: 'activate', label: '发动' }, { action: 'decline', label: '不发动' }],
    }))

check('主动技能三选一但选项带「放弃」：可取消',
    contextCanDecline({
        skillId: 'x',
        options: [
            { action: '1', label: '调整至1张' }, { action: '3', label: '调整至3张' },
            { action: 'decline', label: '放弃' },
        ],
    }))

// ── 响应负载是不是「放弃」 ──
check('放弃负载：decline / cardId=decline / 空对象均识别',
    isDeclineResponseData({ action: 'decline' })
    && isDeclineResponseData({ cardId: 'decline' })
    && isDeclineResponseData({ action: 'cancel' })
    && isDeclineResponseData({}))
check('非放弃负载：confirm / 实打实的选择 / skip_all 均不识别',
    !isDeclineResponseData({ action: 'confirm' })
    && !isDeclineResponseData({ cardIds: ['c1'] })
    && !isDeclineResponseData({ action: 'skip_all' }))

// ── 引擎侧：强制窗拒绝 decline，且拒绝时零副作用 ──
{
    const st = buildMatch(['caocao', 'liubei', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 1521)
    st.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'checks_dummy_skill', skillName: '测试',
            options: [{ action: 'confirm', label: '发动' }],
        },
    } as any]
    const beforeLog = st.log.length
    const outcome = handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any) as any
    check('引擎：选项无放弃项的强制窗收到 decline 被拒，且不出队、不留日志',
        !!outcome?.error && String(outcome.error).includes('必须作出选择')
        && st.pendingResponseQueue.length === 1 && st.log.length === beforeLog,
        `${JSON.stringify(outcome)} | len ${st.pendingResponseQueue.length} | log +${st.log.length - beforeLog}`)
}
{
    const st = buildMatch(['caocao', 'liubei', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 1522)
    st.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'checks_dummy_skill', skillName: '测试', mandatory: true },
    } as any]
    const outcome = handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any) as any
    check('引擎：显式 mandatory 窗收到合法确认正常推进',
        !(outcome && outcome.error) && st.pendingResponseQueue.length === 0,
        `${JSON.stringify(outcome)} | len ${st.pendingResponseQueue.length}`)
}
{
    const st = buildMatch(['caocao', 'liubei', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 1523)
    // 可取消窗（无选项的「是否发动」确认）：decline 不被拒绝、正常出队
    st.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'checks_dummy_skill', skillName: '测试' },
    } as any]
    const outcome = handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any) as any
    check('引擎：可取消窗收到 decline 正常放行并出队',
        !(outcome && outcome.error) && st.pendingResponseQueue.length === 0,
        `${JSON.stringify(outcome)} | len ${st.pendingResponseQueue.length}`)
}
{
    // 选项里带 decline 的窗口：可取消（mandatory 判定为 false），不进入「必须作出选择」拦截
    const ctx = {
        skillId: 'checks_dummy_skill', skillName: '测试',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    }
    const st = buildMatch(['caocao', 'liubei', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 1524)
    st.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 3, context: ctx,
    } as any]
    const outcome = handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any) as any
    check('引擎：带放弃选项的窗口 decline 不被强制拦截',
        !pendingIsMandatory(ctx) && !(outcome?.error && String(outcome.error).includes('必须作出选择')),
        `${JSON.stringify(outcome)}`)
}

// ── AI 侧：强制应答生成器 ──
{
    const st = buildMatch(['caocao', 'liubei', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 1525)
    // options：跳过放弃项与置灰项，取第一个可用选项
    const p1 = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 3,
        context: {
            skillId: 'checks_dummy_skill',
            options: [
                { action: 'decline', label: '放弃' },
                { action: 'x', label: '选项X', disabled: true },
                { action: 'b', label: '选项B' },
            ],
        },
    } as any
    const payload1 = forcedRespondPayload(st, p1)
    check('强制应答：options 跳过放弃项与置灰项，取首个可用选项',
        JSON.stringify(payload1) === JSON.stringify({ action: 'b' }), JSON.stringify(payload1))

    // options 全是放弃项：生成不出 ⇒ null（调用方走原兜底）
    const p2 = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 3,
        context: { skillId: 'checks_dummy_skill', options: [{ action: 'decline', label: '不发动' }] },
    } as any
    check('强制应答：只有放弃项时返回 null', forcedRespondPayload(st, p2) === null)

    // SKILL_PICK_CARD：按保留价值交最便宜的牌（闪 60 < 桃 95）
    const g = st.generals[3]
    g.hand = [
        card('ap-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ap-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ] as any
    const p3 = {
        type: ResponseType.SKILL_PICK_CARD, targetGeneralIndex: 3,
        context: { skillId: 'checks_dummy_skill', minCount: 1, candidateCardIds: ['ap-peach', 'ap-dodge'] },
    } as any
    const payload3 = forcedRespondPayload(st, p3)
    check('强制应答：SKILL_PICK_CARD 交保留价值最低的牌',
        JSON.stringify(payload3) === JSON.stringify({ cardIds: ['ap-dodge'] }), JSON.stringify(payload3))

    // SKILL_CHOOSE_TARGET：跳过阵亡候选
    st.generals[0].alive = false
    const p4 = {
        type: ResponseType.SKILL_CHOOSE_TARGET, targetGeneralIndex: 3,
        context: { skillId: 'checks_dummy_skill', candidateIndices: [0, 1] },
    } as any
    const payload4 = forcedRespondPayload(st, p4)
    check('强制应答：SKILL_CHOOSE_TARGET 取首个存活候选',
        JSON.stringify(payload4) === JSON.stringify({ targetIndex: 1 }), JSON.stringify(payload4))
}

// ── 方案 A：主动窗第一步取消 ⇒ 整段回滚通用记账（不记次） ──
{
    // 界公孙渊【怀异】：两红一黑手牌 → 发动后弹「弃红/弃黑」选项窗（首问窗）
    const s = buildMatch(['gongsunyuan_jie', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 1526)
    const gs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    gs.hand = [
        card('hy-r1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('hy-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('hy-b1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) => card('hyd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const bookkeeping = () => JSON.stringify({
        used: gs.skillsUsedThisTurn ?? [],
        counts: gs.skillUseCountsThisTurn ?? {},
        phase: gs.skillUsesByPhase ?? {},
    })
    const beforeUse = bookkeeping()
    const useResult = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'gongsunyuan_jie_huaiyi' } as any) as any
    const firstWindow = s.pendingResponseQueue[0]
    const firstCtx = firstWindow ? pendingCtx(firstWindow) : undefined
    const duringUse = bookkeeping()
    const outcome = handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any) as any
    check('主动窗首问放弃：入口记次（skillsUsedThisTurn / 阶段计数）被整段回滚',
        !(useResult && useResult.error)
        && Array.isArray(firstCtx?.options) && firstCtx!.options!.length >= 2
        && duringUse !== beforeUse
        && !(outcome && outcome.error)
        && bookkeeping() === beforeUse,
        `use=${JSON.stringify(useResult)} opts=${JSON.stringify(firstCtx?.options)} during=${duringUse} after=${bookkeeping()} before=${beforeUse} outcome=${JSON.stringify(outcome)}`)
}
{
    // 后续步骤窗上的放弃不撤销整次发动（首问窗已选过红）：只能由首问窗触发回滚
    const s = buildMatch(['gongsunyuan_jie', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 1527)
    const gs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    gs.hand = [
        card('hy-r1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('hy-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('hy-b1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) => card('hyd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.generals[0].hand = [card('hyv1', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[1].hand = [card('hyv2', BasicCardName.PEACH, CardSuit.SPADE, 6)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'gongsunyuan_jie_huaiyi' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    const nextWindow = s.pendingResponseQueue[0]
    const usedAfterRed = JSON.stringify({ used: gs.skillsUsedThisTurn ?? [], counts: gs.skillUseCountsThisTurn ?? {} })
    if (nextWindow) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('后续步骤窗放弃不回滚已发生的发动记账',
        !nextWindow || JSON.stringify({ used: gs.skillsUsedThisTurn ?? [], counts: gs.skillUseCountsThisTurn ?? {} }) === usedAfterRed,
        `next=${nextWindow ? pendingCtx(nextWindow).skillName : 'none'} used=${JSON.stringify(gs.skillsUsedThisTurn)}`)
}

finishChecks('询问窗口能否取消口径')
