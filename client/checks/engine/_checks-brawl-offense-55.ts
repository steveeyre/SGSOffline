/**
 * 第七十七批：鲍信【募讨】AI 自用杀路线与【毅谋】选项/给牌目标/牌堆属性杀。
 */
import { BasicCardName, CardSuit, CardCategory, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十七批：鲍信]')

function prep(aiIds: string[], humanIds: string[], seed: number, activeIndex = 0) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = activeIndex
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const fireSlash = (id: string) => card(id, BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)
const opt = (a: string) => ({ action: a, label: a });

// 毅谋选项 AI：队友受伤且手里有牌时选递牌+摸牌；自己受伤选补杀
{
    const s = prep(['baoxin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 137001)
    const self = s.generals[0] as any
    s.generals[1].hand = [peach('p1')]
    const allyChoice = pickSkillOption(s, self, AI_PLAYER_ID, 'baoxin_yimou',
        [opt('gainSlash'), opt('giveDraw'), opt('decline')], { baoxin_yimou_targetIndex: 1 })
    const selfChoice = pickSkillOption(s, self, AI_PLAYER_ID, 'baoxin_yimou',
        [opt('gainSlash'), opt('giveDraw'), opt('decline')], { baoxin_yimou_targetIndex: 0 })
    check('毅谋选项 AI：队友受伤且手牌非空选递牌+摸牌', allyChoice === 'giveDraw', allyChoice)
    check('毅谋选项 AI：自己受伤选从牌堆获得一张杀', selfChoice === 'gainSlash', selfChoice)
}
// 毅谋选项 AI：敌人受伤时，有其他敌人可接牌不发动；只剩该敌人时用递牌逼其交给我方
{
    const s = prep(['baoxin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 137002)
    const self = s.generals[0] as any
    s.generals[3].hand = [peach('e1')]
    const enemyChoice = pickSkillOption(s, self, AI_PLAYER_ID, 'baoxin_yimou',
        [opt('gainSlash'), opt('giveDraw'), opt('decline')], { baoxin_yimou_targetIndex: 3 })
    check('毅谋选项 AI：敌人受伤且还有其他敌人时放弃（不白送牌）', enemyChoice === 'decline', enemyChoice)

    const s2 = prep(['baoxin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 137003)
    const self2 = s2.generals[0] as any
    s2.generals[4].alive = false
    s2.generals[5].alive = false
    s2.generals[3].hand = [peach('e2')]
    const forcedChoice = pickSkillOption(s2, self2, AI_PLAYER_ID, 'baoxin_yimou',
        [opt('gainSlash'), opt('giveDraw'), opt('decline')], { baoxin_yimou_targetIndex: 3 })
    check('毅谋选项 AI：只剩该敌人时选递牌，迫使其把牌交给我方', forcedChoice === 'giveDraw', forcedChoice)
}
// 毅谋给牌目标 AI：只给友方，优先手牌少的友方；不把牌送给敌人
{
    const s = prep(['baoxin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 137004)
    s.generals[0].hand = [peach('a1'), peach('a2')]
    s.generals[2].hand = []
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'baoxin_yimou_give', candidateIndices: [0, 2, 3], baoxin_yimou_fromIndex: 1 } as any,
        0, p)
    check('毅谋给牌目标 AI：选缺牌友方而不是手牌更多的友方/敌人', p.targetIndex === 2, p)
}
// 毅谋结算：牌堆只有火杀/雷杀时也能获得【杀】（不限于普通杀）
{
    const s = prep(['baoxin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 137005)
    s.deck = [fireSlash('fs1'), peach('d1')]
    s.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM as any,
        targetGeneralIndex: 0,
        context: { skillId: 'baoxin_yimou', baoxin_yimou_targetIndex: 0 },
    })
    handleRespond(s, AI_PLAYER_ID, { action: 'gainSlash' })
    check('毅谋结算：牌堆顶是火杀时也能从牌堆获得一张杀',
        s.generals[0].hand.some((c: any) => c.id === 'fs1'),
        s.generals[0].hand.map((c: any) => c.id))
}
// 募讨 AI：自己仅 1 张杀且下家是敌人时，对自己发动稳定打下家敌人
{
    const s = prep(['liubei', 'sunquan', 'baoxin'], ['caocao', 'zhenji', 'guojia'], 137006, 2)
    const active = s.generals[2]
    const nextFoe = s.generals[3]
    active.hand = [atk('s1')]
    const beforeHp = nextFoe.hp
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const tt = opts.find((o: any) => String(o.key ?? '').includes('baoxin_taotao'))
    const ran = tt ? runPlayOption(s, AI_PLAYER_ID, tt.id) : false
    check('募讨 AI：自己 1 杀且下家是敌人时对自己发动，稳定伤到下家敌人',
        ran && nextFoe.hp === beforeHp - 1,
        { ran, hp: nextFoe.hp, beforeHp, offered: !!tt })
}
// 募讨 AI：自己 1 杀但下家是队友时不自用（不把伤害打给队友）
{
    const s = prep(['baoxin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 137007)
    s.generals[0].hand = [atk('s1')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const tt = opts.find((o: any) => String(o.key ?? '').includes('baoxin_taotao'))
    check('募讨 AI：自己 1 杀但下家是队友时不盲目自用', !tt, !!tt)
}
// 募讨 AI：敌方多杀且最后一名为队友时仍优先点敌方（保留原有控传路线）
{
    const s = prep(['baoxin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 137008)
    s.generals[0].hand = [atk('s1')]
    s.generals[3].hand = [atk('e1'), atk('e2'), atk('e3'), atk('e4')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const tt = opts.find((o: any) => String(o.key ?? '').includes('baoxin_taotao'))
    const ran = tt ? runPlayOption(s, AI_PLAYER_ID, tt.id) : false
    check('募讨 AI：敌人多杀且最后落在队友时点该敌人',
        !!tt && ran && s.generals[3].hand.length === 0,
        { offered: !!tt, ran, enemy3Hand: s.generals[3].hand.length })
}

finishChecks('brawl-offense-55')