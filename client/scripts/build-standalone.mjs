import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, copyFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const clientDir = resolve(scriptDir, '..')
const repoRoot = resolve(clientDir, '..')
const distDir = join(clientDir, 'dist')
const publicDir = join(clientDir, 'public')
const outDir = repoRoot
const outFile = join(outDir, 'SGSOffline.html')

const viteBin = [
    join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js'),
    join(clientDir, 'node_modules', 'vite', 'bin', 'vite.js'),
].find(existsSync)

/** 素材清单：audio/ 下的相对路径，内嵌进 html，file:// 下不必 HEAD 探测 */
function audioManifest() {
    const root = join(publicDir, 'audio')
    if (!existsSync(root)) return []
    const out = []
    const walk = (dir, prefix) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const rel = prefix ? `${prefix}/${entry.name}` : entry.name
            if (entry.isDirectory()) walk(join(dir, entry.name), rel)
            else if (entry.name.endsWith('.ogg')) out.push(rel)
        }
    }
    walk(root, '')
    return out.sort()
}

/** 递归复制，同名同大小直接跳过 */
function copyTree(src, dst) {
    mkdirSync(dst, { recursive: true })
    for (const entry of readdirSync(src, { withFileTypes: true })) {
        const from = join(src, entry.name)
        const to = join(dst, entry.name)
        if (entry.isDirectory()) {
            copyTree(from, to)
            continue
        }
        if (!existsSync(to) || statSync(to).size !== statSync(from).size) copyFileSync(from, to)
    }
}

if (!viteBin) throw new Error('找不到 vite，请先安装依赖')

const build = spawnSync(process.execPath, [viteBin, 'build', '--base', './'], {
    cwd: clientDir,
    stdio: 'inherit',
})
if (build.status !== 0) process.exit(build.status ?? 1)

let html = readFileSync(join(distDir, 'index.html'), 'utf8')

const scriptMatch = html.match(/<script[^>]*src="([^"]+)"[^>]*><\/script>/)
const styleMatch = html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)
if (!scriptMatch || !styleMatch) throw new Error('dist/index.html 结构与预期不符')

let js = readFileSync(join(distDir, scriptMatch[1]), 'utf8')
let css = readFileSync(join(distDir, styleMatch[1]), 'utf8')

const imageDir = join(publicDir, 'generals')
// 部分原画扩展名为 .jpg，实际是 PNG/WebP 数据，按文件头决定 data URI 的 MIME
function imageMime(buf) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
    return null
}
for (const file of readdirSync(imageDir)) {
    const buf = readFileSync(join(imageDir, file))
    const mime = imageMime(buf)
    if (!mime) continue
    const dataUri = `data:${mime};base64,${buf.toString('base64')}`
    js = js.split(`/generals/${file}`).join(dataUri)
}

// 单文件不内嵌 24MB 音乐；把 bgm.flac 放在 html 旁边即可恢复
js = js.split('/bgm.flac').join('bgm.flac')

// 牌框贴图是 SVG，内联成 data URI 才能保住“双击即玩”的单文件形态；
// 只转义在 CSS url() 与 <style> 里有特殊含义的字符，体积几乎不膨胀
function svgToDataUri(text) {
    const compact = text.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim()
    return 'data:image/svg+xml,' + compact
        .replace(/%/g, '%25')
        .replace(/</g, '%3C')
        .replace(/>/g, '%3E')
        .replace(/#/g, '%23')
        .replace(/"/g, '%22')
        .replace(/'/g, '%27')
        .replace(/\(/g, '%28')
        .replace(/\)/g, '%29')
        .replace(/ /g, '%20')
}
// 整段 url() 一起替换：vite 会把 public 路径改写成 ./x、../x 或 /x 三种形态，
// 只替换裸路径会留下残缺的 url(..
function urlRefPattern(publicSubDir, file) {
    const escapedFile = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`url\\(\\s*['"]?(?:\\.\\.?)?/?${publicSubDir}/${escapedFile}['"]?\\s*\\)`, 'g')
}

const cardDir = join(publicDir, 'cards')
if (existsSync(cardDir)) {
    for (const file of readdirSync(cardDir)) {
        if (!file.endsWith('.svg')) continue
        const dataUri = svgToDataUri(readFileSync(join(cardDir, file), 'utf8'))
        const swap = () => `url('${dataUri}')`
        js = js.replace(urlRefPattern('cards', file), swap)
        css = css.replace(urlRefPattern('cards', file), swap)
    }
}

// 字体也必须内联：@font-face 的 url() 会被 --base ./ 改写成 ../fonts/，
// 而单文件 html 落在仓库根、同级没有 fonts 目录，字体请求必然 404 并回退系统字体
const fontDir = join(publicDir, 'fonts')
const fontMime = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' }
if (existsSync(fontDir)) {
    for (const file of readdirSync(fontDir)) {
        const mime = fontMime[extname(file).toLowerCase()]
        if (!mime) continue
        const dataUri = `data:${mime};base64,${readFileSync(join(fontDir, file)).toString('base64')}`
        const swap = () => `url('${dataUri}')`
        js = js.replace(urlRefPattern('fonts', file), swap)
        css = css.replace(urlRefPattern('fonts', file), swap)
    }
}

if (js.includes('</script')) js = js.split('</script').join('<\\/script')
if (css.includes('</style')) css = css.split('</style').join('<\\/style')

// 图像素材（约 74MB）同样不内联：复制到 html 旁边，运行时按相对路径加载。
// 单文件 html 落在仓库根，'/image/...' 会解析成盘符根目录，必须改成相对路径；
// 代码里的特效帧路径是模板串拼的（`${SYSTEM}/${dir}`），只替换前缀字面量就够。
const distImage = join(distDir, 'image')
if (existsSync(distImage)) {
    const target = join(outDir, 'image')
    copyTree(distImage, target)
    console.log(`图像素材: ${target}`)
}
js = js.replace(/(['"`])\/image\//g, '$1image/')
css = css.replace(/url\(\s*(['"]?)(?:\.\.?\/)?\/?image\//g, 'url($1image/')

html = html
    .replace(styleMatch[0], () => `<style>${css}</style>`)
    .replace(scriptMatch[0], () => '')
    .replace('</body>', () => `<script>window.__SGS_AUDIO_MANIFEST__=${JSON.stringify(audioManifest())}</script>\n<script>${js}</script>\n  </body>`)
    .replace(/<link[^>]*rel="modulepreload"[^>]*>/g, '')

mkdirSync(outDir, { recursive: true })
writeFileSync(outFile, html)

// 音效/语音素材无法内嵌（376MB）：复制到 html 旁边，页面按相对路径 audio/... 加载。
// 已存在的同名同大小文件跳过，反复构建不必重搬几百兆。
const distAudio = join(distDir, 'audio')
if (existsSync(distAudio)) {
    const target = join(outDir, 'audio')
    copyTree(distAudio, target)
    console.log(`音频素材: ${target}`)
}

if (process.argv.includes('--music') && existsSync(join(publicDir, 'bgm.flac'))) {
    copyFileSync(join(publicDir, 'bgm.flac'), join(outDir, 'bgm.flac'))
}

console.log(`\n单文件输出: ${outFile}`)
console.log(`大小: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`)
