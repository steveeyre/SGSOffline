/**
 * 逐将强制武将 A/B：把「某武将的 AI 吸收」当成单点改动来验证。
 *
 *   node scripts/audit/general-ab.mjs [--games=2] [--only=ganning,sunshangxiang] [--max-steps=300] [--out=.batch/general-ab]
 *
 * --max-steps 只用于冒烟（强制武将对局可能拖很长）；正式结果不要截断对局。
 *
 * 每个武将必须有一个能用补丁切换的实验开关（见 general-ab-manifest.json）：
 * 没有开关就做不了成对 A/B —— 双方行为永远一致，胜率恒为 50%。
 * 本脚本只负责按清单批量跑 --swing --force-general，并汇总胜率、区间与命中数，
 * 不判断「吸收得好不好」；结论仍需人工按命中数与样本量解读。
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const args = process.argv.slice(2)
const argOf = (name, fallback) => {
    const hit = args.find((arg) => arg.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}
const games = Number(argOf('games', '2'))
const maxSteps = argOf('max-steps', '')
const outDir = resolve(clientDir, argOf('out', '.batch/general-ab'))
const only = argOf('only', '').split(',').map((id) => id.trim()).filter(Boolean)

const manifest = JSON.parse(readFileSync(join(clientDir, 'scripts', 'audit', 'general-ab-manifest.json'), 'utf8'))
const entries = manifest.entries.filter((entry) => only.length === 0 || only.includes(entry.general))
if (entries.length === 0) {
    console.error('清单里没有匹配的武将')
    process.exit(2)
}

mkdirSync(outDir, { recursive: true })
const rows = []
for (const entry of entries) {
    const tag = `${entry.general}-${entry.experiment}`
    const patchFile = join(outDir, `patch-${tag}.json`)
    writeFileSync(patchFile, JSON.stringify({
        id: `general-ab-${tag}`,
        note: entry.note ?? '',
        rules: [],
        experiments: { [entry.experiment]: true },
    }, null, 2))
    const started = Date.now()
    const run = spawnSync(process.execPath, [
        join(clientDir, 'scripts', 'run-engine-checks.mjs'),
        'checks/engine/_audit.ts',
        '--swing',
        '--force-general', entry.general,
        '--games', String(games),
        '--patch', patchFile,
        '--out', join(outDir, tag),
        ...(maxSteps ? ['--max-steps', maxSteps] : []),
    ], { cwd: clientDir, encoding: 'utf8' })

    const text = `${run.stdout ?? ''}\n${run.stderr ?? ''}`
    const total = text.match(/合计\s+(\d+)胜\s+(\d+)负\s+(\d+)平\s+胜率\s+([\d.]+)%\s+95%CI\s+\[([\d.]+)%, ([\d.]+)%\]/)
    // 全部平局通常是被 --max-steps 截断：对局没结束就没有胜率可言，不能当成 0 局
    const allDraws = text.match(/合计\s+无有效对局（(\d+) 平）/)
    const hits = text.match(new RegExp(`"exp:${entry.experiment}":(\\d+)`))
    const row = {
        general: entry.general,
        experiment: entry.experiment,
        games: total ? Number(total[1]) + Number(total[2]) + Number(total[3]) : 0,
        wins: total ? Number(total[1]) : 0,
        losses: total ? Number(total[2]) : 0,
        winRate: total ? Number(total[4]) : null,
        ci: total ? [Number(total[5]), Number(total[6])] : null,
        hits: hits ? Number(hits[1]) : 0,
        draws: allDraws ? Number(allDraws[1]) : 0,
        // 全部平局说明对局被截断：脚本本身跑通了，只是没有结果
        ok: run.status === 0 || !!allDraws,
        elapsedMs: Date.now() - started,
    }
    rows.push(row)
    const ci = row.ci ? `[${row.ci[0]}%, ${row.ci[1]}%]` : '—'
    const outcome = row.draws > 0 && row.winRate === null
        ? `${row.draws} 平（对局未结束，可能被 --max-steps 截断）`
        : `${row.games} 局 ${row.wins}胜${row.losses}负 胜率 ${row.winRate ?? '—'}% CI ${ci}`
    console.log(`${row.general.padEnd(16)} ${entry.experiment.padEnd(24)} ${outcome} 命中 ${row.hits}` +
        `${row.ok ? '' : '（运行失败）'}`)
}
writeFileSync(join(outDir, 'general-ab.json'), JSON.stringify({ games, rows }, null, 2))
const failed = rows.filter((row) => !row.ok)
console.log(`\n逐将 A/B 完成：${rows.length} 项，失败 ${failed.length}；明细 ${join(outDir, 'general-ab.json')}`)
if (failed.length > 0) process.exitCode = 1
