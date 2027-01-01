/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType, BasicCardName, TrickCardName, EquipSlot, EquipmentCardName, ResponseType, SkillType, SkillTrigger } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit, toClientView } from '../../src/engine/game-state'
import { GENERALS, getGeneralById, getSkillDefById, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleNegateRespond, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, triggerJiangjiChoose, syncCardState, kingdomOf, performSkillJudge, maybeHongyuan, triggerCongshi, triggerLipanTurnEnd } from '../../src/engine/game-actions'
import { currentPhaseKey, discardCardsOf, markCentralCard, huanggaiZhaxiangFreeCard } from '../../src/engine/game-actions/base'
import { maybeHuanggaiJieKurouStart } from '../../src/engine/game-actions/huanggai-skills'
import { maybeHuatuoJiePuji } from '../../src/engine/game-actions/huatuo-jie-skills'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { finishTurn, chooseActionUnit, handleYieldChoice, runTurnStart, enterDiscardPhaseOrSkip, judgeInterveneSkillName } from '../../src/engine/turn-manager'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { generalHasSkill, skillBlockedReason } from '../../src/engine/skill-state'
import { ACTIVE_SKILLS_FOR, panelSkillDefsOf } from '../../src/pages/game/skill-buttons'
import { BUTTON_PRIORITY, foldOrderOf, tagPriorityOf } from '../../src/pages/game/skill-fold'
import { aiAct } from '../../src/engine/local-ai'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[黄盖：将计 / ☆苦肉 / ☆诈降；界黄盖：苦肉 / 诈降]')
{
    // 将计：游戏开始时从 ☆苦肉 / ☆诈降 二选一
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 310)
    const hg = s.generals[3]
    triggerJiangjiChoose(s)
    const jjPrompt = findPending(s, 'huanggai_jiangji')
    const jjOpts = (pendingCtx(jjPrompt).options ?? []) as { action: string }[]
    check('将计：开局询问二选一', !!jjPrompt && pendingCtx(jjPrompt).mandatory === true
        && jjOpts.some(o => o.action === 'kurou') && jjOpts.some(o => o.action === 'zhaxiang'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhaxiang' } as any)
    check('将计：选择【诈降】后写入 acquiredSkills 并出现主动按钮',
        hg.acquiredSkills.includes('huanggai_jiangji_zhaxiang')
        && ACTIVE_SKILLS_FOR('huanggai').some(b => b.id === 'huanggai_jiangji_zhaxiang'),
        `${hg.acquiredSkills} / ${JSON.stringify(ACTIVE_SKILLS_FOR('huanggai'))}`)
    check('将计：结算后不再询问', !findPending(s, 'huanggai_jiangji'), queue(s))

    const sK = build(['huanggai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 311)
    const hgK = sK.generals[3]
    triggerJiangjiChoose(sK)
    handleRespond(sK, HUMAN_PLAYER_ID, { action: 'kurou' } as any)
    check('将计：选择【苦肉】后写入 acquiredSkills 并可发动',
        hgK.acquiredSkills.includes('huanggai_kurou'), `${hgK.acquiredSkills}`)
    hgK.hand = []
    sK.deck = Array.from({ length: 8 }, (_, i) => card('kd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseSkill(sK, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou', targetIndices: [], cardIds: [] } as any)
    check('☆苦肉：出牌阶段失去1体力摸2张', hgK.hand.length === 2 && hgK.hp === 3, `hand=${hgK.hand.length} hp=${hgK.hp}`)

    // ☆诈降：弃1牌失去1体力，摸3，获得本阶段红杀增益
    const sz = build(['huanggai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 312)
    const hgZ = sz.generals[3]
    hgZ.acquiredSkills.push('huanggai_jiangji_zhaxiang')
    hgZ.hand = [
        card('hz1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hz2', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ]
    sz.deck = Array.from({ length: 8 }, (_, i) => card('zd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const zxRes = handleUseSkill(sz, HUMAN_PLAYER_ID, { skillId: 'huanggai_jiangji_zhaxiang', targetIndices: [], cardIds: ['hz1'] } as any)
    check('☆诈降：弃1牌失去1体力并摸3张', !(zxRes as any)?.error
        && hgZ.hp === 3 && hgZ.hand.length === 4, (zxRes as any)?.error ?? `hand=${hgZ.hand.length} hp=${hgZ.hp}`)
    check('☆诈降：出牌阶段失去体力后获得红杀增益',
        (hgZ.extraSlashCount ?? 0) === 1 && !!hgZ.slashRedRangeTurn && !!hgZ.slashUnavoidableTurn)
    const zxAgain = handleUseSkill(sz, HUMAN_PLAYER_ID, { skillId: 'huanggai_jiangji_zhaxiang', targetIndices: [], cardIds: [hgZ.hand[0].id] } as any)
    check('☆诈降：出牌阶段限一次', !!zxAgain && 'error' in zxAgain, zxAgain)
    const redSlash = handleUseCard(sz, HUMAN_PLAYER_ID, { cardId: 'hz2', targetIndices: [0] } as any)
    check('☆诈降：红色【杀】无距离限制', !(redSlash && 'error' in redSlash), redSlash)
    const zdDodge = sz.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('☆诈降：红色【杀】不可被【闪】响应', pendingCtx(zdDodge).unavoidable === true, zdDodge?.context)

    // 界黄盖 苦肉：出牌阶段开始时交牌给其他角色并失去体力（桃/酒改为2点），每失去1点获得2护甲（上限5）
    const sj = build(['huanggai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 313)
    const hj = sj.generals[3]
    hj.hand = [
        card('hj1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hj2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const jTarget = sj.generals[0]
    const jHandBefore = jTarget.hand.length
    maybeHuanggaiJieKurouStart(sj, hj)
    check('界苦肉：出牌阶段开始询问', !!findPending(sj, 'huanggai_jie_kurou'), queue(sj))
    handleRespond(sj, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界苦肉：选择一名其他角色', !!findPending(sj, 'huanggai_jie_kurou_target'), queue(sj))
    handleRespond(sj, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('界苦肉：选择交出的牌', !!findPending(sj, 'huanggai_jie_kurou_give'), queue(sj))
    handleRespond(sj, HUMAN_PLAYER_ID, { cardIds: ['hj1'] } as any)
    check('界苦肉：交出牌后失去1体力并获得2护甲',
        hj.hp === 3 && hj.armorPoints === 2 && jTarget.hand.length === jHandBefore + 1
        && jTarget.hand.some(c => c.id === 'hj1'),
        `hp=${hj.hp} armor=${hj.armorPoints} target=${jTarget.hand.map(c => c.id)}`)

    const sj2 = build(['huanggai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 314)
    const hj2 = sj2.generals[3]
    hj2.hand = [card('hjp', BasicCardName.PEACH, CardSuit.HEART, 3)]
    hj2.armorPoints = 3
    maybeHuanggaiJieKurouStart(sj2, hj2)
    handleRespond(sj2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(sj2, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(sj2, HUMAN_PLAYER_ID, { cardIds: ['hjp'] } as any)
    check('界苦肉：交出【桃】失去2点体力并叠加护甲（上限5）',
        hj2.hp === 2 && hj2.armorPoints === 5,
        `hp=${hj2.hp} armor=${hj2.armorPoints}`)
    check('界黄盖：苦肉不再是主动按钮，作为被动标签显示一次',
        !ACTIVE_SKILLS_FOR('huanggai_jie').some(b => b.id === 'huanggai_jie_kurou')
        && panelSkillDefsOf({ generalId: 'huanggai_jie', acquiredSkills: [], lostSkills: [], equip: {} } as any)
            .filter(t => t.name === '苦肉').length === 1,
        JSON.stringify(ACTIVE_SKILLS_FOR('huanggai_jie')))

    // 界黄盖 诈降：摸牌阶段多摸 X 张（X=已损失体力值）
    const sj3 = build(['huanggai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 315)
    const hj3 = sj3.generals[3]
    hj3.hp = 2
    hj3.hand = []
    sj3.deck = Array.from({ length: 8 }, (_, i) => card('hzd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    sj3.pendingResponseQueue = []
    runDrawPhase(sj3, hj3, false, false)
    check('界诈降：摸牌阶段多摸X张（X=已损失体力值）', hj3.hand.length === 4, `hand=${hj3.hand.length}`)

    // 界黄盖 诈降：前 X 张牌无距离与次数限制且不能被响应
    const sj4 = build(['huanggai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 316)
    const hj4 = sj4.generals[3]
    hj4.hp = 3 // X=1
    hj4.hand = [
        card('hzs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hzs2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    sj4.pendingResponseQueue = []
    sj4.deck = [card('hzs-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
    check('界诈降：前X张牌判定生效', huanggaiZhaxiangFreeCard(sj4, hj4))
    const jFree1 = handleUseCard(sj4, HUMAN_PLAYER_ID, { cardId: 'hzs1', targetIndices: [1] } as any)
    check('界诈降：前X张牌对远位角色使用【杀】无距离限制',
        !(jFree1 && 'error' in jFree1), jFree1)
    const jDodge = sj4.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('界诈降：前X张牌不能被响应',
        !jDodge || pendingCtx(jDodge).unavoidable === true, JSON.stringify(jDodge?.context))
    check('界诈降：使用第一张牌后额度扣减',
        hj4.huanggaiZhaxiangUsed === 1 && !huanggaiZhaxiangFreeCard(sj4, hj4),
        `used=${hj4.huanggaiZhaxiangUsed}`)
}

console.log('[界将分家]')
{
    const deckOf = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => card(prefix + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    // 张辽：基础放弃全部摸牌，界版少摸等量
    const base = build(['zhangliao', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const zlBase = base.generals[3]
    zlBase.hand = []
    base.generals[0].hand = [card('tx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    base.deck = deckOf('txd', 4)
    base.pendingResponseQueue = [{ type: ResponseType.SKILL_TUXI_CHOOSE, targetGeneralIndex: 3, context: { remainingPicks: 2 } }]
    handleRespond(base, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(base, HUMAN_PLAYER_ID, {} as any)
    check('基础张辽突袭放弃全部摸牌', zlBase.hand.length === 1, `hand=${zlBase.hand.length}`)

    // 界张辽：旧「少摸牌换突袭」机制已改——摸牌阶段照常摸两张，
    // 结束时再询问「弃至多两张手牌，获得等量名其他角色各一张手牌」
    const jie = build(['zhangliao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 701)
    const zlJie = jie.generals[3]
    zlJie.hand = []
    jie.deck = deckOf('txe', 4)
    jie.generals[0].hand = [
        card('tx2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('tx3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    jie.generals[1].hand = [card('tx4', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    jie.activeGeneralIndex = 3
    jie.activePlayerFaction = Faction.WARM
    jie.turnPhase = TurnPhase.DRAW
    runDrawPhase(jie, zlJie, false, false)
    check('界张辽摸牌阶段照常摸两张', zlJie.hand.length === 2, `hand=${zlJie.hand.length}`)
    const tuxiAsk = findPending(jie, 'zhangliao_jie_tuxi')
    check('界张辽摸牌阶段结束时询问突袭',
        !!tuxiAsk && jie.pendingResponseQueue[0] === tuxiAsk, queue(jie))
    if (tuxiAsk) {
        handleRespond(jie, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pickAsk = jie.pendingResponseQueue[0]
        check('界张辽突袭进入弃牌选择（至多两张）',
            pickAsk?.type === ResponseType.SKILL_PICK_CARD
            && pendingCtx(pickAsk).count === 2, queue(jie))
        handleRespond(jie, HUMAN_PLAYER_ID, { cardIds: zlJie.hand.slice(0, 2).map(c => c.id) } as any)
        const chooseAsk = jie.pendingResponseQueue[0]
        check('界张辽突袭弃两张后可选两名角色',
            chooseAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
            && pendingCtx(chooseAsk).maxPicks === 2, queue(jie))
        handleRespond(jie, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
        check('界张辽突袭获得两名角色各一张手牌',
            zlJie.hand.length === 2 && jie.generals[0].hand.length === 1
            && jie.generals[1].hand.length === 0,
            `hand=${zlJie.hand.length} a=${jie.generals[0].hand.length}/${jie.generals[1].hand.length}`)
        check('界张辽突袭后进入出牌阶段', (jie.turnPhase as TurnPhase) === TurnPhase.ACTION, jie.turnPhase)
    }
}

{
    // 貂蝉闭月：基础摸1张，界貂蝉无手牌摸2张
    const base = build(['diaochan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    base.activeGeneralIndex = 3
    const dcBase = base.generals[3]
    dcBase.hand = []
    base.deck = Array.from({ length: 4 }, (_, i) => card('byd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    finishTurn(base)
    const byBase = findPending(base, 'diaochan_biyue')
    if (byBase) handleRespond(base, HUMAN_PLAYER_ID, { skillId: 'diaochan_biyue', action: 'confirm' } as any)
    check('基础貂蝉闭月摸1张', dcBase.hand.length === 1, `hand=${dcBase.hand.length} q=${queue(base)}`)

    const jie = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    jie.activeGeneralIndex = 3
    const dcJie = jie.generals[3]
    dcJie.hand = []
    jie.deck = Array.from({ length: 4 }, (_, i) => card('bye' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    finishTurn(jie)
    const byJie = findPending(jie, 'diaochan_biyue')
    if (byJie) handleRespond(jie, HUMAN_PLAYER_ID, { skillId: 'diaochan_biyue', action: 'confirm' } as any)
    check('界貂蝉无手牌时闭月摸2张', dcJie.hand.length === 2, `hand=${dcJie.hand.length}`)
}

{
    // 华佗：基础青囊，界华佗青囊（红色可重复）；界华佗已删除【除疠】
    const baseHuatuo = getGeneralById('huatuo')!
    const jieHuatuo = getGeneralById('huatuo_jie')!
    check('基础华佗拥有青囊', baseHuatuo.skills.some(s => s.id === 'huatuo_qingnang'))
    check('界华佗拥有青囊（可重复发动）',
        jieHuatuo.skills.some(s => s.id === 'huatuo_jie_qingnang')
        && jieHuatuo.skills.some(s => s.description.includes('再次发动')))
    check('界华佗不再拥有除疠', jieHuatuo.skills.length === 3
        && !jieHuatuo.skills.some(s => s.id === 'huatuo_chuli')
        && getSkillDefById('huatuo_chuli') === undefined)
    check('界华佗拥有普济', jieHuatuo.skills.some(s => s.id === 'huatuo_jie_puji'))
}

{
    // 杜预：破竹只由昭讨授予；三陈用完后按钮同步置灰（次数记在 sanchenUsed，不在 skillsUsedThisTurn）
    const s = build(['duyu', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'machao'], 999)
    const dy = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 90
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('scd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.generals[0].hand = Array.from({ length: 4 }, (_, i) => card('sch' + i, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    const pozhouButtons = ACTIVE_SKILLS_FOR('duyu').filter(x => x.id === 'duyu_pozhou')
    check('破竹未觉醒时不出按钮（只由昭讨授予）',
        pozhouButtons.length === 1 && pozhouButtons[0].requireAcquired === true,
        JSON.stringify(pozhouButtons))
    const scCtx = { turnSerial: s.turnSerial, roundNumber: 1, state: s, phaseKey: currentPhaseKey(s) }
    check('三陈未发动时可用', skillBlockedReason(dy, 'duyu_sanchen', scCtx) === undefined)
    const scRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_sanchen', targetIndices: [0] } as any)
    check('三陈发动成功并记账', !(scRes && 'error' in scRes) && dy.sanchenUsed === 1,
        `${JSON.stringify(scRes)} used=${dy.sanchenUsed}`)
    check('三陈用完后按钮置灰', !!skillBlockedReason(dy, 'duyu_sanchen', scCtx),
        String(skillBlockedReason(dy, 'duyu_sanchen', scCtx)))
}

{
    // 乱斗版技能实现：文聘改版、界孙坚、界姜维、界孙乾
    const wenpin = getGeneralById('wenpin')!
    const wenpinJing = getGeneralById('wenpin_jing')!
    check('文聘只有镇卫，文聘-竞为镇卫+守御（共用镇卫 id）',
        wenpin.name === '文聘' && wenpin.skills.length === 1
        && wenpin.skills[0].id === 'wenpin_zhenwei'
        && wenpin.skills[0].description.startsWith('锁定技，对方角色计算与其他己方角色的距离时，始终+1')
        && !wenpin.skills.some(s => s.id === 'wenpin_yushou')
        && wenpinJing.name === '文聘-竞'
        && wenpinJing.skills.filter(s => s.name === '镇卫').length === 1
        && wenpinJing.skills.some(s => s.id === 'wenpin_zhenwei')
        && getSkillDefById('wenpin_jing_zhenwei') === undefined
        && wenpinJing.skills.some(s => s.id === 'wenpin_yushou' && s.name === '守御'))
    check('经典/平衡/平衡扩展池用单镇卫的文聘，乱斗池用文聘-竞',
        [CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS]
            .every(pool => pool.includes('wenpin') && !pool.includes('wenpin_jing'))
        && BRAWL_POOL_IDS.includes('wenpin_jing') && !BRAWL_POOL_IDS.includes('wenpin'))

    const jiangweiJie = getGeneralById('jiangwei_jie')!
    check('界姜维拥有挑衅与志继',
        jiangweiJie.name === '界姜维' && jiangweiJie.maxHp === 4
        && jiangweiJie.skills.some(s => s.id === 'jiangwei_jie_tiaoxin')
        && jiangweiJie.skills.some(s => s.id === 'jiangwei_jie_zhiji'))

    const sunqianJie = getGeneralById('sunqian_jie')!
    check('界孙乾说盟改为无中生有/过河拆桥',
        sunqianJie.name === '界孙乾'
        && sunqianJie.skills.some(s => s.id === 'sunqian_jie_shuomeng' && s.description.includes('无中生有')))

    const sunjianJie = getGeneralById('sunjian_jie')!
    check('界孙坚体力上限5、起始体力4，英魂不再开局失血',
        sunjianJie.maxHp === 5 && sunjianJie.startingHp === 4
        && sunjianJie.skills.some(s => s.id === 'sunjian_yinghun' && !s.description.startsWith('游戏开始时')))
    check('界孙坚英魂复用标孙坚的 id（不另立变体 id）',
        sunjianJie.skills.filter(s => s.name === '英魂').length === 1
        && getSkillDefById('sunjian_jie_yinghun') === undefined)
    check('界孙坚英魂去掉「若你已受伤」（标孙坚保留）',
        !(sunjianJie.skills.find(s => s.id === 'sunjian_yinghun')?.description ?? '').includes('已受伤')
        && (getGeneralById('sunjian')!.skills.find(s => s.id === 'sunjian_yinghun')?.description ?? '').includes('已受伤'))

    const jushouJie = getGeneralById('jushou_jie')!
    check('界沮授体力上限3、起始体力2、开局3护甲，矢北不再开局失血',
        jushouJie.maxHp === 3 && jushouJie.startingHp === 2 && jushouJie.startingArmor === 3
        && jushouJie.skills.some(s => s.id === 'jushou_jie_shibei' && !s.description.startsWith('游戏开始时')))

    const ganningShen = getGeneralById('ganning_shen')!
    check('神甘宁体力上限6、起始体力3，魄袭不再开局失血',
        ganningShen.maxHp === 6 && ganningShen.startingHp === 3
        && ganningShen.skills.some(s => s.id === 'ganning_shen_poxi' && !s.description.startsWith('游戏开始时')))
}

{
    // 陈珪 / 谋沮授 / 承许攸：定义与乱斗池
    const chengui = getGeneralById('chengui')!
    const jushouMou = getGeneralById('jushou_mou')!
    const xuyouCheng = getGeneralById('xuyou_sp')!
    check('陈珪3血群势力，营图+从势',
        chengui.maxHp === 3 && chengui.kingdom === 'qun'
        && chengui.skills.some(s => s.id === 'chengui_yingtu')
        && chengui.skills.some(s => s.id === 'chengui_congshi'))
    check('谋沮授3血群势力，佐军+暮往',
        jushouMou.maxHp === 3 && jushouMou.kingdom === 'qun'
        && jushouMou.skills.some(s => s.id === 'jushou_mou_zuojun')
        && jushouMou.skills.some(s => s.id === 'jushou_mou_muwang'))
    check('承许攸3血魏势力，离叛+轻袭+烬灭',
        xuyouCheng.maxHp === 3 && xuyouCheng.kingdom === 'wei'
        && xuyouCheng.skills.length === 3
        && xuyouCheng.skills.some(s => s.id === 'xuyou_sp_lipan'))
    check('乱斗池含三名新武将',
        ['chengui', 'jushou_mou', 'xuyou_sp'].every(id => BRAWL_POOL_IDS.includes(id)))
}

{
    // 从势（陈珪）：使用装备结算后，装备数为全场最多时陈珪摸一张
    const s = build(['chengui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 91)
    s.deck = [
        card('cs-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cs-2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const csUser = s.generals[4]
    csUser.equip.weapon = card('cs-w', 'qinggang_sword', CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const csChen = s.generals[3]
    const csBefore = csChen.hand.length
    triggerCongshi(s, csUser)
    check('从势：装备数为全场最多时陈珪摸一张', csChen.hand.length === csBefore + 1,
        csChen.hand.length - csBefore)
}

{
    // 佐军（谋沮授）：目标摸三张，选择标记后这些牌不计入手牌上限
    const s = build(['jushou_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 92)
    s.deck = [1, 2, 3, 4].map((n) =>
        card(`zj-${n}`, BasicCardName.DODGE, CardSuit.HEART, n))
    const zjOwner = s.generals[3]
    const zjTarget = s.generals[4]
    const zjBefore = zjTarget.hand.length
    const zjOut = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'jushou_mou_zuojun', targetIndices: [4] } as any)
    check('佐军：发动成功并令目标摸三张',
        (!zjOut || !('error' in zjOut)) && zjTarget.hand.length === zjBefore + 3, zjOut)
    check('佐军：询问目标选择标记/使用', !!findPending(s, 'jushou_mou_zuojun_choose'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'tag' } as any)
    const zjTagged = zjTarget.hand.filter(c => c.zuojunTagged).length
    check('佐军：选择标记后三张牌不计入手牌上限',
        zjTagged === 3 && getHandLimit(zjTarget) >= zjTagged, { tagged: zjTagged })
    check('佐军：本阶段不能重复发动',
        !!zjOwner && !!handleUseSkill(s, HUMAN_PLAYER_ID,
            { skillId: 'jushou_mou_zuojun', targetIndices: [4] } as any)?.error)
}

{
    // 离叛（承许攸）：变更势力、摸同势力其他角色数张牌并获得额外出牌阶段
    const s = build(['huatuo'], ['xuyou_sp', 'caocao', 'zhenji'], 93)
    s.turnSerial = 5
    s.deck = [
        card('lp-1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('lp-2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    s.activeGeneralIndex = 0
    s.generals[3].hand = [card('lp-h', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    const lpOwner = s.generals[0]
    const lpTriggered = triggerLipanTurnEnd(s, lpOwner)
    check('离叛：回合结束可发动并询问变更势力',
        lpTriggered && !!findPending(s, 'xuyou_sp_lipan'), queue(s))
    const lpBefore = lpOwner.hand.length
    handleRespond(s, AI_PLAYER_ID, { action: 'qun' } as any)
    check('离叛：变更势力并摸X张（X为同势力其他角色数）',
        kingdomOf(lpOwner) === 'qun' && lpOwner.hand.length === lpBefore + 1
        && lpOwner.lipanExtraPhase === true,
        { kingdom: kingdomOf(lpOwner), hand: lpOwner.hand.length - lpBefore })
    enterDiscardPhaseOrSkip(s, lpOwner)
    check('离叛：额外出牌阶段结束触发同势力反噬',
        !!findPending(s, 'xuyou_sp_lipan_backfire')
        && findPending(s, 'xuyou_sp_lipan_backfire')!.targetGeneralIndex === 3,
        { queue: queue(s), extra: lpOwner.lipanExtraPhase })
}

{
    // 营图（陈珪）：距离1的角色于摸牌阶段外获得牌后，询问是否抢一张再交出一张
    const s = build(['chengui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 94)
    s.turnSerial = 1
    syncCardState(s)
    const ytGainer = s.generals[2]
    ytGainer.hand.push(card('yt-1', BasicCardName.ATTACK, CardSuit.SPADE, 4))
    syncCardState(s)
    const ytPending = findPending(s, 'chengui_yingtu')
    check('营图：相邻角色获得牌后询问',
        !!ytPending && ytPending.targetGeneralIndex === 3
        && pendingCtx(ytPending).chengui_yingtu_gainerIndex === 2, queue(s))
    if (ytPending) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('营图：确认后进入抢牌询问',
            !!s.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
                && pendingCtx(p).skillId === 'chengui_yingtu'), queue(s))
    }
}

{
    // 暮往（谋沮授）：基本牌首次进入弃牌堆后收回，再次失去时弃一张牌
    const s = build(['jushou_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 95)
    s.turnSerial = 1
    const mwOwner = s.generals[3]
    const mwCard = card('mw-1', BasicCardName.ATTACK, CardSuit.HEART, 6)
    mwOwner.hand = [mwCard]
    syncCardState(s)
    mwOwner.hand = []
    s.discard.push(mwCard)
    syncCardState(s)
    check('暮往：基本牌进入弃牌堆后收回手牌',
        mwOwner.hand.some(c => c.id === 'mw-1') && mwCard.muwangTagged === true,
        mwOwner.hand.map(c => c.id))
    mwOwner.hand = mwOwner.hand.filter(c => c.id !== 'mw-1')
    mwOwner.hand.push(card('mw-2', BasicCardName.DODGE, CardSuit.DIAMOND, 3))
    s.discard.push(mwCard)
    syncCardState(s)
    // 弃哪张由谋沮授本人点，引擎不再替他挑
    const mwPick = findPending(s, 'jushou_mou_muwang_discard')
    check('暮往：再次失去收回的牌后询问弃哪张', !!mwPick, queue(s))
    if (mwPick) {
        s.pendingResponseQueue = [mwPick]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mw-2'] } as any)
    }
    check('暮往：再次失去收回的牌后弃置一张',
        !mwOwner.hand.some(c => c.id === 'mw-2') && mwOwner.muwangCardId === undefined,
        mwOwner.hand.map(c => c.id))
}

{
    // 说盟（界孙乾）：没赢时视为对孙乾使用【过河拆桥】，由对方选择拆哪张牌
    const tm = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 250)
    const tmSq = tm.generals[3]
    tmSq.hand = [
        card('sm-peach2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('sm-attack2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    tm.generals[4].hand = [card('sm-king2', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    tm.pendingResponseQueue = [{
        type: ResponseType.SKILL_SHUOMENG_CARD,
        targetGeneralIndex: 4,
        context: { phase: 'second', sunqian_shuomeng_firstCard: tmSq.hand[1], sunqian_shuomeng_firstOwnerIndex: 3, atActionEnd: false },
    }]
    handleRespond(tm, HUMAN_PLAYER_ID, { cardId: 'sm-king2' } as any)
    const smPrompt = tm.pendingResponseQueue.find(
        (p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('界孙乾说盟没赢时由对方选择拆牌',
        !!smPrompt && smPrompt.targetGeneralIndex === 4
        && pendingCtx(smPrompt).targetIndex === 3,
        queue(tm))
    if (smPrompt) {
        tm.pendingResponseQueue = [smPrompt]
        handleRespond(tm, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'sm-peach2' } as any)
        check('界孙乾说盟拆牌按对方选择结算',
            !tmSq.hand.some(c => c.id === 'sm-peach2') && tmSq.hand.some(c => c.id === 'sm-attack2'),
            tmSq.hand.map(c => c.id))
    }
}

{
    // 缓释（诸葛瑾）：由诸葛瑾本人决定是否发动并挑牌替换判定（技能所有者是诸葛瑾）
    const s = build(['sunquan', 'zhugejin_jie', 'huatuo'], ['caocao', 'zhenji', 'machao'], 260)
    s.deck = [card('hs-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const judge = s.generals[3]
    const zj = s.generals[4]
    zj.hand = [card('hs-card', BasicCardName.PEACH, CardSuit.HEART, 3)]
    check('缓释介入技能名为缓释', judgeInterveneSkillName(zj) === '缓释', judgeInterveneSkillName(zj))
    const sj = build(['sunquan', 'zhugejin', 'huatuo'], ['caocao', 'zhenji', 'machao'], 261)
    const zjJing = sj.generals[4]
    check('诸葛瑾缓释介入技能名为缓释',
        judgeInterveneSkillName(zjJing) === '缓释', judgeInterveneSkillName(zjJing))
    performSkillJudge(s, judge, 'ganglie', '刚烈', {
        attackerGeneralIndex: 0, xiahoudun_ganglie_sourceIndex: 3,
    })
    check('缓释判定日志写缓释',
        s.log.some(l => l.text.includes('【缓释】')),
        s.log.slice(-3).map(l => l.text))
    const hsPrompt = s.pendingResponseQueue.find(p => p.type === ResponseType.JUDGE_INTERVENE)
    check('缓释的询问发给诸葛瑾本人',
        hsPrompt?.targetGeneralIndex === 4
        && pendingCtx(hsPrompt).zhugejin_huanshi_ownerIndex === 4, queue(s))
    if (hsPrompt) {
        const hsRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'hs-card' } as any)
        // 出牌阶段外失去红色牌触发基础诸葛瑾【明哲】（锁定技，摸一张）
        check('缓释消耗诸葛瑾手牌替换判定',
            !(hsRes && 'error' in hsRes)
            && !zj.hand.some(c => c.id === 'hs-card')
            && s.log.some(l => l.text.includes('【明哲】')),
            { res: hsRes, hand: zj.hand.map(c => c.id) })
    }
    const cross = build(['sunquan', 'zhugejin_jie', 'huatuo'], ['caocao', 'zhenji', 'machao'], 262)
    const crossJudge = cross.generals[0]
    const crossZj = cross.generals[4]
    crossZj.hand = [card('hs-cross', BasicCardName.PEACH, CardSuit.HEART, 6)]
    cross.deck = [card('hs-cross-judge', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    performSkillJudge(cross, crossJudge, 'ganglie', '刚烈', {
        attackerGeneralIndex: 3, xiahoudun_ganglie_sourceIndex: 0,
    })
    const crossPrompt = cross.pendingResponseQueue.find(p => p.type === ResponseType.JUDGE_INTERVENE)
    check('缓释可介入其他阵营角色的判定，询问仍发给诸葛瑾',
        !!crossPrompt && crossPrompt.targetGeneralIndex === 4
        && pendingCtx(crossPrompt).zhugejin_huanshi_ownerIndex === 4, queue(cross))

    const eq = build(['sunquan', 'zhugejin_jie', 'huatuo'], ['caocao', 'zhenji', 'machao'], 263)
    const eqJudge = eq.generals[3]
    const eqZj = eq.generals[4]
    eqZj.hand = []
    eqZj.equip[EquipSlot.ARMOR] = card('hs-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2)
    eq.deck = [card('hs-eq-judge', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    performSkillJudge(eq, eqJudge, 'ganglie', '刚烈', {
        attackerGeneralIndex: 0, xiahoudun_ganglie_sourceIndex: 3,
    })
    const eqPrompt = eq.pendingResponseQueue.find(p => p.type === ResponseType.JUDGE_INTERVENE)
    check('缓释可介入装备区有牌的诸葛瑾',
        !!eqPrompt && pendingCtx(eqPrompt).zhugejin_huanshi_ownerIndex === 4, queue(eq))
    if (eqPrompt) {
        const eqRes = handleRespond(eq, HUMAN_PLAYER_ID, { cardId: 'hs-eq' } as any)
        check('缓释可用装备区的牌替换判定',
            !(eqRes && 'error' in eqRes)
            && !eqZj.equip[EquipSlot.ARMOR]
            && eq.discard.some(c => c.id === 'hs-eq'), eqRes)
    }
}

{
    // 无双 / 龙胆：同名同机制变体共用一份定义，避免 getSkillDefById 取首定义时文本不一致
    // （奇袭已不在其中：界甘宁的奇袭是改版机制，用独立 id `ganning_jie_qixi`，见 SEPARATE_BASE_SKILL_IDS）
    const variantShapes = (id: string, generalIds: string[]) => generalIds.map(gid => {
        const skill = getGeneralById(gid)?.skills.find(s => s.id === id)
        return JSON.stringify({
            name: skill?.name, description: skill?.description,
            type: skill?.type, trigger: skill?.trigger,
        })
    })
    for (const [id, generalIds] of [
        ['lvbu_wushuang', ['lvbu', 'lvbu_jie']],
        ['zhaoyun_longdan', ['zhaoyun_jing', 'zhaoyun_sp']],
    ] as const) {
        const shapes = variantShapes(id, [...generalIds])
        check(`${id} 变体定义一致`, new Set(shapes).size === 1, shapes)
        check(`${id} 取首定义文本`, getSkillDefById(id)?.description === JSON.parse(shapes[0]).description)
    }
}

{
    // 弘援（诸葛瑾）：一次获得至少两张牌后，由诸葛瑾选择交牌角色与牌
    const s = build(['zhugejin_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 270)
    s.pendingResponseQueue = []
    const zj = s.generals[3]
    zj.hand = [
        card('hy1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hy2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    maybeHongyuan(s, zj, 2)
    const hyConfirm = s.pendingResponseQueue.find(p => pendingCtx(p).skillId === 'zhugejin_jie_hongyuan')
    check('弘援在一次获得两张牌后询问', !!hyConfirm, queue(s))
    if (hyConfirm) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const hyTargets = s.pendingResponseQueue.find(p => pendingCtx(p).skillId === 'zhugejin_jie_hongyuan')
        check('弘援由诸葛瑾选择交牌角色',
            hyTargets?.type === ResponseType.SKILL_CHOOSE_TARGET
            && pendingCtx(hyTargets).multi === true, queue(s))
        if (hyTargets) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4, 5] } as any)
            const give1 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GIVE_CARDS)
            check('弘援依次询问第一名角色的交牌',
                pendingCtx(give1).toIndex === 4, queue(s))
            if (give1) {
                handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hy1'] } as any)
                const give2 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GIVE_CARDS)
                check('弘援继续询问第二名角色的交牌',
                    pendingCtx(give2).toIndex === 5, queue(s))
                if (give2) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hy2'] } as any)
                check('弘援把牌交给所选角色',
                    s.generals[4].hand.some(c => c.id === 'hy1')
                    && s.generals[5].hand.some(c => c.id === 'hy2'),
                    `4:${s.generals[4].hand.map(c => c.id)} 5:${s.generals[5].hand.map(c => c.id)}`)
            }
        }
    }
}

console.log('[第四类：界限突破效果]')
{
    // 帷幕②（界贾诩）：自己回合内受到伤害时防止并摸2倍
    const base = build(['jiaxu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    base.activeGeneralIndex = 3
    const jxBase = base.generals[3]
    jxBase.hp = 3
    dealDamage(base, null, jxBase, 1)
    check('基础贾诩帷幕不防止回合内伤害', jxBase.hp === 2, `hp=${jxBase.hp}`)

    const jie = build(['jiaxu_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    jie.activeGeneralIndex = 3
    const jxJie = jie.generals[3]
    jxJie.hp = 3
    jxJie.hand = []
    jie.deck = Array.from({ length: 6 }, (_, i) => card('wmd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    dealDamage(jie, null, jxJie, 1)
    check('界贾诩帷幕②防止伤害并摸2张', jxJie.hp === 3 && jxJie.hand.length === 2, `hp=${jxJie.hp} hand=${jxJie.hand.length}`)
}

{
    // 激昂②（界孙策）：失去1点体力，获得因弃置进入弃牌堆的红色【杀】
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sc = s.generals[3]
    sc.hp = 4
    sc.hand = []
    const redSlash = card('jj1', BasicCardName.ATTACK, CardSuit.HEART, 7)
    s.discard = [redSlash]
    markCentralCard(s, redSlash)
    triggerJiangJieDiscard(s, [redSlash])
    const pend = findPending(s, 'sunce_jiang_jie')
    check('界孙策激昂②触发询问', !!pend, queue(s))

    const s2 = build(['sunce', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sc2 = s2.generals[3]
    const redSlash2 = card('jj2', BasicCardName.ATTACK, CardSuit.HEART, 8)
    s2.discard = [redSlash2]
    markCentralCard(s2, redSlash2)
    triggerJiangJieDiscard(s2, [redSlash2])
    check('基础孙策没有激昂②', !findPending(s2, 'sunce_jiang_jie'))
}

// 激昂②（界孙策）：红色属性【杀】同样触发，不只看普通【杀】
{
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sc = s.generals[3]
    sc.hp = 4
    sc.hand = []
    const redThunder = card('jj-thunder', BasicCardName.THUNDER_SLASH, CardSuit.HEART, 9)
    s.discard = [redThunder]
    markCentralCard(s, redThunder)
    triggerJiangJieDiscard(s, [redThunder])
    check('界孙策激昂②：红色雷【杀】因弃置进入弃牌堆也触发',
        !!findPending(s, 'sunce_jiang_jie'), queue(s))
}

console.log('[界孙策 · 技能区省略顺序]')
{
    // 技能区不滚动：放不下时按「已触发的觉醒/已用完的限定 → 锁定技 → 被动 → 主动按钮」收进「…」。
    // 用界孙策的觉醒后阵容当样本（魂姿已触发、跋扈/英姿锁定、激昂被动、强易/英魂是按钮）。
    const awakenedGeneral = { awakened: true, usedLimitedSkills: [] } as any
    const lockedGeneral = { awakened: false, usedLimitedSkills: ['doudizhu_qiangyi'] } as any
    const tag = (id: string, type: SkillType) => ({ id, name: id, desc: '', type }) as any

    const hunzi = tagPriorityOf(tag('sunce_jie_hunzi', SkillType.AWAKENED), awakenedGeneral)
    const bahu = tagPriorityOf(tag('doudizhu_bahu', SkillType.LOCKED), awakenedGeneral)
    const jiang = tagPriorityOf(tag('sunce_jie_jiang', SkillType.PASSIVE), awakenedGeneral)
    check('省略优先级：已触发觉醒技 > 锁定技 > 被动技',
        hunzi > bahu && bahu > jiang && jiang > BUTTON_PRIORITY,
        `魂姿=${hunzi} 跋扈=${bahu} 激昂=${jiang} 按钮=${BUTTON_PRIORITY}`)

    // 已用完的限定技和锁定技谁更该收：限定技不会再触发，先收它
    check('省略优先级：已用完的限定技 > 锁定技',
        tagPriorityOf(tag('doudizhu_qiangyi', SkillType.LIMITED), lockedGeneral) > bahu,
        `强易=${tagPriorityOf(tag('doudizhu_qiangyi', SkillType.LIMITED), lockedGeneral)} 跋扈=${bahu}`)

    // 觉醒前的魂姿只是「还没触发的觉醒技」，不该比锁定技先收
    check('未触发的觉醒技不比锁定技先收',
        tagPriorityOf(tag('sunce_jie_hunzi', SkillType.AWAKENED), { awakened: false } as any) < bahu)

    // 实际收的顺序：界孙策觉醒后（强易/英魂按钮 + 激昂/魂姿/飞扬/跋扈/英姿标签）
    const items = [
        { key: 'b:doudizhu_qiangyi', priority: BUTTON_PRIORITY },
        { key: 'b:sunjian_yinghun', priority: BUTTON_PRIORITY },
        { key: 't:sunce_jie_jiang', priority: jiang },
        { key: 't:sunce_jie_hunzi', priority: hunzi },
        { key: 't:doudizhu_feiyang', priority: tagPriorityOf(tag('doudizhu_feiyang', SkillType.ACTIVE), awakenedGeneral) },
        { key: 't:doudizhu_bahu', priority: tagPriorityOf(tag('doudizhu_bahu', SkillType.LOCKED), awakenedGeneral) },
        { key: 't:zhouyu_jie_yingzi', priority: tagPriorityOf(tag('zhouyu_jie_yingzi', SkillType.LOCKED), awakenedGeneral) },
    ]
    const order = foldOrderOf(items)
    check('界孙策觉醒后省略顺序：魂姿最先、主动按钮最后',
        order[0] === 't:sunce_jie_hunzi'
        && order[1] === 't:zhouyu_jie_yingzi'
        && order[2] === 't:doudizhu_bahu'
        && order.slice(-2).every((k) => k.startsWith('b:')),
        order.join(' → '))
}

{
    // 魂姿（界孙策）：体力为1时觉醒，加1上限并获得英姿/英魂，当场二选一（摸2 或 回复1）
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    const sc = s.generals[3]
    sc.hp = 1
    sc.hand = []
    const maxBefore = sc.maxHp
    s.deck = Array.from({ length: 6 }, (_, i) => card('hzd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    runTurnStart(s)
    const pend = findPending(s, 'sunce_jie_hunzi')
    check('魂姿：体力1时觉醒，加1点体力上限并获得英姿/英魂',
        sc.awakened && sc.maxHp === maxBefore + 1
        && sc.acquiredSkills.includes('zhouyu_jie_yingzi') && sc.acquiredSkills.includes('sunjian_yinghun'),
        `${sc.hp}/${sc.maxHp}/${sc.acquiredSkills.join(',')}`)
    check('魂姿：觉醒当场给出二选一（不再拖到结束阶段）',
        !!pend && (pendingCtx(pend).options as any[]).length === 2, queue(s))
    const handBefore = sc.hand.length
    if (pend) handleRespond(s, HUMAN_PLAYER_ID, { skillId: 'sunce_jie_hunzi', action: 'draw' } as any)
    check('魂姿：选择摸两张牌', sc.hand.length === handBefore + 2, `hand=${sc.hand.length}`)
}

{
    // 魂姿：体力为2不再觉醒（文本是「体力值为1」）
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    const sc2 = s.generals[3]
    sc2.hp = 2
    s.deck = Array.from({ length: 6 }, (_, i) => card('hzd2' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    runTurnStart(s)
    check('魂姿：体力2不觉醒',
        !sc2.awakened && !findPending(s, 'sunce_jie_hunzi'),
        `${sc2.hp}/${sc2.awakened}/${queue(s)}`)
}

{
    // 观星：准备阶段先询问是否发动，确认后才移出牌堆顶并进入排列
    const s = build(['zhugeliang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('gxp' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    runTurnStart(s)
    const gxAsk = findPending(s, 'zhugeliang_guanxing')
    check('观星：准备阶段先询问是否发动',
        !!gxAsk && gxAsk.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (pendingCtx(gxAsk).guanxingCards as any[]).length === 5,
        `${s.generals[3].generalId}/${s.activeGeneralIndex}/deck=${s.deck.length}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('观星：确认后移出牌堆顶并进入排列',
        s.deck.length === 5 && !!s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GUANXING_ARRANGE),
        `${s.deck.length}/${queue(s)}`)
}

{
    // 观星②（界诸葛亮）：全部置底后本回合结束阶段可再次观星
    const s = build(['zhugeliang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const zg = s.generals[3]
    s.deck = Array.from({ length: 5 }, (_, i) => card('gx' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const viewed = s.deck.splice(0, 5)
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: 3,
        context: { guanxingCards: viewed },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { topCardIds: [], bottomCardIds: viewed.map(c => c.id) } as any)
    check('界诸葛亮全部置底后获得再次观星', zg.guanxingEndAgain === true && s.deck.length === 5)
}

{
    // 完杀②（界贾诩）：濒死期间其他角色的非锁定技失效
    const jie = build(['jiaxu_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    jie.activeGeneralIndex = 3
    jie.generals[0].hp = 0
    jie.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }]
    const res = handleRespond(jie, HUMAN_PLAYER_ID, { action: 'jijiu', cardId: 'x' } as any)
    check('完杀②压制其他角色的非锁定技', !!res && 'error' in res && res.error.includes('完杀'), res)

    const base = build(['jiaxu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    base.activeGeneralIndex = 3
    base.generals[0].hp = 0
    base.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }]
    const resBase = handleRespond(base, HUMAN_PLAYER_ID, { action: 'jijiu', cardId: 'x' } as any)
    check('基础贾诩不压制技能（仅限制桃）', !resBase || !String((resBase as any).error ?? '').includes('完杀'), resBase)
}

{
    // 乱武②（界贾诩）：结算结束后可视为使用一张无距离限制的【杀】
    const s = build(['jiaxu_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_LUANWU_EXTRA_SLASH,
        targetGeneralIndex: 3,
        context: { candidateIndices: [0, 1, 2] },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('乱武②可视为使用无距离限制的【杀】',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE))
}

{
    // 明策②（界陈宫）：选择摸牌时陈宫与其各摸一张
    const s = build(['chengong_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const cg = s.generals[3]
    const receiver = s.generals[0]
    cg.hand = []
    receiver.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('mcd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'chengong_mingce', skillName: '明策', chengong_mingce_slashTargetIndex: -1, chengong_mingce_fromIndex: 3 },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'mingce_draw' } as any)
    check('界陈宫明策双方各摸一张', cg.hand.length === 1 && receiver.hand.length === 1,
        `cg=${cg.hand.length} receiver=${receiver.hand.length}`)
}

{
    // 明策给牌燃料按【杀】系判断：冰杀 / 刺杀 也不能因 name !== ATTACK 被拒
    for (const [slot, [label, giftName]] of ([
        ['冰杀', BasicCardName.ICE_SLASH], ['刺杀', BasicCardName.ASSASSINATE],
    ] as const).entries()) {
        const s = build(['chengong_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8800 + slot)
        const cg = s.generals[3]
        const receiver = s.generals[0]
        const gift = card(`mc-gift-${slot}`, giftName, CardSuit.SPADE, 7, CardCategory.BASIC)
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 3
        s.activePlayerFaction = cg.faction
        s.pendingResponseQueue = []
        receiver.hand = []
        cg.hand = [gift]
        const res = handleUseSkill(s, cg.playerId, {
            skillId: 'chengong_mingce', targetIndices: [0], cardIds: [gift.id],
        } as any)
        check(`明策：手牌为【${label}】时仍可作为给牌燃料`,
            !(res && 'error' in res) && receiver.hand.some((c: any) => c.id === gift.id),
            { res, receiverHand: receiver.hand.map((c: any) => c.id) })
    }
}

{
    // 断粮②（界徐晃）：对手牌数不少于自己的角色无距离限制
    const jie = build(['xuhuang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const xhJie = jie.generals[3]
    xhJie.hand = Array.from({ length: 4 }, (_, i) => card('dl' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    jie.generals[0].hand = Array.from({ length: 4 }, (_, i) => card('dd' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    const jieRes = handleUseSkill(jie, HUMAN_PLAYER_ID, { skillId: 'xuhuang_jie_duanliang', targetIndices: [0], cardIds: ['dl0'] } as any)
    check('界徐晃断粮对手牌不少于自己的角色无距离限制', !(jieRes && 'error' in jieRes), jieRes)

    const base = build(['xuhuang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const xh = base.generals[3]
    xh.hand = Array.from({ length: 4 }, (_, i) => card('dm' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    base.generals[0].hand = Array.from({ length: 2 }, (_, i) => card('dn' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    const baseRes = handleUseSkill(base, HUMAN_PLAYER_ID, { skillId: 'xuhuang_jie_duanliang', targetIndices: [0], cardIds: ['dm0'] } as any)
    check('界徐晃断粮对手牌少于自己的角色仍受距离限制', !!baseRes && 'error' in baseRes && baseRes.error.includes('距离'), baseRes)
}

{
    // 断粮②（徐晃）：对距离 2 的角色使用无距离限制（与界徐晃的手牌数口径不同）
    const s = build(['xuhuang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const xh = s.generals[3]
    xh.hand = Array.from({ length: 2 }, (_, i) => card('dz' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    s.generals[1].hand = [card('dw0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res2 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'xuhuang_duanliang', targetIndices: [1], cardIds: ['dz0'] } as any)
    check('徐晃断粮对距离2的角色无距离限制', !(res2 && 'error' in res2), res2)
    check('徐晃断粮把黑色牌置入目标判定区',
        s.generals[1].judgeZone.some(c => c.name === TrickCardName.SUPPLY_SHORTAGE),
        s.generals[1].judgeZone.map(c => c.name))
}

{
    // 集智①：使用普通锦囊先询问是否摸牌，答完才继续结算；界黄月英摸到基本牌再问②
    const jie = build(['huangyueying_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const hyyJie = jie.generals[3]
    hyyJie.hand = [card('jc1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    jie.generals[0].hand = [card('jct', BasicCardName.DODGE, CardSuit.HEART, 2)]
    jie.deck = [card('jcd1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(jie, HUMAN_PLAYER_ID, { cardId: 'jc1', targetIndices: [0] } as any)
    const jieAsk = findPending(jie, 'huangyueying_jizhi')
    check('界黄月英使用普通锦囊先询问集智',
        !!jieAsk && pendingCtx(jieAsk).huangyueying_jizhi_prompt === true
        && hyyJie.hand.some(c => c.id === 'jc1') && !jie.discard.some(c => c.id === 'jc1'),
        `queue=${queue(jie)} hand=${hyyJie.hand.map(c => c.id).join(',')}`)
    const jieConfirm = handleRespond(jie, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jieSecond = findPending(jie, 'huangyueying_jizhi')
    check('界黄月英集智②摸到基本牌可弃置换上限',
        !!jieSecond && !!pendingCtx(jieSecond).huangyueying_jizhi_cardId && jie.discard.some(c => c.id === 'jc1'),
        `err=${JSON.stringify(jieConfirm)} queue=${queue(jie)} hand=${hyyJie.hand.map(c => c.id).join(',')} discard=${jie.discard.map(c => c.id).join(',')} log=${jie.log.map(l => l.text).join(' | ')}`)
    // 确认②：弃掉摸到的【闪】，本回合手牌上限+1（无懈窗口关闭后才轮到这个询问）
    jie.negateWindow = undefined
    handleRespond(jie, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界黄月英集智②确认后弃牌并提高手牌上限',
        !hyyJie.hand.some(c => c.id === 'jcd1') && jie.discard.some(c => c.id === 'jcd1')
        && (hyyJie.handLimitDelta ?? 0) === 1,
        `hand=${hyyJie.hand.map(c => c.id).join(',')} delta=${hyyJie.handLimitDelta}`)

    const base = build(['huangyueying', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const hyy = base.generals[3]
    hyy.hand = [card('jc2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    base.generals[0].hand = [card('jcu', BasicCardName.DODGE, CardSuit.HEART, 2)]
    base.deck = [card('jcd2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(base, HUMAN_PLAYER_ID, { cardId: 'jc2', targetIndices: [0] } as any)
    const baseAsk = findPending(base, 'huangyueying_jizhi')
    check('基础黄月英使用普通锦囊也询问集智',
        !!baseAsk && pendingCtx(baseAsk).huangyueying_jizhi_prompt === true, queue(base))
    handleRespond(base, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('基础黄月英集智摸1张后无②选项',
        hyy.hand.some(c => c.id === 'jcd2') && !findPending(base, 'huangyueying_jizhi'),
        `hand=${hyy.hand.map(c => c.id).join(',')} queue=${queue(base)}`)

    // 放弃发动：牌照常结算，但不摸牌
    const skip = build(['huangyueying', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const hyySkip = skip.generals[3]
    hyySkip.hand = [card('jc3', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    skip.generals[0].hand = [card('jcs', BasicCardName.DODGE, CardSuit.HEART, 2)]
    skip.deck = [card('jcd3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(skip, HUMAN_PLAYER_ID, { cardId: 'jc3', targetIndices: [0] } as any)
    handleRespond(skip, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('放弃集智后锦囊照常结算且不摸牌',
        skip.discard.some(c => c.id === 'jc3') && !hyySkip.hand.some(c => c.id === 'jcd3'),
        `hand=${hyySkip.hand.map(c => c.id).join(',')} discard=${skip.discard.map(c => c.id).join(',')}`)
}

{
    // 无懈可击本身是普通锦囊，但它在 respond-batch 的独立响应分支里打出，不经过 handleUseCard；
    // 旧实现只把集智写在 handleUseCard 里，黄月英用无懈就不会摸牌（用户实测）。
    const s = build(['huangyueying', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const hyy = s.generals[3]
    hyy.hand = [card('nz1', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = [card('nzd1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.negateWindow = {
        trickCardName: TrickCardName.DUEL, trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: '黄月英',
        isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
        startedAt: 0, anyoneHasNegate: true,
    } as any
    handleNegateRespond(s, HUMAN_PLAYER_ID, { cardId: 'nz1', generalIndex: 3 } as any)
    const negAsk = findPending(s, 'huangyueying_jizhi')
    check('黄月英打出无懈可击询问集智',
        !!negAsk && pendingCtx(negAsk).huangyueying_jizhi_drawAsk === true && !hyy.hand.some(c => c.id === 'nzd1'),
        `queue=${queue(s)} hand=${hyy.hand.map(c => c.id).join(',')}`)
    // 无懈窗口未关闭前不接受其它响应；窗口结算后才轮到集智询问
    s.negateWindow = undefined
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('黄月英确认集智后摸1张',
        hyy.hand.some(c => c.id === 'nzd1') && s.log.some(l => l.text.includes('集智')),
        `hand=${hyy.hand.map(c => c.id).join(',')} log=${s.log.map(l => l.text).join(' | ')}`)

    const jie = build(['huangyueying_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const hyyJie = jie.generals[3]
    hyyJie.hand = [card('nz2', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK, { trickType: 'instant' })]
    jie.deck = [card('nzd2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    jie.negateWindow = {
        trickCardName: TrickCardName.DUEL, trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: '黄月英',
        isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
        startedAt: 0, anyoneHasNegate: true,
    } as any
    handleNegateRespond(jie, HUMAN_PLAYER_ID, { cardId: 'nz2', generalIndex: 3 } as any)
    const jieNegAsk = findPending(jie, 'huangyueying_jizhi')
    check('界黄月英用无懈也先询问集智',
        !!jieNegAsk && pendingCtx(jieNegAsk).huangyueying_jizhi_drawAsk === true, queue(jie))
    jie.negateWindow = undefined
    handleRespond(jie, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jieNegSecond = findPending(jie, 'huangyueying_jizhi')
    check('界黄月英用无懈摸到基本牌仍询问集智②',
        !!jieNegSecond && !!pendingCtx(jieNegSecond).huangyueying_jizhi_cardId, queue(jie))
}

{
    // 激昂②（界孙策）：确认后失去1点体力并获得该牌
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sc = s.generals[3]
    sc.hp = 4
    sc.hand = []
    const redSlash = card('jj3', BasicCardName.ATTACK, CardSuit.DIAMOND, 9)
    s.discard = [redSlash]
    markCentralCard(s, redSlash)
    triggerJiangJieDiscard(s, [redSlash])
    handleRespond(s, HUMAN_PLAYER_ID, { skillId: 'sunce_jiang_jie', action: 'confirm' } as any)
    check('界孙策激昂②失去1点体力并获得该牌',
        sc.hp === 3 && sc.hand.some(c => c.id === 'jj3') && !s.discard.some(c => c.id === 'jj3'),
        `hp=${sc.hp} hand=${sc.hand.map(c => c.id).join(',')}`)
}

const caocaoJieSkills = getGeneralById('caocao_jie')?.skills ?? []
const triggerOf = (id: string) => caocaoJieSkills.find((sk) => sk.id === id)?.trigger
check('界曹操三技能触发时机各不相同：清正=出牌阶段开始时',
    triggerOf('caocao_jie_qingzheng') === SkillTrigger.ON_ACTION_START, triggerOf('caocao_jie_qingzheng'))
check('界曹操三技能触发时机各不相同：述志=游戏开始时',
    triggerOf('caocao_jie_shuzhi') === SkillTrigger.ON_GAME_START, triggerOf('caocao_jie_shuzhi'))
check('界曹操三技能触发时机各不相同：横槊=准备阶段',
    triggerOf('caocao_jie_hengshuo') === SkillTrigger.ON_TURN_START, triggerOf('caocao_jie_hengshuo'))
{
    // 防止再次把「游戏开始时 / 出牌阶段开始时 / 回合结束时 / 判定阶段 / 摸牌阶段」笼统写成 ON_TURN_START
    const allDefs = GENERALS.flatMap((g) => [...g.skills, ...(g.grantedSkills ?? [])])
    const leadingTiming = (desc: string): SkillTrigger | null => {
        let d = desc.trim()
        for (let i = 0; i < 5; i++) {
            d = d.replace(/^(锁定技|主公技|转换技|限定技|觉醒技|使命技|边锋技|主将技|团队技)[，,、：:]?/g, '').trim()
        }
        if (d.startsWith('游戏开始时')) return SkillTrigger.ON_GAME_START
        if (d.startsWith('出牌阶段开始时')) return SkillTrigger.ON_ACTION_START
        if (d.startsWith('准备阶段') || d.startsWith('回合开始时')) return SkillTrigger.ON_TURN_START
        if (d.startsWith('回合结束时') || d.startsWith('结束阶段')) return SkillTrigger.ON_TURN_END
        if (d.startsWith('判定阶段')) return SkillTrigger.ON_JUDGE
        if (d.startsWith('摸牌阶段')) return SkillTrigger.ON_DRAW_CARDS
        return null
    }
    const bad = allDefs.filter((sk) => {
        const expected = leadingTiming(sk.description)
        if (!expected || expected === sk.trigger) return false
        if (sk.type === SkillType.ACTIVE && sk.trigger === SkillTrigger.ACTIVE) return false
        return true
    })
    check('全部技能描述的起始时机与 SkillTrigger 一致',
        bad.length === 0, bad.slice(0, 6).map((sk) => `${sk.id}:${sk.trigger}→${leadingTiming(sk.description)}`).join('，'))
}

console.log('[述志]')
{
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 61)
    const cc = s.generals[3]
    cc.hand = [
        card('sz1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sz2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[0].hand = [card('sz3', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    triggerShuzhiChoose(s)
    const prompt = findPending(s, 'caocao_jie_shuzhi')
    check('开局询问述志', !!prompt, queue(s))
    check('述志不可放弃', pendingCtx(prompt).mandatory === true)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'qingzheng' } as any)
    check('述志可选择清正', cc.shuzhiLimited === 'caocao_jie_qingzheng')
    check('述志询问已结算', !findPending(s, 'caocao_jie_shuzhi'), queue(s))
}

{
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao_jie', 'zhenji', 'xiahoudun'], 67)
    const cc = s.generals[0]
    cc.hand = [
        card('sz4', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sz5', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[3].hand = [card('sz6', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    triggerShuzhiChoose(s)
    const szRefused = handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any) as any
    check('述志不可放弃：强制窗收到放弃被引擎拒绝、询问保留',
        !!szRefused?.error && String(szRefused.error).includes('必须作出选择')
        && !!findPending(s, 'caocao_jie_shuzhi') && cc.shuzhiLimited === undefined,
        `${JSON.stringify(szRefused)} | limited=${cc.shuzhiLimited} | ${queue(s)}`)
    handleRespond(s, AI_PLAYER_ID, { action: 'jianxiong' } as any)
    check('述志改选奸雄可正常结算', cc.shuzhiLimited === 'caocao_jie_jianxiong', cc.shuzhiLimited)
}

{
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao_jie', 'zhenji', 'xiahoudun'], 68)
    const cc = s.generals[0]
    cc.hand = [
        card('sz7', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sz8', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[3].hand = [card('sz9', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    triggerShuzhiChoose(s)
    aiAct(s, AI_PLAYER_ID)
    check('规则 AI 会自动完成述志', !!cc.shuzhiLimited && !findPending(s, 'caocao_jie_shuzhi'),
        `${cc.shuzhiLimited} ${queue(s)}`)
}

{
    // 统率三军：述志尚未结算时先完成让先/行动单元选择，述志结算后回合要能继续
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'xiahoudun', 'zhenji'], 69)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = -1
    s.roundState = {
        roundNumber: 0, firstMover: Faction.COOL, waitingForYield: true, currentActionStep: 0,
    }
    s.deck = Array.from({ length: 10 }, (_, i) => card('szd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    triggerShuzhiChoose(s)
    handleYieldChoice(s, AI_PLAYER_ID, false)
    const unitChoice = chooseActionUnit(s, AI_PLAYER_ID, ActionUnitType.COMMANDER)
    check('述志未结算也能选择行动单元', !unitChoice || !('error' in unitChoice), unitChoice)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianxiong' } as any)
    check('述志结算后继续已选中的回合',
        s.activeGeneralIndex === 1 && String(s.turnPhase) === TurnPhase.ACTION && s.generals[1].hand.length === 2,
        `active=${s.activeGeneralIndex} phase=${s.turnPhase} hand=${s.generals[1].hand.length} ${queue(s)}`)
}

{
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 62)
    const cc = s.generals[3]
    cc.hand = [card('qz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[0].hand = [card('qz2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    triggerQingzheng(s, cc)
    check('未使用的限定清正仍可发动', !!findPending(s, 'caocao_jie_qingzheng'), queue(s))
    s.pendingResponseQueue = []
    cc.shuzhiLimited = 'caocao_jie_qingzheng'
    cc.usedLimitedSkills = ['caocao_jie_qingzheng']
    triggerQingzheng(s, cc)
    check('限定清正用过后不再询问', !findPending(s, 'caocao_jie_qingzheng'), queue(s))
}

{
    // 清正观看目标手牌：目标在客户端视图里是脱敏的，询问必须随带 watchHandCards 才能显示牌面
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 621)
    const cc = s.generals[3]
    const target = s.generals[0]
    cc.hand = [card('qzw1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target.hand = [card('qzw2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qzw3', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    s.pendingResponseQueue = []
    triggerQingzheng(s, cc)
    const first = findPending(s, 'caocao_jie_qingzheng')
    check('清正：出牌阶段开始时挂出询问', !!first, queue(s))
    s.pendingResponseQueue = [first!]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'spade' } as any)
    const targetAsk = s.pendingResponseQueue[0]
    check('清正：选完花色后选择观看目标', targetAsk?.context?.skillId === 'caocao_jie_qingzheng'
        && Array.isArray(targetAsk?.context?.candidateIndices), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const pick = findPending(s, 'caocao_jie_qingzheng_pick')
    const watch = (pick?.context?.watchHandCards ?? []) as any[]
    check('清正：选目标后的弃花色询问随带被观看的完整手牌',
        pick?.context?.watchHandOwnerIndex === 0
        && watch.length === 2
        && watch.map((c: any) => c.id).join(',') === 'qzw2,qzw3',
        JSON.stringify({ watch: watch.map((c: any) => c.id), owner: pick?.context?.watchHandOwnerIndex }))
}

{
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 63)
    const cc = s.generals[3]
    cc.shuzhiLimited = 'caocao_jie_jianxiong'
    cc.usedLimitedSkills = []
    s.deck = [card('jx1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    dealDamage(s, s.generals[0], cc, 1, 'dmg1')
    check('限定奸雄首次可发动', !!findPending(s, 'caocao_jianxiong'), queue(s))
    const jx = findPending(s, 'caocao_jianxiong')
    if (jx) {
        s.pendingResponseQueue = [jx]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('奸雄发动后标记限定技已用', cc.usedLimitedSkills.includes('caocao_jie_jianxiong'), cc.usedLimitedSkills)
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], cc, 1, 'dmg2')
    check('限定奸雄用过后不再询问', !findPending(s, 'caocao_jianxiong'), queue(s))
}

{
    const s = build(['zhangliao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 64)
    const zl = s.generals[3]
    zl.hand = []
    s.generals[0].hand = [card('tx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [card('txd1', BasicCardName.PEACH, CardSuit.HEART, 1), card('txd2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', skipAction: false },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('突袭直接获得选定目标的手牌', zl.hand.some(c => c.id === 'tx1'), zl.hand.map(c => c.id))
    check('突袭不再二次询问目标', !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_TUXI_CHOOSE), queue(s))
    check('界张辽按已选目标数少摸并补摸', zl.hand.length === 2, zl.hand.map(c => c.id))
    check('突袭后进入出牌阶段', s.turnPhase === TurnPhase.ACTION)
}

{
    const s = build(['zhangliao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 65)
    const zl = s.generals[3]
    zl.hand = []
    s.generals[0].hand = [card('tx2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = [card('txd3', BasicCardName.PEACH, CardSuit.HEART, 1)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', skipAction: false },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('基础张辽放弃摸牌不补摸', zl.hand.length === 1 && zl.hand[0].id === 'tx2', zl.hand.map(c => c.id))
}

{
    const s = build(['sunjian', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 66)
    const sj = s.generals[3]
    sj.hp = 4
    sj.usedLimitedSkills = []
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 3,
            context: { skillId: 'sunjian_wulie', skillName: '武烈', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 3 },
        },
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } },
    ]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [1] } as any)
    check('武烈只给选定角色“烈”',
        s.generals[1].lieMarks === 1 && !s.generals[0].lieMarks && !s.generals[2].lieMarks,
        s.generals.map(g => g.lieMarks ?? 0))
    check('武烈按目标数失去体力', sj.hp === 3, sj.hp)
    check('武烈标记限定技已用', sj.usedLimitedSkills.includes('sunjian_wulie'), sj.usedLimitedSkills)
}

console.log('[技能发动时一并选目标/选牌]')
{
    // 陷嗣（刘封）：确认时已选好目标 → 直接结算，不再弹出选目标询问
    const s = build(['liufeng_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 67)
    const lf = s.generals[3]
    lf.hand = []
    s.generals[0].hand = [card('xs1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'liufeng_xiansi', skillName: '陷嗣' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('陷嗣直接结算选定目标', (lf.generalPile?.length ?? 0) === 1, lf.generalPile?.map(c => c.id))
    check('陷嗣不再二次询问目标',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
}

{
    // 巧变（张郃）：确认时已选好手牌 → 直接弃置并跳过阶段
    const s = build(['zhanghe_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 68)
    const zh = s.generals[3]
    zh.hand = [card('qb1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('qbd1', BasicCardName.PEACH, CardSuit.CLUB, 4), card('qbd2', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhanghe_qiaobian', skillName: '巧变', zhanghe_qiaobian_phase: 'draw', zhanghe_qiaobian_draw_skipAction: false },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['qb1'] } as any)
    check('巧变直接用已选牌弃置', s.discard.some((c: any) => c.id === 'qb1'), s.discard.map((c: any) => c.id))
    check('巧变不再二次询问选牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}

{
    // 视图层声明：界面据此在“是否发动”时就允许点角色/手牌
    const s = build(['zhangliao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 69)
    s.generals[0].hand = [card('vt1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭' },
    }]
    const view = toClientView(s, HUMAN_PLAYER_ID) as any
    const ctx = view.pendingResponse?.context ?? {}
    check('突袭询问声明可提前选目标',
        ctx.targetSelectOnActivate === true && ctx.targetCandidates?.includes(0), ctx)
    check('突袭询问给出目标数上限', ctx.maxTargets === 2, ctx.maxTargets)

    const s2 = build(['zhanghe_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 70)
    s2.generals[3].hand = [card('vt2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhanghe_qiaobian', skillName: '巧变', zhanghe_qiaobian_phase: 'draw' },
    }]
    const ctx2 = ((toClientView(s2, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('巧变询问声明可提前选牌',
        ctx2.cardSelectOnActivate === true && ctx2.maxCards === 1, ctx2)
}

{
    // 下书（阚泽）：确认时选好受牌者 → 直接交牌
    const s = build(['kanze', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 71)
    const kz = s.generals[3]
    kz.hand = [
        card('xs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xs2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[0].hand = []
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'kanze_xiashu', skillName: '下书' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('下书直接把所有手牌交给选定角色', s.generals[0].hand.length === 2, s.generals[0].hand.map((c: any) => c.id))
    check('下书不再二次询问目标',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
}

{
    // 推锋（李通）：确认时选好手牌 → 直接置于武将牌上
    const s = build(['litong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 72)
    const lt = s.generals[3]
    lt.hand = [card('tf1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'litong_tuifeng', skillName: '推锋' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['tf1'] } as any)
    check('推锋直接用已选牌置于武将牌上',
        (lt.generalPile ?? []).some((c: any) => c.id === 'tf1'), lt.generalPile?.map((c: any) => c.id))
    check('推锋不再二次询问选牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}

{
    // 天香：确认时同时给出♥牌与转移目标 → 直接把伤害整份转给目标，并按目标已损失体力摸牌
    const s = build(['xiaoqiao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 74)
    const xq = s.generals[3]
    xq.hand = [card('txh', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xiaoqiao_tianxiang', skillName: '天香', damageAmount: 1, attackerIndex: 0 },
    }]
    const txCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('天香询问声明可提前选牌与目标',
        txCtx.cardSelectOnActivate === true && txCtx.targetSelectOnActivate === true, txCtx)
    check('天香候选牌只列♥',
        Array.isArray(txCtx.candidateCardIds) && txCtx.candidateCardIds.length === 1
        && txCtx.candidateCardIds[0] === 'txh', txCtx.candidateCardIds)
    const txTarget = s.generals[0]
    const txTgtHp = txTarget.hp
    const txTgtHand = txTarget.hand.length
    s.deck = Array.from({ length: 4 }, (_, i) => card('txd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['txh'], targetIndices: [0] } as any)
    check('天香弃掉所选的♥牌', s.discard.some((c: any) => c.id === 'txh'), s.discard.map((c: any) => c.id))
    check('天香把伤害整份转给目标', txTarget.hp === txTgtHp - 1,
        `hp=${txTarget.hp} queue=${queue(s)}`)
    check('天香不再走「二选一」后续',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_TIANXIANG_OPTION), queue(s))
    check('天香目标按已损失体力摸等量的牌', txTarget.hand.length === txTgtHand + 1,
        `hand=${txTarget.hand.length}`)
}

{
    // 界公孙渊：一种颜色 → 摸一张并视为未发动过；两种颜色 → 弃色拿牌，多拿失 1 体力
    check('公孙渊本体已删除，乱斗池保留界公孙渊',
        BRAWL_POOL_IDS.includes('gongsunyuan_jie') && getGeneralById('gongsunyuan') === undefined)
    const s = build(['gongsunyuan_jie', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 76)
    const gs = s.generals[3]
    gs.hand = [
        card('hy-r1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('hy-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) => card('hyd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'gongsunyuan_jie_huaiyi' } as any)
    check('怀异一种颜色：摸一张牌', gs.hand.length === 3, `hand=${gs.hand.length}`)
    check('怀异一种颜色：摸牌后视为未发动过', gs.huaiyiUsesPhase === 0, { used: gs.huaiyiUsesPhase })
    // 摸到的梅花让手牌变成两红一黑 → 第二次发动走两种颜色分支
    const second = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'gongsunyuan_jie_huaiyi' } as any)
    check('怀异：出牌阶段限一次，视为未发动过后可再次发动', !(second && 'error' in second), second)
    const hyCtx = pendingCtx(findPending(s, 'gongsunyuan_jie_huaiyi'))
    check('怀异两种颜色：询问弃哪种颜色',
        hyCtx.gongsunyuan_jie_huaiyi_redCount === 2 && hyCtx.gongsunyuan_jie_huaiyi_blackCount === 1,
        { red: hyCtx.gongsunyuan_jie_huaiyi_redCount, black: hyCtx.gongsunyuan_jie_huaiyi_blackCount })
    // 种子 3280522102 同型：这条询问带 options（弃红/弃黑），选色前不该要求先点目标，
    // 否则两个颜色按钮会一直置灰（=星张郃【知略】那类「选项点不动」）。
    const hyViewCtx = pendingCtx(toClientView(s, HUMAN_PLAYER_ID).pendingResponse)
    check('怀异：选颜色不要求先选目标/手牌（两个颜色按钮可直接点）',
        !hyViewCtx.targetSelectOnActivate && !hyViewCtx.cardSelectOnActivate,
        { target: hyViewCtx.targetSelectOnActivate, card: hyViewCtx.cardSelectOnActivate })
    s.generals[0].hand = [card('hyv1', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[1].hand = [card('hyv2', BasicCardName.PEACH, CardSuit.SPADE, 6)]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    const hyPick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET)
    check('怀异弃红后可选至多 2 名角色', !!hyPick && (pendingCtx(hyPick).maxPicks as number) === 2,
        hyPick ? pendingCtx(hyPick).maxPicks : queue(s))
    const gsHp = gs.hp
    const gsHand = gs.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('怀异拿到两张牌', gs.hand.length === gsHand + 2, `hand=${gs.hand.length}`)
    check('怀异出牌阶段：获得两张不失去体力（改为大于两张才失去）', gs.hp === gsHp, `hp=${gs.hp} 队列=${queue(s)}`)
    const third = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'gongsunyuan_jie_huaiyi' } as any)
    check('怀异：两种颜色分支后本阶段不可再发动', !!third && 'error' in third, third)

    // 一直保持一种颜色时，每次摸完都视为未发动过，不局限于两次
    const sm = build(['gongsunyuan_jie', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 77)
    const gm = sm.generals[3]
    gm.hand = [card('hm-r1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    sm.deck = Array.from({ length: 4 }, (_, i) => card('hmd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    let monoOk = true
    for (let i = 0; i < 3; i++) {
        const res = handleUseSkill(sm, HUMAN_PLAYER_ID, { skillId: 'gongsunyuan_jie_huaiyi' } as any)
        if (res && 'error' in res) monoOk = false
    }
    check('怀异：一种颜色摸牌后视为未发动过（连续三次均可发动）',
        monoOk && gm.hand.length === 4 && gm.huaiyiUsesPhase === 0,
        { monoOk, hand: gm.hand.length, used: gm.huaiyiUsesPhase })
}

{
    // 岑昏：体力上限改为 4
    check('岑昏体力上限为 4', getGeneralById('cenhun')?.maxHp === 4, getGeneralById('cenhun')?.maxHp)
}

{
    // 强识（界张松）：确认时选好目标 → 直接观看并记录类别
    const s = build(['zhangsong_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 75)
    const zs = s.generals[3]
    s.generals[0].hand = [card('qs1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangsong_qiangshi', skillName: '强识' },
    }]
    const qsCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('强识询问声明可提前选目标', qsCtx.targetSelectOnActivate === true, qsCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('强识观看手牌后由张松选择展示的牌',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD, queue(s))
    check('强识展示候选为该角色的手牌',
        ((s.pendingResponseQueue[0]?.context as any)?.candidateCardIds ?? [])[0] === 'qs1',
        (s.pendingResponseQueue[0]?.context as any)?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qs1'] } as any)
    check('强识展示所选牌并记录类别', zs.qiangshiCategory === CardCategory.BASIC, zs.qiangshiCategory)
    check('强识不再二次询问目标',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
}

{
    // 献图（界张松）：选项询问上先选好交牌 → 摸牌后直接交出
    const s = build(['zhangsong_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 76)
    const zs = s.generals[3]
    zs.hand = [card('xt1', BasicCardName.ATTACK, CardSuit.SPADE, 3), card('xt2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.deck = [card('xtd1', BasicCardName.PEACH, CardSuit.CLUB, 5), card('xtd2', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    const before = s.generals[0].hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhangsong_xiantu', skillName: '献图', zhangsong_xiantu_targetIndex: 0,
            options: [{ action: 'one', label: '摸一张' }, { action: 'two', label: '摸两张' }],
        },
    }]
    const xtCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('献图选项询问声明可提前选交牌', xtCtx.cardSelectOnActivate === true, xtCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'two', cardIds: ['xt1', 'xt2'] } as any)
    check('献图把已选牌直接交给目标', s.generals[0].hand.length === before + 2,
        { before, after: s.generals[0].hand.length })
    check('献图不再二次询问选牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}

{
    // 燕语（夏侯氏）：结束阶段询问本身就是“点目标即结算”
    const s = build(['xiahoushi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 77)
    const yyTarget = s.generals[0]
    s.deck = [card('yyd1', BasicCardName.PEACH, CardSuit.CLUB, 5), card('yyd2', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    const before = yyTarget.hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 3,
        context: {
            skillId: 'xiahoushi_yanyu_end', skillName: '燕语',
            description: '令一名男性角色摸两张牌', candidateIndices: [0, 1, 2, 4, 5],
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('燕语点选目标即结算摸牌', yyTarget.hand.length === before + 2,
        { before, after: yyTarget.hand.length })
}

console.log('[好施与缔盟（界鲁肃）]')
{
    // 好施：给牌后记录受益者，受益者成为普通锦囊牌的目标后可交给鲁肃一张手牌
    const s = build(['lusu_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 90)
    const lsj = s.generals[3]
    const hsBeneficiary = s.generals[4]
    lsj.hand = [
        card('lj1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lj2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    hsBeneficiary.hand = []
    s.generals[1].hand = [card('ljb1', BasicCardName.PEACH, CardSuit.CLUB, 1), card('ljb2', BasicCardName.PEACH, CardSuit.CLUB, 2)]
    s.generals[2].hand = [card('ljc1', BasicCardName.PEACH, CardSuit.CLUB, 3), card('ljc2', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.generals[0].hand = [card('ljd1', BasicCardName.PEACH, CardSuit.DIAMOND, 5), card('ljd2', BasicCardName.PEACH, CardSuit.DIAMOND, 6), card('ljd3', BasicCardName.PEACH, CardSuit.DIAMOND, 7)]
    s.generals[5].hand = [card('lje1', BasicCardName.PEACH, CardSuit.SPADE, 8), card('lje2', BasicCardName.PEACH, CardSuit.SPADE, 9), card('lje3', BasicCardName.PEACH, CardSuit.SPADE, 1)]
    s.deck = [
        card('ljd5', BasicCardName.PEACH, CardSuit.SPADE, 2),
        card('ljd6', BasicCardName.PEACH, CardSuit.SPADE, 3),
        card('ljd7', BasicCardName.PEACH, CardSuit.SPADE, 4),
        card('ljd8', BasicCardName.PEACH, CardSuit.SPADE, 5),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'lusu_jie_haoshi', skillName: '好施' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const hsGive = s.pendingResponseQueue[0]
    check('好施（界）唯一最少目标时直接进入选牌',
        hsGive?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(hsGive).lusu_jie_haoshi_receiverIndex === 4,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: lsj.hand.slice(-3).map(c => c.id) } as any)
    check('好施（界）交出指定张数', hsBeneficiary.hand.length === 3, hsBeneficiary.hand.length)
    check('好施（界）记录受益者', lsj.haoshiGuardReceiver === 4, lsj.haoshiGuardReceiver)

    // 鲁肃使用【杀】指定受益者 → 触发反哺询问
    lsj.hand.push(card('ljslash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ljslash', targetIndices: [4] } as any)
    const guardAsk = findPending(s, 'lusu_jie_haoshi_guard')
    check('成为【杀】的目标后询问反哺', !!guardAsk, queue(s))
    {
        const ownerHand = lsj.hand.length
        s.pendingResponseQueue = [guardAsk!]
        // 反哺由受益者（同为暖方，玩家座位）决定是否交牌
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('反哺交给鲁肃一张手牌',
            lsj.hand.length === ownerHand + 1 && hsBeneficiary.hand.length === 2,
            `${ownerHand} -> ${lsj.hand.length}, 受益者 ${hsBeneficiary.hand.length}`)
    }
}

{
    // 缔盟（界）：交换手牌不立即弃牌，代价延后到本阶段结束
    const s = build(['lusu_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 91)
    const lsj = s.generals[3]
    const dmRich = s.generals[4]
    const dmPoor = s.generals[5]
    lsj.hand = [
        card('dm1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dm2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dm3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    dmRich.hand = [
        card('dmr1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('dmr2', BasicCardName.PEACH, CardSuit.CLUB, 2),
        card('dmr3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    dmPoor.hand = [card('dmp1', BasicCardName.DODGE, CardSuit.DIAMOND, 9)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const dmRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'lusu_jie_dimeng', targetIndices: [4, 5],
    } as any)
    check('缔盟（界）可以发动', !(dmRes && 'error' in dmRes), dmRes)
    check('缔盟（界）交换双方手牌',
        dmRich.hand.length === 1 && dmPoor.hand.length === 3,
        `${dmRich.hand.length}/${dmPoor.hand.length}`)
    check('缔盟（界）发动时不立即弃牌', lsj.hand.length === 3, lsj.hand.length)
    check('缔盟（界）记录延后弃牌数', lsj.dimengDebt === 2, lsj.dimengDebt)
    lsj.hand.push(card('dm9', BasicCardName.PEACH, CardSuit.HEART, 1))
    enterDiscardPhaseOrSkip(s, lsj)
    check('缔盟（界）阶段结束时弃置等量牌', lsj.hand.length === 2, lsj.hand.length)
    check('缔盟（界）代价结算后清零', (lsj.dimengDebt ?? 0) === 0, lsj.dimengDebt)
}

{
    // 好施（界）：自己下个回合开始时受益者标记作废
    const s = build(['lusu_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 92)
    const lsj = s.generals[3]
    lsj.haoshiGuardReceiver = 0
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    runTurnStart(s)
    check('好施（界）受益者标记在自己回合开始时作废',
        lsj.haoshiGuardReceiver === undefined, lsj.haoshiGuardReceiver)
}

console.log('[晏如（费祎）]')
{
    // 奇数：先摸三张，再弃置至少半数
    const s = build(['feiyi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 93)
    const fy = s.generals[3]
    fy.hand = [
        card('yr1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yr2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('yr3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 6 }, (_, i) => card('yrd' + i, BasicCardName.PEACH, CardSuit.SPADE, (i % 9) + 1))
    const oddRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'feiyi_yanru' } as any)
    check('晏如奇数形态可以发动', !(oddRes && 'error' in oddRes), oddRes)
    check('晏如奇数形态先摸三张', fy.hand.length === 6, fy.hand.length)
    check('晏如询问弃置至少半数', !!findPending(s, 'feiyi_yanru_discard'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: fy.hand.slice(0, 3).map(c => c.id) } as any)
    check('晏如奇数形态弃置后剩三张', fy.hand.length === 3, fy.hand.length)
    const oddAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'feiyi_yanru' } as any)
    check('晏如奇数形态本阶段限一次', !!(oddAgain && 'error' in oddAgain), oddAgain)
}

{
    // 偶数：先弃置至少半数，再摸三张
    const s = build(['feiyi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 94)
    const fy = s.generals[3]
    fy.hand = [
        card('ys1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ys2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('ys3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('ys4', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 6 }, (_, i) => card('ysd' + i, BasicCardName.PEACH, CardSuit.SPADE, (i % 9) + 1))
    const evenRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'feiyi_yanru' } as any)
    check('晏如偶数形态可以发动', !(evenRes && 'error' in evenRes), evenRes)
    check('晏如偶数形态先不摸牌', fy.hand.length === 4, fy.hand.length)
    const evenAsk = findPending(s, 'feiyi_yanru_discard')
    check('晏如偶数形态询问弃置至少半数', !!evenAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ys1', 'ys2'] } as any)
    check('晏如偶数形态弃牌后摸三张',
        fy.hand.length === 5, fy.hand.length)
}

console.log('[和衷（费祎）]')
{
    const s = build(['feiyi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 95)
    const fy = s.generals[3]
    fy.hand = [
        card('hz1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hz2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 8 }, (_, i) => card('hzd' + i, BasicCardName.PEACH, CardSuit.SPADE, (i % 9) + 1))
    // 建立基线（2 张），再减到 1 张 → 手牌数变化为 1
    syncCardState(s)
    fy.hand.splice(1, 1)
    syncCardState(s)
    const hzAsk = findPending(s, 'feiyi_hezhong')
    check('手牌数变化为1后询问和衷', !!hzAsk, queue(s))
    {
        const beforeDraw = fy.hand.length
        s.pendingResponseQueue = [hzAsk!]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('和衷展示后摸一张牌', fy.hand.length === beforeDraw + 1, fy.hand.length)
        const modeAsk = findPending(s, 'feiyi_hezhong_mode')
        check('和衷随后询问额外结算方向', !!modeAsk, queue(s))
        {
            s.pendingResponseQueue = [modeAsk!]
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'greater' } as any)
            check('和衷记录展示牌点数',
                fy.hezhongValue === 2 && fy.hezhongMode === 'greater',
                `${fy.hezhongValue}/${fy.hezhongMode}`)
            fy.hand.push(card('hzwz', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' }))
            const beforeUse = fy.hand.length
            handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hzwz', targetIndices: [] } as any)
            // 额外结算会另开一次无懈可击窗口，逐次关闭
            for (let i = 0; i < 3; i++) negateWindowTimeout(s)
            check('和衷让满足点数条件的普通锦囊额外结算一次',
                s.log.some(l => l.text.includes('和衷') && l.text.includes('额外结算一次')),
                s.log.slice(-4).map(l => l.text))
            check('和衷额外结算至少多摸一次牌',
                fy.hand.length >= beforeUse - 1 + 2, fy.hand.length)
            check('和衷额外结算后清除标记',
                fy.hezhongValue === undefined && fy.hezhongMode === undefined,
                `${fy.hezhongValue}/${fy.hezhongMode}`)
        }
    }
}

console.log('[督粮（李严）]')
{
    const s = build(['liyan', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 96)
    const ly = s.generals[3]
    ly.hp = 4
    s.generals[0].hand = [card('dl1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [
        card('dld1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dld2', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('dld3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const dlRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liyan_duliang', targetIndices: [0] } as any)
    check('督粮可以发动', !(dlRes && 'error' in dlRes), dlRes)
    check('督粮获得目标一张牌', s.generals[0].hand.length === 0, s.generals[0].hand.length)
    const dlAsk = findPending(s, 'liyan_duliang_choice')
    check('督粮询问二选一', !!dlAsk, queue(s))
    if (dlAsk) {
        s.pendingResponseQueue = [dlAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'peek' } as any)
        check('督粮观看牌堆顶三张并把基本牌交给目标',
            s.generals[0].hand.map(c => c.id).sort().join(',') === 'dld1,dld3',
            s.generals[0].hand.map(c => c.id))
        check('督粮非基本牌留在牌堆顶', s.deck[0]?.id === 'dld2', s.deck.map(c => c.id).slice(0, 2))
        check('给牌不足三张时使命未成功',
            ly.duliangMission !== 'success' && !(ly.acquiredSkills ?? []).includes('liyan_fuhan'),
            `${ly.duliangMission}/${ly.duliangGivenCards}`)
    }
}

{
    const s = build(['liyan', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 97)
    const ly = s.generals[3]
    ly.duliangGivenCards = 2
    s.generals[0].hand = [card('db1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [card('dbd1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liyan_duliang', targetIndices: [0] } as any)
    const dbAsk = findPending(s, 'liyan_duliang_choice')
    if (dbAsk) {
        s.pendingResponseQueue = [dbAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        check('督粮令目标下个回合摸牌阶段多摸两张',
            s.generals[0].duliangDrawBonusCount === 2, s.generals[0].duliangDrawBonusCount)
    }
}

{
    // 使命成功：累计因督粮使其他角色获得的牌达到三张
    const s = build(['liyan', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 98)
    const ly = s.generals[3]
    ly.duliangGivenCards = 2
    s.generals[0].hand = [card('dc1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [card('dcd1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liyan_duliang', targetIndices: [0] } as any)
    const dcAsk = findPending(s, 'liyan_duliang_choice')
    if (dcAsk) {
        s.pendingResponseQueue = [dcAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'peek' } as any)
        check('督粮累计给牌三张使命成功并获得☆辅汉',
            ly.duliangMission === 'success' && (ly.acquiredSkills ?? []).includes('liyan_fuhan'),
            `${ly.duliangMission}/${ly.acquiredSkills}`)
    }
}

{
    // 使命失败：失去最后一张手牌
    const s = build(['liyan', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 99)
    const ly = s.generals[3]
    ly.hand = [card('dd1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    ly.liyanHadHand = true
    s.turnPhase = TurnPhase.ACTION
    discardCardsOf(s, ly, ly.hand.splice(0))
    check('失去最后一张手牌后使命失败并获得☆庸肆',
        ly.duliangMission === 'failed' && (ly.acquiredSkills ?? []).includes('liyan_yongsi'),
        `${ly.duliangMission}/${ly.acquiredSkills}`)
}

console.log('[治严（星徐晃）]')
{
    const s = build(['xuhuang_xing', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 98)
    const zy = s.generals[3]
    zy.hand = [card('zy1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [
        card('zyd1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('zyd2', BasicCardName.PEACH, CardSuit.CLUB, 2),
        card('zyd3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const fillRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuhuang_xing_zhiyan' } as any)
    check('治严可以补至体力上限', !(fillRes && 'error' in fillRes), fillRes)
    check('治严补牌到体力上限', zy.hand.length === zy.maxHp, `${zy.hand.length}/${zy.maxHp}`)
    const fillAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuhuang_xing_zhiyan' } as any)
    check('治严补牌形态本阶段限一次', !!(fillAgain && 'error' in fillAgain), fillAgain)
}

{
    const s = build(['xuhuang_xing', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 99)
    const zy = s.generals[3]
    zy.hp = 4
    zy.maxHp = 4
    zy.hand = [
        card('zg1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zg2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zg3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('zg4', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('zg5', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    const ally = s.generals[4]
    const allyBefore = ally.hand.length
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const giveRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'xuhuang_xing_zhiyan', targetIndices: [4],
    } as any)
    check('治严可以交出手牌', !(giveRes && 'error' in giveRes), giveRes)
    check('治严把超出体力值的手牌交给目标',
        zy.hand.length === 4 && ally.hand.length === allyBefore + 1,
        `${zy.hand.length}/${ally.hand.length}`)
}

console.log('[过论与展骥（SP庞统）]')
{
    // 主动技必须进按钮表，否则将面上只有一行灰标签、出牌阶段永远点不到（种子 3280522102 的实机现象）
    const glButtons = ACTIVE_SKILLS_FOR('pangtong_sp')
    check('SP庞统的【过论】进按钮表',
        glButtons.some(s => s.id === 'pangtong_sp_guolun'),
        JSON.stringify(glButtons.map(s => s.id)))
    const s = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 100)
    const pt = s.generals[3]
    pt.hand = [card('gl1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const glFoe = s.generals[0]
    glFoe.hand = [card('gl2', BasicCardName.PEACH, CardSuit.HEART, 12)]
    s.deck = [
        card('gld1', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('gld2', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const glRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'pangtong_sp_guolun', targetIndices: [0],
    } as any)
    check('过论可以发动', !(glRes && 'error' in glRes), glRes)
    // 展示后不直接交换：先问是否交换、用哪张牌
    check('过论展示后询问是否交换',
        !pt.hand.some(c => c.id === 'gl2') && !!findPending(s, 'pangtong_sp_guolun_swap'), queue(s))
    // 交换这一步只需要在自己手里挑一张，不应再要求选目标，否则「确定发动」会被前置输入挡成灰的
    const glViewCtx = (toClientView(s, HUMAN_PLAYER_ID).pendingResponse?.context ?? {}) as Record<string, unknown>
    check('过论：交换询问只要选自己一张牌、不要目标',
        glViewCtx.cardSelectOnActivate === true && !glViewCtx.targetSelectOnActivate, JSON.stringify(glViewCtx))
    const glAsk = findPending(s, 'pangtong_sp_guolun_swap')
    if (glAsk) {
        s.pendingResponseQueue = [glAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['gl1'] } as any)
    }
    check('过论交换双方各一张牌',
        pt.hand.some(c => c.id === 'gl2') && glFoe.hand.some(c => c.id === 'gl1'),
        `${pt.hand.map(c => c.id)}/${glFoe.hand.map(c => c.id)}`)
    // 交换前点数 3 < 12：庞统摸 1 张；展骥尚未获得，不再额外摸牌
    check('过论交换前点数小的一方摸一张（未获得展骥不加摸）',
        !generalHasSkill(pt, 'pangtong_sp_zhanji') && pt.hand.length === 2, pt.hand.length)
}

{
    // 过论交换是可选的：放弃时双方手牌都不动
    const s = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 101)
    const pt = s.generals[3]
    pt.hand = [card('gn1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const foe = s.generals[0]
    foe.hand = [card('gn2', BasicCardName.PEACH, CardSuit.HEART, 12)]
    s.deck = [card('gnd1', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'pangtong_sp_guolun', targetIndices: [0] } as any)
    const skipAsk = findPending(s, 'pangtong_sp_guolun_swap')
    if (skipAsk) {
        s.pendingResponseQueue = [skipAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    check('过论可以放弃交换，双方手牌不变',
        pt.hand.some(c => c.id === 'gn1') && foe.hand.some(c => c.id === 'gn2'),
        `${pt.hand.map(c => c.id)}/${foe.hand.map(c => c.id)}`)
}

{
    // 送丧（觉醒技）：其他角色死亡时自动加1点体力上限、回复1点体力并获得展骥
    const s = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 102)
    const pt = s.generals[3]
    pt.hp = 2
    const maxBefore = pt.maxHp
    check('SP庞统开局没有展骥', !generalHasSkill(pt, 'pangtong_sp_zhanji'), pt.acquiredSkills)
    check('送丧：觉醒前未觉醒', pt.awakened !== true, pt.awakened)
    const victim = s.generals[0]
    victim.hp = 1
    dealDamage(s, s.generals[1], victim, 1)
    // 处理濒死等询问；送丧是觉醒技，不应再挂出发动确认
    for (let i = 0; i < 12 && s.pendingResponseQueue.length > 0; i++) {
        const head = s.pendingResponseQueue[0]
        const responder = s.generals[head.targetGeneralIndex]?.playerId === HUMAN_PLAYER_ID
            ? HUMAN_PLAYER_ID : AI_PLAYER_ID
        handleRespond(s, responder, { action: 'decline' } as any)
    }
    check('送丧：其他角色死亡时不挂发动确认', !findPending(s, 'pangtong_sp_songsang'), queue(s))
    check('送丧：其他角色死亡自动觉醒，加体力上限、回复体力并授予展骥',
        pt.awakened === true && pt.maxHp === maxBefore + 1 && pt.hp === 3
        && generalHasSkill(pt, 'pangtong_sp_zhanji')
        && (pt.acquiredSkills ?? []).includes('pangtong_sp_zhanji'),
        `${pt.awakened}/${pt.hp}/${pt.maxHp}/${pt.acquiredSkills}`)
    // 再死一名其他角色，觉醒技不应重复触发
    const second = s.generals[1]
    second.hp = 1
    dealDamage(s, s.generals[2], second, 1)
    for (let i = 0; i < 12 && s.pendingResponseQueue.length > 0; i++) {
        const head = s.pendingResponseQueue[0]
        const responder = s.generals[head.targetGeneralIndex]?.playerId === HUMAN_PLAYER_ID
            ? HUMAN_PLAYER_ID : AI_PLAYER_ID
        handleRespond(s, responder, { action: 'decline' } as any)
    }
    check('送丧：觉醒后不会重复触发',
        pt.maxHp === maxBefore + 1 && (pt.acquiredSkills ?? []).filter(id => id === 'pangtong_sp_zhanji').length === 1,
        `${pt.hp}/${pt.maxHp}/${pt.acquiredSkills}`)
    // 获得展骥后，出牌阶段内（过论）摸牌会再摸一张：换牌 1 张 + 摸 1 张 + 展骥 1 张
    pt.hand = [card('zj1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.generals[4].hand = [card('zj2', BasicCardName.PEACH, CardSuit.HEART, 12)]
    s.deck = [
        card('zjd1', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('zjd2', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'pangtong_sp_guolun', targetIndices: [4] } as any)
    const zjAsk = findPending(s, 'pangtong_sp_guolun_swap')
    if (zjAsk) {
        s.pendingResponseQueue = [zjAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['zj1'] } as any)
    }
    check('获得展骥后出牌阶段摸牌再摸一张', pt.hand.length === 3, pt.hand.length)
}

{
    // 闪张辽的两个技能都是势力技：按钮表漏登记 → 群势力开局看不到「整兵」。
    // 同一批断言也守住「技能面板列出全部技能」的口径：主动技进按钮，其余进带类型角标的只读标签。
    const zl = ACTIVE_SKILLS_FOR('zhangliao_shan')
    check('闪张辽的两个势力技都进了按钮表（整兵=群 / 突围=魏）',
        zl.length === 2
        && zl.some(s => s.id === 'zhangliao_shan_zhengbing' && s.kingdomOnly === 'qun')
        && zl.some(s => s.id === 'zhangliao_shan_tuwei' && s.kingdomOnly === 'wei'),
        JSON.stringify(zl.map(s => [s.id, s.kingdomOnly])))
    const zlTags = panelSkillDefsOf({ generalId: 'zhangliao_shan', acquiredSkills: [], lostSkills: [] } as any)
    check('闪张辽的主动技不在只读标签里重复出现', zlTags.length === 0, JSON.stringify(zlTags.map(s => s.id)))
    // 锁定技本身没有按钮，只在面板上以「🔒 咆哮」这样的标签出现
    const zfTags = panelSkillDefsOf({ generalId: 'zhangfei', acquiredSkills: [], lostSkills: [] } as any)
    check('锁定技以带 locked 类型的标签进面板',
        zfTags.some(s => s.id === 'zhangfei_paoxiao' && s.type === SkillType.LOCKED),
        JSON.stringify(zfTags.map(s => [s.id, s.type])))
    // 失去的技能不再显示（断肠 / 离间等），被授予的非主动技要补进标签（跋扈是锁定地主技，不进按钮）
    const lostTags = panelSkillDefsOf({
        generalId: 'zhangfei', acquiredSkills: ['doudizhu_bahu'], lostSkills: ['zhangfei_paoxiao'],
    } as any)
    check('失去的技能不显示、被授予的技能进标签',
        !lostTags.some(s => s.id === 'zhangfei_paoxiao') && lostTags.some(s => s.id === 'doudizhu_bahu'),
        JSON.stringify(lostTags.map(s => s.id)))
    // 斗地主地主技「强易」由 acquiredSkills 授予、走按钮；标签里不能再出现一次
    const landlordTags = panelSkillDefsOf({
        generalId: 'guojia', acquiredSkills: ['doudizhu_qiangyi', 'doudizhu_feiyang'], lostSkills: [],
    } as any)
    check('地主技强易只在按钮里，不在标签里重复',
        !landlordTags.some(s => s.id === 'doudizhu_qiangyi')
        && landlordTags.some(s => s.id === 'doudizhu_feiyang'),
        JSON.stringify(landlordTags.map(s => s.id)))

    // 突围的报价条件必须与引擎同源。引擎的 tuweiCandidates 还排除「本阶段已经拿过」的人，
    // 旧报价只判「敌人有牌且在攻击范围内」，于是同一回合反复报价、反复被拒：
    // 探针 seed=2065 一局被拒 3 次，全是 use_skill @skill_choose_target/zhangliao_shan_tuwei_pick。
    {
        const s = build(['caocao', 'guojia', 'zhenji'], ['zhangliao_shan', 'ganning', 'xushao'], 2065)
        const zl: any = s.generals[0]
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.generals.forEach((g: any) => { g.hand = [] })
        zl.kingdomOverride = 'wei'                       // 突围是魏势力技，整兵变魏后才可发
        zl.hand = [card('zl1', BasicCardName.PEACH, CardSuit.HEART, 3)]
        const foe: any = s.generals[5]                   // 0 号位与 5 号位相邻，在攻击范围内
        foe.hand = [card('foe1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
        zl.tuweiPhaseKey = currentPhaseKey(s)
        zl.tuweiUsed = [5]                               // 本阶段已经从这名敌人拿过一次
        const direct = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'zhangliao_shan_tuwei', targetIndices: [], cardIds: [] } as any)
        check('突围：范围内唯一有牌者本阶段已拿过时引擎拒绝',
            !!direct && 'error' in direct && String((direct as any).error).includes('攻击范围内没有可拿牌的角色'),
            direct)
        s.log = []
        // 直接读候选池，别用「跑几步看有没有报错」——AI 可能整轮都没动作，那种断言永远绿。
        aiPlayOne(s, AI_PLAYER_ID, true)
        const tuweiKeys = (aiState.collectedPlayOptions ?? [])
            .map((o: any) => String(o.key))
            .filter((k: string) => k.includes('tuwei'))
        check('突围：AI 不对「本阶段已拿过」的人再报价', tuweiKeys.length === 0, JSON.stringify(tuweiKeys))
    }
}

{
    // 界华佗【普济】：展示所有手牌 ⇒ 写入公开明置，全红时普济主人摸一张
    const s = build(['huatuo_jie', 'caocao', 'sunquan'], ['zhenji', 'guojia', 'machao'], 4601)
    s.pendingResponseQueue = []
    const healer = s.generals[3]
    const healed = s.generals[0]
    healer.hand = []
    healed.hand = [
        card('pj-r1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('pj-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.deck = [card('pj-draw', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('pj-next', BasicCardName.PEACH, CardSuit.HEART, 4)]
    maybeHuatuoJiePuji(s, healer, healed)
    const showAsk = findPending(s, 'huatuo_jie_puji_show')
    check('普济：没有黑色牌时直接询问是否展示手牌', !!showAsk && showAsk.type === ResponseType.SKILL_ACTIVATE_CONFIRM,
        queue(s))
    handleRespond(s, healed.playerId, { action: 'show' } as const as any)
    check('普济：展示所有手牌后这些牌进入公开明置（revealedCardIds）',
        ['pj-r1', 'pj-r2'].every(id => (healed.revealedCardIds ?? []).includes(id)),
        JSON.stringify(healed.revealedCardIds ?? []))
    check('普济：展示的手牌均为红色 ⇒ 界华佗摸一张牌',
        healer.hand.some(c => c.id === 'pj-draw') && healer.hand.length === 1,
        healer.hand.map(c => c.id))
}

finishChecks('检查')
