/**
 * 塔防 P4a：单局（10 环）进度状态机 + 交互式单层建局入口。
 *
 * 用合成战场验证"环 → 站 → 战斗 → 下一环"的推进与携带（卡池、帅旗耐久、金币），
 * 不跑真实对局；真实对局的胜负口径已在 `_checks-td-battle-play.ts` 与整环分片里锁过。
 */
import { check, finishChecks } from '../../harness'
import {
    addGold,
    advanceStation,
    beginChest,
    beginRingField,
    branchStations,
    chooseBranch,
    chooseChest,
    createTdRun,
    currentStation,
    finishRingField,
    repairFlag,
    ringReadyForBattle,
    takeEventReward,
} from '../../../src/modes/TowerDefense/td-run'
import {
    beginTdLayerBattle,
    collectTdBattleDeck,
} from '../../../src/modes/TowerDefense/td-layer-runner'
import {
    createField,
    deployPhase,
    finishOpeningDeploy,
    raidPhase,
    resolveArrivals,
} from '../../../src/modes/TowerDefense/td-battle'
import { bumpTdRound } from '../../../src/modes/TowerDefense/td-turn'
import {
    closeRingBattle,
    migrateSessionPayload,
    openRingBattle,
    recordFloorBattle,
    TD_RECORD_LIMIT,
    TD_SESSION_VERSION,
    type TdSession,
} from '../../../src/modes/TowerDefense/td-session'
import { EquipmentCardName, type Card, type GameState } from 'sgsoffline-shared'

console.log('[单局推进：站 → 战斗 → 下一环]')
{
    const run = createTdRun(9001, 1)
    check('开局在第 1 环、卡池 8 张、帅旗 10、金币 0',
        run.ring === 1 && run.pool.length === 8 && run.flagHp === 10 && run.gold === 0,
        `${run.ring}/${run.pool.length}/${run.flagHp}/${run.gold}`)
    check('没选分支时不能进战斗', !ringReadyForBattle(run) && currentStation(run) === null, '')
    check('选分支后拿到两站', chooseBranch(run, 0) && branchStations(run).length === 2, String(branchStations(run).length))
    check('重复选分支被拒', !chooseBranch(run, 1), '')
    check('走第一站', advanceStation(run) && currentStation(run) !== null, String(run.stationIndex))
    check('只走一站还不能开打', !ringReadyForBattle(run), '')
    check('走第二站后可以开打', advanceStation(run) && ringReadyForBattle(run), String(run.stationIndex))
    check('走满两站后不能再走', !advanceStation(run), '')

    const field = beginRingField(run)
    check('战场带进了单局卡池', field.pool.length === run.pool.length, `${field.pool.length}`)
    check('战场带进了帅旗耐久', field.flagHp === run.flagHp, `${field.flagHp}`)

    field.phase = 'cleared'
    const out = finishRingField(run, field)
    check('第 1 环清空后进入第 2 环', out.cleared && run.ring === 2, String(run.ring))
    check('普通战役金币 +35', out.gold === 35 && run.gold === 35, String(run.gold))
    check('普通战役清空发一张构筑奖励', out.reward !== null && run.pool.includes(out.reward), String(out.reward?.name))
    check('新环重置分支与站点指针', run.branch === null && run.stationIndex === 0, '')
    check('卡池跨环不丢牌：初始 8 张 + 战斗奖励 1 张', run.pool.length === 9, String(run.pool.length))
}

console.log('[帅旗耐久跨环携带 / 失败即结束]')
{
    const run = createTdRun(9002, 0)
    chooseBranch(run, 1)
    advanceStation(run)
    advanceStation(run)
    const field = beginRingField(run)
    field.phase = 'cleared'
    field.flagHp = 4
    finishRingField(run, field)
    check('帅旗耐久带到下一环', run.flagHp === 4, String(run.flagHp))
    check('帅旗未归零时不结束', !run.over, '')

    chooseBranch(run, 0)
    advanceStation(run)
    advanceStation(run)
    const dead = beginRingField(run)
    dead.flagHp = 0
    finishRingField(run, dead)
    check('帅旗归零 → 单局失败', run.over && !run.won, `${run.over}/${run.won}`)
    check('失败后不再进入下一环', run.ring === 2, String(run.ring))
    check('失败后不能再选分支', !chooseBranch(run, 1), '')
}

console.log('[全程经济：10 环金币 600]')
{
    const run = createTdRun(9003, 1)
    let guard = 0
    while (!run.over && guard++ < 30) {
        chooseBranch(run, 0)
        advanceStation(run)
        advanceStation(run)
        const field = beginRingField(run)
        field.phase = 'cleared'
        finishRingField(run, field)
    }
    check('10 环全部清空后通关', run.won && run.over, `${run.won}/${run.over}`)
    check('金币 = 6×35 + 3×80 + 150 = 600', run.gold === 600, String(run.gold))
    check('记录 10 个清空环', run.clearedRings.length === 10, String(run.clearedRings.length))
}

console.log('[金币与营地]')
{
    const run = createTdRun(9004, 0)
    check('不能花成负数', !addGold(run, -1), '')
    check('加金币', addGold(run, 40) && run.gold === 40, String(run.gold))
    run.flagHp = 6
    repairFlag(run, 3)
    check('营地回复帅旗 3 点', run.flagHp === 9, String(run.flagHp))
    repairFlag(run, 5)
    check('回复不超过上限 10', run.flagHp === 10, String(run.flagHp))
}

console.log('[宝箱：技能三选一]')
{
    const run = createTdRun(9005, 0)
    const poolBefore = run.pool.length
    const candidates = beginChest(run)
    check('宝箱给 3 张候选', candidates.length === 3, String(candidates.length))
    check('3 张候选互不相同', new Set(candidates.map(c => c.skillId)).size === 3,
        candidates.map(c => c.name).join('/'))
    check('候选全是技能卡', candidates.every(c => c.kind === 'skill'), '')
    check('候选带技能原文', candidates.every(c => c.text.length > 0), '')
    check('开箱不进卡池', run.pool.length === poolBefore, String(run.pool.length))
    check('重复开箱拿到同一批候选', beginChest(run) === candidates, '')
    const same = createTdRun(9005, 0)
    check('同种子同环抽到同一批候选',
        beginChest(same).map(c => c.skillId).join('|') === candidates.map(c => c.skillId).join('|'),
        beginChest(same).map(c => c.name).join('/'))

    const chosen = candidates[1]
    check('非候选 id 被拒', !chooseChest(run, 'td_card_999999').ok, '')
    const res = chooseChest(run, chosen.id)
    check('选定后进卡池', res.ok && run.pool.length === poolBefore + 1
        && run.pool[run.pool.length - 1].id === chosen.id, String(run.pool.length))
    check('选定后宝箱关闭', run.chest === null, String(run.chest))
    check('宝箱只能选一次', !chooseChest(run, chosen.id).ok, '')
}

console.log('[未选的宝箱不跨环泄漏]')
{
    const run = createTdRun(9006, 0)
    chooseBranch(run, 0)
    advanceStation(run)
    advanceStation(run)
    beginChest(run)
    const field = beginRingField(run)
    field.phase = 'cleared'
    finishRingField(run, field)
    check('进入下一环时清掉未选的宝箱', run.ring === 2 && run.chest === null, `${run.ring}/${run.chest}`)
    check('新环可以重新开箱', beginChest(run).length === 3, '')
}

console.log('[交互式单层建局入口]')
{
    const state = createField(9100, 1)
    const ally = {
        uid: 'a1', generalId: 'guanyu', name: '关羽', star: 1 as const, enemy: false,
        floor: 'lower' as const, hp: 4, maxHp: 4, contention: 1, speed: 2, skillIds: [], tacticKeys: [],
    }
    const enemy = {
        uid: 'e1', generalId: 'zhangfei', name: '张飞', star: 1 as const, enemy: true,
        floor: 'lower' as const, hp: 4, maxHp: 4, contention: 1, speed: 2, skillIds: [], tacticKeys: [],
    }
    const handoff = beginTdLayerBattle({
        deck: state.publicDeck,
        allies: [ally],
        enemies: [enemy],
        seed: 9100,
        label: '测试层',
    })
    check('建局返回可驱动的会话', Boolean(handoff.session?.state), '')
    check('会话里有两名武将', handoff.session.state.generals.length === 2,
        String(handoff.session.state.generals.length))
    check('settle 可调用（未结算时体力表为空）',
        typeof handoff.settle === 'function', '')
}

console.log('[开场部署：进环先停在部署，不跳过第 1 轮敌袭前的落子]')
{
    const run = createTdRun(9300, 1)
    const session = {
        schemaVersion: TD_SESSION_VERSION, run, field: null, pendingFloors: [], records: [], savedAt: 1,
    } as unknown as TdSession
    const field = openRingBattle(session)
    check('进环停在开场部署：3 费抽 5、尚无敌人',
        field.phase === 'deploy' && field.opening && field.round === 1 && field.fee === 3
        && field.hand.length === 5 && field.units.length === 0,
        `${field.phase}/${field.opening}/${field.fee}/${field.hand.length}/${field.units.length}`)
    finishOpeningDeploy(field)
    check('结束开场部署：未用手牌弃掉、opening 清除',
        !field.opening && field.hand.length === 0 && field.discard.length > 0,
        `${field.opening}/${field.hand.length}/${field.discard.length}`)
    raidPhase(field)
    if ((field.phase as string) !== 'failed') deployPhase(field)
    check('开场后只结算一次第 1 轮敌袭并进入正常部署',
        field.round === 1 && field.phase === 'deploy' && field.hand.length === 5
        && field.log.filter(l => l.includes('轮 · 敌袭')).length === 1,
        `${field.round}/${field.phase}/${field.hand.length}`)

    const run2 = createTdRun(9301, 1)
    const session2 = {
        schemaVersion: TD_SESSION_VERSION, run: run2, field: null, pendingFloors: [], records: [], savedAt: 1,
    } as unknown as TdSession
    const field2 = openRingBattle(session2)
    finishOpeningDeploy(field2)
    field2.flagHp = 1
    raidPhase(field2)
    check('开场后第 1 轮敌袭可打空帅旗', field2.phase === 'failed' && field2.flagHp === 0,
        `${field2.phase}/${field2.flagHp}`)
    closeRingBattle(session2)
    check('敌袭打空帅旗后收环直接结束单局', run2.over && !run2.won, `${run2.over}/${run2.won}`)
}

console.log('[事件资源奖励 / 敌方构筑 / 公有牌堆宝物回收]')
{
    const run = createTdRun(9302, 0)
    const before = run.pool.length
    const cats = ['spellDeploy', 'spellMove', 'equipmentWeapon', 'equipmentArmor', 'tactic', 'extraHand'] as const
    for (const category of cats) {
        const card = takeEventReward(run, category)
        const okKind = category.startsWith('spell')
            ? card?.kind === 'spell'
            : category.startsWith('equipment')
                ? card?.kind === 'equipment'
                : category === 'tactic'
                    ? card?.kind === 'tactic'
                    : card?.kind === 'extraHand'
        const okFamily = category === 'spellMove'
            ? card?.kind === 'spell' && ['yiying', 'tuizhu', 'chefang', 'mingjin'].includes(card.family)
            : category === 'spellDeploy'
                ? card?.kind === 'spell' && !['yiying', 'tuizhu', 'chefang', 'mingjin'].includes(card.family)
                : true
        check(`事件奖励 ${category} 发放对应卡`, Boolean(card && okKind && okFamily), card?.name ?? '空')
    }
    check('事件奖励逐张进军团卡池', run.pool.length === before + cats.length, String(run.pool.length))

    const state = createField(9303, 10)
    state.units.push({
        uid: 'wall', generalId: 'guanyu', name: '守军', star: 1, enemy: false, floor: 'lower',
        hp: 99, maxHp: 99, contention: 99, speed: 2, skillIds: [], tacticKeys: [],
    })
    const strongWave = state.waves.find(w => w.entries.some(e => e.star >= 2))
    if (strongWave) state.round = strongWave.round
    resolveArrivals(state)
    const strongEnemy = state.units.find(u => u.enemy && u.star >= 2)
    check('2★ / 3★ 敌人带战法与装备',
        Boolean(strongEnemy && strongEnemy.tacticKeys.length > 0 && strongEnemy.equipName),
        `${strongEnemy?.tacticKeys.join(',')}/${strongEnemy?.equipName}`)

    const deck = createField(9304, 1).publicDeck
    const deckBefore = deck.length
    const ally = {
        uid: 'a1', generalId: 'guanyu', name: '关羽', star: 1 as const, enemy: false,
        floor: 'lower' as const, hp: 4, maxHp: 4, contention: 1, speed: 2, skillIds: [], tacticKeys: [],
    }
    const enemy = {
        uid: 'e1', generalId: 'zhangfei', name: '张飞', star: 2 as const, enemy: true,
        floor: 'lower' as const, hp: 5, maxHp: 5, contention: 2, speed: 4, skillIds: [],
        tacticKeys: ['pofu'], equipName: EquipmentCardName.QINGGANG_SWORD,
    }
    const handoff = beginTdLayerBattle({ deck, allies: [ally], enemies: [enemy], seed: 9304, label: '构筑测试', kind: 'elite' })
    check('敌方战法转成战斗参数', handoff.enemyTactics.includes('破釜沉舟'), handoff.enemyTactics.join(','))
    check('敌方开局装备落到引擎装备区', Boolean(handoff.session.state.generals[1]?.equip.weapon), '')
    const result = handoff.session.finish()
    const out = handoff.settle(result)
    check('敌方临时装备不污染公有牌堆', out.deck.length === deckBefore, `${deckBefore} → ${out.deck.length}`)
    const roundState = handoff.session.state
    const roundBefore = roundState.roundState.roundNumber
    const serialBefore = roundState.roundSerial ?? 0
    bumpTdRound(roundState)
    check('塔防轮次推进同步 roundNumber 与 roundSerial',
        roundState.roundState.roundNumber === roundBefore + 1
        && (roundState.roundSerial ?? 0) === serialBefore + 1,
        `${roundBefore}→${roundState.roundState.roundNumber}/${serialBefore}→${roundState.roundSerial}`)

    const under = { id: 'under1', name: '杀' } as unknown as Card
    const treasure = { id: 'treasure1', name: '木牛流马', underCards: [under] } as unknown as Card
    const fake = {
        deck: [], discard: [], generals: [{ hand: [], judgeZone: [], equip: { treasure } }],
    } as unknown as GameState
    const collected = collectTdBattleDeck(fake)
    check('宝物与木牛流马下的牌都收回公有牌堆',
        collected.some(c => c.id === 'treasure1') && collected.some(c => c.id === 'under1')
        && (treasure.underCards?.length ?? 0) === 0,
        collected.map(c => c.id).join(','))
}

console.log('[存档迁移：版本号与缺字段补默认]')
{
    const run = createTdRun(9200, 3)
    // v1 存档：没有 schemaVersion / records，也没有宝箱、商店、公有牌堆（它们是后加的）
    const legacy = { run: JSON.parse(JSON.stringify(run)) as unknown as Record<string, unknown>, field: null, pendingFloors: [], savedAt: 1 }
    delete legacy.run.chest
    delete legacy.run.shop
    delete legacy.run.shopBought
    delete legacy.run.publicDeck
    const migrated = migrateSessionPayload(legacy)!
    check('v1 存档能迁移到当前版本',
        migrated !== null && migrated.schemaVersion === TD_SESSION_VERSION,
        String(migrated?.schemaVersion))
    check('缺的宝箱 / 商店 / 已购字段补成默认',
        migrated.run.chest === null && migrated.run.shop === null && Array.isArray(migrated.run.shopBought),
        '')
    check('缺的公有牌堆按标准牌堆补上',
        Array.isArray(migrated.run.publicDeck) && migrated.run.publicDeck.length > 0,
        String(migrated.run.publicDeck?.length ?? 0))
    check('缺的战斗记录补成空表', Array.isArray(migrated.records) && migrated.records.length === 0, '')
    check('迁移保留原难度', migrated.run.difficulty === 3, String(migrated.run.difficulty))

    const oldField = createField(9201, 1)
    oldField.opening = true
    delete (oldField as unknown as Record<string, unknown>).opening
    const migratedField = migrateSessionPayload({ ...legacy, schemaVersion: 2, field: oldField })!
    check('v2 旧战场补 opening=false', migratedField.field?.opening === false,
        String(migratedField.field?.opening))

    // 版本超前的存档不能被降级覆盖
    const future = { ...legacy, schemaVersion: TD_SESSION_VERSION + 1 }
    check('版本超前的存档读回 null', migrateSessionPayload(future) === null, '')
    // 结构不可用（没有地图）同样拒绝
    check('没有地图的存档读回 null', migrateSessionPayload({ run: {} }) === null, '')

    // 已有记录要原样保留，并受条数上限约束
    const session = { ...migrated, records: [] as unknown[] }
    for (let i = 0; i < TD_RECORD_LIMIT + 5; i++) {
        recordFloorBattle(session as never, {
            ring: 1, round: i, floor: 'lower', floorLabel: '下层',
            allies: 1, stars: 1, cleared: true, flagHp: 10,
        })
    }
    check('战斗记录超过上限时只留最近一批',
        session.records.length === TD_RECORD_LIMIT,
        String(session.records.length))
    const reRead = migrateSessionPayload(JSON.parse(JSON.stringify(session)))!
    check('记录能随存档读回', reRead.records.length === TD_RECORD_LIMIT, String(reRead.records.length))
}

finishChecks('塔防单局')
