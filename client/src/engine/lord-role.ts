import { SeatRole } from 'sgsoffline-shared'

/**
 * 3v3 主帅 / 4v4 主公：直接决定胜负、需要保护与优先处理的“核心位”。
 * 4v4 主公位与 3v3 主帅位都可发动主公技（commanderOnly）；
 * 其他模式禁用主公技由 lord-skill-rules 在建将时统一写入 lostSkills。
 */
export function isLordRole(role: SeatRole | undefined): boolean {
    return role === SeatRole.COMMANDER || role === SeatRole.FOUR_LORD
}
