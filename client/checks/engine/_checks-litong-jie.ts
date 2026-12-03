/**
 * 界李通【推锋】检查。
 *
 * 推锋：当你受到或造成1点伤害后，你可以摸一张牌，然后将一张牌置于武将牌上，称为“锋”。
 *       你的准备阶段，你可以移去所有“锋”，摸等量的牌，然后本回合你使用【杀】无距离限制
 *       且次数上限+X（X为移去的“锋”数）。
 *
 * 覆盖：定义与池归属、受到伤害 / 造成伤害各触发一次、确认后先摸牌再置牌、
 *       准备阶段移锋摸牌 + 额外【杀】次数 + 无距离限制。
 */
import {
    BasicCardName, CardSuit, Faction, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { runTurnStart } from '../../src/engine/turn-manager'
import {
    BALANCE_EXT_POOL_IDS, BALANCE_POOL_IDS, BRAWL_POOL_IDS, CLASSIC_POOL_IDS, getGeneralById,
} from '../../src/engine/generals'
import { pendingCtx } from '../../src/engine/pending-context'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[界李通：推锋]')

const deck = (n = 24) => Array.from({ length: n }, (_, i) =>
    card(`lj-dk${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))

/** 界李通坐 generals[3]（暖方第一个） */
function setup(seed: number) {
    const s: any = build(['litong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], seed)
    const lt = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 41
    s.pendingResponseQueue = []
    s.deck = deck()
    return { s, lt }
}

// ── ① 定义与池归属 ──────────────────────────────────────────
{
    const def = getGeneralById('litong_jie')!
    const tf = def.skills.find(k => k.name === '推锋')!
    check('界李通：4 体力·魏·男', def.maxHp === 4 && def.kingdom === 'wei' && def.gender === 'male')
    check('界李通技能 id 用界版前缀', tf.id === 'litong_jie_tuifeng', tf.id)
    check('界李通只在乱斗池',
        BRAWL_POOL_IDS.includes('litong_jie')
        && ![CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS]
            .some(pool => pool.includes('litong_jie')))
    check('推锋文本：受到或造成伤害 + 摸牌 + 准备阶段无距离限制',
        tf.description.includes('受到或造成1点伤害')
        && tf.description.includes('摸一张牌')
        && tf.description.includes('无距离限制'), tf.description)
}

// ── ② 受到伤害：确认后先摸一张，再选一张置于武将牌上 ──────────
{
    const { s, lt } = setup(701)
    lt.hand = [card('lj-keep', BasicCardName.PEACH, CardSuit.HEART, 3)]
    dealDamage(s, s.generals[0], lt, 1)
    const ask = findPending(s, 'litong_jie_tuifeng')
    check('界李通受到伤害：询问推锋', !!ask, queue(s))
    check('界李通受到伤害：确认前不摸牌', lt.hand.length === 1, lt.hand.map((c: any) => c.id))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('界李通：确认后摸一张牌', lt.hand.length === 2, lt.hand.map((c: any) => c.id))
        const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD)
        check('界李通：摸牌后进入选牌（置于武将牌上）',
            !!pick && pendingCtx(pick).skillId === 'litong_jie_tuifeng', queue(s))
        if (pick) {
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lj-keep'] } as any)
            check('界李通：选中的牌成为“锋”',
                (lt.generalPile ?? []).some((c: any) => c.id === 'lj-keep'),
                lt.generalPile?.map((c: any) => c.id))
        }
    }
}

// ── ③ 造成伤害：同样触发推锋 ────────────────────────────────
{
    const { s, lt } = setup(702)
    lt.hand = [card('lj-a', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const foe = s.generals[0]
    dealDamage(s, lt, foe, 1)
    const ask = findPending(s, 'litong_jie_tuifeng')
    check('界李通造成伤害：询问推锋', !!ask && ask.targetGeneralIndex === 3, queue(s))
}

// ── ④ 准备阶段：移去所有“锋”，摸等量牌，本回合【杀】次数+X 且无距离 ──
{
    const s: any = setup(703).s
    const lt = s.generals[3]
    lt.generalPile = [
        card('lj-f1', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('lj-f2', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    lt.hand = []
    lt.extraSlashCount = 0
    lt.slashNoRangeTurn = false
    s.turnPhase = TurnPhase.TURN_START
    s.activePlayerFaction = Faction.WARM
    runTurnStart(s)
    check('推锋准备阶段：移去所有“锋”', (lt.generalPile ?? []).length === 0,
        lt.generalPile?.map((c: any) => c.id))
    check('推锋准备阶段：摸等量的牌', lt.hand.length >= 2, lt.hand.length)
    check('推锋准备阶段：本回合【杀】次数上限+2', lt.extraSlashCount === 2, lt.extraSlashCount)
    check('界李通准备阶段：本回合使用【杀】无距离限制', lt.slashNoRangeTurn === true)
}

finishChecks('界李通检查')