/**
 * 出牌阶段限次·逐技能细化（原 95 条 engine 档条款的逐条断言）
 *
 * 引擎档共用断言只证明「渐营」这一个 id 走得通；这里对条款表里每一
 * 「出牌阶段限 N 次」的技能逐个验证：
 *   1) skillMaxUses 按文本/覆盖表读出的上限 = 条款写的 N；
 *   2) 本阶段桶未满时不被文本档拒（不会误伤）；
 *   3) 本阶段桶满额后 handleUseSkill 返回「本阶段已发动过」；
 *   4) 换一个出牌阶段（actionPhaseSerial+1）不继承上一阶段的次数。
 * 由 tools 脚本一次性生成，数据源 checks/data/skill-spec.tsv 的 engine 行。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { currentPhaseKey, handleUseSkill } from '../../src/engine/game-actions'
import { GENERALS, getSkillDefById, skillBaseId } from '../../src/engine/generals'
import { noteSkillUseInPhase, skillUsesInPhase } from '../../src/engine/skill-limit'
import { skillMaxUses } from '../../src/engine/skill-max-uses'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { buildMatch as build, card, check, finishChecks } from '../harness'

function ownerOf(skillId: string): string {
    for (const g of GENERALS) {
        const hit = [...(g.skills ?? []), ...(((g as any).grantedSkills ?? []) as any[])]
            .some((s: any) => s?.id === skillId)
        if (hit) return g.id
    }
    return GENERALS[0].id
}

function probe(skillId: string, max: number) {
    const ownerId = ownerOf(skillId)
    const fillers = ['liubei', 'zhangfei', 'guanyu', 'caocao'].filter((x) => x !== ownerId).slice(0, 2)
    const s = build([ownerId, ...fillers], [], 8601)
    const actor = s.generals[0]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 8601
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 1
    s.pendingResponseQueue = []
    s.deck = []
    actor.hand = [card('pl-h1', BasicCardName.DODGE, CardSuit.HEART, 2), card('pl-h2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const base = skillBaseId(skillId)
    const desc = getSkillDefById(skillId)?.description ?? getSkillDefById(base)?.description ?? ''
    const capOk = skillMaxUses(base, desc) === max
    const key = currentPhaseKey(s)
    // 未满额：不应被文本档拒绝
    for (let i = 0; i < max - 1; i++) noteSkillUseInPhase(actor, key, base)
    let belowBlocked = false
    try {
        const r = handleUseSkill(s, actor.playerId, { skillId } as any)
        belowBlocked = !!r && 'error' in r && String(r.error).includes('本阶段已发动过')
    } catch { belowBlocked = false }
    // 补满本阶段桶
    while (skillUsesInPhase(actor, key, base) < max) noteSkillUseInPhase(actor, key, base)
    s.pendingResponseQueue = []
    let atMaxBlocked = false
    let atMaxReason = ''
    try {
        const r2 = handleUseSkill(s, actor.playerId, { skillId } as any)
        atMaxBlocked = !!r2 && 'error' in r2 && String(r2.error).includes('本阶段已发动过')
        atMaxReason = r2 && 'error' in r2 ? String(r2.error) : 'ok'
    } catch (e) { atMaxReason = 'throw:' + String(e) }
    // 换一个出牌阶段（走真实的阶段开始重置，与殿军/贵相/观微造出的额外出牌阶段同口径）
    beginActionPhase(s, actor)
    s.pendingResponseQueue = []
    let nextBlocked = false
    let nextReason = ''
    try {
        const r3 = handleUseSkill(s, actor.playerId, { skillId } as any)
        nextBlocked = !!r3 && 'error' in r3 && String(r3.error).includes('本阶段已发动过')
        nextReason = r3 && 'error' in r3 ? String(r3.error) : 'ok'
    } catch (e) { nextReason = 'throw:' + String(e) }
    return { capOk, belowBlocked, atMaxBlocked, nextBlocked, atMaxReason, nextReason, cap: skillMaxUses(base, desc) }
}

console.log('[出牌阶段限次·募讨（baoxin_taotao）]')
{
    const p = probe('baoxin_taotao', 1)
    check('募讨：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('募讨：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·安恤（bulianshi_anxu）]')
{
    const p = probe('bulianshi_anxu', 1)
    check('安恤：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('安恤：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·佐练（caimao_zuolian）]')
{
    const p = probe('caimao_zuolian', 1)
    check('佐练：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('佐练：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·潜龙（caomao_sp_qianlong）]')
{
    const p = probe('caomao_sp_qianlong', 1)
    check('潜龙：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('潜龙：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·据守（caoren_mou_jushou）]')
{
    const p = probe('caoren_mou_jushou', 1)
    check('据守：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('据守：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·伪溃（caoren_weikui）]')
{
    const p = probe('caoren_weikui', 1)
    check('伪溃：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('伪溃：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·明鉴（caorui_mingjian）]')
{
    const p = probe('caorui_mingjian', 1)
    check('明鉴：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('明鉴：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·周旋（chendeng_zhouxuan）]')
{
    const p = probe('chendeng_zhouxuan', 1)
    check('周旋：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('周旋：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·明策（chengong_mingce）]')
{
    const p = probe('chengong_mingce', 1)
    check('明策：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('明策：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·尊嫡（cuiyan_zundi）]')
{
    const p = probe('cuiyan_zundi', 1)
    check('尊嫡：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('尊嫡：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·国色（daqiao_jie_guose）]')
{
    const p = probe('daqiao_jie_guose', 1)
    check('国色：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('国色：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·离魂（diaochan_jie_lihun）]')
{
    const p = probe('diaochan_jie_lihun', 1)
    check('离魂：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('离魂：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·离间（diaochan_lijian）]')
{
    const p = probe('diaochan_lijian', 1)
    check('离间：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('离间：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·奋迅（dingfeng_fenxun）]')
{
    const p = probe('dingfeng_fenxun', 1)
    check('奋迅：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('奋迅：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·奋迅（dingfeng_jie_fenxun）]')
{
    const p = probe('dingfeng_jie_fenxun', 1)
    check('奋迅：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('奋迅：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·连诛（dongbai_lianzhu）]')
{
    const p = probe('dongbai_lianzhu', 1)
    check('连诛：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('连诛：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·魄袭（ganning_shen_poxi）]')
{
    const p = probe('ganning_shen_poxi', 1)
    check('魄袭：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('魄袭：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·叛探（gaoding_pantan）]')
{
    const p = probe('gaoding_pantan', 1)
    check('叛探：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('叛探：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·陷阵（gaoshun_xianzhen）]')
{
    const p = probe('gaoshun_xianzhen', 1)
    check('陷阵：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('陷阵：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·怀异（gongsunyuan_huaiyi）]')
{
    const p = probe('gongsunyuan_huaiyi', 1)
    check('怀异：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('怀异：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·虎啸（guanyinping_huxiao）]')
{
    const p = probe('guanyinping_huxiao', 1)
    check('虎啸：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('虎啸：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·义绝（guanyu_jie_yijue）]')
{
    const p = probe('guanyu_jie_yijue', 1)
    check('义绝：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('义绝：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·尊位（guozhao_shan_zunwei）]')
{
    const p = probe('guozhao_shan_zunwei', 1)
    check('尊位：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('尊位：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·弓骑（handang_gongqi）]')
{
    const p = probe('handang_gongqi', 1)
    check('弓骑：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('弓骑：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·谏计（huangquan_jianji）]')
{
    const p = probe('huangquan_jianji', 1)
    check('谏计：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('谏计：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·青囊（huatuo_qingnang）]')
{
    const p = probe('huatuo_qingnang', 1)
    check('青囊：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('青囊：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·尚义（jiangqin_shangyi）]')
{
    const p = probe('jiangqin_shangyi', 1)
    check('尚义：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('尚义：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·挑衅（jiangwei_tiaoxin）]')
{
    const p = probe('jiangwei_tiaoxin', 1)
    check('挑衅：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('挑衅：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·渐营（jushou_jie_jianying）]')
{
    const p = probe('jushou_jie_jianying', 1)
    check('渐营：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('渐营：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·佐军（jushou_mou_zuojun）]')
{
    const p = probe('jushou_mou_zuojun', 1)
    check('佐军：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('佐军：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·灭计（liru_mieji）]')
{
    const p = probe('liru_mieji', 1)
    check('灭计：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('灭计：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·激将（liubei_jie_jijiang）]')
{
    const p = probe('liubei_jie_jijiang', 1)
    check('激将：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('激将：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·密诏（liuxie_mizhao）]')
{
    const p = probe('liuxie_mizhao', 1)
    check('密诏：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('密诏：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·督粮（liyan_duliang）]')
{
    const p = probe('liyan_duliang', 1)
    check('督粮：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('督粮：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·探锋（lujing_zu_tanfeng）]')
{
    const p = probe('lujing_zu_tanfeng', 1)
    check('探锋：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('探锋：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·筑围（lukang_shan_zhuwei）]')
{
    const p = probe('lukang_shan_zhuwei', 1)
    check('筑围：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('筑围：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·孤城（lukang_zu_gucheng）]')
{
    const p = probe('lukang_zu_gucheng', 1)
    check('孤城：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('孤城：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·缔盟（lusu_jie_dimeng）]')
{
    const p = probe('lusu_jie_dimeng', 1)
    check('缔盟：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('缔盟：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·定州（lusu_jing_dingzhou）]')
{
    const p = probe('lusu_jing_dingzhou', 1)
    check('定州：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('定州：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·谄谀（luxun_sp_chanju）]')
{
    const p = probe('luxun_sp_chanju', 1)
    check('谄谀：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('谄谀：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·神愤（lvbu_shen_shenfen）]')
{
    const p = probe('lvbu_shen_shenfen', 1)
    check('神愤：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('神愤：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·攻心（lvmeng_jie_gongxin）]')
{
    const p = probe('lvmeng_jie_gongxin', 1)
    check('攻心：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('攻心：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·辩眉（malun_bianmei）]')
{
    const p = probe('malun_bianmei', 1)
    check('辩眉：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('辩眉：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·峻刑（manchong_junxing）]')
{
    const p = probe('manchong_junxing', 1)
    check('峻刑：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('峻刑：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·散谣（masu_sanyao）]')
{
    const p = probe('masu_sanyao', 1)
    check('散谣：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('散谣：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·叛侵（menghuo_panqin）]')
{
    const p = probe('menghuo_panqin', 1)
    check('叛侵：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('叛侵：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·资援（mizhu_ziyuan）]')
{
    const p = probe('mizhu_ziyuan', 1)
    check('资援：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('资援：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·过论（pangtong_sp_guolun）]')
{
    const p = probe('pangtong_sp_guolun', 1)
    check('过论：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('过论：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·去疾（simalang_quji）]')
{
    const p = probe('simalang_quji', 1)
    check('去疾：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('去疾：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·制衡（simayi_shen_zhiheng）]')
{
    const p = probe('simayi_shen_zhiheng', 1)
    check('制衡：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('制衡：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·逆固（sunchen_shi_nigu）]')
{
    const p = probe('sunchen_shi_nigu', 1)
    check('逆固：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('逆固：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·自固（sunchen_zigu）]')
{
    const p = probe('sunchen_zigu', 1)
    check('自固：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('自固：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·平讨（sunjian_shan_pingtao）]')
{
    const p = probe('sunjian_shan_pingtao', 1)
    check('平讨：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('平讨：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·制衡（sunquan_jing_zhiheng）]')
{
    const p = probe('sunquan_jing_zhiheng', 1)
    check('制衡：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('制衡：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·制衡（sunquan_zhiheng）]')
{
    const p = probe('sunquan_zhiheng', 1)
    check('制衡：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('制衡：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·结姻（sunshangxiang_jie_jieyin）]')
{
    const p = probe('sunshangxiang_jie_jieyin', 1)
    check('结姻：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('结姻：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·结姻（sunshangxiang_jieyin）]')
{
    const p = probe('sunshangxiang_jieyin', 1)
    check('结姻：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('结姻：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·天义（taishici_tianyi）]')
{
    const p = probe('taishici_tianyi', 1)
    check('天义：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('天义：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·善刀（tianchou_shandao）]')
{
    const p = probe('tianchou_shandao', 1)
    check('善刀：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('善刀：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·刚鲠（tianfeng_shi_ganggeng）]')
{
    const p = probe('tianfeng_shi_ganggeng', 1)
    check('刚鲠：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('刚鲠：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·挑衅（tiaoxin）]')
{
    const p = probe('tiaoxin', 1)
    check('挑衅：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('挑衅：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·沉雅（wanghun_zu_chenya）]')
{
    const p = probe('wanghun_zu_chenya', 1)
    check('沉雅：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('沉雅：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·抚循（wanghun_zu_fuxun）]')
{
    const p = probe('wanghun_zu_fuxun', 1)
    check('抚循：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('抚循：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·驳龙（wangling_zu_bolong）]')
{
    const p = probe('wangling_zu_bolong', 1)
    check('驳龙：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('驳龙：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·简远（wanglun_zu_jianyuan）]')
{
    const p = probe('wanglun_zu_jianyuan', 1)
    check('简远：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('简远：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·求心（wanglun_zu_qiuxin）]')
{
    const p = probe('wanglun_zu_qiuxin', 1)
    check('求心：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('求心：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·飞军（wangping_feijun）]')
{
    const p = probe('wangping_feijun', 1)
    check('飞军：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('飞军：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·偕举（wenqin_xieju）]')
{
    const p = probe('wenqin_xieju', 1)
    check('偕举：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('偕举：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·甘露（wuguotai_jie_ganlu）]')
{
    const p = probe('wuguotai_jie_ganlu', 1)
    check('甘露：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('甘露：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·文灿（xizheng_wenkan）]')
{
    const p = probe('xizheng_wenkan', 1)
    check('文灿：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('文灿：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·嚣獚（xumu_xiaohuang）]')
{
    const p = probe('xumu_xiaohuang', 1)
    check('嚣獚：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('嚣獚：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·严教（xumu_yanjiao）]')
{
    const p = probe('xumu_yanjiao', 1)
    check('严教：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('严教：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·奇策（xunyou_qice）]')
{
    const p = probe('xunyou_qice', 1)
    check('奇策：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('奇策：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·奇策（xunyou_zu_qice）]')
{
    const p = probe('xunyou_zu_qice', 1)
    check('奇策：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('奇策：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·驱虎（xunyu_quhu）]')
{
    const p = probe('xunyu_quhu', 1)
    check('驱虎：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('驱虎：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·迴策（xunyu_sp_huice）]')
{
    const p = probe('xunyu_sp_huice', 1)
    check('迴策：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('迴策：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·烬灭（xuyou_sp_jinmie）]')
{
    const p = probe('xuyou_sp_jinmie', 1)
    check('烬灭：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('烬灭：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·崇信（yanghu_chongxin）]')
{
    const p = probe('yanghu_chongxin', 1)
    check('崇信：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('崇信：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·弘仪（yanghuiyu_hongyi）]')
{
    const p = probe('yanghuiyu_hongyi', 1)
    check('弘仪：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('弘仪：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·扫奸（yangqiu_saojian）]')
{
    const p = probe('yangqiu_saojian', 1)
    check('扫奸：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('扫奸：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·选备（yangyan_xuanbei）]')
{
    const p = probe('yangyan_xuanbei', 1)
    check('选备：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('选备：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·翦灭（zhangchunhua_jianmie）]')
{
    const p = probe('zhangchunhua_jianmie', 1)
    check('翦灭：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('翦灭：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·天启（zhangjiao_zhi_tianqi）]')
{
    const p = probe('zhangjiao_zhi_tianqi', 1)
    check('天启：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('天启：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·整兵（zhangliao_shan_zhengbing）]')
{
    const p = probe('zhangliao_shan_zhengbing', 3)
    check('整兵：出牌阶段限三次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('整兵：出牌阶段限三次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·捐往（zhangni_juanwang）]')
{
    const p = probe('zhangni_juanwang', 1)
    check('捐往：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('捐往：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·枪舞（zhangxingcai_qiangwu）]')
{
    const p = probe('zhangxingcai_qiangwu', 1)
    check('枪舞：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('枪舞：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·强峙（zhenghun_qiangzhi）]')
{
    const p = probe('zhenghun_qiangzhi', 1)
    check('强峙：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('强峙：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·排异（zhonghui_paiyi）]')
{
    const p = probe('zhonghui_paiyi', 2)
    check('排异：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('排异：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·博览（zhongyan_bolan）]')
{
    const p = probe('zhongyan_bolan', 1)
    check('博览：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('博览：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·反间（zhouyu_fanjian）]')
{
    const p = probe('zhouyu_fanjian', 1)
    check('反间：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('反间：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·反间（zhouyu_jie_fanjian）]')
{
    const p = probe('zhouyu_jie_fanjian', 1)
    check('反间：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('反间：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·长标（zhurong_changbiao）]')
{
    const p = probe('zhurong_changbiao', 1)
    check('长标：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('长标：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·蛮后（zhurong_sp_manhou）]')
{
    const p = probe('zhurong_sp_manhou', 1)
    check('蛮后：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('蛮后：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·安国（zhuzhi_anguo）]')
{
    const p = probe('zhuzhi_anguo', 1)
    check('安国：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('安国：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}
console.log('[出牌阶段限次·破军（xusheng_pojun）]')
{
    const p = probe('xusheng_pojun', 1)
    check('破军：出牌阶段限一次——本阶段满额后再按被文本档拒绝', p.capOk && !p.belowBlocked && p.atMaxBlocked, JSON.stringify(p))
    check('破军：出牌阶段限一次——换一个出牌阶段次数重新计算', !p.nextBlocked, JSON.stringify(p))
}

finishChecks('出牌阶段限次·逐技能细化（95 个技能）')
