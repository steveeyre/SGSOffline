import { enterDiscardPile } from './game-actions/card-loss-hooks'
/**
 * 结束阶段技能结算（runEndPhaseSkills）与「全场手牌最少」判定。
 *
 * 与回合推进主干没有共享状态。结算函数大多定义在 game-actions/index.ts，
 * 新模块不能引桶，由 initTurnEndPhase(deps) 注入；能直接 import 的
 * （chainGeneral / clearEquipSlot / pushReplacedEquip）走具体子模块。
 */
import { discardWenjiCardsAtTurnEnd } from './game-actions/liuqi-sp-skills'
import { maybeZhangrenChuanxinEnd, maybeCaofangWeizhuiEndPhase } from './game-actions/zhangren-caofang-skills'
import { maybeZhangliangFangtongEnd } from './game-actions/zhangliang-skills'
import { maybeSimazhaoXiezhengEnd, returnWeisiExiledAtTurnEnd } from './game-actions/simazhao-skills'
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    EQUIP_SLOT_ORDER,
    EquipmentCardName,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from './game-state'
import { noteSkillUsesReset } from './rule-reconciler'
import { drawCards } from './deck'
import { cardDisplayName, cardFullName, isSlashCard } from './card-utils'
import { generalHasSkill as hasSkillById, skillBlockedReason } from './skill-state'
import { pendingCtx } from './pending-context'
import { getGeneralName } from './generals'
import { chainGeneral } from './game-actions/damage'
import { clearEquipSlot, getCentralCards, isWithinDistanceOne, pushReplacedEquip } from './game-actions/base'
import { maybeJinmingZhaobingXiangxuEndPhase } from './game-actions/laiyinger-skills'
import { maybeJiangweiSpEndPhase } from './game-actions/jiangwei-sp-skills'
import { takeCardFromArea } from './game-actions/skill-primitives'
import { maybeQiaoshiEndPhase } from './game-actions/caoying-skills'
import { resolveSkillX } from './game-actions/skill-x'
import {
    maybeFuqianJueyongEndPhase, maybeLiulingXiaoyeEndPhase, maybeYangzhiHuaishuangEndPhase,
} from './game-actions/liuling-yuanhuan-fuqian-yangzhi-skills'
import { maybeWangbiYingying } from './game-actions/wangbi-skills'
import { maybeXujingBoming, sweepXujingEjianLoss } from './game-actions/zhanghe-xing-skills'
import { maybeShenpeiBeizhan } from './game-actions/shenpei-skills'
import { maybeChenqunShiDingpinTurnEnd } from './game-actions/sunquan-zhi-skills'
import { maybeGuojiaSpXianmouTurnEnd } from './game-actions/guojia-sp-skills'
import { maybeChentaiChenyongEnd } from './game-actions/chentai-skills'
import { maybePangtongMouYinmouTurnEnd } from './game-actions/pangtong-mou-skills'
import { maybeDongyuanChengenTurnEnd } from './game-actions/dongyuan-skills'
import { maybeDiaochanSpMihuiEnd, maybeDiaochanSpSizhiEnd } from './game-actions/jiaxu-sp-skills'
import { maybeLvbosheQingjunEnd } from './game-actions/lvboshe-skills'
import { maybeWangjiJieJinquEnd } from './game-actions/wangji-jie-skills'
import { maybeCaiwenjiJieQvzhongEnd } from './game-actions/caiwenji-jie-skills'
import { maybeCaorenBangbeiEnd } from './game-actions/caoren-skills'
import { clearHuaibing } from './game-actions/liufeng-sp-skills'
import { maybeMifangHuoeEnd } from './game-actions/mifang-skills'
import { maybeBianyueWuxieEnd } from './game-actions/bianyue-skills'
import { maybeChengbian } from './game-actions/liubei-sp-trigger'
import { maybeAskZhoufeiKongshengEnd } from './game-actions/zhoufei-kongsheng'
import { maybeLiuqiTunjiangEnd } from './game-actions/liuqi-skills'
import { maybeXushiFuzhuEnd } from './game-actions/brawl-phase-skills'

export interface TurnEndPhaseDeps {
    maybePingjian: (state: GameState, ...args: any[]) => any
    triggerBifa: (state: GameState, ...args: any[]) => any
    triggerDaili: (state: GameState, ...args: any[]) => any
    triggerFanshiAwaken: (state: GameState, ...args: any[]) => any
    triggerGoude: (state: GameState, ...args: any[]) => any
    triggerJieliEnd: (state: GameState, ...args: any[]) => any
    triggerKuanshi: (state: GameState, ...args: any[]) => any
    triggerLizhan: (state: GameState, ...args: any[]) => any
    triggerNishou: (state: GameState, ...args: any[]) => any
    triggerPitian: (state: GameState, ...args: any[]) => any
    triggerQiluan: (state: GameState, ...args: any[]) => any
    triggerShefu: (state: GameState, ...args: any[]) => any
    triggerShuliang: (state: GameState, ...args: any[]) => any
    triggerXiaoji: (state: GameState, ...args: any[]) => any
    virtualSlashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    triggerLiangyinIn: (state: GameState) => void
}

let maybePingjian: TurnEndPhaseDeps['maybePingjian']
let triggerBifa: TurnEndPhaseDeps['triggerBifa']
let triggerDaili: TurnEndPhaseDeps['triggerDaili']
let triggerFanshiAwaken: TurnEndPhaseDeps['triggerFanshiAwaken']
let triggerGoude: TurnEndPhaseDeps['triggerGoude']
let triggerJieliEnd: TurnEndPhaseDeps['triggerJieliEnd']
let triggerKuanshi: TurnEndPhaseDeps['triggerKuanshi']
let triggerLizhan: TurnEndPhaseDeps['triggerLizhan']
let triggerNishou: TurnEndPhaseDeps['triggerNishou']
let triggerPitian: TurnEndPhaseDeps['triggerPitian']
let triggerQiluan: TurnEndPhaseDeps['triggerQiluan']
let triggerShefu: TurnEndPhaseDeps['triggerShefu']
let triggerShuliang: TurnEndPhaseDeps['triggerShuliang']
let triggerXiaoji: TurnEndPhaseDeps['triggerXiaoji']
let virtualSlashTargetIndices: TurnEndPhaseDeps['virtualSlashTargetIndices']
let triggerLiangyinIn: TurnEndPhaseDeps['triggerLiangyinIn']

export function initTurnEndPhase(deps: TurnEndPhaseDeps): void {
    maybePingjian = deps.maybePingjian
    triggerBifa = deps.triggerBifa
    triggerDaili = deps.triggerDaili
    triggerFanshiAwaken = deps.triggerFanshiAwaken
    triggerGoude = deps.triggerGoude
    triggerJieliEnd = deps.triggerJieliEnd
    triggerKuanshi = deps.triggerKuanshi
    triggerLizhan = deps.triggerLizhan
    triggerNishou = deps.triggerNishou
    triggerPitian = deps.triggerPitian
    triggerQiluan = deps.triggerQiluan
    triggerShefu = deps.triggerShefu
    triggerShuliang = deps.triggerShuliang
    triggerXiaoji = deps.triggerXiaoji
    virtualSlashTargetIndices = deps.virtualSlashTargetIndices
    triggerLiangyinIn = deps.triggerLiangyinIn
}

import { maybeXiahouyuanJieZhengzi } from './game-actions/xiahouyuan-jie-skills'
import { maybeFenweiEnd } from './game-actions/zhugeliang-sp-skills'
import { maybeWendPhaseTail } from './game-actions/lvbu-shen-skills'
import { maybeXingzuoEnd } from './game-actions/ruanyu-skills'
import { maybeRanshangEnd } from './game-actions/wutugu-skills'
import { maybeBixinEnd } from './game-actions/zhongyan-zu-skills'
import { maybeYunyingEnd } from './game-actions/xunshu-zu-skills'
import { maybeMuruiDeathTurnEnd } from './game-actions/zhangyi-skills'
import { maybeFenyueTurnEnd } from './game-actions/huangfusong-skills'
import { maybeXiahuiTurnEnd } from './game-actions/dongbai-skills'
import { maybeManyiEnd } from './game-actions/gaoding-skills'
import { maybeWeidangEnd } from './game-actions/sunziliufang-skills'
import { clearDouzhenTurn } from './game-actions/liyixiejing-skills'
import { maybeXiaanDebtEnd, maybeXiaanEnd } from './game-actions/yangyi-skills'
import { maybeXianguoEnd } from './game-actions/huangzhong-shan-skills'
import { noteTuiguSkippedTurnEnd } from './game-actions/simayi-shan-skills'
import { maybeTuweiEnd } from './game-actions/zhangliao-shan-skills'
import { maybeLiuzhangMouJutuEnd } from './game-actions/liuzhang-mou-skills'
import { maybeYangfengMouXieshi } from './game-actions/yangfeng-mou-skills'
import { maybeGuotuQushiEnd, maybeTianfengMouJianExpireEnd } from './game-actions/mou-new-batch-skills'
import { maybeGuoyiEnd } from './game-actions/luoxian-sp-skills'
import { maybeGuanpingSpLongyinEnd } from './game-actions/guanping-sp-skills'
import { maybeYangciJiandzhiEnd, maybeYangbiaoYichiEnd } from './game-actions/wang-yang-zu-skills'
import { maybeXunshuangQingliAll } from './game-actions/zu-xun-lu-skills'
import { maybePhaseEndBatchSkills } from './game-actions/zu-zhuge-misc-skills'
import { maybeLechenPoruiEnd } from './game-actions/lechen-zhanghu-skills'
import { maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from './game-actions/brawl-phase-skills'
import { maybeDongheFuxuTurnEnd } from './game-actions/brawl-hand-skills'
import { maybeCaoyiMiyiEnd, maybeCaozhenShiSifengEndPhase, maybeCaozhenShiSifengTargetTurnEnd, maybeLvlingqiZhuangrongTurnEnd, maybeMouzhangxiuHaoyiEnd, maybeCaosongYizhengEnd } from './game-actions/brawl-passive-new-skills'
import { maybePanghongGangjianTurnEnd, maybeXiahoujieZhuangdanTurnEnd } from './game-actions/panghong-xiahoujie-skills'
import { maybeZhugeguoYuhuaEnd } from './game-actions/zhugeguo-skills'
import { maybeJijiangEndPhase } from './game-actions/lord-skills'
import { maybeChenlinMouZhuanwenEnd } from './game-actions/five-new-generals-skills'
import { maybeDianweiMouKangyongTurnEnd } from './game-actions/dianwei-mou-skills'
import { maybeJibenZhishiEnd } from './game-actions/jiping-skills'
import { maybeCoopEndPhase } from './game-actions/coop-new-skills'

export function runEndPhaseSkills(state: GameState, general: GeneralInstance): void {
    const name = getGeneralName(general)
    // 趋势（郭图）：有“趋”的角色的结束阶段移去“趋”并结算摸牌
    maybeGuotuQushiEnd(state, general)
    // 执谏（谋田丰）：“谏”至目标的下个回合结束时失效
    maybeTianfengMouJianExpireEnd(state, general)
    // 啸野（刘伶）：一名角色的结束阶段开始时，若刘伶本回合使用过【酒】
    maybeLiulingXiaoyeEndPhase(state, general)
    // 绝勇②（傅佥）：按置入顺序依次结算“绝”
    maybeFuqianJueyongEndPhase(state, general)
    // 怀霜（杨芷）：获得一张【桃】，然后失去1点体力
    maybeYangzhiHuaishuangEndPhase(state, general)
    // 指誓（吉平）：回合结束时按剩余【杀】次数摸牌或摸至手牌上限并获得一个“指”
    maybeJibenZhishiEnd(state, general)
    // 蜜饴（曹轶）：结束阶段执行另一项
    maybeCaoyiMiyiEnd(state, general)
    // 矜名结算 / 诏兵 / 襄戌
    maybeJinmingZhaobingXiangxuEndPhase(state, general)
    maybeJiangweiSpEndPhase(state, general)
    maybeCoopEndPhase(state, general)
    // 羽化（诸葛果）：结束阶段观看牌堆顶
    maybeZhugeguoYuhuaEnd(state, general)
    // 伺锋（势曹真）：结束阶段分配“伺锋” / 目标回合结束时有“伺锋”未移去
    maybeCaozhenShiSifengEndPhase(state, general)
    maybeCaozhenShiSifengTargetTurnEnd(state)
    // 妆戎（吕玲绮）/ 豪义（谋张绣）/ 翊正（曹嵩）
    maybeLvlingqiZhuangrongTurnEnd(state)
    maybeMouzhangxiuHaoyiEnd(state, general)
    maybeCaosongYizhengEnd(state, general)
    // 刚简（庞宏）/ 壮胆（夏侯杰）
    maybePanghongGangjianTurnEnd(state)
    maybeXiahoujieZhuangdanTurnEnd(state, general)
    // 谏直（族杨赐）/ 义叱（族杨彪）：结束阶段
    maybeYangciJiandzhiEnd(state, general)
    maybeYangbiaoYichiEnd(state, general)
    // 清励（族荀爽）：每回合结束时将手牌摸至已损失体力值（至多 5）
    maybeXunshuangQingliAll(state)
    // 龙吟（SP关平）：本回合的摸牌欠账在此结算（红色【杀】当事人 / 弃同色牌的使用者）
    maybeGuanpingSpLongyinEnd(state)
    // 据土②（谋刘璋）：每回合结束时，本回合未受伤且手牌≤体力则摸两张
    maybeLiuzhangMouJutuEnd(state)
    // 挟势（谋杨奉）：其他角色的结束阶段，手牌数与本回合开始时不同则视为使用一张本回合进弃牌堆的牌
    maybeYangfengMouXieshi(state, general)
    // 伪谠（孙资刘放）：其他角色的结束阶段
    maybeWeidangEnd(state, general)
    // 破锐（乐綝）：其他角色的结束阶段
    maybeLechenPoruiEnd(state, general)
    // 摹画（徐妏）/ 金汤（SP文聘）
    maybeXuwenMohuaTurnEnd(state, general)
    maybeWenpinSpJintangTurnEnd(state, general)
    // 奋钺（皇甫嵩）：每回合结束时，本回合自己受伤或有角色受过属性伤害
    maybeFenyueTurnEnd(state)
    // 黠慧②（董白）：本回合有角色的“黠慧”牌减少时可发动连诛
    maybeXiahuiTurnEnd(state)
    // 蛮异（高定）：结束阶段三选一（含背水）
    maybeManyiEnd(state, general)
    // 斗阵（李异谢旌）：回合结束清掉「自己的回合内」标记
    clearDouzhenTurn(general)
    // 狷狭（杨仪）：结束阶段可视为依次使用至多三张单目标普通锦囊
    maybeXiaanEnd(state, general)
    // 献馘（闪黄忠）：按本回合伤害量 / 登难目标的受伤情况重置限定技
    maybeXianguoEnd(state, general)
    // 蜕骨（闪司马懿）：本回合因翻面被跳过 → 记下补一个额外回合（由 resumeAdvanceAfterTurn 消费）
    noteTuiguSkippedTurnEnd(state, general)
    // 突围（闪张辽）：本回合未受伤的目标各获得你一张牌
    maybeTuweiEnd(state, general)
    // 狷狭：欠账到期（本角色须视为对杨仪使用等量张【杀】）
    maybeXiaanDebtEnd(state, general)
    // 果毅（SP罗宪）：本回合失去过牌就按失去牌的类型数依次执行
    maybeGuoyiEnd(state, general)
    // 先谋（SP郭嘉）：一名角色的回合结束时，若其本回合失去过牌，按转换技形态发动
    maybeGuojiaSpXianmouTurnEnd(state)
    // 寅谋（谋庞统）：一名角色的回合结束时，若失去的手牌数不小于其当前手牌数
    maybePangtongMouYinmouTurnEnd(state)
    // 沉勇（陈泰）：结束阶段按本回合使用牌的类别数摸牌
    maybeChentaiChenyongEnd(state, general)
    // 承恩（董予安）：每回合结束时，若当前回合角色手牌数不大于董予安，可与一名角色拼点
    maybeDongyuanChengenTurnEnd(state, general)
    // 整备（界郝昭）：自己的结束阶段开始时二选一；
    // 无前③（神吕布）：手里没有伤害类卡牌时从牌堆/弃牌堆补一张。
    maybeWendPhaseTail(state, general)
    // 兴作（阮瑀）：本回合发动过兴作①时，结束阶段可令一名有手牌的角色用所有手牌替换牌堆底三张
    maybeXingzuoEnd(state, general)
    // 燃殇②（兀突骨）：结束阶段按“燃”标记数失去体力，X>2 时减上限并摸两张
    maybeRanshangEnd(state, general)
    // 笔心（张芝）：任意角色的结束阶段可声明牌的类别并摸牌（洗墨会逐步收窄）
    maybeBixinEnd(state, general)
    // 炴营（王必）：结束阶段重铸三张牌，全为自己的牌则依次蓄谋
    maybeWangbiYingying(state, general)
    // 云影（族荀灌）：每个结束阶段按上次“遁迹”目标的两项状态执行效果
    maybeYunyingEnd(state)
    // 骁果②（界乐进）：一名角色的结束阶段，若本回合有装备牌进入弃牌堆，你摸一张牌
    for (const yj of state.generals) {
        if (!yj.alive || !hasSkillById(yj, 'yuejin_jie_xiaoguo')) continue
        const equipDiscarded = state.discard.some(c =>
            c.category === CardCategory.EQUIPMENT
            && (c.centralTurn === state.turnSerial || c.replacedEquipTurn === state.turnSerial))
        if (!equipDiscarded) continue
        const xgDrawn = drawCards(state, 1)
        yj.hand.push(...xgDrawn)
        addLog(state, `【${getGeneralName(yj)}】【骁果】本回合有装备牌进入弃牌堆，摸${xgDrawn.length}张牌`)
    }
    // 怀兵（SP刘封）：被改写的摸牌数 / 出杀次数 / 手牌上限只作用于这一个回合
    clearHuaibing(state, general)
    // 解烦（界韩当）：第一轮发动后于本回合结束时复原
    for (const g of state.generals) {
        if (g.jiefanRestoreTurn === undefined || g.jiefanRestoreTurn !== state.turnSerial) continue
        g.jiefanRestoreTurn = undefined
        g.usedLimitedSkills = g.usedLimitedSkills.filter((id) => id !== 'handang_jiefan')
        noteSkillUsesReset(state, g, 'handang_jiefan')
        addLog(state, `【${getGeneralName(g)}】的【解烦】于回合结束时复原`)
    }
    const aliveOthers = state.generals.filter(g => g.alive && g !== general)
    const allies = aliveOthers.filter(g => g.faction === general.faction)
    const enemies = aliveOthers.filter(g => g.faction !== general.faction)
    const handValue = (c: Card): number => {
        if (c.name === 'peach') return 100
        if (c.name === 'dodge') return 80
        if (c.name === 'attack' || c.name === 'fire_slash' || c.name === 'thunder_slash') return 70
        if (c.name === 'wine') return 55
        if (c.name === 'draw_two' || c.name === 'dismantle' || c.name === 'steal') return 75
        if (c.category === CardCategory.EQUIPMENT) return 50
        return 30
    }
    const lowestCards = (g: GeneralInstance, count: number): Card[] =>
        [...g.hand].sort((a, b) => handValue(a) - handValue(b)).slice(0, count)

    // 审时（蒯良蒯越）：阴面交出的牌若仍在接收者手牌/装备区，回合结束时你摸至四张
    for (const g of state.generals) {
        if (g.shenshiGiftTurn !== state.turnSerial) continue
        const giftId = g.shenshiGiftCardId
        const recvIdx = g.shenshiGiftReceiverIndex
        g.shenshiGiftCardId = undefined
        g.shenshiGiftReceiverIndex = undefined
        g.shenshiGiftTurn = undefined
        if (!g.alive || giftId === undefined || recvIdx === undefined) continue
        const recv = state.generals[recvIdx]
        if (!recv) continue
        const stillHeld = recv.hand.some((c) => c.id === giftId)
            || Object.values(recv.equip).some((c) => c?.id === giftId)
        if (!stillHeld) continue
        const need = Math.max(0, 4 - g.hand.length)
        if (need === 0) continue
        const drawn = drawCards(state, need)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【审时】交给【${getGeneralName(recv)}】的牌仍在其区域，摸${drawn.length}张牌至四张`)
    }

    // 整辎（界夏侯渊）：本回合伤害 >= 体力时回复1点并复原武将牌
    maybeXiahouyuanJieZhengzi(state, general)

    // 结营（神刘备）④：结束阶段，横置一名其他角色，然后已横置的角色各摸一张牌
    if (hasSkillById(general, 'liubei_shen_jieying')) {
        const jyPool = [...aliveOthers].sort((a, b) => {
            // 攻略口径：优先横置未横置的队友（卖血/屯牌/即将行动），避免把藤甲队友连进传导链；
            // 敌方只在没有可横置队友时才作为兜底，且不优先给敌方加手牌上限
            const jyRank = (g: typeof general) => {
                const ally = g.faction === general.faction
                const vine = g.equip?.armor?.name === EquipmentCardName.VINE
                if (ally && !vine) return g.chained ? 3 : 0
                if (ally && vine) return 4
                return g.chained ? 5 : 2
            }
            return (jyRank(a) - jyRank(b)) || b.hand.length - a.hand.length
        })
        const jyTarget = jyPool[0]
        if (jyTarget) chainGeneral(state, jyTarget, '结营')
        // ④的摸牌是「令任意名已横置的角色各摸一张牌」——横置到敌方也只是为了开战，
        // 把牌送给敌方没有收益，按己方阵营结算（自己也是己方且始终横置）。
        const jyChained = state.generals.filter(g => g.alive && g.chained && g.faction === general.faction)
        for (const g of jyChained) {
            const jyDrawn = drawCards(state, 1)
            g.hand.push(...jyDrawn)
        }
        addLog(state, `【${name}】【结营】${jyTarget ? `横置【${getGeneralName(jyTarget)}】，` : ''}${jyChained.length}名已横置的角色各摸一张牌`)
    }

    // 返势（谋曹爽·觉醒技）：结束阶段，“渐专”剩余选项数小于2 → 觉醒
    triggerFanshiAwaken(state, general)

    // 星卜（谯周）：结束阶段亮出牌堆顶三张牌，选择一名其他角色按红牌数获得效果
    if (hasSkillById(general, 'qiaozhou_xingbu')) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'qiaozhou_xingbu', skillName: '星卜',
                description: '亮出牌堆顶的三张牌，然后可选择一名其他角色，令其根据红色牌数获得对应效果',
                endPhaseSkill: true,
            },
        })
        addLog(state, `【${name}】可发动【星卜】`)
    }

    // 诈夺（赵云）：获得两名其他角色各一张牌，再结算【杀】与【决斗】
    if (hasSkillById(general, 'zhaoyun_zhaduo')
        && state.generals.filter(g => g.alive && g !== general
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0)).length >= 2) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhaoyun_zhaduo', skillName: '诈夺',
                description: '获得两名其他角色各一张牌，视为对其中一名使用一张【杀】，另一名角色视为对你使用一张【决斗】',
                endPhaseSkill: true,
            },
        })
        addLog(state, `【${name}】可发动【诈夺】`)
    }

    // 辟田（郑浑）：结束阶段摸至手牌上限（至多五张），然后失去因此获得的上限加值
    triggerPitian(state, general)

    // 巧变（张郃-竞）：回合结束时，若本回合有阶段被跳过，你摸一张牌
    if (hasSkillById(general, 'zhanghe_jie_qiaobian')
        && (general.skippedPhasesThisTurn?.length ?? 0) > 0) {
        const qbDrawn = drawCards(state, 1)
        general.hand.push(...qbDrawn)
        addLog(state, `【${name}】【巧变】本回合有阶段被跳过，摸${qbDrawn.length}张牌`)
    }

    // 暮锐（张翼）：有角色死亡的回合结束后，可使用一张牌
    maybeMuruiDeathTurnEnd(state)

    // 生息（蒋琬-竞）：一名角色回合结束时，若其已受伤，可弃置其X张牌，然后其回复1点体力
    for (const jw of state.generals) {
        if (!jw.alive || !hasSkillById(jw, 'jiangwan_jing_shengxi')) continue
        if (general.hp >= general.maxHp) continue
        const lost = general.maxHp - general.hp
        const pool = [
            ...general.hand.map(c => c.id),
            ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
        ]
        if (pool.length < lost) continue
        const jwIdx = state.generals.indexOf(jw)
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'jiangwan_jing_shengxi'
            && p.targetGeneralIndex === jwIdx)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: jwIdx,
            context: {
                skillId: 'jiangwan_jing_shengxi', skillName: '生息',
                description: `【${name}】已受伤，可弃置其${lost}张牌，然后其回复1点体力`,
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
                jiangwan_jing_shengxi_targetIndex: state.generals.indexOf(general),
                jiangwan_jing_shengxi_count: lost,
            },
        })
        addLog(state, `【${getGeneralName(jw)}】可发动【生息】`)
    }

    // 诫训（薛综）：结束阶段可选发动，目标由薛综指定（摸♦数张，再弃此前发动次数张）
    if (hasSkillById(general, 'xuezong_jiexun') && general.alive && aliveOthers.length > 0) {
        // 「场上♦牌数」只数装备区和判定区的♦牌，手牌不计入场上的牌
        const diamondCount = state.generals.reduce((sum, g) => {
            const cards = [...Object.values(g.equip).filter((c): c is Card => !!c), ...g.judgeZone]
            return sum + cards.filter((c) => c.suit === CardSuit.DIAMOND).length
        }, 0)
        if (diamondCount > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'xuezong_jiexun', skillName: '诫训',
                    description: `令一名其他角色摸${diamondCount}张牌，然后其弃置${general.jiexunUses ?? 0}张牌`,
                    endPhaseSkill: true,
                    targetSelectOnActivate: true,
                    maxTargets: 1,
                    xuezong_jiexun_diamondCount: diamondCount,
                    xuezong_jiexun_uses: general.jiexunUses ?? 0,
                },
            })
            addLog(state, `【${name}】可发动【诫训】`)
        }
    }

    // ══ 乱斗版扩展（二）结束阶段技能 ══
    // 崩坏（界董卓 / 诸葛诞觉醒后）：锁定技，结束阶段选择失去1点体力或减1点体力上限（酒池③可使本回合失效）
    const banghuaiId = hasSkillById(general, 'dongzhuo_banghuai')
        ? (skillBlockedReason(general, 'dongzhuo_banghuai', {
            turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
        }) ? '' : 'dongzhuo_banghuai')
        : hasSkillById(general, 'zhugedan_benghuai') && !skillBlockedReason(general, 'zhugedan_benghuai', {
            turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
        }) ? 'zhugedan_benghuai' : ''
    if (general.alive && banghuaiId) {
        const lowestHp = Math.min(...state.generals.filter(g => g.alive).map(g => g.hp))
        if (general.hp > lowestHp) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: banghuaiId, skillName: '崩坏',
                    description: '你不是全场体力值最低的角色：选择失去1点体力或减1点体力上限',
                    endPhaseSkill: true,
                    options: [
                        { action: 'loseHp', label: '失去1点体力' },
                        { action: 'reduceMaxHp', label: '减1点体力上限' },
                    ],
                },
            })
        }
    }
    // 放权（刘禅）：本回合跳过出牌阶段后，结束时弃一张手牌令一名其他角色执行额外回合
    if (hasSkillById(general, 'liushan_jie_fangquan') && general.alive
        && general.fangquanTurn !== undefined && general.fangquanTurn === state.turnSerial
        && general.hand.length > 0 && aliveOthers.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'liushan_jie_fangquan', skillName: '放权',
                description: '弃置一张手牌，令一名其他角色执行一个额外的回合',
                candidateIndices: aliveOthers.map(g => state.generals.indexOf(g)),
            },
        })
        addLog(state, `【${name}】可发动【放权】令一名其他角色执行额外回合`)
    }
    // 追忆（界步练师）：限定技，令一名其他角色摸三张牌并回复1点体力；死亡时可对其再次发动
    if (hasSkillById(general, 'bulianshi_zhuiyi') && general.alive
        && !general.usedLimitedSkills.includes('bulianshi_zhuiyi')
        && aliveOthers.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'bulianshi_zhuiyi', skillName: '追忆',
                description: '令一名其他角色摸三张牌并回复1点体力',
                endPhaseSkill: true,
                targetSelectOnActivate: true,
                maxTargets: 1,
            },
        })
    }
    // 武烈（界孙坚）：限定技，失去任意点体力，令等量其他角色获得“烈”
    if (hasSkillById(general, 'sunjian_wulie') && general.alive && general.hp > 1
        && !general.usedLimitedSkills.includes('sunjian_wulie')) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'sunjian_wulie', skillName: '武烈',
                description: `选择至多${Math.max(1, general.hp - 1)}名其他角色，失去等量体力，令其各获得1个“烈”标记`,
                endPhaseSkill: true,
                targetSelectOnActivate: true,
                maxTargets: Math.max(1, general.hp - 1),
            },
        })
    }
    // 诱敌（周鲂）
    if (hasSkillById(general, 'zhoufang_youdi') && general.alive && general.hand.length > 0
        && aliveOthers.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhoufang_youdi', skillName: '诱敌',
                description: '令一名其他角色弃置你的一张手牌：若不为【杀】你获得其一张牌；若为黑色你摸一张牌',
                endPhaseSkill: true,
                targetSelectOnActivate: true,
                maxTargets: 1,
            },
        })
    }
    // 评荐（许劭）：结束阶段可再次发动
    if (hasSkillById(general, 'xushao_pingjian')) {
        maybePingjian(state, general, 'end')
    }
    // 困奋（谋姜维）：结束阶段，可失去1点体力摸两张牌
    if (hasSkillById(general, 'jiangwei_mou_kunfen') && general.alive
        && general.hp > 0 && general.kunfenTurn !== state.turnSerial) {
        general.kunfenTurn = state.turnSerial
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'jiangwei_mou_kunfen', skillName: '困奋',
                description: '失去1点体力，摸两张牌',
                options: [
                    { action: 'loseHp', label: '失去1点体力，摸两张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                endPhaseSkill: true,
            },
        })
        addLog(state, `【${name}】可发动【困奋】`)
    }
    // 燃己（谋姜维）：结束阶段，按本回合使用过牌的阶段数获得【困奋】或【诈降】
    if (hasSkillById(general, 'jiangwei_mou_ranji') && general.alive
        && !general.usedLimitedSkills.includes('jiangwei_mou_ranji')) {
        const phaseCount = new Set(general.usedCardPhases ?? []).size
        const canKunfen = phaseCount >= general.hp
        const canZhaoxiang = phaseCount <= general.hp
        const ranjiOptions = [
            ...(canKunfen && canZhaoxiang ? [{ action: 'both', label: '同时获得【困奋】和【诈降】' }] : []),
            ...(canKunfen ? [{ action: 'kunfen', label: '获得【困奋】' }] : []),
            ...(canZhaoxiang ? [{ action: 'zhaoxiang', label: '获得【诈降】' }] : []),
            { action: 'decline', label: '不发动' },
        ]
        if (ranjiOptions.some(o => o.action !== 'decline')) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'jiangwei_mou_ranji', skillName: '燃己',
                    description: `本回合于${phaseCount}个阶段使用过牌（体力值${general.hp}），获得一个技能`,
                    options: ranjiOptions,
                    endPhaseSkill: true,
                },
            })
            addLog(state, `【${name}】可发动【燃己】`)
        }
    }
    // 双雄②（界颜良文丑）：获得本回合对你造成伤害的牌
    if (hasSkillById(general, 'yanliang_shuangxiong') && (general.damagedCardIds ?? []).length > 0) {
        const gained: Card[] = []
        for (const cid of general.damagedCardIds!) {
            const di = state.discard.findIndex(c => c.id === cid)
            if (di >= 0) gained.push(state.discard.splice(di, 1)[0])
        }
        general.damagedCardIds = []
        if (gained.length > 0) {
            general.hand.push(...gained)
            addLog(state, `【${name}】发动【双雄】，获得本回合造成伤害的 ${gained.length} 张牌`)
        }
    }
    // 长标（界祝融）：本阶段造成过伤害则摸等量的牌
    if (hasSkillById(general, 'zhurong_changbiao') && (general.changbiaoDamaged ?? 0) > 0) {
        const drawN = general.changbiaoDamaged!
        general.changbiaoDamaged = 0
        const drawn = drawCards(state, drawN)
        general.hand.push(...drawn)
        addLog(state, `【${name}】【长标】摸${drawn.length}张牌`)
    }
    // 箜声（界周妃）：该角色（当前回合角色）的结束阶段，界周妃可以使用其武将牌上的一张牌
    if (general.kongshengActive) {
        maybeAskZhoufeiKongshengEnd(state, general)
    }

    // 镇骨（郝昭）：结束阶段选择一名其他角色
    if (hasSkillById(general, 'haozhao_zhengu')) {
        const zgCandidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general)
            .map(({ i }) => i)
        if (zgCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'haozhao_zhengu',
                    skillName: '镇骨',
                    description: '选择一名其他角色：你与其的回合结束时，其将手牌摸至或弃置至与你相同',
                    candidateIndices: zgCandidates,
                },
            })
            addLog(state, `【${name}】可发动【镇骨】`)
        }
    }

    // 镇骨：被镇骨者在其回合结束时结算
    if (general.zhenguBy !== undefined) {
        const zgOwnerIdx = general.zhenguBy
        const zgOwner = state.generals[zgOwnerIdx]
        general.zhenguBy = undefined
        if (zgOwner?.alive) {
            // 仍由镇骨持有者（郝昭）决定摸牌还是弃牌
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: zgOwnerIdx,
                context: {
                    skillId: 'haozhao_zhengu',
                    skillName: '镇骨',
                    description: `【${getGeneralName(zgOwner)}】的【镇骨】：令【${getGeneralName(general)}】将手牌摸至或弃置至与你相同`,
                    options: [
                        { action: 'draw', label: '令其将手牌摸至与你相同（至多摸至五张）' },
                        { action: 'discard', label: '令其将手牌弃置至与你相同' },
                    ],
                    haozhao_zhengu_ownerIndex: zgOwnerIdx,
                    haozhao_zhengu_targetIndex: state.generals.indexOf(general),
                },
            })
        }
    }

    // 醇醪（程普）：结束阶段将若干张【杀】置于武将牌上
    // 界程普的醇醪改为“弃置时收集”，此处不再询问
    if (hasSkillById(general, 'chengpu_chunlao')
        && !hasSkillById(general, 'chengpu_jie_chunlao')
        && (general.generalPile?.length ?? 0) === 0) {
        const chunlaoSlashes = general.hand.filter(isSlashCard)
        if (chunlaoSlashes.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'chengpu_chunlao',
                    skillName: '醇醪',
                    description: '将若干张【杀】置于武将牌上，称为“醇”（至少一张）',
                    count: chunlaoSlashes.length,
                    minCount: 1,
                    mode: 'pile',
                    candidateCardIds: chunlaoSlashes.map(c => c.id),
                    endPhase: true,
                },
            })
            addLog(state, `【${name}】可发动【醇醪】`)
        }
    }

    // 极奢②（岑昏）：没有手牌时，可横置至多X名角色（X为体力值）
    if (hasSkillById(general, 'cenhun_jishe') && general.hand.length === 0 && general.hp > 0) {
        const jsCandidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general)
            .map(({ i }) => i)
        if (jsCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'cenhun_jishe_end',
                    skillName: '极奢',
                    description: `横置至多${general.hp}名角色`,
                    candidateIndices: jsCandidates,
                    multi: true,
                    maxPicks: Math.min(general.hp, jsCandidates.length),
                    endPhaseSkill: true,
                },
            })
            addLog(state, `【${name}】可发动【极奢】横置角色`)
        }
    }

    // 博名（许靖）：本回合获得过牌时，结束阶段展示手牌并按相同牌名数令角色摸牌
    maybeXujingBoming(state, general)

    // 樵拾（界夏侯氏）：每个结束阶段，可与当前回合角色各摸一张牌；手牌数不相等则本轮失效
    maybeQiaoshiEndPhase(state, general)

    // 备战（审配）：结束阶段可失去1点体力，令一名角色将手牌补至其体力上限（至多5张）
    maybeShenpeiBeizhan(state, general)

    // 伏间（曹婴）已移至准备阶段。

    // 盟势（谋鲁肃）：限定技，结束阶段调平两名角色的体力
    if (hasSkillById(general, 'lusu_mou_mengshi')
        && !general.usedLimitedSkills.includes('lusu_mou_mengshi')
        && aliveOthers.length >= 2) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'lusu_mou_mengshi',
                skillName: '盟势',
                description: '选择两名其他角色：体力较少者回复X点体力，体力较多者失去X点体力（X为两者体力值的差）',
                candidateIndices: aliveOthers.map(g => state.generals.indexOf(g)),
                multi: true,
                maxPicks: 2,
                lusuMengshiSelect: true,
            },
        })
        addLog(state, `【${name}】可发动【盟势】`)
    }

    // 俭衣（蒋钦）：其他角色的回合结束时，若弃牌堆中有本回合因弃置置入的防具牌，选择一张获得之
    for (const jq of state.generals) {
        if (!jq.alive || jq === general) continue
        if (!hasSkillById(jq, 'jiangqin_jianyi')) continue
        const jianyiCards = getCentralCards(state).filter(c =>
            c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.ARMOR)
        if (jianyiCards.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(jq),
            context: {
                skillId: 'jiangqin_jianyi',
                skillName: '俭衣',
                mandatory: true,
                description: '选择一张本回合因弃置置入弃牌堆的防具牌获得之',
                jiangqin_jianyi_cardIds: jianyiCards.map(c => c.id),
                options: jianyiCards.map(c => ({ action: `take:${c.id}`, label: `获得${cardFullName(c)}` })),
            },
        })
        addLog(state, `【${getGeneralName(jq)}】发动【俭衣】`)
    }

    // 秘计（王异）：已受伤时可摸X张，然后将等量手牌交给其他角色
    if (hasSkillById(general, 'wangyi_miji') && general.hp < general.maxHp) {
        const x = resolveSkillX(state, general, 'wangyi_miji', 'x', general.maxHp - general.hp)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'wangyi_miji',
                skillName: '秘计',
                description: `摸${x}张牌，然后可将等量的手牌交给其他角色`,
                wangyi_miji_drawCount: x,
            },
        })
    }

    // 贞烈②（界王异）：本回合发动过【贞烈】的角色，可在本回合的结束阶段发动一次【秘计】
    for (const wy of state.generals) {
        if (!wy.alive || wy === general) continue
        if (!wy.mijiExtraThisTurn) continue
        if (!hasSkillById(wy, 'wangyi_miji')) continue
        wy.mijiExtraThisTurn = false
        const mijiX = resolveSkillX(state, wy, 'wangyi_miji', 'x', Math.max(0, wy.maxHp - wy.hp))
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(wy),
            context: {
                skillId: 'wangyi_miji',
                skillName: '秘计',
                description: `【贞烈】：本回合的结束阶段发动一次【秘计】，摸${mijiX}张牌`,
                wangyi_miji_drawCount: mijiX,
            },
        })
        addLog(state, `【${getGeneralName(wy)}】因【贞烈】可发动【秘计】`)
    }

    // 进趋（王基）：结束阶段可摸两张，然后将手牌弃置至本回合奇制次数张（次数可为 0/1）
    const qizhi = general.qizhiCount ?? 0
    // 界王基的进趋是另一套结算（回收本回合弃置的伤害牌），不在这里询问
    if (hasSkillById(general, 'wangji_jinqu') && !hasSkillById(general, 'wangji_jie_jinqu')) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'wangji_jinqu',
                skillName: '进趋',
                description: `摸两张牌，然后将手牌弃置至 ${qizhi} 张`,
                wangji_jinqu_qizhiLimit: qizhi,
            },
        })
    }

    // 秉壹（顾雍）：展示手牌，颜色均相同则令至多手牌数名角色各摸一张（界顾雍改为因弃置触发）
    if (hasSkillById(general, 'guyong_bingyi') && !hasSkillById(general, 'guyong_jie_bingyi')
        && general.hand.length > 0) {
        const suits = general.hand.map(c => c.suit)
        const allRed = suits.every(s => s === CardSuit.HEART || s === CardSuit.DIAMOND)
        const allBlack = suits.every(s => s === CardSuit.SPADE || s === CardSuit.CLUB)
        if (allRed || allBlack) {
            const candidates = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'guyong_bingyi',
                    skillName: '秉壹',
                    description: `手牌颜色相同，选择至多 ${general.hand.length} 名角色各摸一张牌`,
                    candidateIndices: candidates,
                    multi: true,
                    maxPicks: general.hand.length,
                },
            })
            addLog(state, `【${name}】可发动【秉壹】`)
        }
    }

    // 直言（界虞翻）：结束阶段，或你距离1以内的其他角色的结束阶段，令一名角色摸一张牌并展示
    for (const [zyIdx, zyOwner] of state.generals.entries()) {
        const yufanZhiyanId = hasSkillById(zyOwner, 'yufan_jie_zhiyan') ? 'yufan_jie_zhiyan'
            : hasSkillById(zyOwner, 'yufan_zhiyan') ? 'yufan_zhiyan' : undefined
        if (!zyOwner.alive || !yufanZhiyanId) continue
        if (state.deck.length === 0) break
        const isJieYufan = yufanZhiyanId === 'yufan_jie_zhiyan'
        const zyTriggers = zyOwner === general
            || (isJieYufan && isWithinDistanceOne(state, zyOwner, general))
        if (!zyTriggers) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: zyIdx,
            context: {
                skillId: yufanZhiyanId,
                skillName: '直言',
                description: isJieYufan
                    ? '选择一名角色摸一张牌并展示，若为装备牌则其使用并回复1点体力，否则若其体力值不等于你，其失去1点体力'
                    : '选择一名角色摸一张牌并展示，若为装备牌则其使用并回复1点体力',
                candidateIndices: state.generals
                    .map((g, idx) => ({ g, idx }))
                    .filter(({ g }) => g.alive)
                    .map(({ idx }) => idx),
            },
        })
        addLog(state, '【' + getGeneralName(zyOwner) + '】可发动【直言】')
    }

    // 郡兵已随司马朗一并移除

    // 窃听（蔡夫人）：其他角色本回合未对其余角色使用过牌时，取其装备或摸一张
    if ((general.cardsUsedOnOthersThisTurn ?? 0) === 0) {
        for (const caifuren of state.generals) {
            if (!caifuren.alive || caifuren === general) continue
            if (!hasSkillById(caifuren, 'caifuren_qieting')) continue
            const equipSlots = EQUIP_SLOT_ORDER.filter((s) => !!general.equip[s])
            const hasEquip = equipSlots.length > 0
            const qietingOptions: { action: string; label: string }[] = []
            if (hasEquip) {
                // 装备区有多张牌时必须把“哪一张”交给玩家自己选，不能在后端替人选第一件
                if (equipSlots.length > 1) {
                    for (const slot of equipSlots) {
                        qietingOptions.push({
                            action: `equip:${slot}`,
                            label: `将其装备区的${cardFullName(general.equip[slot]!)}置入你的装备区`,
                        })
                    }
                } else {
                    qietingOptions.push({ action: 'equip', label: '将其装备区一张牌置入你的装备区' })
                }
            }
            qietingOptions.push({ action: 'draw', label: '摸一张牌' })
            qietingOptions.push({ action: 'decline', label: '不发动' })
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(caifuren),
                context: {
                    skillId: 'caifuren_qieting',
                    skillName: '窃听',
                    description: `【${name}】本回合未对其他角色使用过牌`,
                    options: qietingOptions,
                    caifuren_qieting_endingIndex: state.generals.indexOf(general),
                },
            })
            addLog(state, `【${getGeneralName(caifuren)}】可发动【窃听】`)
        }
    }

    // 窃听（界蔡夫人）：其他角色回合结束时，若其本回合没有对其他角色造成过伤害，
    // 可选项；若其本回合也没有对其他角色使用过牌，则两项都可以选
    if ((general.damageDealtThisTurn ?? 0) === 0) {
        for (const caifuren of state.generals) {
            if (!caifuren.alive || caifuren === general) continue
            if (!hasSkillById(caifuren, 'caifuren_jie_qieting')) continue
            const equipSlots = EQUIP_SLOT_ORDER.filter((s) => !!general.equip[s])
            const hasEquip = equipSlots.length > 0
            const noCardsOnOthers = (general.cardsUsedOnOthersThisTurn ?? 0) === 0
            const jqOptions: { action: string; label: string }[] = []
            if (hasEquip) {
                // 多张装备逐张列出，保留人工选牌窗口
                if (equipSlots.length > 1) {
                    for (const slot of equipSlots) {
                        jqOptions.push({
                            action: `equip:${slot}`,
                            label: `将其装备区的${cardFullName(general.equip[slot]!)}置入你的装备区`,
                        })
                    }
                } else {
                    jqOptions.push({ action: 'equip', label: '将其装备区一张牌置入你的装备区' })
                }
            }
            jqOptions.push({ action: 'draw', label: '摸一张牌' })
            if (hasEquip && noCardsOnOthers) {
                if (equipSlots.length > 1) {
                    for (const slot of equipSlots) {
                        jqOptions.push({
                            action: `both:${slot}`,
                            label: `将其装备区的${cardFullName(general.equip[slot]!)}置入你的装备区，并摸一张牌`,
                        })
                    }
                } else {
                    jqOptions.push({ action: 'both', label: '执行上述两项' })
                }
            }
            jqOptions.push({ action: 'decline', label: '不发动' })
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(caifuren),
                context: {
                    skillId: 'caifuren_jie_qieting',
                    skillName: '窃听',
                    description: `【${name}】本回合未对其他角色造成过伤害${noCardsOnOthers ? '，且未对其他角色使用过牌' : ''}`,
                    options: jqOptions,
                    caifuren_qieting_endingIndex: state.generals.indexOf(general),
                },
            })
            addLog(state, `【${getGeneralName(caifuren)}】可发动【窃听】`)
        }
    }

    // 骁果（乐进）：弃一张手牌，令结束阶段角色弃装备牌（乐进摸一张）或受到1点伤害
    for (const yuejin of state.generals) {
        if (!yuejin.alive || yuejin === general) continue
        const xyOwnYuejin = hasSkillById(yuejin, 'yuejin_xiaoguo')
            && !hasSkillById(yuejin, 'yuejin_jie_xiaoguo')
        // 张虎乐綝的骁果要求「弃置一张基本牌」，乐进的是任意手牌
        const xyBasicOnly = !xyOwnYuejin && hasSkillById(yuejin, 'zhanghuyuechen_xiaoguo')
        if (!xyOwnYuejin && !xyBasicOnly) continue
        const xyCandidates = (xyBasicOnly
            ? yuejin.hand.filter(c => c.category === CardCategory.BASIC)
            : yuejin.hand).map(c => c.id)
        if (xyCandidates.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(yuejin),
            context: {
                skillId: 'yuejin_xiaoguo',
                skillName: '骁果',
                description: `弃置一张${xyBasicOnly ? '基本牌' : '手牌'}，令【${name}】弃置装备牌（你摸一张）或受到1点伤害`,
                candidateCardIds: xyCandidates,
                yuejin_xiaoguo_targetIndex: state.generals.indexOf(general),
                yuejin_xiaoguo_basicOnly: xyBasicOnly || undefined,
            },
        })
    }

    // 袭爵（张虎乐綝）：其他角色的结束阶段，可移去1个“爵”发动【骁果】
    for (const zhl of state.generals) {
        if (!zhl.alive || zhl === general) continue
        if (!hasSkillById(zhl, 'zhanghuyuechen_xijue')) continue
        if ((zhl.jueMarks ?? 0) <= 0) continue
        const zhlCandidates = zhl.hand
            .filter(c => c.category === CardCategory.BASIC)
            .map(c => c.id)
        if (zhlCandidates.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(zhl),
            context: {
                skillId: 'yuejin_xiaoguo',
                skillName: '袭爵·骁果',
                description: `移去1个“爵”（共${zhl.jueMarks}个），弃置一张基本牌，令【${name}】弃置装备牌（你摸一张）或受到1点伤害`,
                candidateCardIds: zhlCandidates,
                yuejin_xiaoguo_targetIndex: state.generals.indexOf(general),
                xijueCost: true,
                yuejin_xiaoguo_basicOnly: true,
            },
        })
    }

    // ══ 乱斗版扩展（四）结束阶段技能 ══
    // 平寇（朱桓）：对至多X名其他角色各造成1点伤害（X为本回合跳过的阶段数）
    const pkouX = general.fenliSkips ?? 0
    if (hasSkillById(general, 'zhuhuan_pingkou') && pkouX > 0 && general.alive) {
        const pkouCandidates = aliveOthers.map(g => state.generals.indexOf(g))
        if (pkouCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zhuhuan_pingkou',
                    skillName: '平寇',
                    description: `对至多${Math.min(pkouX, pkouCandidates.length)}名其他角色各造成1点伤害`,
                    candidateIndices: pkouCandidates,
                    multi: true,
                    maxPicks: Math.min(pkouX, pkouCandidates.length),
                    endPhaseSkill: true,
                },
            })
            addLog(state, `【${name}】可发动【平寇】`)
        }
    }

    // 兴学（孙休）：令至多X名角色依次摸一张牌并将一张牌置于牌堆顶
    if (hasSkillById(general, 'sunxiu_xingxue') && general.alive && state.deck.length > 0) {
        // 拥有未修改的“宴诛”时 X 为体力值，否则为体力上限
        const xxX = hasSkillById(general, 'sunxiu_yanzhu') && !general.yanzhuModified
            ? general.hp : general.maxHp
        const xxCandidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive)
            .map(({ idx }) => idx)
        if (xxX > 0 && xxCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'sunxiu_xingxue',
                    skillName: '兴学',
                    description: `令至多${Math.min(xxX, xxCandidates.length)}名角色依次摸一张牌，手牌数大于体力值者将一张牌置于牌堆顶`,
                    candidateIndices: xxCandidates,
                    multi: true,
                    maxPicks: Math.min(xxX, xxCandidates.length),
                    endPhaseSkill: true,
                },
            })
            addLog(state, `【${name}】可发动【兴学】`)
        }
    }

    // 罪论（诸葛瞻）：观看牌堆顶三张，获得其中X张，然后以任意顺序放回其余的牌
    if (hasSkillById(general, 'zhugezhan_zuilun') && general.alive && state.deck.length > 0) {
        const zhugezhan_zuilun_met: string[] = []
        if ((general.damageDealtThisTurn ?? 0) > 0) zhugezhan_zuilun_met.push('本回合造成过伤害')
        if (!general.discardedCardThisTurn) zhugezhan_zuilun_met.push('本回合未弃置过牌')
        if (isHandMinOverall(state, general)) zhugezhan_zuilun_met.push('手牌数为全场最少')
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhugezhan_zuilun',
                skillName: '罪论',
                description: zhugezhan_zuilun_met.length > 0
                    ? `观看牌堆顶三张牌，获得其中${zhugezhan_zuilun_met.length}张（${zhugezhan_zuilun_met.join('、')}）`
                    : '你未满足任何选项：你与一名其他角色各失去1点体力',
                zhugezhan_zuilun_met,
                endPhaseSkill: true,
            },
        })
        addLog(state, `【${name}】可发动【罪论】`)
    }

    // 绝策（界李儒）：对一名本回合失去过牌的其他角色造成1点伤害
    if (hasSkillById(general, 'liru_juece') && general.alive) {
        const jueceCandidates = aliveOthers
            .filter(g => g.lostCardTurn === state.turnSerial)
            .map(g => state.generals.indexOf(g))
        if (jueceCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'liru_juece',
                    skillName: '绝策',
                    description: '对一名本回合失去过牌的其他角色造成1点伤害',
                    candidateIndices: jueceCandidates,
                    endPhaseSkill: true,
                },
            })
            addLog(state, `【${name}】可发动【绝策】`)
        }
    }

    // 乱斗版扩展（九）：结束阶段技能
    triggerBifa(state, general)
    triggerShefu(state, general)
    triggerQiluan(state, general)
    // 定品（势陈群）：每回合结束时，令本回合失去牌最多的一名角色摸两张牌
    maybeChenqunShiDingpinTurnEnd(state, general)
    // 秘会（SP貂蝉）：每轮结束时把额外回合分摊给一名男性角色
    maybeDiaochanSpMihuiEnd(state, general)
    // 死志（SP貂蝉）：本回合拼点没赢的次数，在结束阶段折成失去体力。
    // 受伤触发可能发生在别人的回合，因此要对全场角色结算，而不是只看当前回合角色。
    for (const g of state.generals) maybeDiaochanSpSizhiEnd(state, g)
    // 请君（吕伯奢）：每轮结束时令一名其他角色执行一个额外回合
    maybeLvbosheQingjunEnd(state, general)
    // 进趋（界王基）：本回合弃置过伤害牌时，可对弃置过非伤害牌的角色依次使用之
    maybeWangjiJieJinquEnd(state, general)
    // 曲终（界蔡文姬）：本回合弃置的牌可以当【杀】使用
    maybeCaiwenjiJieQvzhongEnd(state, general)
    // 无胁（卞玥）：回合结束时与一名其他角色交换手牌
    maybeBianyueWuxieEnd(state, general)
    // 乘变（SP刘备）：结束阶段同样可以摸一张、延时拼点并视为使用【决斗】
    maybeChengbian(state, general)
    // 屯江（刘琦）：结束阶段，若本回合未造成过伤害，可摸X张牌（全场势力数）
    maybeLiuqiTunjiangEnd(state, general)
    // 伏诛（徐氏）：一名男性角色的结束阶段，牌堆数不大于体力十倍时依次使用牌堆中的【杀】
    maybeXushiFuzhuEnd(state, general)
    // 佯北（曹仁）：结束阶段可翻面并摸三张牌
    maybeCaorenBangbeiEnd(state, general)
    // 火厄（糜芳）：结束阶段视为对至多四名角色使用【火攻】
    maybeMifangHuoeEnd(state, general)
    triggerShuliang(state, general)
    triggerGoude(state, general)
    triggerDaili(state, general)

    // 自书（马良）①：其他角色的结束阶段结束时，将「你」（马良）本回合获得的牌置入弃牌堆
    // 主语是马良自己：以前这里读的是正在结束阶段的 general，等于替别人把他这回合摸的牌丢了
    for (const zsOwner of state.generals) {
        if (!zsOwner.alive || zsOwner === general || !hasSkillById(zsOwner, 'maliang_zishu')) continue
        const zsGained = new Set(zsOwner.gainedCardIdsThisTurn ?? [])
        if (zsGained.size === 0) continue
        const zsMoved: string[] = []
        for (const c of [...zsOwner.hand]) {
            if (!zsGained.has(c.id)) continue
            zsOwner.hand.splice(zsOwner.hand.indexOf(c), 1)
            enterDiscardPile(state, c)
            zsMoved.push(c.id)
        }
        // 本回合获得后已经装上的牌同样是「本回合获得的牌」
        for (const slot of Object.values(EquipSlot)) {
            const zsEquip = zsOwner.equip[slot]
            if (!zsEquip || !zsGained.has(zsEquip.id)) continue
            if (takeCardFromArea(state, zsOwner, zsEquip.id)) zsMoved.push(zsEquip.id)
        }
        if (zsMoved.length > 0) {
            zsOwner.gainedCardIdsThisTurn = (zsOwner.gainedCardIdsThisTurn ?? [])
                .filter(id => !zsMoved.includes(id))
            addLog(state, `【${getGeneralName(zsOwner)}】发动【自书】，将本回合获得的${zsMoved.length}张牌置入弃牌堆`)
        }
    }
    // 诫厉（族钟繇）：结束阶段，观看一名角色牌名字数最大的手牌并与牌堆顶交换
    triggerJieliEnd(state, general)
    // 励战（曹仁）：结束阶段结束时，令任意名已受伤的角色各摸一张牌
    triggerLizhan(state, general)
    // 宽释（阚泽）：结束阶段，选择一名角色获得伤害防止
    triggerKuanshi(state, general)

    // 澜疆（吾彦）：结束阶段，手牌数不小于你的角色依次选择是否令你摸一张牌
    if (hasSkillById(general, 'wuyan_lanjiang')) {
        const ownerIdx = state.generals.indexOf(general)
        const ljAll = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g.hand.length >= general.hand.length)
            .map(({ idx }) => idx)
        const ljOrdered = [
            ...ljAll.filter(idx => idx >= ownerIdx),
            ...ljAll.filter(idx => idx < ownerIdx),
        ]
        if (ljOrdered.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: ownerIdx,
                context: {
                    skillId: 'wuyan_lanjiang',
                    skillName: '澜疆',
                    description: `令${ljOrdered.length}名手牌数不小于你的角色依次选择是否令你摸一张牌`,
                    endPhaseSkill: true,
                    wuyan_lanjiang_asked: ljOrdered,
                },
            })
            addLog(state, `【${name}】可发动【澜疆】`)
        }
    }

    // 顽抗（谋淳于琼）：本回合获得“抗”的角色须在回合结束时用【杀】消尽所有“抗”，否则阵亡
    for (const owner of state.generals) {
        if (!owner.alive || owner.wankangTurn !== state.turnSerial) continue
        if ((owner.wankangMarks ?? 0) <= 0) {
            owner.wankangTurn = undefined
            continue
        }
        const selfIdx = state.generals.indexOf(owner)
        const sources = (owner.wankangSources ?? [])
            .filter(i => i !== selfIdx && state.generals[i]?.alive)
        owner.wankangMarks = owner.wankangMarks ?? 0
        const options = sources.map(i => ({
            action: `wankang_${i}`,
            label: `对【${getGeneralName(state.generals[i])}】使用【杀】`,
        }))
        options.push({ action: 'stop', label: '停止使用【杀】（仍有“抗”则阵亡）' })
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'chunyuqiong_mou_wankang_slash',
                skillName: '顽抗',
                description: `剩余“抗”${owner.wankangMarks}：可对本回合伤害来源使用【杀】，每张移去一个“抗”`,
                options,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】的【顽抗】剩余${owner.wankangMarks}个“抗”，须用【杀】消尽`)
    }

    // 奋威（SP甘宁）：结束阶段，使用 X 张本回合置入弃牌堆的【杀】（X 为奇袭可发动次数）
    if (general.alive) maybeFenweiEnd(state, general)

    // 抚恤（董和）：一名角色的回合结束时，若其未于摸牌阶段外获得牌
    if (general.alive) maybeDongheFuxuTurnEnd(state, general)
    // 威肆（司马昭）：回合结束归还移出游戏的手牌
    returnWeisiExiledAtTurnEnd(state)
    // 挟征（司马昭）：结束阶段可发动
    if (maybeSimazhaoXiezhengEnd(state, general)) { /* 已挂起询问 */ }
    // 穿心（张任）：任意角色结束阶段可发动
    if (maybeZhangrenChuanxinEnd(state, general)) { /* 已挂起询问 */ }
    // 危坠（曹芳）：其他魏势力角色结束阶段可发动
    if (maybeCaofangWeizhuiEndPhase(state, general)) { /* 已挂起询问 */ }
    // 方统（张梁）：结束阶段
    if (general.alive) maybeZhangliangFangtongEnd(state, general)
    // 屯江（SP刘琦）：回合结束时弃置“问计”牌
    if (general.alive) discardWenjiCardsAtTurnEnd(state, general)
    // 激将（刘备 / 界刘备）：回合结束时，若本回合未使用过【杀】
    maybeJijiangEndPhase(state, general)
    // 撰文（谋陈琳）：结束阶段可发动
    if (general.alive) maybeChenlinMouZhuanwenEnd(state, general)
    // 亢勇（谋典韦）：回合结束失去本回合开始时回复的体力（至少保留 1 点）
    if (general.alive) maybeDianweiMouKangyongTurnEnd(state, general)
}

function isHandMinOverall(state: GameState, general: GeneralInstance): boolean {
    return state.generals.every(
        (g) => !g.alive || g === general || g.hand.length >= general.hand.length,
    )
}



