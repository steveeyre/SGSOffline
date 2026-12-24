/**
 * 条款补断（第九批 · N 的第二批）：邓芝【修好】、界全琮【邀名】、夏侯惇-竞【清俭】、闪朱儁【拒降】。
 *
 * 四个都是「每回合限一次」，但记法完全不同，正好覆盖自有字段的三种流派：
 *   修好 `xiuhaoTurn`      —— 确认时才写，拒绝不消耗
 *   邀名 `yaomingTurn`      —— 询问时就写（选目标即发动，没有取消）
 *   清俭 `skillsUsedThisTurn` —— 回合级共享数组，靠回合开始清空
 *   拒降 `jujiangTurn`      —— 确认时才写
 *
 * 这一批要钉的不是「有没有次数」，而是「拒绝算不算用掉」：写错成询问即消耗，
 * 会让玩家点一次"不发动"就整回合报废，而这种错只有真按拒绝路径跑一遍才看得见。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { triggerQingjian } from '../../src/engine/game-actions/xiahoudun-skills'
import { maybeZhujunShanJujiang } from '../../src/engine/game-actions/wangyun-zu-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

const handTotal = (s: any): number => s.generals.reduce((n: number, g: any) => n + g.hand.length, 0)

console.log('[邓芝·修好：拒绝不消耗次数]')
{
    const s: any = build(['dengzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const dz = s.generals[3]
    const cc = s.generals[0]
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    dz.hp = 3
    dz.maxHp = 3
    dz.xiuhaoTurn = undefined
    s.deck = [
        card('xh-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xh-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('xh-d3', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('xh-d4', BasicCardName.PEACH, CardSuit.SPADE, 5),
    ]

    dealDamage(s, cc, dz, 1)
    check('修好：受到其他角色伤害时询问，询问阶段还没记次数',
        pendings(s, 'dengzhi_xiuhao') === 1 && dz.xiuhaoTurn === undefined,
        `pending=${pendings(s, 'dengzhi_xiuhao')} xiuhaoTurn=${dz.xiuhaoTurn}`)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('修好：拒绝后伤害照常结算，且不记本回合已用',
        dz.hp === 2 && dz.xiuhaoTurn === undefined,
        `hp=${dz.hp} xiuhaoTurn=${dz.xiuhaoTurn}`)

    s.pendingResponseQueue = []
    dealDamage(s, cc, dz, 1)
    check('修好：拒绝过还能在本回合再被问（拒绝不算用掉一次）',
        pendings(s, 'dengzhi_xiuhao') === 1, `pending=${pendings(s, 'dengzhi_xiuhao')}`)

    const ccBefore = cc.hand.length
    const hpBefore = dz.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('修好：确认后防止此次伤害、来源摸两张、记下本回合已用',
        dz.hp === hpBefore && dz.xiuhaoTurn === 3 && cc.hand.length === ccBefore + 2,
        `hp=${dz.hp} xiuhaoTurn=${dz.xiuhaoTurn} cc=${ccBefore}->${cc.hand.length}`)

    s.pendingResponseQueue = []
    dealDamage(s, cc, dz, 1)
    check('修好：同一回合不再询问', pendings(s, 'dengzhi_xiuhao') === 0,
        `pending=${pendings(s, 'dengzhi_xiuhao')} xiuhaoTurn=${dz.xiuhaoTurn}`)

    s.turnSerial = 4
    s.pendingResponseQueue = []
    dealDamage(s, cc, dz, 1)
    check('修好：换一个回合恢复可问', pendings(s, 'dengzhi_xiuhao') === 1,
        `pending=${pendings(s, 'dengzhi_xiuhao')} xiuhaoTurn=${dz.xiuhaoTurn}`)
}

console.log('[界全琮·邀名：询问即算发动，同回合第二次伤害不再问]')
{
    const s: any = build(['quancong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const qc = s.generals[3]
    const cc = s.generals[0]
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    qc.hp = 3
    qc.maxHp = 3
    qc.yaomingTurn = undefined

    dealDamage(s, cc, qc, 1)
    check('邀名：受到伤害后询问，并在询问时就记下本回合已用',
        pendings(s, 'quancong_yaoming') === 1 && qc.yaomingTurn === 7,
        `pending=${pendings(s, 'quancong_yaoming')} yaomingTurn=${qc.yaomingTurn}`)

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('邀名：选目标后询问被清掉（不是点了没反应）',
        pendings(s, 'quancong_yaoming') === 0, `pending=${pendings(s, 'quancong_yaoming')}`)

    s.pendingResponseQueue = []
    dealDamage(s, cc, qc, 1)
    check('邀名：同一回合第二次伤害不再询问', pendings(s, 'quancong_yaoming') === 0,
        `pending=${pendings(s, 'quancong_yaoming')} yaomingTurn=${qc.yaomingTurn}`)

    s.turnSerial = 8
    qc.hp = 3
    s.pendingResponseQueue = []
    dealDamage(s, cc, qc, 1)
    check('邀名：换一个回合恢复可问', pendings(s, 'quancong_yaoming') === 1,
        `pending=${pendings(s, 'quancong_yaoming')} yaomingTurn=${qc.yaomingTurn}`)
}

console.log('[夏侯惇-竞·清俭：只用回合级 skillsUsedThisTurn 计次]')
{
    const s: any = build(['xiahoudun_jing', 'caocao', 'zhenji'], ['guojia', 'huatuo', 'sunquan'])
    const xh = s.generals[3]
    s.turnSerial = 11
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    xh.skillsUsedThisTurn = []
    xh.hand = [card('qj-1', BasicCardName.PEACH, CardSuit.HEART, 3)]

    triggerQingjian(s, xh)
    check('清俭：自己回合、摸牌阶段外获得牌后询问',
        pendings(s, 'xiahoudun_qingjian') === 1, `pending=${pendings(s, 'xiahoudun_qingjian')}`)

    const before = handTotal(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('清俭：确认后把牌交给同阵营队友、手牌总数不变、记下本回合已用',
        xh.skillsUsedThisTurn.includes('xiahoudun_qingjian') && handTotal(s) === before
        && xh.hand.length === 0,
        `used=${xh.skillsUsedThisTurn.join(',')} total=${before}->${handTotal(s)} hand=${xh.hand.length}`)

    s.pendingResponseQueue = []
    xh.hand = [card('qj-2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    triggerQingjian(s, xh)
    check('清俭：同一回合不再询问', pendings(s, 'xiahoudun_qingjian') === 0,
        `pending=${pendings(s, 'xiahoudun_qingjian')} used=${xh.skillsUsedThisTurn.join(',')}`)

    s.pendingResponseQueue = []
    xh.skillsUsedThisTurn = []
    triggerQingjian(s, xh)
    check('清俭：回合级标记清空后恢复可问（说明靠回合开始清空、不靠永久的"已用"）',
        pendings(s, 'xiahoudun_qingjian') === 1, `pending=${pendings(s, 'xiahoudun_qingjian')}`)

    s.pendingResponseQueue = []
    xh.skillsUsedThisTurn = []
    s.turnPhase = TurnPhase.DRAW
    triggerQingjian(s, xh)
    check('清俭：摸牌阶段内获得牌不询问', pendings(s, 'xiahoudun_qingjian') === 0,
        `phase=${s.turnPhase}`)

    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    triggerQingjian(s, xh)
    check('清俭：不是自己的回合不询问（文本是「于你的摸牌阶段外获得牌后」）',
        pendings(s, 'xiahoudun_qingjian') === 0, `active=${s.activeGeneralIndex}`)
}

console.log('[闪朱儁·拒降：拒绝不弃牌、不消耗次数]')
{
    const s: any = build(['zhujun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const zj = s.generals[3]
    s.turnSerial = 21
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    zj.jujiangTurn = undefined
    const c1 = card('jj-1', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    zj.hand.push(c1)

    maybeZhujunShanJujiang(s, zj, [c1])
    check('拒降：摸牌阶段外获得牌后询问，询问阶段还没记次数',
        pendings(s, 'zhujun_shan_jujiang') === 1 && zj.jujiangTurn === undefined,
        `pending=${pendings(s, 'zhujun_shan_jujiang')} jujiangTurn=${zj.jujiangTurn}`)

    const discardBefore = s.discard.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('拒降：拒绝后不弃牌、不记本回合已用',
        zj.hand.some((c: any) => c.id === 'jj-1') && zj.jujiangTurn === undefined
        && s.discard.length === discardBefore,
        `hand=${zj.hand.length} jujiangTurn=${zj.jujiangTurn} discard=${discardBefore}->${s.discard.length}`)

    s.pendingResponseQueue = []
    const c2 = card('jj-2', BasicCardName.ATTACK, CardSuit.HEART, 6)
    zj.hand.push(c2)
    maybeZhujunShanJujiang(s, zj, [c2])
    check('拒降：拒绝过还能在本回合再被问', pendings(s, 'zhujun_shan_jujiang') === 1,
        `pending=${pendings(s, 'zhujun_shan_jujiang')}`)

    const slashBefore = s.generals[s.activeGeneralIndex].extraSlashCount ?? 0
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('拒降：确认后弃掉这些牌、当前回合角色【杀】次数+1、记下本回合已用',
        zj.jujiangTurn === 21 && !zj.hand.some((c: any) => c.id === 'jj-2')
        && (s.generals[s.activeGeneralIndex].extraSlashCount ?? 0) === slashBefore + 1,
        `jujiangTurn=${zj.jujiangTurn} hand=${zj.hand.length} slash=${s.generals[s.activeGeneralIndex].extraSlashCount}`)

    s.pendingResponseQueue = []
    const c3 = card('jj-3', BasicCardName.ATTACK, CardSuit.CLUB, 7)
    zj.hand.push(c3)
    maybeZhujunShanJujiang(s, zj, [c3])
    check('拒降：同一回合不再询问', pendings(s, 'zhujun_shan_jujiang') === 0,
        `pending=${pendings(s, 'zhujun_shan_jujiang')} jujiangTurn=${zj.jujiangTurn}`)

    s.turnSerial = 22
    s.pendingResponseQueue = []
    maybeZhujunShanJujiang(s, zj, [c3])
    check('拒降：换一个回合恢复可问', pendings(s, 'zhujun_shan_jujiang') === 1,
        `pending=${pendings(s, 'zhujun_shan_jujiang')} jujiangTurn=${zj.jujiangTurn}`)
}

finishChecks('条款补断第九批（修好 / 邀名 / 清俭 / 拒降）')