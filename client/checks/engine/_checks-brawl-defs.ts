
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral, discardRandomHandCardOf, processAutoExecutePending, syncCardState } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, TrickCardName, CardCategory, EquipSlot, Card, EquipmentCardName, TrickType } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../../src/engine/turn-judge-phase'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { runDyingEntryHooks } from '../../src/engine/game-actions/dying-hooks'
import { advanceQiaomengRemaining, chizhenAllows, maybeLvdaiQinguo, resolveLvdaiQinguo, resolveZhugeshanJunsheng } from '../../src/engine/game-actions/lvdai-zhugeshan-skills'
import { qiaomengBlockReason } from '../../src/engine/game-actions/qiaomeng-predicates'
import { doubleHuojunSkill, huojunSkillBudget, huoyiLastNames, huoyiNameNeededNow, huoyiUniqueNeeded, applyQiaosiConversion, qiaosiSideOf, qiaosiSides, qiaosiSoloName, xufurenSkillUsable, zaozhiPreview, zaozhiX, XUFUREN_ZHIRU_NAMES, XUFUREN_ZHIRU, XUFUREN_DONGGANG } from '../../src/engine/game-actions/zaozhi-skills'
import '../../src/engine/game-actions/skill-core'
import { liaohuaPhasesAdjacent, maybeLiaohuaDangxian, maybeLiaohuaFuxiEnd, maybeLiaohuaFuxiPrep } from '../../src/engine/game-actions/liaohua-skills'
import { markPlayedBasic, flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd } from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { recoverHp, currentRound, changeMaxHp, luansuoSuitActive, syncLuansuoReleasedSuits } from '../../src/engine/game-actions/base'
import { maybeGanfurenZhijieActionStart, maybeGanfurenZhijiePhaseEnd } from '../../src/engine/game-actions/ganfuren-skills'
import { triggerDingfurenFudaoStart } from '../../src/engine/game-actions/brawl-state-skills'
import { maybeHulieYitouActionStart, triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd, maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { handleDiscard } from '../../src/engine/turn-discard-phase'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { maybePangtongShenFengliao, notifyLejiuCuijinNullified } from '../../src/engine/game-actions/brawl-card-skills'
import { maybePangtongShenLuansuoTurnStart } from '../../src/engine/game-actions/brawl-phase-skills'
import { resolvePangtongShenKunyu } from '../../src/engine/game-actions/brawl-damage-skills'
import { maybeXushiFuzhuEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeXushiWenguaGive } from '../../src/engine/game-actions/brawl-hand-skills'

{

const NEW_GENERALS: Array<[string, string, number, string, string, string[]]> = [
    ['wangmingshan_zu', '族王明山', 3, 'wei', 'male', ['wangmingshan_zu_dianque', 'wangmingshan_zu_shengmo', 'wangmingshan_zu_zhongliu']],
    ['wangchang_zu', '族王昶', 4, 'wei', 'male', ['wangchang_zu_kaiji', 'wangchang_zu_zhongliu']],
    ['yangci_zu', '族杨赐', 3, 'qun', 'male', ['yangci_zu_qieyi', 'yangci_zu_jiandzhi', 'yangci_zu_quhuo']],
    ['yangbiao_zu', '族杨彪', 3, 'qun', 'male', ['yangbiao_zu_jiannan', 'yangbiao_zu_yichi', 'yangbiao_zu_quhuo']],
    ['xunshuang_zu', '族荀爽', 3, 'qun', 'male', ['xunshuang_zu_banji', 'xunshuang_zu_dandao', 'xunshuang_zu_qingli', 'xunshuang_zu_daojie']],
    ['xuncan_zu', '族荀粲', 3, 'wei', 'male', ['xuncan_zu_fushen', 'xuncan_zu_shangshen', 'xuncan_zu_fenchai', 'xuncan_zu_daojie']],
    ['lutan_zu', '族陆昙', 3, 'wu', 'male', ['lutan_zu_kuqu', 'lutan_zu_anliu', 'lutan_zu_zelie']],
    ['zhugedan_zu', '族诸葛诞', 4, 'wei', 'male', ['zhugedan_zu_jiaojie', 'zhugedan_zu_fuyu', 'zhuge_zu_fenshi']],
    ['zhugezhan_zu', '族诸葛瞻', 4, 'shu', 'male', ['zhugezhan_zu_chengwang', 'zhuge_zu_fenshi']],
    ['zhugeguo_zu', '族诸葛果', 3, 'shu', 'female', ['zhugeguo_zu_fuyao', 'zhuge_zu_fenshi']],
    ['weiguan', '卫瓘', 3, 'wei', 'male', ['weiguan_zhongyun', 'weiguan_shenpin']],
    ['zhugejin_mou', '谋诸葛瑾', 3, 'wu', 'male', ['zhugejin_mou_houde', 'zhugejin_mou_taozhou', 'zhugejin_mou_ziqing']],
    ['huangzu', '黄祖', 4, 'qun', 'male', ['huangzu_jinggong', 'huangzu_xiaojun']],
    ['huangzu_shi', '势黄祖', 4, 'qun', 'male', ['huangzu_shi_chizhang', 'huangzu_shi_duanyang']],
]

for (const [id, name, hp, kingdom, gender, skills] of NEW_GENERALS) {
    const def = getGeneralById(id)
    check(`${name}：定义（${hp} 体力 · ${kingdom} · ${gender}）`,
        def?.name === name && def.maxHp === hp && def.kingdom === kingdom && def.gender === gender,
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check(`${name}：技能 id 与顺序`, def?.skills.map(s => s.id).join(',') === skills.join(','),
        def?.skills.map(s => s.id))
    check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
}

// 新技能 id 在运行期有注册（至少一个主动技可调）
{
    const s = build(['wangchang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 45)
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    void s
    check('族王昶：已构造对局', getGeneralName(s.generals[3]) === '族王昶', getGeneralName(s.generals[3]))
}

// 本轮修复：文本与契约
{
    check('义叱文本：实际为拼点（不再写迸点）', (() => {
        const d = getGeneralById('yangbiao_zu')!.skills.find(k => /义叱/.test(k.name))!
        return d.description.includes('拼点') && !d.description.includes('迸点')
    })())
    check('矫节文本：魏势力技且获得其他角色各一张牌', (() => {
        const d = getGeneralById('zhugedan_zu')!.skills.find(k => /矫节/.test(k.name))!
        return d.description.startsWith('魏势力技') && d.description.includes('其他角色各一张牌')
    })())
    check('抚驭文本：吴势力技', (() => {
        const d = getGeneralById('zhugedan_zu')!.skills.find(k => /抚驭/.test(k.name))!
        return d.description.startsWith('吴势力技')
    })())
}
}

{

const NEW_GENERALS: Array<[string, string, number, string, string[]]> = [
    ['lvdai', '吕岱', 4, 'wu', ['lvdai_qinguo']],
    ['gongsunzan_sp', 'SP公孙瓒', 4, 'qun', ['gongsunzan_sp_qiaomeng']],
    ['zhugeshan', '诸葛尚', 3, 'shu', ['zhugeshan_chizhen', 'zhugeshan_sidi', 'zhugeshan_junsheng']],
]

for (const [id, name, hp, kingdom, skills] of NEW_GENERALS) {
    const def = getGeneralById(id)
    check(`${name}：定义（${hp} 体力 · ${kingdom}）`, def?.name === name && def.maxHp === hp && def.kingdom === kingdom,
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check(`${name}：技能 id 与顺序`, def?.skills.map(s => s.id).join(',') === skills.join(','), def?.skills.map(s => s.id))
    check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
}

// 技能注册可达性
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 56)
    check('诸葛尚：已构造对局', getGeneralName(s.generals[3]) === '诸葛尚')
}
}

{

const NEW_GENERALS: Array<[string, string, number, string, string[]]> = [
    ['zaozhi', '枣祗', 4, 'wei', ['zaozhi_jisu']],
    ['xufuren', '徐夫人', 3, 'wu', ['xufuren_zhiro', 'xufuren_donggang']],
    ['majun', '马钧', 4, 'wei', ['majun_qiaosi']],
    ['huoyi', '霍弋', 4, 'shu', ['huoyi_jifeng']],
    ['huojun', '霍峻', 4, 'shu', ['huojun_jieyu', 'huojun_sigong']],
]

for (const [id, name, hp, kingdom, skills] of NEW_GENERALS) {
    const def = getGeneralById(id)
    check(`${name}：定义（${hp} 体力 · ${kingdom}）`, def?.name === name && def.maxHp === hp && def.kingdom === kingdom,
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check(`${name}：技能 id 与顺序`, def?.skills.map(s => s.id).join(',') === skills.join(','), def?.skills.map(s => s.id))
    check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
}
}

{

// 定义与池成员
{
    const def = getGeneralById('liaohua')
    check('廖化：定义（4 体力 · 蜀 · 男）',
        def?.name === '廖化' && def.maxHp === 4 && def.kingdom === 'shu' && def.gender === 'male',
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check('廖化：技能 id 与顺序',
        def?.skills.map(s => s.id).join(',') === 'liaohua_dangxian,liaohua_fuxi',
        def?.skills.map(s => s.id))
    check('廖化：伏枥技能 id 存在', !!def?.skills.some(s => s.id === 'liaohua_fuxi'))
    check('廖化：已在乱斗池', BRAWL_POOL_IDS.includes('liaohua'))
}
}

{
function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.BASIC)
}

function armorCard(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, 'baguazhen', suit, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
}

function redSlash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.HEART, 7, CardCategory.BASIC)
}

function redDismantle(id: string): any {
    return card(id, TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' })
}

/** 用目标手里的【闪】响应当前杀，其余响应放弃（用于避免虚拟杀造成伤害触发共护②） */
function playDodgesFromHand(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            const dodge = g?.hand?.find((c: any) => String(c.name) === String(BasicCardName.DODGE))
            if (dodge) {
                handleRespond(state, g.playerId, { cardId: dodge.id } as any)
                continue
            }
        }
        if (p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

/** 把当前队列里的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义与池成员 ───────────────────────────────────────────────────
{
    const lechen = getGeneralById('lechen')
    check('乐綝：定义（4 体力 · 魏 · 男）',
        lechen?.name === '乐綝' && lechen.maxHp === 4 && lechen.kingdom === 'wei' && lechen.gender === 'male',
        { name: lechen?.name, hp: lechen?.maxHp, kingdom: lechen?.kingdom })
    check('乐綝：技能 id 与顺序',
        lechen?.skills.map(s => s.id).join(',') === 'lechen_porui,lechen_gonghu',
        lechen?.skills.map(s => s.id))
    check('乐綝：已在乱斗池', BRAWL_POOL_IDS.includes('lechen'))
    check('共护：技能 id lechen_gonghu 已注册',
        !!lechen?.skills.some(s => s.id === 'lechen_gonghu' && s.name === '共护'),
        lechen?.skills.map(s => `${s.id}:${s.name}`))

    const zhanghu = getGeneralById('zhanghu')
    check('张虎：定义（4 体力 · 魏 · 男）',
        zhanghu?.name === '张虎' && zhanghu.maxHp === 4 && zhanghu.kingdom === 'wei' && zhanghu.gender === 'male',
        { name: zhanghu?.name, hp: zhanghu?.maxHp, kingdom: zhanghu?.kingdom })
    check('张虎：技能 id 与顺序',
        zhanghu?.skills.map(s => s.id).join(',') === ['zhanghu_cuijian', 'zhanghu_tongyuan'].join(','),
        zhanghu?.skills.map(s => s.id))
    check('张虎：已在乱斗池', BRAWL_POOL_IDS.includes('zhanghu'))
}
}

{
/** 把队首的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) {
        negateWindowTimeout(state)
    }
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        card(`${prefix}-${i}`, BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC) as any)
}

function trick(id: string, name: any = TrickCardName.DRAW_TWO, suit: any = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.TRICK, { trickType: 'instant' })
}

// ── 定义与乱斗池 ──
{
    const def = getGeneralById('ganfuren')
    check('甘夫人：定义存在且 3 体力蜀女', !!def && def.maxHp === 3 && def.gender === 'female' && def.kingdom === 'shu',
        def)
    check('甘夫人：技能为智诫/淑慎', !!def && def.skills.some(s => s.id === 'ganfuren_zhijie' && s.name === '智诫')
        && def.skills.some(s => s.id === 'ganfuren_shushen' && s.name === '淑慎'),
        def?.skills.map(s => `${s.id}:${s.name}`))
    check('甘夫人：已在乱斗池', BRAWL_POOL_IDS.includes('ganfuren'))
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC)
}

function filler(id: string): any {
    return basic(id, BasicCardName.PEACH)
}

function weapon(id: string): any {
    return card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}

function setup(seed: number): any {
    const s = build(['taishici_sp', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(40)
    return s
}

/** 放弃队列里的【闪】/无懈询问，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义与乱斗池 ──
{
    const def = getGeneralById('taishici_sp')
    check('SP太史慈：定义（4 体力 · 吴 · 男）',
        !!def && def.name === 'SP太史慈' && def.maxHp === 4 && def.gender === 'male' && def.kingdom === 'wu',
        { name: def?.name, hp: def?.maxHp, gender: def?.gender, kingdom: def?.kingdom })
    check('SP太史慈：技能为振锋/饮战及顺序',
        def?.skills.map(s => `${s.id}:${s.name}`).join(',') === 'taishici_sp_zhenfeng:振锋,taishici_sp_yinzhan:饮战',
        def?.skills.map(s => `${s.id}:${s.name}`))
    check('SP太史慈：已在乱斗池', BRAWL_POOL_IDS.includes('taishici_sp'))
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, BasicCardName.ATTACK, suit, 7, CardCategory.BASIC)
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}

function setup(ownerId: string, seed: number): any {
    const s = build([ownerId, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(60)
    return s
}

function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? state.generals[3].playerId, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义 / 乱斗池 ──
{
    const expected: Array<[string, string, number, string, string]> = [
        ['dingfuren', '丁夫人', 3, 'female', 'dingfuren_fengyan:讽言,dingfuren_fudao:抚悼'],
        ['chendeng_sp', 'SP陈登', 4, 'male', 'chendeng_sp_wangzu:望族,chendeng_sp_yingshuo:营说,chendeng_sp_fuyuan:扶援'],
        ['hulie', '胡烈', 4, 'male', 'hulie_chuanyu:传舆,hulie_yitou:倚投'],
        ['xuwen', '徐妏', 3, 'female', 'xuwen_fuhui:赋绘,xuwen_mohua:摹画'],
        ['wenpin_sp', 'SP文聘', 4, 'male', 'wenpin_sp_bibu:庇部,wenpin_sp_jintang:金汤'],
    ]
    for (const [id, name, hp, gender, skills] of expected) {
        const def = getGeneralById(id)
        check(`${name}：定义与技能`, !!def && def.name === name && def.maxHp === hp && def.gender === gender
            && def.skills.map(s => `${s.id}:${s.name}`).join(',') === skills,
        { name: def?.name, hp: def?.maxHp, gender: def?.gender, skills: def?.skills.map(s => `${s.id}:${s.name}`) })
        check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
    }
    const wy = getGeneralById('wuyi')!
    check('吴懿：技能改为奔袭/识变', wy.skills.map(s => `${s.id}:${s.name}`).join(',') === 'wuyi_benxi:奔袭,wuyi_shibian:识变',
        wy.skills.map(s => `${s.id}:${s.name}`))
    const wpDef = getGeneralById('wenpin_sp')!
    check('SP文聘：技能 id 为庇部 / 金汤',
        wpDef.skills.some(s => s.id === 'wenpin_sp_bibu') && wpDef.skills.some(s => s.id === 'wenpin_sp_jintang'),
        wpDef.skills.map(s => s.id))
    const cq = getGeneralById('chenqun')!
    check('界陈群：法恩文本', cq.skills.find(s => s.id === 'chenqun_faen')?.description === '当一名角色翻面或横置后，你可以令其摸一张牌',
        cq.skills.find(s => s.id === 'chenqun_faen')?.description)
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string, suit: CardSuit = CardSuit.SPADE, name: any = BasicCardName.ATTACK): any {
    return card(id, name, suit, 7, CardCategory.BASIC)
}

function duel(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, TrickCardName.DUEL, suit, 7, CardCategory.TRICK, { trickType: 'instant' })
}

function dodge(id: string, suit: CardSuit = CardSuit.HEART): any {
    return basic(id, BasicCardName.DODGE, suit)
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.PEACH, CardSuit.DIAMOND) as Card)
}

function setup(stateGenerals: any, seed: number): any {
    const s = stateGenerals
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(80)
    return s
}

function declineDodge(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 20 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? '', { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义 / 乱斗池 ──
{
    const pt = getGeneralById('pangtong_shen')
    check('神庞统：定义为1体力且技能为鸾锁/凤燎/鹍浴', !!pt && pt.name === '神庞统' && pt.maxHp === 1
        && pt.skills.map(s => `${s.id}:${s.name}`).join(',') === 'pangtong_shen_luansuo:鸾锁,pangtong_shen_fengliao:凤燎,pangtong_shen_kunyu:鹍浴',
    pt?.skills.map(s => `${s.id}:${s.name}`))
    check('神庞统：已在乱斗池', BRAWL_POOL_IDS.includes('pangtong_shen'))
    const lj = getGeneralById('yuejiu')
    check('乐就：定义为4体力且技能为催进', !!lj && lj.name === '乐就' && lj.maxHp === 4
        && lj.skills.map(s => `${s.id}:${s.name}`).join(',') === 'lejiu_cuijin:催进', lj?.skills.map(s => `${s.id}:${s.name}`))
    check('乐就：已在乱斗池', BRAWL_POOL_IDS.includes('yuejiu'))
    check('神庞统：技能 id 字面量为鸾锁/凤燎/鹍浴', getGeneralById('pangtong_shen')!.skills.map(s => s.id).join(',')
        === ['pangtong_shen_luansuo', 'pangtong_shen_fengliao', 'pangtong_shen_kunyu'].join(','))
    check('乐就：技能 id 字面量为催进', getGeneralById('yuejiu')!.skills.map(s => s.id).join(',') === 'lejiu_cuijin')
}
}

{
function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART, value = 2): any {
    return card(id, name, suit, value, CardCategory.BASIC)
}

function trick(id: string, name: TrickCardName, suit: CardSuit = CardSuit.HEART, value = 7): any {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: 'instant' })
}

function baseSetup(humanIds: string[], seed: number, activeIdx = 3) {
    const s = build(humanIds, ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 10
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = activeIdx
    return s
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const xs = getGeneralById('xushi')!
    check('徐氏：3体力、吴、女、问卦/伏诛',
        xs?.name === '徐氏' && xs?.maxHp === 3 && xs?.kingdom === 'wu' && xs?.gender === 'female'
            && xs?.skills.map((x) => x.id).join(',') === 'xushi_wengua,xushi_fuzhu',
        JSON.stringify({ name: xs?.name, hp: xs?.maxHp, k: xs?.kingdom, g: xs?.gender, skills: xs?.skills.map((x) => x.id) }))
    const zb = getGeneralById('zhangbu')!
    check('张布：4体力、吴、男、惩凶/妄专',
        zb?.name === '张布' && zb?.maxHp === 4 && zb?.kingdom === 'wu' && zb?.gender === 'male'
            && zb?.skills.map((x) => x.id).join(',') === 'zhangbu_chengxiong,zhangbu_wangzhuan',
        JSON.stringify({ name: zb?.name, hp: zb?.maxHp, k: zb?.kingdom, g: zb?.gender, skills: zb?.skills.map((x) => x.id) }))
    const zz = getGeneralById('zhuzhi_sp')!
    check('SP朱治：4体力、吴、男、安国/奉贽',
        zz?.name === 'SP朱治' && zz?.maxHp === 4 && zz?.kingdom === 'wu' && zz?.gender === 'male'
            && zz?.skills.map((x) => x.id).join(',') === 'zhuzhi_sp_anguo,zhuzhi_sp_fengzhi',
        JSON.stringify({ name: zz?.name, hp: zz?.maxHp, k: zz?.kingdom, g: zz?.gender, skills: zz?.skills.map((x) => x.id) }))
    check('三将均在乱斗池',
        BRAWL_POOL_IDS.includes('xushi') && BRAWL_POOL_IDS.includes('zhangbu') && BRAWL_POOL_IDS.includes('zhuzhi_sp'))

    const cc = getGeneralById('cangci')!
    check('仓慈：3体力、魏、男、抑挫/清约',
        cc?.name === '仓慈' && cc?.maxHp === 3 && cc?.kingdom === 'wei' && cc?.gender === 'male'
            && cc?.skills.map((x) => `${x.id}:${x.name}`).join(',') === 'cangci_yicuo:抑挫,cangci_qingyue:清约',
        JSON.stringify({ name: cc?.name, hp: cc?.maxHp, k: cc?.kingdom, g: cc?.gender, skills: cc?.skills }))
    const dh = getGeneralById('donghe')!
    check('董和：4体力、蜀、男、抑盈/抚恤',
        dh?.name === '董和' && dh?.maxHp === 4 && dh?.kingdom === 'shu' && dh?.gender === 'male'
            && dh?.skills.map((x) => `${x.id}:${x.name}`).join(',') === 'donghe_yiying:抑盈,donghe_fuxu:抚恤',
        JSON.stringify({ name: dh?.name, hp: dh?.maxHp, k: dh?.kingdom, g: dh?.gender, skills: dh?.skills }))
    check('仓慈、董和均在乱斗池',
        BRAWL_POOL_IDS.includes('cangci') && BRAWL_POOL_IDS.includes('donghe'))

    const hq = getGeneralById('heqi_shi')!
    check('势贺齐：4体力、吴、男、闪袭/绮胄',
        hq?.name === '势贺齐' && hq?.maxHp === 4 && hq?.kingdom === 'wu' && hq?.gender === 'male'
            && hq?.skills.map((x) => `${x.id}:${x.name}`).join(',') === 'heqi_shi_shanxi:闪袭,heqi_shi_qizhou:绮胄',
        JSON.stringify({ name: hq?.name, hp: hq?.maxHp, k: hq?.kingdom, g: hq?.gender, skills: hq?.skills }))
    const cp = getGeneralById('chengpu_shi')!
    check('势程普：4体力、吴、男、督佐/蔽扦',
        cp?.name === '势程普' && cp?.maxHp === 4 && cp?.kingdom === 'wu' && cp?.gender === 'male'
            && cp?.skills.map((x) => `${x.id}:${x.name}`).join(',') === 'chengpu_shi_duzuo:督佐,chengpu_shi_biqian:蔽扦',
        JSON.stringify({ name: cp?.name, hp: cp?.maxHp, k: cp?.kingdom, g: cp?.gender, skills: cp?.skills }))
    check('势贺齐、势程普均在乱斗池',
        BRAWL_POOL_IDS.includes('heqi_shi') && BRAWL_POOL_IDS.includes('chengpu_shi'))
}
}

finishChecks('乱斗池机制断言：武将定义与将池')
