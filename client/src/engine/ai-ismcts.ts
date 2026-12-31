/**
 * ISMCTS 原型：只在主回合出牌阶段做信息集树。
 *
 * 与 PIMC 的区别在于树本身。PIMC 每个候选各跑若干采样世界、互不共享统计；
 * 这里每次迭代**重新确定化**一个世界，按 UCB 沿树下降，再把结果回传到根。
 * 因此：
 *
 * - 「信息集」= 我方这一回合里的决策序列，不是某个具体世界里的具体牌；
 * - 每次迭代重新确定化，统计只在同一信息集的同一动作抽象上累积，
 *   不会出现在不同采样世界里共用同一个候选策略的高估（策略融合）；
 * - 子节点用宏动作 key（`slash` / `skill:kurou` / `equip_weapon` …）标识，
 *   同一 key 在不同世界里都是同一个动作抽象，避免「这个世界的具体牌在另一个
 *   世界不存在」造成的非局部性；
 * - **每个世界按自己的合法动作集展开**（availabilities）：同一节点在不同世界里
 *   可用的动作集合可能不同（手牌不一样），所以「未展开的候选」每次都要按当前世界
 *   的 `choices(state)` 重算——只按第一次看到的世界建过一次候选表，会让后续世界里
 *   新出现的动作永远进不了树，而在本世界不存在的动作白占 UCB 名额；
 *   某世界里执行不了的动作由调用方 `apply` 返回 false，该次下降止于叶子。
 *
 * 本模块只管搜索本身：采样、候选枚举、执行、推进与评估全部通过回调注入，
 * 因此可以脱离引擎单测，也不会把 local-ai 的模块级状态带进来。
 */

export interface IsmctsChoice {
    /** 动作抽象的身份：跨世界的同一 key 视为同一个子节点 */
    key: string
    /** 规则层先验分，只在同一个节点的未试候选之间排序用 */
    score: number
}

export interface IsmctsCallbacks<S> {
    /** 从根局面重新确定化一个世界；返回 null 表示这次采样失败 */
    sample: () => S | null
    /** 当前世界里我方在这一步的候选 */
    choices: (state: S) => IsmctsChoice[]
    /** 在当前世界里执行一个候选；返回 false 表示该世界里不可执行 */
    apply: (state: S, key: string) => boolean
    /** 推进到我方的下一个决策点；false 表示本回合的决策链已经结束 */
    advance: (state: S) => boolean
    /** 叶节点评分：站在我方视角，越大越好 */
    evaluate: (state: S) => number
}

export interface IsmctsBudget {
    /** 固定迭代数；不用墙钟，保证同一种子同一结论 */
    iterations: number
    /** 单次模拟最多深入几层我方决策 */
    depth: number
    /** UCB 探索系数（归一化到 valueScale 之后的单位） */
    explore?: number
    /** 叶节点评分的量纲；回传时除以它归一化，让 explore 与量纲无关 */
    valueScale?: number
}

export interface IsmctsChildStat {
    key: string
    visits: number
    /** 平均叶节点评分（原始量纲） */
    value: number
}

export interface IsmctsResult {
    /** 访问次数最多的根动作 */
    key: string
    visits: number
    value: number
    children: IsmctsChildStat[]
    stats: {
        iterations: number
        /** 实际发生的迭代数（采样失败的不计） */
        simulated: number
        nodes: number
        maxDepth: number
    }
}

interface IsmctsNode {
    key: string
    visits: number
    /** 归一化后的累加值 */
    value: number
    children: Map<string, IsmctsNode>
    /** 该节点最近一次被选中的先验分（只用于同分破平，不影响 UCB 主序） */
    prior: number
}

function makeNode(key: string, prior = 0): IsmctsNode {
    return { key, visits: 0, value: 0, children: new Map(), prior }
}

/** UCB1：未访问过的子节点优先，其余按均值 + 探索项排序 */
function ucbOf(node: IsmctsNode, child: IsmctsNode, explore: number): number {
    if (child.visits === 0) return Infinity
    const mean = child.value / child.visits
    const bonus = explore * Math.sqrt(Math.log(Math.max(1, node.visits)) / child.visits)
    return mean + bonus
}

/** 候选的确定性先后：先验分高的在前，同分按 key 字典序 */
function priorOrder(a: IsmctsChoice, b: IsmctsChoice): number {
    return b.score - a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
}

/**
 * 在「当前世界合法的候选」里选一个子节点。
 *
 * 1. 本世界还没建过子节点的候选（未展开）优先，按先验分从高到低、同分按 key；
 * 2. 本世界的合法候选全部已有子节点时，在它们之间按 UCB1 选（同分按先验分、再按 key）。
 *
 * 不在本世界 `choices` 里的子节点不参与：它们在别的世界合法、统计仍然保留，
 * 但不能在这个世界被选中（这个世界里没有那张牌）。
 */
function selectChild(
    node: IsmctsNode,
    choices: readonly IsmctsChoice[],
    explore: number,
): IsmctsChoice | null {
    let fresh: IsmctsChoice | null = null
    for (const choice of choices) {
        if (node.children.has(choice.key)) continue
        if (!fresh || priorOrder(choice, fresh) < 0) fresh = choice
    }
    if (fresh) return fresh
    let best: IsmctsChoice | null = null
    let bestScore = -Infinity
    for (const choice of choices) {
        const child = node.children.get(choice.key)
        if (!child) continue
        const score = ucbOf(node, child, explore)
        if (!best || score > bestScore || (score === bestScore && priorOrder(choice, best) < 0)) {
            best = choice
            bestScore = score
        }
    }
    return best
}

/**
 * 跑一次固定迭代数的信息集树搜索，返回根动作里访问次数最多的一条。
 *
 * 预算用「迭代数 × 深度」控制而不是看耗时：同一种子 + 同一随机游标下，
 * 每次迭代采到的世界与走的路径完全一致，结论可复现。
 */
export function ismcts<S>(callbacks: IsmctsCallbacks<S>, budget: IsmctsBudget): IsmctsResult | null {
    const iterations = Math.max(0, Math.floor(budget.iterations))
    const maxDepth = Math.max(1, Math.floor(budget.depth))
    const explore = budget.explore ?? 0.35
    const scale = budget.valueScale && budget.valueScale > 0 ? budget.valueScale : 1
    const root = makeNode('root')
    let nodes = 1
    let simulated = 0
    let deepest = 0

    for (let iteration = 0; iteration < iterations; iteration++) {
        const state = callbacks.sample()
        if (state === null) continue
        const path: IsmctsNode[] = [root]
        let node = root
        let depth = 0
        while (depth < maxDepth) {
            const choices = callbacks.choices(state)
            if (choices.length === 0) break
            const choice = selectChild(node, choices, explore)
            if (!choice) break
            let child = node.children.get(choice.key)
            const created = !child
            if (!child) {
                child = makeNode(choice.key, choice.score)
                node.children.set(choice.key, child)
                nodes++
            }
            if (!callbacks.apply(state, choice.key)) {
                // 该世界执行不了这个动作抽象：删掉刚建的空子节点，否则 UCB 会给它 ∞ 分；
                // 已有子节点保留（它在别的世界合法，统计仍然有效）。本次下降止于叶子。
                if (created) {
                    node.children.delete(choice.key)
                    nodes--
                }
                break
            }
            node = child
            path.push(child)
            depth++
            if (depth >= maxDepth) break
            if (!callbacks.advance(state)) break
        }
        const raw = callbacks.evaluate(state)
        if (!Number.isFinite(raw)) continue
        const value = raw / scale
        for (const visited of path) {
            visited.visits++
            visited.value += value
        }
        simulated++
        if (depth > deepest) deepest = depth
    }

    if (root.children.size === 0 || simulated === 0) return null
    let best: IsmctsNode | null = null
    for (const child of root.children.values()) {
        if (!best) {
            best = child
            continue
        }
        const better = child.visits > best.visits
            || (child.visits === best.visits && child.value / Math.max(1, child.visits) > best.value / Math.max(1, best.visits))
        if (better) best = child
    }
    if (!best) return null
    const children: IsmctsChildStat[] = [...root.children.values()].map((child) => ({
        key: child.key,
        visits: child.visits,
        value: scale * (child.value / Math.max(1, child.visits)),
    }))
    return {
        key: best.key,
        visits: best.visits,
        value: scale * (best.value / Math.max(1, best.visits)),
        children,
        stats: { iterations, simulated, nodes, maxDepth: deepest },
    }
}
