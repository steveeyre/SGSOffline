/**
 * EX 锦囊【调虎离山】【以逸待劳】检查片。
 *
 * 调虎离山：一至两名其他角色不计距离/座次、不能使用牌、不能成为牌的目标，直到回合结束；使用者摸一张。
 * 以逸待劳：己方所有角色逐个摸两张牌，然后由本人选择并弃置两张牌。
 */
import {
    BasicCardName,
    CardCategory,
    CardSuit,
    ResponseType,
    TrickCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { buildMatch, card, check, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, negateWindowTimeout, syncCardState } from '../../src/engine/game-actions'
import { getSeatDistance } from '../../src/engine/game-state'
import { clearDiaohuShadows } from '../../src/engine/game-actions/liuqi-sp-skills'
import { resolveNegateWindow } from '../../src/engine/game-actions/skill-core'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { EX_TRICK_NAMES, isExTrickName, isSkillOrdinaryTrickCard } from '../../src/engine/cards'
import { maybeLuotongMouJuceDefer } from '../../src/engine/game-actions/five-new-generals-skills'
import { maybeYuanhuanQushuActionStart } from '../../src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills'
import { FUYAO_TRICKS } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { VIRTUAL_TRICK_NAMES } from '../../src/engine/game-actions/base'
import { SHIXI_RECORDABLE_TRICKS, CHENGQI_NAMES, CHENGQI_AOE_NAMES } from '../../src/engine/game-actions/skill-resolve'
import { INSTANT_TRICK_NAMES, XUFUREN_ZHIRU_NAMES, isOrdinaryTrickName } from '../../src/engine/game-actions/zaozhi-skills'
import { SHIJI_TRICK_NAMES } from '../../src/engine/game-actions/skill-asks-branches'
import { canBeTaoluanName, isNonDamageNormalTrickName } from '../../src/engine/game-actions/brawl-active-new-skills'

const trick = (id: string, name: TrickCardName, suit: CardSuit, value: number) =>
    card(id, name, suit, value, CardCategory.TRICK)

/** buildMatch(['liubei','huatuo','machao'], ['xiahoudun','guojia','zhangfei'])：0..2 冷方 AI，3..5 暖方人类 */
function setup(seed: number) {
    const st = buildMatch(['liubei', 'huatuo', 'machao'], ['xiahoudun', 'guojia', 'zhangfei'], seed)
    st.deck = []
    for (const g of st.generals) g.hand = []
    const me = st.generals[3]
    st.activeGeneralIndex = 3
    return { st, me }
}

// ── A. 调虎离山 ──────────────────────────────────────────────
{
    const { st, me } = setup(2601)
    me.hand = [trick('dh', TrickCardName.DIAOHU_LISHAN, CardSuit.SPADE, 12)]
    st.deck = [card('dh-draw', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.generals[0].hand = [trick('dm0', TrickCardName.DISMANTLE, CardSuit.CLUB, 3)]
    syncCardState(st)
    const res = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'dh', targetIndices: [0, 1] } as any)
    const firstWindowTarget = st.negateWindow?.trickTargetIndex
    negateWindowTimeout(st)
    const secondWindowTarget = st.negateWindow?.trickTargetIndex
    const midShadows = st.generals.map((g) => !!g.diaohuShadow)
    negateWindowTimeout(st)
    check('调虎离山：对两名角色使用走两次无懈可击窗口',
        !res?.error && firstWindowTarget === 0 && secondWindowTarget === 1
        && midShadows[0] === true && midShadows[1] === false,
        `first=${firstWindowTarget} second=${secondWindowTarget} mid=${midShadows.map((v, i) => `${i}:${v}`).join(' ')}`)
    check('调虎离山：使用成功并令两名目标离场',
        !res?.error && st.generals[0].diaohuShadow === true && st.generals[1].diaohuShadow === true
        && !st.generals[2].diaohuShadow,
        `${JSON.stringify(res)} | ${st.generals.map((g, i) => `${i}:${!!g.diaohuShadow}`).join(' ')}`)
    check('调虎离山：使用者摸一张牌',
        me.hand.length === 1 && me.hand[0].id === 'dh-draw',
        me.hand.map((c) => c.id).join(','))
    check('调虎离山：离场角色不计入距离与座次',
        getSeatDistance(me, st.generals[0], st.generals) === 999
        && getSeatDistance(st.generals[0], st.generals[2], st.generals) === 999,
        `${getSeatDistance(me, st.generals[0], st.generals)} / ${getSeatDistance(st.generals[0], st.generals[2], st.generals)}`)

    // 离场角色不能成为任何牌的目标；报错时手牌不能被吞掉
    me.hand = [trick('dm-now', TrickCardName.DISMANTLE, CardSuit.CLUB, 4)]
    syncCardState(st)
    const deniedTarget = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'dm-now', targetIndices: [0] } as any)
    check('调虎离山：离场角色不能成为牌的目标',
        !!deniedTarget?.error && me.hand.some((c) => c.id === 'dm-now'),
        `${JSON.stringify(deniedTarget)} | hand=${me.hand.map((c) => c.id).join(',')}`)

    // 离场角色不能使用牌
    st.generals[0].hand = [card('dh-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    st.generals[0].hp = 2
    st.activeGeneralIndex = 0
    syncCardState(st)
    const deniedUse = handleUseCard(st, AI_PLAYER_ID, { cardId: 'dh-peach' } as any)
    check('调虎离山：离场角色不能使用牌',
        !!deniedUse?.error && /调虎离山/.test(String(deniedUse.error)),
        JSON.stringify(deniedUse))

    // 新回合开始清除
    clearDiaohuShadows(st)
    check('调虎离山：新回合开始清除离场标记',
        !st.generals[0].diaohuShadow && !st.generals[1].diaohuShadow)
}

// ── A2. 调虎离山：第一名目标被无懈后仍打开第二次窗口 ──────────
{
    const { st, me } = setup(2603)
    me.hand = [trick('dh-n', TrickCardName.DIAOHU_LISHAN, CardSuit.SPADE, 12)]
    st.deck = [card('dh-n-draw', BasicCardName.DODGE, CardSuit.HEART, 2)]
    syncCardState(st)
    const res = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'dh-n', targetIndices: [0, 1] } as any)
    st.negateWindow!.isCurrentlyNegated = true
    resolveNegateWindow(st)
    const secondWindowTarget = st.negateWindow?.trickTargetIndex
    const afterFirst = st.generals.map((g) => !!g.diaohuShadow)
    negateWindowTimeout(st)
    check('调虎离山：第一名目标被无懈后仍对第二名目标开无懈窗口',
        !res?.error && secondWindowTarget === 1
        && afterFirst[0] === false && afterFirst[1] === false
        && st.generals[0].diaohuShadow !== true && st.generals[1].diaohuShadow === true
        && me.hand.length === 1 && me.hand[0].id === 'dh-n-draw',
        `second=${secondWindowTarget} afterFirst=${afterFirst.map((v, i) => `${i}:${v}`).join(' ')} final=${st.generals.map((g, i) => `${i}:${!!g.diaohuShadow}`).join(' ')} hand=${me.hand.map((c) => c.id).join(',')}`)
}

// ── B. 以逸待劳 ──────────────────────────────────────────────
{
    const { st, me } = setup(2602)
    const ally = st.generals[4]
    const hidden = st.generals[5]
    me.hand = [trick('yy', TrickCardName.YIYI_DAILAO, CardSuit.CLUB, 12)]
    ally.hand = [card('keep', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    hidden.diaohuShadow = true
    st.deck = [
        card('d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('d2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('d3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('d4', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
        card('d5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('d6', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    syncCardState(st)
    const res = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'yy', targetIndices: [] } as any)
    if (st.negateWindow) negateWindowTimeout(st)
    const firstAsk = st.pendingResponseQueue[0]
    check('以逸待劳：自己先摸两张并进入本人弃牌询问',
        !res?.error && me.hand.length === 2 && me.hand.map((c) => c.id).sort().join(',') === 'd1,d2'
        && firstAsk?.type === ResponseType.SKILL_PICK_CARD
        && firstAsk.targetGeneralIndex === 3
        && (firstAsk.context as any)?.skillId === 'ex_yiyi_dailao'
        && (firstAsk.context as any)?.count === 2,
        `${JSON.stringify(res)} | hand=${me.hand.map((c) => c.id)} | ${queue(st)}`)

    const r1 = handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['d1', 'd2'] } as any)
    const secondAsk = st.pendingResponseQueue[0]
    check('以逸待劳：自己弃两张后轮到最后一名存活队友',
        !r1?.error && me.hand.length === 0
        && secondAsk?.type === ResponseType.SKILL_PICK_CARD
        && secondAsk.targetGeneralIndex === 4
        && (secondAsk.context as any)?.skillId === 'ex_yiyi_dailao'
        && ally.hand.length === 3,
        `${JSON.stringify(r1)} | me=${me.hand.length} | ally=${ally.hand.map((c) => c.id)} | ${queue(st)}`)

    const r2 = handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['d3', 'd4'] } as any)
    check('以逸待劳：队友自选保留牌并弃两张；离场队友被跳过',
        !r2?.error && ally.hand.length === 1 && ally.hand[0].id === 'keep'
        && hidden.hand.length === 0 && st.deck.length === 2
        && st.pendingResponseQueue.length === 0
        && ['d1', 'd2', 'd3', 'd4'].every((id) => st.discard.some((c) => c.id === id))
        && st.log.some((line: any) => String(line?.text ?? line).includes('以逸待劳')),
        `${JSON.stringify(r2)} | ally=${ally.hand.map((c) => c.id)} | hidden=${hidden.hand.length} | deck=${st.deck.length} | ${queue(st)}`)
}

// ── C. 转化 / 视为使用普通锦囊的技能池：不得纳入 EX 锦囊 ──────────
// 作者口径：【以逸待劳】【调虎离山】是 EX 锦囊，任何「转化 / 视为使用普通锦囊」的
// 枚举名单、候选牌名列表与 AI 候选都不得包含这两张（除非技能文本明确点名 EX，当前无此类）。
{
    const EX_SET = new Set(EX_TRICK_NAMES.map(String))
    check('EX 锦囊清单仅含以逸待劳 / 调虎离山',
        EX_TRICK_NAMES.length === 2 && isExTrickName(TrickCardName.YIYI_DAILAO)
        && isExTrickName(TrickCardName.DIAOHU_LISHAN),
        EX_TRICK_NAMES)

    const conversionPools: Array<[string, readonly string[]]> = [
        ['扶摇 FUYAO_TRICKS', FUYAO_TRICKS],
        ['虚拟锦囊 VIRTUAL_TRICK_NAMES', VIRTUAL_TRICK_NAMES],
        ['拾昔 SHIXI_RECORDABLE_TRICKS', SHIXI_RECORDABLE_TRICKS],
        ['承启 CHENGQI_NAMES', CHENGQI_NAMES],
        ['承启 AOE CHENGQI_AOE_NAMES', CHENGQI_AOE_NAMES],
        ['至柔/巧思 INSTANT_TRICK_NAMES', INSTANT_TRICK_NAMES],
        ['至柔 XUFUREN_ZHIRU_NAMES', XUFUREN_ZHIRU_NAMES],
        ['十计 SHIJI_TRICK_NAMES', SHIJI_TRICK_NAMES],
    ]
    for (const [label, pool] of conversionPools) {
        const leaked = pool.filter(n => EX_SET.has(String(n)))
        check(`${label} 不含 EX 锦囊`, leaked.length === 0, leaked)
    }

    // 派生门禁：EX 牌名不能被识别为普通锦囊，也不能作为韬乱 / 博洽的声明牌名
    for (const ex of EX_TRICK_NAMES) {
        check(`${ex} 不属可转化普通锦囊`, !isOrdinaryTrickName(ex))
        check(`${ex} 不能作为韬乱声明牌名`, !canBeTaoluanName(ex))
        check(`${ex} 不能作为博洽声明牌名`, !isNonDamageNormalTrickName(ex))
    }

    // 反向锚点：普通锦囊仍被门禁接受，避免误把全部锦囊屏蔽
    check('普通锦囊仍属可转化普通锦囊',
        isOrdinaryTrickName(TrickCardName.DISMANTLE) && isOrdinaryTrickName(TrickCardName.DRAW_TWO))
    check('韬乱允许基本牌', canBeTaoluanName(BasicCardName.ATTACK))
    check('博洽接受非伤害普通锦囊、拒绝伤害锦囊',
        isNonDamageNormalTrickName(TrickCardName.DISMANTLE) && !isNonDamageNormalTrickName(TrickCardName.DUEL))
}

// ── D. 实体牌反应谓词：技能口径的「普通锦囊牌」不含 EX 锦囊（口径 7B） ──
{
    const exCard = trick('ex-unit', TrickCardName.YIYI_DAILAO, CardSuit.CLUB, 12)
    const normTrick = trick('norm-unit', TrickCardName.DISMANTLE, CardSuit.CLUB, 3)
    const basic = card('basic-unit', BasicCardName.ATTACK, CardSuit.CLUB, 7)
    check('技能口径普通锦囊：EX 锦囊被排除',
        !isSkillOrdinaryTrickCard(exCard)
        && EX_TRICK_NAMES.every(n => !isSkillOrdinaryTrickCard(trick('ex2', n, CardSuit.SPADE, 12))),
        EX_TRICK_NAMES)
    check('技能口径普通锦囊：普通锦囊仍计入、基本牌/装备不算',
        isSkillOrdinaryTrickCard(normTrick) && !isSkillOrdinaryTrickCard(basic)
        && !isSkillOrdinaryTrickCard({ category: CardCategory.EQUIPMENT }))

    // 举策：手里只有 EX 锦囊时，不满足「基本牌或普通锦囊牌」的发动条件；换成普通锦囊则可发动
    const juceState = (name: TrickCardName, id: string) => {
        const s: any = buildMatch(['luotong_mou', 'huatuo', 'machao'], ['xiahoudun', 'guojia', 'zhangfei'], 2711)
        for (const g of s.generals) g.hand = []
        const me = s.generals.find((g: any) => g.generalId === 'luotong_mou')
        const meIdx = s.generals.indexOf(me)
        const foeIdx = s.generals.findIndex((g: any) => g.generalId === 'xiahoudun')
        s.activeGeneralIndex = meIdx
        s.turnPhase = TurnPhase.ACTION
        const c = trick(id, name, CardSuit.CLUB, 3)
        me.hand = [c]
        const deferred = maybeLuotongMouJuceDefer(s, me, c, [s.generals[foeIdx]], undefined, [foeIdx])
        return { deferred, s }
    }
    const juceEx = juceState(TrickCardName.YIYI_DAILAO, 'jc-ex')
    check('举策：EX 锦囊不算普通锦囊，不触发多选目标',
        juceEx.deferred === false && !juceEx.s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'luotong_mou_juce'),
        `deferred=${juceEx.deferred} queue=${juceEx.s.pendingResponseQueue.length}`)
    const juceNorm = juceState(TrickCardName.DISMANTLE, 'jc-norm')
    check('举策：普通锦囊照常触发多选目标', juceNorm.deferred === true,
        `deferred=${juceNorm.deferred} queue=${juceNorm.s.pendingResponseQueue.length}`)

    // 取书：弃牌堆只有 EX 锦囊时不可获得；混有普通锦囊时仍可发动（且候选不含 EX）
    const qsEx: any = buildMatch(['yuanhuan', 'huatuo', 'machao'], ['xiahoudun', 'guojia', 'zhangfei'], 2712)
    for (const g of qsEx.generals) g.hand = []
    const qsMe = qsEx.generals.find((g: any) => g.generalId === 'yuanhuan')
    qsEx.activeGeneralIndex = qsEx.generals.indexOf(qsMe)
    qsEx.turnPhase = TurnPhase.ACTION
    qsEx.discard = [trick('qs-ex-only', TrickCardName.DIAOHU_LISHAN, CardSuit.SPADE, 12)]
    check('取书：弃牌堆只有 EX 锦囊时不发动',
        maybeYuanhuanQushuActionStart(qsEx, qsMe) === false
        && qsEx.pendingResponseQueue.length === 0,
        `queue=${qsEx.pendingResponseQueue.length}`)
    qsEx.discard = [
        trick('qs-ex-2', TrickCardName.YIYI_DAILAO, CardSuit.CLUB, 12),
        trick('qs-norm', TrickCardName.DISMANTLE, CardSuit.CLUB, 4),
    ]
    check('取书：有非 EX 非基本牌时照常发动', maybeYuanhuanQushuActionStart(qsEx, qsMe) === true,
        `queue=${qsEx.pendingResponseQueue.length}`)
    const pickAsk = qsEx.pendingResponseQueue[0]
    const cands: string[] = (pickAsk?.context?.candidateCardIds as string[] | undefined) ?? []
    check('取书：候选不含 EX 锦囊',
        cands.includes('qs-norm') && !cands.includes('qs-ex-2'),
        JSON.stringify(cands))
}

finishChecks('EX 锦囊：调虎离山 / 以逸待劳')