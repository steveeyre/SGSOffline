import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const entry = process.argv[2] ?? 'checks/engine/_checks-core.ts'
const name = entry.split(/[\\/]/).pop().replace(/\.tsx?$/, '')
// 并行跑同一个入口时（`_arena-parallel.ts --jobs N`）必须各用自己的 bundle：
// 共用一个 outfile 会让两个 esbuild 同时写同一个文件，读到的就是半截文件
// ——症状是 `SyntaxError: Invalid or unexpected token`，看起来像源码坏了。
const suffix = process.env.SGS_BUNDLE_SUFFIX ? `-${process.env.SGS_BUNDLE_SUFFIX}` : ''
const outfile = join(clientDir, 'node_modules', '.cache', `${name}${suffix}.cjs`)

mkdirSync(dirname(outfile), { recursive: true })

/**
 * Vite 专有的 `?worker&inline` 模块在 esbuild 里既不是文件、也没有默认导出：
 * 直接打包会报「No matching export ... for import "default"」。
 * 检查跑在 Node 里本来也起不了 Worker，这里给它一个「构造即抛错」的桩，
 * 让 `worker-client` 走到自己的回退分支——那正是要验的路径。
 */
const viteWorkerStub = {
    name: 'vite-worker-stub',
    setup(build) {
        build.onResolve({ filter: /\?worker(&inline)?$/ }, (args) => ({ path: args.path, namespace: 'vite-worker' }))
        build.onLoad({ filter: /.*/, namespace: 'vite-worker' }, () => ({
            contents: 'export default class StubWorker { constructor() { throw new Error("Node 检查环境没有 Worker") } }',
            loader: 'js',
        }))
    },
}

await build({
    entryPoints: [join(clientDir, entry)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    loader: { '.css': 'empty' },
    plugins: [viteWorkerStub],
    outfile,
    logLevel: 'warning',
})

const result = spawnSync(process.execPath, [outfile, ...process.argv.slice(3)], { stdio: 'inherit' })
process.exit(result.status ?? 1)
