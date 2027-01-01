/**
 * 主动发动技能的人工选项窗口「取消/放弃」出口回归：
 * 讽言（模式窗）/ 秉正 / 怀异（双色窗）/ 排异 / 翦灭 / 胆守 / 献图 / 诛害（牌名窗）。
 * 要求：窗口选项里必须有明确的取消/放弃动作；选取消后不消耗手牌/次数/“权”/牌堆，且不残留 pending。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function prep(ownerId: string, seed: number): any {
    const s: any = build([ownerId, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.deck = Array.from({ length: 30 }, (_, i) => basic(`ck-d${i}`))
    return s
}

const hasDecline = (p: any): boolean => {
    const opts = (p?.context as any)?.options
    return Array.isArray(opts) && opts.some((o: any) => o.action === 'decline' || o.action === 'cancel')
}

// ── 讽言（丁夫人）：模式窗取消不消耗本回合次数、不改手牌 ──
{
    const s = prep('dingfuren', 9811)
    const ding = s.generals[3]
    const target = s.generals[4]
    ding.hp = 3
    target.hp = 3
    ding.hand = [basic('fy-a', BasicCardName.DODGE), basic('fy-b', BasicCardName.ATTACK, CardSuit.SPADE)]
    target.hand = [basic('fy-t1')]
    handleUseSkill(s, ding.playerId, { skillId: 'dingfuren_fengyan' } as any)
    const mode = findPending(s, 'dingfuren_fengyan_mode')
    check('讽言：模式窗含取消出口', hasDecline(mode), mode?.context?.options)
    handleRespond(s, ding.playerId, { action: 'decline' } as any)
    check('讽言：取消后不消耗手牌与次数、无残留询问',
        ding.hand.length === 2
        && ding.dingfurenFengyanHandTurn !== s.turnSerial
        && ding.dingfurenFengyanSlashTurn !== s.turnSerial
        && !ding.skillsUsedThisTurn.includes('dingfuren_fengyan')
        && !findPending(s, 'dingfuren_fengyan_mode')
        && !findPending(s, 'dingfuren_fengyan_target'),
        { hand: ding.hand.map((c: any) => c.id), used: ding.skillsUsedThisTurn, queue: queue(s) })
}

// ── 秉正（董允）：选项窗取消不摸不弃、不计入本回合已发动 ──
{
    const s = prep('dongyun', 9812)
    const dy = s.generals[3]
    const target = s.generals[4]
    dy.hp = 3
    target.hp = 3
    dy.hand = [basic('bz-d1')]
    target.hand = [basic('bz-t1'), basic('bz-t2'), basic('bz-t3'), basic('bz-t4')]
    const deckBefore = s.deck.length
    handleUseSkill(s, dy.playerId, { skillId: 'dongyun_bingzheng', targetIndices: [4] } as any)
    const ask = findPending(s, 'dongyun_bingzheng')
    check('秉正：选项窗含取消出口', hasDecline(ask), ask?.context?.options)
    handleRespond(s, dy.playerId, { action: 'decline' } as any)
    check('秉正：取消后不摸不弃、不计入本回合已发动、无残留询问',
        dy.hand.length === 1 && target.hand.length === 4 && s.deck.length === deckBefore
        && !dy.skillsUsedThisTurn.includes('dongyun_bingzheng')
        && !findPending(s, 'dongyun_bingzheng'),
        { dy: dy.hand.length, th: target.hand.length, used: dy.skillsUsedThisTurn, queue: queue(s) })
}

// ── 怀异（界公孙渊）：双色选项窗取消不展示、不消耗本阶段限次 ──
{
    const s = prep('gongsunyuan_jie', 9813)
    const gy = s.generals[3]
    gy.hp = 4
    gy.hand = [basic('hy-r1', BasicCardName.DODGE, CardSuit.HEART), basic('hy-b1', BasicCardName.ATTACK, CardSuit.SPADE)]
    const deckBefore = s.deck.length
    handleUseSkill(s, gy.playerId, { skillId: 'gongsunyuan_jie_huaiyi' } as any)
    const ask = findPending(s, 'gongsunyuan_jie_huaiyi')
    check('怀异：双色选项窗含取消出口', hasDecline(ask), ask?.context?.options)
    handleRespond(s, gy.playerId, { action: 'decline' } as any)
    check('怀异：取消后不展示、不消耗本阶段限次、不摸牌、无残留询问',
        gy.hand.length === 2 && (gy.huaiyiUsesPhase ?? 0) === 0 && s.deck.length === deckBefore
        && !findPending(s, 'gongsunyuan_jie_huaiyi'),
        { hand: gy.hand.length, uses: gy.huaiyiUsesPhase, queue: queue(s) })
}

// ── 排异（界钟会）：选项窗取消不移去“权”、不消耗次数 ──
{
    const s = prep('zhonghui_jie', 9814)
    const zh = s.generals[3]
    const target = s.generals[4]
    zh.hp = 4
    zh.hand = [basic('py-h1'), basic('py-h2')]
    zh.generalPile = [basic('py-quan-1')]
    zh.acquiredSkills = ['zhonghui_paiyi']
    target.hand = [basic('py-t1')]
    const deckBefore = s.deck.length
    handleUseSkill(s, zh.playerId, { skillId: 'zhonghui_paiyi', targetIndices: [4] } as any)
    const ask = findPending(s, 'zhonghui_paiyi')
    check('排异：选项窗含取消出口', hasDecline(ask), ask?.context?.options)
    handleRespond(s, zh.playerId, { action: 'decline' } as any)
    check('排异：取消后不移去“权”、不消耗次数、无残留询问',
        zh.generalPile.length === 1 && zh.generalPile[0].id === 'py-quan-1'
        && zh.hand.length === 2 && (zh.paiyiUsesPhase ?? 0) === 0
        && !zh.skillsUsedThisTurn.includes('zhonghui_paiyi')
        && s.deck.length === deckBefore && target.hand.length === 1
        && !findPending(s, 'zhonghui_paiyi'),
        { pile: zh.generalPile.length, hand: zh.hand.length, queue: queue(s) })
}

// ── 翦灭（界张春华）：颜色选项窗取消不弃牌、不消耗次数 ──
{
    const s = prep('zhangchunhua_jie', 9815)
    const zc = s.generals[3]
    const target = s.generals[4]
    zc.hand = [basic('jm-r1', BasicCardName.DODGE, CardSuit.HEART), basic('jm-b1', BasicCardName.ATTACK, CardSuit.SPADE)]
    target.hand = [basic('jm-t1', BasicCardName.DODGE, CardSuit.DIAMOND), basic('jm-t2', BasicCardName.ATTACK, CardSuit.CLUB)]
    handleUseSkill(s, zc.playerId, { skillId: 'zhangchunhua_jianmie', targetIndices: [4] } as any)
    const ask = findPending(s, 'zhangchunhua_jianmie')
    check('翦灭：颜色选项窗含取消出口', hasDecline(ask), ask?.context?.options)
    handleRespond(s, zc.playerId, { action: 'decline' } as any)
    check('翦灭：取消后双方手牌不变、不消耗次数、不产生对方选色窗',
        zc.hand.length === 2 && target.hand.length === 2
        && !zc.skillsUsedThisTurn.includes('zhangchunhua_jianmie')
        && !findPending(s, 'zhangchunhua_jianmie_opp'),
        { zh: zc.hand.length, th: target.hand.length, queue: queue(s) })
}

// ── 胆守（界朱然）：选项窗取消不执行任何项、不消耗次数 ──
{
    const s = prep('zhuran_jie', 9816)
    const zr = s.generals[3]
    const target = s.generals[4]
    zr.hand = [basic('ds-h1'), basic('ds-h2')]
    target.hp = 3
    target.hand = [basic('ds-t1')]
    handleUseSkill(s, zr.playerId, { skillId: 'zhuran_danshou', targetIndices: [4] } as any)
    const ask = findPending(s, 'zhuran_danshou')
    check('胆守：选项窗含取消出口', hasDecline(ask), ask?.context?.options)
    handleRespond(s, zr.playerId, { action: 'decline' } as any)
    check('胆守：取消后不弃牌不造成伤害、不消耗次数、无残留询问',
        zr.hand.length === 2 && target.hand.length === 1 && target.hp === 3
        && (zr.danshouItems ?? []).length === 0 && !zr.skillsUsedThisTurn.includes('zhuran_danshou')
        && !findPending(s, 'zhuran_danshou'),
        { zh: zr.hand.length, th: target.hand.length, items: zr.danshouItems, queue: queue(s) })
}

// ── 献图（界张松）：出牌阶段开始时的选项窗含取消出口，取消不摸不交 ──
{
    const st: any = build(['zhangsong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9817)
    const zs = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 0
    st.activePlayerFaction = Faction.COOL
    st.turnSerial = 1
    zs.hand = [basic('xt-zs1')]
    st.generals[0].hand = [basic('xt-cc1', BasicCardName.DODGE, CardSuit.CLUB)]
    st.deck = Array.from({ length: 10 }, (_, i) => basic(`xt-d${i}`, BasicCardName.ATTACK, CardSuit.SPADE))
    beginActionPhase(st, st.generals[0])
    const ask = findPending(st, 'zhangsong_xiantu')
    check('献图：出牌阶段开始的选项窗含取消出口', hasDecline(ask), ask?.context?.options)
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('献图：取消后不摸牌不交牌、无残留询问',
            zs.hand.length === 1 && zs.hand[0].id === 'xt-zs1'
            && st.generals[0].hand.length === 1 && st.deck.length === 10
            && !findPending(st, 'zhangsong_xiantu'),
            { zs: zs.hand.map((c: any) => c.id), cc: st.generals[0].hand.length, queue: queue(st) })
    }
}

// ── 诛害（界徐庶）：牌名选项窗含取消出口，取消不进入选牌、不耗手牌 ──
{
    const s: any = build(['xushu', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 9818)
    const xs = s.generals[3]
    xs.hand = [basic('zhc-a'), basic('zhc-b', BasicCardName.PEACH)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xushu_zhuhai', skillName: '诛害', xushu_zhuhai_targetIndex: 0 },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const choice = findPending(s, 'xushu_zhuhai_choice')
    check('诛害：牌名选项窗含取消出口', hasDecline(choice), choice?.context?.options)
    if (choice) {
        s.pendingResponseQueue = [choice]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('诛害：取消后不进入选牌、手牌不变、无残留询问',
            xs.hand.length === 2 && !findPending(s, 'xushu_zhuhai_choice')
            && !findPending(s, 'xushu_zhuhai_pick') && s.pendingResponseQueue.length === 0,
            { hand: xs.hand.map((c: any) => c.id), queue: queue(s) })
    }
}

// ── 至柔（徐夫人）：经技能入口弹出的选项窗取消，不消耗【闪】也不记一次发动 ──
{
    const s = prep('xufuren', 9819)
    const xf = s.generals[3]
    xf.hand = [basic('zr-c-d')]
    const rZr = handleUseSkill(s, xf.playerId, {
        skillId: 'xufuren_zhiro', cardIds: ['zr-c-d'], extra: { xufurenAs: BasicCardName.PEACH },
    } as any)
    const ask = findPending(s, 'xufuren_zhiro_disable')
    const opts = (ask?.context as any)?.options ?? []
    check('至柔：技能入口弹出的选项窗含取消出口', !!ask && opts.some((o: any) => o.action === 'cancel'), { rZr, opts })
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, xf.playerId, { action: 'cancel' } as any)
        check('至柔：经技能按钮取消后不消耗【闪】、不封技能、不记入已发动、无残留询问',
            xf.hand.length === 1 && xf.hand[0].id === 'zr-c-d'
            && xf.xufurenDisableSkill === undefined
            && !xf.skillsUsedThisTurn.includes('xufuren_zhiro')
            && !findPending(s, 'xufuren_zhiro_disable'),
            { hand: xf.hand.map((c: any) => c.id), used: xf.skillsUsedThisTurn, queue: queue(s) })
    }
}

// ── 巧思（马钧）：经技能入口弹出的选项窗取消，不转化也不记一次发动 ──
{
    const s = prep('majun', 9820)
    const mj = s.generals[3]
    mj.hand = [basic('qs-c-a', BasicCardName.ATTACK, CardSuit.SPADE)]
    const rQs = handleUseSkill(s, mj.playerId, { skillId: 'majun_qiaosi', cardIds: ['qs-c-a'] } as any)
    const ask = findPending(s, 'majun_qiaosi_name')
    const opts = (ask?.context as any)?.options ?? []
    check('巧思：技能入口弹出的选项窗含取消出口', !!ask && opts.some((o: any) => o.action === 'cancel'), { rQs, opts })
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, mj.playerId, { action: 'cancel' } as any)
        check('巧思：经技能按钮取消后不消耗手牌、不记入已发动、无残留询问',
            mj.hand.length === 1 && mj.hand[0].id === 'qs-c-a'
            && !mj.skillsUsedThisTurn.includes('majun_qiaosi')
            && !findPending(s, 'majun_qiaosi_name'),
            { hand: mj.hand.map((c: any) => c.id), used: mj.skillsUsedThisTurn, queue: queue(s) })
    }
}

finishChecks('第三十八批主动技能选项窗口取消出口回归')
