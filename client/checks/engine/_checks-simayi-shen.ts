/**
 * 神司马懿·极略·完杀（新版）：
 * 「当一名未处于濒死状态的角色于你的回合内使用【桃】时，你可以取消之。」
 *
 * 修复前：进濒死就自动移去 1 枚“忍”并封锁【桃】+ 压制非锁定技，没有发动时机，也不问本人。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { grantJilue } from '../../src/engine/game-actions/skill-side-effects'
import { isSkillSuppressedByWansha } from '../../src/engine/skill-state'
import { pendingCtx } from '../../src/engine/pending-context'

const logText = (s: any) => s.log.map((l: any) => l.text ?? '').join('\n')

/** 造一个「某角色正在用【桃】救濒死者」的求桃询问 */
function setupPeachAsk(seed: number, rescuerPos: number) {
    const s = build(['simayi_shen', 'caocao', 'guojia'], ['zhoufei_jie', 'sunquan', 'zhenji'], seed)
    const owner = s.generals[3]
    grantJilue(s, owner)
    owner.renjieMarks = 3
    s.activeGeneralIndex = 3
    const dying = s.generals[0]
    dying.hp = 0
    const rescuer = s.generals[rescuerPos]
    const peach = card('p-' + seed, BasicCardName.PEACH, CardSuit.HEART, 3)
    rescuer.hand = [peach]
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: rescuerPos,
        context: {
            dyingGeneralIndex: 0,
            attackerGeneralIndex: 3,
            remainingAskers: [],
            neededHp: 1,
        },
    }]
    return { s, owner, dying, rescuer, peach }
}

{
    // ── 非濒死角色用桃救人：先问神司马懿是否取消 ──
    const { s, owner, dying, rescuer } = setupPeachAsk(4201, 4)
    handleRespond(s, rescuer.playerId, { action: 'peach', cardId: 'p-4201' } as any)
    const ctx = pendingCtx(s.pendingResponseQueue[0])
    check('完杀：非濒死角色在神司马懿回合用【桃】时先问是否取消',
        s.pendingResponseQueue[0]?.targetGeneralIndex === 3
        && ctx?.skillId === 'simayi_shen_wansha'
        && ((ctx?.options as { action: string }[]) ?? []).some(o => o.action === 'cancel'), ctx)
    check('完杀：询问时【桃】还没结算（濒死者仍是 0 血）', dying.hp === 0, dying.hp)

    handleRespond(s, owner.playerId, { action: 'cancel' } as any)
    check('完杀：取消后【桃】进弃牌堆，濒死者血量不变',
        dying.hp === 0 && s.discard.some((c: any) => c.id === 'p-4201')
        && rescuer.hand.length === 0, `hp=${dying.hp} hand=${rescuer.hand.length}`)
    check('完杀：取消要移去 1 枚“忍”', owner.renjieMarks === 2, owner.renjieMarks)
    check('完杀：取消后仍有求桃询问（还能用第二张桃）',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_SAVE_ASK),
        s.pendingResponseQueue.map((p: any) => p.type))
    check('完杀：取消时写日志', logText(s).includes('【完杀】取消'), logText(s))
    check('完杀：新版不再压制濒死期间的非锁定技', isSkillSuppressedByWansha(s, rescuer) === false,
        isSkillSuppressedByWansha(s, rescuer))
}

{
    // ── 不取消：这张【桃】照常结算，且同一张牌不再弹第二次 ──
    const { s, owner, dying, rescuer } = setupPeachAsk(4202, 4)
    handleRespond(s, rescuer.playerId, { action: 'peach', cardId: 'p-4202' } as any)
    check('完杀：询问已入队',
        pendingCtx(s.pendingResponseQueue[0])?.skillId === 'simayi_shen_wansha',
        pendingCtx(s.pendingResponseQueue[0]))
    handleRespond(s, owner.playerId, { action: 'decline' } as any)
    check('完杀：不取消则【桃】正常生效',
        dying.hp === 1 && rescuer.hand.length === 0, `hp=${dying.hp} hand=${rescuer.hand.length}`)
    check('完杀：不取消后不再重复询问',
        !s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'simayi_shen_wansha'),
        s.pendingResponseQueue.map((p: any) => p.type))
}

{
    // ── 濒死者本人用【桃】自救：不属于「非濒死角色」，不问 ──
    const { s, dying } = setupPeachAsk(4203, 0)
    dying.hand = [card('p-self', BasicCardName.PEACH, CardSuit.HEART, 5)]
    handleRespond(s, dying.playerId, { action: 'peach', cardId: 'p-self' } as any)
    check('完杀：濒死角色自救不弹取消询问',
        !s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'simayi_shen_wansha'),
        s.pendingResponseQueue.map((p: any) => p.type ?? pendingCtx(p).skillId))
    check('完杀：自救的【桃】正常生效', dying.hp === 1, dying.hp)
}

{
    // ── 不是神司马懿的回合：不问 ──
    const { s, rescuer } = setupPeachAsk(4204, 4)
    s.activeGeneralIndex = 1
    handleRespond(s, rescuer.playerId, { action: 'peach', cardId: 'p-4204' } as any)
    check('完杀：不在神司马懿回合内不弹取消询问',
        !s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'simayi_shen_wansha'),
        s.pendingResponseQueue.map((p: any) => p.type))
}

{
    // ── 没有“忍”：不能取消，直接放行 ──
    const { s, owner, dying, rescuer } = setupPeachAsk(4205, 4)
    owner.renjieMarks = 0
    handleRespond(s, rescuer.playerId, { action: 'peach', cardId: 'p-4205' } as any)
    check('完杀：没有“忍”就不弹取消询问',
        !s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'simayi_shen_wansha'),
        s.pendingResponseQueue.map((p: any) => p.type))
    check('完杀：没有“忍”时【桃】正常生效', dying.hp === 1, dying.hp)
}

{
    // ── “视为使用【桃】”接入：活墨 ──
    const s = build(['simayi_shen', 'zhongyao', 'guojia'], ['zhoufei_jie', 'sunquan', 'zhenji'], 4206)
    const owner = s.generals[3]
    grantJilue(s, owner)
    owner.renjieMarks = 2
    s.activeGeneralIndex = 3
    const dying = s.generals[0]
    dying.hp = 0
    const rescuer = s.generals[4]
    rescuer.hand = [card('hm-1', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK)]
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }]
    const hmRes = handleRespond(s, rescuer.playerId, { action: 'huomo', cardId: 'hm-1' } as any)
    const hmCtx = pendingCtx(s.pendingResponseQueue[0])
    check('完杀：活墨视为使用【桃】也会问是否取消',
        hmCtx?.skillId === 'simayi_shen_wansha' && String(hmCtx?.description ?? '').includes('活墨'), hmRes ?? hmCtx)
    handleRespond(s, owner.playerId, { action: 'cancel' } as any)
    check('完杀：取消活墨后不回血、牌不被消耗、不耗“忍”以外的代价',
        dying.hp === 0 && rescuer.hand.some((c: any) => c.id === 'hm-1') && owner.renjieMarks === 1,
        `hp=${dying.hp} hand=${rescuer.hand.length} ren=${owner.renjieMarks}`)
}

{
    // ── “视为使用【桃】”接入：急救 ──
    const s = build(['simayi_shen', 'huatuo', 'guojia'], ['zhoufei_jie', 'sunquan', 'zhenji'], 4207)
    const owner = s.generals[3]
    grantJilue(s, owner)
    owner.renjieMarks = 1
    s.activeGeneralIndex = 3
    const dying = s.generals[0]
    dying.hp = 0
    const rescuer = s.generals[4]
    const red = card('jj-1', BasicCardName.ATTACK, CardSuit.HEART, 8)
    rescuer.hand = [red]
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }]
    handleRespond(s, rescuer.playerId, { action: 'jijiu', cardId: 'jj-1' } as any)
    const jjCtx = pendingCtx(s.pendingResponseQueue[0])
    check('完杀：急救视为使用【桃】也会问是否取消',
        jjCtx?.skillId === 'simayi_shen_wansha' && String(jjCtx?.description ?? '').includes('急救'), jjCtx)
    handleRespond(s, owner.playerId, { action: 'cancel' } as any)
    check('完杀：取消急救后不回血且红牌留在手里',
        dying.hp === 0 && rescuer.hand.some((c: any) => c.id === 'jj-1') && owner.renjieMarks === 0,
        `hp=${dying.hp} hand=${rescuer.hand.length} ren=${owner.renjieMarks}`)
}

{
    // ── “视为使用【桃】”接入：嚣翻（从牌堆底取实际【桃】，走正常用桃流程） ──
    const s = build(['simayi_shen', 'pengyang', 'guojia'], ['zhoufei_jie', 'sunquan', 'zhenji'], 4208)
    const owner = s.generals[3]
    grantJilue(s, owner)
    owner.renjieMarks = 2
    s.activeGeneralIndex = 3
    const dying = s.generals[0]
    dying.hp = 0
    const rescuer = s.generals[4]
    s.deck = [card('xf-1', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const ask = {
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 4,
        context: {
            skillId: 'pengyang_xiaofan_respond', skillName: '嚣翻',
            pengyang_xiaofan_cardIds: ['xf-1'],
        },
    } as any, ask as any]
    handleRespond(s, rescuer.playerId, { action: 'xf-1' } as any)
    check('完杀：嚣翻取出的【桃】也会问是否取消',
        pendingCtx(s.pendingResponseQueue[0])?.skillId === 'simayi_shen_wansha',
        pendingCtx(s.pendingResponseQueue[0]))
    handleRespond(s, owner.playerId, { action: 'cancel' } as any)
    check('完杀：取消嚣翻的【桃】后不回血、牌进弃牌堆、扣 1 枚“忍”',
        dying.hp === 0 && s.discard.some((c: any) => c.id === 'xf-1')
        && owner.renjieMarks === 1 && s.deck.length === 0,
        `hp=${dying.hp} ren=${owner.renjieMarks} deck=${s.deck.length}`)
}

{
    // ── “视为使用【桃】”接入：奋剑②（夏侯荣） ──
    const s = build(['simayi_shen', 'xiahourong', 'guojia'], ['zhoufei_jie', 'sunquan', 'zhenji'], 4209)
    const owner = s.generals[3]
    grantJilue(s, owner)
    owner.renjieMarks = 2
    s.activeGeneralIndex = 3
    const dying = s.generals[0]
    dying.hp = 0
    const rescuer = s.generals[4]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 4,
        context: { skillId: 'xiahourong_fenjian', xiahourong_fenjian_dyingIndex: 0 },
    } as any, {
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 5,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    } as any]
    handleRespond(s, rescuer.playerId, { action: 'confirm' } as any)
    check('完杀：奋剑视为使用【桃】时先问是否取消',
        pendingCtx(s.pendingResponseQueue[0])?.skillId === 'simayi_shen_wansha_fenjian'
        && String(pendingCtx(s.pendingResponseQueue[0])?.description ?? '').includes('奋剑'),
        pendingCtx(s.pendingResponseQueue[0]))
    handleRespond(s, owner.playerId, { action: 'cancel' } as any)
    check('完杀：取消奋剑后不回血、扣 1 枚“忍”',
        dying.hp === 0 && owner.renjieMarks === 1, `hp=${dying.hp} ren=${owner.renjieMarks}`)
}

{
    // 不取消：奋剑照常结算（体力+1，代价记在本回合）
    const s = build(['simayi_shen', 'xiahourong', 'guojia'], ['zhoufei_jie', 'sunquan', 'zhenji'], 4210)
    const owner = s.generals[3]
    grantJilue(s, owner)
    owner.renjieMarks = 2
    s.activeGeneralIndex = 3
    const dying = s.generals[0]
    dying.hp = 0
    const rescuer = s.generals[4]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 4,
        context: { skillId: 'xiahourong_fenjian', xiahourong_fenjian_dyingIndex: 0 },
    } as any, {
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 5,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    } as any]
    handleRespond(s, rescuer.playerId, { action: 'confirm' } as any)
    handleRespond(s, owner.playerId, { action: 'decline' } as any)
    check('完杀：不取消奋剑则正常回血、不扣“忍”',
        dying.hp === 1 && owner.renjieMarks === 2, `hp=${dying.hp} ren=${owner.renjieMarks}`)
}

finishChecks('神司马懿 极略·完杀')
