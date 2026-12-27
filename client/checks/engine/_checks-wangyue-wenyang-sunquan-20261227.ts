/**
 * 王越（试锋 / 剑道）、文鸯·椎锋与志孙权·承帆/镇舷 文本/行为检查。
 *
 * 覆盖：
 * - 王越定义、乱斗池、试锋①②、剑道①③④与剑道②随机伤害牌；
 * - 文鸯椎锋改为出牌阶段限一次且反伤防止后视为未发动过；
 * - 志孙权新文本，以及镇舷对任意来源“重铸一张牌”的统一钩子。
 */
import {
    BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getSkillDefById } from '../../src/engine/generals'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { runCardUsedHooks, runSlashTargetsHooks } from '../../src/engine/game-actions/card-used-hooks'
import { noteWangyueDamageDealt } from '../../src/engine/game-actions/wangyue-resolve'
import { noteZhenxianRecast } from '../../src/engine/game-actions/sunquan-zhi-skills'
import { notifyRecast } from '../../src/engine/game-actions/recast-hooks'
import { cardLegalTargets } from '../../src/engine/legal-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[王越：试锋 / 剑道；文鸯：椎锋；志孙权：承帆 / 镇舷]')

function slash(id: string, suit = CardSuit.SPADE, value = 7) {
    return card(id, BasicCardName.ATTACK, suit, value)
}
function trick(id: string, name: TrickCardName, suit = CardSuit.SPADE, value = 1) {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: TrickType.INSTANT })
}

// ── 定义与文本 ──
{
    const wy = getGeneralById('wangyue')!
    check('王越 定义（群·4体力·男；试锋/剑道；乱斗池）',
        !!wy && wy.name === '王越' && wy.maxHp === 4 && wy.kingdom === 'qun' && wy.gender === 'male'
        && JSON.stringify(wy.skills.map(s => s.name)) === JSON.stringify(['试锋', '剑道'])
        && BRAWL_POOL_IDS.includes('wangyue'),
        wy && { name: wy.name, maxHp: wy.maxHp, kingdom: wy.kingdom, skills: wy.skills.map(s => s.name) })
    const shifeng = getSkillDefById('wangyue_shifeng')
    const jiandao = getSkillDefById('wangyue_jiandao')
    check('王越技能文本关键条款',
        shifeng?.description.includes('每回合每项限一次') === true
        && shifeng.description.includes('将目标改为你')
        && shifeng.description.includes('视为对其使用一张【决斗】')
        && jiandao?.description.includes('伤害类锦囊牌均视为【决斗】') === true
        && jiandao.description.includes('随机获得一张伤害牌（此牌使用时无次数限制）')
        && jiandao.description.includes('不能响应此【杀】')
        && jiandao.description.includes('偶数次造成伤害后')
        && jiandao.description.includes('本局游戏【杀】造成的伤害+1'),
        { shifeng: shifeng?.description, jiandao: jiandao?.description })
    const zhuifeng = getSkillDefById('wenyang_zhuifeng')
    check('文鸯·椎锋 新文本：出牌阶段限一次且视为未发动过',
        !!zhuifeng && zhuifeng.description.includes('出牌阶段限一次')
        && zhuifeng.description.includes('此技能视为未发动过')
        && !zhuifeng.description.includes('出牌阶段限两次')
        && !zhuifeng.description.includes('本阶段此技能失效'),
        zhuifeng?.description)
    const chengfan = getSkillDefById('sunquan_zhi_chengfan')
    const zhenxian = getSkillDefById('sunquan_zhi_zhenxian')
    check('志孙权 新文本：最多拥有 / 当你重铸一张牌时',
        !!chengfan && chengfan.description.includes('最多拥有8个“志”')
        && !!zhenxian && zhenxian.description.includes('当你重铸一张牌时')
        && zhenxian.description.includes('你本阶段重铸过的牌点数相同')
        && zhenxian.description.includes('你本阶段重铸的上一张牌点数相差1')
        && !zhenxian.description.includes('以此法重铸'),
        { chengfan: chengfan?.description, zhenxian: zhenxian?.description })
}

// ── 试锋①：其他角色使用目标包含王越的伤害牌结算结束后，可视为对其使用【决斗】；每回合限一次 ──
{
    const s = build(['wangyue', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 5001)
    const wy = s.generals[3]
    const enemy = s.generals[0]
    s.turnSerial = 21
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = [slash('wy-dmg', CardSuit.CLUB, 8)]
    const sl = slash('enemy-slash', CardSuit.SPADE, 9)
    runCardUsedHooks(s, enemy, sl, [wy])
    const ask = findPending(s, 'wangyue_shifeng')
    check('试锋①：成为伤害牌目标后结算结束询问是否反击【决斗】',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 3,
        queue(s))
    check('剑道②：目标包含王越的伤害牌结算结束后随机获得伤害牌',
        wy.hand.some(c => c.id === 'wy-dmg'), wy.hand.map(c => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('试锋①：确认后视为对来源使用【决斗】并记录本回合项',
        wy.wangyueShifengDuelTurn === 21
        && s.log.some(l => l.text.includes('【试锋】') && l.text.includes('视为') && l.text.includes('【决斗】')),
        { turn: wy.wangyueShifengDuelTurn, tail: s.log.slice(-5).map(l => l.text) })
    // 同回合第二次成为伤害牌目标：试锋①本回合已发动过，不再询问
    s.pendingResponseQueue = []
    s.deck = []
    runCardUsedHooks(s, enemy, slash('enemy-slash2', CardSuit.HEART, 2), [wy])
    check('试锋①：每回合每项限一次',
        !s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'wangyue_shifeng'),
        queue(s))
}

// ── 试锋②：其他角色使用【决斗】指定目标后，若目标不含王越，可获得此牌并将目标改为王越 ──
{
    const s = build(['wangyue', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 5002)
    const wy = s.generals[3]
    const caster = s.generals[0]
    s.turnSerial = 22
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = [slash('wy-dmg2', CardSuit.CLUB, 4)]
    caster.hand = [trick('duel-1', TrickCardName.DUEL)]
    const res = handleUseCard(s, caster.playerId, { cardId: 'duel-1', targetIndices: [1] } as any)
    if (!res) {
        const ask = findPending(s, 'wangyue_shifeng')
        check('试锋②：其他角色使用【决斗】指定不含王越的目标后询问',
            !!ask && ask.context?.wangyue_shifeng_stage === 'retarget' && ask.targetGeneralIndex === 3,
            { queue: queue(s), log: s.log.slice(-6).map(l => l.text) })
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('试锋②：获得此牌并将目标改为王越',
            !caster.hand.some(c => c.id === 'duel-1')
            && wy.hand.some(c => c.id === 'duel-1')
            && wy.wangyueShifengRetargetTurn === 22
            && s.log.some(l => l.text.includes('【试锋】') && l.text.includes('将目标改为自己')),
            { casterHand: caster.hand.map(c => c.id), wyHand: wy.hand.map(c => c.id), tail: s.log.slice(-5).map(l => l.text) })
    } else {
        check('试锋②：【决斗】应进入试锋询问而非直接报错', false, res)
    }
}

// ── 剑道①：伤害类锦囊牌均视为【决斗】，按【决斗】规则指定目标 ──
{
    const s = build(['wangyue', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 5006)
    const wy = s.generals[3]
    s.turnSerial = 25
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    for (let i = 0; i < s.generals.length; i++) {
        if (i !== 3) s.generals[i].hand = []
    }
    const fire = trick('wy-fire', TrickCardName.FIRE_ATTACK)
    const targets = cardLegalTargets(s, wy, fire)
    check('剑道①：伤害类锦囊牌视为【决斗】可按【决斗】指定无手牌角色',
        targets.length === 5 && targets.includes(0),
        targets)
}

// ── 剑道③：因【决斗】造成伤害后，下一张【杀】的目标须弃基本牌或不能响应 ──
{
    const s = build(['wangyue', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 5003)
    const wy = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 23
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    target.hand = [slash('target-basic', CardSuit.CLUB, 5)]
    wy.wangyueJiandaoSlashReady = true
    runSlashTargetsHooks(s, wy, slash('wy-slash'), [target])
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'wangyue_jiandao')
    check('剑道③：下一张【杀】指定目标后询问弃基本牌或不能响应',
        !!ask && ask.targetGeneralIndex === 2 && ask.context?.wangyue_jiandao_stage === 'slash_choice'
        && (wy as any).wangyueJiandaoSlashReady === false,
        queue(s))
    handleRespond(s, s.generals[2].playerId, { action: 'discard_basic' } as any)
    const pick = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'wangyue_jiandao'
        && p.type === ResponseType.SKILL_PICK_CARD)
    check('剑道③：选择弃置基本牌后进入选牌', !!pick, queue(s))
    handleRespond(s, s.generals[2].playerId, { cardIds: ['target-basic'] } as any)
    check('剑道③：弃置一张基本牌后完成结算',
        !target.hand.some(c => c.id === 'target-basic'),
        target.hand.map(c => c.id))
}

// ── 剑道④：偶数次造成伤害后本局【杀】伤害+1，并弃一张非伤害牌换伤害牌 ──
{
    const s = build(['wangyue', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 5004)
    const wy = s.generals[3]
    s.turnSerial = 24
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    wy.wangyueDamageDealtCount = 0
    wy.wangyueSlashDamageBonus = 0
    wy.hand = [card('wy-nondmg', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [slash('wy-dmg4', CardSuit.SPADE, 10)]
    noteWangyueDamageDealt(s, wy, 1)
    check('剑道④：奇数次造成伤害不触发', (wy.wangyueSlashDamageBonus ?? 0) === 0, wy.wangyueSlashDamageBonus)
    noteWangyueDamageDealt(s, wy, 1)
    check('剑道④：偶数次造成伤害后本局【杀】伤害+1并置换非伤害牌',
        (wy.wangyueDamageDealtCount ?? 0) === 2
        && (wy.wangyueSlashDamageBonus ?? 0) === 1
        && !wy.hand.some(c => c.id === 'wy-nondmg')
        && wy.hand.some(c => c.id === 'wy-dmg4'),
        { count: wy.wangyueDamageDealtCount, bonus: wy.wangyueSlashDamageBonus, hand: wy.hand.map(c => c.id) })
}

// ── 志孙权·镇舷：任意来源「重铸一张牌」都进入本阶段记录（同点得志 / 相邻可失志使用） ──
{
    const s = build(['sunquan_zhi', 'liubei', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 5005)
    const sq = s.generals[3]
    s.turnSerial = 44
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    sq.zhiMarks = 2
    sq.chengfanRecastPhase = undefined
    sq.chengfanRecastValues = []
    sq.chengfanLastRecastValue = undefined
    const c1 = slash('sq-r6a', CardSuit.HEART, 6)
    const c2 = slash('sq-r6b', CardSuit.CLUB, 6)
    const c3 = slash('sq-r7', CardSuit.DIAMOND, 7)
    s.discard = [c1, c2, c3]
    sq.hand = []
    notifyRecast(s, sq, c1)
    check('镇舷：外部重铸第一张牌不触发同点/相邻', (sq.zhiMarks ?? 0) === 2, sq.zhiMarks)
    notifyRecast(s, sq, c2)
    check('镇舷：任意来源重铸同点数获得一个“志”', (sq.zhiMarks ?? 0) === 3, sq.zhiMarks)
    noteZhenxianRecast(s, sq, c3)
    const useAsk = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'sunquan_zhi_zhenxian_use')
    check('镇舷：任意来源重铸与上一张点数相差1时可失去“志”并使用此牌',
        !!useAsk && useAsk.context?.sunquan_zhi_zhenxian_cardId === 'sq-r7',
        queue(s))
}

finishChecks('王越（试锋 / 剑道）· 文鸯（椎锋）· 志孙权（承帆 / 镇舷）')