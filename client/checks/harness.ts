/**
 * 检查脚本共用的断言与退出处理。
 *
 * 各检查文件以前各写一份 `check` / `assert`（两种输出格式、三种退出方式），
 * 这里统一为一种实现：失败计数集中在这里，结束时调用 finishChecks() 决定退出码。
 */
export let failures = 0

export function check(name: string, ok: boolean, detail?: unknown): void {
    if (ok) {
        console.log(`  ok   ${name}`)
        return
    }
    failures++
    console.log(`  FAIL ${name}`)
    if (detail !== undefined) console.log('       ', detail)
}

/** 与 check 同义：按“断言”组织的检查文件使用 */
export function assert(cond: boolean, label: string, detail?: unknown): void {
    check(label, cond, detail)
}

export function finishChecks(label: string): void {
    if (failures > 0) {
        console.log(`\n${label}失败 ${failures} 项`)
        process.exit(1)
    }
    console.log(`\n${label}全部通过`)
}
