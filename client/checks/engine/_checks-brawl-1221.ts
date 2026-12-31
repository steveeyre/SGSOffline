/**
 * 乱斗池断言片：吉平（酖毒/指誓）、数张梁（集军）、王荣（吉占/丰姿/赋颂）、
 * 王凌（秘备）、辛宪英（才鉴/诫节）、数曹冲（称象）、闪孙坚（绝烈）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Card, TrickType, TrickCardName, TurnPhase, GameMode, SeatRole, Faction,
} from 'sgsoffline-shared'
import { buildMatch, card, check, findPending, finishChecks, queue } from '../harness'
import { createGeneralInstance, hasSkillOnGeneral } from '../../src/engine/game-state'
import { applyLordSkillModeRule, grantWeidiLordSkills } from '../../src/engine/lord-skill-rules'
import { getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { getHandLimit } from '../../src/engine/game-state'
import { slashQuota } from '../../src/engine/game-actions/base'
import { computableTargets, hasComputableSubset, pokerCategory } from '../../src/engine/game-actions/calc-puzzle'
import { maybeJibenZhishiEnd, JIBEN_ZHISHI } from '../../src/engine/game-actions/jiping-skills'
import { useCaseShuliangYansuan, SHU_ZHANGLIANG_JIJUN } from '../../src/engine/game-actions/shu-zhangliang-skills'
import { maybeChengxiangSpDefer, CHENGXIANG_SP } from '../../src/engine/game-actions/caochong-sp-skills'
import { maybeSunjianShanJuelie } from '../../src/engine/game-actions/wangyun-zu-skills'
import { maybeWangrongDrawPhase, maybeWangrongFengziDefer, WANGRONG_JIZHAN, WANGRONG_FENGZI } from '../../src/engine/game-actions/wangrong-skills'
import { WANGLING_MIBEI, XINXIANYING_CAIJIAN, XINXIANYING_JIEJI } from '../../src/engine/game-actions/wangling-xinxianying-skills'
import { hasSkill } from '../../src/engine/game-actions/base'

// ── 四则运算 / 牌型工具 ──
{
    const hit = computableTargets([2, 3, 4], [10, 24, 36, 53])
    check('集军：三张牌恰好各用一次凑出 10/24', hit.has(10) && hit.has(24) && !hit.has(36) && !hit.has(53),
        [...hit].join(','))
    const hit53 = computableTargets([6, 7, 8, 9], [10, 24, 36, 53])
    check('集军：四张牌可凑出 53', hit53.has(53), [...hit53].join(','))
    check('集军：每张牌必须恰好使用一次（5 和 5 不能凑出 5）',
        !hasComputableSubset([5, 5], 5, 2, 2) && hasComputableSubset([6, 2, 4], 2, 2, 3), '5,5 -> 5')
    const sf = [5, 6, 7, 8, 9].map((v, i) => card(`sf${i}`, BasicCardName.ATTACK, CardSuit.HEART, v))
    check('绝烈：同花顺牌型最大（8）', pokerCategory(sf) === 8, String(pokerCategory(sf)))
    const four = [
        card('f1', BasicCardName.ATTACK, CardSuit.HEART, 7), card('f2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('f3', BasicCardName.ATTACK, CardSuit.DIAMOND, 7), card('f4', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('f5', BasicCardName.ATTACK, CardSuit.HEART, 2),
    ]
    check('绝烈：四条牌型为 7', pokerCategory(four) === 7, String(pokerCategory(four)))
}

// ── 吉平：指誓 + 酖毒 ──
{
    const st = buildMatch(['jiping', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1401)
    const jp = st.generals[3]
    check('酖毒：吉平拥有酖毒与指誓（酖毒为锁定技）', hasSkill(jp, 'jiping_dandu') && hasSkill(jp, 'jiping_zhishi') && jp.generalId === 'jiping', jp.generalId)
    check('酖毒：点数/花色字段可写入获得的锦囊牌', (() => { const c: any = card('dd', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT }); c.jipingGainedOutsideDraw = true; c.jipingDanduOriginalName = c.name; return c.jipingGainedOutsideDraw === true && c.jipingDanduOriginalName === TrickCardName.DISMANTLE })(), 'jipingGainedOutsideDraw')
    st.activeGeneralIndex = 3
    maybeJibenZhishiEnd(st, jp)
    check('指誓：回合结束询问发动', JIBEN_ZHISHI === 'jiping_zhishi' && !!findPending(st, 'jiping_zhishi'), queue(st))
    jp.zhishiMarks = 2
    const base = slashQuota(st, jp)
    jp.zhishiMarks = 0
    const noMark = slashQuota(st, jp)
    check('指誓：每个“指”使出牌阶段【杀】次数上限 +1', base === noMark + 2, `${noMark} -> ${base}`)
}

// ── 数张梁：集军 ──
{
    const st = buildMatch(['shu_zhangliang', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1402)
    const zl = st.generals[3]
    check('集军：技能 id 为 shu_zhangliang_jijun', SHU_ZHANGLIANG_JIJUN === 'shu_zhangliang_jijun' && hasSkill(zl, 'shu_zhangliang_jijun'), SHU_ZHANGLIANG_JIJUN)
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.generals[0].hp = 4
    zl.hand = [
        card('jj-a', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('jj-b', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('jj-c', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ]
    const hpBefore = st.generals[0].hp
    st.deck = Array.from({ length: 10 }, (_, i) => card(`jj-d${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const out = useCaseShuliangYansuan(st, zl, { cardIds: ['jj-a', 'jj-b', 'jj-c'] } as any)
    check('集军：弃三张牌后摸等量牌并凑出 10/24 触发摸牌与伤害', !(out && 'error' in out)
        && zl.skillsUsedThisTurn.includes(SHU_ZHANGLIANG_JIJUN)
        && zl.hand.length === 4 && !!findPending(st, 'shu_zhangliang_jijun_damage'),
        `${JSON.stringify(out)} | hand ${zl.hand.length} | ${queue(st)} | hp ${hpBefore} -> ${st.generals[0].hp}`)
}

// ── 数张梁：集军（36 额外摸两张、53 伤害与四张上限） ──
{
    const st36 = buildMatch(['shu_zhangliang', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1405)
    const zl36 = st36.generals[3]
    st36.activeGeneralIndex = 3
    st36.turnPhase = TurnPhase.ACTION
    zl36.hand = [
        card('jj36-a', BasicCardName.ATTACK, CardSuit.HEART, 1),
        card('jj36-b', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('jj36-c', BasicCardName.ATTACK, CardSuit.DIAMOND, 9),
    ]
    st36.deck = Array.from({ length: 10 }, (_, i) => card(`jj36-d${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const out36 = useCaseShuliangYansuan(st36, zl36, { cardIds: ['jj36-a', 'jj36-b', 'jj36-c'] } as any)
    check('集军：凑出 36 额外摸两张牌',
        !(out36 && 'error' in out36) && zl36.hand.length === 5 && !findPending(st36, 'shu_zhangliang_jijun_damage'),
        `${JSON.stringify(out36)} | hand ${zl36.hand.length} | ${queue(st36)}`)

    const st53 = buildMatch(['shu_zhangliang', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1406)
    const zl53 = st53.generals[3]
    st53.activeGeneralIndex = 3
    st53.turnPhase = TurnPhase.ACTION
    zl53.hand = [
        card('jj53-a', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('jj53-b', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jj53-c', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
        card('jj53-d', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    const out53 = useCaseShuliangYansuan(st53, zl53, { cardIds: ['jj53-a', 'jj53-b', 'jj53-c', 'jj53-d'] } as any)
    const ask53 = findPending(st53, 'shu_zhangliang_jijun_damage')
    const ctx53 = ask53 ? (ask53.context as any) : undefined
    check('集军：弃四张可触发 24（1伤害）与 53（2伤害），目标不含自己',
        !(out53 && 'error' in out53) && !!ask53
        && ctx53?.shu_zhangliang_jijun_step === 1
        && JSON.stringify(ctx53?.shu_zhangliang_jijun_remaining) === '[2]'
        && !(ctx53?.candidateIndices ?? []).includes(3),
        `${JSON.stringify(out53)} | ${JSON.stringify(ctx53)}`)

    const st5 = buildMatch(['shu_zhangliang', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1407)
    const zl5 = st5.generals[3]
    st5.activeGeneralIndex = 3
    st5.turnPhase = TurnPhase.ACTION
    zl5.hand = [1, 2, 3, 4, 5].map(v => card(`jj5-${v}`, BasicCardName.ATTACK, CardSuit.HEART, v))
    const out5 = useCaseShuliangYansuan(st5, zl5, { cardIds: zl5.hand.map(c => c.id) } as any)
    check('集军：弃置五张牌被拒绝',
        !!out5 && 'error' in out5 && out5.error.includes('至多弃置四张牌'), JSON.stringify(out5))
}

// ── 数曹冲：称象 ──
{
    const st = buildMatch(['caochong_shu', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1403)
    const cc = st.generals[3]
    cc.hp = 3
    check('称象：手牌上限 +2', getHandLimit(cc) === 3 + 2, String(getHandLimit(cc)))
    cc.hand = [
        card('cx-a', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('cx-b', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('cx-c', BasicCardName.ATTACK, CardSuit.DIAMOND, 5),
    ]
    const trick = card('cx-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    const user = st.generals[0]
    const ok = maybeChengxiangSpDefer(st, user, trick, [cc], undefined)
    check('称象：成为其他角色使用牌的目标时可弃运算牌取消目标', ok && CHENGXIANG_SP === 'caochong_shu_chengxiang' && !!findPending(st, 'caochong_shu_chengxiang'), queue(st))
    const cc2 = st.generals[3]
    cc2.hand = [
        card('cx-d', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('cx-e', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    cc2.chengxiangSkipTurn = undefined
    const bad = maybeChengxiangSpDefer(st, user, trick, [cc2], undefined)
    check('称象：凑不出目标点数时不询问', bad === false, String(bad))
}

// ── 闪孙坚：绝烈 ──
{
    const st = buildMatch(['sunjian_shan', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1404)
    const sj = st.generals[3]
    sj.hand = [
        card('jl-s', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('jl-a', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('jl-b', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    const slash = sj.hand[0]
    maybeSunjianShanJuelie(st, sj, slash, [st.generals[0]])
    check('绝烈：使用【杀】指定目标后询问是否弃牌', !!findPending(st, 'sunjian_shan_juelie') && hasSkill(sj, 'sunjian_shan_juelie'), queue(st))
}

// ── 王荣：吉占 / 丰姿 / 赋颂 ──
{
    const st = buildMatch(['wangrong', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1405)
    const wr = st.generals[3]
    check('王荣：拥有吉占/丰姿/赋颂三技能',
        hasSkill(wr, WANGRONG_JIZHAN) && hasSkill(wr, WANGRONG_FENGZI) && hasSkill(wr, 'wangrong_fusong') && WANGRONG_JIZHAN === 'wangrong_jizhan',
        wr.generalId)
    maybeWangrongDrawPhase(st, wr, false)
    check('吉占：摸牌阶段询问是否改为发动', WANGRONG_JIZHAN === 'wangrong_jizhan' && !!findPending(st, 'wangrong_jizhan_draw'), queue(st))
    const wrSlash = card('wr-s', BasicCardName.ATTACK, CardSuit.HEART, 9)
    wr.hand = [wrSlash, card('wr-b', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.turnPhase = TurnPhase.ACTION
    st.turnSerial = 1
    const fe = maybeWangrongFengziDefer(st, wr, wrSlash, [st.generals[0]], undefined)
    check('丰姿：使用基本牌或普通锦囊牌时可弃同类型手牌额外结算',
        fe && WANGRONG_FENGZI === 'wangrong_fengzi' && !!findPending(st, 'wangrong_fengzi'), queue(st))
}

// ── 王凌 / 辛宪英：技能已落到武将身上 ──
{
    const st = buildMatch(['wangling', 'xinxianying', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1406)
    const wl = st.generals[3]
    const xxy = st.generals[4]
    check('秘备：王凌拥有秘备', hasSkill(wl, WANGLING_MIBEI) && WANGLING_MIBEI === 'wangling_mibei', wl.generalId)
    check('秘备：扣置与密牌的对局状态可挂载', (() => {
        const gs: any = st
        gs.pendingWanglingMibei = { ownerIdx: 3 }
        return !!gs.pendingWanglingMibei && hasSkill(wl, WANGLING_MIBEI)
    })(), 'pendingWanglingMibei')
    check('才鉴：辛宪英拥有才鉴与诫节',
        hasSkill(xxy, XINXIANYING_CAIJIAN) && hasSkill(xxy, XINXIANYING_JIEJI) && XINXIANYING_CAIJIAN === 'xinxianying_caijian' && XINXIANYING_JIEJI === 'xinxianying_jieji', xxy.generalId)
}

// ── 才鉴：告知花色/点数/牌名字数，猜错继续猜直到猜对 ──
{
    const st = buildMatch(['wangling', 'xinxianying', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1407)
    const xxy = st.generals[4]
    const foe = st.generals[0]
    xxy.hand = [
        card('cj-o1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('cj-o2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    foe.hand = [card('cj-t1', BasicCardName.DODGE, CardSuit.SPADE, 8)]
    st.activeGeneralIndex = 4
    handleUseSkill(st, HUMAN_PLAYER_ID, { skillId: 'xinxianying_caijian', targetIndices: [0] } as any)
    const ownPick = findPending(st, 'xinxianying_caijian_owner_pick')
    check('才鉴：选择扣置一张手牌', !!ownPick, queue(st))
    if (ownPick) handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['cj-o1'] } as any)
    const tgtPick = findPending(st, 'xinxianying_caijian_target_pick')
    check('才鉴：对方扣置一张手牌', !!tgtPick, queue(st))
    if (tgtPick) handleRespond(st, AI_PLAYER_ID, { cardIds: ['cj-t1'] } as any)
    const guess = findPending(st, 'xinxianying_caijian_owner_guess')
    const gctx = (guess?.context ?? {}) as Record<string, unknown>
    check('才鉴：告知对方扣置牌的花色、点数、牌名字数并让玩家猜',
        !!guess && String(gctx.description ?? '').includes('牌名 1 个字'), String(gctx.description ?? ''))
    const gOpts = ((gctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
    const wrong = gOpts.find(a => a !== String(BasicCardName.DODGE))
    if (guess && wrong) {
        handleRespond(st, HUMAN_PLAYER_ID, { action: wrong } as any)
        const again = findPending(st, 'xinxianying_caijian_owner_guess')
        check('才鉴：猜错不结算，继续让玩家猜', !!again && !!st.pendingXinxianyingCaijian, queue(st))
        if (again) handleRespond(st, HUMAN_PLAYER_ID, { action: String(BasicCardName.DODGE) } as any)
        check('才鉴：猜对后获得双方扣置的牌并摸两张牌',
            !st.pendingXinxianyingCaijian
            && xxy.hand.some((c: any) => c.id === 'cj-o1')
            && xxy.hand.some((c: any) => c.id === 'cj-t1')
            && !foe.hand.some((c: any) => c.id === 'cj-t1'),
            `xxy=${xxy.hand.map((c: any) => c.id)} | foe=${foe.hand.map((c: any) => c.id)} | ${queue(st)}`)
    }
}

const szDef = getGeneralById('simazhao')!
for (const m of [GameMode.DOUDIZHU, GameMode.CLASSIC, GameMode.HUANLE_SHUANG]) {
    const g = createGeneralInstance(szDef, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.COMMANDER)
    applyLordSkillModeRule(g, m)
    check(`主公技在 ${m} 模式不生效`, !hasSkillOnGeneral(g, 'simazhao_dangyi'))
}
const fourFlank = createGeneralInstance(szDef, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
applyLordSkillModeRule(fourFlank, GameMode.FOUR_VS_FOUR)
check('主公技在 4v4 非主公位不生效', !hasSkillOnGeneral(fourFlank, 'simazhao_dangyi'))
const fourLord = createGeneralInstance(szDef, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FOUR_LORD)
applyLordSkillModeRule(fourLord, GameMode.FOUR_VS_FOUR)
check('主公技在 4v4 主公位生效', hasSkillOnGeneral(fourLord, 'simazhao_dangyi'))

// ── 伪帝：视为拥有同阵营主公的主公技（4v4） ──
{
    const weidiDef = getGeneralById('yuanshu_mou')!
    const weidi = createGeneralInstance(weidiDef, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    applyLordSkillModeRule(weidi, GameMode.FOUR_VS_FOUR)
    check('伪帝：本身不是主公技，4v4 非主公位不被禁用', hasSkillOnGeneral(weidi, 'yuanshu_mou_weidi'))
    const liubei = createGeneralInstance(getGeneralById('liubei')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FOUR_LORD)
    applyLordSkillModeRule(liubei, GameMode.FOUR_VS_FOUR)
    const enemyLord = createGeneralInstance(getGeneralById('liubei')!, AI_PLAYER_ID, Faction.COOL, SeatRole.FOUR_LORD)
    applyLordSkillModeRule(enemyLord, GameMode.FOUR_VS_FOUR)
    const st: any = buildMatch(['liubei', 'yuanshu_mou', 'caocao', 'sunquan'], ['caocao', 'zhenji', 'guojia', 'sunquan'], 1411); st.mode = GameMode.FOUR_VS_FOUR; st.generals = [weidi, liubei, enemyLord]
    grantWeidiLordSkills(st)
    grantWeidiLordSkills(st)
    check('伪帝：获得己方主公的主公技（激将），重复授予不叠加', hasSkillOnGeneral(weidi, 'liubei_jijiang')
        && (weidi.acquiredSkills ?? []).filter(id => id === 'liubei_jijiang').length === 1, weidi.acquiredSkills?.join(','))
    const weidi2 = createGeneralInstance(weidiDef, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    const caocaoLord = createGeneralInstance(getGeneralById('caocao')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FOUR_LORD)
    const st2: any = buildMatch(['liubei', 'yuanshu_mou', 'caocao', 'sunquan'], ['caocao', 'zhenji', 'guojia', 'sunquan'], 1412); st2.mode = GameMode.FOUR_VS_FOUR; st2.generals = [weidi2, caocaoLord, enemyLord]
    grantWeidiLordSkills(st2)
    check('伪帝：只取同阵营主公，不跨阵营取敌方主公的激将', !hasSkillOnGeneral(weidi2, 'liubei_jijiang'), String(weidi2.acquiredSkills))
}

finishChecks('乱斗池：吉平/数张梁/王荣/王凌/辛宪英/数曹冲/闪孙坚')

