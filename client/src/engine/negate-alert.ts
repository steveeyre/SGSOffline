import type { Faction, NegateWindowClientView } from 'sgsoffline-shared'

export interface NegateAlertGeneral {
    generalId: string
    faction: Faction
    name?: string
}

/**
 * 无懈面板提示文案：说清是谁打出的无懈。
 *
 * 面板只给本地玩家看，所以按“最后一名无懈响应者”相对我的阵营写“己方/对方”，
 * 不能再一律写成“对方打出”——己方黄月英抵消时，那其实是玩家自己这边的操作。
 */
export function negateAlertText(
    nw: Pick<NegateWindowClientView, 'isCurrentlyNegated' | 'lastNegateByIdx'>,
    generals: NegateAlertGeneral[],
    myFaction: Faction | null | undefined,
): string | undefined {
    if (!nw.isCurrentlyNegated) return undefined
    const negator = nw.lastNegateByIdx !== undefined ? generals[nw.lastNegateByIdx] : undefined
    if (!negator) return '打出【无懈可击】！现在可以用无懈可击反制'
    const name = negator.name ?? negator.generalId
    if (!myFaction) return `【${name}】打出【无懈可击】！现在可以用无懈可击反制`
    const side = negator.faction === myFaction ? '己方' : '对方'
    return `${side}【${name}】打出【无懈可击】！现在可以用无懈可击反制`
}
