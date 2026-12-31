/**
 * 长袖（SP孙鲁班）可固定 X 的批量登记：当前状态可直接求值的 X 技能。
 *
 * 事件型 X（本次伤害值、本次弃牌数、此牌牌名字数等）无法在长袖发动时求值，
 * 不在此登记；对应技能保持原本的动态计算。
 */
import { EQUIP_SLOT_ORDER, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { getGeneralById } from '../generals'
import { registerSkillXVariable } from './skill-x'

const lostHp = (_state: GameState, g: GeneralInstance): number => Math.max(0, g.maxHp - g.hp)
const equipCount = (g: GeneralInstance): number => Object.values(g.equip ?? {}).filter(Boolean).length
const aliveGenerals = (state: GameState) => state.generals.filter(g => g.alive)
const kingdomOf = (g: GeneralInstance): string =>
    g.kingdomOverride ?? getGeneralById(g.generalId)?.kingdom ?? 'qun'

registerSkillXVariable({ skillId: 'sunjian_yinghun', key: 'x', evaluate: lostHp })
registerSkillXVariable({ skillId: 'wangyi_miji', key: 'x', evaluate: lostHp })
registerSkillXVariable({ skillId: 'wangyi_jie_miji', key: 'x', evaluate: lostHp })
registerSkillXVariable({ skillId: 'zhangchunhua_shangshi', key: 'x', evaluate: lostHp })
registerSkillXVariable({ skillId: 'mizhu_jujia', key: 'x', evaluate: (_s, g) => g.maxHp })
registerSkillXVariable({ skillId: 'huangzhong_xing_qishe', key: 'x', evaluate: (_s, g) => equipCount(g) })
registerSkillXVariable({ skillId: 'wutugu_ranshang', key: 'x', evaluate: (_s, g) => g.ranshangMarks ?? 0 })
registerSkillXVariable({ skillId: 'caoying_fujian', key: 'x', evaluate: (_s, g) => Math.max(0, g.hp) })
registerSkillXVariable({ skillId: 'caopi_jie_fangzhu', key: 'x', evaluate: lostHp })
registerSkillXVariable({ skillId: 'guanyinping_xuehen', key: 'x', evaluate: lostHp })
registerSkillXVariable({ skillId: 'simalang_quji', key: 'x', evaluate: (_s, g) => Math.max(0, g.hp) })
registerSkillXVariable({ skillId: 'wuguotai_jie_ganlu', key: 'x', evaluate: lostHp })
registerSkillXVariable({ skillId: 'huaman_fangzong', key: 'x', evaluate: (s) => aliveGenerals(s).length })
registerSkillXVariable({
    skillId: 'liuqi_tunjiang',
    key: 'x',
    evaluate: (s) => new Set(aliveGenerals(s).map(kingdomOf)).size,
})
registerSkillXVariable({ skillId: 'xujing_sp_caixia', key: 'x', evaluate: (s) => Math.min(5, s.generals.length) })
registerSkillXVariable({
    skillId: 'zhangliao_shen_zhiti',
    key: 'x',
    evaluate: (s) => s.generals.reduce((n, g) => n + (g.alive ? ((g.abolishedSlots ?? []) as unknown[]).length : 0), 0),
})
registerSkillXVariable({ skillId: 'liuzhang_mou_renshan', key: 'x', evaluate: (_s, g) => Math.max(1, g.hp) })
registerSkillXVariable({ skillId: 'zhouyu_mou_zuifeng', key: 'x', evaluate: (_s, g) => g.maxHp })
registerSkillXVariable({
    skillId: 'lutan_zu_anliu',
    key: 'x',
    evaluate: (s, owner) => Math.min(5, aliveGenerals(s).filter(g => g.hand.length === owner.hand.length).length),
})
registerSkillXVariable({
    skillId: 'sunshangxiang_xing_jiaohao',
    key: 'x',
    evaluate: (_s, g) => Math.ceil(EQUIP_SLOT_ORDER.filter(slot => !g.equip[slot]).length / 2),
})
