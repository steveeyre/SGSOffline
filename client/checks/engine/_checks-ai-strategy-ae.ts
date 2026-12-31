/**
 * AI 策略增强 AE：赈赡（界全琮）按换牌净收益选人。
 *
 * 旧口径：队友无条件优先、敌方纯兜底（只按手牌数最少挑）。新口径（作者拍板
 * 「若有收益，可以与敌人换牌」）：队友近中性即可选；敌方必须自己净赚过线
 * （ZHENSHAN_ENEMY_MIN_GAIN）且综合分压过最佳队友（ZHENSHAN_ENEMY_BEAT_MARGIN），
 * 否则回退队友；无收益返回 undefined。
 *
 * 归属源码：client/src/engine/ai-respond-helpers.ts（zhenshanSwapGain / pickZhenshanPartner）
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName } from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { pickZhenshanPartner, zhenshanSwapGain } from '../../src/engine/ai-respond-helpers'
import { buildMatch as mk, card, check, finishChecks } from '../harness'

// 夹具：0/1/2 冷方（AI 控制，队友），3/4/5 暖方（敌人）；self=0 界全琮。
const prep = (seed: number) => {
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['quancong', 'guanyu', 'zhangfei'], seed)
    s.turnSerial = 1
    s.generals.forEach((g) => { g.hp = g.maxHp; g.hand = [] })
    s.generals[0].zhenshanUseTurn = -1
    return s
}

const slash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.CLUB, 4)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 5)
const wine = (id: string) => card(id, BasicCardName.WINE, CardSuit.SPADE, 3)
const negate = (id: string) => card(id, TrickCardName.NEGATE, CardSuit.SPADE, 6, CardCategory.TRICK)

console.log('[策略增强 AE：赈赡按净收益选人]')

{
    // ① 有收益换敌人：自己 3 张酒（低价），3 号敌方持有桃 + 无懈（高价），净赚过线；
    //    队友只有普通杀，换了贴牌。应选敌方 3 号。
    const s = prep(9801)
    s.generals[0].hand = [wine('w1'), wine('w2'), wine('w3')]
    s.generals[1].hand = [slash('a1')]
    s.generals[2].hand = [slash('a2')]
    s.generals[3].hand = [peach('e1'), negate('e2')]
    s.generals[4].hand = [wine('e3')]
    check('赈赡：敌方牌质明显更高、净赚过线时选敌人（3 号）',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) === 3, pickZhenshanPartner(s, 0, AI_PLAYER_ID))
}

{
    // ② 无收益不换敌人：敌方只有两张酒（比自己的酒还便宜），净亏；队友也无可换 → undefined。
    const s = prep(9802)
    s.generals[0].hand = [wine('w1'), wine('w2'), wine('w3')]
    s.generals[3].hand = [wine('e1'), wine('e2')]
    check('赈赡：换敌人净亏时不选敌人（无候选返回 undefined）',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) === undefined, pickZhenshanPartner(s, 0, AI_PLAYER_ID))
}

{
    // ③ 队友优先且手牌更少：自己 2 张酒，1 号队友 1 张桃（近中性），敌方 1 张酒（净亏）。
    //    应选队友 1 号。
    const s = prep(9803)
    s.generals[0].hand = [wine('w1'), wine('w2')]
    s.generals[1].hand = [peach('a1')]
    s.generals[2].hand = [slash('a2')]
    s.generals[3].hand = [wine('e1')]
    check('赈赡：队友手牌更少且近中性时优先队友（1 号）',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) === 1, pickZhenshanPartner(s, 0, AI_PLAYER_ID))
}

{
    // ④ 既有过滤 / 次数限制回归守卫。
    const s = prep(9804)
    s.generals[0].hand = [wine('w1'), wine('w2'), wine('w3')]
    s.generals[1].hand = [peach('a1')]
    s.generals[3].hand = [peach('e1'), negate('e2')]

    // 4a 本回合已发动过赈赡（非邀名 freeSeat 豁免）→ 不选人。
    s.generals[0].zhenshanUseTurn = s.turnSerial
    check('赈赡：本回合已发动过时不选人',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) === undefined, pickZhenshanPartner(s, 0, AI_PLAYER_ID))

    // 4b 邀名 freeSeat 豁免：同一回合标记下仍可发动。
    s.generals[0].zhenshanFreeSeat = s.activeGeneralIndex
    check('赈赡：邀名 freeSeat 豁免本回合次数限制',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) !== undefined, pickZhenshanPartner(s, 0, AI_PLAYER_ID))
    s.generals[0].zhenshanFreeSeat = undefined

    // 4c 手牌数不少于自己的角色被滤掉：1 号队友 3 张牌（= 自己），3 号敌人 2 张；敌人净赚过线。
    s.generals[0].zhenshanUseTurn = -1
    s.generals[1].hand = [peach('a1'), slash('a2'), slash('a3')]
    check('赈赡：手牌数不少于自己的队友被滤掉（不选 1 号）',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) === 3, pickZhenshanPartner(s, 0, AI_PLAYER_ID))

    // 4d 阵亡目标被滤掉。
    s.generals[3].alive = false
    check('赈赡：阵亡角色不作为候选',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) === undefined, pickZhenshanPartner(s, 0, AI_PLAYER_ID))
}

{
    // 纯函数口径对账：拿到的牌价值 − 让出的牌价值（桃 100 − 两张酒 55×2 ≈ -10）。
    const s = prep(9805)
    s.generals[0].hand = [wine('w1'), wine('w2')]
    s.generals[1].hand = [peach('a1')]
    const gain = zhenshanSwapGain(s, 0, 1)
    check('赈赡：zhenshanSwapGain = 拿到的牌价值 − 让出的牌价值',
        Math.abs(gain - (100 - 110)) < 2, gain)
}

finishChecks('AI 策略增强 AE')
