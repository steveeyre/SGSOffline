/**
 * 选将两张表的一致性审计（P2 遗留项）。
 *
 * 抓将分两处取值：
 *   - 定位 `GENERAL_ROLES`（谁适合当核心/输出/支援），缺省由流派派生补齐；
 *   - 布阵 `POSITION_ROLE_BY_ID`（坐哪个位置），只登记「偏离主定位派生」与「缺主定位」的覆盖条目。
 * 两者的兜底口径统一由 `hasRoleSource` / `positionRoleOf` 给，这里只做审计，不改任何决策：
 * 把缺口与错键算出来，交给检查去打红。
 * 缺省值会静默兜底：`rolesOf` 缺省返回 `['core']`，等于把没登记的武将一律当核心，
 * 直接影响抓将与“对手核心是谁”的判断。
 * 缺口不是立刻能补齐的（待补武将没有定位数据），所以检查守的是「不恶化」。
 */
import { GENERALS } from './generals'
import { GENERAL_ROLES, hasRoleSource, type GeneralRole } from './general-meta'
import { POSITION_ROLE_BY_ID, POSITION_ROLE_LABEL, positionRoleOf } from './position-roles'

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
    /** 两张表的 schema 级问题（非法定位值 / 空数组 / 非法位置职责），非空即应为 0 */
    schema: string[]
}

const GENERAL_ROLE_VALUES: readonly GeneralRole[] = ['core', 'damage', 'tank', 'support', 'control']
const POSITION_ROLE_VALUES = new Set(Object.keys(POSITION_ROLE_LABEL))

/** 各表相对武将池的缺口与 schema 自检；`extra` 非空说明有错键 */
export function auditGeneralTables(): GeneralTableAudit {
    const pool = new Set(GENERALS.map((g) => g.id))
    const missingOf = (has: (id: string) => boolean): string[] => [...pool].filter((id) => !has(id))
    const schema: string[] = []
    for (const [id, roles] of Object.entries(GENERAL_ROLES)) {
        if (!Array.isArray(roles) || roles.length === 0) {
            schema.push(`GENERAL_ROLES.${id} 不是非空数组`)
            continue
        }
        if (new Set(roles).size !== roles.length) schema.push(`GENERAL_ROLES.${id} 存在重复定位`)
        for (const role of roles) {
            if (!GENERAL_ROLE_VALUES.includes(role)) {
                schema.push(`GENERAL_ROLES.${id} 含非法定位：${String(role)}`)
            }
        }
    }
    for (const [id, role] of Object.entries(POSITION_ROLE_BY_ID)) {
        if (!POSITION_ROLE_VALUES.has(String(role))) {
            schema.push(`POSITION_ROLE_BY_ID.${id} 含非法位置职责：${String(role)}`)
        }
    }
    return {
        poolSize: pool.size,
        roles: {
            missing: missingOf(hasRoleSource),
            extra: Object.keys(GENERAL_ROLES).filter((id) => !pool.has(id)),
        },
        position: {
            missing: missingOf((id) => positionRoleOf(id).source !== 'fallback'),
            extra: Object.keys(POSITION_ROLE_BY_ID).filter((id) => !pool.has(id)),
        },
        schema,
    }
}
