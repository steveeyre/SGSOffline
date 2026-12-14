/**
 * 批量对局的并发不变量：`--jobs` 只是调度方式，不能改变任何一局的结果。
 *
 * 同一批种子分别用 `--jobs=1` 与 `--jobs=2` 跑一遍，断言：
 *   - 两批的 `games.jsonl` 行序一致（结果按下标落位，不按完成先后）；
 *   - 每局 `hash` 一致（并发不影响决策，也就不影响确定性校验）。
 *
 * 这是「把测量预算抬上去」那条改动的唯一风险点：一旦汇总顺序或共享状态串了，
 * 200 局实验的结论会变成假的，而且看不出来。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_batch-parallel-check.ts
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

console.log('[批量并发不变量]')

const SEEDS = '2000,2001'
const root = mkdtempSync(join(tmpdir(), 'sgs-parallel-'))

const runBatch = (jobs: number): { seed: number; hash: string }[] => {
    const out = join(root, `jobs-${jobs}`)
    const proc = spawnSync(process.execPath, [
        'scripts/batch-selfplay.mjs',
        '--profile=bug',
        `--seeds=${SEEDS}`,
        `--jobs=${jobs}`,
        `--out=${out}`,
    ], { encoding: 'utf8', timeout: 280_000, windowsHide: true })
    if (proc.status !== 0 && proc.status !== null) {
        throw new Error(`--jobs=${jobs} 退出码 ${proc.status}：${(proc.stderr ?? '').slice(-400)}`)
    }
    return readFileSync(join(out, 'games.jsonl'), 'utf8')
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => {
            const row = JSON.parse(line)
            return { seed: row.seed, hash: row.hash }
        })
}

const serial = runBatch(1)
const parallel = runBatch(2)
rmSync(root, { recursive: true, force: true })

check('并发与串行局数一致', serial.length === parallel.length && serial.length === 2,
    `${serial.length} / ${parallel.length}`)
check('并发与串行行序一致（按种子落位，不按完成先后）',
    serial.every((row, i) => row.seed === parallel[i]?.seed),
    JSON.stringify({ serial: serial.map((r) => r.seed), parallel: parallel.map((r) => r.seed) }))
check('并发与串行每局 hash 一致（确定性不受调度影响）',
    serial.every((row, i) => row.hash === parallel[i]?.hash),
    JSON.stringify({ serial, parallel }))
check('hash 非空（否则比对是空转）',
    serial.every((row) => typeof row.hash === 'string' && row.hash.length > 0))

finishChecks('批量并发不变量')
