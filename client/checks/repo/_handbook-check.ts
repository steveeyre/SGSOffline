/**
 * 武将操作手册（docs/handbook/）的过期与完整性检查。
 *
 * 口径见 docs/design/ai-general-handbook.md：手册是机器生成的，源一变就必须重新生成。
 * 本片只调用 `scripts/gen-general-handbook.mjs --check`（只读，不写任何产物），
 * 把「源哈希漂移 / 文件缺失 / catalog 计数不一致 / annotations 指向不存在对象」带进 `npm run check`。
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { check, finishChecks } from '../harness'

const repoRoot = resolve(process.cwd(), '..')
const clientDir = join(repoRoot, 'client')
const script = join(clientDir, 'scripts', 'gen-general-handbook.mjs')

const res = spawnSync(process.execPath, [script, '--check'], {
    cwd: clientDir,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
})
const lines = `${res.stdout ?? ''}${res.stderr ?? ''}`
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 30)

if (!existsSync(script)) {
    check('武将操作手册校验脚本存在并运行成功', false, ['缺少 client/scripts/gen-general-handbook.mjs'])
} else {
    check('武将操作手册（docs/handbook）与当前源一致且文件齐全（npm run handbook:gen 可修复）', res.status === 0, lines)
}

finishChecks('武将操作手册')