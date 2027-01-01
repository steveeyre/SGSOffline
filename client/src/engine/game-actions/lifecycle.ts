/**
 * 两段式装配的挂点：暴露给「建局入口」调用，自身不 import 任何东西。
 *
 * 为什么需要这一层：登记所需的 RESPONSE_TABLES / SKILL_PACKAGE_DEPS 里混着 index 的本地实现，
 * 所以装配动作只能在 index 里定义；而桶文件（game-actions/index.ts）按依赖方向规则不允许被新代码引用
 * （见 checks/engine/_import-guard-check.ts 规则 A）。这里当传话筒：
 * index 求值时把自己的装配函数登记进来，建局入口只 import 本文件。
 */
type Initializer = () => void

const pending: Initializer[] = []
let inited = false

/** 由 game-actions/index.ts 在模块体末尾登记，不要手写其他调用点 */
export function onGameActionsInit(fn: Initializer): void {
    pending.push(fn)
    if (inited) fn()
}

/** 幂等：重复调用无副作用；在 index 求值之前调用会直接抛错，而不是留下空注册表 */
export function initGameActions(): void {
    if (inited) return
    if (pending.length === 0) {
        throw new Error(
            'initGameActions 在 game-actions/index.ts 求值之前被调用：先 import 结算层再建局。'
            + '原因与调用点见 docs/archive/log/2026-12-09-index-wiring.md §12',
        )
    }
    inited = true
    const todo = pending.splice(0, pending.length)
    for (const fn of todo) fn()
}
