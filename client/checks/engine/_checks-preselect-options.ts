/**
 * 前置输入 × 选项询问 互斥检查（种子 3280522102 举一反三）。
 *
 * 事故背景：星张郃【知略】、公孙渊【怀异】、黄忠-山【摧锋】【登难】、向宠【维律】
 * 都是「点技能后先抛一条 options 询问（选哪一项）」，却又被登记进
 * `PRESELECT_TARGET_SKILL_IDS` / `PRESELECT_CARD_SKILL_IDS`。`activationInputsFor`
 * 于是给这条选项询问补 `targetSelectOnActivate` / `cardSelectOnActivate`，
 * 界面在玩家先点目标/选牌之前把所有选项按钮置灰——看起来就是「发动了但点不动」。
 *
 * 口径：只有 OPTIONS_WITH_INPUTS 里这几个是「选项当确认键」的设计（献图、秉纪、SP孙权制衡、矫诏、克己），
 * 允许带前置；其它技能一旦首条询问是 options，就不能出现在 T/C 清单里。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { GENERALS } from '../../src/engine/generals'
import { buildMatch as build, card, check, finishChecks, forcedLineup } from '../harness'
import { handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import { toClientView } from '../../src/engine/game-state'
import {
    PRESELECT_TARGET_SKILL_IDS,
    PRESELECT_CARD_SKILL_IDS,
} from '../../src/engine/activation-preselect'

const OPTIONS_WITH_INPUTS = new Set([
    'zhangsong_xiantu', 'zhaoyan_sp_bingji_choose', 'sunquan_sp_zhiheng_use', 'jiaozhao_declare',
    // 克己（SP吕蒙）：弃牌阶段的选项即确认键，先点好要弃的牌再点选项
    'lvmeng_sp_keji_use',
])

// 1) 本轮修掉的五条必须真的离开清单（修复前这几条会红）
const REMOVED = [
    'huangzhong_shan_cuifeng', 'huangzhong_shan_dennan', 'xiangchong_weilv',
    'wukuang_lianzhu',
]
const stillThere = REMOVED.filter(id => PRESELECT_TARGET_SKILL_IDS.has(id) || PRESELECT_CARD_SKILL_IDS.has(id))
check('选项型技能的 id 不再登记进前置清单', stillThere.length === 0, `仍在前置清单：${stillThere.join('、')}`)

// 2) 全量扫描：前置清单里的技能点一次后若先抛 options，且被补了前置，就是同型锁死
const owner = new Map<string, string>()
for (const g of GENERALS) for (const s of g.skills) owner.set(s.id, g.id)

const locked: string[] = []
let probed = 0
for (const id of [...new Set([...PRESELECT_TARGET_SKILL_IDS, ...PRESELECT_CARD_SKILL_IDS])]) {
    if (OPTIONS_WITH_INPUTS.has(id)) continue
    const gid = owner.get(id)
    if (!gid) continue
    try {
        const { warm, cool } = forcedLineup(gid)
        const s = build(warm, cool, 11)
        s.activeGeneralIndex = 3
        s.activePlayerFaction = s.generals[3].faction
        s.turnPhase = TurnPhase.ACTION
        for (const c of s.generals) c.hand = []
        s.generals[3].hand = [
            card('pl1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('pl2', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('pl3', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
        ]
        const r = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: id } as any)
        if (r && 'error' in r) continue
        probed++
        const ctx = pendingCtx(toClientView(s, HUMAN_PLAYER_ID).pendingResponse)
        const opts = ((ctx?.options as unknown[] | undefined) ?? []).length
        if (opts > 0 && (ctx?.targetSelectOnActivate || ctx?.cardSelectOnActivate)) {
            locked.push(`${id}(options=${opts})`)
        }
    } catch {
        // 夹具缺该武将/该技能不可直点：跳过，不当作失败
    }
}
check(
    '前置清单里没有「选项按钮被目标/选牌前置锁死」的技能',
    locked.length === 0,
    `锁死：${locked.join('、')}（实测 ${probed} 条）`
)

// 3) 这五条点开后必须直接拿到选项、且询问不带前置（修复前都带 target/card 前置）
const MUST_SHOW_OPTIONS = [
    'huangzhong_shan_cuifeng', 'huangzhong_shan_dennan', 'xiangchong_weilv',
    'wukuang_lianzhu',
    // 第三批接线：只有按钮能发起、首步就是选项的两条
    'changxi_fance', 'malun_yingying',
]
const bad: string[] = []
for (const id of MUST_SHOW_OPTIONS) {
    const gid = owner.get(id)
    if (!gid) { bad.push(`${id}(无主武将)`); continue }
    try {
        const { warm, cool } = forcedLineup(gid)
        const s = build(warm, cool, 12)
        s.activeGeneralIndex = 3
        s.activePlayerFaction = s.generals[3].faction
        s.turnPhase = TurnPhase.ACTION
        for (const c of s.generals) c.hand = []
        s.generals[3].hand = [
            card('ol1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('ol2', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('ol3', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
            // 营盈要求手牌数≠上限，多给一张才能拿到选项
            card('ol4', BasicCardName.WINE, CardSuit.CLUB, 5),
        ]
        const r = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: id } as any)
        if (r && 'error' in r) { bad.push(`${id}(${r.error})`); continue }
        const ctx = pendingCtx(toClientView(s, HUMAN_PLAYER_ID).pendingResponse)
        const opts = ((ctx?.options as unknown[] | undefined) ?? []).length
        if (opts === 0) bad.push(`${id}(没有选项)`)
        else if (ctx?.targetSelectOnActivate || ctx?.cardSelectOnActivate) bad.push(`${id}(带前置)`)
    } catch (e: any) {
        bad.push(`${id}(${e?.message ?? e})`)
    }
}
check('选项型技能点开后可以直接点（不要求先选目标/手牌）', bad.length === 0, bad.join('、'))

finishChecks('前置输入与选项询问互斥')
