/**
 * 「可选」维度补强第三批（F-507）：限定技的「点不发动」。
 *
 * 限定技只有一次机会，放弃时最容易出的错是「先记账再问」或漏判 decline 把技能直接吃掉：
 *   - 武烈（界孙坚）：结束阶段点「不发动」→ 不失去体力、不发“烈”、不记限定技；
 *   - 命定（张裕）：濒死点「不发动」→ 体力仍 ≤ 0、不开伤害免疫、不消耗限定技、相谶仍在；
 *   - ☆辅汉（李严）：准备阶段点「不发动」→ 体力不回复、不获得技能、不记限定技；
 *   - 劝封（杨徽瑜）：其他角色死亡点「不发动」→ 弘仪仍在、不获得技能、上限与体力不变、不记限定技。
 *
 * 座位：`build(humanIds, aiIds)` 的 AI 在前、人类在后（人类首位 → generals[aiIds.length]）。
 */
import { buildMatch as build, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, loseHp } from '../../src/engine/game-actions'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { Faction, TurnPhase } from 'sgsoffline-shared'
import { handleDeath } from '../../src/engine/game-actions/dying'
import { hasSkill } from '../../src/engine/game-actions/base'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：限定技点不发动后的副作用检查]')

// ── 武烈：结束阶段放弃不失去体力、不发“烈”、不记限定技 ──
{
    const st = build(['sunjian_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2420)
    st.pendingResponseQueue = []
    st.turnSerial = 1
    const sj = st.generals[3]
    sj.hp = 4
    sj.usedLimitedSkills = []
    runEndPhaseSkills(st, sj)
    const ask = findPending(st, 'sunjian_wulie')
    check('武烈：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        const marked = st.generals.some((g, i) => i !== 3 && (g.lieMarks ?? 0) > 0)
        check('武烈：点「不发动」→ 体力不变、不发“烈”、不记限定技',
            sj.hp === 4 && !marked && !sj.usedLimitedSkills.includes('sunjian_wulie'),
            `hp=${sj.hp} | marked=${marked} | limited=${sj.usedLimitedSkills.join(',')}`)
    }
}

// ── 命定：濒死放弃不回复体力、不开免疫、不消耗限定技、相谶仍在 ──
{
    const st = build(['zhangyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2421)
    st.pendingResponseQueue = []
    st.turnSerial = 6
    const zy = st.generals[3]
    zy.zhangyuGainedCount = 2
    zy.hp = 1
    loseHp(st, zy, 1)
    const ask = findPending(st, 'zhangyu_mingding')
    check('命定：濒死时先挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('命定：点「不发动」→ 体力未回复、未开免疫、不消耗限定技、相谶仍在',
            zy.hp <= 0 && zy.zhangyuImmune !== true
            && !zy.usedLimitedSkills.includes('zhangyu_mingding')
            && hasSkill(zy, 'zhangyu_xiangchen'),
            `hp=${zy.hp} | immune=${zy.zhangyuImmune} | limited=${zy.usedLimitedSkills.join(',')} | xiangchen=${hasSkill(zy, 'zhangyu_xiangchen')}`)
    }
}

// ── ☆辅汉：准备阶段放弃不回复体力、不获得技能、不记限定技（文本：「限定技，准备阶段……」）──
{
    const st = build(['liyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2422)
    st.pendingResponseQueue = []
    st.turnSerial = 1
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.TURN_START
    const ly = st.generals[3]
    ly.acquiredSkills = [...(ly.acquiredSkills ?? []), 'liyan_fuhan']
    ly.hp = 2
    const handBefore = ly.hand.length
    const acquiredBefore = (ly.acquiredSkills ?? []).join(',')
    runTurnStart(st)
    const ask = findPending(st, 'liyan_fuhan')
    check('辅汉：准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('辅汉：点「不发动」→ 体力与技能不变、不记限定技',
            ly.hp === 2 && (ly.acquiredSkills ?? []).join(',') === acquiredBefore
            && ly.hand.length === handBefore
            && !ly.usedLimitedSkills.includes('liyan_fuhan'),
            `hp=${ly.hp} | acquired=${(ly.acquiredSkills ?? []).join(',')} | limited=${ly.usedLimitedSkills.join(',')}`)
    }
}

// ── 劝封①：其他角色死亡放弃不失弘仪、不获得技能、上限不变、不记限定技 ──
{
    const st = build(['yanghuiyu', 'sunquan', 'huatuo'], ['liubei', 'huatuo', 'zhenji'], 2423)
    st.turnSerial = 2423
    st.pendingResponseQueue = []
    const yh = st.generals[3]
    const dead = st.generals[5]
    yh.hp = 2
    const maxBefore = yh.maxHp
    handleDeath(st, null, dead)
    const ask = findPending(st, 'yanghuiyu_quanfeng_death')
    check('劝封：其他角色死亡时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('劝封：点「不发动」→ 弘仪仍在、上限与体力不变、不记限定技',
            hasSkill(yh, 'yanghuiyu_hongyi') && yh.maxHp === maxBefore && yh.hp === 2
            && !yh.usedLimitedSkills.includes('yanghuiyu_quanfeng'),
            `hongyi=${hasSkill(yh, 'yanghuiyu_hongyi')} | hp=${yh.hp}/${yh.maxHp} | limited=${yh.usedLimitedSkills.join(',')}`)
    }
}

finishChecks('可选维度第三批：限定技点不发动后的副作用检查')