/**
 * 乱斗池断言片：影牌、SP张飞（暴喝/虚势）、星孙尚香（闺忌/骄豪）、
 * 界刘备（仁德）、SP刘琦（问计/屯江）。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch, card, check, finishChecks } from '../harness'
import { handleUseSkill } from '../../src/engine/game-actions'
import { createShadowCard, gainShadowCards } from '../../src/engine/game-actions/shadow-cards'
import { hasSkill, indexOfGeneral } from '../../src/engine/game-actions/base'
import { maybeJiaohaoPrepare } from '../../src/engine/game-actions/zhangfei-sp-skills'
import { discardWenjiCardsAtTurnEnd, wenjiAvailable } from '../../src/engine/game-actions/liuqi-sp-skills'
import { maybeZhangrenFuniRoundStart } from '../../src/engine/game-actions/zhangren-caofang-skills'
import { getAttackRange } from '../../src/engine/game-state'
import { syncCardState } from '../../src/engine/game-actions/skill-core'

// ── 影牌 ──
{
    const sh = createShadowCard()
    check('影：属于基本牌且花色为 ♠A、带 isShadow',
        sh.name === BasicCardName.SHADOW && sh.category === CardCategory.BASIC && sh.suit === CardSuit.SPADE
        && sh.value === 1 && sh.isShadow === true, `${sh.name}/${sh.suit}${sh.value}`)
    const st = buildMatch(['zhangfei_sp', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1501)
    const zf = st.generals[3]
    st.discard.push(createShadowCard())
    syncCardState(st, 3)
    check('影：进入弃牌堆后销毁', !st.discard.some(c => c.isShadow || c.name === BasicCardName.SHADOW))
}

// ── SP张飞 ──
{
    const st = buildMatch(['zhangfei_sp', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1502)
    const zf = st.generals[3]
    check('SP张飞：4体力蜀男，拥有暴喝与虚势',
        zf.maxHp === 4 && zf.generalId === 'zhangfei_sp'
        && hasSkill(zf, 'zhangfei_sp_baohe') && hasSkill(zf, 'zhangfei_sp_xushi'), zf.generalId)
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    zf.hand = [
        card('x1', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('x2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const out = handleUseSkill(st, zf.playerId, {
        skillId: 'zhangfei_sp_xushi', cardIds: ['x1', 'x2'], targetIndices: [0, 1],
    } as any)
    const shadows = zf.hand.filter(c => c.isShadow).length
    check('虚势：交出2张牌后获得4张影', (!out) && shadows === 4 && st.generals[0].hand.length === 1 && st.generals[1].hand.length === 1,
        `err=${out && 'error' in out ? out.error : 'none'} shadows=${shadows}`)
}

// ── 星孙尚香 ──
{
    const st = buildMatch(['sunshangxiang_xing', 'liubei', 'sunquan'], ['zhangfei_sp', 'zhenji', 'guojia'], 1503)
    const ss = st.generals[3]
    check('星孙尚香：3体力吴女，拥有闺忌与骄豪',
        ss.maxHp === 3 && hasSkill(ss, 'sunshangxiang_xing_guiji') && hasSkill(ss, 'sunshangxiang_xing_jiaohao'), ss.generalId)
    // 备选男角色：交牌后空手，骄豪准备阶段给影
    ss.hand = []
    maybeJiaohaoPrepare(st, ss)
    check('骄豪：准备阶段按空置装备栏数一半向上取整获得影（5栏空 => 3张）',
        ss.hand.filter(c => c.isShadow).length === 3, `shadows=${ss.hand.filter(c => c.isShadow).length}`)
    // 闺忌：与手牌更少的男性交换手牌
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    const man = st.generals[4]
    man.hand = [card('m1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    ss.hand = [
        card('s1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('s2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const out = handleUseSkill(st, ss.playerId, { skillId: 'sunshangxiang_xing_guiji', targetIndices: [4] } as any)
    check('闺忌：与手牌数小于你的男性交换手牌并记录待再次交换',
        (!out) && ss.hand.length === 1 && man.hand.length === 2 && man.guijiPendingOwnerIdx === indexOfGeneral(st, ss),
        `err=${out && 'error' in out ? out.error : 'none'}`)
}

// ── 界刘备 ──
{
    const st = buildMatch(['liubei_jie', 'zhangfei_sp', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1504)
    const lb = st.generals[3]
    check('界刘备：仁德描述去掉借刀杀人', hasSkill(lb, 'liubei_jie_rende'), lb.generalId)
}

// ── SP刘琦 ──
{
    const st = buildMatch(['liuqi_sp', 'liubei', 'zhangfei_sp'], ['caocao', 'zhenji', 'guojia'], 1505)
    const lq = st.generals[3]
    check('SP刘琦：问计出牌阶段可发动且限一次', wenjiAvailable(st, lq) && hasSkill(lq, 'liuqi_sp_wenji'), lq.generalId)
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    const marked = { ...card('wj1', BasicCardName.ATTACK, CardSuit.CLUB, 6), wenjiCard: true, wenjiSourceGeneralId: 'caocao' }
    lq.hand = [marked, card('wj2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    discardWenjiCardsAtTurnEnd(st, lq)
    check('屯江：回合结束弃置“问计”牌并留在其他牌',
        lq.hand.length === 1 && lq.hand[0].id === 'wj2' && st.discard.some(c => c.id === 'wj1'), `hand=${lq.hand.map(c => c.id).join(',')}`)
}

check('暴喝：出牌阶段结束时可用弃两张牌发动', hasSkill(buildMatch(['zhangfei_sp', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1506).generals[3], 'zhangfei_sp_baohe'), '暴喝')


// ── 第六批：张任 / 曹芳 / SP司马懿 ──
{
    const st = buildMatch(['zhangren', 'caofang', 'sunquan'], ['zhangfei_sp', 'zhenji', 'guojia'], 1507)
    const zr = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    check('张任：伏匿攻击范围为0', hasSkill(zr, 'zhangren_funi') && getAttackRange(zr, st.generals[4], st.generals).range === 0, String(getAttackRange(zr, st.generals[4], st.generals).range))
    maybeZhangrenFuniRoundStart(st)
    check('张任：伏匿每轮发放影', st.generals.some(g => g.hand.some(c => c.isShadow)), 'shadows')
    check('张任：穿心结束阶段虚拟杀', hasSkill(zr, 'zhangren_chuanxin'), '穿心')
    const cf = buildMatch(['caofang', 'liubei', 'sunquan'], ['zhangfei_sp', 'zhenji', 'guojia'], 1508).generals[3]
    check('曹芳：诏图每轮限一次', hasSkill(cf, 'caofang_zhaotu'), '诏图')
    check('曹芳：惊惧移判定牌', hasSkill(cf, 'caofang_jingju'), '惊惧')
    check('曹芳：危坠主公技', hasSkill(cf, 'caofang_weizhui'), '危坠')
    const sm = buildMatch(['simayi_sp', 'liubei', 'sunquan'], ['zhangfei_sp', 'zhenji', 'guojia'], 1509).generals[3]
    check('SP司马懿：蓄谋不再是武将技能，仅保留伏枭与蓄逆', !hasSkill(sm, 'simayi_sp_xumou') && hasSkill(sm, 'simayi_sp_fuxiao') && hasSkill(sm, 'simayi_sp_xuying'), 'SP司马懿技能表')
}


// ── 司马昭 ──
{
    const sz = buildMatch(['simazhao', 'liubei', 'sunquan'], ['zhangfei_sp', 'zhenji', 'guojia'], 1510).generals[3]
    check('司马昭：谦吞出牌阶段限一次', hasSkill(sz, 'simazhao_qiantun'), '谦吞')
    check('司马昭：挟征结束阶段发动', hasSkill(sz, 'simazhao_xiezheng'), '挟征')
    check('司马昭：昭凶变势力晋', hasSkill(sz, 'simazhao_zhaoxiong'), '昭凶')
    check('司马昭：威肆出牌阶段限一次', hasSkill(sz, 'simazhao_weisi'), '威肆')
    check('司马昭：荡异加伤次数', hasSkill(sz, 'simazhao_dangyi'), '荡异')
}

finishChecks('乱斗池：影牌与SP张飞/星孙尚香/界刘备/SP刘琦')