/**
 * 锁定技的行动选择层 AI 回归（用户口径：锁定技没有“是否发动”，但有“如何行动”）。
 * 覆盖 SP邓艾【军屯】、界张飞【咆哮②】、界丁奉【短兵】、袁术【倾鼎】、星黄忠【势敌】。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-locked-ai.ts
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, GamePhase, SeatRole,
    TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { card, check, finishChecks } from '../harness'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { createLocalMatch, AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { aiAct } from '../../src/engine/local-ai'
import { currentRound } from '../../src/engine/game-actions/base'
import { applyLockedSkillPlayAdjustments } from '../../src/engine/ai-locked-play'
import { rememberCards } from '../../src/engine/ai-memory'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'

console.log('[锁定技行动选择 AI]')

function actionState(targetId: string, hand: any[], seed: number, setup?: (s: any) => void) {
    const s = createLocalMatch(Faction.COOL, seed)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'guojia', targetId].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['sunquan', 'machao', 'huatuo'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.attackUsedThisTurn = 0
    s.turnSerial = seed
    s.roundSerial = 1000 + seed
    s.log = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.discard = []
    s.pendingResponseQueue = []
    for (const g of s.generals) {
        g.hand = []
        g.hp = g.maxHp
        g.equip = {} as any
        g.judgeZone = []
    }
    s.generals[2].hand = hand
    setup?.(s)
    return s
}

const logText = (s: any) => s.log.map((l: any) => l.text).join(' | ')
const atk = (id: string, suit = CardSuit.SPADE, value = 7) => card(id, BasicCardName.ATTACK, suit, value)
const drawTwo = (id: string) => card(id, TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT })

// ── SP邓艾【军屯】：距阈值 1 张时，先出即时进攻牌触发成长，不先打无中生有 ──
{
    const s = actionState('dengai_sp', [drawTwo('jt-draw'), atk('jt-slash')], 88101, (st) => {
        const g = st.generals[2]
        g.maxHp = 6
        g.juntunDrawCount = 2
        g.juntunTurn = st.turnSerial
        g.juntunLostCount = 3 // X=4，还差 1 张
        g.juntunTriggeredTurn = undefined
        g.juntunBlockedTurn = undefined
    })
    aiAct(s, AI_PLAYER_ID)
    const text = logText(s)
    check('锁定技AI：SP邓艾【军屯】差 1 张时优先出杀而不是先无中生有',
        text.includes('【杀】') && !text.includes('【无中生有】'), text)
}

// ── 界张飞【咆哮②】：杀被闪抵消后，下一次杀伤害 +1，应趁窗口先出杀而不是先摸牌 ──
{
    const s = actionState('zhangfei_jie', [drawTwo('px-draw'), atk('px-slash', CardSuit.CLUB, 6)], 88102, (st) => {
        st.generals[2].paoxiaoBonus = true
    })
    aiAct(s, AI_PLAYER_ID)
    const text = logText(s)
    check('锁定技AI：界张飞【咆哮】加伤窗口优先出杀而不是先无中生有',
        text.includes('【杀】') && !text.includes('【无中生有】'), text)
}

// ── 星黄忠【势敌】：自己回合黑杀不可响应，同价时优先黑杀 ──
{
    const s = actionState('huangzhong_xing', [
        atk('sh-red', CardSuit.HEART, 7),
        atk('sh-black', CardSuit.SPADE, 7),
    ], 88103, (st) => {
        st.generals[2].huangzhongXingOwnTurn = true
    })
    aiAct(s, AI_PLAYER_ID)
    const handIds = s.generals[2].hand.map((c: any) => c.id)
    check('锁定技AI：星黄忠【势敌】在自己回合优先打出不可响应的黑杀',
        !handIds.includes('sh-black') && handIds.includes('sh-red'), handIds)
}

// ── 界丁奉【短兵】：上一张牌目标 [3,4]，下一张牌选重合目标 3 且目标集合不同，触发 1 点伤害 ──
{
    const s = actionState('dingfeng_jie', [
        drawTwo('db-draw'),
        card('db-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ], 88104, (st) => {
        st.generals[2].duanbingPrevTargets = [3, 4]
        st.generals[2].duanbingPrevTurn = st.turnSerial
        st.generals[3].hand = [card('db-e3', BasicCardName.DODGE, CardSuit.HEART, 2)]
        st.generals[4].hand = [card('db-e4', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    })
    aiAct(s, AI_PLAYER_ID)
    const text = logText(s)
    check('锁定技AI：界丁奉【短兵】优先接一张目标重合但不完全相同的牌来触发伤害',
        text.includes('【过河拆桥】') && !text.includes('【无中生有】'), text)
}

// ── 袁术【倾鼎】：本轮已执行摸牌/回复两项且本回合未用额外，第三项伤害会被取消，AI 不应主动撞 ──
{
    const s = actionState('yuanshu', [atk('ys-slash'), card('ys-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2)], 88105, (st) => {
        const g = st.generals[2]
        g.qingdingRound = currentRound(st)
        g.qingdingItems = ['draw', 'heal']
        g.qingdingTurn = undefined
        g.qingdingDeleted = false
    })
    aiAct(s, AI_PLAYER_ID)
    const handIds = s.generals[2].hand.map((c: any) => c.id)
    const text = logText(s)
    check('锁定技AI：袁术【倾鼎】第三项会被取消时不主动打出伤害牌',
        handIds.includes('ys-slash') && !text.includes('【杀】'), { handIds, text })
}

// ── 袁术【倾鼎】：已执行一项（摸牌）时，下一项伤害应获双倍优先（直接断言后处理排序） ──
{
    const s = actionState('yuanshu', [], 88106, (st) => {
        const g = st.generals[2]
        g.qingdingRound = currentRound(st)
        g.qingdingItems = ['draw']
        g.qingdingTurn = undefined
    })
    const g = s.generals[2]
    const opts: any[] = [
        { key: 'slash', score: 50, value: { immediate: 50, strategic: 0 } },
        { key: 'draw_two', score: 90, value: { immediate: 90, strategic: 0 } },
    ]
    applyLockedSkillPlayAdjustments(s, g, opts)
    check('锁定技AI：袁术【倾鼎】第二项是伤害时，双倍收益让杀排在无中生有之前',
        opts[0].score > opts[1].score && opts[0].score === 95, opts.map(o => ({ key: o.key, score: o.score })))
}

// ── 袁术【倾鼎】：已执行摸牌/伤害两项且未用额外，回复项会被取消，不应主动用桃 ──
{
    const s = actionState('yuanshu', [card('ys-heal', BasicCardName.PEACH, CardSuit.HEART, 4)], 88107, (st) => {
        const g = st.generals[2]
        g.hp = g.maxHp - 2
        g.qingdingRound = currentRound(st)
        g.qingdingItems = ['draw', 'damage']
        g.qingdingTurn = undefined
        g.qingdingDeleted = false
    })
    const g = s.generals[2]
    const opts: any[] = [{ key: 'peach', score: 50, value: { immediate: 50, strategic: 0 } }]
    applyLockedSkillPlayAdjustments(s, g, opts)
    check('锁定技AI：袁术【倾鼎】第三项是回复时，不把会被取消的桃当作有效行动',
        opts[0].score < 0, opts)
}

// ── 界董卓【崩坏】：自己不是全场最低体力，结束阶段会掉血，应更激进先出伤害牌 ──
{
    const s = actionState('dongzhuo', [drawTwo('bh-draw'), atk('bh-slash')], 88108, (st) => {
        st.generals[3].hp = 2 // 敌方残血，董卓不是全场最低体力，会触发崩坏
    })
    aiAct(s, AI_PLAYER_ID)
    const text = logText(s)
    check('锁定技AI：界董卓【崩坏】会持续变弱时优先出杀而不是先无中生有',
        text.includes('【杀】') && !text.includes('【无中生有】'), text)
}

// ── 闪刘备【振鞘②】：武器栏为空时杀结算两次，应保留空武器栏先出杀，不急着上武器 ──
{
    const s = actionState('liubei_shan', [atk('zq-slash')], 88109)
    const g = s.generals[2]
    const opts: any[] = [
        { key: 'slash', score: 50, value: { immediate: 50, strategic: 0 } },
        { key: 'equip_weapon', score: 50, value: { immediate: 50, strategic: 0 } },
    ]
    applyLockedSkillPlayAdjustments(s, g, opts)
    check('锁定技AI：闪刘备【振鞘】空武器栏有杀时不先上武器，优先出双结算的杀',
        opts[0].score > opts[1].score, opts.map(o => ({ key: o.key, score: o.score })))
}

// ── 闪邓艾【骤临】：本回合开始时不在其攻击范围的目标，杀伤害 +1，优先打 ──
{
    const s = actionState('dengai_shan', [atk('zl-slash')], 88110, (st) => {
        const g = st.generals[2]
        g.equip = { weapon: { id: 'zl-w', attackRange: 3 } } as any
        g.zhuolinTurn = st.turnSerial
        g.zhuolinInRange = [3] // 3 在范围（老目标），4 不在范围（吃骤临 +1）
        st.generals[3].hp = 3
        st.generals[4].hp = 3
    })
    aiAct(s, AI_PLAYER_ID)
    const log = logText(s)
    check('锁定技AI：闪邓艾【骤临】优先杀本回合开始不在其攻击范围的目标',
        log.includes('对【马超】') && !log.includes('对【孙权】'),
        { log, hp3: s.generals[3].hp, hp4: s.generals[4].hp })
}

// ── 界于禁【毅重②】：黑杀指定手牌数不大于自己的目标不可响应，优先打黑杀 ──
{
    const s = actionState('yujin_jie', [
        atk('yz-red', CardSuit.HEART, 7),
        atk('yz-black', CardSuit.SPADE, 7),
    ], 88111, (st) => {
        st.generals[3].hand = [card('yz-e1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    })
    aiAct(s, AI_PLAYER_ID)
    const handIds = s.generals[2].hand.map((c: any) => c.id)
    check('锁定技AI：界于禁【毅重】优先打不可响应的黑杀',
        !handIds.includes('yz-black') && handIds.includes('yz-red'), handIds)
}

// ── 闪陆逊【逐北①】：本回合受过伤害的角色伤害 +1 且用牌无次数限制，优先打 ──
{
    const s = actionState('luxun_shan', [atk('zb-slash')], 88112, (st) => {
        st.generals[2].equip = { weapon: { id: 'zb-w', attackRange: 3 } } as any
        st.generals[3].hp = 3
        st.generals[4].hp = 3
        st.generals[4].damageTakenThisTurn = 1
    })
    aiAct(s, AI_PLAYER_ID)
    const log = logText(s)
    check('锁定技AI：闪陆逊【逐北】优先杀本回合受过伤害的目标吃 +1',
        log.includes('对【马超】') && !log.includes('对【孙权】'),
        { log, hp3: s.generals[3].hp, hp4: s.generals[4].hp })
}

// ── 司马朗【兴化】：残血时更看重能触发回复/摸牌互动的桃与摸牌 ──
{
    const s = actionState('simalang', [], 88113, (st) => {
        st.generals[2].hp = st.generals[2].maxHp - 1
    })
    const g = s.generals[2]
    const opts: any[] = [
        { key: 'peach', score: 50, value: { immediate: 50, strategic: 0 } },
        { key: 'draw_two', score: 50, value: { immediate: 50, strategic: 0 } },
    ]
    applyLockedSkillPlayAdjustments(s, g, opts)
    check('锁定技AI：司马朗【兴化】残血时桃与摸牌互触发加分',
        opts[0].score > 50 && opts[1].score > 50, opts.map(o => ({ key: o.key, score: o.score })))
}

// ── 界孟获【祸首①】：南蛮伤害敌方时弃最便宜牌加伤；伤害友方时不发动 ──
{
    const s = actionState('menghuo_jie', [atk('hs-fodder')], 88114)
    const p1: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'menghuo_jie_huoshou_pick', candidateCardIds: ['hs-fodder'],
        menghuo_jie_huoshou_sourceIndex: 4, menghuo_jie_huoshou_targetIndex: 3,
    } as any, 2, p1)
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'menghuo_jie_huoshou_pick', candidateCardIds: ['hs-fodder'],
        menghuo_jie_huoshou_sourceIndex: 4, menghuo_jie_huoshou_targetIndex: 0,
    } as any, 2, p2)
    check('锁定技AI：界孟获【祸首】南蛮伤害敌方时弃牌加伤，伤害友方时放弃',
        Array.isArray(p1.cardIds) && p1.cardIds.length === 1 && p2.action === 'decline',
        { p1, p2 })
}

// ── 花鬘【嬉战】：敌人在攻击范围内且手牌多时保芳踪；打不到花鬘时不为其浪费芳踪，直接弃牌 ──
{
    const s = actionState('huaman', [
        card('xz-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xz-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ], 88115)
    // 3 号位孙权在花鬘攻击范围内但手牌 4 张：是真实威胁
    s.generals[3].hand = [atk('xz-e1'), atk('xz-e2'), atk('xz-e3'), atk('xz-e4')]
    const pIn: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huaman_xizhan_ask', huaman_xizhan_target: 3,
    } as any, 2, pIn)
    // 5 号位华佗攻击范围打不到花鬘：保芳踪没有防守收益，直接弃牌
    s.generals[5].hand = [atk('xz-o1'), atk('xz-o2'), atk('xz-o3'), atk('xz-o4')]
    const pOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huaman_xizhan_ask', huaman_xizhan_target: 5,
    } as any, 2, pOut)
    check('锁定技AI：花鬘【嬉战】按敌人攻击范围判断是否保芳踪（范围内保芳踪、范围外弃牌）',
        pIn.action === 'losehp' && pOut.action === 'discard', { pIn, pOut })
}

// ── 骆统【进谏】+【仁政】：血量安全线内、伤害≥2 时主动减伤触发仁政摸 2 ──
{
    const s = actionState('luotong', [], 88116)
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'luotong_jinjian_def', luotong_jinjian_amount: 2,
    } as any, 2, p)
    check('锁定技AI：骆统【仁政】安全血线内对 2 点伤害主动进谏减伤换摸 2',
        p.action === 'confirm', p)
}

// ── SP曹髦【决进】全场光环：发动后无闪无桃，所有角色的伤害牌都应按新规则加权 ──
{
    const s = actionState('caocao', [], 88117, (st) => {
        st.generals[3].usedLimitedSkills = ['caomao_sp_juejin']
    })
    const g = s.generals[2]
    const opts: any[] = [
        { key: 'slash', score: 50, value: { immediate: 50, strategic: 0 } },
        { key: 'draw_two', score: 50, value: { immediate: 50, strategic: 0 } },
    ]
    applyLockedSkillPlayAdjustments(s, g, opts)
    check('锁定技AI：SP曹髦【决进】发动后所有角色都提高伤害牌优先级',
        opts[0].score > opts[1].score, opts.map(o => ({ key: o.key, score: o.score })))
}

// ── 花鬘【嬉战】：读取公开明牌 + 预测伤害牌；敌人手里只有 1 张但明牌是伤害牌时也应保芳踪 ──
{
    const s = actionState('huaman', [
        card('xz-v-a', BasicCardName.DODGE, CardSuit.HEART, 2),
    ], 88118, (st) => {
        st.generals[3].hand = [atk('xz-visible-dmg', CardSuit.SPADE, 7)]
    })
    rememberCards(s, 3, s.generals[3].hand, '测试明牌')
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huaman_xizhan_ask', huaman_xizhan_target: 3,
    } as any, 2, p)
    check('锁定技AI：花鬘【嬉战】读取明牌伤害牌，手牌虽少也判断芳踪有价值',
        p.action === 'losehp', p)
}

// ── 骆统【仁政】/【进谏】：默认几乎总是发动；仅自己与队友同时横置时收敛（避免传导放大） ──
{
    const s = actionState('luotong', [], 88119, (st) => {
        st.generals[2].maxHp = 4
        st.generals[2].hp = 4
        st.generals[2].chained = true
        st.generals[0].chained = true // 队友也被横置
    })
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'luotong_jinjian_def', luotong_jinjian_amount: 2,
    } as any, 2, p)
    check('锁定技AI：骆统【进谏】自己与队友横置时收敛，不贪仁政减伤',
        p.action !== 'confirm', p)
}

// ── 谋黄权【推诚】：友方给牌 → 摸牌双赢；敌方给牌 → 能交回就交回；交回选最便宜牌 ──
{
    const s = actionState('huangquan_mou', [
        card('tc-high', BasicCardName.PEACH, CardSuit.HEART, 2),
        atk('tc-low', CardSuit.SPADE, 3),
    ], 88120)
    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huangquan_mou_tuicheng', huangquan_mou_tuicheng_giverIndex: 0,
        huangquan_mou_tuicheng_count: 1,
        options: [{ action: 'return', label: '' }, { action: 'draw', label: '' }],
    } as any, 2, pAlly)
    const pEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huangquan_mou_tuicheng', huangquan_mou_tuicheng_giverIndex: 3,
        huangquan_mou_tuicheng_count: 1,
        options: [{ action: 'return', label: '' }, { action: 'draw', label: '' }],
    } as any, 2, pEnemy)
    const pPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangquan_mou_tuicheng_pick', count: 1, huangquan_mou_tuicheng_count: 1,
        candidateCardIds: ['tc-high', 'tc-low'],
    } as any, 2, pPick)
    check('锁定技AI：谋黄权【推诚】友方给牌摸牌、敌方给牌交回，并交回最低价值牌',
        pAlly.action === 'draw' && pEnemy.action === 'return'
        && Array.isArray(pPick.cardIds) && pPick.cardIds.includes('tc-low'),
        { pAlly, pEnemy, pPick })
}

// ── 蒋钦【俭衣】：弃牌堆两张防具，选保留值更高的八卦阵而不是第一张白银狮子 ──
{
    const s = actionState('jiangqin', [], 88121)
    const silver = card('jy-silver', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const eight = card('jy-eight', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.discard = [silver, eight]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'jiangqin_jianyi', jiangqin_jianyi_cardIds: ['jy-silver', 'jy-eight'],
        options: [
            { action: 'take:jy-silver', label: '' },
            { action: 'take:jy-eight', label: '' },
        ],
    } as any, 2, p)
    check('锁定技AI：蒋钦【俭衣】选保留值更高的防具（八卦阵优先于白银狮子）',
        p.action === 'take:jy-eight', p)
}

// ── 族荀彧【蹈节】：高血线失去体力保技能，低血线失去锁定技 ──
{
    const s = actionState('xunyu_zu', [], 88122, (st) => {
        st.generals[2].maxHp = 4
        st.generals[2].hp = 4
    })
    const g = s.generals[2]
    const opts = [{ action: 'loseSkill', label: '失去锁定技' }, { action: 'loseHp', label: '失去体力' }]
    const high = pickSkillOption(s, g, AI_PLAYER_ID, 'xunyu_zu_daojie', opts, {})
    g.hp = 2
    const low = pickSkillOption(s, g, AI_PLAYER_ID, 'xunyu_zu_daojie', opts, {})
    check('锁定技AI：族荀彧【蹈节】高血线选失去体力、低血线选失去锁定技',
        high === 'loseHp' && low === 'loseSkill', { high, low })
}

finishChecks('锁定技行动选择 AI 检查')




