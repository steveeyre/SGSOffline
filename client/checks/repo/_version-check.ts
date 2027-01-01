/**
 * 版本一致性：根 / client / shared 的 package.json、package-lock、README 版本标记与 CHANGELOG 条目。
 * 口径见 docs/design/arch-versioning.md；实际校验逻辑在 scripts/version.mjs（保证 bump 与 check 同源）。
 */
import { spawnSync } from 'node:child_process'
import { check, finishChecks } from '../harness'

const result = spawnSync(process.execPath, ['scripts/version.mjs', 'check'], {
    cwd: process.cwd(), encoding: 'utf8', timeout: 30_000,
})
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim()
check('版本号符合 SemVer 且各文件一致', result.status === 0, output.slice(0, 600))

finishChecks('版本一致性')
