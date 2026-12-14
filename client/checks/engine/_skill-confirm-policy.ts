/**
 * 技能确认策略的定点断言：纯收益技能必须 confirm（对应痛点「武将不会用」）。
 *
 * 背景：respondSkillActivateConfirm 对没有分支的技能一律走默认 decline，等于每次询问都放弃。
 * 天妒在 12 局自对弈里 7 次询问 7 次放弃，是第一个被证实的错手（改前 0/7、改后 4/4）。
 * 自对弈抽到指定武将的概率太低，这里直接构造询问，不依赖阵容。
 *
 * 反例一并断言：会帮到敌方或自带代价的技能必须保持 decline，防止后来者顺手放宽。
 *
 * 用法：npm run check -- skill-confirm
 */
import { buildMatch, card, check, finishChecks } from '../harness'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond/skill-activate-confirm'
import { respondChooseTarget } from '../../src/engine/ai-respond-targets'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { maybeQianya } from '../../src/engine/game-actions/card-play'
import { CardCategory } from 'sgsoffline-shared'

const state = buildMatch(['liubei', 'zhangfei', 'zhenji'], ['sunquan', 'caocao', 'machao'])
const seat = 0
state.generals[seat].alive = true

function ask(skillId: string): string {
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId, { skillId } as any, seat, payload)
    return String(payload.action)
}

/** 零代价、无副作用、不需要 AI 附参的技能，任何局势下发动都不亏 */
const PURE_GAIN = [
    'guojia_tiandu',
    'guojia_jie_tiandu',
    'xizhicai_tiandu',
    'caoying_xingshang',
    'liujinliupei_qixin',
    'lukang_zhuwei',
]
for (const id of PURE_GAIN) {
    const got = ask(id)
    check(`${id} 纯收益应发动`, got === 'confirm', `实际 ${got}`)
}

/** 有代价或收益可能归敌方的技能，必须保持默认放弃 */
const NOT_PURE_GAIN = [
    // 筑围的后续：给当前回合角色加杀上限与手牌上限，当前回合可能是敌方
    'lukang_zhuwei_buff',
    // 顽抗：回血摸牌换来「抗」未清则阵亡
    'chunyuqiong_mou_wankang',
]
for (const id of NOT_PURE_GAIN) {
    const got = ask(id)
    check(`${id} 有代价，应保持放弃`, got === 'decline', `实际 ${got}`)
}

// 修好（邓芝）不是无条件发动：收益归伤害来源，要按敌我分野与是否致死分流。
// 座位：0 = 自方（受询问者）、1/2 = 自方队友、3/4/5 = 敌方（buildMatch 的 aiIds 在前）。
const FRIENDLY_ATTACKER = 1
const ENEMY_ATTACKER = 3
function askXiuhao(attackerIndex: number, targetIndex: number, amount = 1): string {
    const payload: any = {}
    const ctx: any = {
        skillId: 'dengzhi_xiuhao',
        dengzhi_xiuhao_attackerIndex: attackerIndex,
        dengzhi_xiuhao_targetIndex: targetIndex,
        dengzhi_xiuhao_amount: amount,
    }
    respondSkillActivateConfirm(state, state.generals[seat].playerId, ctx, seat, payload)
    return String(payload.action)
}

check('修好：自方是伤害来源（打得动对手）应发动', askXiuhao(FRIENDLY_ATTACKER, ENEMY_ATTACKER) === 'confirm', '队友打敌方、非致死')
check('修好：这笔伤害本来能打死敌方，不换', askXiuhao(FRIENDLY_ATTACKER, ENEMY_ATTACKER, 5) === 'decline', '队友打敌方、致死')
check('修好：敌方造成伤害且不致死，不发动', askXiuhao(ENEMY_ATTACKER, 0) === 'decline', '敌方打自己、非致死')
check('修好：敌方这一下会打死自己，发动换命', askXiuhao(ENEMY_ATTACKER, 0, 5) === 'confirm', '敌方打自己、致死')
check('修好：敌方互打，不替敌方补牌', askXiuhao(ENEMY_ATTACKER, 4) === 'decline', '敌方打敌方')

// 反馈 / 刚烈：收益只对着敌方。伤害来源可能是被【万箭齐发】波及的队友，
// 那两张牌（反馈拿牌、刚烈逼弃）都等于自损，必须按来源阵营分流。
// 座位约定同 buildMatch：0 是受询问者（冷方），1/2 冷方队友，3/4/5 暖方敌人。
function askFankui(sourceIndex: number): string {
    state.generals[sourceIndex].hand = [card(`src_${sourceIndex}`, 'attack', 'spade', 1)]
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'simayi_fankui', sourceGeneralIndex: sourceIndex } as any, seat, payload)
    return String(payload.action)
}
function askGanglie(attackerIndex: number): string {
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'xiahoudun_ganglie', attackerGeneralIndex: attackerIndex } as any, seat, payload)
    return String(payload.action)
}
state.deck = [card('deck_1', 'dodge', 'heart', 2)]

check('反馈：伤害来源是敌方，拿牌', askFankui(ENEMY_ATTACKER) === 'confirm', '敌方伤害来源')
check('反馈：伤害来源是队友，不拿队友的牌', askFankui(FRIENDLY_ATTACKER) === 'decline', '队友伤害来源')
check('刚烈：伤害来源是敌方，发动', askGanglie(ENEMY_ATTACKER) === 'confirm', '敌方伤害来源')
check('刚烈：伤害来源是队友，不逼队友弃牌', askGanglie(FRIENDLY_ATTACKER) === 'decline', '队友伤害来源')

// 鞬出（庞德）：弃杀的目标一张牌。目标可能是被【借刀杀人】逼着砍的队友，
// 那等于替对方拆队友的牌，同样要按敌我分流。
function askJianchu(targetIndex: number): string {
    state.generals[targetIndex].hand = [card(`jc_${targetIndex}`, 'attack', 'club', 5)]
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'pangde_jianchu', pangde_jianchu_targetIndex: targetIndex } as any, seat, payload)
    return String(payload.action)
}
check('鞬出：目标是敌方，拆其一张牌', askJianchu(ENEMY_ATTACKER) === 'confirm', '敌方目标')
check('鞬出：目标是队友，不替对方拆队友的牌', askJianchu(FRIENDLY_ATTACKER) === 'decline', '队友目标')

// 忘隙（李典）：与伤害的另一方「各摸一张」，即自己 +1、对方 +1。
// 对方是敌人时这张牌是白递，只有队友才形成团队 +2，必须按 otherIndex 的阵营分流。
function askWangxi(otherIndex: number): string {
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'lidian_wangxi', otherIndex } as any, seat, payload)
    return String(payload.action)
}
check('忘隙：另一方是队友，各摸一张（团队 +2）', askWangxi(FRIENDLY_ATTACKER) === 'confirm', '队友另一方')
check('忘隙：另一方是敌人，不替敌人补牌', askWangxi(ENEMY_ATTACKER) === 'decline', '敌方另一方')
check('忘隙（界）：另一方是敌人，同样不发', (() => {
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'lidian_jie_wangxi', otherIndex: ENEMY_ATTACKER } as any, seat, payload)
    return String(payload.action)
})() === 'decline', '界版敌方另一方')

// 谦雅（孙乾）：把牌交给一名其他角色。选目标必须落在队友身上——
// 兜底逻辑是「有敌人优先选敌人」，用在这里就是把牌递给对面。
function askQianya(candidates: number[]): any {
    const payload: any = {}
    respondChooseTarget(state, state.generals[seat].playerId,
        { skillId: 'sunqian_qianya', candidateIndices: candidates } as any, seat, payload)
    return payload
}
{
    const py = askQianya([ENEMY_ATTACKER, 4, FRIENDLY_ATTACKER, 2])
    check('谦雅：候选里有敌人也有队友，必须挑队友', !isEnemySeat(py.targetIndex), `实际 ${py.targetIndex}`)
    const pyOnlyFoes = askQianya([ENEMY_ATTACKER, 4])
    check('谦雅：只有敌人可选时放弃，不递牌', pyOnlyFoes.action === 'decline', `实际 ${JSON.stringify(pyOnlyFoes)}`)
}
function isEnemySeat(idx: number | undefined): boolean {
    return idx === undefined || idx >= 3
}

// 说盟（孙乾）：双方各出一张拼点，牌差本来就是 0，输了才多丢一张且拆哪张可控。
// 拼点固定出最大点数牌，所以胜算按这张牌算：Q/K 稳赢、对方明牌更小时确保赢、
// 自己不是集火对象时输赢都不亏。
function askShuomeng(hand: any[], hp?: number): string {
    const g = state.generals[seat]
    g.hand = hand
    if (hp !== undefined) g.hp = hp
    const out = ask('sunqian_shuomeng')
    g.hp = g.maxHp
    return out
}
const smSmall = () => [card('sm_a', 'dodge', 'heart', 2), card('sm_b', 'dodge', 'heart', 3)]
check('说盟：手里有 K，稳赢换【无中生有】',
    askShuomeng([card('sm_k', 'attack', 'spade', 13)], 1) === 'confirm', '有 K')
check('说盟：全是小牌且自己残血被集火，不赌',
    askShuomeng(smSmall(), 1) === 'decline', '小牌 + 残血')
check('说盟：全是小牌但体力健康，输了也只亏一张，可以试',
    askShuomeng(smSmall(), 4) === 'confirm', '小牌 + 健康')

// 神速（夏侯渊）：①跳判定+摸牌、②弃一张装备，各换一张无距离【杀】。
// 手里有【杀】时这是拿摸牌阶段换 1 点额外伤害，只有能补刀才划算；没【杀】时才等于「摸到一张杀」。
function askShensu(idx: number, hand: any[]): string {
    state.generals[seat].hand = hand
    return ask(idx === 1 ? 'xiahouyuan_shensu_1' : 'xiahouyuan_shensu_2')
}
check('神速①：手里没【杀】，跳摸牌换一张杀', askShensu(1, [card('ss_d1', 'dodge', 'heart', 2)]) === 'confirm', '无杀')
check('神速①：手里有【杀】、敌方无残血，不跳摸牌', askShensu(1, [card('ss_a1', 'attack', 'spade', 7)]) === 'decline', '有杀')
check('神速②：没有装备可弃，不发动', askShensu(2, [card('ss_a2', 'attack', 'spade', 7)]) === 'decline', '无装备')

// 骁果（乐进）：弃一张手牌让目标在「弃装备且你摸一张」与「受1点伤害」里选。
// 这是压对方的手段，对队友发动等于逼队友弃装备或挨打，必须按敌我分流。
function askXiaoguo(targetIndex: number, hand: any[] = [card('xg_1', 'dodge', 'heart', 2)]): string {
    state.generals[seat].hand = hand
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'yuejin_xiaoguo', yuejin_xiaoguo_targetIndex: targetIndex } as any, seat, payload)
    return String(payload.action)
}
check('骁果：目标是敌方，弃手牌压', askXiaoguo(ENEMY_ATTACKER) === 'confirm', '敌方目标')
check('骁果：目标是队友，不逼队友弃装备/挨打', askXiaoguo(FRIENDLY_ATTACKER) === 'decline', '队友目标')

// 进趋（王基）：结束阶段摸两张再弃至 X 张（X = 本回合奇制次数）。
// 发动后手牌变成 X 张，净变化 = X - 当前手牌；X=0 时等于摸完再把自己手牌全扔了。
function askJinqu(limit: number, handCount: number): string {
    state.generals[seat].hand = Array.from({ length: handCount },
        (_, i) => card(`jq_${i}`, 'dodge', 'heart', 2))
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'wangji_jinqu', wangji_jinqu_qizhiLimit: limit } as any, seat, payload)
    return String(payload.action)
}
check('进趋：奇制 0 次，摸了也要全弃，不发动', askJinqu(0, 3) === 'decline', 'X=0')
check('进趋：奇制 3 次、手牌 3 张，净不亏', askJinqu(3, 3) === 'confirm', 'X=3/H=3')

// 引兵（祖茂）：把非基本牌置于武将牌上。手牌没有非基本牌时不该发动——
// 否则只能去存已装备的武器/防具，等于自废装备换一次摸牌。
state.generals[seat].hand = [card('yb_h', 'dodge', 'heart', 2)]
state.generals[seat].equip.weapon = card('yb_w', 'weapon', 'spade', 1, CardCategory.EQUIPMENT, { attackRange: 2 })
check('引兵：手牌没有非基本牌，不动装备区', ask('zumao_yinbing') === 'decline', '只有基本牌手牌')

// 连营（界陆逊）：结算读 payload.targetIndices，不给就只有自己摸一张。
// X≥2 时必须把名额分给队友，否则白白浪费。
{
    const ly: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId,
        { skillId: 'luxun_jie_lianying', luxun_jie_lianying_max: 2 } as any, seat, ly)
    const picks: number[] = ly.targetIndices ?? []
    check('连营：X=2 时给自己 + 一名队友', ly.action === 'confirm' && picks.length === 2
        && picks.includes(seat) && !picks.some((i) => i >= 3),
        `实际 ${JSON.stringify(picks)}`)
}

// 窃听（蔡夫人）：回合结束的是队友时只摸一张，不去拿队友的装备；是敌方时才拿装备。
// 界版 caifuren_jie_qieting 一直有这条 `isEnemy`，基础版原来漏了。
state.generals[FRIENDLY_ATTACKER].equip.armor = card('qt_armor', 'armor', 'spade', 2, CardCategory.EQUIPMENT, { armorRange: 1 })
state.generals[ENEMY_ATTACKER].equip.weapon = card('qt_w', 'weapon', 'spade', 1, CardCategory.EQUIPMENT, { attackRange: 2 })
const qietingOptions = [{ action: 'equip', label: '拿装备' }, { action: 'draw', label: '摸一张' }]
const qtAlly = pickSkillOption(state, state.generals[seat] as any, state.generals[seat].playerId,
    'caifuren_qieting', qietingOptions, { caifuren_qieting_endingIndex: FRIENDLY_ATTACKER })
check('窃听：回合结束的是队友，改摸一张而不是拿队友装备', qtAlly === 'draw', `实际 ${qtAlly}`)
const qtFoe = pickSkillOption(state, state.generals[seat] as any, state.generals[seat].playerId,
    'caifuren_qieting', qietingOptions, { caifuren_qieting_endingIndex: ENEMY_ATTACKER })
check('窃听：回合结束的是敌方，拿他的装备', qtFoe === 'equip', `实际 ${qtFoe}`)

// 谦雅（界孙乾）：文本只对「锦囊牌」，成为【杀】目标时不该触发；
// 基础孙乾两条路径都触发。两者共用同一实现，靠 fromSlash 区分。
{
    const qyJie = buildMatch(['zhangfei', 'zhenji', 'liubei'], ['sunqian_jie', 'caocao', 'machao'])
    qyJie.generals[0].hand = [card('qy_j', 'dodge', 'heart', 2)]
    const jieAsk = () => qyJie.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'sunqian_qianya')
    qyJie.pendingResponseQueue.length = 0
    maybeQianya(qyJie, qyJie.generals[0], true)
    check('谦雅（界）：成为【杀】目标不触发', !jieAsk(), '界版不该响应杀')
    qyJie.pendingResponseQueue.length = 0
    maybeQianya(qyJie, qyJie.generals[0], false)
    check('谦雅（界）：成为锦囊目标仍触发', jieAsk(), '界版响应锦囊')

    const qyBase = buildMatch(['zhangfei', 'zhenji', 'liubei'], ['sunqian', 'caocao', 'machao'])
    qyBase.generals[0].hand = [card('qy_b', 'dodge', 'heart', 2)]
    const baseAsk = () => qyBase.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'sunqian_qianya')
    qyBase.pendingResponseQueue.length = 0
    maybeQianya(qyBase, qyBase.generals[0], true)
    check('谦雅（基础）：成为【杀】目标仍触发', baseAsk(), '基础版响应杀')
}

// ══ 乱斗池第 2 批（F-385）：收益必须落在己方的 8 处 ══
// 座位：0/1/2 自方，3/4/5 敌方（buildMatch 的 humanIds 在前）。
const MATE_A = 1
const MATE_B = 2
const FOE_A = 3
const FOE_B = 4

function askCtx(skillId: string, ctx: Record<string, unknown>): any {
    const payload: any = {}
    respondSkillActivateConfirm(state, state.generals[seat].playerId, { skillId, ...ctx } as any, seat, payload)
    return payload
}

function chooseCtx(skillId: string, candidateIndices: number[], ctx: Record<string, unknown> = {}): any {
    const payload: any = {}
    respondChooseTarget(state, state.generals[seat].playerId,
        { skillId, candidateIndices, ...ctx } as any, seat, payload)
    return payload
}

// 节钺（谋于禁）：候选是所有其他角色，兜底逻辑会优先挑敌人 → 只能给队友
{
    const got = chooseCtx('yujin_mou_jieyue', [MATE_A, MATE_B, FOE_A, FOE_B])
    check('节钺：护甲不给敌方', got.targetIndex === MATE_A || got.targetIndex === MATE_B,
        `实际 targetIndex=${got.targetIndex}`)
    const noMate = chooseCtx('yujin_mou_jieyue', [FOE_A, FOE_B])
    check('节钺：只剩敌方时放弃', noMate.action === 'decline', `实际 ${noMate.action}`)
}

// 恢拓（曹叡）：判定红回血/黑摸牌，收益归判定者 → 不给敌方
{
    const got = chooseCtx('caorui_huituo', [seat, MATE_A, FOE_A], { caorui_huituo_amount: 1 })
    check('恢拓：判定不给敌方', got.targetIndex !== FOE_A && got.targetIndex !== undefined,
        `实际 targetIndex=${got.targetIndex}`)
}

// 清俭（谋夏侯惇）：让被弃牌的角色拿回牌 → 只有队友值得
check('清俭：队友掉牌应发动',
    askCtx('xiahoudun_mou_qingjian', { xiahoudun_mou_qingjian_discarderIndex: MATE_A }).action === 'confirm',
    '队友失牌要还')
check('清俭：敌人掉牌不发动',
    askCtx('xiahoudun_mou_qingjian', { xiahoudun_mou_qingjian_discarderIndex: FOE_A }).action === 'decline',
    '别替对面把牌捡回去')

// 樵拾（界夏侯氏）：与当前回合角色各摸一张，且手牌数不等则本轮失效
check('樵拾：队友回合应发动',
    askCtx('xiahoushi_qiaoshi', { xiahoushi_qiaoshi_partnerIndex: MATE_A }).action === 'confirm',
    '队友回合白摸一张')
check('樵拾：敌方回合不发动',
    askCtx('xiahoushi_qiaoshi', { xiahoushi_qiaoshi_partnerIndex: FOE_A }).action === 'decline',
    '给对面补一张还废掉本轮')

// 法恩（界陈群）：令翻面/横置的角色摸一张，被控的常是敌人
check('法恩：队友被翻面应摸牌',
    askCtx('chenqun_sp_faen', { chenqun_faen_spTargetIndex: MATE_A }).action === 'confirm',
    '队友被控要补牌')
check('法恩：敌人被翻面不发动',
    askCtx('chenqun_sp_faen', { chenqun_faen_spTargetIndex: FOE_A }).action === 'decline',
    '别抵消自己的控制收益')

// 联对（李婉）：令上一张牌的使用者摸两张
check('联对：使用者是队友应发动',
    askCtx('liwan_liandui', { liwan_liandui_targetIndex: MATE_A }).action === 'confirm',
    '队友摸两张')
check('联对：使用者是敌人不发动',
    askCtx('liwan_liandui', { liwan_liandui_targetIndex: FOE_A }).action === 'decline',
    '不给对手送两张')

// 从风（SP陆逊）①：与使用者各摸一张
check('从风①：使用者是队友应发动',
    askCtx('luxun_sp_congfeng', { luxun_sp_congfeng_yang: true, luxun_sp_congfeng_userId: MATE_A }).action === 'confirm',
    '队友各摸一张')
check('从风①：使用者是敌人不发动',
    askCtx('luxun_sp_congfeng', { luxun_sp_congfeng_yang: true, luxun_sp_congfeng_userId: FOE_A }).action === 'decline',
    '不给对面补一张')

// 悲歌（界蔡文姬）：判定的四种效果全部落在受伤角色身上，自己还要弃一张
state.generals[seat].hand = [card('bg_1', 'dodge', 'heart', 2)]
check('悲歌：受伤的是队友应发动',
    askCtx('caiwenji_jie_beige', { caiwenji_jie_beige_victimIndex: MATE_A }).action === 'confirm',
    '队友吃杀要救')
check('悲歌：受伤的是敌人不发动',
    askCtx('caiwenji_jie_beige', { caiwenji_jie_beige_victimIndex: FOE_A }).action === 'decline',
    '别给对面回血')

finishChecks('skill-confirm-policy')
