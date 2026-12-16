/**
 * 运行时 invariant 监控自检：每个 invariant 都构造一个违例状态，确认能被抓到；
 * 并验证开启监控后 assertStateInvariants 抛出的错误里带 seed / step / 检查名。
 */
import { BasicCardName, CardSuit, ResponseType, SkillType } from 'sgsoffline-shared'
import { GENERALS } from '../../src/engine/generals'
import {
    InvariantViolationError, assertStateInvariants, checkStateInvariants, setInvariantMonitorEnabled,
} from '../../src/engine/invariant-monitor'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[运行时 invariant 监控]')

{
    const st: any = build(['sunquan', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'huatuo'], 9201)
    const c = card('inv-dup-1', BasicCardName.DODGE, CardSuit.HEART, 2)
    st.deck = [c]
    st.generals[0].hand = [c]
    const names = checkStateInvariants(st).map((v) => v.name)
    check('invariant：同一张牌 id 同时出现在牌堆与手牌 → card-zone-duplicate',
        names.includes('card-zone-duplicate'), names.join(','))
}

{
    const st: any = build(['sunquan', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'huatuo'], 9202)
    st.generals[0].hp = st.generals[0].maxHp + 1
    const names = checkStateInvariants(st).map((v) => v.name)
    check('invariant：体力超过上限 → hp-bounds', names.includes('hp-bounds'), names.join(','))
}

{
    const st: any = build(['sunquan', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'huatuo'], 9203)
    st.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 99,
        context: { skillId: 'sunquan_zhiheng' },
    }]
    const names = checkStateInvariants(st).map((v) => v.name)
    check('invariant：确认询问目标索引越界 → pending-index', names.includes('pending-index'), names.join(','))
}

{
    // 放逐二选一这类子询问会问被影响者（其不拥有 caopi_jie_fangzhu），不得误报
    const st: any = build(['sunquan', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'huatuo'], 9204)
    st.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'caopi_jie_fangzhu', caopi_jie_fangzhu_stage: 'choice', options: [{ action: 'draw' }, { action: 'discard' }] },
    }]
    const names = checkStateInvariants(st).map((v) => v.name)
    check('invariant：子询问问被影响者不拥有发起者技能是不误报（放逐二选一）',
        names.length === 0, names.join(','))
}

{
    // 找一个锁定技，造一个未声明 mandatory 的确认询问
    let locked: { id: string; generalIndex: number } | undefined
    GENERALS.forEach((g, gi) => {
        if (locked) return
        for (const s of [...(g.skills ?? []), ...(((g as any).grantedSkills ?? []) as any[])]) {
            if (s?.type === SkillType.LOCKED && s.id && !s.id.includes('_jie_') && !s.id.includes('_jing_')) {
                locked = { id: s.id, generalIndex: 0 }
                break
            }
        }
    })
    if (locked) {
        const st: any = build(['sunquan', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'huatuo'], 9205)
        const g = st.generals[0]
        // 让 g0 拥有这个锁定技（定义层或 acquiredSkills 均可）
        g.acquiredSkills = [...new Set([...(g.acquiredSkills ?? []), locked.id])]
        st.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: locked.id },
        }]
        const names = checkStateInvariants(st).map((v) => v.name)
        check('invariant：锁定技确认询问缺 mandatory → locked-mandatory',
            names.includes('locked-mandatory'), names.join(','))
    } else {
        check('invariant：测试池里找到锁定技用于 locked-mandatory 正对照', false, 'no locked skill')
    }
}

{
    const st: any = build(['sunquan', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'huatuo'], 9206)
    st.generals[0].hp = st.generals[0].maxHp + 2
    setInvariantMonitorEnabled(true)
    let thrown: unknown
    try {
        assertStateInvariants(st, { seed: 4242, step: 77 })
    } catch (error) {
        thrown = error
    } finally {
        setInvariantMonitorEnabled(false)
    }
    const ok = thrown instanceof InvariantViolationError
        && thrown.seed === 4242 && thrown.step === 77
        && thrown.message.includes('[invariant:hp-bounds]')
        && thrown.message.includes('seed=4242') && thrown.message.includes('step=77')
    check('invariant：开启后抛出带 seed/step/检查名的错误', ok,
        thrown instanceof Error ? thrown.message : String(thrown))
    // 关闭时同状态不抛
    const silent = checkStateInvariants(st).length > 0
    setInvariantMonitorEnabled(false)
    let threwWhenOff = false
    try { assertStateInvariants(st) } catch { threwWhenOff = true }
    check('invariant：关闭时 assert 不抛出（零开销）', silent && !threwWhenOff)
}

finishChecks('运行时 invariant 监控')