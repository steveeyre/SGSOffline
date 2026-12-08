/**
 * 塔防 ①：开局三次"随机 3 主将选 1"与主将加成。
 *
 * 锁：候选三次不重复、选满 3 次才结束、主将费用 0 / 体力上限 +1 / 每轮必定在手牌。
 */
import { check, finishChecks } from '../../harness'
import { createTdRun, beginDraft, draftCandidates, draftFinished, pickDraftGeneral } from '../../../src/modes/TowerDefense/td-run'
import type { TdGeneralCard } from '../../../src/modes/TowerDefense/td-types'
import { createField, deployGeneral, drawHand, deployPhase } from '../../../src/modes/TowerDefense/td-battle'
import { getGeneralById } from '../../../src/engine/generals'

console.log('[三次三选一]')
{
    const run = createTdRun(5100, 0)
    const draft = beginDraft(run)
    check('开局有三次候选', draft.rounds.length === 3, String(draft.rounds.length))
    check('每次候选 3 名', draft.rounds.every(r => r.length === 3), '')
    const all = draft.rounds.flat()
    check('候选跨轮不重复', new Set(all).size === 9, String(new Set(all).size))
    check('选将前卡池里没有武将', !run.pool.some(c => c.kind === 'general'), '')
    check('开局未完成三选一时不能进地图', !draftFinished(run), '')

    check('不在候选里的武将选不了', !pickDraftGeneral(run, '__not_a_general__').ok, '')
    const first = draftCandidates(run)[0]
    const pick1 = pickDraftGeneral(run, first)
    check('第 1 次选定即主将', pick1.ok && pick1.main === true, String(pick1.main))
    check('主将费用 0', (() => {
        const card = run.pool.find(c => c.kind === 'general' && c.isMain)
        return card?.cost === 0
    })(), '')
    check('选完 1 次后还剩 2 次', draftCandidates(run).length === 3 && !draftFinished(run), '')

    pickDraftGeneral(run, draftCandidates(run)[1])
    pickDraftGeneral(run, draftCandidates(run)[1])
    check('选满 3 次后结束', draftFinished(run) && run.draft!.done, '')
    check('卡池补齐到 8 张（3 武将 + 5 非武将）', run.pool.length === 8, String(run.pool.length))
    check('卡池里恰好 3 名武将、1 名主将',
        run.pool.filter(c => c.kind === 'general').length === 3
        && run.pool.filter(c => c.kind === 'general' && c.isMain).length === 1, '')
    check('选满后不能再选', !pickDraftGeneral(run, run.draft!.picks[0]).ok, '')
}

console.log('[主将加成：费用 0 / 体力上限 +1 / 必定在手牌]')
{
    const run = createTdRun(5101, 0)
    beginDraft(run)
    pickDraftGeneral(run, draftCandidates(run)[0])
    const mainCard = run.pool.find(c => c.kind === 'general' && c.isMain) as TdGeneralCard
    pickDraftGeneral(run, draftCandidates(run)[1])
    pickDraftGeneral(run, draftCandidates(run)[1])

    const field = createField(5101, 1, { pool: run.pool })
    field.phase = 'deploy'
    field.fee = 10
    const drawn = drawHand(field)
    check('抽牌阶段主将必定在手牌', drawn.some(c => c.id === mainCard.id), '')
    check('手牌仍是 5 张（换牌不丢牌）', field.hand.length === 5, String(field.hand.length))

    const before = field.fee
    const res = deployGeneral(field, mainCard.id, 'lower')
    const unit = field.units.find(u => !u.enemy)!
    check('主将可以部署', res.ok, res.error ?? '')
    check('主将部署不花费用', field.fee === before, `${before}→${field.fee}`)
    const baseHp = getGeneralById(mainCard.generalId)?.startingHp ?? getGeneralById(mainCard.generalId)?.maxHp ?? 4
    check(`主将体力上限 +1（${baseHp} → ${baseHp + 1}）`,
        unit.maxHp === baseHp + 1 && unit.hp === unit.maxHp, `${unit.hp}/${unit.maxHp}`)

    // 下一轮抽牌仍然抓得到主将
    field.consumed = field.consumed.filter(c => c.id !== mainCard.id)
    field.hand = []
    field.discard = [mainCard]
    const again = drawHand(field)
    check('主将从弃牌堆也会被抓回手牌', again.some(c => c.id === mainCard.id), '')
}

console.log('[非主将的普通武将不加成]')
{
    const run = createTdRun(5102, 0)
    beginDraft(run)
    pickDraftGeneral(run, draftCandidates(run)[0])
    const normalId = draftCandidates(run)[0]
    pickDraftGeneral(run, normalId)
    pickDraftGeneral(run, draftCandidates(run)[0])
    const normal = run.pool.find(c => c.kind === 'general' && !c.isMain)!

    const field = createField(5102, 1, { pool: run.pool })
    deployPhase(field)
    field.hand = [normal]
    field.fee = 10
    deployGeneral(field, normal.id, 'lower')
    const unit = field.units.find(u => !u.enemy)!
    check('普通武将体力不变', unit.maxHp === 4, String(unit.maxHp))
    check('普通武将照常花费用（1 星 = 1 费）', field.fee === 9, String(field.fee))
}

finishChecks('塔防开局选将')
