/**
 * 次数上限探针：不打对局，只问「按钮还亮不亮」。
 *
 * **口径很重要**：这里的「按钮」不是 `skillUseInfo`，而是界面真正用的那套
 * `view-skill-row.tsx` 的 `skillButtonStateOf`：
 *   能点 = skillsUsedThisTurn 里该技能出现次数 < MAX_USES[skillId]（默认 1）
 *          && 没有 skillBlockedReason && 不是限定技已用。
 * `skillUseInfo` 没有任何界面消费者，拿它当按钮口径会产出一整批假阳性（实测 76 条）。
 *
 * 为什么需要这个探针：随机自对弈验不到次数条款。一局里同一技能在同一阶段自然只发动 1 次，
 * 「第 2 次该不该被拒」这个状态在随机采样里几乎不出现；而 238 个技能文本里写了
 * 「每回合 / 每阶段 / 每轮限 N 次」，记账方式却有三种（skillsUsedThisTurn / 技能自有字段 /
 * 按钮投影表 USAGE_EXHAUSTED_BLOCKERS），历史上 F-268「可用次数恒为 0」、
 * F-318「报价漏算本阶段已发动」、F-246「每名角色各限一次」都是从这个缝里漏出来的。
 *
 * 探针做三件事：
 *   1. 按界面口径反复「亮着就点一次」，直到按钮变灰 → usableCount；
 *   2. 按钮灰了之后**再强行点一次**：能成功就是「按钮太灭」（文本写限两次、UI 默认只给一次）；
 *   3. 每次点完 clear 掉询问，比对日志与状态差分，判断这次到底有没有真的发动。
 *
 * 报三类不一致：
 *   A. 超额：界面允许点击的次数 > 文本上限 —— 次数没拦住；
 *   B. 按钮亮着点不动：界面可点，但引擎结算拒绝（F-318 那族）；
 *   C. 按钮太灭：界面已灰，但引擎仍能发动（文本限两次、MAX_USES 默认 1 那族）。
 *
 * 已知局限（决定它只作筛查、不作判决）：
 *   - 只覆盖 `SkillType.ACTIVE`（出牌阶段主动技）；触发型技能的时点要靠条款表人工登记；
 *   - 参数靠试探（无参 → 带牌 → 带目标），试探不通的技能记为「未跑通」，不参与比对；
 *     未跑通只会漏报，不会误报；
 *   - 中途弹询问一律 decline 清空，清不掉就停在该步（同样只漏不误）。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_limit-probe.ts
 *   node scripts/run-engine-checks.mjs checks/engine/_limit-probe.ts --generals=jiangwei_jie
 *   node scripts/run-engine-checks.mjs checks/engine/_limit-probe.ts --verbose
 * 产出：client/.batch/limit-probe.json
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BasicCardName, CardCategory, CardSuit, SkillType, TrickCardName } from 'sgsoffline-shared'
import { buildMatch, card, forcedLineup } from '../harness'
import { GENERALS, getGeneralById } from '../../src/engine/generals'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { handleRespond, negateWindowTimeout } from '../../src/engine/game-actions'
import { handleUseSkill } from '../../src/engine/game-actions/skill-use'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { skillBlockedReason } from '../../src/engine/skill-state'
import { skillMaxUses } from '../../src/engine/skill-max-uses'

const argv = process.argv.slice(2)
const onlyGenerals = argv.find((a) => a.startsWith('--generals='))?.slice('--generals='.length).split(',').filter(Boolean)
const verbose = argv.includes('--verbose')
const MAX_TRY = 9

/**
 * 界面口径里「本回合最多几次」不再抄表：直接调 `skillMaxUses`，与界面同一函数。
 * 早先这里抄了一份硬编码表，与界面脱节后产生的假阳性比真 bug 还多。
 */

/** 造一张牌；名字取自 shared 枚举，够覆盖「杀/闪/桃/锦囊/装备」四类就够用 */
let seq = 0
function mk(name: any, suit: any, value: number, category: any = CardCategory.BASIC, extra: any = {}): any {
    seq += 1
    return card(`probe-${seq}`, name, suit, value, category, extra)
}

/** 给目标与陪练发一套「什么都能干」的资源 */
function stock(state: any): void {
    const idx = state.activeGeneralIndex
    const me = state.generals[idx]
    me.hand = [
        mk(BasicCardName.ATTACK, CardSuit.SPADE, 7),
        mk(BasicCardName.ATTACK, CardSuit.CLUB, 8),
        mk(BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        mk(BasicCardName.PEACH, CardSuit.HEART, 3),
        mk(TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
        mk(TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        mk(TrickCardName.BORROW_SWORD, CardSuit.DIAMOND, 4, CardCategory.TRICK),
        mk(BasicCardName.ATTACK, CardSuit.HEART, 9),
    ]
    me.hp = me.maxHp
    for (const g of state.generals) {
        if (g === me) continue
        g.hand = [
            mk(BasicCardName.DODGE, CardSuit.HEART, 2),
            mk(BasicCardName.ATTACK, CardSuit.SPADE, 5),
            mk(BasicCardName.PEACH, CardSuit.DIAMOND, 11),
        ]
    }
    state.deck = Array.from({ length: 60 }, (_, i) =>
        mk(i % 2 ? BasicCardName.DODGE : BasicCardName.ATTACK, CardSuit.DIAMOND, (i % 9) + 1))
}

/** 试探参数：从「什么都不给」到「三张牌 + 三个目标」；成功后固定这一档复用 */
function buildTries(skillId: string, me: any): any[] {
    const h = me.hand
    const c = (n: number) => h.slice(0, n).map((x: any) => x.id)
    return [
        { skillId },
        { skillId, targetIndices: [0] },
        { skillId, targetIndices: [1] },
        { skillId, cardIds: c(1) },
        { skillId, cardIds: c(2) },
        { skillId, cardIds: c(1), targetIndices: [0] },
        { skillId, cardIds: c(2), targetIndices: [0] },
        { skillId, cardIds: c(2), targetIndices: [0, 1] },
        { skillId, cardIds: c(3), targetIndices: [0, 1, 2] },
    ]
}

/** 把挂着的询问一路 decline 掉；清不掉就硬清并记脏 */
function drain(state: any): { dirty: boolean; queue: string[] } {
    let dirty = false
    for (let i = 0; i < 16 && state.pendingResponseQueue.length > 0; i++) {
        negateWindowTimeout(state)
        if (state.pendingResponseQueue.length === 0) break
        const before = state.pendingResponseQueue.length
        const head: any = state.pendingResponseQueue[0]
        const who = head?.playerId ?? HUMAN_PLAYER_ID
        handleRespond(state, who, { action: 'decline' } as never)
        if (state.pendingResponseQueue.length === before) break
    }
    const queue = state.pendingResponseQueue.map((p: any) => `${p.type}`)
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue = []
        dirty = true
    }
    return { dirty, queue }
}

/** 文本里的次数上限：只认「每回合/每阶段/每轮/出牌阶段 + 限 N 次」这四种干净写法 */
const CN_NUM: Record<string, number> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5 }
function declaredLimit(text: string): { scope: 'turn' | 'phase' | 'round'; count: number; raw: string } | null {
    const src = text.replace(/\s+/g, '')
    const m = /(每回合|每阶段|每轮|出牌阶段)限([一两二三四五]|[1-9])次/.exec(src)
    if (!m) return null
    const scope = m[1] === '出牌阶段' || m[1] === '每阶段' ? 'phase' : m[1] === '每回合' ? 'turn' : 'round'
    const count = CN_NUM[m[2]] ?? Number(m[2])
    return { scope, count, raw: `${m[1]}限${m[2]}次` }
}

/** 引擎报错是「缺参数」还是「真拒」——只把后者算成不一致 */
function isParamError(error: string): boolean {
    return /(请选择|请指定|选择|目标|牌|参数|缺少|不足|无效)/.test(error)
}

/** 按目标/形态限次（强袭每名角色各限一次、晏如每种形态限一次）：探针固定同一目标，不该算不一致 */
function isTargetScoped(error: string): boolean {
    return /(该角色|对该角色|这一形态|每名角色)/.test(error)
}

/** 文本自己写了「发动次数上限 +1」或「视为未发动过」：上限可增长/可重置，静态比对会误报 */
function hasDynamicLimit(text: string): boolean {
    const t = text.replace(/\s+/g, '')
    return /(发动次数上限\+\s*1|次数上限\+|上限\+1|发动次数\+1|视为未发动过|视为未使用过)/.test(t)
}

/** 界面口径：这个技能按钮此刻亮不亮（复制 view-skill-row.tsx 的 skillButtonStateOf 前半段） */
function uiClickable(state: any, me: any, skillId: string, desc = ''): { can: boolean; why: string; used: number; maxUses: number | null } {
    const maxUses = skillMaxUses(skillId, desc)
    const used = (me.skillsUsedThisTurn ?? []).filter((id: string) => id === skillId).length
    if (maxUses !== null && used >= maxUses) return { can: false, why: `已用 ${used}/${maxUses}`, used, maxUses }
    if ((me.usedLimitedSkills ?? []).some((id: string) => id === skillId)) {
        return { can: false, why: '限定技已使用', used, maxUses }
    }
    const blocked = skillBlockedReason(me, skillId, {
        turnSerial: state.turnSerial,
        roundNumber: state.roundState?.roundNumber ?? 0,
        state,
        phaseKey: currentPhaseKey(state),
    })
    if (blocked) return { can: false, why: blocked, used, maxUses }
    return { can: true, why: '', used, maxUses }
}

interface Row {
    general: string
    generalName: string
    skillId: string
    skillName: string
    declared: { scope: string; count: number; raw: string } | null
    /** null = 无限发动 */
    uiMaxUses: number | null
    /** 界面允许点亮的次数 */
    usableCount: number
    /** 日志里「发动【技能】」出现次数 */
    logHits: number
    stateChanged: boolean
    uIStoppedBy: string
    /** 按钮灰了之后强行再点是否成功（C 类） */
    clickAfterGrey: boolean
    /** 界面唯一的计数源 sketchedUsedThisTurn 里有没有这个技能 */
    wroteUiCounter: boolean
    rejected: Array<{ at: number; error: string }>
    ran: boolean
    dirty: boolean
    findings: string[]
}

const generals = GENERALS.filter((g) => !onlyGenerals || onlyGenerals.includes(g.id))
const rows: Row[] = []
/** 无限发动（maxUses=null）的技能：按钮不按次数截断，引擎自判拒绝不算 bug，只计数 */
let uiUninvolved = 0

for (const g of generals) {
    const actives = (g.skills ?? []).filter((s: any) => s.type === SkillType.ACTIVE)
    if (actives.length === 0) continue
    for (const s of actives) {
        const def = getGeneralById(g.id)
        if (!def) continue
        const { warm, cool } = forcedLineup(g.id)
        const state = buildMatch(warm, cool, 4171)
        stock(state)
        const me = state.generals[state.activeGeneralIndex]

        const hand0 = me.hand.length
        const disc0 = (state as any).discardPile?.length ?? 0
        const log0 = state.log.length

        let usableCount = 0
        let uiStoppedBy = ''
        let ran = false
        let dirty = false
        let clickAfterGrey = false
        const rejected: Array<{ at: number; error: string }> = []
        let template: any = null

        for (let n = 0; n < MAX_TRY; n++) {
            const ui = uiClickable(state, me, s.id, (s as any).description ?? '')
            if (!ui.can) {
                uiStoppedBy = ui.why
                // C 类：界面已经灰了，引擎还认不认？认就是「按钮太灭」
                for (const intent of (template ? [template] : buildTries(s.id, me))) {
                    const res = handleUseSkill(state, HUMAN_PLAYER_ID, intent)
                    if (!res || !('error' in res)) {
                        clickAfterGrey = true
                        template = intent
                        drain(state)
                    }
                    break
                }
                break
            }
            const beforeIdx = state.activeGeneralIndex
            let ok = false
            let firstError = ''
            for (const intent of (template ? [template] : buildTries(s.id, me))) {
                const res = handleUseSkill(state, HUMAN_PLAYER_ID, intent)
                if (res && 'error' in res) {
                    if (!firstError) firstError = res.error
                    continue
                }
                ok = true
                template = intent
                break
            }
            if (!ok) {
                rejected.push({ at: usableCount, error: firstError })
                break
            }
            ran = true
            usableCount += 1
            const d = drain(state)
            dirty = dirty || d.dirty
            if (state.activeGeneralIndex !== beforeIdx) {
                uiStoppedBy = '结算后换人（额外回合/转移行动权）'
                break
            }
        }

        const declared = declaredLimit((s as any).description ?? '')
        const logHits = state.log.filter((x: any) => JSON.stringify(x).includes(`【${s.name}】`)).length
        const hand1 = me.hand.length
        const disc1 = (state as any).discardPile?.length ?? 0
        const stateChanged = hand1 !== hand0 || disc1 !== disc0 || state.log.length !== log0
        const uiMaxUses = skillMaxUses(s.id, (s as any).description ?? '')
        /** 界面唯一的计数源是 skillsUsedThisTurn；引擎 consumeSkillUse 写的是 skillUseCountsThisTurn */
        const wroteUiCounter = (me.skillsUsedThisTurn ?? []).includes(s.id)

        const findings: string[] = []
        const dynLimit = hasDynamicLimit((s as any).description ?? '')
        if (ran && !wroteUiCounter) {
            findings.push(`界面计数缺失：发动成功但 skillsUsedThisTurn 没记 ${s.id}，按钮不会变灰（引擎计在 skillUseCountsThisTurn，界面不读）`)
        }
        if (ran && declared && usableCount > declared.count && dynLimit) {
            findings.push(`上限可增长/可重置：文本「${declared.raw}」另写了 +1 或「视为未发动过」（实际点到 ${usableCount} 次），静态比对不判`)
        } else if (ran && declared && usableCount > declared.count) {
            findings.push(stateChanged
                ? `超额：界面允许点 ${usableCount} 次 > 文本「${declared.raw}」（状态确已变化）`
                : `超额（疑似空发动）：界面允许点 ${usableCount} 次 > 文本「${declared.raw}」，但手牌/弃牌堆/日志都没变`)
        }
        if (declared && uiMaxUses !== null && uiMaxUses < declared.count) {
            findings.push(`按钮太灭：界面 MAX_USES=${uiMaxUses} < 文本「${declared.raw}」`)
        }
        if (clickAfterGrey) {
            findings.push(`界面判灰后引擎仍能发动（停因：${uiStoppedBy}）`)
        }
        const realReject = rejected.find((r) => r.error && !isParamError(r.error) && !isTargetScoped(r.error))
        // uiMaxUses=null 表示无限发动（动态上限/文本没写次数），按钮本来就该一直亮，
        // 引擎自判拒绝不算 bug —— 这类只计数，不进 findings
        if (uiMaxUses === null) uiUninvolved += 1
        else if (ran && wroteUiCounter && realReject) {
            findings.push(`第 ${realReject.at + 1} 次按钮亮着但结算被拒：${realReject.error}`)
        }

        rows.push({
            general: g.id,
            generalName: g.name,
            skillId: s.id,
            skillName: s.name,
            declared,
            uiMaxUses,
            usableCount,
            logHits,
            stateChanged,
            uIStoppedBy: uiStoppedBy,
            clickAfterGrey,
            wroteUiCounter,
            rejected,
            ran,
            dirty,
            findings,
        })
    }
}

const ranRows = rows.filter((r) => r.ran)
const findings = rows.filter((r) => r.findings.length > 0)
const solid = findings.filter((r) => r.findings.some((f) => !f.includes('疑似空发动')))
const hollow = findings.filter((r) => r.findings.every((f) => f.includes('疑似空发动')))

const outDir = join(process.cwd(), '.batch')
mkdirSync(outDir, { recursive: true })
const outPath = join(outDir, 'limit-probe.json')
writeFileSync(outPath, `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    note: '次数上限探针（只读）。按钮口径 = view-skill-row.tsx 的 skillButtonStateOf（skillMaxUses + skillsUsedThisTurn + skillBlockedReason；null=无限）。',
    stats: {
        activeSkills: rows.length,
        ran: ranRows.length,
        withDeclared: rows.filter((r) => r.declared).length,
        findings: findings.length,
        solid: solid.length,
        hollow: hollow.length,
        dirty: rows.filter((r) => r.dirty).length,
        uiUninvolved,
    },
    rows,
}, null, 2)}\n`, 'utf8')

console.log(`\nACTIVE 技能 ${rows.length} 个：跑通 ${ranRows.length}，文本带次数上限 ${rows.filter((r) => r.declared).length}`)
console.log(`异常 ${findings.length} 条（确认 ${solid.length}，疑似空发动 ${hollow.length}）；无限发动（maxUses=null）${uiUninvolved} 个，不计入异常；产出 .batch/limit-probe.json`)

if (solid.length > 0) {
    console.log('\n── 需要人工确认 ──')
    for (const r of solid) {
        console.log(`  ${r.generalName}【${r.skillName}】(${r.skillId})  界面点 ${r.usableCount} 次 / MAX_USES=${r.uiMaxUses === null ? '∞' : r.uiMaxUses} / 日志 ${r.logHits} 次`)
        for (const f of r.findings.filter((x) => !x.includes('疑似空发动'))) console.log(`    - ${f}`)
    }
}

if (hollow.length > 0) {
    console.log('\n── 疑似空发动（点开只是询问，decline 后状态没变；需看技能是否本就不该消耗） ──')
    for (const r of hollow) {
        console.log(`  ${r.generalName}【${r.skillName}】(${r.skillId})  界面点 ${r.usableCount} 次 / 日志 ${r.logHits} 次`)
    }
}

if (verbose) {
    const notRan = rows.filter((r) => !r.ran)
    if (notRan.length > 0) {
        console.log('\n── 未跑通（只漏不误，参数试探没打通） ──')
        for (const r of notRan) {
            console.log(`  ${r.generalName}【${r.skillName}】 停因：${r.uIStoppedBy || r.rejected[0]?.error || '零候选'}`)
        }
    }
}
