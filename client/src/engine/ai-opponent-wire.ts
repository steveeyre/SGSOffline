/**
 * 陪练桥的线路协议（冻结旧版本当陪练用）。
 *
 * 用途：让「当前代码」和「某个冻结版本的代码」在同一个对局里各下一方。
 * 两边的决策逻辑各自在自己的进程里，唯一的耦合是「把局面送过去、把负载拿回来」。
 * 因此局面必须能完整地跨进程传输 —— `GameState` 里绝大多数是纯 JSON，
 * 但技能状态里偶尔会出现 `Map` / `Set`，直接 `JSON.stringify` 会静默丢内容，
 * 那时旧版本的判断就不是"旧版本对同一个局面怎么想"，而是一个残缺局面的判断。
 *
 * 所以这里自己带一个可逆的编码：`Map` / `Set` 用带标记的对象包装，
 * 反序列化时还原。**标记键必须够古怪**，不能撞上真实字段。
 *
 * 版本号：任何一次编码规则改动都要 +1。父进程会把版本号写进请求，
 * 子进程不匹配就直接报错退出 —— 宁可跑不起来，也不要拿错位的局面算出个数字。
 */
export const OPPONENT_WIRE_VERSION = 1

const MAP_TAG = '__sgs_map__'
const SET_TAG = '__sgs_set__'

export function encodeState(state: unknown): string {
    return JSON.stringify(state, (_key, value) => {
        if (value instanceof Map) return { [MAP_TAG]: [...value.entries()] }
        if (value instanceof Set) return { [SET_TAG]: [...value.values()] }
        return value
    })
}

export function decodeState<T = unknown>(text: string): T {
    return JSON.parse(text, (_key, value) => {
        if (value && typeof value === 'object') {
            const map = (value as Record<string, unknown>)[MAP_TAG]
            if (Array.isArray(map)) return new Map(map as Array<[unknown, unknown]>)
            const set = (value as Record<string, unknown>)[SET_TAG]
            if (Array.isArray(set)) return new Set(set)
        }
        return value
    }) as T
}