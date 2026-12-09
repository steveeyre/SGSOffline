/**
 * 待响应队列（PendingResponse）上下文的结构化声明。
 *
 * context 在协议层是 `Record<string, unknown>` 的开放袋子：每种技能、每张牌的询问
 * 都往里塞自己的字段。字段名没有约束，拼错一个字母不会报错，只会在对局里静默变成
 * undefined——AI 与引擎对同一件事的判断就是这么慢慢分叉的。
 *
 * 这里把所有实际用到的字段集中声明一次，读取与就地写入统一走 pendingCtx()：
 * 拼错字段名、写错类型、字段改名后漏改某一侧，都会在编译期暴露。
 * 字段全部可选，不同 pending 各自只填自己关心的那几个。
 */
import type {
    IntentUseCard,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    Faction,
    ResponseType,
    BasicCardName,
    TrickCardName,
    EquipmentCardName,
} from 'sgsoffline-shared'
import type { DeferredTrickEffect } from './negate'
import type { DamageOpts } from './damage-opts'

/** 牌名（基本牌 / 锦囊牌 / 装备牌） */
export type CardName = BasicCardName | TrickCardName | EquipmentCardName

/** 技能询问里给出的一项可选项 */
export type PendingSkillOption = { action: string; label: string }

/**
 * 设伏打断乱武 / 借刀后的续接描述。
 * 这两个入口没有可重放的 IntentUseCard，只把结算所需编号带进 context。
 */
export type ShefuResumeContext =
    | {
        kind: 'luanwu_slash'
        userIndex: number
        cardId: string
        luanwuUserIndex: number
        remainingIndices: number[]
        nearestIndices: number[]
    }
    | {
        kind: 'borrow_slash'
        userIndex: number
        cardId: string
        bladeUserIndex: number
        killTargetIndex: number
    }

/**
 * 技能判定类型：区分不同的判定来源
 * - delayedTrick: 延时锦囊（乐不思蜀/兵粮寸断）— 由 turn-manager 处理
 * - ganglie: 刚烈
 * - ganglie_jing: 刚烈（夏侯惇-竞）
 * - tieqi: 铁骑
 * - luoshen: 洛神
 * - eight_trigrams: 八卦阵
 * - leiji: 雷击（张角）——判定牌归属被指定的角色
 */
export type SkillJudgeType = 'ganglie' | 'ganglie_jing' | 'tieqi' | 'tieqi_jie' | 'luoshen' | 'eight_trigrams' | 'leiji' | 'leiji_jie' | 'thunder' | 'huituo' | 'chouce' | 'beige' | 'weifu' | 'keshou' | 'zundi' | 'lixun' | 'piaoling' | 'hongyi' | 'dingpin_sp' | 'tiandu_mou'

export type PendingContext = {
    allowEquip?: boolean
    anxuReceiverIndex?: number
    anyEquip?: boolean
    aocaiTried?: boolean
    areaOwnerIndex?: number
    attackCard?: Card
    attackCardId?: string
    attackCardLabel?: string
    attackerGeneralIndex?: number
    attackerIndex?: number
    attacksReceived?: number
    autoExecute?: boolean
    baozuSkillId?: string
    baozuTargetIndex?: number
    beigeOwnerIndex?: number
    beigeSourceIndex?: number
    beigeVictimIndex?: number
    benyuSourceIndex?: number
    chengyu_benyu_attackerHandCount?: number
    chenlin_bifa_cardId?: string
    bifaStage?: string
    bifaTargetIndex?: number
    /** 别君（李婉）：翻面防止伤害的伤害值 / 交牌对象 / 是否防伤分支 / 交牌分支 */
    biejunAmount?: number
    biejunOwnerIndex?: number
    biejunPrevent?: boolean
    bingyiDiscardPhase?: boolean
    bingyiPhaseKey?: string
    bingzhengTargetIndex?: number
    biyueCount?: number
    bizhengOwnerIndex?: number
    sunshao_bizheng_remaining?: number[]
    bizhengSkipAction?: boolean
    wangling_zu_bolong_ownerIndex?: number
    wangling_zu_bolong_targetIndex?: number
    /** 补益（界吴国太）：进入濒死的角色下标 */
    buyiDyingIndex?: number
    candidateCardIds?: string[]
    candidateIndices?: number[]
    candidateSlots?: EquipSlot[]
    simayi_jing_cangqi_upgradeOwnerIndex?: boolean
    cardSelectOnActivate?: boolean
    /** 承帆（志孙权）：准备阶段可移除的“志”上限 */
    zhongyao_zu_chengqi_costIds?: string[]
    /** 承启（族钟繇）：借刀杀人的持武器者 */
    chengqiHolderIndex?: number
    zhongyao_zu_chengqi_name?: string
    zhongyao_zu_chengqi_nameLength?: number
    chengxiangSumLimit?: number
    chengzhaoTargetIndex?: number
    chenqingDyingIndex?: number
    caiwenji_sp_chenqing_ownerIndex?: number
    chenyaTargetIndex?: number
    wanghun_zu_chenya_nameLength?: number
    chongzhenOpponentIndex?: number
    chosenIndex?: number
    chuikongOpponentIndex?: number
    congjianCandidates?: number[]
    zhangxiu_congjian_receiverIndex?: number
    count?: number
    currentJudgeIndex?: number
    damageAmount?: number
    damageCardId?: string
    tianxiangResumeOpts?: DamageOpts
    tianxiangDamageAmount?: number
    tianxiangAttackerIndex?: number
    tianxiangDamageCardId?: string
    danshouTargetIndex?: number
    daojieCardId?: string
    daojieLockedSkillId?: string
    declinedIntervenors?: number[]
    delayedTrickCardId?: string
    delayedTrickName?: CardName
    description?: string
    sunquan_shen_dianli_loseCandidates?: string[]
    /** 定品（势陈群）：为本回合失去牌最多的角色补牌 */
    diaoduAfterEnd?: boolean
    diaoduCardId?: string
    diaoduOwnerIndex?: number
    diaoduStage?: string
    discardCount?: number
    discardedCardId?: string
    dodgeCardIds?: string[]
    dodgeCardLabel?: string
    dodgeCards?: Card[]
    dodgesReceived?: number
    duanjinCandidateIndices?: number[]
    /** 短兵（界丁奉）：两张牌重合的目标下标（各造成1点伤害） */
    duanbingOverlapIndices?: number[]
    duelCardId?: string
    duelTargetIndex?: number
    duliangTargetIndex?: number
    dyingFromDamage?: boolean
    dyingGeneralIndex?: number
    /** 以牌名代替技能名时的日志标签（如逐近弃远借用拆/顺结算） */
    effectLabel?: string
    eightTrigramsUsed?: boolean
    /** 八卦阵是在第几张【闪】的需求上判定的（= 判定时的 dodgesReceived）。
     *  一张【杀】需要多张【闪】时，每张【闪】的需求各能判一次：
     *  判红后 dodgesReceived 会 +1，与该值不等，于是允许再判；判黑则相等，本次需求不能再判。 */
    eightTrigramsJudgedFor?: number
    endPhase?: boolean
    endPhaseSkill?: boolean
    /** 准备阶段的询问链：队列走完后接回准备阶段（continueFromPrepPhase） */
    prepSkill?: boolean
    endingIndex?: number
    /** 恩怨①（法正）：本次获得牌的原持有者 */
    enyuanDonorIndex?: number
    enyuanTargetIndex?: number
    equipSlots?: string[]
    exactCount?: boolean
    extraCardId?: string
    extraSourceIndex?: number
    extraTargetIndex?: number
    faction?: Faction
    faenTargetIndex?: number
    /** 法恩（势陈群）：令谁摸牌/弃牌 */
    faenShiUserIndex?: number
    /** 法恩（SP陈群）：令谁摸一张牌 */
    faenSpTargetIndex?: number
    liushan_jie_fangquan_targetIndex?: number
    simayi_shen_fangzhu_drawCount?: number
    /** 放逐（界曹丕 / 潜龙获得）：'owner' 发动者确认 / 'choice' 被放逐者二选一 */
    fangzhuStage?: string
    /** 放逐：X（发动者的已损失体力值）与发动者下标 */
    fangzhuLost?: number
    caopi_jie_fangzhu_ownerIndex?: number
    /** 分敌（闪朱儁）：展示的是哪名角色的手牌 */
    fendiTargetIndex?: number
    zhujun_shan_fendi_max?: number
    /** 拒降（闪朱儁）：询问时要弃置的本次获得的牌 */
    jujiangCardIds?: string[]
    fanjianSuit?: CardSuit
    fanjianUserIndex?: number
    wangping_feijun_userIndex?: number
    fenchengNeed?: number
    liru_fencheng_order?: number[]
    fenchengPos?: number
    fenchengUserIndex?: number
    fenjiVictimIndex?: number
    fenjianTargetIndex?: number
    fenliSkipAction?: boolean
    fenweiCandidates?: number[]
    fenweiCardId?: string
    fenweiTrickName?: CardName
    /** 奋威：本条锦囊的全部目标（含已被判无效的），据它算「其余目标」 */
    ganning_jie_fenwei_allIndices?: number[]
    /** 奋威：已被判无效的目标下标 */
    fenweiNegated?: number[]
    /** 奋威：使用该锦囊牌的角色下标 */
    fenweiSourceIndex?: number
    fenxinDeadIndex?: number
    fireAttackCardId?: string
    firstCard?: Card
    firstOwnerIndex?: number
    fubingName?: string
    /** 设伏：本次要连续扣置的张数（莽伏的“发动等量次设伏”） */
    fubingCount?: number
    fudouMode?: string
    fudouTargetIndex?: number
    /** ☆辅汉（李严）：展示的五张蜀势力武将牌 id */
    fuhanPool?: string[]
    /** ☆辅汉：已选中的武将牌 id（按选择顺序） */
    liyan_fuhan_picked?: string[]
    /** ☆辅汉：正在为哪张武将牌选技能 */
    liyan_fuhan_gain_skillFrom?: string
    /** ☆辅汉：已选中的技能 id（按选择顺序） */
    liyan_fuhan_gain_skillPicked?: string[]
    mazhong_fuman_cardId?: string
    /** 隐锋（星马岱）：本次伤害的来源 / 受伤角色下标与伤害牌 id */
    /** 诈夺（赵云）：技能拥有者下标 */
    zhaduoOwnerIndex?: number
    /** 诈夺（赵云）：视为对赵云使用【决斗】的角色下标 */
    zhaoyun_zhaduo_duel_userIndex?: number
    /** 诈夺（赵云）：结算期被继承技能的角色下标 */
    zhaoyun_zhaduo_duel_inheritFrom?: number
    madai_xing_yinfeng_attackerIndex?: number
    madai_xing_yinfeng_targetIndex?: number
    madai_xing_yinfeng_cardId?: string
    fumanOwnerIndex?: number
    /** 覆火②（谋庞统）：造成伤害时可改为火焰伤害 */
    fuhuoAmount?: number
    fuhuoAttackerIndex?: number
    fuhuoCardId?: string
    fuhuoOpts?: DamageOpts
    fuhuoTargetIndex?: number
    /** 复难（薛综）：响应者下标与其打出的牌（确认后按 id 从弃牌堆取回交换） */
    funanResponderIndex?: number
    funanResponseCardId?: string
    /** 伏骑（麹义）：该目标不能响应此牌，AOE 询问由 processAutoExecutePending 直接结算 */
    fuqiNoRespond?: boolean
    wanghun_zu_fuxun_convertName?: string
    wanghun_zu_fuxun_costCardId?: string
    wanghun_zu_fuxun_giveToIndex?: number
    fuxunMode?: string
    gaoshiLimit?: number
    gaoshiCardId?: string
    ganglieSourceIndex?: number
    /** 刚烈（谋夏侯惇）：受伤者下标与伤害来源下标（选项1/2 链式结算用） */
    ganglieMouOwnerIndex?: number
    ganglieMouSourceIndex?: number
    gezhiSourceIndex?: number
    gezhiStep?: number
    glShownId?: string
    glTargetIndex?: number
    /** 攻心（界吕蒙）：展示的♥牌与目标下标 */
    gongxinCardId?: string
    gongxinTargetIndex?: number
    guanweiTargetIndex?: number
    guanxingBottomLabel?: string
    guanxingCards?: Card[]
    guanxingEndPhase?: boolean
    guanxingTopLabel?: string
    guzhengCardIds?: string[]
    guzhengGiverIndex?: number
    guzhengOrderedIds?: string[]
    hanzhanCardId?: string
    haoshiCount?: number
    haoshiGuardOwnerIndex?: number
    haoshiReceiverIndex?: number
    haoshiSkipAction?: boolean
    healerIndex?: number
    hejiCardIds?: string[]
    hejiTargetIndex?: number
    hezhongShown?: number
    hongyuanCandidates?: number[]
    horseType?: string
    huanghanDiscard?: number
    zhongyu_zu_huanghan_drawCount?: number
    huanshiOwnerIndex?: number
    /** 缓释两段式：ask=问诸葛瑾是否发动，pick=由判定者从他手里挑牌 */
    huanshiStage?: 'ask' | 'pick'
    huituoAmount?: number
    huiyunOwnerIndex?: number
    huban_huiyun_recastAll?: boolean
    huiyunRecastShown?: boolean
    huban_huiyun_shownCardId?: string
    huban_huiyun_targetIndex?: number
    gongsunyuan_huaiyi_blackCount?: number
    gongsunyuan_huaiyi_redCount?: number
    iceTargetIndex?: number
    /** 弃目标两张牌的来源标签：寒冰剑 / 冰杀 */
    iceLabel?: string
    initiatorGeneralIndex?: number
    /** 坚白②（族陆郁生）：已选定的交付对象 */
    luyusheng_zu_jianbai_recipientIndex?: number
    jianchuTargetIndex?: number
    jianchuUserIndex?: number
    jiangJieCardId?: string
    jianheCategory?: CardCategory
    jianheCount?: number
    jianheOwnerIndex?: number
    huangquan_jianji_canSlash?: boolean
    jianjiCardId?: string
    jianjiTurnIndex?: number
    jianmieOpponentIndex?: number
    jianmieOwnerIndex?: number
    /** 翦灭：伤逝结算后补开的【决斗】使用者 / 目标下标 */
    zhangchunhua_jianmie_duel_userIndex?: number
    zhangchunhua_jianmie_duel_targetIndex?: number
    jianyiCardIds?: string[]
    jianzhengAttackerIndex?: number
    caoshuang_mou_jianzhuan_activateCount?: number
    jianyingCardId?: string
    jianyingNature?: 'normal' | 'fire' | 'thunder'
    jianyingSuit?: CardSuit
    jianyingValue?: number
    jiaozhaoOwnerIndex?: number
    jiaozhaoVirtual?: boolean
    jiaozhaoVirtualName?: string
    jiefanRemaining?: number[]
    jiefanTargetIndex?: number
    zhongyu_zu_jiejian_cardOrdinal?: number
    zhongyao_zu_jieli_candidateIndices?: number[]
    zhongyao_zu_jieli_maxNameLength?: number
    jiemingCandidates?: number[]
    jiemingMode?: number
    /** 激将（界刘备）：发动者的座位下标 */
    jijiangOwnerIndex?: number
    /** 激将：视为使用【杀】的目标下标 */
    jijiangTargetIndex?: number
    /** 激将：还没问过的边锋下标 */
    liubei_jie_jijiang_restFlanks?: number[]
    jieyueOwnerIndex?: number
    jieyuanAmount?: number
    jieyuanAttackerIndex?: number
    jieyuanCardId?: string
    /** 竭缘（灵雎）：弃牌修正的数值（背水后为 2） */
    jieyuanDelta?: number
    jieyuanResumeOpts?: DamageOpts
    jieyuanTargetIndex?: number
    /** 捷悟（族杨修）：展示对象的座位、所用牌的花色、以及要置顶牌的所有者 */
    jiewuVictimIndex?: number
    jiewuCardSuit?: string
    jiewuRichIndex?: number
    jiliCount?: number
    jinceCount?: number
    jingzhouMax?: number
    wangji_jinqu_qizhiLimit?: number
    jizhiCardId?: string
    /** 集智①：使用普通锦囊时的摸牌询问，答完继续本次用牌 */
    huangyueying_jizhi_prompt?: boolean
    jizhiCasterIndex?: number
    jizhiTargetIndices?: number[]
    huangyueying_jizhi_extra?: Record<string, unknown>
    /** 集智①：无懈响应链上的摸牌询问（答完直接摸，不再续接结算） */
    huangyueying_jizhi_drawAsk?: boolean
    judgeCard?: Card
    judgeCardId?: string
    judgeName?: string
    /** 天妒（谋郭嘉）：阳面弃两张后的锦囊选择 / 指定目标阶段 */
    tianduYang?: boolean
    tianduTrick?: string
    judgeType?: SkillJudgeType
    judgingGeneralIndex?: number
    juetaoCandidates?: number[]
    juetaoCastIndex?: number
    juetaoTargetIndex?: number
    juetaoUsed?: number
    jueweiCardId?: string
    lujing_zu_juewei_mode?: string
    jueweiTargetIndices?: number[]
    lujing_zu_juewei_repeatCardId?: string
    /** 绝途（族杨众）：发动者下标（令目标弃牌、花色比对与回到弃牌阶段都靠它） */
    juetuOwnerIndex?: number
    jungongCost?: number
    manchong_junxing_count?: number
    junxingTargetIndex?: number
    juzhanPhase?: string
    /** 馈珠（李肃）：牌的所有者下标、弃置/获得的张数，以及由谁造成伤害 */
    lisuKuizhuOwnerIndex?: number
    lisu_kuizhu_victimFrom?: number
    lisuKuizhuVictims?: number[]
    /** 利熏②（李肃）：判定时的“珠”数 */
    lixunMarks?: number
    kaigongOtherIndex?: number
    kangkaiEquipId?: string
    kangkaiTargetIndex?: number
    keshouAmount?: number
    keshouAttackerIndex?: number
    keshouCardId?: string
    keshouOpts?: DamageOpts
    keshouSide?: string
    keshouTargetIndex?: number
    killDamage?: number
    killTargetIndex?: number
    kuansaiOwnerIndex?: number
    label?: string
    lanjiangAsked?: number[]
    lanjiangEligible?: number[]
    lanjiangOwnerIndex?: number
    wuyan_lanjiang_yesCount?: number
    leijiTargetIndex?: number
    liangyinHelperIndex?: number
    /** 联对（李婉）：令上一张牌的使用者摸两张牌 */
    liwan_liandui_targetIndex?: number
    liangyinVictimIndex?: number
    /** 连环（谋庞统）：为此牌增加目标的牌、使用者、原目标与候选 */
    lianhuanBaseTargets?: number[]
    lianhuanCardId?: string
    lianhuanCasterIndex?: number
    lianhuanExtra?: Record<string, unknown>
    lianyingDiscardPhase?: boolean
    lianyingMax?: number
    liegongBonus?: boolean
    liegongNoDodge?: boolean
    liegongTargetIndex?: number
    lierendTargetIndex?: number
    lieshiOwnerIndex?: number
    xuncai_zu_lieshi_remaining?: string[]
    liyu?: boolean
    liyuTargetIndex?: number
    liyuUserIndex?: number
    longlinUserIndex?: number
    guanping_longyin_red?: boolean
    lostHp?: number
    luanwuUserIndex?: number
    mandatory?: boolean
    manwangRemaining?: number
    menghuo_sp_manwang_step?: number
    maxCards?: number
    maxHpLoss?: number
    /** 奇谋：已失去的体力数，濒死结算后据此续接摸牌与加成 */
    qimouAmount?: number
    maxPicks?: number
    maxTargets?: number
    meibuTargetIndex?: number
    miejiOwnerIndex?: number
    miejiSecond?: boolean
    wangyi_miji_drawCount?: number
    minCards?: number
    minCount?: number
    minTargets?: number
    mingceDrawOtherIndex?: number
    mingceFromIndex?: number
    mingceSlashTargetIndex?: number
    /** 众信（志张角）：发动者下标 / 触发牌 id 与牌名 / 本次可选选项 / 强攻后是否接着删选项 */
    zhangjiao_zhi_zhongxin_ownerIndex?: number
    zhongxinCardId?: string
    zhangjiao_zhi_zhongxin_cardName?: string
    zhongxinChoices?: number[]
    zhangjiao_zhi_zhongxin_deleteAfter?: boolean
    /** 天启（志张角）：被放置手牌的角色下标 */
    tianqiTargetIndex?: number
    /** 密图（SP伏皇后）：本轮的发动者 / 拼点对象 / 展示牌 / 参与者下标 */
    mituOwnerIndex?: number
    fuhuanghou_sp_mitu_opponentIndex?: number
    mode?: string
    caiwenji_sp_moshi_cardId?: string
    caiwenji_sp_moshi_category?: CardCategory
    caiwenji_sp_moshi_name?: string
    moshiStage?: number
    moukuiJingCard?: Card
    moukuiJingSettleCard?: Card
    moukuiJingTargetIndex?: number
    moukuiPenalty?: boolean
    fuwan_moukui_slashInfo?: { attackerGeneralIndex: number; attackCard: Card; requiredDodges: number; targetIndex: number; moukuiPenalty: boolean }
    moukuiTargetIndex?: number
    machao_mou_tieqi_mouyi_attackerIndex?: number
    mouyiGain?: boolean
    machao_mou_tieqi_mouyi_side?: string
    machao_mou_tieqi_mouyi_victimIndex?: number
    multi?: boolean
    mumuMode?: string
    nearestIndices?: number[]
    neededHp?: number
    needsNegate?: boolean
    sunchen_shi_nigu_ownerIndex?: number
    nishouCardId?: string
    opponentIndex?: number
    options?: PendingSkillOption[]
    otherIndex?: number
    paiyiTargetIndex?: number
    panqinCount?: number
    panqinOwnerIndex?: number
    panqinResume?: string
    phase?: string
    pickStep?: number
    pickedIndices?: number[]
    pindiTargetIndex?: number
    pindiTimes?: number
    /** 飘零（界小乔）：判定牌与拥有者 */
    piaolingCard?: Card
    piaolingCardId?: string
    pingjianTiming?: string
    xushao_jie_pingjian_visitorId?: string
    ganning_shen_poxi_targetIndex?: number
    qiangshiVictimIndex?: number
    qianlongMax?: number
    /** 潜龙（SP曹髦）③：可失去的“决”数上限 */
    qianlongJueMax?: number
    /** 岸然（族王沈）：这次询问来自「出牌阶段开始」还是「受到伤害后」 */
    wangchen_zu_anran_kind?: string
    /** 潜流（SP伏皇后）：观看的牌与发动者下标 */
    qianliuGainCards?: Card[]
    qianxiCandidates?: number[]
    zhanghe_jing_qiaobian_moveDest?: number
    qiaobianMoveSource?: number
    qiaobianPhase?: string
    qiaobianSkipAction?: boolean
    qiaoshiPartnerIndex?: number
    qiceTargetIndices?: number[]
    qiejianTargetIndex?: number
    qiluanCount?: number
    qingjianCardId?: string
    qingjianTargetIndex?: number
    /** 清俭（谋夏侯惇）：被弃的单张牌与弃牌角色下标 */
    mouQingjianCardId?: string
    mouQingjianDiscarderIndex?: number
    qingxiAmount?: number
    qingxiAttackerIndex?: number
    qingxiCardId?: string
    qingxiCount?: number
    qingxiDropWeapon?: boolean
    qingxiHasWeapon?: boolean
    qingxiJieAttackerIndex?: number
    qingxiJieTargetIndex?: number
    qingxiPos?: number
    qingxiResumeOpts?: DamageOpts
    qingxiTargetIndices?: number[]
    qingzhengSuit?: CardSuit
    /** 兴作（阮瑀）：观看的牌堆底三张（换牌选择面板的候选） */
    ruanyu_xingzuo_viewedIds?: string[]
    /** 妙弦②（阮瑀）：被当作锦囊使用的最后一张黑牌的颜色与点数，及选定的目标锦囊 */
    miaoxianSuit?: CardSuit
    miaoxianValue?: number
    ruanyu_miaoxian_trick?: string
    qingzhengTargetIndex?: number
    wanglun_zu_qiuxin_ownerIndex?: number
    qiuxinRewardTargetIndex?: number
    qizhiCandidates?: number[]
    /** 奇制（界王基）：可选的“非目标角色”候选 */
    qizhiJieCandidates?: number[]
    /** 奇制（界王基）：本次选定的搭档 / 发起者下标 */
    wangji_jie_qizhi_partner?: number
    wangji_jie_qizhi_owner?: number
    /** 进趋（界王基）：可选目标与伤害牌数 */
    jinquCandidates?: number[]
    wangji_jie_jinqu_count?: number
    qizhiTarget?: number
    qizhiUserIndex?: number
    quanjiOwnerIndex?: number
    wenyang_quedi_both?: boolean
    quediCardId?: string
    quediTargetIndex?: number
    quhuOpponentIndex?: number
    /** 矜谨（SP秦朗）：令谁弃牌、可弃几张、弃完谁摸牌 */
    jinjinSourceIndex?: number
    jinjinPickOwnerIndex?: number
    qinlang_sp_jinjin_handLimitGap?: number
    /** 进谏（骆统）：被打断的伤害结算参数 */
    luotong_jinjian_attackerIndex?: number
    luotong_jinjian_targetIndex?: number
    luotong_jinjian_amount?: number
    luotong_jinjian_cardId?: string
    luotong_jinjian_opts?: DamageOpts
    /** 润微（陆郁生）：受伤角色与技能拥有者 */
    luyusheng_runwei_targetIndex?: number
    luyusheng_runwei_ownerIndex?: number
    /** 托孤 / 劝封①：死亡角色的座位 */
    tuoguVictimIndex?: number
    quanfengVictimIndex?: number
    receiverIndex?: number
    remaining?: number
    remainingAskers?: number[]
    remainingIndices?: number[]
    remainingPicks?: number
    rendeNature?: string
    renxinTargetIndex?: number
    requiredAttacks?: number
    requiredDodges?: number
    sankuangCardId?: string
    sankuangMin?: number
    sankuangOwnerIndex?: number
    xunchen_zu_sankuang_preHandCount?: number
    sankuangTargetIndex?: number
    xunchen_zu_sankuang_givenCardCount?: number
    shangshiTarget?: number
    /** 伤逝由弃牌阶段触发：结算后续接弃牌阶段的收尾流程 */
    shangshiDiscardPhase?: boolean
    shangyiCards?: Card[]
    shangyiTargetIndex?: number
    caochun_shanjia_discardCount?: number
    /** 莽伏（SP陈宫）：被获得手牌的角色下标 */
    chengong_sp_mangfu_victimIndex?: number
    shefuCardId?: string
    shefuName?: string
    /** 设伏：被响应那张牌的花色与类别（☆设伏按颜色 + 类别匹配，结算时原牌可能已不在原处） */
    shefuSuit?: CardSuit
    shefuCategory?: CardCategory
    shefuUseData?: IntentUseCard
    shefuUserId?: string
    shefuUserIndex?: number
    /** 设伏打断乱武 / 借刀后的续接描述（见 ShefuResumeContext） */
    shefuResume?: ShefuResumeContext
    /** 设伏续接时的结果：true = 牌已被无效 */
    shefuNegated?: boolean
    /** 铁索连环：属性伤害传导，排在濒死结算之后由 autoExecute 续接 */
    chainTargetIndices?: number[]
    chainAmount?: number
    chainCardId?: string
    chainNature?: 'fire' | 'thunder'
    chainAttackerIndex?: number
    shenduanCardId?: string
    shengxiCount?: number
    shengxiTargetIndex?: number
    shensuRemaining?: number
    /** 拼点：initiator = 发起方选牌、opponent = 对手选牌；供界面与检查识别阶段 */
    pindianStage?: string
    /** 神速：1 = ①跳过判定和摸牌、2 = ②弃装备跳过出牌阶段；界神速多项选择不写（靠 shensuRemaining 计数） */
    xiahouyuan_shensu_phase?: number
    dongyun_sheyan_baseTargets?: number[]
    dongyun_sheyan_cardId?: string
    sheyanCardName?: CardName
    sheyanCasterIndex?: number
    sheyanDefer?: boolean
    dongyun_sheyan_extra?: Record<string, unknown>
    dongyun_sheyan_extraTarget?: number
    dongyun_sheyan_ownerIndex?: number
    shicaiCardId?: string
    shifeiTried?: boolean
    luyusheng_zu_shixi_suit?: string
    shouchengTargetIndex?: number
    shownCard?: Card
    /** 输粮①（李丰）：被其改为获得“粮”的摸牌者下标 */
    shuliangDrawTarget?: number
    shuliangTargetIndex?: number
    /** 说盟（孙乾）：本次询问来自哪个阶段结束的检查点，结算完按此续接 */
    shuomengResume?: string
    /** 说盟（孙乾）：续接时需要带回的“跳过出牌 / 跳过摸牌”标记 */
    shuomengSkipAction?: boolean
    shuomengSkipDraw?: boolean
    /** 说盟（孙乾）：检查点阶段键与统计到的失去牌数（日志 / 界面用） */
    shuzhiStart?: boolean
    skillId?: string
    skillName?: string
    skipAction?: boolean
    skipDraw?: boolean
    slashSourceIndex?: number
    slashTargetIndex?: number
    sourceCardId?: string
    sourceGeneralIndex?: number
    stage?: string
    sujianCardId?: string
    sujianCount?: number
    sujianEligibleIds?: string[]
    sujianRemaining?: string[]
    lusu_jing_tamo_partnerIndex?: number
    tamoStage?: number
    targetCandidates?: number[]
    targetIndex?: number
    targetIndices?: number[]
    targetSelectOnActivate?: boolean
    /** 响应类询问（乱武出杀）：允许在确认前先点选目标 */
    targetSelectOnRespond?: boolean
    tianduCardId?: string
    jiangwei_tiaoxin_canSlash?: boolean
    tiaoxinUserIndex?: number
    tieqiTargetIndex?: number
    /** 谋马超铁骑：双黑时由发动者挑牌，被挑牌的目标下标（询问发给发动者本人） */
    machao_mou_tieqi_victimIndex?: number
    /** 界马超铁骑：判定结果花色（目标须弃同花色牌才能出闪） */
    tieqiSuit?: CardSuit
    tanfengMissOwner?: number
    zhangfei_tishen_recoverCount?: number
    toIndex?: number
    toJudgeCardIds?: string[]
    trickCardName?: CardName
    trickTargetName?: string
    trickType?: string
    tusheCount?: number
    /** 屯田在弃牌阶段里触发：结算完要把弃牌阶段收尾，否则会停在「还需弃 0 张」 */
    tuntianDiscardPhase?: boolean
    tuxiCap?: number
    tuxiSkipAll?: boolean
    unavoidable?: boolean
    userIndex?: number
    victimIndex?: number
    virtual?: boolean
    xiansiOwnerIndex?: number
    xiantuGiveCount?: number
    xiantuGiveToIndex?: number
    xiantuTargetIndex?: number
    xianzhouChooserIndex?: number
    xianzhouCount?: number
    xianzhouUserIndex?: number
    /** 行殇（界曹丕）：阵亡者区域牌 id（阵亡流程会先把牌推进弃牌堆，结算时按 id 找回） */
    caopi_jie_xingshang_cardIds?: string[]
    /** 行殇：阵亡者的下标 */
    xingshangTargetIndex?: number
    xiaoguoSourceIndex?: number
    xiaoguoTargetIndex?: number
    /** 界乐进【骁果】：准备阶段弃牌，目标弃装备时不摸牌 */
    yuejin_xiaoguo_areaPick?: boolean
    xiashuOwnerIndex?: number
    xiashuShownIds?: string[]
    xiashuTargetIndex?: number
    xiayuanArmor?: number
    xiayuanTargetIndex?: number
    zhonghui_zu_xieshu_drawCount?: number
    zhonghui_zu_xieshu_discardCount?: number
    xijueCost?: boolean
    qiaozhou_xingbu_mode?: string
    xingxueOwnerIndex?: number
    xingxuePicks?: number[]
    xingxuePos?: number
    xiuhaoAmount?: number
    xiuhaoAttackerIndex?: number
    xiuhaoCardId?: string
    xiuhaoOpts?: DamageOpts
    xiuhaoOwnerIndex?: number
    xiuhaoTargetIndex?: number
    xuanfengCandidates?: number[]
    xuanfengDiscardPhase?: boolean
    xuanfengRemaining?: number
    xuanhuoFromIndex?: number
    xuanhuoResumeIndex?: number
    xuanhuoReceiverIndex?: number
    xuanhuoSkipAction?: boolean
    xuanhuoStage?: string
    xuanhuoSlashTargetIndex?: number
    xuanhuoUserIndex?: number
    xuanqiuCardCategory?: CardCategory
    fuhuanghou_xuanqiu_cardId?: string
    xuanqiuCardName?: CardName
    fuhuanghou_xuanqiu_casterIndex?: number
    fuhuanghou_xuanqiu_resumeCtx?: PendingContext
    fuhuanghou_xuanqiu_extraTarget?: number
    xuanqiuOwnerIndex?: number
    xuanqiuTargetIndices?: number[]
    xuanqiuUserIndex?: number
    xushu_jianyan_cardId?: string
    feiyi_yanru_drawAfter?: boolean
    yanruMin?: number
    yanzhuOwnerIndex?: number
    yaomingTargetIndex?: number
    yidianBaseTargets?: number[]
    yidianCardId?: string
    yidianCardName?: CardName
    yidianExtra?: { [x: string]: unknown; } | Record<string, unknown>
    yijiCardIds?: string[]
    /** 遗计（界郭嘉）：摸完牌后可交出任一手牌，不限于刚摸的两张 */
    guojia_yiji_anyHand?: boolean
    yijueHealIndex?: number
    baoxin_yimou_fromIndex?: number
    yimouTargetIndex?: number
    baoxin_yimou_toIndex?: number
    yinbingMax?: number
    /** 应援（马良）：待交给其他角色的牌 id */
    yingyuanCardId?: string
    yirongLimit?: number
    yonglueOwnerIndex?: number
    yonglueTargetIndex?: number
    yuceCategory?: CardCategory
    yuceOwnerIndex?: number
    zhanjueUserIndex?: number
    zhendanDrawCount?: number
    zhenduTargetIndex?: number
    zhenguOwnerIndex?: number
    wangyi_zhenlie_aoe?: { responseType: ResponseType; sourceIndex: number; cardId: string; cardName: string; }
    zhenlieCancelled?: boolean
    wangyi_zhenlie_declined?: boolean
    wangyi_zhenlie_effect?: DeferredTrickEffect
    zhenlieSourceIndex?: number
    zhimanAmount?: number
    zhimanCardId?: string
    zhimanResumeOpts?: DamageOpts
    zhimanTargetIndex?: number
    zhimingTiming?: string
    xunyou_jie_zhiyu_allSame?: boolean
    zhiyuOwnerIndex?: number
    zhoucang_zhongyong_allCards?: boolean
    zhouxuanMax?: number
    zhouxuanResume?: boolean
    zhuanDuiAttackerIndex?: number
    zhuanDuiTargetIndex?: number
    zhuhaiTargetIndex?: number
    zhuimingCardId?: string
    zhuimingColor?: string
    zhuimingOwnerIndex?: number
    zhuimingTargetIndex?: number
    zhuqueTargetIndex?: number
    zhuweiCardId?: string
    ziyuanTargetIndex?: number
    zuilunGainCount?: number
    zuilunMet?: string[]
    zumaoCandidates?: number[]
    zundiMoveSource?: number
    cuiyan_zundi_moveDest?: number
    /** 善刀（田畴）：尚未取牌的已选目标下标（按座次，队首为当前目标） */
    shandaoPicks?: number[]
    shandaoQueue?: number[]
    /** 善刀（田畴）：已经取下、等待统一置于牌堆顶的牌（按取牌顺序） */
    shandaoStolen?: Card[]
    /** 巧变（张郃）：已选定、等待移动的具体牌 id */
    /** 营图（陈珪）：获得牌的角色下标 / 接收牌的角色下标 */
    yingtuGainerIndex?: number
    chengui_yingtu_recipientIndex?: number
    /** 佐军（谋沮授）：本次摸到的牌 / 尚未尝试使用的牌 */
    jushou_mou_zuojun_drawnIds?: string[]
    jushou_mou_zuojun_useIds?: string[]
    /** 离叛（SP许攸）：许攸下标 / 待响应角色下标 */
    lipanXuyouIndex?: number
    xuyou_sp_lipan_candidates?: number[]
    /** 暮往（谋沮授）：弃牌的角色下标 */
    /** 刺【杀】：攻击者下标 / 闪避成功后的悬壶续接 */
    stabAttackerIndex?: number
    /** 亢锐（SP张翼）：本回合首次受伤的角色下标 */
    kangruiTargetIndex?: number
    /** 突围（闪张辽）：获得牌的角色下标 / 回合结束时其归还一张牌 */
    /** 整兵（闪张辽）：本次重铸的牌 id */
    /** 突袭（界张辽）：弃牌后是否跳过出牌阶段 */
    zhangliao_jie_tuxi_skipAction?: boolean
    /** 突袭（谋张辽）：本次获得、可置入弃牌堆的牌 id */
    zhangliao_mou_tuxi_gainIds?: string[]
    /** 突袭（谋张辽）：本次以此法置入弃牌堆的牌数（即 X） */
    zhangliao_mou_tuxi_discardCount?: number
    /** 登锋（谋张辽）：目标装备区里可令其获得之的牌 id */
    zhangliao_mou_dengfeng_equipIds?: string[]
    /** 登锋（谋张辽）：本段询问的选项（equip / slash / beishui） */
    dengfengMode?: string
    /** 登锋（谋张辽）：选定的角色下标 */
    dengfengTargetIndex?: number
    /** 登锋（谋张辽）：本次选项为背水，选牌后还要执行选项2并失去1点体力 */
    zhangliao_mou_dengfeng_backshui?: boolean
    /** 穷途（闪张郃）：被响应的牌 id */
    /** 先著（闪张郃）：使用的弃置牌 id */
    xianzhuCardId?: string
    /** 选备（杨艳）：被指定出杀的角色下标 / 视为【杀】的牌 id */
    xuanbeiTargetIndex?: number
    /** 博览（钟琰）：当前回合角色下标 / 随机技能三选一 */
    bolanTurnIndex?: number
    zhongyan_bolan_candidates?: string[]
    /** 畜鸣（成济）：债务来源角色下标 / 造成伤害的牌 id */
    chumingSourceIndex?: number
    chumingCardId?: string
    /** 薪传（谋戏志才）：发起者下标 / 当前执行者下标 / 当前阶段 / 已完成步数 / 当前X */
    xizhicai_mou_xinchuan_done?: number
    xizhicai_mou_xinchuan_drawCount?: number
    /** 十计（周不疑）：周不疑下标 / 结束回合的角色下标 / 声明的牌名 */
    shijiEndingIndex?: number
    shijiName?: string
    /** 四论（周不疑）：是否准备阶段触发 / 剩余次数 / 当前选的牌 id */
    zhoubuyi_silun_prep?: boolean
    zhoubuyi_silun_remaining?: number
    zhoubuyi_silun_cardId?: string
    /** 四论：当前牌是否可置入装备区 / 判定区 */
    silunFieldEquip?: boolean
    zhoubuyi_silun_fieldDelay?: boolean
    /** 金烬（谋戏志才）：声明的锦囊牌名 */
    jinjinName?: string
    /** 金烬 / 十计：视为牌的花色与点数 */
    jinjinSuit?: CardSuit
    jinjinValue?: number
    zhoubuyi_shiji_suit?: CardSuit
    zhoubuyi_shiji_value?: number
    /** 借刀杀人：已选定的持刀角色下标 */
    jinjinHolderIndex?: number
    zhoubuyi_shiji_holderIndex?: number
    /** 金烬 / 十计：被声明的虚拟锦囊是否禁止指定自己 */
    virtualTrickNoSelf?: boolean
    /** 雄进②：令其摸牌的角色下标 */
    xiongjinDrawTargetIndex?: number
    /** 暴袭（星董卓）：本次发动的是①决斗还是②杀 */
    baoxiMode?: 'duel' | 'slash'
    /** 暴袭：选牌阶段的牌 id */
    dongzhuo_xing_baoxi_cardId?: string
    /** 金烬：技能拥有者下标（归还阶段） */
    jinjinOwnerIndex?: number
    /** 善断（周处）：本次可选数值快照 */
    shanduanChoices?: number[]
    /** 义烈（周处）：本次转化的两张手牌 id */
    yilieCardIds?: string[]
    /** 义烈：主动使用时预选的目标下标 */
    yilieTargetIndices?: number[]
    /** 怀远（羊祜）：获得加值的角色下标 */
    huaiyuanTargetIndex?: number
    /** 崇信（羊祜）：发起重铸的角色下标 */
    /** 落英（界曹植）：本次可获得的判定/弃置牌 id */
    luoyingCardIds?: string[]
    /** 酒诗（界曹植）：受到此伤害时是否背面朝上（濒死被救回后补开受伤结算用） */
    damageFlippedAt?: boolean
    /** 死谏（势田丰）：此时没有角色处于濒死状态，可以“背水” */
    tianfeng_shi_sijian_canBeishui?: boolean
    /** 三陈（杜预）：发动者下标（弃牌结算后判断是否增加次数上限） */
    sanchenOwnerIndex?: number
    /** 贤膺（秦朗）：发动者下标 / 待弃置的牌 id / 本轮以此法弃置的牌数 */
    qinlang_xianying_discardCounts?: number[]
    qinlang_xianying_endCardId?: string
    qinlang_xianying_holderIndex?: number
    /** 明访（谋蒋干）：发动者、目标与展示的牌 id */
    mingfangOwnerIndex?: number
    /** 急辩（谋蒋干）：本次拼点摸牌数与发动者下标 */
    jianggan_mou_jibian_side?: 'initiator' | 'opponent'
    /** 伪诚（蒋干）：发动者下标 */
    weikuiTargetIndex?: number
    /** 盗书（蒋干）：发动者、选择的花色与目标 */
    daoshuSuit?: CardSuit
    jianggan_daoshu_targetIndex?: number
    jianggan_daoshu_cardSuit?: CardSuit
    jianggan_daoshu_phaseKey?: string
    daoshuCandidates?: number[]
    /** 抚宁（赵俨-竞）：发动者下标与本次弃牌数 */
    funingDiscardCount?: number
    /** 秉纪（赵俨-竞）：发动者、花色与视为使用的牌名 */
    bingjiSuit?: CardSuit
    zhaoyan_sp_bingji_asCard?: 'peach' | 'slash'
    /** 同协（赵俨）：发动者、目标与本次【杀】牌 id */
    tongxieTargetIndex?: number
    tongxieCardId?: string
    /** 同协：后续【杀】不再触发同协 */
    /** 同协①：待询问的“协”角色与当前位置 */
    tongxieCandidates?: number[]
    tongxieCandidatePos?: number
    /** 同协②：伤害来源、伤害值与恢复结算参数 */
    tongxieAttackerIndex?: number
    tongxieAmount?: number
    tongxieOpts?: DamageOpts
    /** 嚣翻（彭羕）：发动者、观看的牌 id、X 与所选牌 id */
    xiaofanCardIds?: string[]
    pengyang_xiaofan_lostCategoryCount?: number
    xiaofanPickedId?: string
    /** 嚣翻：借刀结算时持有武器的角色下标 */
    xiaofanHolderIndex?: number
    /** 侻失（彭羕）：发动者下标与本次使用的牌 id */
    /** 玄注（陆凯）：当前形态、视为使用的牌名/花色/点数与借刀杀人的持刀者 */
    lukai_xuanzhu_yangForm?: boolean
    lukai_xuanzhu_cardName?: string
    lukai_xuanzhu_suit?: CardSuit
    lukai_xuanzhu_value?: number
    lukai_xuanzhu_holderIndex?: number
    /** 耽意（郤正）：本次可摸的牌数 */
    xizheng_danyi_drawCount?: number
    /** 文灿（郤正）：发动者下标、待选择的目标队列与当前位置 */
    wenkanOwnerIndex?: number
    wenkanQueue?: number[]
    wenkanDone?: number
    /** 夺荆（谋吕蒙）：目标下标与本次【杀】牌 id */
    duojingTargetIndex?: number
    duojingCardId?: string
    /** 领戍（谋淳于琼）：所选非基本牌 id 与目标下标 */
    lingshuCardId?: string
    lingshuTargetIndices?: number[]
    /** 动虚（族陈泰）：被抵消【杀】的目标下标 */
    dongxuPierceTarget?: number
    /** 安国（界朱治）：发动者、目标、当前项、已获得牌数与此项要使用的【杀】 */
    anGuoOwnerIndex?: number
    anGuoTargetIndex?: number
    zhuzhi_anguo_step?: number
    zhuzhi_anguo_gained?: number
    zhuzhi_anguo_slashCardId?: string
    /** 威风（星张辽）：当前为阳/阴，以及本次可用目标 */
    zhangliao_xing_weifeng_yang?: boolean
    weifengTargets?: number[]
    /** 审时（蒯良蒯越）：本次为阳面 */
    kuailiang_shenshi_yang?: boolean
    /** 知略（星张郃）：视为【杀】的目标选择；移动牌的来源与牌 id */
    zhanghe_xing_zhilue_slash?: boolean
    zhilueCardOwners?: Record<string, number>
    zhanghe_xing_zhilue_moveCardId?: string
    zhanghe_xing_zhilue_moveSource?: number
    /** 率俭（王元姬）：选择的区域与本次弃置的张数 */
    wangyuanji_shuaijian_area?: 'hand' | 'equip'
    wangyuanji_shuaijian_discardCount?: number
    /** 识预（王元姬）：被猜测的角色、第几项与已给出的三项猜测 */
    shiyuTargetIndex?: number
    wangyuanji_shiyu_step?: number
    wangyuanji_shiyu_guesses?: string[]
    /** 出其不意（爬塔模式）：作为判定依据的锦囊花色 */
    trickSuit?: string
    /** 兵临城下（爬塔模式）：展示区的牌、下一张待结算下标与已使用的牌 id */
    binglinCasterIndex?: number
    rogue_binglin_next_targetIndex?: number
    rogue_binglin_next_cards?: unknown[]
    rogue_binglin_next_index?: number
    rogue_binglin_next_usedIds?: string[]
    /** 趁火打劫（爬塔模式）：被展示的手牌 id */
    chenhuoCardId?: string
    /** 推心置腹（爬塔模式）：已获得的张数 */
    tuixinGained?: number
    /** 佯北（曹仁）：阶段（prep / end），缺省表示这是目标的拆解询问 */
    /** 佯北（曹仁）：被拆解的曹仁下标（目标弃光手牌后令其本回合失效） */
    bangbeiDeclineOwner?: number
    /** 保城（严夫人）：被改成【兵临城下】的目标下标 / 原【杀】的使用者下标 */
    baochengTargetIndex?: number
    yanfuren_baocheng_casterIndex?: number
    /** 保城（严夫人）：【兵临城下】当前亮出的牌 */
    yanfuren_baocheng_cards?: unknown[]
    /** 火厄（糜芳）：发动者下标 / 目标序列 / 当前进度 / 展示区 / 点数之和 */
    mifang_huoe_ownerIndex?: number
    mifang_huoe_targets?: number[]
    mifang_huoe_cursor?: number
    mifang_huoe_pool?: unknown[]
    mifang_huoe_pips?: number
    /** 定安（族荀彧）：本次使用的牌的目标下标 / 本回合已摸过牌的角色下标 */
    xunyu_zu_dingan_drewIndices?: number[]
    /** 定安（族荀彧）：后续「造成伤害 / 弃置同名牌」的目标下标 */
    dinganTargetIndex?: number
    /** 抚宁（族荀彧）：需要交出的下限（已损失体力值） */
    funingMin?: number
    /** 抚宁（族荀彧）：收牌的角色下标 */
    xunyu_zu_funing_recipientIndex?: number
    /** 谄谀（SP陆逊）：拼点赢家 / 输家下标 */
    chanjuWinnerIndex?: number
    chanjuLoserIndex?: number
    /** 从风（SP陆逊）：本次是否是①（阳）；以及此牌使用者的下标 */
    luxun_sp_congfeng_yang?: boolean
    congfengUserId?: number
    /** 疑城（徐盛）：被敌方【杀】指定的己方角色下标 */
    yichengTargetIndex?: number
    /** 破军（徐盛）：目标下标 / 可置牌上限 */
    pojunTargetIndex?: number
    xusheng_pojun_limit?: number
    /** 射却（星甘宁）：被【杀】的目标序号 */
    shequeVictimIndex?: number
    /** 奋剑（夏侯荣）：本次濒死救援的濒死者下标（【桃】分支） */
    fenjianDyingIndex?: number
    /** 乘变（SP刘备）：本场决斗是否由乘变发起；发起者下标 */
    liubei_sp_chengbian_active?: boolean
    chengbianOwnerIndex?: number
    /** 乘变：双方还可把几张手牌当【杀】打出（下标 0=发起者，1=决斗目标） */
    chengbianCaps?: number[]
    /** 乘变：双方已经用掉的手牌当【杀】次数 */
    chengbianUses?: number[]
    /** 乘变：刘备拼点牌的点数加成（当前轮数，至多 4） */
    chengbianBonus?: number
    /** 对辩（SP蒋干）：伤害来源下标 / 受伤者下标 / 伤害值 / 伤害牌 id / 恢复结算用的参数 */
    jianggan_sp_duibian_attackerIndex?: number
    jianggan_sp_duibian_targetIndex?: number
    jianggan_sp_duibian_amount?: number
    jianggan_sp_duibian_cardId?: string
    jianggan_sp_duibian_opts?: unknown

    // ── 乱斗第十批：兀突骨 / 谋黄权 / 族荀莳 ──
    /** 悍勇：询问中的牌 id 与目标数（伤害 +1 按目标数记次数） */
    wutugu_hanyong_cardId?: string
    wutugu_hanyong_targetCount?: number
    /** 巧对：询问中的牌 id、属于哪一半、原目标下标 */
    huangquan_mou_qiaodui_cardId?: string
    huangquan_mou_qiaodui_kind?: string
    huangquan_mou_qiaodui_targets?: number[]
    /** 推诚：给出方下标、张数、本回合已交给接收者因而不能交回的牌 */
    huangquan_mou_tuicheng_giverIndex?: number
    huangquan_mou_tuicheng_count?: number
    huangquan_mou_tuicheng_excluded?: string[]
    /** 清绝：等待交给目标的牌 id */
    xunshi_zu_qingjue_cardIds?: string[]
    /** 观骨：本次观看来自牌堆顶（deck）还是某人的手牌（hand）、来源角色下标、看过的牌 id */
    guanguKind?: string
    zhongyan_zu_guangu_sourceIndex?: number
    zhongyan_zu_guangu_viewedIds?: string[]
    /** 观骨：等待使用的那张牌 */
    /** 观骨：这张牌取走前的原区域（deck / hand）、来源角色下标、原下标（用不出去时复位） */
    zhongyan_zu_guangu_restoreKind?: string
    zhongyan_zu_guangu_restoreSource?: number
    zhongyan_zu_guangu_restoreIndex?: number
    /** 观骨：正在使用的临时手牌 id，以及已选定的借刀持刀者下标 */
    zhongyan_zu_guangu_useCardId?: string
    guanguHolderIndex?: number
    /** 笔心：本次声明的类别、洗墨进度、参与转化的手牌 id */
    /** 笔心：挂起时所在的阶段（prep / end），用于答完后续跑 */
    zhangzhi_bixin_cardIds?: string[]
    zhangzhi_bixin_category?: string
    zhangzhi_bixin_stage?: number
    zhangzhi_bixin_phase?: string
}

/**
 * 把 pending 的 context 收窄成 PendingContext。
 * 这是全引擎唯一允许把 context 当结构化对象读写的入口：
 * context 缺失时先补一个空对象，读与就地写都落在同一条 pending 上。
 */
export function pendingCtx<T extends PendingContext = PendingContext>(
    pending: { context?: Record<string, unknown> } | null | undefined,
): PendingContext & T {
    if (!pending) return {} as PendingContext & T
    if (!pending.context) pending.context = {}
    return pending.context as PendingContext & T
}
