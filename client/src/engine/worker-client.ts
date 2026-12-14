/**
 * 引擎 Worker 的主线程侧：懒创建、单次请求排队、失败即回退。
 *
 * 失败的语义要清楚——`runStepInWorker` 返回 `null` 表示"这一步没算成"，
 * 调用方必须本地重算，而不是当成"没变化"。任何一次创建失败或运行期异常都会把
 * Worker 标记为不可用，本次对局余下部分退回同步路径：最坏情况是回到没有 P1 的体验，
 * 绝不会出现"AI 变弱"或"对局走错"。
 */
import EngineWorker from './match-worker?worker&inline'
import type { EngineStepRequest, EngineStepResponse } from './match-worker'

let worker: Worker | null = null
let broken = false
let seq = 0
let firstSuccessLogged = false
const waiting = new Map<number, (res: EngineStepResponse | null) => void>()

/** 关闭开关（调试或某些环境不支持 Worker 时用） */
let enabled = true

export function setEngineWorkerEnabled(value: boolean): void {
    enabled = value
    if (!value) shutdown()
}

export function engineWorkerReady(): boolean {
    if (!enabled || broken) return false
    if (typeof Worker === 'undefined') return false
    return true
}

function shutdown(): void {
    if (worker) {
        worker.terminate()
        worker = null
    }
    for (const resolve of waiting.values()) resolve(null)
    waiting.clear()
}

function ensureWorker(): Worker | null {
    if (worker) return worker
    try {
        const created = new EngineWorker()
        created.addEventListener('message', (event: MessageEvent<EngineStepResponse>) => {
            const res = event.data
            const resolve = waiting.get(res.token)
            if (!resolve) return
            waiting.delete(res.token)
            if (res.ok === false) console.warn('[engine-worker] 这一步在 Worker 里失败，本地重算', res.error)
            else if (!firstSuccessLogged) {
                // 只有真正跑通一步才能证明线程起来了；控制台看到这一行 = "AI 不再冻界面"
                firstSuccessLogged = true
                console.info(`[engine-worker] 首步在 Worker 完成，耗时 ${Math.round(res.ms)}ms`)
            }
            resolve(res.ok ? res : null)
        })
        created.addEventListener('error', (event) => {
            console.warn('[engine-worker] 不可用，退回同步结算', event.message ?? event)
            broken = true
            shutdown()
        })
        worker = created
        return worker
    } catch (err) {
        console.warn('[engine-worker] 创建失败，退回同步结算', err)
        broken = true
        return null
    }
}

/**
 * 把一步结算发到 Worker。返回 `null` 表示没算成，调用方必须本地重算。
 * 不设超时：一步的搜索上限由引擎自己的节点预算封顶，超时反而会把正常的长考误判成失败。
 */
export function runStepInWorker(
    req: Omit<EngineStepRequest, 'token'>,
): Promise<EngineStepResponse | null> {
    const target = ensureWorker()
    if (!target) return Promise.resolve(null)
    const token = ++seq
    return new Promise((resolve) => {
        waiting.set(token, resolve)
        try {
            target.postMessage({ ...req, token } satisfies EngineStepRequest)
        } catch (err) {
            // 局面里有不能结构化克隆的东西（新模式的 context 之类）：这一步本地算
            waiting.delete(token)
            console.warn('[engine-worker] 局面无法跨线程传递，本地重算', err)
            resolve(null)
        }
    })
}
