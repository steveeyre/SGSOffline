/**
 * 信念层（`ai-belief`）与「敌方手里可能有桃」的显式输入检查。
 *
 * 1. 信念层口径：`saveChance` 是目标阵营（含本人）在同一未知牌池上的无放回联合估计
 *    （不是各人连乘）；空手牌队友不入池；明牌桃 = 1；阵亡目标 = 0。
 *    `likelyPeachHolders` 按后验降序、空手不入榜；`enemyTeamPeachChance` 与
 *    `teamResource('peach')` 同源且不小于任一单座位的 P(桃)。
 * 2. 规则层显式输入（`belief_peach_guard`，默认关）：
 *    - 关：规则层基线不变（能斩杀时先【杀】）；
 *    - 开：本回合能打死、但敌营「可能有桃」的救援概率过门槛 → 先拆/顺「最可能握桃的人」，
 *      再去打伤害（拆/顺的 `act.targetIndices` 指向那个人）；
 *    - 救援概率低于门槛（敌营手里牌少）时不触发，仍按基线先杀。
 * 3. 特征层显式输入：`PUBLIC_VALUE_FEATURES` 末尾有 `foe_team_peach_risk`，
 *    数值等于敌方阵营至少一张桃的联合概率，且只读公开信息。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, GamePhase, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiPlayOne, takePlayTrace } from '../../src/engine/local-ai'
import { aiState } from '../../src/engine/local-ai-state'
import { loadPatchBank } from '../../src/engine/ai-variant'
import {
    enemyTeamPeachChance, likelyPeachHolders, saveChance, seatBelief,
} from '../../src/engine/ai-belief'
import { groupAtLeastOne, handDodgeChance, rememberCards, teamResource } from '../../src/engine/ai-memory'
import { PUBLIC_VALUE_FEATURES, publicValueFeatures } from '../../src/engine/ai-value-public'
import { buildMatch, card, check, finishChecks } from '../harness'

const AI_FACTION = Faction.COOL

/**
 * 摆一个「本回合能打死 3 号」的局面：
 *   - AI（cool，0 号位张飞）手牌 = 【过河拆桥】+【杀】，装备麒麟弓（射程 5，够得着 3/4/5 号位）；
 *   - 敌方 3 号 1 血（本回合可斩杀），手牌 = focusHand 张背面暗牌；
 *   - 敌方 5 号手牌 = mateHand 张背面暗牌（能否救回全看他）；
 *   - 牌堆 120 张【闪】（把未知牌池撑到真实量级；桃不在牌堆明面上）。
 */
function peachBoard(prefix: string, focusHand: number, mateHand: number): any {
    const s: any = buildMatch(['caocao', 'zhenji', 'guojia'], ['zhangfei', 'sunquan', 'huatuo'], 7001)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = AI_FACTION
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hand = []
        g.equip = {} as any
        g.judgeZone = []
    }
    s.generals[0].hand = [
        card(`${prefix}-dismantle`, TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
        card(`${prefix}-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[0].equip = {
        weapon: card(`${prefix}-bow`, EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
    }
    s.generals[3].hp = 1
    const hidden = [BasicCardName.DODGE, BasicCardName.DODGE, BasicCardName.ATTACK, BasicCardName.PEACH]
    for (let i = 0; i < focusHand; i++) {
        s.generals[3].hand.push(card(`${prefix}-f${i}`, hidden[i % hidden.length], CardSuit.DIAMOND, (i % 9) + 1))
    }
    for (let i = 0; i < mateHand; i++) {
        s.generals[5].hand.push(card(`${prefix}-m${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    }
    s.deck = Array.from({ length: 120 }, (_, i) =>
        card(`${prefix}-d${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    return s
}

interface PlayOpt {
    key: string
    score: number
    targets: number[]
    chosen: boolean
}

/** 用 collectOnly 拿规则层候选并按得分排序（chosen 取决策轨迹里真正选中的那个键） */
function playOptions(state: any): PlayOpt[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(state, AI_PLAYER_ID, true)
    const trace: any = takePlayTrace()
    const opts = (aiState.collectedPlayOptions ?? []) as Array<{
        key: string; score: number; act?: { targetIndices?: number[] }
    }>
    aiState.collectedPlayOptions = null
    const chosenKey = trace?.candidates?.find((c: any) => c.chosen)?.key
    const sorted = [...opts].sort((a, b) => b.score - a.score)
    const chosenIndex = Math.max(0, sorted.findIndex((o) => o.key === chosenKey))
    return sorted.map((o, i) => ({
        key: o.key,
        score: o.score,
        targets: o.act?.targetIndices ?? [],
        chosen: i === chosenIndex,
    }))
}

const guardPatch = { id: 'belief-peach-guard', rules: [], experiments: { belief_peach_guard: true } }

function choose(state: any, guard: boolean): { key: string; targets: number[]; top: string } {
    loadPatchBank(guard ? { warm: guardPatch, cool: guardPatch } : null)
    try {
        const opts = playOptions(state)
        const chosen = opts.find((o) => o.chosen) ?? opts[0]
        return {
            key: chosen?.key ?? '',
            targets: chosen?.targets ?? [],
            top: opts.slice(0, 3).map((o) => `${o.key}:${Math.round(o.score)}`).join(' | '),
        }
    } finally {
        loadPatchBank(null)
    }
}

console.log('[信念层口径：会救人的桃是联合概率，不是某人拍脑袋的常数]')
{
    // 3 号 1 血 1 张暗牌、5 号 5 张暗牌
    const s = peachBoard('unit-a', 1, 5)
    const chance = saveChance(s, AI_PLAYER_ID, 3)
    const joint = groupAtLeastOne(s, AI_PLAYER_ID, [3, 5], 'peach')
    check('saveChance 等于目标阵营（含本人）在同一未知牌池上的联合估计',
        Math.abs(chance - joint) < 1e-9, { chance, joint })
    const b3 = seatBelief(s, AI_PLAYER_ID, 3)
    const b5 = seatBelief(s, AI_PLAYER_ID, 5)
    check('saveChance 不低于任一阵营成员的单独 P(桃)（联合 ≥ 单人）',
        chance >= b3.pPeach && chance >= b5.pPeach && chance > b3.pPeach, { chance, p3: b3.pPeach, p5: b5.pPeach })
    // 手牌多的人更可能藏桃
    const holders = likelyPeachHolders(s, AI_PLAYER_ID)
    check('likelyPeachHolders 按 P(桃) 降序、空手不入榜：5 号（5 张）排在 3 号（1 张）前面',
        holders.length === 2 && holders[0].index === 5 && holders[0].pPeach > holders[1].pPeach,
        holders.map((h) => ({ i: h.index, p: Number(h.pPeach.toFixed(3)) })))
    check('enemyTeamPeachChance 与 teamResource(peach) 同源且不低于最大单座位',
        Math.abs(enemyTeamPeachChance(s, AI_PLAYER_ID) - teamResource(s, AI_PLAYER_ID, 'peach').atLeastOne) < 1e-9
        && enemyTeamPeachChance(s, AI_PLAYER_ID) >= holders[0].pPeach,
        { team: enemyTeamPeachChance(s, AI_PLAYER_ID), top: holders[0].pPeach })

    // 空手牌的队友不进池：只有 3 号 3 张牌时 saveChance 就是单人后验
    const solo = peachBoard('unit-b', 3, 0)
    const soloChance = saveChance(solo, AI_PLAYER_ID, 3)
    check('空手牌队友不入池：只有 3 号有手牌时 saveChance 等于 3 号自己的 P(桃)',
        Math.abs(soloChance - seatBelief(solo, AI_PLAYER_ID, 3).pPeach) < 0.01,
        { saveChance: soloChance, p3: seatBelief(solo, AI_PLAYER_ID, 3).pPeach })

    // 明牌桃 → 1：5 号那张亮出来的就是桃，绝杀必被救回
    const shown = peachBoard('unit-c', 1, 5)
    const shownPeach = shown.generals[5].hand[0]
    shownPeach.name = BasicCardName.PEACH
    rememberCards(shown, 5, [shownPeach], 'check')
    check('明牌【桃】时 saveChance 直接为 1（信念层与记忆层同一口径）',
        saveChance(shown, AI_PLAYER_ID, 3) === 1
        && seatBelief(shown, AI_PLAYER_ID, 5).knownPeach === true
        && likelyPeachHolders(shown, AI_PLAYER_ID)[0].index === 5,
        { save: saveChance(shown, AI_PLAYER_ID, 3), top: likelyPeachHolders(shown, AI_PLAYER_ID)[0] })

    // 阵亡目标 → 0
    const dead = peachBoard('unit-d', 1, 5)
    dead.generals[3].alive = false
    check('阵亡目标的 saveChance 为 0', saveChance(dead, AI_PLAYER_ID, 3) === 0, saveChance(dead, AI_PLAYER_ID, 3))
}

console.log('[规则层显式输入：敌方「可能有桃」→ 先拆/顺最可能握桃的人，再打伤害]')
{
    // 3 号 1 血 1 张牌、5 号 5 张牌：3 号可斩杀，但敌营有桃救回的概率 0.45（≥ 0.4 门槛）
    {
        const seed = peachBoard('rule-a', 1, 5)
        const off = choose(seed, false)
        const on = choose(peachBoard('rule-a', 1, 5), true)
        check('开关关：基线先【杀】（斩杀窗口里【杀】压过拆/顺）', off.key === 'slash', off)
        check('开关开：先拆/顺，目标是最可能握桃的 5 号（不是 1 血的 3 号）',
            on.key === 'dismantle' && on.targets[0] === 5, on)
    }
    // 3 号 4 张、5 号 4 张：saveChance 0.54，5 号略高 → 拆 5 号
    {
        const off = choose(peachBoard('rule-b', 4, 4), false)
        const on = choose(peachBoard('rule-b', 4, 4), true)
        check('开关关（双方都有 4 张暗牌）：基线先【杀】', off.key === 'slash', off)
        check('开关开：拆/顺对象按 P(桃) 排队选 5 号，而不是手牌同样多的 3 号',
            on.key === 'dismantle' && on.targets[0] === 5, on)
    }
    // 3 号 3 张、5 号空手：saveChance ≈ 0.24 < 0.4 门槛，不触发，保持基线先杀
    {
        const off = choose(peachBoard('rule-c', 3, 0), false)
        const on = choose(peachBoard('rule-c', 3, 0), true)
        check('救援概率低于门槛（3 号 3 张、队友空手）：开关开也不改基线，仍先【杀】',
            off.key === 'slash' && on.key === 'slash', { off, on })
    }
    // 按口径算出来的概率确实过/不过门槛（防止门槛与断言脱节）
    check('门槛核对：f1m5 与 f4m4 的 saveChance ≥ 0.4，f3m0 < 0.4',
        saveChance(peachBoard('th-a', 1, 5), AI_PLAYER_ID, 3) >= 0.4
        && saveChance(peachBoard('th-b', 4, 4), AI_PLAYER_ID, 3) >= 0.4
        && saveChance(peachBoard('th-c', 3, 0), AI_PLAYER_ID, 3) < 0.4,
        {
            a: saveChance(peachBoard('th-a', 1, 5), AI_PLAYER_ID, 3),
            b: saveChance(peachBoard('th-b', 4, 4), AI_PLAYER_ID, 3),
            c: saveChance(peachBoard('th-c', 3, 0), AI_PLAYER_ID, 3),
        })
}

console.log('[特征层显式输入：foe_team_peach_risk 只读公开信息]')
{
    const idx = PUBLIC_VALUE_FEATURES.indexOf('foe_team_peach_risk')
    const s = peachBoard('feat-a', 1, 5)
    const vec = publicValueFeatures(s, AI_FACTION)
    check('PUBLIC_VALUE_FEATURES 登记了 foe_team_peach_risk，且特征向量与名单等长',
        idx >= 0 && vec.length === PUBLIC_VALUE_FEATURES.length, { idx, dims: PUBLIC_VALUE_FEATURES.length, vec: vec.length })
    check('foe_team_peach_risk 的值等于敌方阵营至少一张桃的联合概率',
        Math.abs(vec[idx] - enemyTeamPeachChance(s, AI_PLAYER_ID)) < 1e-6,
        { feat: vec[idx], chance: enemyTeamPeachChance(s, AI_PLAYER_ID) })
    // 保持两边手牌张数不变，只把暗牌互换（同样是背面牌，公开信息里只有张数）→ 特征不变
    const swapped = peachBoard('feat-a', 1, 5)
    const a = swapped.generals[3].hand[0]
    const b = swapped.generals[5].hand[0]
    swapped.generals[3].hand[0] = b
    swapped.generals[5].hand[0] = a
    const vec2 = publicValueFeatures(swapped, AI_FACTION)
    check('foe_team_peach_risk 只读公开信息：敌营暗牌互换（张数不变）后数值不变',
        Math.abs(vec2[idx] - vec[idx]) < 1e-6, { before: vec[idx], after: vec2[idx] })
}

console.log('[信念层实验：belief_ml_calib 只校准未知手牌，明牌/无未知不变]')
{
    const s = peachBoard('calib-a', 1, 5)
    const raw = seatBelief(s, AI_PLAYER_ID, 3).pPeach
        const rawTeam = enemyTeamPeachChance(s, AI_PLAYER_ID)
        const rawSave = saveChance(s, AI_PLAYER_ID, 3)
        const rawDodge = seatBelief(s, AI_PLAYER_ID, 3).pDodge
        const rawDodgeChance = handDodgeChance(s, AI_PLAYER_ID, 3)
        const patch = { id: 'belief-ml-calib', rules: [], experiments: { belief_ml_calib: true } }
        loadPatchBank({ warm: patch, cool: patch })
        try {
            const calibrated = seatBelief(s, AI_PLAYER_ID, 3).pPeach
            check('开关开：低概率段被抬升（离线拟合方向），且仍为合法概率',
                calibrated > raw && calibrated > 0 && calibrated < 1, { raw, calibrated })
            const calTeam = enemyTeamPeachChance(s, AI_PLAYER_ID)
            const calSave = saveChance(s, AI_PLAYER_ID, 3)
            check('开关开：阵营级敌营桃概率 / saveChance 同步抬升到合法概率',
                calTeam > rawTeam && calSave > rawSave && calTeam <= 1 && calSave <= 1,
                { rawTeam, calTeam, rawSave, calSave })
            const calDodge = seatBelief(s, AI_PLAYER_ID, 3).pDodge
            check('开关开：seatBelief.pDodge 被校准且 handDodgeChance 与之同口径',
                calDodge !== rawDodge && calDodge > 0 && calDodge < 1
                && Math.abs(handDodgeChance(s, AI_PLAYER_ID, 3) - calDodge) < 1e-12,
                { rawDodge, calDodge, rawDodgeChance, handDodge: handDodgeChance(s, AI_PLAYER_ID, 3) })
        // 明牌桃：保持确定的 1
        const shownBoard = peachBoard('calib-b', 1, 5)
        const shownCard = shownBoard.generals[5].hand[0]
        shownCard.name = BasicCardName.PEACH
        rememberCards(shownBoard, 5, [shownCard], 'check')
        const shown = seatBelief(shownBoard, AI_PLAYER_ID, 5)
        check('开关开：明牌桃仍为确定的 1', shown.knownPeach && shown.pPeach === 1, shown)
            check('开关开：明牌桃时敌营桃概率仍为 1', enemyTeamPeachChance(shownBoard, AI_PLAYER_ID) === 1,
                enemyTeamPeachChance(shownBoard, AI_PLAYER_ID))
        // 无未知牌（全明牌）不校准：直接保持 0 或 1
        const allKnown = peachBoard('calib-c', 1, 5)
        for (const c of allKnown.generals[5].hand) rememberCards(allKnown, 5, [c], 'check')
        const known = seatBelief(allKnown, AI_PLAYER_ID, 5)
        check('开关开：全明牌手牌保持确定性 0/1', known.unknown === 0 && (known.pPeach === 0 || known.pPeach === 1),
            { unknown: known.unknown, pPeach: known.pPeach, knownPeach: known.knownPeach })
        } finally {
            loadPatchBank(null)
        }
        const off = seatBelief(peachBoard('calib-d', 1, 5), AI_PLAYER_ID, 3).pPeach
        check('开关关：seatBelief 与旧口径完全一致', Math.abs(off - raw) < 1e-12, { raw, off })
        check('开关关：pDodge / handDodgeChance 与旧口径完全一致',
            Math.abs(seatBelief(peachBoard('calib-g', 1, 5), AI_PLAYER_ID, 3).pDodge - rawDodge) < 1e-12
            && Math.abs(handDodgeChance(peachBoard('calib-h', 1, 5), AI_PLAYER_ID, 3) - rawDodgeChance) < 1e-12,
            { rawDodge, rawDodgeChance })
        check('开关关：敌营桃概率 / saveChance 与旧口径完全一致',
            Math.abs(enemyTeamPeachChance(peachBoard('calib-e', 1, 5), AI_PLAYER_ID) - rawTeam) < 1e-12
            && Math.abs(saveChance(peachBoard('calib-f', 1, 5), AI_PLAYER_ID, 3) - rawSave) < 1e-12,
            { rawTeam, rawSave })
    }

finishChecks('信念层检查')
