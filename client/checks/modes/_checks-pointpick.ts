import { Faction, GamePhase } from 'sgsoffline-shared'
import { CLASSIC_POOL_IDS, GENERALS } from '../../src/engine/generals'
import { oddityCatalog } from '../../src/engine/oddity'
import { aiPairDraft, getPairGeneralPool, getPairPointPickPool } from '../../src/modes/HappyPair/pair-draft'
import { createPairMatch, pairPickGeneral, pairPointPick, setupPairPlay } from '../../src/modes/HappyPair/pair-match'
import { aiLandlordDraft, getLandlordPointPickPool } from '../../src/modes/FightTheLandlord/landlord-draft'
import { createLandlordMatch, landlordPointPick, setupLandlordPlay } from '../../src/modes/FightTheLandlord/landlord-match'
import { assert, finishChecks } from '../harness'

console.log('[点将：候选池]')
const orderIds = GENERALS.map((g) => g.id)
const pairPool = getPairPointPickPool()
const expectedIds = orderIds.filter((id) => getPairGeneralPool().some((g) => g.id === id))
assert(pairPool.map((g) => g.id).join(',') === expectedIds.join(','),
    '欢乐成双点将池按 generals.ts 的 GENERALS 定义顺序排列')
assert(pairPool.length === getPairGeneralPool().length, `点将池覆盖模式全池（${pairPool.length} 名）`)
assert(new Set(pairPool.map((g) => g.id)).size === pairPool.length, '点将池无重复')
assert(pairPool.some((g) => g.id === 'wenpin_jing') && pairPool.some((g) => g.id === 'zhugejin_jie'),
    '点将池包含文聘-竞、诸葛瑾')

const landlordPool = getLandlordPointPickPool()
assert(landlordPool.map((g) => g.id).join(',') === orderIds
    .filter((id) => landlordPool.some((g) => g.id === id)).join(','),
    '斗地点将池按 GENERALS 定义顺序排列')
assert(landlordPool.length === pairPool.length, '两种模式点将池规模一致')

console.log('[点将：欢乐成双]')
const st = createPairMatch(Faction.COOL, 6101, false)
const sp = st.pairPick!
assert(sp.picked[1] === null && sp.picked[2] === null, '建局后 AI 尚未选将，玩家点将时可任选全池')
const outsider = pairPool.find((g) => !sp.pools[0].some((p) => p.id === g.id))!
assert(!!outsider, '存在本席位池外的武将')
assert('error' in pairPointPick(st, 0, 'caocao'), '点将池外的武将（经典池）被拒绝')
assert('error' in pairPickGeneral(st, 0, outsider.id), '普通选将仍受本席位池限制')
assert(!('error' in pairPointPick(st, 0, outsider.id)), '点将可以选出本席位池外的武将')
assert('error' in pairPointPick(st, 3, outsider.id), '两个席位也不能选同一名武将')

const rest = pairPool.find((g) => !sp.picked.includes(g.id))!
pairPointPick(st, 3, rest.id)
assert(sp.picked[1] === null && sp.picked[2] === null, '人类两席选完后 AI 仍未开始选')
aiPairDraft(st, () => setupPairPlay(st))
assert(st.phase === GamePhase.PLAYING, '人类选完后 AI 补齐并开局')
assert(st.generals[0].generalId === outsider.id, '开局 1 号位就是点将结果')
assert(new Set(st.generals.map((g) => g.generalId)).size === st.generals.length, '场上没有重复武将')

console.log('[点将：斗地主]')
const dd = createLandlordMatch('landlord', 6102, false)
const dp = dd.landlordPick!
assert(dp.picked[1] === null && dp.picked[2] === null, '斗地主建局后 AI 两农民尚未选将')
const dOutsider = landlordPool.find((g) => !dp.pools[0].some((p) => p.id === g.id))!
assert('error' in landlordPointPick(dd, 1, dOutsider.id), '人类不能替 AI 的农民席位点将')
assert(!('error' in landlordPointPick(dd, 0, dOutsider.id)), '地主点将池外武将成功')
aiLandlordDraft(dd, () => setupLandlordPlay(dd))
assert(dd.phase === GamePhase.PLAYING, '地主选完后 AI 补齐并开局')
assert(dd.generals[0].generalId === dOutsider.id, '地主武将就是点将结果')
assert(dd.generals[0].acquiredSkills.includes('doudizhu_feiyang'), '点将后仍正常授予地主专技')
assert(new Set(dd.generals.map((g) => g.generalId)).size === dd.generals.length, '斗地主场上没有重复武将')

console.log('[将池：欢乐成双 / 斗地主跟随大厅选择]')
const classicPair = createPairMatch(Faction.COOL, 6105, false, false, undefined, undefined, false, 'classic2013')
assert(classicPair.poolVersion === 'classic2013', '欢乐成双建局记录大厅选定的武将池')
assert(classicPair.pairPick!.pools.flat().every((g) => CLASSIC_POOL_IDS.includes(g.id)),
    '欢乐成双发池全部来自 2013 版')
assert(classicPair.pairPick!.pools.every((pool) => pool.length === 5), '换池后四个座位池仍各发 5 名')
assert(getPairPointPickPool('classic2013').every((g) => CLASSIC_POOL_IDS.includes(g.id)),
    '欢乐成双点将池跟随武将池')
assert('error' in pairPointPick(classicPair, 0, 'wenpin_jing'), '换池后点将拒绝池外武将（文聘-竞）')
const classicDdz = createLandlordMatch('landlord', 6106, false, false, undefined, undefined, false, 'classic2013')
assert(classicDdz.poolVersion === 'classic2013', '斗地主建局记录大厅选定的武将池')
assert(classicDdz.landlordPick!.pools.flat().every((g) => CLASSIC_POOL_IDS.includes(g.id)),
    '斗地主发池全部来自 2013 版')
assert(classicDdz.landlordPick!.pools.map((pool) => pool.length).join(',') === '6,5,5',
    '换池后地主 6 / 农民 5 / 农民 5 的分配不变')

console.log('[点将：奇技模式]')
const od = createPairMatch(Faction.COOL, 6103, false, true)
const op = od.pairPick!
const oOutsider = pairPool.find((g) => !op.pools[0].some((p) => p.id === g.id))!
const oSkill = op.oddities![0][0].skillId
assert('error' in pairPointPick(od, 0, oOutsider.id, 'not_a_skill'), '不存在的奇技会被拒绝')
const oRes = pairPointPick(od, 0, oOutsider.id, oSkill)
assert(!('error' in oRes), '奇技模式下点将可带奇技一并提交')
assert(op.picked[0] === oOutsider.id && op.oddityPicked![0] === oSkill, '点将武将和奇技同时落位')

console.log('[奇技：任选]')
const catalog = oddityCatalog()
const od2 = createPairMatch(Faction.COOL, 6104, false, true)
const op2 = od2.pairPick!
const outsideSkill = catalog.find((o) => !op2.oddities![0].some((c) => c.skillId === o.skillId))!
const p2General = pairPool.find((g) => !op2.pools[0].some((p) => p.id === g.id))!
const freeRes = pairPointPick(od2, 0, p2General.id, outsideSkill.skillId)
assert(!('error' in freeRes), '奇技可以任选，不限于 3 个候选')
assert(op2.oddityPicked![0] === outsideSkill.skillId, '任选的奇技正常落位')

finishChecks('点将检查')
