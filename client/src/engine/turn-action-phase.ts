/**
 * 出牌阶段入口：进入出牌阶段时的主动技询问（跋扈/裸衣/观微/…）与体力上限判定。
 *
 * 依赖方向：本模块 → turn-judge-phase / turn-discard-phase，
 * 结算原语由 initTurnActionPhase 注入。
 */
import {
    Card,
    CardCategory,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from './game-state'
import { yangjuDrawBonus } from './game-actions/machao-shan-skills'
import { maybeYangwanMouMingxuanStart } from './game-actions/coop-new-skills'
import { notifyLordJucaiOnSkip } from './game-actions/lord-skills'
import { drawCards } from './deck'
import { generalHasSkill as hasSkillById, skillKingdomAllowed } from './skill-state'
import { getGeneralName } from './generals'
import { maybeGuixiang } from './turn-judge-phase'
import { enterDiscardPhaseOrSkip, maybeQiaobian, resolveNishouSwaps } from './turn-discard-phase'
import { maybeKuangbiStart, maybeZhurongMouYalian } from './game-actions/wangyun-zu-skills'
import { maybeBaojingExpire } from './game-actions/gongsunzan-mou-skills'
import { maybeLiwanBiejunGive, resetZhenxianPhase } from './game-actions/sunquan-zhi-skills'
import { maybeLuxunShanYujin } from './game-actions/luxun-shan-skills'
import { maybeZhaoyunJieJiezhan } from './game-actions/zhaoyun-jie-skills'
import { maybeWangchenAnranStart } from './game-actions/wangchen-zu-skills'
import { maybeXiamingStart } from './game-actions/liubian-skills'
import { maybeGuanyuSpWushengPhaseStart } from './game-actions/guanyu-sp-skills'
import { maybeGuojiaMouTiandu } from './game-actions/guojia-mou-skills'
import { maybeDangchenActionStart } from './game-actions/zhugeliang-sp-skills'
import { maybeYangfengWeimingStart } from './game-actions/yangfeng-skills'
import { maybeYuanhuanQushuActionStart } from './game-actions/liuling-yuanhuan-fuqian-yangzhi-skills'
import { maybeXingzuoStart } from './game-actions/ruanyu-skills'
import { maybeYuxiZhibi } from './game-actions/treasures'
import { isWithinDistanceOne } from './game-actions/base'
import { maybeRestoreDuorui } from './game-actions/huanjie-skills'
import { maybeCaozhenZhendi } from './game-actions/caozhen-skills'
import { maybeGanfurenZhijieActionStart } from './game-actions/ganfuren-skills'
import { maybeZhaoangSushouActionStart } from './game-actions/zhaoang-skills'
import { maybeLiuqiWenjiStart } from './game-actions/liuqi-skills'
import { maybeXushiWenguaGive } from './game-actions/brawl-hand-skills'
import { maybeSunyiJiqiaoActionStart, maybeLvlingqiGuowuActionStart, maybeMouzhangxiuFuxiActionStart, maybeCaoxianLingxiStartPhase, maybeGuanningDunshiActionStart } from './game-actions/brawl-passive-new-skills'
import { maybeHulieYitouActionStart } from './game-actions/brawl-phase-skills'
import { maybeHuanggaiJieKurouStart } from './game-actions/huanggai-skills'
import { maybeWeiyanZhuangshi } from './game-actions/weiyan-shi-skills'
import { maybeYangciQieyiStart, maybeYangbiaoJiannanStart } from './game-actions/wang-yang-zu-skills'
import { maybeLutanKuquStart } from './game-actions/zu-xun-lu-skills'
import { maybeShenmeiActionStart } from './game-actions/laiyinger-skills'
import { maybeJiangweiSpActionStart } from './game-actions/jiangwei-sp-skills'
import { maybeXiahoubaTuoxinStart } from './game-actions/liuhong-zhangbao-xiahouba-skills'
import { maybeFozongActionStart } from './game-actions/zhugeguo-skills'
import { maybeSunluyuSpActionStart } from './game-actions/sunluyu-sp-skills'
import { maybeCaozhenSpSidiOtherActionStart } from './game-actions/caozhen-sp-skills'
import { maybeNiufuXiaoxiActionStart } from './game-actions/niufu-skills'

/** 独锋废除装备栏的顺序（武器/防具/+马/-马/宝物） */
export const DUFENG_SLOTS = [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE, EquipSlot.TREASURE] as const

export interface TurnActionPhaseDeps {
    loseHp: typeof import('./game-actions/damage').loseHp
    maybeBolanActionPhasePrompt: typeof import('./game-actions/skill-hooks').maybeBolanActionPhasePrompt
    maybeMingfangAction: typeof import('./game-actions/skill-hooks').maybeMingfangAction
    maybeShanduanPhase: typeof import('./game-actions/skill-hooks').maybeShanduanPhase
    maybeTongxie: typeof import('./game-actions/skill-hooks').maybeTongxie
    maybeXiongjinActionStart: typeof import('./game-actions/skill-hooks').maybeXiongjinActionStart
    maybeZhuri: typeof import('./game-actions/skill-core').maybeZhuri
    maybeLiyanFuhanStart: typeof import('./game-actions/skill-hooks').maybeLiyanFuhanStart
    performSkillJudge: typeof import('./game-actions/judge').performSkillJudge
    triggerMeibu: typeof import('./game-actions/skill-hooks').triggerMeibu
    triggerMumu: typeof import('./game-actions/skill-hooks').triggerMumu
    triggerQingzheng: typeof import('./game-actions/skill-hooks').triggerQingzheng
    triggerShanjia: typeof import('./game-actions/skill-hooks').triggerShanjia
    triggerXiashu: typeof import('./game-actions/skill-hooks').triggerXiashu
    triggerZhendu: typeof import('./game-actions/skill-hooks').triggerZhendu
}

let loseHp: TurnActionPhaseDeps['loseHp']
let maybeBolanActionPhasePrompt: TurnActionPhaseDeps['maybeBolanActionPhasePrompt']
let maybeMingfangAction: TurnActionPhaseDeps['maybeMingfangAction']
let maybeShanduanPhase: TurnActionPhaseDeps['maybeShanduanPhase']
let maybeTongxie: TurnActionPhaseDeps['maybeTongxie']
let maybeXiongjinActionStart: TurnActionPhaseDeps['maybeXiongjinActionStart']
let maybeZhuri: TurnActionPhaseDeps['maybeZhuri']
let maybeLiyanFuhanStart: TurnActionPhaseDeps['maybeLiyanFuhanStart']
let performSkillJudge: TurnActionPhaseDeps['performSkillJudge']
let triggerMeibu: TurnActionPhaseDeps['triggerMeibu']
let triggerMumu: TurnActionPhaseDeps['triggerMumu']
let triggerQingzheng: TurnActionPhaseDeps['triggerQingzheng']
let triggerShanjia: TurnActionPhaseDeps['triggerShanjia']
let triggerXiashu: TurnActionPhaseDeps['triggerXiashu']
let triggerZhendu: TurnActionPhaseDeps['triggerZhendu']

export function initTurnActionPhase(deps: TurnActionPhaseDeps): void {
    loseHp = deps.loseHp
    maybeBolanActionPhasePrompt = deps.maybeBolanActionPhasePrompt
    maybeMingfangAction = deps.maybeMingfangAction
    maybeShanduanPhase = deps.maybeShanduanPhase
    maybeTongxie = deps.maybeTongxie
    maybeXiongjinActionStart = deps.maybeXiongjinActionStart
    maybeZhuri = deps.maybeZhuri
    maybeLiyanFuhanStart = deps.maybeLiyanFuhanStart
    performSkillJudge = deps.performSkillJudge
    triggerMeibu = deps.triggerMeibu
    triggerMumu = deps.triggerMumu
    triggerQingzheng = deps.triggerQingzheng
    triggerShanjia = deps.triggerShanjia
    triggerXiashu = deps.triggerXiashu
    triggerZhendu = deps.triggerZhendu
}

/**
 * 额外出牌阶段入口（殿军 / 贵相 / 观微 / 整兵 / 离叛）。
 *
 * 出杀次数是「每个出牌阶段」的额度，新阶段必须重新计数；酒的加伤绑定「用掉它的那一刀」
 * （wineBonusAttackNo 记的是当时的出杀序号），换阶段后序号从头开始，必须一并清掉，
 * 否则额外阶段的第一刀会重复吃上一次的酒。
 * 不能直接在 beginActionPhase 里做：那里的调用方包含正常阶段入口（好施 / 弘援 / 眩惑 /
 * 裸衣 等摸牌阶段结束进入出牌阶段）与入口重入（巧变 / 善断 / 奋励 / 放权）；额外出牌阶段
 * 只有殿军 / 贵相 / 观微 / 整兵 / 离叛 五个显式发起点，单独收口更精确。
 */
export function beginExtraActionPhase(state: GameState, general: GeneralInstance): void {
    resetActionPhaseQuota(state, general)
    beginActionPhase(state, general)
}

/** 出牌阶段的额度重置：出杀次数与酒的加伤绑定，每个出牌阶段各一份 */
export function resetActionPhaseQuota(state: GameState, general: GeneralInstance): void {
    state.attackUsedThisTurn = 0
    state.slashUsedThisTurn = 0
    general.wineBonusAttackNo = undefined
}

export function beginActionPhase(state: GameState, general: GeneralInstance): void {
    // 保京（谋公孙瓒）：进入施放者的新出牌阶段，「直到此时」的攻击范围调整作废
    maybeBaojingExpire(state, general)
    // 牙镰（谋祝融）：摸牌阶段结束时结算
    maybeZhurongMouYalian(state, general, 'draw')
    // 出牌阶段实例序号：同一回合的多个出牌阶段（殿军/贵相/观微）靠它区分「每阶段限一次」
    state.actionPhaseSerial = (state.actionPhaseSerial ?? 0) + 1
    // 暝眩（谋杨婉）：出牌阶段开始时分配手牌并依次询问
    maybeYangwanMouMingxuanStart(state, general)
    // 移荣（族吴苋）：每阶段限两次，进入新的出牌阶段即重新计数
    general.yirongUsesPhase = 0
    // 神魅（神貂蝉）：一名角色的出牌阶段开始时
    maybeShenmeiActionStart(state, general)
    maybeJiangweiSpActionStart(state, general)
    // 托心（夏侯霸）：出牌阶段开始时令一名其他角色交牌
    maybeXiahoubaTuoxinStart(state, general)
  // 佛宗（笮融）：出牌阶段开始时，手牌大于 7 则置于武将牌上
  maybeFozongActionStart(state, general)
    // 「出牌阶段限一次」的裸布尔标记必须在这里重置，否则额度跟着整局走：
    // 扫奸（阳球）原来只在首次发动时置 true，再没有任何地方清掉，等于整局一次；
    // 佐练（蔡瑁）原先只在回合开始时重置，额外出牌阶段（殿军/贵相/观微）拿不到第二次。
    general.saojianUsed = false
    general.zuolianUsesPhase = 0
    // 醉锋（谋周瑜）/ 振翼（势赵云）/ 尊谏（星诸葛瑾）：都按「每个出牌阶段」重置
    general.zuifengUsesPhase = 0
    general.zhenyiUsesPhase = 0
    general.zunjianSuitsPhase = []
    // 神速（界夏侯渊）：未选①时跳过出牌阶段，此刻消费标记
    if (general.shensuSkipActionPending) {
        general.shensuSkipActionPending = false
        addLog(state, `【${getGeneralName(general)}】【神速】跳过出牌阶段`)
        notifyLordJucaiOnSkip(state, general, 'phase')
        state.turnPhase = TurnPhase.ACTION
        enterDiscardPhaseOrSkip(state, general)
        return
    }
    // 放权（刘禅）：出牌阶段开始前，可跳过出牌阶段（本回合手牌上限等于体力上限）
    if (hasSkillById(general, 'liushan_jie_fangquan') && general.alive
        && !general.skillsUsedThisTurn.includes('liushan_jie_fangquan_skip')) {
        general.skillsUsedThisTurn.push('liushan_jie_fangquan_skip')
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'liushan_jie_fangquan_skip', skillName: '放权',
                description: '出牌阶段开始前：跳过出牌阶段，本回合手牌上限等于体力上限？',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【放权】跳过出牌阶段`)
        return
    }
    // 夺锐（神张辽）：被废除的装备栏在「你的下个出牌阶段开始」恢复。
    // 钩子必须落在放权/神速这两个跳过判定之后：跳过的回合没有出牌阶段，不该恢复。
    if (hasSkillById(general, 'zhangliao_shen_duorui')) maybeRestoreDuorui(state, general)
    // 镇敌（曹真）：出牌阶段开始时，可令一名角色摸一张牌并封其出牌
    maybeCaozhenZhendi(state, general, 'phase')
    // 壮誓（势魏延）：出牌阶段开始时，弃牌/失体力换取本阶段的额度
    maybeWeiyanZhuangshi(state, general)
    // 善断（周处）：出牌阶段开始时分配攻击范围与【杀】次数上限
    if (maybeShanduanPhase(state, general, 'action')) return
    // 诱进（闪陆逊）：出牌阶段开始时，可与一名角色拼点
    if (maybeLuxunShanYujin(state, general)) return
    // 竭战（界赵云）：其他角色的出牌阶段开始时，若其在你攻击范围内
    if (maybeZhaoyunJieJiezhan(state, general)) return
    // 岸然（族王沈）：出牌阶段开始时
    if (maybeWangchenAnranStart(state, general)) return
    // 辖命（刘辩）：出牌阶段开始时可交给一名其他角色一张手牌
    if (maybeXiamingStart(state, general)) return
    // 武圣②（SP关羽）：出牌阶段开始时指定展示手牌的角色
    if (maybeGuanyuSpWushengPhaseStart(state, general)) return
    // 天妒（谋郭嘉）：出牌阶段开始时的转换技（阳：弃两张当普通锦囊；阴：判定）
    if (maybeGuojiaMouTiandu(state, general)) return
    // 界刘备：仁德按“本阶段”统计受牌者与第二张奖励
    if (hasSkillById(general, 'liubei_jie_rende')) {
        general.rendeGivenThisTurn = 0
        general.rendeReceivedThisPhase = []
        general.rendeSecondGivenThisTurn = false
    }
    // 贵相（族吴苋）：出牌阶段计入本回合的阶段数
    maybeGuixiang(state, general, 'action')
    // 泥首（屈晃）：本阶段结束，执行待结算的手牌交换
    resolveNishouSwaps(state)
    // 逐日（谋姜维）：摸牌阶段结束时手牌数变化则拼点
    maybeZhuri(state, general)
    // 奋励（朱桓）：体力值为全场最多，可跳过出牌阶段
    if (hasSkillById(general, 'zhuhuan_fenli')
        && !general.skillsUsedThisTurn.includes('zhuhuan_fenli_action')
        && isHpMaxOverall(state, general)) {
        general.skillsUsedThisTurn.push('zhuhuan_fenli_action')
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhuhuan_fenli_action',
                skillName: '奋励',
                description: '你的体力值为全场最多：跳过出牌阶段？',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【奋励】跳过出牌阶段`)
        return
    }

    // 怀橘（陆绩）：有“橘”的角色摸牌阶段多摸一张（各摸牌分支统一在此补发）
    if (state.turnPhase === TurnPhase.DRAW && (general.orangeMarks ?? 0) > 0) {
        const bonus = drawCards(state, 1)
        general.hand.push(...bonus)
        addLog(state, `【${getGeneralName(general)}】的“橘”使其摸牌阶段多摸${bonus.length}张牌`)
    }

    // 飏驹（闪马超）：摸牌阶段多摸 X 张（X = 与全场角色的最远距离）
    if (state.turnPhase === TurnPhase.DRAW) {
        const yjBonusCount = yangjuDrawBonus(state, general)
        if (yjBonusCount > 0) {
            const yjDrawn = drawCards(state, yjBonusCount)
            general.hand.push(...yjDrawn)
            addLog(state, `【${getGeneralName(general)}】【飏驹】按与全场角色的最远距离多摸${yjDrawn.length}张牌`)
        }
    }

    // 巧变（张郃）：出牌阶段入口询问是否弃一张手牌跳过出牌阶段
    if (maybeQiaobian(state, general, 'action')) return

    state.turnPhase = TurnPhase.ACTION
    state.damageThisActionPhase = 0
    general.infiniteRangePhase = false
    general.gongqiSuit = undefined
    // 取书（袁涣）：出牌阶段开始时，从弃牌堆获得一张非基本牌
    if (maybeYuanhuanQushuActionStart(state, general)) return
    // 雄进（星董卓）：出牌阶段开始时（自己① / 他人②，各自每轮限一次）
    maybeXiongjinActionStart(state, general)
    // 切议（族杨赐）/ 间难（族杨彪）：出牌阶段开始时
    maybeYangciQieyiStart(state, general)
    maybeYangbiaoJiannanStart(state, general)
    // 款曲（族陆昙）：出牌阶段开始时
    maybeLutanKuquStart(state, general)
    // 荡尘（星丁奉）：出牌阶段开始时的询问（每个阶段一次，用阶段键去重）
    maybeDangchenActionStart(state, general)
    // 兴作（阮瑀）：出牌阶段开始时观看牌堆底三张，可用手牌替换
    maybeXingzuoStart(state, general)
    // 威命（杨奉）：出牌阶段开始时记录一名未被记录过的其他角色
    maybeYangfengWeimingStart(state, general)
    // 玉玺（宝物，锁定）：出牌阶段开始时视为使用一张【知己知彼】（观看一名其他角色的手牌）
    maybeYuxiZhibi(state, general)
    // 苦肉（界黄盖）：出牌阶段开始时决定是否交给其他角色一张牌并失去体力
    maybeHuanggaiJieKurouStart(state, general)

    // 龙怒（神刘备·转换技，锁定）：出牌阶段开始时切换形态
    // 阳：失去1点体力并摸“已损失体力值”张牌，本阶段红色手牌当火【杀】且无距离限制
    // 阴：减1点体力上限并摸“体力值”张牌，本阶段锦囊牌当雷【杀】且不计入次数限制
    if (hasSkillById(general, 'liubei_shen_longnu')) {
        general.longnuFirePhase = false
        general.longnuThunderPhase = false
        const lnYang = general.longnuYang !== false
        general.longnuYang = !lnYang
        if (lnYang) {
            general.longnuFirePhase = true
            loseHp(state, general, 1)
            const lnLost = Math.max(0, general.maxHp - general.hp)
            const lnDrawn = lnLost > 0 ? drawCards(state, lnLost) : []
            general.hand.push(...lnDrawn)
            addLog(state, `【${getGeneralName(general)}】【龙怒】（阳）失去1点体力，摸${lnDrawn.length}张牌：本阶段红色手牌视为火【杀】且使用火【杀】无距离限制`)
        } else {
            general.longnuThunderPhase = true
            general.maxHp = Math.max(0, general.maxHp - 1)
            if (general.hp > general.maxHp) general.hp = general.maxHp
            const lnDrawn = drawCards(state, Math.max(0, general.hp))
            general.hand.push(...lnDrawn)
            addLog(state, `【${getGeneralName(general)}】【龙怒】（阴）减1点体力上限，摸${lnDrawn.length}张牌：本阶段锦囊牌视为雷【杀】且使用雷【杀】不计入次数限制`)
        }
    }

    // 清忠（鲁芝）：出牌阶段开始时，可摸两张牌，本阶段结束时与手牌数最少的角色交换手牌
    if (hasSkillById(general, 'luzhi_qingzhong')) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'luzhi_qingzhong', skillName: '清忠',
                description: '摸两张牌，然后本阶段结束时与手牌数最少的角色交换手牌',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【清忠】`)
    }

    // 决讨（曹髦）：限定技，出牌阶段开始时，若体力值为1，可依次使用牌堆底的牌
    if (hasSkillById(general, 'caomao_juetao') && general.hp === 1
        && !general.usedLimitedSkills.includes('caomao_juetao')
        && state.deck.length > 0
        && state.generals.some(g => g.alive && g !== general)) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'caomao_juetao',
                skillName: '决讨',
                description: '选择一名角色，依次使用牌堆底的牌直到不能使用为止（只能指定你或该角色为目标）',
                caomao_juetao_candidates: state.generals
                    .map((g, idx) => ({ g, idx }))
                    .filter(({ g, idx }) => g.alive && idx !== state.generals.indexOf(general))
                    .map(({ idx }) => idx),
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【决讨】`)
    }

    // 清正（界曹操）/ 下书（阚泽）：出牌阶段开始时
    triggerQingzheng(state, general)
    triggerXiashu(state, general)
    // 明访②（谋蒋干）：出牌阶段开始时，可与一名其他角色拼点
    maybeMingfangAction(state, general)
    // 同协（赵俨）：出牌阶段开始时，令自己与至多两名其他角色获得“协”标记
    maybeTongxie(state, general)
    // 乱斗版扩展（九）：出牌阶段开始时的技能
    general.zhixiPhase = false
    general.meibuZhixi = false
    general.meibuSeat = undefined
    general.mumuNoSlashPhase = false
    general.shanjiaNoRangePhase = false
    general.guanweiSuits = []
    general.cardsUsedPhaseCount = 0
    general.lvlingqiGuowuExtraTargets = 0
    // 智诫（甘夫人）：一名角色的出牌阶段开始时，可展示其一张手牌
    maybeGanfurenZhijieActionStart(state, general)
    // 问计（刘琦）：出牌阶段开始时，令一名其他角色交给你一张牌
    maybeLiuqiWenjiStart(state, general)
    // 激峭（孙翊）：出牌阶段开始时
    maybeSunyiJiqiaoActionStart(state, general)
    // 帼武（吕玲绮）/ 附袭（谋张绣）/ 灵犀（曹宪）/ 遁世（管宁）
    maybeLvlingqiGuowuActionStart(state, general)
    maybeMouzhangxiuFuxiActionStart(state, general)
    maybeCaoxianLingxiStartPhase(state, general)
    maybeGuanningDunshiActionStart(state, general)
    // 问卦（徐氏）：每名角色的出牌阶段限一次，交给徐氏一张牌
    maybeXushiWenguaGive(state, general)
    // 倚投（胡烈）：其他角色的出牌阶段开始时
    maybeHulieYitouActionStart(state, general)
    // 夙守（赵昂）：一名角色的出牌阶段开始时，若其手牌数为全场唯一最多
    maybeZhaoangSushouActionStart(state, general)
    // 抚循（族王浑）：记录本阶段开始时各角色的手牌数，用于“仅以此法变化过”的判定
    for (const g of state.generals) {
        g.phaseStartHandCount = g.hand.length
        g.phaseStartHandIds = g.hand.map(c => c.id)
    }
    triggerZhendu(state, general)
    triggerMeibu(state, general)
    maybeSunluyuSpActionStart(state, general)
    // 别君①（李婉）：其他角色的出牌阶段限一次，其可交给李婉一张手牌
    maybeLiwanBiejunGive(state, general)
    triggerMumu(state, general)
    triggerShanjia(state, general)
    // 乱斗版扩展（五）：出牌阶段级状态重置
    general.paiyiUsesPhase = 0
    general.paiyiLimitPhase = 1
    // 怀异（界公孙渊）：一种颜色分支视为未发动过，新阶段重新计数
    general.huaiyiUsesPhase = 0
    general.danshouItems = []
    general.qiangshiCategory = undefined

    // 新增武将（田畴 / 高览 / 崔琰）：出牌阶段级状态重置
    general.shandaoUsedPhase = false
    general.zundiUsedPhase = false
    general.cuiyanYajunUsedPhase = false
    // 文灿（郤正）：出牌阶段限一次
    general.wenkanUsedPhase = false
    // 峻攻：X 按“本阶段此前发动次数 +1”计算，阶段切换时清零
    general.jungongCount = 0
    // 整兵（闪张辽）：出牌阶段限三次，阶段切换时清零
    general.zhengbinCount = 0
    // 先著（闪张郃）：出牌阶段每个类型限一次
    general.xianzhuCategories = []
    general.xianzhuDiscardCardId = undefined
    general.xianzhuSlashId = undefined

    // 典财（吕范）：出牌阶段开始时记录所有典财持有者的牌，供阶段结束时统计“失去过”的牌数
    for (const g of state.generals) {
        g.diancaiPhaseIds = hasSkillById(g, 'lvfan_diancai')
            ? [...g.hand.map(c => c.id), ...Object.values(g.equip).filter((c): c is Card => !!c).map(c => c.id)]
            : undefined
    }

    // 镇舷（志孙权）：本阶段的重铸次数上限 = 出牌阶段开始时“志”的数量
    for (const g of state.generals) {
        if (!g.alive || !hasSkillById(g, 'sunquan_zhi_zhenxian')) continue
        resetZhenxianPhase(state, g)
    }

    // 调度（吕范）：出牌阶段开始时，可获得距离1以内一名角色装备区里的一张牌交给另一名角色
    if (hasSkillById(general, 'lvfan_diaodu')) {
        const ddHasCard = state.generals.some(g => g.alive
            && isWithinDistanceOne(state, general, g)
            && Object.values(g.equip).some(Boolean))
        const ddHasRecipient = state.generals.some(g => g.alive && g !== general)
        if (ddHasCard && ddHasRecipient) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'lvfan_diaodu',
                    skillName: '调度',
                    description: '获得距离1以内一名角色装备区里的一张牌，交给另一名角色；其可使用此牌，若使用则你摸一张，否则其摸一张',
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【调度】`)
        }
    }

    // 突围（闪张辽）已改为出牌阶段主动技（见 zhangliao-shan-skills.ts），这里不再在阶段开始时询问

    // 雅俊②（崔琰）：出牌阶段开始时，可与一名其他角色拼点
    if (hasSkillById(general, 'cuiyan_yajun') && !general.cuiyanYajunUsedPhase) {
        const hasCard = general.hand.length > 0
        const hasOpponent = state.generals.some(g => g.alive && g !== general && g.hand.length > 0)
        if (hasCard && hasOpponent) {
            general.cuiyanYajunUsedPhase = true
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'cuiyan_yajun',
                    skillName: '雅俊',
                    description: '与一名其他角色拼点：赢则可将一张拼点牌置于牌堆顶；没赢则本回合手牌上限-1',
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【雅俊】拼点`)
        }
    }

    // 强识（界张松）：出牌阶段开始时，观看一名其他角色的手牌并展示其中一张
    if (hasSkillById(general, 'zhangsong_qiangshi')
        && !general.skillsUsedThisTurn.includes('zhangsong_qiangshi')
        && state.generals.some(g => g.alive && g !== general && g.hand.length > 0)) {
        general.skillsUsedThisTurn.push('zhangsong_qiangshi')
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhangsong_qiangshi',
                skillName: '强识',
                description: '观看一名其他角色的手牌并展示其中一张牌，本阶段你使用此类别的牌后可摸一张牌',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【强识】`)
    }

    // 献图（界张松）：其他角色出牌阶段开始时，摸至多两张牌然后交给其等量牌
    for (const xs of state.generals) {
        if (!xs.alive || xs === general) continue
        if (!hasSkillById(xs, 'zhangsong_xiantu')) continue
        if (xs.xiantuTurn === state.turnSerial) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(xs),
            context: {
                skillId: 'zhangsong_xiantu',
                skillName: '献图',
                description: `摸至多两张牌，然后交给【${getGeneralName(general)}】等量牌；此阶段结束时若其造成的伤害小于你交给的牌数，你失去1点体力`,
                options: [
                    { action: 'one', label: '摸一张牌，交给其一张牌' },
                    { action: 'two', label: '摸两张牌，交给其两张牌' },
                    { action: 'decline', label: '取消（不发动【献图】）' },
                ],
                zhangsong_xiantu_targetIndex: state.generals.indexOf(general),
            },
        })
        addLog(state, `【${getGeneralName(xs)}】可发动【献图】`)
    }

    // 利熏②（李肃）：出牌阶段开始时判定，点数小于“珠”数则弃牌并失去体力
    if (hasSkillById(general, 'lisu_lixun')) {
        performSkillJudge(state, general, 'lixun', '利熏', {})
    }

    // 遗礼（陆绩）：出牌阶段开始时，失去1点体力或移去1个“橘”，令一名其他角色获得“橘”
    if (hasSkillById(general, 'luji_yili')) {
        const yiliOptions: { action: string; label: string }[] = []
        if (general.hp > 1) yiliOptions.push({ action: 'loseHp', label: '失去 1 点体力' })
        if ((general.orangeMarks ?? 0) > 0) yiliOptions.push({ action: 'orange', label: '移去 1 个“橘”' })
        if (yiliOptions.length > 0 && state.generals.some(g => g.alive && g !== general)) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'luji_yili',
                    skillName: '遗礼',
                    description: '失去1点体力或移去1个“橘”，令一名其他角色获得“橘”',
                    options: yiliOptions,
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【遗礼】`)
        }
    }

    // 急攻（界郭图逢纪）：出牌阶段开始时，可摸至多三张牌，本回合手牌上限等于本阶段造成的伤害
    if (hasSkillById(general, 'guotu_jie_jigong')) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'guotu_jie_jigong',
                skillName: '急攻',
                description: '摸至多三张牌，然后本回合手牌上限等于你本阶段造成的伤害值；阶段结束时若伤害值不小于摸的牌数，回复1点体力',
                options: [
                    { action: 'draw1', label: '摸1张牌' },
                    { action: 'draw2', label: '摸2张牌' },
                    { action: 'draw3', label: '摸3张牌' },
                    { action: 'decline', label: '不发动' },
                ],
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【急攻】`)
    }

    // 独锋（凌操）：锁定技，“选择至少一项”——两项都可行时也可两者都执行
    if (hasSkillById(general, 'lingcao_dufeng')) {
        const available = DUFENG_SLOTS.filter(s => !(general.abolishedSlots ?? []).includes(s))
        const canLoseHp = general.hp > 1
        const dufengOptions: { action: string; label: string }[] = []
        if (canLoseHp) dufengOptions.push({ action: 'loseHp', label: '失去1点体力' })
        if (available.length > 0) dufengOptions.push({ action: 'abolish', label: '废除一个装备栏' })
        if (canLoseHp && available.length > 0) dufengOptions.push({ action: 'both', label: '两项都执行' })
        if (dufengOptions.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_DUFENG_CHOICE,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    candidateSlots: available,
                    options: dufengOptions,
                    description: '选择至少一项：失去1点体力，或废除一个装备栏',
                },
            })
            addLog(state, `【${getGeneralName(general)}】【独锋】：选择失去1点体力或废除一个装备栏（至少一项）`)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【独锋】：已无可以执行的选项，跳过`)
    }

    if (hasSkillById(general, 'xiahouyuan_shensu') && !general.skillsUsedThisTurn.includes('xiahouyuan_shensu')) {
        const hasEquip = general.equip.weapon || general.equip.armor || general.equip.plus_horse || general.equip.minus_horse
        const hasHandEquip = general.hand.some(c => c.category === CardCategory.EQUIPMENT)
        if (hasEquip || hasHandEquip) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'xiahouyuan_shensu_2',
                    skillName: '神速二',
                    description: '跳过出牌阶段并弃一张装备牌，视为对一名角色使用一张杀',
                },
            })
        }
    }

    // 司敌（SP曹真）：其他角色的出牌阶段开始时
    maybeCaozhenSpSidiOtherActionStart(state, general)

    // 博览（钟琰）：出牌阶段开始时，当前回合角色可发动
    maybeBolanActionPhasePrompt(state, general)
    // 匡弼（界孙登）：出牌阶段开始时，令一名其他角色将至多三张牌置于你武将牌上
    maybeKuangbiStart(state, general)
    // 宵袭（牛辅）：锁定技，出牌阶段开始时减体力上限并选择攻击范围内的角色
    maybeNiufuXiaoxiActionStart(state, general)
}

export function isHpMaxOverall(state: GameState, general: GeneralInstance): boolean {
    return state.generals.every(
        (g) => !g.alive || g === general || g.hp <= general.hp,
    )
}



