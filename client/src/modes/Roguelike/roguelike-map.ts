/**
 * 爬塔地图：每幕 16 层分叉路径，结构参照杀戮尖塔。
 *
 * 固定层：第 1 层普通战斗、第 9 层宝箱、第 14 层商店、第 15 层营地、第 16 层首领战；
 * 其余层按权重抽取节点类型。固定层汇成单个节点，其余层在三条轨道上分叉。
 *
 * 生成方式：先定每层的宽度（1–3，与上一层最多差一格），再用单调区间把两层连起来，
 * 使一个节点最多分出一条支路、两条支路也能汇回一个节点，连线不交叉。
 *
 * 三条结构性约束（§4.1）：
 * - 前 5 层不出精英；
 * - 营地 / 精英 / 宝箱不在相邻两层连续出现；
 * - 同一节点分出的两个子节点不会同类（由「同层类型不重复」保证）。
 */
import { randomInt, setRandomSeed } from '../../engine/rng'

export type NodeKind = 'battle' | 'elite' | 'boss' | 'event' | 'shop' | 'camp' | 'chest'

export const NODE_WEIGHTS: ReadonlyArray<{ kind: NodeKind; weight: number }> = [
    { kind: 'battle', weight: 55 },
    { kind: 'elite', weight: 10 },
    { kind: 'event', weight: 20 },
    { kind: 'chest', weight: 10 },
    { kind: 'camp', weight: 5 },
]

export const LAYERS_PER_ACT = 16
/** 轨道数：地图画面按三列排布，每层最多三个节点 */
export const TRACKS = 3

/** 层号（1 起）→ 固定节点类型 */
export const FIXED_LAYERS: Readonly<Record<number, NodeKind>> = {
    1: 'battle',
    9: 'chest',
    14: 'shop',
    15: 'camp',
    16: 'boss',
}

/** 精英从第 6 层起才可能出现 */
export const ELITE_FROM_LAYER = 6
/** 这些类型不允许在相邻两层连续出现 */
const NO_REPEAT_KINDS = new Set<NodeKind>(['camp', 'elite', 'chest'])

export interface MapNode {
    id: string
    layer: number
    /** 轨道列号 0..TRACKS-1，渲染时按列定位 */
    col: number
    index: number
    kind: NodeKind
    next: string[]
}

export interface ActMap {
    act: number
    seed: number
    layers: MapNode[][]
}

function pickKind(banned: Set<NodeKind>): NodeKind {
    const pool = NODE_WEIGHTS.filter(n => !banned.has(n.kind))
    if (pool.length === 0) return 'battle'
    const total = pool.reduce((sum, n) => sum + n.weight, 0)
    let roll = randomInt(total)
    for (const entry of pool) {
        roll -= entry.weight
        if (roll < 0) return entry.kind
    }
    return pool[pool.length - 1].kind
}

/** 本层宽度：与上一层最多差一格，固定层收成单节点 */
function widthAfter(prev: number, fixed: boolean): number {
    if (fixed) return 1
    const delta = randomInt(3) === 0 ? -1 : randomInt(2) === 0 ? 1 : 0
    return Math.max(2, Math.min(TRACKS, prev + delta))
}

/**
 * 连接两层：按比例把每个上层节点映射到下层的一小段区间，区间只增不减所以不交叉；
 * 宽度只差一格时，一个节点平均分出一条支路或与邻节点汇合。
 */
function connectLayers(from: MapNode[], to: MapNode[]): void {
    const m = from.length
    const n = to.length
    for (let i = 0; i < m; i++) {
        const start = Math.floor((i * n) / m)
        const end = Math.max(start, Math.ceil(((i + 1) * n) / m) - 1)
        for (let j = start; j <= end; j++) addEdge(from[i], to[j])
    }
    // 反向补齐：保证下层每个节点至少一条入边
    for (let j = 0; j < n; j++) {
        if (!from.some(f => f.next.includes(to[j].id))) {
            addEdge(from[Math.min(m - 1, Math.floor((j * m) / n))], to[j])
        }
    }
}

function addEdge(from: MapNode, to: MapNode): void {
    if (!from.next.includes(to.id)) from.next.push(to.id)
}

/** 生成一幕地图；同 seed + act 结果完全一致 */
export function generateActMap(seed: number, act: number): ActMap {
    setRandomSeed(seed + act * 7919)
    const layers: MapNode[][] = []
    let prevWidth = 1
    // 双节点层横向放在左中或中右，避免整幕永远贴同一边
    let twoWideOffset = randomInt(2)

    for (let layer = 1; layer <= LAYERS_PER_ACT; layer++) {
        const fixed = FIXED_LAYERS[layer]
        const width = widthAfter(prevWidth, !!fixed)
        prevWidth = width
        if (width === 2 && randomInt(3) === 0) twoWideOffset = 1 - twoWideOffset
        const offset = width === 2 ? twoWideOffset : Math.floor((TRACKS - width) / 2)

        // 上一层的类型决定本层禁用哪些类型
        const banned = new Set<NodeKind>()
        for (const node of layers[layer - 2] ?? []) {
            if (NO_REPEAT_KINDS.has(node.kind)) banned.add(node.kind)
        }
        if (layer < ELITE_FROM_LAYER) banned.add('elite')

        const nodes: MapNode[] = []
        for (let i = 0; i < width; i++) {
            const col = offset + i
            const kind = fixed ?? pickKind(banned)
            banned.add(kind)
            nodes.push({ id: `a${act}-l${layer}-c${col}`, layer, col, index: i, kind, next: [] })
        }
        layers.push(nodes)
    }
    for (let i = 0; i < layers.length - 1; i++) connectLayers(layers[i], layers[i + 1])
    return { act, seed, layers }
}

/** 第 1 层所有节点都是起点，玩家从其中一个节点开始 */
export function entryNodes(map: ActMap): MapNode[] {
    return map.layers[0]
}

export function nodeById(map: ActMap, id: string): MapNode | undefined {
    for (const layer of map.layers) {
        const hit = layer.find(n => n.id === id)
        if (hit) return hit
    }
    return undefined
}

/** 当前节点之后可选的节点 */
export function nextNodes(map: ActMap, currentId: string | null): MapNode[] {
    if (!currentId) return entryNodes(map)
    const node = nodeById(map, currentId)
    if (!node) return []
    return node.next
        .map(id => nodeById(map, id))
        .filter((n): n is MapNode => n !== undefined)
}

/** 节点在整幕中的相对位置（0–1），用于强度缩放 */
export function progressOf(node: MapNode): number {
    return (node.layer - 1) / (LAYERS_PER_ACT - 1)
}
