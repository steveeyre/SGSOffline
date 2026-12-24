/**
 * 谋赵云【龙胆】：动态转化牌名（转化前 / 转化后基本牌框）+ 每回合一次 + 摸一张牌。
 *
 * 两个框初始都是【杀】【闪】。谋赵云每参与协力亮出四张牌，可在其中一个框里增添一种基本牌牌名。
 * 转化使用与打出都走这里登记的能力，实际消耗（每回合限一次、摸牌）由调用点/响应收尾触发。
 */
import { BasicCardName, Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill } from './base'
import { drawForGeneral } from './damage'
import { noteSkillUsed } from '../combat-stats'
import { registerSlashConversion, registerSlashUseConversion } from './legal-gates'
import { registerCardPlayedHook } from './card-used-hooks'

export const ZHAOYUN_MOU_LONGDAN = 'zhaoyun_mou_longdan'

const BASIC_NAMES: string[] = [
    String(BasicCardName.ATTACK),
    String(BasicCardName.DODGE),
    String(BasicCardName.PEACH),
    String(BasicCardName.WINE),
]

const BASIC_LABELS: Record<string, string> = {
    [String(BasicCardName.ATTACK)]: '杀',
    [String(BasicCardName.DODGE)]: '闪',
    [String(BasicCardName.PEACH)]: '桃',
    [String(BasicCardName.WINE)]: '酒',
}

function anyG(general: GeneralInstance): any {
    return general as any
}

export function zhaoyunMouLongdanInput(general: GeneralInstance): string[] {
    const raw = anyG(general).zhaoyunMouLongdanInput
    return Array.isArray(raw) && raw.length > 0 ? raw.map(String) : [String(BasicCardName.ATTACK), String(BasicCardName.DODGE)]
}

export function zhaoyunMouLongdanOutput(general: GeneralInstance): string[] {
    const raw = anyG(general).zhaoyunMouLongdanOutput
    return Array.isArray(raw) && raw.length > 0 ? raw.map(String) : [String(BasicCardName.ATTACK), String(BasicCardName.DODGE)]
}

/** 这张牌能否被谋赵云【龙胆】当成 output 使用 / 打出（尚未扣每回合次数） */
export function zhaoyunMouLongdanCan(
    general: GeneralInstance,
    card: Card,
    output: string,
): boolean {
    if (!general?.alive || !hasSkill(general, ZHAOYUN_MOU_LONGDAN)) return false
    if (anyG(general).zhaoyunMouLongdanUsed === true) return false
    const input = zhaoyunMouLongdanInput(general)
    const out = zhaoyunMouLongdanOutput(general)
    return input.includes(String(card.name)) && out.includes(String(output)) && String(card.name) !== String(output)
}

/** 实际使用 / 打出时消耗每回合一次，并摸一张牌 */
export function consumeZhaoyunMouLongdan(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    output: string,
): boolean {
    if (!zhaoyunMouLongdanCan(general, card, output)) return false
    anyG(general).zhaoyunMouLongdanUsed = true
    noteSkillUsed(state, general, '龙胆', 'other')
    addLog(state, `【${getGeneralName(general)}】【龙胆】将${cardFullName(card)}当【${BASIC_LABELS[output] ?? output}】使用或打出`)
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【龙胆】摸${drawn.length}张牌`)
    return true
}

/** 响应收尾（markPlayedBasic）里检查是否用【龙胆】转化了这张基本牌 */
export function maybeZhaoyunMouLongdanPlayed(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    output: string,
): void {
    consumeZhaoyunMouLongdan(state, general, card, output)
}

/** 主引擎的响应路径把谋赵云【龙胆】也视为合法的杀 / 闪 */
registerSlashConversion({
    matches: (general, card) => zhaoyunMouLongdanCan(general, card, String(BasicCardName.ATTACK)),
    convert: (card) => ({ ...card, name: BasicCardName.ATTACK }),
})

/** 主动使用基本牌时当【杀】 */
registerSlashUseConversion({
    matches: (general, card) => zhaoyunMouLongdanCan(general, card, String(BasicCardName.ATTACK)),
    convert: (card) => ({ ...card, name: BasicCardName.ATTACK, nature: undefined }),
    onUsed: (state, general, card) => { consumeZhaoyunMouLongdan(state, general, card, String(BasicCardName.ATTACK)) },
})

registerCardPlayedHook((general, card, state, conversionOutput) => {
    if (!state || !conversionOutput) return
    maybeZhaoyunMouLongdanPlayed(state, general, card, conversionOutput)
})

/** 参与协力亮出了 count 张牌 */
export function noteZhaoyunMouReveal(state: GameState, general: GeneralInstance, count: number): void {
    if (!general?.alive || !hasSkill(general, ZHAOYUN_MOU_LONGDAN) || count <= 0) return
    const g = anyG(general)
    const total = (g.zhaoyunMouLongdanRevealed ?? 0) + count
    g.zhaoyunMouLongdanRevealed = total
    const charges = Math.floor(total / 4)
    const spent = g.zhaoyunMouLongdanSpent ?? 0
    if (charges <= spent || g.zhaoyunMouLongdanPending) return

    const inp = zhaoyunMouLongdanInput(general)
    const out = zhaoyunMouLongdanOutput(general)
    const options: Array<{ action: string; label: string }> = []
    for (const name of BASIC_NAMES) {
        if (!inp.includes(name)) {
            options.push({ action: `in:${name}`, label: `转化前框添加【${BASIC_LABELS[name]}】` })
        }
        if (!out.includes(name)) {
            options.push({ action: `out:${name}`, label: `转化后框添加【${BASIC_LABELS[name]}】` })
        }
    }
    if (options.length === 0) return
    g.zhaoyunMouLongdanPending = true
    options.push({ action: 'decline', label: '暂不添加' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: ZHAOYUN_MOU_LONGDAN,
            skillName: '龙胆',
            description: '你参与【协力】已亮出四张牌，可在一个基本牌框里增添一种基本牌牌名',
            options,
            mode: 'longdan_add',
        },
    })
    addLog(state, `【${getGeneralName(general)}】【龙胆】可增添一种基本牌牌名`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHAOYUN_MOU_LONGDAN, ((state, general, pending, data) => {
    const action = String((data as { action?: string }).action ?? 'decline')
    state.pendingResponseQueue.shift()
    const g = anyG(general)
    g.zhaoyunMouLongdanPending = false
    if (action === 'decline') return
    const [box, name] = action.split(':')
    if (!name || !BASIC_NAMES.includes(name)) return { error: '请选择要增添的基本牌牌名' }
    if (box === 'in') {
        const inp = zhaoyunMouLongdanInput(general)
        if (inp.includes(name)) return { error: '转化前框已有该牌名' }
        g.zhaoyunMouLongdanInput = [...inp, name]
    } else if (box === 'out') {
        const out = zhaoyunMouLongdanOutput(general)
        if (out.includes(name)) return { error: '转化后框已有该牌名' }
        g.zhaoyunMouLongdanOutput = [...out, name]
    } else {
        return { error: '未知的基本牌框' }
    }
    g.zhaoyunMouLongdanSpent = (g.zhaoyunMouLongdanSpent ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【龙胆】${box === 'in' ? '转化前' : '转化后'}框增添【${BASIC_LABELS[name]}】`)
}) as ResponseHandler)