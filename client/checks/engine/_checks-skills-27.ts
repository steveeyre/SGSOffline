/**
 * 条款补断（第十批 · N 的第三批）：谋关羽【威临】、界刘封【侵凌】。
 *
 * 这两个都写「每回合限一次」，但记法不同：
 *   威临 `skillsUsedThisTurn`（回合级共享数组，入口 noteSkillUsed 也会写）
 *   侵凌 `qinlingTurn === state.turnSerial`（自有字段，直接比回合号）
 *
 * 这一批钉的是「换回合能不能再用」：用 skillsUsedThisTurn 的技能靠回合开始清空，
 * 一旦某条路径没清空、或者用了 roundSerial 去比，玩家会在第二回合发现技能灰着。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

/** 从 handleUseSkill 的返回值里拿错误文本 */
const errOf = (r: unknown): string => (r && typeof r === 'object' && 'error' in r ? String((r as any).error) : '')

console.log('[谋关羽·威临：每回合限一次]')
{
    const s: any = build(['guanyu_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const gy = s.generals[3]
    s.turnSerial = 5
    s.roundSerial = 2
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.discard = []
    gy.skillsUsedThisTurn = []
    const slash = card('wl-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    gy.hand = [slash]
    s.generals[4].hand = [card('wl-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]

    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyu_mou_weilin', cardIds: [slash.id], targetIndices: [4] } as any)
    check('威临：本回合第一次能发动，并记下已用',
        !errOf(r1) && gy.skillsUsedThisTurn.includes('guanyu_mou_weilin'),
        `error=${errOf(r1)} used=${JSON.stringify(gy.skillsUsedThisTurn)}`)

    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyu_mou_weilin', cardIds: [slash.id], targetIndices: [0] } as any)
    check('威临：同一回合第二次被拒（不是靠界面灰按钮）',
        errOf(r2).includes('本回合已发动过'),
        `error=${errOf(r2)}`)

    // 新回合：引擎在回合开始时清空 skillsUsedThisTurn
    s.turnSerial = 6
    gy.skillsUsedThisTurn = []
    const slash2 = card('wl-2', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    gy.hand = [slash2]
    s.generals[4].hand = [card('wl-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    s.pendingResponseQueue = []
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyu_mou_weilin', cardIds: [slash2.id], targetIndices: [4] } as any)
    check('威临：换一个回合后不再报"本回合已发动过"',
        !errOf(r3).includes('本回合已发动过'),
        `error=${errOf(r3)}`)
}

console.log('[界刘封·侵凌：每回合限一次]')
{
    const s: any = build(['liufeng_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const lf = s.generals[3]
    s.turnSerial = 7
    s.roundSerial = 3
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.discard = []
    lf.qinlingTurn = undefined
    const c1 = card('ql-1', BasicCardName.PEACH, CardSuit.HEART, 5)
    lf.hand = [c1]
    // 侵凌是「弃一张牌视为使用【杀】」，目标必须在攻击范围内 → 选相邻座位 4
    s.generals[4].hand = [card('ql-d1', BasicCardName.DODGE, CardSuit.SPADE, 2)]

    // 真实发动一次，让引擎自己写 qinlingTurn（以前这里是手设 7，测不到「记次」）
    const r0 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liufeng_qinling', cardIds: [c1.id], targetIndices: [4] } as any)
    check('侵凌：本回合首次发动成功并记下回合号',
        !errOf(r0) && lf.qinlingTurn === 7,
        `error=${errOf(r0)} qinlingTurn=${lf.qinlingTurn}`)

    lf.hand = [c1]
    s.generals[4].hand = [card('ql-d1b', BasicCardName.DODGE, CardSuit.SPADE, 4)]
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liufeng_qinling', cardIds: [c1.id], targetIndices: [4] } as any)
    check('侵凌：本回合记过之后第二次被拒',
        errOf(r1).includes('本回合已发动过'),
        `error=${errOf(r1)}`)

    // 换回合只改 turnSerial：字段里存的还是上一回合的 7，比较自然失效
    s.turnSerial = 8
    lf.hand = [c1]
    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liufeng_qinling', cardIds: [c1.id], targetIndices: [0] } as any)
    check('侵凌：换回合后限次自动失效（用回合号比较，不需要外部清空）',
        !errOf(r2).includes('本回合已发动过'),
        `error=${errOf(r2)}`)

    // 拒降式的坑：弃置失败要回滚 qinlingTurn，否则弃不出牌也把整回合用掉
    s.turnSerial = 9
    lf.qinlingTurn = undefined
    lf.hand = [c1]
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liufeng_qinling', cardIds: ['not-exist'], targetIndices: [0] } as any)
    check('侵凌：找不到牌时不写 qinlingTurn（失败不消耗次数）',
        lf.qinlingTurn === undefined,
        `error=${errOf(r3)} qinlingTurn=${lf.qinlingTurn}`)
}

finishChecks('条款补断第十批（威临 / 侵凌）')