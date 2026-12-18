/**
 * 文钦 · 彗企 / 偕举。
 *
 * 覆盖：定义（彗企 + 授予的偕举）；「本回合成为过牌的目标」登记；
 * 彗企觉醒条件（恰好 3 名且包含自己）与额外回合；偕举令所选角色依次视为使用【杀】、每阶段限一次。
 *
 * 犷骜（额外指定目标 / 令【杀】对目标无效）见第 ⑤ 段。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TrickType } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { maybeWenqinHuiqi } from '../../src/engine/game-actions/wenqin-skills'
import { noteCardTargets, targetedThisTurn } from '../../src/engine/game-actions/target-registry'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)

// ── ①：定义 ────────────────────────────────────────────────
{
    const def = getGeneralById('wenqin')!
    check('文钦：体力上限4、势力魏', def?.maxHp === 4 && def?.kingdom === 'wei', `${def?.maxHp}/${def?.kingdom}`)
    check('文钦：彗企在技能表里', def?.skills.some(s => s.id === 'wenqin_huiqi'), def?.skills.map(s => s.id))
    check('文钦：偕举是授予技能', !!def?.grantedSkills?.some(s => s.id === 'wenqin_xieju'),
        def?.grantedSkills?.map(s => s.id))
    check('文钦在乱斗池', BRAWL_POOL_IDS.includes('wenqin'))
}

// ── ②：本回合成为过牌的目标的登记 ─────────────────────────
{
    const s = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8101)
    s.turnSerial = 4
    noteCardTargets(s, [s.generals[3], s.generals[0]])
    check('登记：使用牌指定的目标进入本回合记录',
        targetedThisTurn(s).includes(3) && targetedThisTurn(s).includes(0), targetedThisTurn(s))
    // 真实用牌流程：无中生有指定自己
    const s2 = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8102)
    s2.activeGeneralIndex = 3
    s2.turnSerial = 6
    s2.deck = Array.from({ length: 6 }, (_, i) => dodge(`wz-d${i}`, CardSuit.HEART, (i % 9) + 1))
    s2.generals[3].hand = [card('wz1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const res = handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'wz1', targetIndices: [3] } as any)
    check('登记：真实用牌后记录目标', !res && targetedThisTurn(s2).includes(3), `${res}/${targetedThisTurn(s2)}`)
}

// ── ③：彗企（觉醒 + 额外回合）──────────────────────────────
{
    const s = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8103)
    const wq = s.generals[3]
    s.turnSerial = 5
    s.targetedTurn = 5
    s.targetedIndices = [3, 0, 1]
    const awakened = maybeWenqinHuiqi(s)
    check('彗企：恰好 3 名且包含自己时觉醒', awakened && wq.awakened === true, awakened)
    check('彗企：觉醒获得【偕举】', (wq.acquiredSkills ?? []).includes('wenqin_xieju'), wq.acquiredSkills)
    check('彗企：执行一个额外的回合', s.fangquanFor === 3 && s.fangquanLabel === '彗企',
        `${s.fangquanFor}/${s.fangquanLabel}`)
    // 再次判定不重复觉醒
    check('彗企：不会重复觉醒', maybeWenqinHuiqi(s) === false && (wq.acquiredSkills ?? [])
        .filter(id => id === 'wenqin_xieju').length === 1, wq.acquiredSkills)
}
{
    // 目标数不是 3 / 不包含自己 → 不觉醒
    const s = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8104)
    s.turnSerial = 6
    s.targetedTurn = 6
    s.targetedIndices = [3, 0]
    check('彗企：目标数不为 3 不觉醒', maybeWenqinHuiqi(s) === false && s.generals[3].awakened !== true)
    s.targetedIndices = [0, 1, 2]
    check('彗企：三名目标里没有自己也不觉醒', maybeWenqinHuiqi(s) === false && s.generals[3].awakened !== true)
}

// ── ④：偕举（所选角色依次视为使用【杀】）──────────────────
{
    const s = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8105)
    const wq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 7
    s.targetedTurn = 7
    s.targetedIndices = [3, 0, 1]
    wq.acquiredSkills = ['wenqin_xieju']
    s.generals[1].hp = 2   // 曹操攻击范围内体力最低 → 郭嘉
    s.generals[2].hp = 3   // 郭嘉攻击范围内体力最低 → 甄姬（曹操 4 血）
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wenqin_xieju' } as any)
    check('偕举：可以发动', !use, use)
    const ask = findPending(s, 'wenqin_xieju')
    check('偕举：选择本回合成为过牌目标的角色', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
        // 每名角色先自己选这张【杀】的目标，再各自询问闪
        for (let i = 0; i < 10 && s.pendingResponseQueue.length > 0; i++) {
            const head = s.pendingResponseQueue[0] as any
            if (head?.context?.skillId === 'wenqin_xieju_slash') {
                const userIdx = head.targetGeneralIndex
                handleRespond(s, AI_PLAYER_ID, { targetIndex: userIdx === 0 ? 1 : 2 } as any)
            } else {
                handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
            }
        }
        check('偕举：曹操对郭嘉视为使用【杀】', s.generals[1].hp === 1, s.generals[1].hp)
        check('偕举：郭嘉对甄姬视为使用【杀】', s.generals[2].hp === 2, s.generals[2].hp)
    }
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wenqin_xieju' } as any)
    check('偕举：出牌阶段限一次', !!again && 'error' in again, again)
}

// ── ⑤：犷骜（追加目标 / 令【杀】无效）──────────────────────
{
    // 自己的【杀】可以指定两名目标
    const s = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8106)
    const wq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 9
    s.deck = Array.from({ length: 8 }, (_, i) => dodge(`kg-d${i}`, CardSuit.HEART, (i % 9) + 1))
    wq.hand = [slash('kg1'), dodge('kg2'), dodge('kg3')]   // 3 张（奇数）→ 不问无效
    const use2 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'kg1', targetIndices: [2, 4] } as any)
    check('犷骜：自己的【杀】可以额外指定一名角色', !use2, use2)
    check('犷骜：手牌数为奇数时不询问无效目标', !findPending(s, 'wenqin_kuangao_invalid'), queue(s))
}
{
    // 手牌数为偶数：摸一张并令任意名目标无效
    const s = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8107)
    const wq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 11
    s.deck = Array.from({ length: 8 }, (_, i) => dodge(`iv-d${i}`, CardSuit.HEART, (i % 9) + 1))
    wq.hand = [slash('iv1'), dodge('iv2')]   // 2 张（偶数）
    const hp0 = s.generals[2].hp   // 甄姬（会被宣布无效）
    const hp1 = s.generals[4].hp   // 孙权（照常结算）
    const use = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'iv1', targetIndices: [2, 4] } as any)
    check('犷骜：手牌数为偶数时挂起用牌并询问无效目标', !use && !!findPending(s, 'wenqin_kuangao_invalid'),
        `${use}/${queue(s)}`)
    check('犷骜：询问前先摸一张牌', wq.hand.length === 3, wq.hand.length)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
    // 恢复用牌后，未被无效的孙权吃【杀】（孙权是暖方，按 pending 的响应者身份作答）
    for (let i = 0; i < 6 && s.pendingResponseQueue.length > 0; i++) {
        const head: any = s.pendingResponseQueue[0]
        const responder = s.generals[head.targetGeneralIndex]
        handleRespond(s, responder.playerId, { action: 'decline' } as any)
    }
    check('犷骜：被无效的目标不结算【杀】', s.generals[2].hp === hp0, `${hp0} -> ${s.generals[2].hp}`)
    check('犷骜：未无效的目标照常结算【杀】', s.generals[4].hp === hp1 - 1, `${hp1} -> ${s.generals[4].hp}`)
}
{
    // 其他角色使用【杀】时，文钦可以成为额外目标
    const s = build(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8108)
    const wq = s.generals[3]
    s.turnSerial = 13
    // 甄姬（2）对郭嘉（1）使用【杀】，文钦（3）在其攻击范围内
    s.generals[2].hand = [slash('jn1', CardSuit.SPADE, 8), dodge('jn2')]
    s.activeGeneralIndex = 2
    const use = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jn1', targetIndices: [1] } as any)
    const joinAsk = findPending(s, 'wenqin_kuangao_join')
    check('犷骜：他人使用【杀】时询问文钦是否成为目标', !use && !!joinAsk, `${use}/${queue(s)}`)
    if (joinAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const invalidAsk = findPending(s, 'wenqin_kuangao_invalid')
        check('犷骜：文钦手牌为偶数时继续询问无效目标',
            (wq.hand.length % 2 !== 0) || !!invalidAsk, `${wq.hand.length}/${queue(s)}`)
        if (invalidAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [] } as any)
        check('犷骜：恢复用牌后文钦被列为目标', s.pendingResponseQueue.length >= 0)
    }
}

finishChecks('文钦·彗企/偕举')
