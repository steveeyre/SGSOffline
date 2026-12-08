/**
 * 无头模式的示教表注入：读 `SGSOFFLINE_TEACH_TABLE` 指向的 JSON。
 *
 * 浏览器端由 `teach-store` 从本机日志重建；批处理/A-B 没有 localStorage，
 * 用环境变量把 `npm run teach:fit` 产出的表带进来。只给打了 `teach_values`
 * 补丁的一侧才会真正生效，成对比较因此仍然干净。
 */
import { readFileSync } from 'node:fs'
import { parseTeachTable, setActiveTeachTable, teachCellCount } from '../../src/engine/ai-teach'

export function installTeachTableFromEnv(): number {
    const path = process.env.SGSOFFLINE_TEACH_TABLE
    if (!path) return 0
    let table = null
    try {
        table = parseTeachTable(readFileSync(path, 'utf8'))
    } catch (error) {
        console.warn(`[示教] 读取 ${path} 失败：${(error as Error).message}`)
        return 0
    }
    if (!table) {
        console.warn(`[示教] ${path} 不是合法的示教表`)
        return 0
    }
    setActiveTeachTable(table)
    return teachCellCount(table)
}
