/**
 * 选将布阵表的一致性审计。
 *
 * 布阵 `POSITION_ROLE_BY_ID`（坐哪个位置）只登记「偏离流派默认投影」的覆盖条目；
 * 缺省值由 `positionRoleOf` 的流派投影给出，这里只做审计，不改任何决策：
 * 把缺口与错键算出来，交给检查去打红。
 */
import { GENERALS } from './generals'
import { POSITION_ROLE_BY_ID, POSITION_ROLE_LABEL, positionRoleOf } from './position-roles'

export interface TableGap {
    /** 武将池里已定义、但这张表没有登记 */
    missing: string[]
    /** 表里登记了、但武将池没有（几乎总是拼写错误或已删除武将） */
    extra: string[]
}

export interface GeneralTableAudit {
    poolSize: number
    position: TableGap
    /** 表 schema 级问题（非法位置职责），非空即应为 0 */
    schema: string[]
}

const POSITION_ROLE_VALUES = new Set(Object.keys(POSITION_ROLE_LABEL))

/** 各表相对武将池的缺口与 schema 自检；`extra` 非空说明有错键 */
export function auditGeneralTables(): GeneralTableAudit {
    const pool = new Set(GENERALS.map((g) => g.id))
    const schema: string[] = []
    for (const [id, role] of Object.entries(POSITION_ROLE_BY_ID)) {
        if (!POSITION_ROLE_VALUES.has(String(role))) {
            schema.push(`POSITION_ROLE_BY_ID.${id} 含非法位置职责：${String(role)}`)
        }
    }
    return {
        poolSize: pool.size,
        position: {
            missing: [...pool].filter((id) => positionRoleOf(id).source === 'fallback'),
            extra: Object.keys(POSITION_ROLE_BY_ID).filter((id) => !pool.has(id)),
        },
        schema,
    }
}
