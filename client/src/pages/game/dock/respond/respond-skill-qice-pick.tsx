import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondSkillQicePickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QICE_PICK)) return null
    // 妙弦②（阮瑀）复用奇策面板；借刀需要两个目标，这版面板只支持单目标，暂不开放
    const isMiaoxian = pendingCtx(dock.pendingResponse).skillId === 'ruanyu_miaoxian'
    const qiceOptions: [string, string][] = [
    ['draw_two', '无中生有'], ['duel', '决斗'], ['dismantle', '过河拆桥'],
    ['steal', '顺手牵羊'], ['barbarians', '南蛮入侵'], ['arrows', '万箭齐发'],
    ['peach_garden', '桃园结义'], ['harvest', '五谷丰登'], ['borrow_sword', '借刀杀人'],
    ['fire_attack', '火攻'], ['iron_chain', '铁索连环'],
    ]
    const shown = isMiaoxian ? qiceOptions.filter(([action]) => action !== 'borrow_sword') : qiceOptions
    return (
    <>
        <span className="skill-confirm-label">
            {isMiaoxian ? '妙弦：选择视为使用的普通锦囊：' : '奇策：选择视为使用的普通锦囊：'}
        </span>
        {shown.map(([action, label]) => (
            <button key={action} className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action })}>{label}</button>
        ))}
    </>
    )
}