/**
 * 动效调度：把一次「施法」包成一个动画组，限制同时进行的组数，
 * 并丢掉已经追不上引擎的积压任务。
 *
 * 引擎状态是瞬时推进的（AI 一步可能连推十几个事件），动画只是追赶者：
 * 同一批事件全放出来只会互相遮挡、抢合成层，所以这里做三件事——
 * 并发封顶、高优先级优先、过期即丢。丢任务是正常行为，不是错误。
 */

import { T } from './ease'
import { fxLite } from './track'

export type FxPriority = 'high' | 'normal' | 'low'

/** 时长取自统一的节奏表 T：normal 一个动画组 ≈ T.t7，low 只等一拍 ≈ T.t2 */

/** 同时播放的动画组上限：超过就排队，让每组的可读性不被削弱 */
const MAX_ACTIVE = 2
/** 排队多久还没轮到就丢弃（毫秒）；high 从不丢，保证击杀特写一定播到。
    normal 留 1.4s ≈ 一个完整动画组，允许积压一轮，再多就说明已经追不上了。 */
const TTL: Record<FxPriority, number> = {
    high: Number.POSITIVE_INFINITY,
    normal: T.t7,
    low: T.t2,
}
const MAX_QUEUE = 18

const RANK: Record<FxPriority, number> = { high: 0, normal: 1, low: 2 }

type Job = {
    priority: FxPriority
    queuedAt: number
    run: () => Promise<void> | void
    resolve: () => void
}

const queue: Job[] = []
let active = 0

function pump(): void {
    const maxActive = fxLite() ? 1 : MAX_ACTIVE
    while (active < maxActive && queue.length > 0) {
        queue.sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.queuedAt - b.queuedAt)
        const now = performance.now()
        const job = queue.shift()
        if (!job) return
        // 已经错过的低优先级动画直接结束：继续播只会和当前状态对不上
        if (now - job.queuedAt > TTL[job.priority]) {
            job.resolve()
            continue
        }
        active += 1
        void Promise.resolve()
            .then(job.run)
            .catch(() => { /* 单个动画失败不影响后续 */ })
            .finally(() => {
                active -= 1
                job.resolve()
                pump()
            })
    }
}

/** 排入一个动画组；返回的 Promise 在动画播完或被丢弃时都会 resolve */
export function runFx(priority: FxPriority, run: () => Promise<void> | void): Promise<void> {
    return new Promise<void>((resolve) => {
        queue.push({ priority, queuedAt: performance.now(), run, resolve })
        if (queue.length > MAX_QUEUE) {
            // 积压过多：从最低优先级里丢掉最早的一条
            let victim = -1
            for (let i = 0; i < queue.length; i++) {
                if (queue[i].priority === 'low') { victim = i; break }
            }
            if (victim < 0) victim = 0
            const [dropped] = queue.splice(victim, 1)
            dropped?.resolve()
        }
        pump()
    })
}

/** 切场景或卸载时清空队列，避免旧动画在新的牌桌上继续播 */
export function resetFxTimeline(): void {
    for (const job of queue.splice(0)) job.resolve()
}
