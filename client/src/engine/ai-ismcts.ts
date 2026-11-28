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
 *   世界不存在」造成的非局部性；某世界里没有该动作时由调用方的 apply 返回 false，
 *   该次下降止于叶子。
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
    untried: IsmctsChoice[]
    /** 候选表是否已经生成过；不同世界里的候选集合可能不同 */
    expanded: boolean
}

function makeNode(key: string): IsmctsNode {
    return { key, visits: 0, value: 0, children: new Map(), untried: [], expanded: false }
}

/** UCB1：未访问过的子节点优先，其余按均值 + 探索项排序 */
function ucbOf(node: IsmctsNode, child: IsmctsNode, explore: number): number {
    if (child.visits === 0) return Infinity
    const mean = child.value / child.visits
    const bonus = explore * Math.sqrt(Math.log(Math.max(1, node.visits)) / child.visits)
    return mean + bonus
}

function bestChild(node: IsmctsNode, explore: number): IsmctsNode | null {
    let best: IsmctsNode | null = null
    let bestScore = -Infinity
    for (const child of node.children.values()) {
        const score = ucbOf(node, child, explore)
        if (score > bestScore) {
            bestScore = score
            best = child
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
            if (!node.expanded) {
                const choices = callbacks.choices(state)
                if (choices.length === 0) break
                node.untried = [...choices]
                node.expanded = true
            }
            let child: IsmctsNode | null = null
            let created = false
            if (node.untried.length > 0) {
                // 未试候选按规则先验从高到低展开，key 相同则按字典序，保证确定性
                node.untried.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
                const choice = node.untried.shift()!
                const existing = node.children.get(choice.key)
                if (existing) {
                    child = existing
                } else {
                    child = makeNode(choice.key)
                    node.children.set(choice.key, child)
                    nodes++
                    created = true
                }
            } else {
                child = bestChild(node, explore)
            }
            if (!child) break
            if (!callbacks.apply(state, child.key)) {
                // 该世界里没有这个动作抽象：删掉刚建的空子节点，
                // 否则 UCB 会给它 ∞ 分，剩下所有迭代都耗在同一个失败动作上
                if (created) {
                    node.children.delete(child.key)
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
