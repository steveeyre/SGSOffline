/**
 * 产物体积预算：离线单文件是主要分发形态，体积回退需要显式决策。
 *
 * 用法：npm run budget（先 npm run build:standalone 或 npm run build 生成 dist）
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(clientDir, 'dist')
const assetsDir = join(distDir, 'assets')
const generalsDir = join(clientDir, 'public', 'generals')
const standalone = join(clientDir, '..', 'SGSOffline.html')

/** 预算按当前版本留约 15% 余量；上调预算应在提交说明里给出理由 */
const BUDGETS = {
    jsGzipKB: 520,
    cssGzipKB: 40,
    generalsMB: 40,
    standaloneMB: 34,
}

if (!existsSync(assetsDir)) {
    console.error(`缺少构建产物：${assetsDir}`)
    console.error('请先运行 npm run build:standalone（或 npm run build）')
    process.exit(1)
}

function dirBytes(dir) {
    let total = 0
    for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        const stat = statSync(path)
        total += stat.isDirectory() ? dirBytes(path) : stat.size
    }
    return total
}

function assetsOf(ext) {
    let raw = 0
    let gzip = 0
    for (const name of readdirSync(assetsDir)) {
        if (!name.endsWith(ext)) continue
        const buf = readFileSync(join(assetsDir, name))
        raw += buf.length
        gzip += gzipSync(buf).length
    }
    return { raw, gzip }
}

const js = assetsOf('.js')
const css = assetsOf('.css')
const generalsBytes = dirBytes(generalsDir)
const standaloneBytes = existsSync(standalone) ? statSync(standalone).size : null

const rows = [
    { name: 'JS（gzip）', value: js.gzip / 1024, unit: 'KB', budget: BUDGETS.jsGzipKB },
    { name: 'CSS（gzip）', value: css.gzip / 1024, unit: 'KB', budget: BUDGETS.cssGzipKB },
    { name: '武将原画', value: generalsBytes / 1024 / 1024, unit: 'MB', budget: BUDGETS.generalsMB },
]
if (standaloneBytes !== null) {
    rows.push({
        name: '离线单文件',
        value: standaloneBytes / 1024 / 1024,
        unit: 'MB',
        budget: BUDGETS.standaloneMB,
    })
}

let over = 0
console.log('体积预算')
for (const row of rows) {
    const ok = row.value <= row.budget
    if (!ok) over += 1
    console.log(`  ${ok ? 'ok  ' : '超限'} ${row.name.padEnd(12)} ${row.value.toFixed(1).padStart(6)} ${row.unit}  / 预算 ${row.budget} ${row.unit}`)
}
console.log(`  JS 原始体积 ${(js.raw / 1024).toFixed(0)} KB；dist 合计 ${(dirBytes(distDir) / 1024 / 1024).toFixed(1)} MB`)
if (standaloneBytes === null) console.log('  （未找到根目录 SGSOffline.html，跳过单文件预算）')

if (over > 0) {
    console.error(`\n${over} 项超出体积预算`)
    process.exit(1)
}
console.log('\n体积预算全部通过')
