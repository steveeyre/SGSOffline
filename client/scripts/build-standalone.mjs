import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, copyFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const clientDir = resolve(scriptDir, '..')
const repoRoot = resolve(clientDir, '..')
const distDir = join(clientDir, 'dist')
const publicDir = join(clientDir, 'public')
// 产物统一落在 pack/：html + 它依赖的 generals/ image/ audio/ fonts/ 全在同级，
// 双击 html 即可运行（路径都是相对的），仓库根不再被几百兆素材铺满。
const outDir = join(repoRoot, 'pack')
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
            else if (entry.name.endsWith('.ogg') || entry.name.endsWith('.mp3')) out.push(rel)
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
    // 单文件版不能加载外部动态 chunk：让 vite 把动态 import 并回唯一入口。
    env: { ...process.env, SGSOFFLINE_STANDALONE: '1' },
})
if (build.status !== 0) process.exit(build.status ?? 1)

let html = readFileSync(join(distDir, 'index.html'), 'utf8')

const scriptMatch = html.match(/<script[^>]*src="([^"]+)"[^>]*><\/script>/)
const styleMatch = html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)
if (!scriptMatch || !styleMatch) throw new Error('dist/index.html 结构与预期不符')

let js = readFileSync(join(distDir, scriptMatch[1]), 'utf8')
let css = readFileSync(join(distDir, styleMatch[1]), 'utf8')

const imageDir = join(publicDir, 'generals')
// `--no-inline-art`：不把原画塞进 html，而是复制成同级 generals/ 目录 + 相对路径。
// 原画 28MB，base64 后约占 html 的 78%；不分发单文件时没必要付这份体积。
// 字体同一次开关：单文件要内联，分包模式外置成 fonts/（0.9MB → base64 约 1.2MB）。
const INLINE_ART = !process.argv.includes('--no-inline-art')
const INLINE_FONT = INLINE_ART
// 部分原画扩展名为 .jpg，实际是 PNG/WebP 数据，按文件头决定 data URI 的 MIME
function imageMime(buf) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
    return null
}
for (const file of INLINE_ART ? readdirSync(imageDir) : []) {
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

// 字体：@font-face 的 url() 会被 --base ./ 改写成 ../fonts/。
// 单文件形态必须内联（同级没有 fonts 目录，否则必然 404 并回退系统字体）；
// 分包形态反过来——只复制 CSS 真正引用的那几个字体文件到 fonts/，改相对路径。
const fontDir = join(publicDir, 'fonts')
const fontMime = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' }
if (existsSync(fontDir)) {
    if (INLINE_FONT) {
        for (const file of readdirSync(fontDir)) {
            const mime = fontMime[extname(file).toLowerCase()]
            if (!mime) continue
            const dataUri = `data:${mime};base64,${readFileSync(join(fontDir, file)).toString('base64')}`
            const swap = () => `url('${dataUri}')`
            js = js.replace(urlRefPattern('fonts', file), swap)
            css = css.replace(urlRefPattern('fonts', file), swap)
        }
    } else {
        // 只搬被引用的：public/fonts 里还留着 3MB 的旧全量字体，没有任何 @font-face 指向它
        const used = new Set()
        for (const m of `${css}${js}`.matchAll(/fonts\/([\w.-]+\.(?:woff2?|ttf|otf))/g)) used.add(m[1])
        const target = join(outDir, 'fonts')
        for (const file of used) {
            if (!existsSync(join(fontDir, file))) continue
            mkdirSync(target, { recursive: true })
            copyFileSync(join(fontDir, file), join(target, file))
        }
        if (used.size) console.log(`字体: ${target}（${[...used].join(', ')}）`)
        css = css.replace(/url\(\s*(['"]?)(?:\.\.?\/)?\/?fonts\//g, 'url($1fonts/')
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

// 不内联原画时按同一套办法处理：复制成 generals/ 目录，代码里的 '/generals/...' 改相对路径
if (!INLINE_ART) {
    const distGenerals = join(distDir, 'generals')
    if (existsSync(distGenerals)) {
        const target = join(outDir, 'generals')
        copyTree(distGenerals, target)
        console.log(`原画素材: ${target}`)
    }
    js = js.replace(/(['"`])\/generals\//g, '$1generals/')
    css = css.replace(/url\(\s*(['"]?)(?:\.\.?\/)?\/?generals\//g, 'url($1generals/')
}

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

console.log(`\n${INLINE_ART ? '单文件输出' : '分包输出'}: ${outFile}`)
console.log(`html 大小: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`)
