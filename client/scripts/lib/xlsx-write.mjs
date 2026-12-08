/**
 * 极简 xlsx 写出器：不依赖第三方库，只支持「表头 + 数据行」这一种形态。
 * 只写 store（不压缩）条目，文件会大一点，但实现简单、不引入依赖。
 *
 * 用法：
 *   writeXlsx(path, [{ name: '武将明细', header: [...], rows: [[...], ...], widths: [...] }])
 * 数字写成数值单元格，字符串写成 inlineStr；null/undefined 留空。
 */
import { writeFileSync } from 'node:fs'

const CRC_TABLE = (() => {
    const table = new Int32Array(256)
    for (let i = 0; i < 256; i++) {
        let c = i
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
        table[i] = c
    }
    return table
})()

function crc32(buffer) {
    let crc = -1
    for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
    return (crc ^ -1) >>> 0
}

function dosDateTime(date) {
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (Math.floor(date.getSeconds() / 2) & 0x1f)
    const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
    return { time, day }
}

function zipStore(entries) {
    const now = dosDateTime(new Date())
    const locals = []
    const centrals = []
    let offset = 0
    for (const entry of entries) {
        const name = Buffer.from(entry.name, 'utf8')
        const data = entry.data
        const crc = crc32(data)
        const local = Buffer.alloc(30)
        local.writeUInt32LE(0x04034b50, 0)
        local.writeUInt16LE(20, 4)
        local.writeUInt16LE(0x0800, 6)
        local.writeUInt16LE(0, 8)
        local.writeUInt16LE(now.time, 10)
        local.writeUInt16LE(now.day, 12)
        local.writeUInt32LE(crc, 14)
        local.writeUInt32LE(data.length, 18)
        local.writeUInt32LE(data.length, 22)
        local.writeUInt16LE(name.length, 26)
        local.writeUInt16LE(0, 28)
        locals.push(local, name, data)

        const central = Buffer.alloc(46)
        central.writeUInt32LE(0x02014b50, 0)
        central.writeUInt16LE(20, 4)
        central.writeUInt16LE(20, 6)
        central.writeUInt16LE(0x0800, 8)
        central.writeUInt16LE(0, 10)
        central.writeUInt16LE(now.time, 12)
        central.writeUInt16LE(now.day, 14)
        central.writeUInt32LE(crc, 16)
        central.writeUInt32LE(data.length, 20)
        central.writeUInt32LE(data.length, 24)
        central.writeUInt16LE(name.length, 28)
        central.writeUInt16LE(0, 30)
        central.writeUInt16LE(0, 32)
        central.writeUInt16LE(0, 34)
        central.writeUInt16LE(0, 36)
        central.writeUInt32LE(0, 38)
        central.writeUInt32LE(offset, 42)
        centrals.push(central, name)

        offset += local.length + name.length + data.length
    }
    const centralBuffer = Buffer.concat(centrals)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(entries.length, 8)
    end.writeUInt16LE(entries.length, 10)
    end.writeUInt32LE(centralBuffer.length, 12)
    end.writeUInt32LE(offset, 16)
    return Buffer.concat([...locals, centralBuffer, end])
}

function xmlEscape(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/\u0000/g, '')
}

function columnName(index) {
    let name = ''
    let n = index
    while (n > 0) {
        const mod = (n - 1) % 26
        name = String.fromCharCode(65 + mod) + name
        n = Math.floor((n - 1) / 26)
    }
    return name
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="微软雅黑"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="微软雅黑"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF305496"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

function sheetXml(sheet) {
    const header = sheet.header ?? []
    const rows = sheet.rows ?? []
    const widths = sheet.widths ?? header.map((text) => Math.min(42, Math.max(10, String(text).length * 2 + 4)))
    const cols = widths
        .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${Math.round(width)}" customWidth="1"/>`)
        .join('')
    const headerRow = `<row r="1" ht="24" customHeight="1">${header
        .map((text, index) => `<c r="${columnName(index + 1)}1" s="1" t="inlineStr"><is><t>${xmlEscape(text)}</t></is></c>`)
        .join('')}</row>`
    const body = rows
        .map((row, rowIndex) => {
            const r = rowIndex + 2
            const cells = row
                .map((value, colIndex) => {
                    const ref = `${columnName(colIndex + 1)}${r}`
                    if (value === null || value === undefined || value === '') return ''
                    if (typeof value === 'number' && Number.isFinite(value)) {
                        const style = Number.isInteger(value) ? 3 : 2
                        return `<c r="${ref}" s="${style}"><v>${value}</v></c>`
                    }
                    return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`
                })
                .join('')
            return `<row r="${r}">${cells}</row>`
        })
        .join('')
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${cols}</cols>
  <sheetData>${headerRow}${body}</sheetData>
  <autoFilter ref="A1:${columnName(Math.max(1, header.length))}${rows.length + 1}"/>
</worksheet>`
}

export function writeXlsx(path, sheets) {
    const safeSheets = sheets.map((sheet, index) => ({
        ...sheet,
        name: String(sheet.name ?? `Sheet${index + 1}`).replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31),
    }))
    const entries = []
    entries.push({
        name: '[Content_Types].xml',
        data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${safeSheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
</Types>`, 'utf8'),
    })
    entries.push({
        name: '_rels/.rels',
        data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`, 'utf8'),
    })
    entries.push({
        name: 'xl/workbook.xml',
        data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${safeSheets.map((sheet, index) => `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets>
</workbook>`, 'utf8'),
    })
    entries.push({
        name: 'xl/_rels/workbook.xml.rels',
        data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${safeSheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`, 'utf8'),
    })
    entries.push({ name: 'xl/styles.xml', data: Buffer.from(STYLES, 'utf8') })
    safeSheets.forEach((sheet, index) => {
        entries.push({ name: `xl/worksheets/sheet${index + 1}.xml`, data: Buffer.from(sheetXml(sheet), 'utf8') })
    })
    writeFileSync(path, zipStore(entries))
}

export default writeXlsx
