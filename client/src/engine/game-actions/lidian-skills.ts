/**
 * 李典 / 界李典 · 忘隙（造成或受到 1 点伤害后，可与对方互动）。
 *
 * 原在 `damage.ts` 的「目标存活且未濒死」段内联。两个版本靠技能 id 的中缀区分：
 * 界版摸两张再交给对方一张，标准版双方各摸一张；按伤害值 1～3 次逐个入队。
 * 挂 `afterDamageAliveTail` order 10（位置在流矢、刚烈、解围之后）。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveTail', 10, ({ state, attacker, target, amount }) => {
    // 注意：原内联块没有 amount 门槛——0 点伤害（被减免后）也照样询问
    if (!attacker || attacker === target) return
    const wangxiTimes = Math.min(Math.max(1, amount), 3)
    const wangxiId = (g: GeneralInstance): string | undefined =>
        hasSkill(g, 'lidian_jie_wangxi') ? 'lidian_jie_wangxi'
            : hasSkill(g, 'lidian_wangxi') ? 'lidian_wangxi' : undefined
    const wangxiOwners = [attacker, target].filter(g => g.alive && !!wangxiId(g))
    for (const wxOwner of wangxiOwners) {
        const other = wxOwner === attacker ? target : attacker
        const skillId = wangxiId(wxOwner)!
        const jie = skillId === 'lidian_jie_wangxi'
        for (let wi = 0; wi < wangxiTimes; wi++) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(wxOwner),
                context: {
                    skillId,
                    skillName: '忘隙',
                    description: jie
                        ? `摸两张牌，然后交给其一张牌（第${wi + 1}/${wangxiTimes}次）`
                        : `与其各摸一张牌（第${wi + 1}/${wangxiTimes}次）`,
                    otherIndex: state.generals.indexOf(other),
                },
            })
        }
        addLog(state, `【${getGeneralName(wxOwner)}】可发动【忘隙】（${wangxiTimes}次）`)
    }
})

/**
 * 慨公（骥李典）：每回合限一次，对他人造成伤害后或受到他人伤害后，
 * 可展示你或该角色的至多两张手牌，与牌堆底的等量张牌交换。
 *
 * 原为 `damage.ts` 的模块级 helper，由 `initDamageTriggers` 注入给 `damage-triggers.ts`
 * 的受伤管线使用（一次伤害两个方向各问一次）。现在归位到本包并导出，
 * 那条管线改为直接 import，不再经注入。
 */
export function triggerKaigong(
    state: GameState,
    owner: GeneralInstance,
    otherIndex: number,
): void {
    if (!owner.alive || !hasSkill(owner, 'lidian_ji_kaigong')) return
    if (owner.kaigongTurn !== undefined && owner.kaigongTurn === state.turnSerial) return
    const other = state.generals[otherIndex]
    if (!other || other === owner) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'lidian_ji_kaigong'
        && p.targetGeneralIndex === state.generals.indexOf(owner))) return
    // 两项都列出来：没手牌可展示的一方置灰并写明原因
    const options: { action: string; label: string; disabled?: boolean; disabledReason?: string }[] = []
    options.push(owner.hand.length > 0
        ? { action: 'self', label: '展示你的至多两张手牌进行交换' }
        : {
            action: 'self',
            label: '展示你的至多两张手牌进行交换',
            disabled: true,
            disabledReason: '你没有手牌，无法支付',
        })
    const otherHasHand = other.alive && other.hand.length > 0
    options.push(otherHasHand
        ? { action: 'other', label: `展示【${getGeneralName(other)}】的至多两张手牌进行交换` }
        : {
            action: 'other',
            label: `展示【${getGeneralName(other)}】的至多两张手牌进行交换`,
            disabled: true,
            disabledReason: '对方没有手牌，无法支付',
        })
    if (options.every(o => o.disabled)) return
    // 文本「可以」：列出放弃项（方案 A：带 options 的窗口没有放弃项会被判强制窗）
    options.push({ action: 'decline', label: '不发动' })
    // 造成 / 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'lidian_ji_kaigong',
            skillName: '慨公',
            description: '展示你或该角色的至多两张手牌，与牌堆底的等量张牌交换',
            options,
            lidian_ji_kaigong_otherIndex: otherIndex,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【慨公】`)
}
