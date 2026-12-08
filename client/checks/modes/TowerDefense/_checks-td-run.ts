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
} from '../../../src/modes/TowerDefense/td-run'
import { beginTdLayerBattle } from '../../../src/modes/TowerDefense/td-layer-runner'
import { createField } from '../../../src/modes/TowerDefense/td-battle'
import {
    migrateSessionPayload,
    recordFloorBattle,
    TD_RECORD_LIMIT,
    TD_SESSION_VERSION,
    type TdSession,
} from '../../../src/modes/TowerDefense/td-session'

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
    check('新环重置分支与站点指针', run.branch === null && run.stationIndex === 0, '')
    check('卡池跨环不丢牌', run.pool.length === 8, String(run.pool.length))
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
