/**
 * 自对弈失误分类：把“明显不该这样走”的决策从 trace 里挑出来，按类型计数。
 *
 * 只统计规则上明确错误的动作，不评价风格差异；命中数用于看改动有没有
 * 把某类失误压下去，比单看总胜率更敏感。
 */
import { Faction, ResponseType } from 'sgsoffline-shared'
import { NEGATE_THRESHOLD, negateCounterDirection, type NegateCounterDirection } from '../../src/engine/ai-policy'
import type { PlayTrace, RespondTrace } from '../../src/engine/local-ai'

export interface DecisionTrace {
    seed: number
    step: number
    round: number
    faction?: Faction
    activeIndex: number
    play?: PlayTrace
    respond?: RespondTrace
}

export type MistakeKind =
    | 'missed-kill'
    | 'focus-drift'
    | 'landlord-passive'
    | 'wasted-negate'
    | 'missed-critical-negate'
    | 'negate-backfire'
    | 'negate-counter-missed'
    | 'dodge-decline-lethal'
    // 前瞻改写了规则层首选、但被改写后的动作其实更差（如把"保留无懈"翻成"反制换补牌"）。
    // 旧逻辑遇 search.swapped 一律 return null，于是这类"搜索自己失误"完全不进统计。
    // 现在规则首选其实更差（候选里存在分数更高的同池候选）时，单独记一类供复盘。
    | 'search-swap-missed'
    // 先交牌、后过牌：重铸【铁索】/【无中生有】是零成本换牌（不占出杀次数、不需目标），
    // 【酒】却要消耗一张牌、【青囊】要弃一张牌。计划顺序是 burst → control → value →
    // defense，酒（75+burst）天然压过重铸（78），于是「先酒再重铸，酒喝完摸到的杀又
    // 用不上」这类整回合空过在九个旧类目里全都对不上号，属于分类器盲区。
    | 'commit-before-cycle'

export interface Mistake {
    kind: MistakeKind
    seed: number
    step: number
    detail: string
}

// 显式伤害键：基础伤害 + 转化杀/技能杀/锦囊伤害键。
// 口径与 local-ai 的 KILL_OFFER_KEYS 对齐；之前漏了 skill:/jiaozhao: 前缀，
// 导致技能类斩杀动作（卧龙火计、大乔流离等）被判成非斩杀，真正的 missed-kill（拆顺/铺牌）漏判。
// 注意：不是所有 skill: 都是伤害——skill:rende（卖血）、skill:qingnang（青囊）是回血解围，
// iron_chain 是改人数解围，它们不该算 missed-kill，所以这里只列显式伤害技能键，不用前缀宽进。
const BASE_KILL_KEYS = [
    'slash', 'slash_conduit', 'lihuo', 'longdan', 'wusheng', 'yiji', 'duel', 'fire_attack',
    'barbarians', 'arrows', 'wine', 'dismantle', 'steal',
]
const KILL_KEYS = new Set([
    ...BASE_KILL_KEYS,
    'huomo_slash', 'longnu', 'wolong_huoji',
    'jiaozhao:attack', 'guanyinping_huxiao',
    'skill:qiangxi', 'skill:duwu', 'skill:xianzhou', 'skill:zhuifeng', 'skill:shizhan',
    // 散谣（界马谡）/ 排异（界钟会）/ 英略失体力（谋鲁肃）：与 KILL_OFFER_KEYS 对齐，
    // 都是可造成 1 点伤害/体力失去的主动技；补漏前这三类技能斩杀动作会被判成非斩杀。
    'skill:sanyao', 'skill:paiyi', 'skill:yinglue_hp',
])
// 非伤害但属合法解围/前置的动作键：missed-kill 判定里排除（卖血、青囊回血、铁索改人数）。
const NON_LETHAL_SETUP_KEYS = new Set(['skill:rende', 'skill:qingnang', 'iron_chain'])
// 是否算斩杀类动作（含未列出的伤害技能前缀）：供 focus-drift 比较伤害键最高分时用。
const isKillKey = (key: string): boolean =>
    KILL_KEYS.has(key) || key.startsWith('skill:') || key.startsWith('jiaozhao:')

const PRESSURE_KEYS = new Set([
    ...KILL_KEYS,
    'overindulgence', 'supply_shortage', 'dismantle', 'steal', 'borrow_sword',
])

const PASSIVE_VALUE_KEYS = new Set(['draw_two', 'harvest', 'peach'])

// 零成本换牌：重铸【铁索】不占出杀次数，【无中生有】只是补两张，两者都不需要目标。
const CYCLE_KEYS = new Set(['iron_chain_recast', 'draw_two'])
// 要先付一张牌的主动作：【酒】消耗这张牌、【青囊】要弃一张手牌。
// 它们本身没错，错在排到了换牌之前——换来的牌可能改变这两种动作该不该做。
const COMMIT_KEYS = new Set(['wine', 'skill:qingnang'])

function chosenKey(play: PlayTrace): string | null {
    return play.candidates.find((candidate) => candidate.chosen)?.key ?? null
}

function hasCandidate(play: PlayTrace, keys: Set<string>): boolean {
    return play.candidates.some((candidate) => keys.has(candidate.key))
}

/**
 * 比较用的候选分：优先用计划加权后的 final，没有 final 时退回原始 score。
 * 实际排序走的是 turnValueOf + PLAN_BONUS 后的 final，只比原始 score 会把
 * 「计划加成后确实更高」的候选误判成失误。
 */
function rankScoreOf(candidate: { score: number; final?: number }): number {
    return candidate.final ?? candidate.score
}

/** 从 trace meta 取反制方向；缺字段时按 ownTrick + negatedBefore 推，两者都没有则视为未知 */
function counterDirectionOf(meta: Record<string, unknown>): NegateCounterDirection {
    const declared = meta.counterDirection
    if (declared === 'none' || declared === 'favorable' || declared === 'backfire') return declared
    if (typeof meta.negatedBefore !== 'boolean') return 'none'
    return negateCounterDirection(meta.ownTrick === true, meta.negatedBefore)
}

/** 响应期失误：无懈的性价比、该出闪却硬吃致死伤害 */
function classifyRespondMistake(trace: DecisionTrace, respond: RespondTrace): Mistake | null {
    const meta = respond.meta as Record<string, unknown>
    const negateValue = typeof meta.negateValue === 'number' ? meta.negateValue : undefined
    const teamNegates = typeof meta.teamNegates === 'number' ? meta.teamNegates : 0

    if (respond.pendingType === 'negate' && negateValue !== undefined) {
        // ── 反制方向 ──
        // 这一位必须用「打出前」的状态：negatedBefore 由 decide 之前抓取，counterDirection
        // 由 ai-policy 的 negateCounterDirection 统一产出。旧 trace 没有这两个字段时退化到
        // 由 ownTrick 推断方向，并在无法判定（缺字段）时不下结论。
        const direction = counterDirectionOf(meta)
        if (direction === 'backfire' && respond.chosen === 'negate:play') {
            return {
                kind: 'negate-backfire', seed: trace.seed, step: trace.step,
                detail: `锦囊已被抵消，再打无懈会把【${String(meta.trick ?? '?')}】放回，属自伤`,
            }
        }
        if (direction === 'favorable' && respond.chosen !== 'negate:play') {
            // 团队一张无懈都没有时，放弃是唯一合法选择，不算错。
            // 不加这一条会把「没牌可打」记成「该反制却反制」——seed 9000–9015 实测 7 次全是这种。
            if (teamNegates > 0) {
                return {
                    kind: 'negate-counter-missed', seed: trace.seed, step: trace.step,
                    detail: `己方【${String(meta.trick ?? '?')}】被无懈，团队有 ${teamNegates} 张却未反制`,
                }
            }
            return null
        }
        // 前瞻改写过规则层结论时，不再一刀切放过：若规则首选其实更高分，
        // 说明是搜索自己把一手好棋换差了（如把"保留无懈"翻成"反制换补牌"），
        // 单独记一类供复盘，不再混进下面的 wasted-negate。
        const swapTop = respond.search?.ruleTop
        const swapNegate = respond.search?.negateValue
        if (respond.search?.swapped === true) {
            if (swapTop !== undefined && swapNegate !== undefined &&
                respond.chosen !== 'negate:play' &&
                swapTop > swapNegate) {
                return {
                    kind: 'search-swap-missed', seed: trace.seed, step: trace.step,
                    detail: `前瞻把无懈翻成过牌，但规则首选 ${swapTop} 高于无懈 ${swapNegate}`,
                }
            }
            return null
        }
        // 门槛沿用策略层的 NEGATE_THRESHOLD：硬写 50 会把「价值刚好过门槛、按策略该打」
        // 的无懈判成浪费（自对弈 seed 8001 step 45：价值 45 低于 50，但门槛就是 45）。
        if (respond.chosen === 'negate:play' && negateValue < NEGATE_THRESHOLD) {
            return {
                kind: 'wasted-negate', seed: trace.seed, step: trace.step,
                detail: `无懈价值仅 ${negateValue}，仍然打出`,
            }
        }
        if (respond.chosen !== 'negate:play' && negateValue >= 85 && teamNegates > 0) {
            return {
                kind: 'missed-critical-negate', seed: trace.seed, step: trace.step,
                detail: `无懈价值 ${negateValue}，团队有 ${teamNegates} 张却放弃`,
            }
        }
        return null
    }

    const dodgeTypes = new Set<string>([ResponseType.DODGE, ResponseType.AOE_DODGE])
    if (dodgeTypes.has(respond.pendingType) && respond.chosen.endsWith(':decline')) {
        const hold = meta.hold as { hold?: boolean } | undefined
        const currentDamage = typeof meta.currentDamage === 'number' ? meta.currentDamage : 1
        const hp = typeof meta.hp === 'number' ? meta.hp : 99
        // 判据：规则层本来要出闪（hold=false），最终却放弃了，且这一刀 ≥ 当前体力即濒死。
        // 旧口径额外要求 currentDamage >= 2，于是「1 血吃 1 点」这种必死情形永远漏报
        // （自对弈 seed 3000 有 4 处出闪被前瞻改写成硬吃，全部是 1 点伤害、全部漏报）。
        // 濒死无论几点伤害都要付出桃/走一轮求桃/掉人，不存在「省闪更划算」的边际合法。
        // hold 未计算时（八卦阵分支、非单刀响应）仍不下结论。
        if (meta.dodgeAvailable === true && hold?.hold === false && currentDamage >= hp) {
            const via = respond.search?.swapped === true
                ? `（前瞻改写：出闪 ${Math.round(respond.search.baseValue ?? 0)} vs 放弃 ${Math.round(respond.search.altValue ?? 0)}）`
                : ''
            return {
                kind: 'dodge-decline-lethal', seed: trace.seed, step: trace.step,
                detail: `有闪却硬吃 ${currentDamage} 点伤害（体力 ${hp}）${via}`,
            }
        }
    }
    return null
}

/** 命中返回一种失误；同一决策只归入最严重的一类 */
export function classifyMistake(
    trace: DecisionTrace,
    opts: { firstOfTurn?: boolean; turnKeys?: string[]; laterKeys?: string[] } = {},
): Mistake | null {
    if (trace.respond) return classifyRespondMistake(trace, trace.respond)
    const play = trace.play
    if (!play) return null
    const chosen = chosenKey(play)
    if (!chosen) return null
    const objective = play.objective

    // 已经进入斩杀线，却既没补刀也没做酒/铁索这类前置。
    // 排除卖血/青囊回血/铁索改人数这些非伤害的合法解围键，否则会把解围误判成漏刀。
    // 还要求候选池里真的有伤害键：目标层的斩杀线按 lethal.ts 判，与 local-ai 过滤
    // 可打目标的口径并不一致（空城、陷阵落败、范围都在候选层才被剔除），于是会出现
    // 「目标层说能斩、实际一张伤害牌都报不出来」。seed=3022 step=196 即如此：唯一候选
    // 是 skill:kurou（苦肉换牌），手里没有伤害牌，却被记成 missed-kill。
    // 与下面的 focus-drift 同口径，没有伤害候选就无从谈「该杀不杀」。
    if (objective?.kind === 'focus-core' && objective.reason.includes('斩杀') &&
        hasCandidate(play, KILL_KEYS) &&
        !KILL_KEYS.has(chosen) && !NON_LETHAL_SETUP_KEYS.has(chosen)) {
        return {
            kind: 'missed-kill', seed: trace.seed, step: trace.step,
            detail: `${objective.reason}，却选择了 ${chosen}`,
        }
    }

    // 集火目标明确，却去摸牌/上装备，且斩杀类候选的分数并不低。
    // 比较口径用 isKillKey（含未列出的 skill:/jiaozhao: 伤害技能），否则这些技能的
    // 分数被漏掉，equip_ 反而成了最高分，focus-drift 判定失真。
    // 取候选必须优先认 chosen 标记而非 key：同一张动作键可以对应多张牌
    // （同时持有两件甲就是两条 equip_armor 候选），按 key 找会命中第一条，
    // 拿到的是没被打出的那张的分数。seed=9213 step=50 即如此：打出的甲
    // final 117 高于火攻 108，却因找到另一件甲（final 50）被判成 focus-drift。
    //
    // 判据还必须是「斩杀键分数严格高于选中项」：候选里并列最高分很常见
    // （两匹加马、拆顺与杀同分），AI 选并列最高本就是最优，不该记成走神。
    // 旧口径用 >=，seed=500055 step=79 即如此：所有候选 final 都是 108，
    // 选中的也是 108，却因 >= 被判成 focus-drift。
    const chosenCandidate = play.candidates.find((candidate) => candidate.chosen) ??
        play.candidates.find((candidate) => candidate.key === chosen)
    if (objective?.kind === 'focus-core' && chosenCandidate &&
        (PASSIVE_VALUE_KEYS.has(chosen) || chosen.startsWith('equip_')) &&
        hasCandidate(play, KILL_KEYS) &&
        Math.max(...play.candidates.filter((c) => isKillKey(c.key)).map(rankScoreOf)) >
            rankScoreOf(chosenCandidate)) {
        return {
            kind: 'focus-drift', seed: trace.seed, step: trace.step,
            detail: `集火目标未变，却选择了 ${chosen}`,
        }
    }

    // 先交牌、后过牌：正在花掉一张牌的主动作（酒/青囊）排在零成本换牌之前，
    // 而换牌在同一回合里确实发生了。判据要求两条同时成立：
    //   1) 这个决策的候选池里当时就有换牌键（换来的牌不是后来才摸到的）；
    //   2) 同一回合在它之后真的出了换牌键（顺序确实反了，而不是整回合都没换）。
    // 只看「选了酒」会把正常的酒杀记成失误——酒杀之后不再重铸，laterKeys 里没有换牌键。
    const laterKeys = opts.laterKeys ?? []
    if (COMMIT_KEYS.has(chosen) && hasCandidate(play, CYCLE_KEYS) &&
        laterKeys.some((key) => CYCLE_KEYS.has(key))) {
        const cycleKey = laterKeys.find((key) => CYCLE_KEYS.has(key))
        return {
            kind: 'commit-before-cycle', seed: trace.seed, step: trace.step,
            detail: `先 ${chosen} 再 ${String(cycleKey)}，换牌应排在交牌之前`,
        }
    }

    // 地主首回合全程都没有做任何压制（伤害或延时控制）。
    // 判整回合而不是只看第一手：重铸【铁索】不消耗出杀次数，AI 会先过一张牌再出杀，
    // 拿第一手当结论会把「重铸之后连出三张杀」记成消极（自对弈 ddz-landlord seed=8000
    // step=0 选的 iron_chain_recast，step=1 就出了杀，整回合 3 杀 1 顺）。
    const turnKeys = [...(opts.turnKeys ?? []), chosen]
    if (opts.firstOfTurn && trace.faction === Faction.WARM && trace.round === 1 &&
        trace.activeIndex === 0 && !turnKeys.some((key) => PRESSURE_KEYS.has(key))) {
        return {
            kind: 'landlord-passive', seed: trace.seed, step: trace.step,
            detail: `地主首回合全程未压制，首手选择了 ${chosen}`,
        }
    }

    return null
}

/**
 * 按回合汇总后批量分类。landlord-passive 要看整回合出过什么牌，逐决策流式分类时
 * 后续决策还没发生，只能拿到第一手，于是把「先重铸再过牌、随后连出杀」判成消极。
 * 调用方本来就把整局 trace 收在内存里，统一走这里即可。
 * 一并返回命中的 trace，供调用方按阶段归桶。
 */
export function classifyTraces<T extends DecisionTrace>(traces: T[]): Array<{ trace: T; mistake: Mistake }> {
    const turnOf = (trace: DecisionTrace) => `${trace.round}:${trace.activeIndex}:${trace.faction}`
    const keysByTurn = new Map<string, string[]>()
    for (const trace of traces) {
        const chosen = trace.play ? chosenKey(trace.play) : null
        if (!chosen) continue
        const turn = turnOf(trace)
        const keys = keysByTurn.get(turn)
        if (keys) keys.push(chosen)
        else keysByTurn.set(turn, [chosen])
    }
    const seenTurns = new Set<string>()
    // 回合内已消费到第几手：commit-before-cycle 要判断「这个动作之后还换过牌」。
    const consumedByTurn = new Map<string, number>()
    const out: Array<{ trace: T; mistake: Mistake }> = []
    for (const trace of traces) {
        const turn = turnOf(trace)
        const firstOfTurn = !seenTurns.has(turn)
        seenTurns.add(turn)
        const idx = consumedByTurn.get(turn) ?? 0
        consumedByTurn.set(turn, idx + (trace.play ? 1 : 0))
        const turnKeys = keysByTurn.get(turn)
        const mistake = classifyMistake(trace, {
            firstOfTurn,
            turnKeys,
            laterKeys: turnKeys?.slice(idx + 1),
        })
        if (mistake) out.push({ trace, mistake })
    }
    return out
}

export function summarizeMistakes(mistakes: Mistake[]): Record<MistakeKind, number> {
    const out: Record<MistakeKind, number> = {
        'missed-kill': 0,
        'focus-drift': 0,
        'landlord-passive': 0,
        'wasted-negate': 0,
        'missed-critical-negate': 0,
        'negate-backfire': 0,
        'negate-counter-missed': 0,
        'dodge-decline-lethal': 0,
        'search-swap-missed': 0,
        'commit-before-cycle': 0,
    }
    for (const mistake of mistakes) out[mistake.kind]++
    return out
}
