/**
 * 第六十七批：SP陈群（定品目标优先受伤队友、类别限制含使用/弃置）与界韩浩史涣（慎断合法目标、勇略敌我与距离）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleUseSkill } from '../../src/engine/game-actions'
import { discardCardsOf } from '../../src/engine/game-actions/base'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { getGeneralName } from '../../src/engine/generals'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十七批：SP陈群 / 界韩浩史涣]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) {
        g.hand = []
        g.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
        g.judgeZone = []
        g.flipped = false
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
        g.hp = g.maxHp
    }
    return s
}
const mk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const judgeCard = (id: string, name: TrickCardName) => card(id, name, CardSuit.HEART, 3, CardCategory.TRICK)

// ── SP陈群·定品：优先受伤队友（黑色补牌），没有受伤队友且自身未翻面时不选敌人 ──
{
    const s = prep(['chenqun_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100001)
    s.generals[0].usedCardCategories = [CardCategory.TRICK]
    s.generals[0].hand = [
        card('dp-basic', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dp-trick', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK),
    ]
    s.generals[1].hp = s.generals[1].maxHp - 2
    s.generals[3].hp = s.generals[3].maxHp - 2
    s.deck = [card('dp-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const opt = opts.find((o) => o.key.includes('chenqun_sp_dingpin'))
    check('SP陈群定品报价：有受伤队友且存在未用类别手牌时报价', !!opt, opts.map((o) => o.key))
    let logText = ''
    if (opt) {
        runPlayOption(s, AI_PLAYER_ID, opt.id)
        logText = s.log.map((e: any) => e.text ?? '').join('\n')
    }
    const allyName = getGeneralName(s.generals[1])
    check('SP陈群定品目标：优先令受伤队友判定补牌，而非给受伤敌人送牌',
        logText.includes(`令【${allyName}】判定`), logText.split('\n').slice(-3))
    check('SP陈群定品类别：已使用过的锦囊类别不被选作素材，留在手里',
        s.generals[0].hand.some((c) => c.id === 'dp-trick'), s.generals[0].hand.map((c) => c.id))
}

{
    const s = prep(['chenqun_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100002)
    s.generals[0].hand = [mk('dp-only')]
    s.generals[3].hp = s.generals[3].maxHp - 2
    const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('SP陈群定品报价：只有受伤敌人、没有受伤队友时不报价',
        !keys.some((k) => k.includes('chenqun_sp_dingpin')), keys)
}

{
    const s = prep(['chenqun_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100003)
    s.generals[0].usedCardCategories = [CardCategory.BASIC]
    s.generals[0].hand = [mk('dp-used-basic')]
    s.generals[1].hp = s.generals[1].maxHp - 1
    let keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('SP陈群定品报价：手牌只有本回合已使用过的类别时不报价',
        !keys.some((k) => k.includes('chenqun_sp_dingpin')), keys)
    s.generals[0].hand.push(card('dp-fresh-trick', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK))
    keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('SP陈群定品报价：另有未用类别手牌时仍可报价',
        keys.some((k) => k.includes('chenqun_sp_dingpin')), keys)
}

// ── SP陈群·定品：本回合因弃置进入弃牌堆的类别同样不能作素材（引擎硬校验） ──
{
    const s = prep(['chenqun_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100004)
    s.generals[1].hp = s.generals[1].maxHp - 1
    s.generals[0].hand = [
        card('dp-discarded', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dp-again', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.deck = [card('dp-judge2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    discardCardsOf(s, s.generals[0], [s.generals[0].hand[0]])
    const res: any = handleUseSkill(s, AI_PLAYER_ID, {
        skillId: 'chenqun_sp_dingpin', cardIds: ['dp-again'], targetIndices: [1],
    } as any)
    check('SP陈群定品引擎：本回合已弃置过的类别不能再弃（含弃牌钩子记录）',
        !!res?.error && String(res.error).includes('类别'), res)
}

// ── 界韩浩史涣·慎断：没有可合法放置兵粮的敌方目标时不确认；目标优先判定区未同名且手牌多 ──
{
    const s = prep(['hanhaoshihuan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100005)
    const ctx = { skillId: 'hanhaoshihuan_shenduan', options: [{ action: 'confirm' }, { action: 'decline' }] }
    let p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx as any, 0, p)
    check('慎断确认：存在判定区无兵粮的敌人时确认', p.action === 'confirm', p)
    for (const i of [3, 4, 5]) {
        s.generals[i].judgeZone = [judgeCard(`sd-dupe-${i}`, TrickCardName.SUPPLY_SHORTAGE)]
    }
    p = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx as any, 0, p)
    check('慎断确认：所有敌人判定区已有兵粮时不再空转化', p.action !== 'confirm', p)

    const s2 = prep(['hanhaoshihuan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100006)
    s2.generals[3].hand = [mk('sdt1'), mk('sdt2')]
    s2.generals[4].hand = [mk('sdt-a'), mk('sdt-b'), mk('sdt-c'), mk('sdt-d'), mk('sdt-e')]
    s2.generals[4].judgeZone = [judgeCard('sd-target-dupe', TrickCardName.SUPPLY_SHORTAGE)]
    const pt: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'hanhaoshihuan_shenduan', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, pt)
    check('慎断目标：优先判定区无同名兵粮的敌人，而非手牌更多但已中兵粮者',
        pt.targetIndex === 3, pt)
}

// ── 界韩浩史涣·勇略：队友在范围内才拆判定牌，范围内敌人不打，范围外敌人才视为杀 ──
{
    const s = prep(['hanhaoshihuan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100007)
    s.generals[1].judgeZone = [judgeCard('yl-ally', TrickCardName.OVERINDULGENCE)]
    s.generals[5].judgeZone = [judgeCard('yl-enemy-near', TrickCardName.OVERINDULGENCE)]
    s.generals[4].judgeZone = [judgeCard('yl-enemy-far', TrickCardName.OVERINDULGENCE)]
    const mkCtx = (idx: number) => ({
        skillId: 'hanhaoshihuan_yonglue', hanhaoshihuan_yonglue_targetIndex: idx,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    })
    let p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, mkCtx(1) as any, 0, p)
    check('勇略确认：范围内队友判定区有延时锦囊时确认拆牌兼摸牌', p.action === 'confirm', p)
    p = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, mkCtx(5) as any, 0, p)
    check('勇略确认：范围内敌人不为摸一张而帮其拆掉延时锦囊', p.action !== 'confirm', p)
    p = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, mkCtx(4) as any, 0, p)
    check('勇略确认：范围外敌人确认转化为免费【杀】', p.action === 'confirm', p)
}

finishChecks('brawl-offense-45')