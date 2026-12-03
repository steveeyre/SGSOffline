/**
 * 乱斗池第十四批：审配（刚直 / 备战）。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_checks-brawl14.ts
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import {
    maybeShenpeiBeizhan, maybeShenpeiBeizhanTurnStart,
} from '../../src/engine/game-actions/shenpei-skills'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[审配：刚直 / 备战]')

const dodge = (id: string, value = 3) => card(id, BasicCardName.DODGE, CardSuit.HEART, value)
const deckOf = (n: number) => Array.from({ length: n }, (_, i) => dodge(`dk${i}`, (i % 9) + 1))

// ── ① 定义与入池
{
    const def = getGeneralById('shenpei')!
    check('审配 3 体力 / 群 / 男',
        def.maxHp === 3 && def.kingdom === 'qun' && def.gender === 'male',
        `${def.maxHp}/${def.kingdom}`)
    check('审配技能 = 刚直 + 备战',
        def.skills.map((s) => s.id).join(',') === 'shenpei_gangzhi,shenpei_beizhan',
        def.skills.map((s) => s.id))
    check('审配在乱斗池', BRAWL_POOL_IDS.includes('shenpei'), null)
}

// ── ② 刚直：与审配之间的伤害都视为失去体力（护甲不参与、不触发受伤类钩子）
{
    const s: any = build(['shenpei', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 901)
    s.pendingResponseQueue = []
    const sp = s.generals[3]
    const foe = s.generals[0]
    sp.hp = 3
    foe.hp = foe.maxHp
    foe.damageTakenThisTurn = 0
    dealDamage(s, sp, foe, 1)
    check('刚直：审配造成伤害 → 目标直接失去体力',
        foe.hp === foe.maxHp - 1 && (foe.damageTakenThisTurn ?? 0) === 0,
        `${foe.hp}/${foe.damageTakenThisTurn}`)
    sp.armorPoints = 2
    sp.hp = 3
    dealDamage(s, foe, sp, 1)
    check('刚直：受到伤害 → 直接失去体力，护甲不抵消',
        sp.hp === 2 && (sp.armorPoints ?? 0) === 2, `${sp.hp}/${sp.armorPoints}`)
}

// ── ③ 备战：失去1点体力 → 目标补至体力上限（至多5）→ 下回合手牌最多则受限制
{
    const s: any = build(['shenpei', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 902)
    s.pendingResponseQueue = []
    s.deck = deckOf(30)
    s.turnSerial = 21
    s.activeGeneralIndex = 3
    const spIdx = s.generals.findIndex((g: any) => g.generalId === 'shenpei')
    const sp = s.generals[spIdx]
    // 选一个「本回合结束后不会立刻开始自己回合」的目标，避免回合推进把备战标记消耗掉
    const allyIdx = s.generals.findIndex((g: any, i: number) => i > spIdx && g.generalId === 'sunquan')
    const ally = s.generals[allyIdx]
    sp.hp = 3
    ally.hand = []
    for (const g of s.generals) if (g !== ally && g !== sp) g.hand = [dodge('x1'), dodge('x2')]
    maybeShenpeiBeizhan(s, sp)
    check('备战：结束阶段排上询问', !!findPending(s, 'shenpei_beizhan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('备战：发动先失去1点体力', sp.hp === 2, sp.hp)
    check('备战：进入选目标', !!findPending(s, 'shenpei_beizhan_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: allyIdx } as any)
    check('备战：目标补至体力上限（体力上限 4，起手 0 张 → 摸 4）',
        ally.hand.length === Math.min(5, ally.maxHp), ally.hand.length)
    check('备战：目标被打上标记', ally.beizhanBy === spIdx, `${ally.beizhanBy}/${spIdx}`)
    maybeShenpeiBeizhanTurnStart(s, ally)
    check('备战：回合开始手牌最多 → 本回合只能指定自己',
        ally.useOnlySelfTurn === s.turnSerial && ally.beizhanBy === undefined,
        `${ally.useOnlySelfTurn}/${s.turnSerial}`)
}
{
    const s: any = build(['shenpei', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 903)
    s.pendingResponseQueue = []
    s.turnSerial = 22
    const ally = s.generals.find((g: any) => g.generalId === 'huatuo')
    ally.beizhanBy = s.generals.findIndex((g: any) => g.generalId === 'shenpei')
    ally.hand = [dodge('a1')]
    s.generals[0].hand = [dodge('b1'), dodge('b2'), dodge('b3')]
    for (const g of [s.generals[1], s.generals[2], s.generals[3], s.generals[5]]) g.hand = []
    maybeShenpeiBeizhanTurnStart(s, ally)
    check('备战：手牌不是全场最多则不受限制',
        ally.useOnlySelfTurn !== s.turnSerial && ally.beizhanBy === undefined,
        `${ally.useOnlySelfTurn}/${ally.beizhanBy}`)
}

finishChecks('审配检查')
