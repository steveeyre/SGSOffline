/**
 * 信念吻合度（P4/P5 的离线代理指标）。
 *
 * 一句话：**问的问题要跟决策用到的数一致**。决策读的是「他手里至少有一张【闪】的概率」
 * （`guessHand().atLeastOne('dodge')`），所以指标也应当直接给这个概率打 Brier 分，
 * 而不是比较「每类牌平均张数与真实张数的 L1」——后者手牌只有两三张时被离散噪声主导，
 * 上限约 7，根本分辨不出两种信念的差别（2026-12-11 实测：均匀 7.12 / 后验 7.15，
 * 成对差 −0.03、95%CI −0.37～+0.31，见 CHANGELOG F-348）。
 *
 * 两种信念：
 *  - **均匀先验**：只按剩余牌池比例做无放回抽样（`p = 1 − C(N−K, n)/C(N, n)`），不看留牌倾向与公开证据；
 *  - **后验**：`guessHand` 的口径（留牌倾向 × 花色 × 公开放弃/超量遗弃证据），也就是 AI 决策真正读的数。
 *
 * 用法：npm run --silent measure:belief -- --seeds=1000,1001 --steps=30,60,90,120 --kinds=dodge,peach,slash,negate
 */
import { BasicCardName, Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { guessHand, poolView } from '../../src/engine/ai-memory'
import { keyKindOf } from '../../src/engine/deck-meta'
import { KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { BasicCardName as BASIC } from 'sgsoffline-shared'

/** 牌的真实牌型（与 `guessHand` 内部同一口径：杀按全部杀统计） */
function kindOfCard(c: any): string {
    const kind = keyKindOf(c.name)
    if (kind) return kind
    return c.name === BASIC.DODGE ? 'dodge' : c.name === BASIC.PEACH ? 'peach' : 'other'
}

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

/** 种子写法：`1000` / `1000,1002` / `1000-1019`（区间，够 20 个快照才算一次判决） */
function parseSeeds(raw: string): number[] {
    return raw.split(',').flatMap((part) => {
        const [a, b] = part.split('-').map(Number)
        if (Number.isFinite(b)) return Array.from({ length: b - a + 1 }, (_, i) => a + i)
        return Number.isFinite(a) ? [a] : []
    })
}

const seeds = parseSeeds(arg('seeds', '1000-1019'))
const steps = arg('steps', arg('step', '20,40,60,80,100,120,140')).split(',').map(Number).filter((n) => n > 0)
const kindsArg = arg('kinds', 'dodge,peach,slash,negate')
const kinds = kindsArg.split(',').filter((k) => k in KEY_CARD_COUNTS) as (keyof typeof KEY_CARD_COUNTS)[]

// 与 `--fast` / `selfplay:bug` 同口径关掉搜索：这条探针量的是「猜手牌」，不需要推演，
// 开着搜索会让一局从 1 秒变成 4 分钟，样本数直接被拖死。
if (!process.argv.includes('--search')) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'belief-fast', rules: [], experiments },
        cool: { id: 'belief-fast', rules: [], experiments },
    })
}

/** 只看牌池密度的均匀先验：不放回地抽 n 张，至少一张该类牌的概率 */
function uniformPrior(unseen: number, left: number, handSize: number): number {
    if (handSize <= 0 || left <= 0 || unseen <= 0) return 0
    const n = Math.min(handSize, unseen)
    let none = 1
    for (let i = 0; i < n; i++) {
        const remain = unseen - i
        none *= Math.max(0, remain - left) / Math.max(1, remain)
        if (none <= 0) return 1
    }
    return Math.min(1, 1 - none)
}

interface Observation {
    seed: number
    step: number
    index: number
    kind: string
    handSize: number
    posterior: number
    uniform: number
    truth: number
}

const observations: Observation[] = []

for (const seed of seeds) {
    let n = 0
    runSelfPlayGame(seed, Faction.WARM, {
        onSnapshot: (s: GameState) => {
            n++
            if (!steps.includes(n)) return
            // 视角固定成冷方：暖方三人对他而言是未知手牌，正好用来考「猜敌人手牌」这件事
            const owner = Object.entries(s.players as Record<string, { faction: Faction }>)
                .find(([, p]) => p.faction === Faction.COOL)?.[0]
            if (!owner) return
            const pool = poolView(s, owner)
            s.generals.forEach((g: any, index: number) => {
                if (!g.alive || g.faction === Faction.COOL) return
                const handSize = g.hand.length
                if (handSize <= 0) return
                const guess = guessHand(s, owner, index)
                for (const kind of kinds) {
                    const truth = g.hand.some((c: any) => kindOfCard(c) === kind) ? 1 : 0
                    observations.push({
                        seed,
                        step: n,
                        index,
                        kind,
                        handSize,
                        posterior: guess.atLeastOneKey(kind),
                        uniform: uniformPrior(pool.unseen, pool.left(kind), handSize),
                        truth,
                    })
                }
            })
        },
    })
}

if (observations.length === 0) {
    console.log('没有取到可用的中盘快照——换 --steps（太小开局没出牌，太大可能已经打完）')
} else {
    const brier = (pick: (o: Observation) => number): number =>
        observations.reduce((sum, o) => sum + (pick(o) - o.truth) ** 2, 0) / observations.length
    const bPost = brier((o) => o.posterior)
    const bUni = brier((o) => o.uniform)
    // 逐 (seed, step) 配对：同一快照里换信念，比较的是同一批真实手牌
    const groups = new Map<string, Observation[]>()
    for (const o of observations) {
        const key = `${o.seed}:${o.step}`
        groups.set(key, [...(groups.get(key) ?? []), o])
    }
    const diffs: number[] = []
    for (const list of groups.values()) {
        const u = list.reduce((a, o) => a + (o.uniform - o.truth) ** 2, 0) / list.length
        const p = list.reduce((a, o) => a + (o.posterior - o.truth) ** 2, 0) / list.length
        diffs.push(u - p)
    }
    const mean = diffs.reduce((a, d) => a + d, 0) / Math.max(1, diffs.length)
    const sd = Math.sqrt(diffs.reduce((a, d) => a + (d - mean) ** 2, 0) / Math.max(1, diffs.length - 1))
    const se = sd / Math.sqrt(Math.max(1, diffs.length))
    const hit = observations.filter((o) => (o.posterior >= 0.5) === (o.truth === 1)).length
    console.log(`样本：${groups.size} 个快照 / ${observations.length} 个（角色 × 牌型）二元判断`)
    console.log(`Brier：均匀先验 ${bUni.toFixed(4)}  /  后验 ${bPost.toFixed(4)}（越小越准）`)
    console.log(`成对差（均匀 − 后验）均值 ${mean.toFixed(4)}，95%CI ${(mean - 1.96 * se).toFixed(4)}～${(mean + 1.96 * se).toFixed(4)}`)
    console.log(`后验在 0.5 处的判定准确率 ${(hit / observations.length * 100).toFixed(1)}%`)
    // 分阶段：公开证据是随对局累积的，早盘几乎没有证据，中后盘才是信念层真正吃信息的地方
    const phase = (label: string, keep: (o: Observation) => boolean) => {
        const list = observations.filter(keep)
        if (list.length === 0) return
        const u = list.reduce((a, o) => a + (o.uniform - o.truth) ** 2, 0) / list.length
        const p = list.reduce((a, o) => a + (o.posterior - o.truth) ** 2, 0) / list.length
        console.log(`  ${label}：Brier 均匀 ${u.toFixed(4)} / 后验 ${p.toFixed(4)}（差 ${(u - p).toFixed(4)}，${list.length} 个判断）`)
    }
    phase('早盘（<140 步）', (o) => o.step < 140)
    phase('中后盘（≥140 步）', (o) => o.step >= 140)
    console.log('口径：成对差为正且 CI 不含 0，才说明「留牌倾向 + 公开证据」的后验比只看牌池密度更准。')
}



