import { SeatRole } from 'sgsoffline-shared'

/**
 * 3v3 主帅 / 4v4 主公：直接决定胜负、需要保护与优先处理的“核心位”。
 * 只用于通用价值判断；技能文本里的“主帅技”（commanderOnly）仍只认 COMMANDER。
 */
export function isLordRole(role: SeatRole | undefined): boolean {
    return role === SeatRole.COMMANDER || role === SeatRole.FOUR_LORD
}
