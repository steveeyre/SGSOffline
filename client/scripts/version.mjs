#!/usr/bin/env node
/**
 * 版本管理与校验（SemVer 2.0.0）。
 *
 * 用法（仓库根目录或 client/ 下均可）：
 *   node client/scripts/version.mjs check
 *   node client/scripts/version.mjs bump <patch|minor|major>
 *
 * 版本号单一事实源：根目录 package.json 的 version。
 * check：校验根 / client / shared、package-lock.json、README 版本标记与 CHANGELOG 条目一致。
 * bump：按 SemVer 递增并同步上述文件，同时在 CHANGELOG 顶部插入新版本小节。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const PKG_PATHS = ['package.json', 'client/package.json', 'shared/package.json']

function read(rel) {
    return readFileSync(join(repoDir, rel), 'utf8')
}

function readJson(rel) {
    return JSON.parse(read(rel))
}

function check() {
    const errors = []
    const versions = {}
    for (const rel of PKG_PATHS) {
        const pkg = readJson(rel)
        versions[rel] = String(pkg.version ?? '')
        if (!SEMVER.test(versions[rel])) errors.push(`${rel} 的 version 不符合 SemVer：${pkg.version}`)
    }
    const version = versions['package.json']
    for (const rel of PKG_PATHS.slice(1)) {
        if (versions[rel] !== version) errors.push(`${rel} 版本不一致：${versions[rel]} ≠ ${version}`)
    }

    const lock = readJson('package-lock.json')
    const lockFields = {
        'package-lock.json.version': lock.version,
        'package-lock.json packages[""]': lock.packages?.['']?.version,
        'package-lock.json packages["client"]': lock.packages?.client?.version,
        'package-lock.json packages["shared"]': lock.packages?.shared?.version,
    }
    for (const [label, value] of Object.entries(lockFields)) {
        if (value !== version) errors.push(`${label} 版本不一致：${value} ≠ ${version}`)
    }

    const readme = read('README.md')
    if (!readme.includes(`**版本 ${version}**`)) errors.push(`README.md 缺少「**版本 ${version}**」标记`)

    const changelog = read('CHANGELOG.md')
    const escaped = version.replace(/\./g, '\\.')
    if (!new RegExp(`^## \\[${escaped}\\]`, 'm').test(changelog)) errors.push(`CHANGELOG.md 缺少「## [${version}]」条目`)

    if (errors.length) {
        console.error('版本一致性检查失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(1)
    }
    console.log(`版本 ${version}：package.json / client / shared / package-lock / README / CHANGELOG 一致`)
}

function bump(kind) {
    if (!['patch', 'minor', 'major'].includes(kind)) {
        console.error('用法：node scripts/version.mjs bump <patch|minor|major>')
        process.exit(1)
    }
    const current = readJson('package.json').version
    const match = SEMVER.exec(String(current))
    if (!match) {
        console.error(`当前版本不符合 SemVer：${current}`)
        process.exit(1)
    }
    let [major, minor, patch] = match.slice(1).map(Number)
    if (kind === 'major') { major += 1; minor = 0; patch = 0 }
    else if (kind === 'minor') { minor += 1; patch = 0 }
    else patch += 1
    const next = `${major}.${minor}.${patch}`

    for (const rel of PKG_PATHS) {
        const text = read(rel)
        const updated = text.replace(/("version":\s*")[^"]+(")/, `$1${next}$2`)
        if (updated === text) {
            console.error(`${rel} 未找到 version 字段`)
            process.exit(1)
        }
        writeFileSync(join(repoDir, rel), updated)
    }
    const lockText = read('package-lock.json')
    writeFileSync(join(repoDir, 'package-lock.json'), lockText
        .replace(new RegExp(`("version":\\s*")${current.replace(/\./g, '\\.')}(")`, 'g'), `$1${next}$2`))

    const readme = read('README.md')
    writeFileSync(join(repoDir, 'README.md'), readme.replace(`**版本 ${current}**`, `**版本 ${next}**`))

    const today = new Date()
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const changelog = read('CHANGELOG.md')
    const section = `## [${next}] — ${date}\n\n- \n\n`
    const headings = [...changelog.matchAll(/^## /gm)]
    const first = headings.find((m) => m.index > 0)
    const updatedChangelog = first
        ? changelog.slice(0, first.index) + section + changelog.slice(first.index)
        : `${changelog.trimEnd()}\n\n${section.trimEnd()}\n`
    writeFileSync(join(repoDir, 'CHANGELOG.md'), updatedChangelog)

    console.log(`${current} → ${next}：已同步 package.json×3、package-lock.json、README 与 CHANGELOG（请补全 CHANGELOG 条目）`)
}

const [command, arg] = process.argv.slice(2)
if (command === 'check') check()
else if (command === 'bump') bump(arg)
else {
    console.error('用法：node scripts/version.mjs <check|bump> [patch|minor|major]')
    process.exit(1)
}
