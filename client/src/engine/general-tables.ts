/**
 * 选将两张表的一致性审计（P2 遗留项）。
 *
 * 抓将分两处取值：
 *   - 定位 `GENERAL_ROLES`（谁适合当核心/输出/支援）；
 *   - 布阵 `POSITION_ROLE_BY_ID`（坐哪个位置）。
 * 两张表各自维护，新增武将很容易只补一处；而缺省值会静默兜底——
 * `rolesOf` 缺省返回 `['core']`，等于把没登记的武将一律当核心，
 * 直接影响抓将与“对手核心是谁”的判断。
 *
 * 这里只做审计，不改任何决策：把缺口与错键算出来，交给检查去打红。
 * 缺口不是立刻能补齐的（待补武将没有定位数据），所以检查守的是「不恶化」。
 */
import { GENERALS } from './generals'
import { GENERAL_ROLES } from './general-meta'
import { POSITION_ROLE_BY_ID } from './position-roles'

export interface TableGap {
    /** 武将池里已定义、但这张表没有登记 */
    missing: string[]
    /** 表里登记了、但武将池没有（几乎总是拼写错误或已删除武将） */
    extra: string[]
}

export interface GeneralTableAudit {
    poolSize: number
    roles: TableGap
    position: TableGap
}

/** 各表相对武将池的缺口；`extra` 非空说明有错键 */
export function auditGeneralTables(): GeneralTableAudit {
    const pool = new Set(GENERALS.map((g) => g.id))
    const gapOf = (table: Record<string, unknown>): TableGap => ({
        missing: [...pool].filter((id) => !(id in table)),
        extra: Object.keys(table).filter((id) => !pool.has(id)),
    })
    return {
        poolSize: pool.size,
        roles: gapOf(GENERAL_ROLES),
        position: gapOf(POSITION_ROLE_BY_ID as unknown as Record<string, unknown>),
    }
}
