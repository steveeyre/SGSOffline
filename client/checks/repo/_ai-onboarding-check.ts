/**
 * 智能体上手入口守卫：保证根目录入口文档、操作手册、定位脚本与 npm 命令始终可用。
 * 只读检查，不修改任何文件；防止后续重构把 `npm run where` / 新会话入口文档删掉或改坏。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const repoDir = join(process.cwd(), '..')
const readRepo = (rel: string) => readFileSync(join(repoDir, rel), 'utf8')

const requiredFiles = [
    'AGENTS.md',
    'README.md',
    'CLAUDE.md',
    '.github/copilot-instructions.md',
    'docs/design/arch-ai-operations.md',
    'client/scripts/where.mjs',
    'client/scripts/check-plan.mjs',
    '.gitignore',
]
for (const rel of requiredFiles) {
    check(`入口文件存在：${rel}`, existsSync(join(repoDir, rel)))
}

const agents = readRepo('AGENTS.md')
check('AGENTS.md 顶部含新会话入口（where / typecheck / playbook）',
    agents.includes('npm run where --') && agents.includes('npm run typecheck')
    && agents.includes('docs/design/arch-ai-operations.md'))
check('AGENTS.md 给出新增武将 / 改技能 / 修 bug / 改 AI / 改 UI 路线',
    ['新增武将', '改技能描述', '改技能实现', '修 bug', '改 AI 策略', '改 UI'].every((k) => agents.includes(k)))
check('AGENTS.md 含探路、权威优先级、条件式确认、并行协议与防假绿规则',
    ['先探路再读全文', '权威优先级', '直接做 vs 先确认', '并行工作区协议', '防假绿', 'check:plan']
        .every((k) => agents.includes(k)))
check('AGENTS.md 固定回报格式含验证与未验证口径',
    ['改动：', '修改文件：', '验证：', '风险/待确认：', '下一步：', '未验证'].every((k) => agents.includes(k)))

const playbook = readRepo('docs/design/arch-ai-operations.md')
check('操作手册覆盖权威源、最小验证闭环与常见任务剧本',
    ['权威源速查', '最小验证闭环', '新增武将', '修改技能描述', '修改技能实现', '修复 bug'].every((k) => playbook.includes(k)))
check('操作手册含失败对照与相关文档块',
    playbook.includes('常见失败与修复对照') && playbook.includes('## 相关文档'))
check('操作手册含权威优先级、探路、并行协议与 check:plan',
    ['权威优先级', '先探路再读全文', '并行会话', 'check:plan', '防假绿'].every((k) => playbook.includes(k)))

const rootPkg = JSON.parse(readRepo('package.json')) as { scripts?: Record<string, string> }
const clientPkg = JSON.parse(readRepo('client/package.json')) as { scripts?: Record<string, string> }
check('根目录提供 where / check:plan / typecheck / check:affected 脚本',
    !!rootPkg.scripts?.where && !!rootPkg.scripts?.['check:plan']
    && !!rootPkg.scripts?.typecheck && !!rootPkg.scripts?.['check:affected'])
check('client 提供 where / check:plan / typecheck / check:affected 脚本',
    !!clientPkg.scripts?.where && !!clientPkg.scripts?.['check:plan']
    && !!clientPkg.scripts?.typecheck && !!clientPkg.scripts?.['check:affected'])

const probe = spawnSync(process.execPath, ['scripts/where.mjs', '仁德'], {
    cwd: process.cwd(), encoding: 'utf8', timeout: 30_000,
})
const out = `${probe.stdout ?? ''}\n${probe.stderr ?? ''}`
check('where 脚本可定位技能定义、条款、实现与断言',
    probe.status === 0
    && out.includes('liubei_rende')
    && out.includes('generals.ts')
    && out.includes('skill-spec.tsv')
    && out.includes('run-engine-checks.mjs'),
    out.slice(0, 400))
const probeGeneral = spawnSync(process.execPath, ['scripts/where.mjs', '刘备'], {
    cwd: process.cwd(), encoding: 'utf8', timeout: 30_000,
})
const gOut = `${probeGeneral.stdout ?? ''}\n${probeGeneral.stderr ?? ''}`
check('where 脚本可定位武将登记检查与新建清单',
    probeGeneral.status === 0
    && gOut.includes('登记检查') && gOut.includes('新建武将的检查清单')
    && gOut.includes('generalImages.ts'),
    gOut.slice(0, 400))

const planProbe = spawnSync(process.execPath, [
    'scripts/check-plan.mjs', '--files=src/engine/generals.ts,checks/data/skill-spec.tsv,docs/design/arch-ai-operations.md',
], { cwd: process.cwd(), encoding: 'utf8', timeout: 60_000 })
const pOut = `${planProbe.stdout ?? ''}\n${planProbe.stderr ?? ''}`
check('check:plan 可把改动文件映射为定向检查与收口顺序',
    planProbe.status === 0
    && pOut.includes('checks/repo/_skill-spec-check.ts')
    && pOut.includes('checks/repo/_doc-links-check.ts')
    && pOut.includes('npm run typecheck')
    && pOut.includes('收口验证'),
    pOut.slice(0, 500))
const planJson = spawnSync(process.execPath, [
    'scripts/check-plan.mjs', '--files=docs/design/arch-ai-operations.md', '--json',
], { cwd: process.cwd(), encoding: 'utf8', timeout: 30_000 })
let planData: { checks?: string[]; typecheck?: boolean } = {}
try { planData = JSON.parse(planJson.stdout ?? '{}') } catch { planData = {} }
check('check:plan --json 输出机器可读计划',
    planJson.status === 0
    && Array.isArray(planData.checks) && planData.checks.includes('checks/repo/_doc-links-check.ts')
    && planData.typecheck === false,
    (planJson.stdout ?? '').slice(0, 300))

finishChecks('智能体上手入口检查')
