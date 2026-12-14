/**
 * 极简 xlsx 读取器：不依赖第三方库，只解析「工作表 → 行矩阵」。
 *
 * 用法：
 *   const workbook = readXlsx(path)          // { sheetNames, readSheet(name) }
 *   const matrix = workbook.readSheet('武将标签') // string[][]，首行是表头
 *
 * 只支持本项目用到的形态：共享字符串（t="s"）、内联字符串（t="inlineStr"）、
 * 数值单元格；公式取 `<v>` 里的缓存值，不重算。合并单元格按左上角值展开。
 * zip 层只支持 store 与 deflate 两种压缩方式。
 */
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

function decodeXml(text) {
    return String(text)
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
}

function readZipEntries(buffer) {
    let eocd = -1
    for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 70000); i--) {
        if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
    }
    if (eocd < 0) throw new Error('不是有效的 xlsx（找不到 zip 目录）')
    const count = buffer.readUInt16LE(eocd + 10)
    let offset = buffer.readUInt32LE(eocd + 16)
    const entries = new Map()
    for (let i = 0; i < count; i++) {
        if (buffer.readUInt32LE(offset) !== 0x02014b50) break
        const method = buffer.readUInt16LE(offset + 10)
        const compressedSize = buffer.readUInt32LE(offset + 20)
        const nameLength = buffer.readUInt16LE(offset + 28)
        const extraLength = buffer.readUInt16LE(offset + 30)
        const commentLength = buffer.readUInt16LE(offset + 32)
        const localOffset = buffer.readUInt32LE(offset + 42)
        const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength)
        entries.set(name, { method, compressedSize, localOffset })
        offset += 46 + nameLength + extraLength + commentLength
    }
    return {
        read(name) {
            const meta = entries.get(name)
            if (!meta) return null
            const local = meta.localOffset
            if (buffer.readUInt32LE(local) !== 0x04034b50) throw new Error(`zip 本地头损坏：${name}`)
            const nameLength = buffer.readUInt16LE(local + 26)
            const extraLength = buffer.readUInt16LE(local + 28)
            const start = local + 30 + nameLength + extraLength
            const data = buffer.subarray(start, start + meta.compressedSize)
            return (meta.method === 0 ? data : inflateRawSync(data)).toString('utf8')
        },
    }
}

/** 列字母 → 0 基下标（A=0、AA=26） */
function columnIndex(letters) {
    let n = 0
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
    return n - 1
}

function parseSharedStrings(xml) {
    if (!xml) return []
    return [...xml.matchAll(/<si>(.*?)<\/si>/gs)].map((m) =>
        decodeXml([...m[1].matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((x) => x[1]).join('')))
}

function parseSheetMatrix(xml, strings) {
    const matrix = []
    // 单元格既可能是 <c .../>（空值 + 样式），也可能是 <c ...>值</c>；
    // 只按 <c ...>…</c> 匹配会把自闭合单元格吞进下一格，整行数值左移
    const cellPattern = /<c([^>]*?)(?:\/>|>(.*?)<\/c>)/gs
    for (const rowMatch of xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>(.*?)<\/row>/gs)) {
        const rowNumber = Number(rowMatch[1])
        const cells = {}
        for (const cell of rowMatch[2].matchAll(cellPattern)) {
            const attrs = cell[1] ?? ''
            const body = cell[2] ?? ''
            const ref = /r="([A-Z]+)\d*"/.exec(attrs)?.[1]
            if (!ref) continue
            const type = /t="([^"]+)"/.exec(attrs)?.[1]
            const index = columnIndex(ref)
            let value = ''
            if (type === 'inlineStr') {
                value = decodeXml([...body.matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((m) => m[1]).join(''))
            } else {
                const raw = /<v>(.*?)<\/v>/s.exec(body)?.[1]
                if (raw !== undefined) value = type === 's' ? (strings[Number(raw)] ?? '') : decodeXml(raw)
            }
            cells[index] = value
        }
        const width = Object.keys(cells).reduce((max, key) => Math.max(max, Number(key) + 1), 0)
        const line = Array.from({ length: width }, (_, i) => cells[i] ?? '')
        matrix[rowNumber - 1] = line
    }
    // 中间空行补成空数组，保证行号与表内行号一致
    for (let i = 0; i < matrix.length; i++) if (!matrix[i]) matrix[i] = []
    return matrix
}

export function readXlsx(path) {
    const buffer = readFileSync(path)
    const zip = readZipEntries(buffer)
    const workbookXml = zip.read('xl/workbook.xml')
    if (!workbookXml) throw new Error('xlsx 缺少 workbook.xml')
    const rels = zip.read('xl/_rels/workbook.xml.rels') ?? ''
    const strings = parseSharedStrings(zip.read('xl/sharedStrings.xml'))
    // 关系属性顺序随写入方不同而变（Excel 先 Id 后 Target，openpyxl 反过来），
    // 按整段 <Relationship .../> 抓、再各取各的属性：早先按 `<Relationship[^>]*Id=..Target=..`
    // 写，遇到 Target 在前的文件会静默回落到 sheet1.xml，把「维度权重」读成「武将标签」。
    const relTargets = new Map()
    for (const m of rels.matchAll(/<Relationship\b([^>]*)\/>/g)) {
        const attrs = m[1]
        const id = /\bId="([^"]+)"/.exec(attrs)?.[1]
        const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1]
        if (id && target) relTargets.set(id, target)
    }
    const sheets = [...workbookXml.matchAll(/<sheet\b([^>]*)\/>/g)].map((m) => {
        const attrs = m[1]
        const name = decodeXml(/\bname="([^"]+)"/.exec(attrs)?.[1] ?? '')
        const relId = /\br:id="([^"]+)"/.exec(attrs)?.[1]
        const target = relId ? relTargets.get(relId) : undefined
        if (!target) throw new Error(`xlsx 工作表「${name}」没有对应的关系目标（${relId}）`)
        const rel = target.replace(/^\/?/, '')
        const path = rel.startsWith('xl/') ? rel : `xl/${rel}`
        return { name, path }
    })
    const cache = new Map()
    return {
        sheetNames: sheets.map((sheet) => sheet.name),
        readSheet(name) {
            if (cache.has(name)) return cache.get(name)
            const sheet = sheets.find((item) => item.name === name)
            if (!sheet) throw new Error(`xlsx 没有工作表「${name}」：${sheets.map((s) => s.name).join(' / ')}`)
            const xml = zip.read(sheet.path)
            if (!xml) throw new Error(`xlsx 缺少工作表内容：${sheet.path}`)
            const matrix = parseSheetMatrix(xml, strings)
            cache.set(name, matrix)
            return matrix
        },
    }
}

/** 表头文本归一：去空白、去取值范围后缀，如「O\n（-2~8）」→「O」 */
export function normalizeHeader(text) {
    return String(text).replace(/\s+/g, '').replace(/（.*$/, '').replace(/\(.*$/, '')
}

/** 在表头里找列下标；先精确匹配，再前缀匹配 */
export function columnOf(header, name) {
    const normalized = header.map(normalizeHeader)
    const exact = normalized.indexOf(name)
    if (exact >= 0) return exact
    return normalized.findIndex((text) => text.startsWith(name))
}

export default readXlsx
