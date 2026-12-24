/**
 * 规则层决策普查：不跑 A/B、不谈胜率，只数「规则层每年动多少决策、动错了多少」。
 *
 * 为什么要它：F-398/F-400 之后评分层（特征 + 权重）已经量到天花板，
 * 预算挪回规则层。规则层每次改动都要先过「分叉率 ≥ 5%」这道门，
 * 而这个数此前只有零散的两个读数（NEGATE_THRESHOLD 2.5%、kill_expectimax 0.9%）。
 * 这里一次性把几类高频决策的「可改动量」量出来，给规则层排一个按频次 × 偏离度的队列。
 *
 * 口径（全部是**观测**，不改变任何决策）：
 *   1. 伤害牌目标：一次出牌只打一个目标时，选中的目标是不是场上血量最低的敌人；
 *      打到自己人（友伤）单独计数。
 *   2. 弃牌：弃掉的牌里有多少是桃 / 无懈 / 闪；弃牌集合是否就是「保留价值最低的 N 张」
 *      （不是的话说明还有别的约束在改弃牌顺序）。
 *   3. 技能询问：有多少询问被放弃（按 skillId 排序）。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_rule-census.ts --games=80 --start-seed=7000
 *   ... --dump=3   打印前 3 条样本，用于核对字段口径
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { getAttackRange } from '../../src/engine/game-state'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const games = Number(arg('games', '80'))
const startSeed = Number(arg('start-seed', '7000'))
const maxSteps = Number(arg('max-steps', '4000'))
const dumpLimit = Number(arg('dump', '0'))

// 默认关搜索：完整档单局 2 分钟，普查要的是「规则层自己怎么选」，而 F-377 已证完整档
// 出牌决策 15/15 采纳的就是规则首选，关掉搜索不改变普查对象，只把单局压到 0.2 秒。
if (!process.argv.includes('--full')) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    const errors = loadPatchBank({
        warm: { id: 'rule-census-fast', rules: [], experiments },
        cool: { id: 'rule-census-fast', rules: [], experiments },
    })
    if (errors.length > 0) {
        console.error('快速模式补丁校验失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(2)
    }
}

// 只有【杀】类受攻击范围限制；决斗/火攻/南蛮/万箭/水淹无距离要求，
// 把它们也按"够不着"算会高估距离问题、低估目标选择问题
const RANGE_LIMITED = new Set(['attack', 'fire_slash', 'thunder_slash', '杀', '火杀', '雷杀'])
const DAMAGE_CARDS = new Set(['杀', '火杀', '雷杀', '决斗', '南蛮入侵', '万箭齐发', '火攻', '水淹七军'])
const DAMAGE_KEY = /slash|duel|fire_attack|barbarian|arrows|flood|juedou|nanman|wanjian/
// DiscardTrace / PlayTrace 里的牌名走的是 data 层英文 key（dodge / peach / negate），中文名只在部分数据源出现
const HIGH_VALUE = new Set(['peach', 'negate', 'dodge', '桃', '无懈可击', '闪'])

interface Row {
    /** 决策时各座位的血量 / 阵营 / 手牌数，快照于动作之前 */
    hp: number[]
    faction: string[]
    hand: number[]
    alive: boolean[]
    actor: number
    cardName: Map<string, string>
    /** 各座位手牌 id，用来判"够不着的时候手里有没有武器/减马" */
    handIds: string[][]
    /** 各座位已装备的武器名 */
    weapon: string[]
    /** 各座位防具名与身份（判"低血目标打不进去/是主帅"） */
    armor: string[]
    role: string[]
    generalId: string[]
    handNames: string[][]
    cardSuit: Map<string, string>
}

function snapshotOf(state: GameState): Row {
    const cardName = new Map<string, string>()
    const hp: number[] = []
    const faction: string[] = []
    const hand: number[] = []
    const alive: boolean[] = []
    const handIds: string[][] = []
    const weapon: string[] = []
    const armor: string[] = []
    const role: string[] = []
    const generalId: string[] = []
    const handNames: string[][] = []
    const cardSuit = new Map<string, string>()
    for (const g of state.generals) {
        hp.push(g.hp)
        faction.push(String(g.faction))
        hand.push(g.hand.length)
        alive.push(g.hp > 0)
        handIds.push(g.hand.map((c) => c.id))
        weapon.push(String(g.equip.weapon?.name ?? ''))
        armor.push(String(g.equip.armor?.name ?? ''))
        role.push(String(g.seatRole ?? ''))
        generalId.push(String(g.generalId ?? ''))
        handNames.push(g.hand.map((c) => String(c.name)))
        for (const card of g.hand) { cardName.set(card.id, card.name); cardSuit.set(card.id, String(card.suit)) }
        for (const slot of [g.equip.weapon, g.equip.armor, g.equip.plus_horse, g.equip.minus_horse, g.equip.treasure]) {
            const anySlot = slot as unknown as { id?: string; name?: string } | null
            if (anySlot?.id && anySlot.name) { cardName.set(anySlot.id, anySlot.name); cardSuit.set(anySlot.id, String((anySlot as any).suit ?? '')) }
        }
    }
    for (const card of state.deck) cardName.set(card.id, card.name)
    for (const card of state.discard) cardName.set(card.id, card.name)
    return { hp, faction, hand, alive, handIds, weapon, armor, role, generalId, handNames, cardSuit, actor: state.activeGeneralIndex, cardName }
}

/** 武器牌名（data 层 key） */
const WEAPON_NAMES = new Set([
    'crossbow', 'double_swords', 'qinggang_sword', 'ice_sword', 'zhangba_spear',
    'green_dragon', 'stone_axe', 'fangtian_halberd', 'kylin_bow', 'guding_blade', 'zhuque_fan',
])
function isWeaponName(name: string | undefined): boolean {
    return !!name && WEAPON_NAMES.has(name)
}

const stats = {
    playDecisions: 0,
    damageSingle: 0,
    damageHitMinHp: 0,
    damageMissedLower: 0,
    damageFriendly: 0,
    damageUnknownCard: 0,
    missedGapSum: 0,
    missImmune: 0,
    missReachable: 0,
    missUnreachable: 0,
    missNoWeapon: 0,
    missHoldingWeapon: 0,
    missLethal: 0,
    missArmor: 0,
    missPlain: 0,
    discardDecisions: 0,
    discardHighValue: 0,
    discardOffOrder: 0,
    /** 手牌全是桃/无懈/闪（弃哪张都掉高价牌，属被迫） */
    discardAllHighHand: 0,
    /** 弃了高价牌却留下了非高价牌——唯一值得人工复核的弃牌结构信号 */
    discardHighWithNonHighKept: 0,
    skillAsks: 0,
    skillDeclined: 0,
    chosenWithAct: 0,
    chosenNoAct: 0,
    gapHist: new Map<number, number>(),
}

let playDumps = 0
let discardDumps = 0
const panel: string[] = []

const missedSamples: string[] = []
const weaponSamples: string[] = []
const lethalSamples: string[] = []
const friendlySamples: string[] = []
const discardStructureSamples: string[] = []
const skillTally = new Map<string, { asks: number; declined: number }>()
const liuliSamples: string[] = []
const chosenPanic = new Map<string, number>()

for (let i = 0; i < games; i++) {
    const seed = startSeed + i
    let snap: Row | null = null
    // 决策前的完整状态：判"低血目标到底在不在攻击范围内"必须用真实距离，不能靠候选反推
    let snapState: GameState | null = null
    try {
        runSelfPlayGame(seed, i % 2 === 0 ? Faction.WARM : Faction.COOL, {
            maxSteps,
            onSnapshot: (state) => { snap = snapshotOf(state); snapState = state },
            onDecision: (trace) => {
                const row = snap ? { ...snap, actor: trace.activeIndex >= 0 ? trace.activeIndex : snap.actor } : null
                if (trace.play) {
                    stats.playDecisions++
                    const chosen = trace.play.candidates.find((c) => c.chosen && c.act)
                    const act = chosen?.act
                    if (chosen) stats.chosenWithAct++
                    else stats.chosenNoAct++
                    if (dumpLimit > 0 && playDumps < dumpLimit) {
                        playDumps++
                        const top = [...trace.play.candidates].sort((a, b) => (b.final ?? b.score) - (a.final ?? a.score)).slice(0, 4)
                        panel.push(`  seed ${seed} plan=${trace.play.plan} 候选 ${trace.play.candidates.length}：` +
                            top.map((c) => `${c.key}[${(c.final ?? c.score).toFixed(0)}]${c.chosen ? '*' : ''}${c.act ? '+act' : ''}`).join(' | ') +
                            `  act=${JSON.stringify(chosen?.act).slice(0, 160)}`)
                    }
                    if (row && act && act.kind === 'card') {
                        const name = row.cardName.get(act.cardId)
                        const label = name ?? chosen?.key ?? act.cardId
                        const isDamage = (name ? DAMAGE_CARDS.has(name) : false) || DAMAGE_KEY.test(chosen?.key ?? '')
                        const targets = act.targetIndices ?? []
                        if (isDamage && targets.length === 1) {
                            stats.damageSingle++
                            const target = targets[0]
                            const actorFaction = row.faction[row.actor]
                            if (row.faction[target] && row.faction[target] === actorFaction) {
                                stats.damageFriendly++
                                if (friendlySamples.length < dumpLimit && dumpLimit > 0) {
                                    friendlySamples.push(`seed ${seed} ${label} → 座位 ${target}（同阵营 ${actorFaction}）`)
                                }
                            }
                            let minHp = Infinity
                            let minIndex = -1
                            for (let k = 0; k < row.hp.length; k++) {
                                if (!row.alive[k]) continue
                                if (row.faction[k] === actorFaction) continue
                                if (row.hp[k] < minHp) { minHp = row.hp[k]; minIndex = k }
                            }
                            if (minIndex < 0) {
                                // 没有敌人可打（不该发生），跳过
                            } else if (row.hp[target] <= minHp) {
                                stats.damageHitMinHp++
                            } else {
                                stats.damageMissedLower++
                                // 低血目标在不在攻击范围内：真距离口径。
                                // 不在 → 评分层改不动，得先解决"到达"（装武器/拆 +1 马）。
                                const st = snapState
                                const actorG = st?.generals[row.actor]
                                const lowG = st?.generals[minIndex]
                                const lowInRange = !RANGE_LIMITED.has(String(name ?? '')) || !!(st && actorG && lowG
                                    && getAttackRange(actorG, lowG, st.generals).inRange)
                                // 低血目标是否真的吃得到这张牌：藤甲免疫普通杀、仁王盾挡黑杀（青釭剑除外）、
                                // 火攻要求目标有手牌——不先排掉这些，1 血「没打」多数是假阳性。
                                const realName = row.cardName.get(act.cardId) ?? String(name ?? '')
                                const realSuit = row.cardSuit.get(act.cardId) ?? ''
                                const actorWeapon = row.weapon[row.actor] ?? ''
                                const lowArmor = row.armor[minIndex] ?? ''
                                let lowCanHit = true
                                const isNormalSlash = realName === 'attack' || realName === 'slash'
                                const isAnySlash = isNormalSlash || realName === 'fire_slash' || realName === 'thunder_slash'
                                if (isNormalSlash && lowArmor === 'vine' && actorWeapon !== 'qinggang_sword') lowCanHit = false
                                if (isAnySlash && lowArmor === 'nioh_shield' && (realSuit === 'spade' || realSuit === 'club') && actorWeapon !== 'qinggang_sword') lowCanHit = false
                                if (realName === 'fire_attack') {
                                    if (row.hand[minIndex] === 0) lowCanHit = false
                                    else {
                                        // 火攻还要弃同花色牌：手里没有目标任一花色就等于打不出伤害
                                        const actorSuits = new Set((row.handIds[row.actor] ?? []).map((id) => row.cardSuit.get(id)))
                                        const targetSuits = new Set((row.handIds[minIndex] ?? []).map((id) => row.cardSuit.get(id)))
                                        const overlap = [...targetSuits].some((su) => !!su && actorSuits.has(su))
                                        if (!overlap) lowCanHit = false
                                    }
                                }
                                if (!lowCanHit) {
                                    stats.missImmune++
                                }
                                else if (lowInRange) {
                                    stats.missReachable++
                                    // 分类：能打却没打，是哪种情况
                                    if (row.hp[minIndex] <= 1) {
                                        stats.missLethal++
                                        if (lethalSamples.length < dumpLimit && dumpLimit > 0) {
                                            const top = [...trace.play.candidates]
                                                .sort((a, b) => (b.final ?? b.score) - (a.final ?? a.score))
                                                .slice(0, 4)
                                            lethalSamples.push(
                                                `seed ${seed} step ${trace.step} ${label} → 座位 ${target}(hp${row.hp[target]})，` +
                                                `1 血目标 座位 ${minIndex} 没打；候选 ${top.map((c) => `${c.key}[${(c.final ?? c.score).toFixed(0)}]${c.chosen ? '*' : ''}`).join(' | ')}`
                                                + ` | 行动 座位${row.actor}(${row.faction[row.actor]}) 目标 ${row.faction[minIndex]} 所打 ${row.faction[target]}` + ` | 目标态 座位${minIndex}=${row.generalId[minIndex]} 手[${row.handNames[minIndex].join(',')}] 甲=${row.armor[minIndex] || '-'} 主=${row.role[minIndex]}`
                                                + ` / 所打 座位${target}=${row.generalId[target]} 手[${row.handNames[target].join(',')}] 甲=${row.armor[target] || '-'} 主=${row.role[target]}`)
                                        }
                                    }
                                    else if (row.armor[minIndex]) stats.missArmor++
                                    else stats.missPlain++
                                }
                                else {
                                    stats.missUnreachable++
                                    // 够不着的时候手里有没有武器牌（有装备却没装 → 距离问题自己就能解）
                                    const actor = row.actor
                                    const heldWeapon = (row.handIds[actor] ?? [])
                                        .some((id) => isWeaponName(row.cardName.get(id)))
                                    if (!isWeaponName(row.weapon[actor])) {
                                        stats.missNoWeapon++
                                        if (heldWeapon) {
                                            stats.missHoldingWeapon++
                                            if (weaponSamples.length < dumpLimit && dumpLimit > 0) {
                                                const top = [...trace.play.candidates]
                                                    .sort((a, b) => (b.final ?? b.score) - (a.final ?? a.score))
                                                    .slice(0, 5)
                                                weaponSamples.push(
                                                    `seed ${seed} ${label} → 座位 ${target}(hp${row.hp[target]})，` +
                                                    `最低 hp${row.hp[minIndex]}(座位 ${minIndex}) 够不着；` +
                                                    `武器在手 ${top.map((c) => `${c.key}[${(c.final ?? c.score).toFixed(0)}]${c.chosen ? '*' : ''}`).join(' | ')}`)
                                            }
                                        }
                                    }
                                }
                                const gap = row.hp[target] - minHp
                                stats.missedGapSum += gap
                                stats.gapHist.set(gap, (stats.gapHist.get(gap) ?? 0) + 1)
                                if (missedSamples.length < dumpLimit && dumpLimit > 0) {
                                    missedSamples.push(
                                        `seed ${seed} ${label} → 座位 ${target}(hp${row.hp[target]})，` +
                                        `场上最低 hp${minHp}（座位 ${minIndex}）`)
                                }
                            }
                        } else if (targets.length === 1 && act.kind === 'card' && !name) {
                            stats.damageUnknownCard++
                        }
                    }
                }
                if (trace.discard) {
                    stats.discardDecisions++
                    const list = trace.discard.candidates
                    const thrown = list.filter((c) => c.chosen)
                    if (dumpLimit > 0 && discardDumps < 2) {
                        discardDumps++
                        panel.push(`  DISCARD seed ${seed} excess=${trace.discard.excess} hand=${trace.discard.handBefore}/${trace.discard.handLimit}：` +
                            list.map((c) => `${c.name}(${c.keep})${c.chosen ? '*' : ''}`).join(' '))
                    }
                    for (const card of thrown) if (HIGH_VALUE.has(card.name)) stats.discardHighValue++
                    const thrownHigh = thrown.filter((card) => HIGH_VALUE.has(card.name))
                    if (thrownHigh.length > 0) {
                        const kept = list.filter((card) => !card.chosen)
                        if (list.every((card) => HIGH_VALUE.has(card.name))) stats.discardAllHighHand++
                        else if (kept.some((card) => !HIGH_VALUE.has(card.name))) {
                            stats.discardHighWithNonHighKept++
                            if (discardStructureSamples.length < Math.max(dumpLimit, 1)) {
                                discardStructureSamples.push(
                                    `seed ${seed} excess=${trace.discard.excess} 弃高价[${thrownHigh.map((c) => `${c.name}(${c.keep})`).join(',')}] ` +
                                    `留非高价[${kept.filter((c) => !HIGH_VALUE.has(c.name)).map((c) => `${c.name}(${c.keep})`).join(',')}]`)
                            }
                        }
                    }
                    // 弃牌集合是否等于「保留价值最低的 excess 张」
                    const sorted = [...list].sort((a, b) => a.keep - b.keep)
                    const expect = new Set(sorted.slice(0, trace.discard.excess).map((c) => c.id))
                    const actual = new Set(thrown.map((c) => c.id))
                    const same = expect.size === actual.size && [...expect].every((id) => actual.has(id))
                    if (!same) stats.discardOffOrder++
                }
                if (trace.skill) {
                    stats.skillAsks++
                    const chosen = trace.skill.chosen
                    chosenPanic.set(chosen, (chosenPanic.get(chosen) ?? 0) + 1)
                    const lowered = chosen.toLowerCase()
                    const declined = lowered.includes('decline') || lowered.includes('cancel') ||
                        lowered.includes('pass') || lowered === 'no' || lowered === 'none'
                    const entry = skillTally.get(trace.skill.skillId) ?? { asks: 0, declined: 0 }
                    entry.asks++
                    if (declined) { stats.skillDeclined++; entry.declined++ }
                    skillTally.set(trace.skill.skillId, entry)
                    if (trace.skill.skillId.includes('liuli') && declined && liuliSamples.length < Math.max(dumpLimit, 1) && row) {
                        const a = trace.activeIndex >= 0 ? trace.activeIndex : row.actor
                        const others = row.hp.map((hp, k) => k === a ? null : `座${k}:${row.generalId[k]}(${row.faction[k]},hp${hp},甲${row.armor[k] || '-'},手${row.hand[k]},武${row.weapon[k] || '-'})`).filter(Boolean).join(' ')
                        const pendingNow = snapState?.pendingResponseQueue?.[0]
                        const pctx = pendingNow?.context ?? {}
                        const ctxBrief = `attacker=${pctx.attackerIndex ?? '?'} needed=${pctx.requiredDodges ?? '?'} pending=${pendingNow?.type ?? '-'}`
                        liuliSamples.push(`seed ${seed} step ${trace.step} options=[${trace.skill.options.join(',')}] chosen=${chosen} ${ctxBrief} | 大乔座${a}(${row.faction[a]}) hp${row.hp[a]} 手[${(row.handNames[a] ?? []).join(',')}] 武${row.weapon[a] || '-'} 甲${row.armor[a] || '-'} | 其他人 ${others}`)
                    }
                }
            },
        })
    } catch {
        // 卡死局（如既有的 seed 1018）在这里跳过，不污染统计
    }
}

const pct = (a: number, b: number): string => (b === 0 ? '—' : `${(a / b * 100).toFixed(1)}%`)

console.log(`局数 ${games}（种子 ${startSeed}–${startSeed + games - 1}）`)
console.log('')
console.log('【出牌决策】')
console.log(`  出牌决策 ${stats.playDecisions}，选中候选带 act ${stats.chosenWithAct} / 不带 ${stats.chosenNoAct}`)
console.log('')
console.log('【伤害牌目标】')
console.log(`  单体伤害牌决策        ${stats.damageSingle}`)
console.log(`  打了血量最低的敌人    ${stats.damageHitMinHp}（${pct(stats.damageHitMinHp, stats.damageSingle)}）`)
console.log(`  其中当前牌型打不了    ${stats.missImmune}（藤甲/仁王盾/火攻空手）`)
console.log(`  放过了更低血的敌人    ${stats.damageMissedLower}（${pct(stats.damageMissedLower, stats.damageSingle)}）` +
    `，平均多打 ${stats.damageMissedLower ? (stats.missedGapSum / stats.damageMissedLower).toFixed(2) : '—'} 点血`)
console.log(`  打到同阵营            ${stats.damageFriendly}（${pct(stats.damageFriendly, stats.damageSingle)}）`)
// 口径自检：两桶之和必须等于"放过更低血"总数，否则下面的分类就是错的
if (stats.missReachable + stats.missUnreachable + stats.missImmune !== stats.damageMissedLower) {
    console.error(`口径自检失败：${stats.missReachable} + ${stats.missUnreachable} + ${stats.missImmune} != ${stats.damageMissedLower}`)
    process.exit(3)
}
if (stats.missLethal + stats.missArmor + stats.missPlain !== stats.missReachable) {
    console.error(`口径自检失败：可改桶三分类之和 != ${stats.missReachable}`)
    process.exit(3)
}
console.log(`    其中低血目标在候选里  ${stats.missReachable}（范围内却没打）`)
console.log(`      其中 1 血斩杀没打  ${stats.missLethal}（强错误信号）`)
console.log(`      其中目标有防具      ${stats.missArmor}`)
console.log(`      其中无防具、非斩杀  ${stats.missPlain}`)
console.log(`    低血目标候选里没有    ${stats.missUnreachable}（距离/装备限制，评分改不动）`)
console.log(`      其中自己没武器      ${stats.missNoWeapon}，手牌里握着武器牌 ${stats.missHoldingWeapon}`)
if (stats.gapHist.size > 0) {
    const buckets = [...stats.gapHist.entries()].sort((a, b) => a[0] - b[0])
    console.log(`  血差分布              ${buckets.map(([gap, n]) => `差${gap}:${n}`).join(' / ')}`)
}
if (stats.damageUnknownCard) console.log(`  卡片名未解析          ${stats.damageUnknownCard}`)
console.log('')
console.log('【弃牌】')
console.log(`  弃牌决策              ${stats.discardDecisions}`)
console.log(`  弃掉桃/无懈/闪        ${stats.discardHighValue}（${pct(stats.discardHighValue, stats.discardDecisions)} 次决策里有）`)
console.log(`  弃牌顺序≠保留值最低   ${stats.discardOffOrder}（${pct(stats.discardOffOrder, stats.discardDecisions)}）`)
console.log(`  手牌全是高价牌被迫弃 ${stats.discardAllHighHand}（${pct(stats.discardAllHighHand, stats.discardHighValue ? stats.discardHighValue : 1)}，占弃高价决策）`)
console.log(`  弃高价留非高价       ${stats.discardHighWithNonHighKept}（${pct(stats.discardHighWithNonHighKept, stats.discardHighValue ? stats.discardHighValue : 1)}，需复核）`)
console.log('')
console.log('【技能询问】')
console.log(`  询问 ${stats.skillAsks}，放弃 ${stats.skillDeclined}（${pct(stats.skillDeclined, stats.skillAsks)}）`)
const topDecline = [...skillTally.entries()]
    .filter(([, v]) => v.asks >= 5)
    .sort((a, b) => b[1].asks - a[1].asks)
    .slice(0, 12)
for (const [id, v] of topDecline) {
    console.log(`    ${id.padEnd(28)} 询问 ${String(v.asks).padStart(4)}  放弃 ${String(v.declined).padStart(4)}（${pct(v.declined, v.asks)}）`)
}
if (dumpLimit > 0) {
    console.log('')
    console.log('【出牌候选样本】')
    for (const line of panel) console.log(line)
    console.log('【样本：1 血目标没打】')
for (const line of lethalSamples) console.log('  ' + line)
console.log('【样本：握着武器牌却够不着】')
for (const line of weaponSamples) console.log('  ' + line)
if (missedSamples.length > 0) console.log('【样本：放过更低血目标】')
    for (const line of missedSamples) console.log('  ' + line)
    console.log('【样本：打到同阵营】')
    for (const line of friendlySamples) console.log('  ' + line)
    console.log('【技能 chosen 取值分布（前 8）】')
    for (const [key, count] of [...chosenPanic.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
        console.log(`  ${String(count).padStart(5)}  ${key}`)
    }
}





if (discardStructureSamples.length > 0) {
        console.log('【样本：弃高价留非高价】')
        for (const line of discardStructureSamples) console.log('  ' + line)
    }
    if (liuliSamples.length > 0) {
    console.log('')
    console.log('【样本：流离放弃】')
    for (const line of liuliSamples) console.log('  ' + line)
}
