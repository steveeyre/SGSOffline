/**
 * 冻结一个旧版本当陪练（第一步：把「旧版本」变成一份可运行、可校验的快照）。
 *
 * 背景：竞技场是自己打自己，双方同一套代码，胜率恒等于 50%——
 * 它能回答「这次改动比上次好还是差」，回答不了「现在到底有多强」。
 * 要绝对棋力就得有一个**不会跟着代码漂移**的对手。
 *
 * 这个脚本做三件事：
 *   1. 把当前 `src/` 与 `checks/opponent/` 原样复制到 `.batch/opponents/<版本>/`，
 *      保持相对路径不变 —— 所以快照里的入口（`checks/opponent/_baseline.ts`）
 *      import 到的 `../../src/engine/*` 是**快照自己的**引擎，不是当前代码；
 *   2. 写 `MANIFEST.json`：逐文件 sha256、聚合 srcHash、协议版本、创建时间、
 *      以及一份摘录（武将/牌/技能数量），用来判断两份快照能不能对打；
 *   3. 打印快照路径与跑基准的命令。
 *
 * 为什么不做成"两个 bundle 互相调用"：那需要两套引擎在同一个状态机上互相承认
 * 对方的动作。新版本会加新技能/新牌，旧引擎不认识它们，动作一旦被拒整局就废了。
 * 先冻结、先有可复现的基准，再谈跨进程对打（下一批）。
 *
 * 用法：
 *   node scripts/freeze-opponent.mjs                     # 版本号按日期生成
 *   node scripts/freeze-opponent.mjs --id=v0-2026-12-15  # 指定版本号
 *   node scripts/freeze-opponent.mjs --note="S5 之后"
 */
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name) => {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    return process.argv.includes(`--${name}`) ? 'true' : undefined
}

const stamp = new Date()
const pad = (n) => String(n).padStart(2, '0')
const dateId = `v${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}`
const id = arg('id') ?? dateId
const note = arg('note') ?? ''
const outDir = join(clientDir, '.batch', 'opponents', id)

if (existsSync(join(outDir, 'MANIFEST.json')) && !arg('force')) {
    console.error(`快照 ${id} 已存在。换一个版本号，或加 --force 覆盖（覆盖会丢掉旧快照的指纹）。`)
    process.exit(2)
}

function walk(dir, base = dir) {
    const out = []
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        const st = statSync(full)
        if (st.isDirectory()) out.push(...walk(full, base))
        else out.push({ rel: relative(base, full).replace(/\\/g, '/'), size: st.size })
    }
    return out
}

mkdirSync(outDir, { recursive: true })
cpSync(join(clientDir, 'src'), join(outDir, 'src'), { recursive: true })
mkdirSync(join(outDir, 'checks'), { recursive: true })
cpSync(join(clientDir, 'checks', 'opponent'), join(outDir, 'checks', 'opponent'), { recursive: true })

/**
 * 共享包（`shared/src`）也要一起冻。
 *
 * `sgsoffline-shared` 不是 node_modules 里的包，而是靠 `client/tsconfig.json` 的
 * `paths` 指到仓库根的 `../shared/src`。只复制 `src` 的话，快照跑起来读的还是**当前**的
 * 共享包——共享包改一个字，这份"冻结版"的行为就跟着变，冻结等于没冻结。
 *
 * 所以把 `shared/src` 复制进快照，并在快照根写一份 tsconfig 把 paths 指向副本。
 * esbuild 按入口文件就近找 tsconfig，快照里的入口就会用上这份。
 */
const sharedSrcFrom = join(clientDir, '..', 'shared')
let sharedHash = 'none'
if (existsSync(sharedSrcFrom)) {
    cpSync(join(sharedSrcFrom, 'src'), join(outDir, 'shared', 'src'), { recursive: true })
    writeFileSync(join(outDir, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {
            target: 'ES2022',
            module: 'ESNext',
            moduleResolution: 'Bundler',
            baseUrl: '.',
            paths: { 'sgsoffline-shared': ['./shared/src/index.ts'] },
        },
        include: ['src', 'checks', 'shared'],
    }, null, 2), 'utf8')
    const agg = createHash('sha256')
    for (const file of walk(join(outDir, 'shared', 'src')).sort((a, b) => a.rel.localeCompare(b.rel))) {
        const buf = readFileSync(join(outDir, 'shared', 'src', file.rel))
        agg.update(`${file.rel}:${buf.length}:${createHash('sha256').update(buf).digest('hex')}\n`)
    }
    sharedHash = agg.digest('hex').slice(0, 12)
}

const files = walk(join(outDir, 'src')).sort((a, b) => a.rel.localeCompare(b.rel))
const perFile = {}
const aggregate = createHash('sha256')
for (const file of files) {
    const buf = readFileSync(join(outDir, 'src', file.rel))
    const sha = createHash('sha256').update(buf).digest('hex')
    perFile[file.rel] = sha
    aggregate.update(`${file.rel}:${file.size}:${sha}\n`)
}

const manifest = {
    id,
    note,
    createdAt: stamp.toISOString(),
    srcHash: aggregate.digest('hex').slice(0, 12),
    fileCount: files.length,
    wireVersion: 1,
    // 共享包按副本冻结，这里记它自己的指纹：两份快照的 sharedHash 不同就不能直接对打
    sharedHash,
    node: process.version,
    files: perFile,
}
writeFileSync(join(outDir, 'MANIFEST.json'), JSON.stringify(manifest, null, 2), 'utf8')

const rel = relative(clientDir, outDir).replace(/\\/g, '/')
console.log(`已冻结：${rel}`)
console.log(`  srcHash ${manifest.srcHash}  文件 ${manifest.fileCount}`)
console.log('跑它的基准（结果只属于这个版本）：')
console.log(`  node scripts/run-engine-checks.mjs ${rel}/checks/opponent/_baseline.ts`)
console.log('  可用环境变量 SGS_BASELINE_GAMES / SGS_BASELINE_SEED 覆盖默认的 10 局 / 种子 7000')