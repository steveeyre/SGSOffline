/**
 * 拒绝扫描的共用实现：对每个 SKILL_ACTIVATE_CONFIRM 注册，造一次标准询问、点一次"不发动"，
 * 比对前后状态。探针（_decline-probe.ts）与常驻检查（_checks-skills-26.ts）都用它。
 *
 * 判定口径：
 *   变化 = 有值被改成另一个值，或某个值被删掉；
 *   「缺失 → 0 / false / [] / {}」不算 —— 那是懒初始化第一次补默认值，不是被拒绝动过。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ResponseType } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch } from '../harness'
import { captureStateSnapshot, diffStateSnapshots } from './_decline-snapshot'

const ENGINE_ROOT = join(process.cwd(), 'src', 'engine')

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) {
            if (name === 'node_modules') continue
            walk(full, out)
        } else if (name.endsWith('.ts')) out.push(full)
    }
    return out
}

/** 从源码里抓 (ResponseType.SKILL_ACTIVATE_CONFIRM, 'skillId') 的注册 */
export function collectConfirmSkillIds(): string[] {
    const re = /registerSkillResponse\(\s*ResponseType\.SKILL_ACTIVATE_CONFIRM\s*,\s*['"]([^'"]+)['"]/g
    const ids = new Set<string>()
    for (const file of walk(ENGINE_ROOT)) {
        const text = readFileSync(file, 'utf8')
        for (const m of text.matchAll(re)) ids.add(m[1])
    }
    return [...ids].sort()
}

/** 某个技能的询问里有没有声明 `mandatory: true`（界面据此不渲染「放弃」） */
export function declaresMandatory(id: string): boolean {
    for (const file of walk(ENGINE_ROOT)) {
        const text = readFileSync(file, 'utf8')
        let from = 0
        for (;;) {
            const idx = text.indexOf(`skillId: '${id}'`, from)
            if (idx < 0) break
            const win = text.slice(Math.max(0, idx - 400), idx + 500)
            if (/mandatory:\s*true/.test(win)) return true
            from = idx + 1
        }
    }
    return false
}

export interface DeclineScan {
    total: number
    ok: number
    dirty: Array<{ id: string; changed: string[] }>
    crashed: Array<{ id: string; message: string }>
}

export function scanDecline(): DeclineScan {
    const ids = collectConfirmSkillIds()
    let ok = 0
    const dirty: Array<{ id: string; changed: string[] }> = []
    const crashed: Array<{ id: string; message: string }> = []

    for (const id of ids) {
        const s: any = buildMatch(['dengzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
        const owner = s.generals[3]
        if (!(owner.acquiredSkills ?? []).includes(id)) owner.acquiredSkills.push(id)
        s.turnSerial = 9
        s.roundSerial = 3
        s.activeGeneralIndex = 3
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 3,
            context: { skillId: id, skillName: id, description: '拒绝扫描' },
        }]

        const before = captureStateSnapshot(s)
        try {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        } catch (err) {
            crashed.push({ id, message: (err as Error).message })
            continue
        }
        const changed = diffStateSnapshots(before, captureStateSnapshot(s))
        if (changed.length === 0) ok += 1
        else dirty.push({ id, changed })
    }

    return { total: ids.length, ok, dirty, crashed }
}