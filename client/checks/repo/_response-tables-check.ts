/**
 * `ResponseType` 的五张表必须对得上账。
 *
 * 现实：一个枚举成员要在**五处**各自登记才完整——引擎结算（`respond.ts` 等 `case`）、
 * 技能响应表（`registerSkillResponse`）、AI 分支（`ai-respond/*` 或 `local-ai.ts` 外层）、
 * UI 块（`dock/respond/handled-types.ts`）、文案（`respond-desc.ts`）。少登记一处，
 * `tsc` 一句话都不说，症状是「AI 静默不动 / 界面上没有按钮 / 文案是空白」。
 *
 * 所以这里不重写那五张表，只做两件事：
 *   1. **每个成员至少被一处处理**——完全没有处理者的成员直接红（真·忘接线）；
 *   2. 某张表**故意不处理**的成员，必须在本文件里逐条写出理由（有理由才允许缺席）。
 *
 * 加成员时如果五张表都没加，第 1 条会红；如果只漏了 UI 或只漏了 AI，第 2 条会红并点名是哪张表。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'
import { readGamePageCss } from './_page-css'

const SRC = join(process.cwd(), 'src')
const SHARED = join(process.cwd(), '..', 'shared', 'src')

const protocol = readFileSync(join(SHARED, 'types', 'protocol.ts'), 'utf8')
const enumBody = protocol.slice(protocol.indexOf('export enum ResponseType'))
const members = [...enumBody.slice(0, enumBody.indexOf('\n}')).matchAll(/\n\s+([A-Z][A-Z0-9_]*)\s*=/g)]
    .map((m) => m[1])

const collect = (files: string[], re: RegExp): Set<string> => {
    const out = new Set<string>()
    for (const file of files) {
        const text = readFileSync(file, 'utf8')
        for (const m of text.matchAll(re)) if (members.includes(m[1])) out.add(m[1])
    }
    return out
}

const aiDir = join(SRC, 'engine', 'ai-respond')
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return walk(p)
    return e.name.endsWith('.ts') ? [p] : []
})
const engineAll = walk(join(SRC, 'engine'))
const aiFiles = [
    join(SRC, 'engine', 'ai-respond-branches.ts'),
    ...readdirSync(aiDir).filter((f) => f.endsWith('.ts')).map((f) => join(aiDir, f)),
]
const engineFiles = ['respond.ts', 'respond-batch.ts', 'respond-simple.ts', 'respond-skill-activate.ts', 'respond-confirm.ts']
    .map((f) => join(SRC, 'engine', 'game-actions', f))

// AI 侧：块文件里的 case + local-ai 外层 switch + 技能响应表注册 + 牌型映射表
const aiHandled = new Set([
    ...collect(aiFiles, /case ResponseType\.([A-Z][A-Z0-9_]*)/g),
    ...collect([join(SRC, 'engine', 'local-ai.ts')], /case ResponseType\.([A-Z][A-Z0-9_]*)/g),
])
const engineHandled = new Set([
    ...collect(engineFiles, /case ResponseType\.([A-Z][A-Z0-9_]*)/g),
    // 技能响应走注册表而不是 switch：`registerSkillResponse(ResponseType.X, …)`
    ...collect(engineAll, /registerSkillResponse\(ResponseType\.([A-Z][A-Z0-9_]*)/g),
    // 南蛮/万箭这类按「要出什么牌」走映射表，不按类型分支
    ...collect([join(SRC, 'engine', 'game-actions', 'respond-tail.ts')], /\[ResponseType\.([A-Z][A-Z0-9_]*)\]:/g),
])
const uiHandled = collect([join(SRC, 'pages', 'game', 'dock', 'respond', 'handled-types.ts')],
    /ResponseType\.([A-Z][A-Z0-9_]*)/g)

/**
 * 每张表「故意不处理」的成员：**必须写理由**，理由本身就是给新人看的说明。
 * 只允许放两类：①引擎根本不发的语义标签；②引擎不需要人选的自动结算。
 */
type Why = Record<string, string>
const EXEMPT: { table: string; handled: Set<string>; why: Why }[] = [
    {
        table: 'AI', handled: aiHandled, why: {
            PEACH_GARDEN_HEAL: '桃园结义的治疗不用选：无懈窗口结算后由 respond-batch 直接回血，AI 不该收到',
            PEACH_SAVE: '语义标签：出牌阶段「留桃/吃桃」的决策在 ai-peach-keep，引擎从不发这个 pending',
            NEGATE: '语义标签：无懈打不打的决策在 negateScore + maybeRolloutNegate，窗口由 state.negateWindow 承载',
            NEGATE_CHANCE: '语义标签：对手手里有没有无懈的信念在 ai-forecast 的 negateRisk',
        },
    },
    {
        table: '引擎', handled: engineHandled, why: {
            PEACH_SAVE: '同上：从不发出的语义标签',
            NEGATE: '同上：从不发出的语义标签',
            NEGATE_CHANCE: '同上：从不发出的语义标签',
        },
    },
    {
        table: 'UI', handled: uiHandled, why: {
            PEACH_GARDEN_HEAL: '自动结算，没有按钮可点',
            PEACH_SAVE: '语义标签，引擎从不发这个 pending',
            NEGATE: '语义标签，无懈面板读 state.negateWindow 而不是这个类型',
            NEGATE_CHANCE: '语义标签',
            SKILL_TIAOXIN_RESPONSE: '替代响应：由通用响应块兜底（不出专属按钮）',
            SKILL_LUANWU_RESPONSE: '替代响应：由通用响应块兜底',
            DODGE: '通用响应块兜底（出闪/放弃都走它）',
            AOE_DODGE: '通用响应块兜底',
            ATTACK_DUEL: '通用响应块兜底（出杀/放弃）',
            AOE_ATTACK: '通用响应块兜底',
            BARBARIANS_RESPONSE: '通用响应块兜底',
            ARROWS_RESPONSE: '通用响应块兜底',
        },
    },
]

check('枚举成员数量与协议层一致（读不到枚举就直接红）', members.length > 40, `members=${members.length}`)

const orphans = members.filter((m) => !aiHandled.has(m) && !engineHandled.has(m)
    && !EXEMPT.some((t) => t.handled.has(m) || m in t.why))
check('每个 ResponseType 至少有一个处理者', orphans.length === 0, `无人处理：${orphans.join(', ')}`)

for (const { table, handled, why } of EXEMPT) {
    const missing = members.filter((m) => !handled.has(m) && !(m in why))
    const vague = Object.entries(why).filter(([, reason]) => reason.trim().length < 6).map(([m]) => m)
    check(`${table} 这张表对每个成员都有归属（处理 或 写明理由）`, missing.length === 0,
        `${table} 缺：${missing.join(', ')}；理由过短：${vague.join(', ')}`)
}

// SKILL_QICE_PICK（奇策 / 天妒 / 妙弦 / 并驱）的 UI 口径：
// 11 种普通锦囊必须走悬浮牌面面板，不能再横排塞进工具行；中央横幅用「视为使用一张普通锦囊牌」。
const qiceBlock = readFileSync(join(SRC, 'pages', 'game', 'dock', 'respond', 'respond-skill-qice-pick.tsx'), 'utf8')
const qicePanel = readFileSync(join(SRC, 'pages', 'game', 'panels', 'qice-pick-panel.tsx'), 'utf8')
const respondDesc = readFileSync(join(SRC, 'pages', 'game', 'respond-desc.ts'), 'utf8')
const gameCss = readGamePageCss()

check('奇策/天妒选锦囊走悬浮牌面面板，不再把按钮塞进工具行',
    qiceBlock.includes('QicePickPanel')
    && !qiceBlock.includes('btn-skill')
    && qiceBlock.includes("['iron_chain', '铁索连环']")
    && qiceBlock.includes('isMiaoxian')
    && qicePanel.includes('CardPickPanel')
    && qicePanel.includes('cardImageOf'),
    'respond-skill-qice-pick.tsx 必须返回 QicePickPanel，qice-pick-panel.tsx 必须复用 CardPickPanel')

check('奇策/天妒中央文案为“视为使用一张普通锦囊牌”，不再叫“选择奇策锦囊”',
    respondDesc.includes('：视为使用一张普通锦囊牌')
    && respondDesc.includes('：声明一种普通锦囊牌')
    && !respondDesc.includes('选择奇策锦囊'),
    'respond-desc.ts 的 SKILL_QICE_PICK 仍含旧文案')

check('奇策悬浮面板有牌面瓦片样式（108×152 + 悬停描金）',
    gameCss.includes('.qice-option-face')
    && gameCss.includes('width: 108px')
    && gameCss.includes('height: 152px')
    && gameCss.includes('.qice-option:hover .qice-option-face'),
    'GamePage.css 缺少 .qice-option-face 样式段')

finishChecks('响应类型账目检查')
