/**
 * 限定技报价入口齐全性：AI 拿到带限定技的武将，必须至少有一条报价路径，
 * 否则整局都不会主动发动（对应痛点「武将不会用」）。
 *
 * 背景（F-386 / F-387）：乱斗池 36 个 LIMITED 里，多个在 `src/engine/local-ai-play*.ts`
 * 一次都没出现——它们既不在通用报价通道（限定技全部逐条手写 offer），
 * 也没有触发型询问，等于武将天生少一个技能。
 *
 * 这里前半段断言「id 出现在报价文件里」，防的是以后改报价分支时把入口删掉；
 * 后半段用行为断言守追忆与凶算的选人：两者的候选都是「所有其他角色」，
 * 兜底逻辑会优先挑敌人，前者等于送三张牌，后者等于替敌人重置限定技。
 *
 * 用法：npm run check -- limited-offer
 */
import fs from 'node:fs'
import path from 'node:path'
import { buildMatch, check, finishChecks } from '../harness'
import { respondChooseTarget } from '../../src/engine/ai-respond-targets'

const OFFER_FILES = [
    'src/engine/local-ai-play.ts',
    'src/engine/local-ai-play-candidates.ts',
    'src/engine/local-ai-play-tail.ts',
]

const text = OFFER_FILES
    .map((f) => fs.readFileSync(path.resolve(process.cwd(), f), 'utf8'))
    .join('\n')

/** F-386 / F-387 补上报价入口的出牌阶段限定技 */
const ADDED = [
    ['lvmeng_sp_jiejiang', '揭江（SP吕蒙）'],
    ['feishi_anzuo', '按祚（费诗）'],
    ['huanjie_shi_zhengshuo', '正朔（韩杰）'],
    ['zhangxiu_xiongluan', '雄乱（张绣）'],
    ['madai_xing_juechou', '决仇（马岱）'],
    ['wangyun_zu_mingjie', '铭戒（族王允）'],
    ['jiangwan_jing_jincui', '尽瘁（蒋琬）'],
] as const

for (const [id, label] of ADDED) {
    check(`${label}：报价入口存在`, text.includes(id), `报价文件里找不到 ${id}`)
}

/** 献州门槛：不能「有装备就交」，要按回血/斩杀收益判断 */
check('献州：门槛按收益判断（不是有装备就交）',
    text.includes('xzWound') && text.includes('xzLethal'), '献州仍是无条件报价')

const targetsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/engine/ai-respond-targets.ts'), 'utf8')
check('追忆：选人分支存在（不给敌人摸三张）',
    targetsSrc.includes("skillId === 'bulianshi_zhuiyi'"), '缺少 bulianshi_zhuiyi 选人分支')

// ── 行为断言：凶算的「重置限定技」不能落到敌人身上 ──
// 座位：0/1/2 自方（humanIds），3/4/5 敌方（aiIds）。
const MATE = 1
const FOE_A = 3
const FOE_B = 4

function xiongsuanState() {
    const st = buildMatch(['liubei', 'zhangfei', 'zhenji'], ['sunquan', 'caocao', 'machao'])
    for (const g of st.generals) {
        g.alive = true
        g.usedLimitedSkills = []
        g.hp = g.maxHp
    }
    return st
}

function askXs(skillId: string, st: ReturnType<typeof xiongsuanState>, cands: number[]): any {
    const payload: any = {}
    respondChooseTarget(st, st.generals[0].playerId,
        { skillId, candidateIndices: cands } as any, 0, payload)
    return payload
}

// ① 存在「还没用过限定技的敌人」：纯赚 1 点伤害，值得发动，且目标就是那个敌人
{
    const st = xiongsuanState()
    st.generals[FOE_A].usedLimitedSkills = ['sunquan_zhiheng']
    const got = askXs('lijue_guosi_xiongsuan', st, [0, MATE, FOE_A, FOE_B])
    check('凶算：有未用限定技的敌人时发动', got.targetIndex !== undefined, `实际 ${got.targetIndex}`)
}
// ② 敌人全都用过限定技、队友也没用过：发动等于给敌人回一次限定技，应该放弃
{
    const st = xiongsuanState()
    st.generals[FOE_A].usedLimitedSkills = ['sunquan_zhiheng']
    st.generals[FOE_B].usedLimitedSkills = ['caocao_jianxiong']
    const got = askXs('lijue_guosi_xiongsuan', st, [0, MATE, FOE_A, FOE_B])
    check('凶算：只剩已用限定技的敌人时放弃', got.action === 'decline', `实际 ${got.action}`)
}
// ③ 伤害目标：有未用限定技的敌人时打他，不去重置队友
{
    const st = xiongsuanState()
    st.generals[FOE_A].usedLimitedSkills = ['sunquan_zhiheng']
    st.generals[FOE_B].usedLimitedSkills = ['caocao_jianxiong']
    st.generals[MATE].usedLimitedSkills = ['zhangfei_paoxiao']
    const got = askXs('lijue_guosi_xiongsuan_damage', st, [0, MATE, FOE_A, FOE_B])
    check('凶算：伤害落点不重置敌人限定技', got.targetIndex === MATE || got.action === 'decline',
        `实际 ${got.targetIndex ?? got.action}`)
}
// ④ 伤害目标：存在未用限定技的敌人时优先进攻他
{
    const st = xiongsuanState()
    const got = askXs('lijue_guosi_xiongsuan_damage', st, [0, MATE, FOE_A, FOE_B])
    check('凶算：优先打未用限定技的敌人',
        got.targetIndex === FOE_A || got.targetIndex === FOE_B, `实际 ${got.targetIndex}`)
}

finishChecks('limited-offer')
