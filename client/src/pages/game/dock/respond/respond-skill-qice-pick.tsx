import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { QicePickPanel } from '../../panels/qice-pick-panel'

/** 奇策 / 天妒 / 妙弦 / 并驱 共用：在悬浮牌面面板里点选一张普通锦囊，不在工具行里横排按钮 */
export function RespondSkillQicePickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QICE_PICK)) return null
    const qiceCtx = pendingCtx(dock.pendingResponse)
    const skillId = String(qiceCtx.skillId ?? '')
    // 妙弦②（阮瑀）复用奇策面板；借刀杀人需要两个目标，这版面板只支持单目标，暂不开放
    const isMiaoxian = skillId === 'ruanyu_miaoxian'
    const isDeclare = skillId === 'zhugeliang_sp_bingqu_declare' || /声明/.test(String(qiceCtx.description ?? ''))
    const skillNames: Record<string, string> = {
        xunyou_qice: '奇策',
        xunyou_zu_qice: '奇策',
        ruanyu_miaoxian: '妙弦',
        guojia_mou_tiandu: '天妒',
        zhugeliang_sp_bingqu_declare: '并驱',
    }
    const skillName = (typeof qiceCtx.skillName === 'string' && qiceCtx.skillName)
        || skillNames[skillId] || '奇策'
    const qiceOptions: [string, string][] = [
        ['draw_two', '无中生有'], ['duel', '决斗'], ['dismantle', '过河拆桥'],
        ['steal', '顺手牵羊'], ['barbarians', '南蛮入侵'], ['arrows', '万箭齐发'],
        ['peach_garden', '桃园结义'], ['harvest', '五谷丰登'], ['borrow_sword', '借刀杀人'],
        ['fire_attack', '火攻'], ['iron_chain', '铁索连环'],
    ]
    const shown = isMiaoxian ? qiceOptions.filter(([action]) => action !== 'borrow_sword') : qiceOptions
    return (
        <QicePickPanel
            title={isDeclare
                ? `${skillName}：选择要声明的普通锦囊`
                : `${skillName}：选择要视为使用的普通锦囊`}
            hint={`共 ${shown.length} 种`}
            options={shown.map(([action, label]) => ({ action, label }))}
            onPick={(action) => dock.handleRespond(undefined, { action })}
            tooltip={{ onEnter: dock.tooltipEnter, onMove: dock.tooltipMove, onLeave: dock.tooltipLeave }}
        />
    )
}