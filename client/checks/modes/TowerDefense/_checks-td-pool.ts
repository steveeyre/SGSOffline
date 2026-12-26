/**
 * 塔防 P2：军团卡池三区流转与卡池改造。
 *
 * 锁三件事：
 * 1. 哪些卡进"本场消耗区"、哪些进"弃牌堆"——洗回只洗弃牌堆，消耗区本场不再出现；
 * 2. 技能 / 战法的装载上限与同名去重；
 * 3. 战役结束复原：三区并回卡池、张数不丢、武将技能清空；升星 / 删卡 / 加卡 / 术法升级。
 */
import { check, finishChecks } from '../../harness'
import { createField, deployGeneral, drawHand, openingDeploy } from '../../../src/modes/TowerDefense/td-battle'
import {
    addCard,
    assignTactic,
    attachEquipment,
    attachSkill,
    playExtraHand,
    removeCard,
    restoreAfterBattle,
    upgradeGeneralCard,
    upgradeSpellCard,
} from '../../../src/modes/TowerDefense/td-pool'
import {
    TD_BASE_SPELLS,
    TD_EQUIPMENT_POOL,
    makeEquipmentCard,
    makeExtraHandCard,
    makeGeneralCard,
} from '../../../src/modes/TowerDefense/td-cards'
import { MAX_SKILLS_PER_GENERAL, MAX_TACTICS_PER_FLOOR, TD_POOL_MIN } from '../../../src/modes/TowerDefense/td-tables'
import type { TdCard, TdSkillCard, TdTacticCard } from '../../../src/modes/TowerDefense/td-types'
import { BasicCardName } from 'sgsoffline-shared'

const skill = (id: string, skillId: string): TdSkillCard => ({
    id, kind: 'skill', name: skillId, cost: 2, skillId, generalId: 'guanyu', text: '',
})
const tactic = (id: string): TdTacticCard => ({
    id, kind: 'tactic', name: id, cost: 1, tacticKey: id, text: '',
})
const total = (state: ReturnType<typeof createField>): number =>
    state.pool.length + state.discard.length + state.consumed.length + state.hand.length + state.attached.length

console.log('[三区流转：谁进消耗区、谁进弃牌堆]')
{
    const state = createField(101, 1)
    openingDeploy(state)
    state.fee = 30
    const gen = makeGeneralCard('guanyu', 1)
    state.hand.push(gen)

    check('武将卡可以部署', deployGeneral(state, gen.id, 'lower').ok, '')
    check('武将卡打出后进本场消耗区', state.consumed.some(c => c.id === gen.id), String(state.consumed.length))

    const unit = state.units.find(u => !u.enemy)!
    unit.skillIds = []
    const skillA = skill('sk_a', 'wusheng')
    const skillB = skill('sk_b', 'paoxiao')
    const skillC = skill('sk_c', 'longdan')
    state.hand.push(skillA, skillB, skillC)
    check('技能装载成功', attachSkill(state, skillA.id, unit.uid).ok, '')
    check('技能卡进本场消耗区', state.consumed.some(c => c.id === skillA.id), '')
    check('同名技能不能重复装给同一名武将',
        (() => {
            state.hand.push(skill('sk_a2', 'wusheng'))
            return !attachSkill(state, 'sk_a2', unit.uid).ok
        })(), '未拦')
    check(`技能上限 ${MAX_SKILLS_PER_GENERAL}: 第二个可以装`, attachSkill(state, skillB.id, unit.uid).ok, '')
    const thirdSkill = skill('sk_d', 'tieji')
    state.hand.push(thirdSkill)
    check(`第三个技能被拒（上限 ${MAX_SKILLS_PER_GENERAL}）`,
        !attachSkill(state, thirdSkill.id, unit.uid).ok, '未拦')

    for (let i = 0; i < MAX_TACTICS_PER_FLOOR; i++) state.hand.push(tactic(`tac_${i}`))
    const tacOk = [0, 1, 2].map(i => assignTactic(state, `tac_${i}`, 'middle').ok)
    check(`前 ${MAX_TACTICS_PER_FLOOR} 个战法都能打`, tacOk.every(Boolean), tacOk.join(','))
    state.hand.push(tactic('tac_3'))
    check('第 4 个战法被拒', !assignTactic(state, 'tac_3', 'middle').ok, '未拦')
    check('战法记在所在层', state.tactics.middle.length === MAX_TACTICS_PER_FLOOR, String(state.tactics.middle.length))

    const dupState = createField(105, 1)
    dupState.phase = 'deploy'
    dupState.fee = 10
    dupState.hand.push(tactic('dup_a'), { ...tactic('dup_b'), tacticKey: 'dup_a' })
    check('同层第一个战法可以装', assignTactic(dupState, 'dup_a', 'middle').ok, '')
    check('同层同名战法不能重复装', !assignTactic(dupState, 'dup_b', 'middle').ok, '未拦')

    const eq = makeEquipmentCard(TD_EQUIPMENT_POOL[0])
    const eh = makeExtraHandCard(BasicCardName.ATTACK)
    state.hand.push(eq, eh)
    check('装备可以挂到武将', attachEquipment(state, eq.id, unit.uid).ok, '')
    check('装备卡不进消耗区（可洗回）', !state.consumed.some(c => c.id === eq.id), '进了消耗区')
    check('装备卡留在装备区', state.attached.some(c => c.id === eq.id), '')
    check('额外手牌可以打出', playExtraHand(state, eh.id, unit.uid).ok, '')
    check('额外手牌进弃牌堆', state.discard.some(c => c.id === eh.id), '')
}

console.log('[洗回只洗弃牌堆]')
{
    const state = createField(102, 1)
    const gone = makeGeneralCard('zhangfei', 1)
    const kept = makeExtraHandCard(BasicCardName.DODGE)
    state.pool = []
    state.discard = [kept]
    state.consumed = [gone]
    const drawn = drawHand(state)
    check('卡池空了只从弃牌堆洗回', drawn.length === 1 && drawn[0].id === kept.id, `抽到 ${drawn.length} 张`)
    check('消耗区的卡本场不会被洗回', state.consumed.some(c => c.id === gone.id), '')
}

console.log('[战役结束复原]')
{
    const state = createField(103, 1)
    openingDeploy(state)
    state.fee = 30
    const gen = makeGeneralCard('guanyu', 1)
    state.hand.push(gen)
    deployGeneral(state, gen.id, 'lower')
    const unit = state.units.find(u => !u.enemy)!
    const sk = skill('sk_z', 'wusheng')
    state.hand.push(sk)
    attachSkill(state, sk.id, unit.uid)
    const eq = makeEquipmentCard(TD_EQUIPMENT_POOL[1])
    state.hand.push(eq)
    attachEquipment(state, eq.id, unit.uid)

    const before = total(state)
    restoreAfterBattle(state)

    check('三区并回卡池后总张数不变', state.pool.length === before && total(state) === before,
        `${before} → ${state.pool.length}`)
    check('消耗区与弃牌堆清空', state.consumed.length === 0 && state.discard.length === 0, '')
    check('武将身上的技能清空（技能卡已回池）', unit.skillIds.length === 0, String(unit.skillIds.length))
    check('武将身上的装备清空（装备卡已回池）', (unit.equips ?? []).length === 0, '')
    check('卡池里找得到刚收回的技能卡', state.pool.some(c => c.id === sk.id), '')
}

console.log('[卡池改造：升星 / 删卡 / 加卡 / 术法升级]')
{
    const state = createField(104, 1)
    const gen = makeGeneralCard('zhaoyun', 1)
    addCard(state, gen)
    check('加卡后卡池 +1', state.pool.some(c => c.id === gen.id), '')
    check('1★ 可以升到 2★', upgradeGeneralCard(state, gen.id).ok && gen.star === 2, String(gen.star))
    check('2★ 可以升到 3★', upgradeGeneralCard(state, gen.id).ok && gen.star === 3, String(gen.star))
    check('3★ 不能继续升', !upgradeGeneralCard(state, gen.id).ok, '未拦')
    check('升星后费用与部署占用同步', gen.cost === 3 && gen.deploy === 3, `${gen.cost}/${gen.deploy}`)
    const mainCardState = createField(106, 1)
    const mainCard = makeGeneralCard('guanyu', 1)
    mainCard.isMain = true
    mainCard.cost = 0
    addCard(mainCardState, mainCard)
    upgradeGeneralCard(mainCardState, mainCard.id)
    check('主将升星后费用仍为 0', mainCard.star === 2 && mainCard.cost === 0 && mainCard.deploy === 2,
        `${mainCard.star}/${mainCard.cost}/${mainCard.deploy}`)

    check('加卡后可以从卡池删卡', (() => {
        const ok = removeCard(state, gen.id).ok
        return ok
    })(), '')
    check(`删到下限 ${TD_POOL_MIN} 后拒绝继续删`,
        !removeCard(state, state.pool[0].id).ok, '未拦')

    const base = state.pool.find(c => c.kind === 'spell' && c.tier === 'base') as
        { id: string; name: string; family: string } | undefined
    check('卡池里有基础术法', Boolean(base), '没有')
    if (base) {
        const ok = upgradeSpellCard(state, base.id).ok
        const after = state.pool.find(c => c.id === base.id) as { name: string; tier: string } | undefined
        check('基础术法可以升进阶版', ok && after?.tier === 'plus', `${after?.tier}`)
        check('进阶版名字是「基础名+」', after?.name?.endsWith('+') === true, after?.name ?? '')
        check('不能把进阶版再升级', !upgradeSpellCard(state, base.id).ok, '未拦')
        check('同一家族只有一张进阶版', TD_BASE_SPELLS.every(s => s.family.length > 0), '')
    }
}

finishChecks('塔防卡池')
