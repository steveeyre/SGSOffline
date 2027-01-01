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
    TrickType,
    EquipmentCardName,
    TurnPlanPhase,
} from 'sgsoffline-shared'
import type { DeferredTrickEffect } from './negate'
import type { DamageOpts } from './damage-opts'

/** 牌名（基本牌 / 锦囊牌 / 装备牌） */
export type CardName = BasicCardName | TrickCardName | EquipmentCardName

/**
 * 技能询问里给出的一项可选项。
 *
 * - `desc`：悬停时展示技能原文（“获得技能”类选项必填）；
 * - `disabled` / `disabledReason`：条件付不出的选项**不隐藏**，照样列出来、按钮置灰，
 *   悬停说明差什么。藏起来会让玩家以为技能只有一种用法，也看不出自己差几张牌。
 */
export type PendingSkillOption = {
    action: string
    label: string
    desc?: string
    disabled?: boolean
    disabledReason?: string
    /** 数值型选项：UI 会把同组带 amount 的选项渲染成「- 数值 +」步进器，而不是一排按钮 */
    amount?: number
}

/**
 * 设伏打断乱武 / 借刀杀人后的续接描述。
 * 这两个入口没有可重放的 IntentUseCard，只把结算所需编号带进 context。
 */
export type ShefuResumeContext =
    | {
        kind: 'luanwu_slash'
        userIndex: number
        cardId: string
        jiaxu_luanwu_userIndex: number
        jiaxu_luanwu_remainingIndices: number[]
        jiaxu_luanwu_nearestIndices: number[]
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
export type SkillJudgeType = 'ganglie' | 'ganglie_jing' | 'tieqi' | 'tieqi_jie' | 'luoshen' | 'eight_trigrams' | 'leiji' | 'leiji_jie' | 'thunder' | 'shangshen' | 'huituo' | 'chouce' | 'beige' | 'weifu' | 'keshou' | 'zundi' | 'lixun' | 'hongyi' | 'dingpin_sp' | 'tiandu_mou' | 'baonue' | 'zhangliang_jijun' | 'yangci_jiandzhi' | 'xiahouhui_shidu'

export type PendingContext = {
    allowEquip?: boolean
    /** 箜声（界周妃）：当前回合角色（「声」扣置在其武将牌上）的下标；缺省为发动者自己 */
    zhoufei_kongsheng_holderIndex?: number
    /** 箜声：触发来源（prep=准备阶段 / lose=失去体力 / heal=回复体力） */
    zhoufei_kongsheng_resume?: string
    /** 箜声：结束阶段选中的「声」牌 id */
    zhoufei_kongsheng_cardId?: string
    bulianshi_anxu_receiverIndex?: number
    /** 安恤（界步练师）：逐人取牌的目标下标、当前阶段、已取牌 id */
    bulianshi_anxu_pick_targets?: number[]
    bulianshi_anxu_pick_stage?: number
    bulianshi_anxu_pick_gained?: string[]
    anyEquip?: boolean
    zhugeke_aocai_tried?: boolean
    /** 傲才：观看牌堆顶后可用的【闪】id 列表 / 面板来源（杀响应或群体锦囊） */
    zhugeke_aocai_usableIds?: string[]
    zhugeke_aocai_source?: 'dodge' | 'aoe'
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
    caiwenji_jie_beige_ownerIndex?: number
    caiwenji_jie_beige_sourceIndex?: number
    caiwenji_jie_beige_victimIndex?: number
    /** 悲歌：本次判定是否由【曲终】那张【杀】的伤害触发（是则「其」与「伤害来源」互换） */
    caiwenji_jie_beige_qvzhong?: boolean
    /** 悲歌：本次判定花色 */
    caiwenji_jie_beige_suit?: CardSuit
    /** 绝情（界张春华）：伤害来源 / 受伤害角色 / 两侧都要各弃一张的角色清单 */
    zhangchunhua_jueqing_sourceIndex?: number
    zhangchunhua_jueqing_victimIndex?: number
    zhangchunhua_jueqing_targetIndices?: number[]
    /** 断肠（界蔡文姬）：杀死蔡文姬的角色（新版由蔡文姬二选一） */
    caiwenji_jie_duanchang_killerIndex?: number
    /** 断肠（界蔡文姬）：杀死蔡文姬的角色可失去的技能选项 */
    caiwenji_jie_duanchang_killerSkillOptions?: { action: string; label: string }[]
    /** 曲终（界蔡文姬）：本回合弃置、可当【杀】使用的牌 id */
    caiwenji_jie_qvzhong_cardIds?: string[]
    /** 曲终（界蔡文姬）：可选择【杀】目标 */
    caiwenji_jie_qvzhong_targets?: number[]
    chengyu_benyu_sourceIndex?: number
    chengyu_benyu_attackerHandCount?: number
    chenlin_bifa_cardId?: string
    chenlin_bifa_stage?: string
    chenlin_bifa_targetIndex?: number
    /** 别君（李婉）：翻面防止伤害的伤害值 / 交牌对象 / 是否防伤分支 / 交牌分支 */
    liwan_biejun_amount?: number
    liwan_biejun_ownerIndex?: number
    liwan_biejun_prevent?: boolean
    liwan_biejun_attackerIndex?: number
    liwan_biejun_cardId?: string
    liwan_biejun_resumeOpts?: DamageOpts
    guyong_bingyi_discardPhase?: boolean
    guyong_bingyi_phaseKey?: string
    dongyun_bingzheng_targetIndex?: number
    dongyun_bingzheng_ownerIndex?: number
    diaochan_biyue_count?: number
    sunshao_bizheng_ownerIndex?: number
    sunshao_bizheng_remaining?: number[]
    sunshao_bizheng_skipAction?: boolean
    wangling_zu_bolong_ownerIndex?: number
    wangling_zu_bolong_targetIndex?: number
    /** 补益（界吴国太）：进入濒死的角色下标 */
    wuguotai_jie_buyi_dyingIndex?: number
    candidateCardIds?: string[]
    /**
     * 观看手牌类效果（扫奸、强识、潜袭…）：被观看角色的手牌随询问一起下发。
     *
     * 客户端视图里对手手牌是脱敏的（只留张数），不随询问带出来，界面就只能显示
     * “选择一张牌”却无牌可选。这里带的是**观看者有权看到**的那几张。
     */
    watchHandCards?: Card[]
    /** 被观看手牌的角色下标（与 watchHandCards 配套，用于标题） */
    watchHandOwnerIndex?: number
    candidateIndices?: number[]
    candidateSlots?: EquipSlot[]
    simayi_jing_cangqi_upgradeOwnerIndex?: boolean
    cardSelectOnActivate?: boolean
    /** 承帆（志孙权）：准备阶段可移除的“志”上限 */
    zhongyao_zu_chengqi_costIds?: string[]
    /** 承启（族钟繇）：借刀杀人的持武器者 */
    zhongyao_zu_chengqi_victim_holderIndex?: number
    zhongyao_zu_chengqi_name?: string
    zhongyao_zu_chengqi_nameLength?: number
    /** 承启：令一名角色摸一张牌的询问（牌名字数等于 X 时） */
    /** 承启：先选摸牌角色、后继续使用牌的续接参数 */
    zhongyao_zu_chengqi_resumeName?: string
    zhongyao_zu_chengqi_resumeTargetIdx?: number
    zhongyao_zu_chengqi_resumeVictimIdx?: number
    caochong_chengxiang_sumLimit?: number
    dongcheng_chengzhao_targetIndex?: number
    caiwenji_sp_chenqing_dyingIndex?: number
    caiwenji_sp_chenqing_ownerIndex?: number
    chenyaTargetIndex?: number
    wanghun_zu_chenya_nameLength?: number
    zhaoyun_sp_chongzhen_opponentIndex?: number
    chosenIndex?: number
    fuhuanghou_zhuikong_opponentIndex?: number
    zhangxiu_congjian_candidates?: number[]
    zhangxiu_congjian_receiverIndex?: number
    count?: number
    currentJudgeIndex?: number
    damageAmount?: number
    damageCardId?: string
    xiaoqiao_tianxiang_resumeOpts?: DamageOpts
    xiaoqiao_tianxiang_damageAmount?: number
    xiaoqiao_tianxiang_attackerIndex?: number
    xiaoqiao_tianxiang_damageCardId?: string
    zhuran_danshou_targetIndex?: number
    zhuran_danshou_item?: number
    daojieCardId?: string
    daojieCardIds?: string[]
    daojieLockedSkillId?: string
    declinedIntervenors?: number[]
    delayedTrickCardId?: string
    delayedTrickName?: CardName
    description?: string
    sunquan_shen_dianli_loseCandidates?: string[]
    /** 定品（势陈群）：为本回合失去牌最多的角色补牌 */
    lvfan_diaodu_afterEnd?: boolean
    lvfan_diaodu_cardId?: string
    lvfan_diaodu_ownerIndex?: number
    lvfan_diaodu_stage?: string
    discardCount?: number
    xiaoqiao_tianxiang_discardedCardId?: string
    dodgeCardIds?: string[]
    dodgeCardLabel?: string
    dodgeCards?: Card[]
    dodgesReceived?: number
    lidian_ji_duanjin_candidateIndices?: number[]
    /** 短兵（界丁奉）：两张牌重合的目标下标（各造成1点伤害） */
    dingfeng_duanbing_overlapIndices?: number[]
    duelCardId?: string
    duelTargetIndex?: number
    liyan_duliang_targetIndex?: number
    dyingFromDamage?: boolean
    dyingGeneralIndex?: number
    eightTrigramsUsed?: boolean
    /** 八卦阵是在第几张【闪】的需求上判定的（= 判定时的 dodgesReceived）。
     *  一张【杀】需要多张【闪】时，每张【闪】的需求各能判一次：
     *  判红后 dodgesReceived 会 +1，与该值不等，于是允许再判；判黑则相等，本次需求不能再判。 */
    eightTrigramsJudgedFor?: number
    endPhase?: boolean
    endPhaseSkill?: boolean
    /** 准备阶段的询问链：队列走完后接回准备阶段（continueFromPrepPhase） */
    prepSkill?: boolean
    caifuren_qieting_endingIndex?: number
    /** 恩怨①（法正）：本次获得牌的原持有者 */
    fazheng_jie_enyuan_donorIndex?: number
    fazheng_enyuan_targetIndex?: number
    equipSlots?: string[]
    exactCount?: boolean
    extraCardId?: string
    extraSourceIndex?: number
    extraTargetIndex?: number
    faction?: Faction
    chenqun_faen_targetIndex?: number
    /** 法恩（势陈群）：令谁摸牌/弃牌 */
    chenqun_shi_faen_shiUserIndex?: number
    /** 法恩（SP陈群）：令谁摸一张牌 */
    chenqun_faen_spTargetIndex?: number
    liushan_jie_fangquan_targetIndex?: number
    /** 享乐（界刘禅）：本次【杀】的目标下标（与 attackCard / attackCardId 配对） */
    liushan_jie_targetIndex?: number
    simayi_shen_fangzhu_drawCount?: number
    /** 放逐（界曹丕 / 潜龙获得）：'owner' 发动者确认 / 'choice' 被放逐者二选一 */
    caopi_jie_fangzhu_stage?: string
    /** 放逐：X（发动者的已损失体力值）与发动者下标 */
    caopi_jie_fangzhu_lost?: number
    caopi_jie_fangzhu_ownerIndex?: number
    /** 极略·放逐（神司马懿）：第二段 'choice' 被放逐者二选一，字段含义与界曹丕版一致 */
    simayi_shen_fangzhu_stage?: string
    simayi_shen_fangzhu_lost?: number
    simayi_shen_fangzhu_ownerIndex?: number
    /** 分敌（闪朱儁）：展示的是哪名角色的手牌 */
    zhujun_shan_fendi_targetIndex?: number
    zhujun_shan_fendi_max?: number
    /** 拒降（闪朱儁）：询问时要弃置的本次获得的牌 */
    zhujun_shan_jujiang_cardIds?: string[]
    zhouyu_fanjian_suit?: CardSuit
    zhouyu_fanjian_userIndex?: number
    wangping_feijun_userIndex?: number
    liru_fencheng_need?: number
    liru_fencheng_order?: number[]
    liru_fencheng_pos?: number
    liru_fencheng_userIndex?: number
    zhoutai_fenji_victimIndex?: number
    chentai_zu_fenjian_choice_targetIndex?: number
chentai_zu_fenjian_choice_costId?: string
    zhuhuan_fenli_skipAction?: boolean
    ganning_jie_fenwei_candidates?: number[]
    ganning_jie_fenwei_cardId?: string
    ganning_jie_fenwei_trickName?: CardName
    /** 奋威：本条锦囊的全部目标（含已被判无效的），据它算「其余目标」 */
    ganning_jie_fenwei_allIndices?: number[]
    /** 奋威：已被判无效的目标下标 */
    ganning_jie_fenwei_negated?: number[]
    /** 奋威：使用该锦囊牌的角色下标 */
    ganning_jie_fenwei_sourceIndex?: number
    lingju_fenxin_deadIndex?: number
    fireAttackCardId?: string
    sunqian_shuomeng_firstCard?: Card
    sunqian_shuomeng_firstOwnerIndex?: number
    /** 设伏：本次要连续扣置的张数（莽伏的“发动等量次设伏”） */
    fubingCount?: number
    caoshuang_mou_fudou_mode?: string
    caoshuang_mou_fudou_targetIndex?: number
    /** ☆辅汉（李严）：展示的五张蜀势力武将牌 id */
    liyan_fuhan_pool?: string[]
    /** ☆辅汉：已选中的武将牌 id（按选择顺序） */
    liyan_fuhan_picked?: string[]
    /** ☆辅汉：正在为哪张武将牌选技能 */
    liyan_fuhan_gain_skillFrom?: string
    /** ☆辅汉：已选中的技能 id（按选择顺序） */
    liyan_fuhan_gain_skillPicked?: string[]
    mazhong_fuman_cardId?: string
    /** 隐锋（星马岱）：本次伤害的来源 / 受伤角色下标与伤害牌 id */
    /** 诈夺（赵云）：技能拥有者下标 */
    zhaoyun_zhaduo_ownerIndex?: number
    /** 诈夺（赵云）：视为对赵云使用【决斗】的角色下标 */
    zhaoyun_zhaduo_duel_userIndex?: number
    /** 诈夺（赵云）：结算期被继承技能的角色下标 */
    zhaoyun_zhaduo_duel_inheritFrom?: number
    /** 诈夺（赵云）：当前/剩余待选牌的目标下标与已选的两名角色 */
    zhaoyun_zhaduo_pick_target?: number
    zhaoyun_zhaduo_pick_remaining?: number[]
    zhaoyun_zhaduo_pick_all?: number[]
    madai_xing_yinfeng_attackerIndex?: number
    madai_xing_yinfeng_targetIndex?: number
    madai_xing_yinfeng_cardId?: string
    mazhong_fuman_ownerIndex?: number
    /** 覆火②（界庞统）：造成伤害时可改为火焰伤害 */
    pangtong_jie_fuhuo_amount?: number
    pangtong_jie_fuhuo_attackerIndex?: number
    pangtong_jie_fuhuo_cardId?: string
    pangtong_jie_fuhuo_opts?: DamageOpts
    pangtong_jie_fuhuo_targetIndex?: number
    /** 复难（薛综）：响应者下标与其打出的牌（确认后按 id 从弃牌堆取回交换） */
    xuezong_funan_responderIndex?: number
    xuezong_funan_responseCardId?: string
    /** 薛综·复难强化版第二步：是否令响应者获得原牌 */
    xuezong_funan_originalCardId?: string
    /** 薛综·复难：诫训已把复难改为强化版 */
    xuezong_funan_upgraded?: boolean
    /** 诫训（薛综）：场上♦牌数（仅装备区与判定区）与此前发动次数，供 AI 判断是否值得发动 */
    xuezong_jiexun_diamondCount?: number
    xuezong_jiexun_uses?: number
    /** 伏骑（麹义）：该目标不能响应此牌，AOE 询问由 processAutoExecutePending 直接结算 */
    quyi_fuqi_noRespond?: boolean
    wanghun_zu_fuxun_convertName?: string
    wanghun_zu_fuxun_costCardId?: string
    wanghun_zu_fuxun_giveToIndex?: number
    wanghun_zu_fuxun_mode?: string
    yangxiu_zu_gaoshi_limit?: number
    yangxiu_zu_gaoshi_cardId?: string
    xiahoudun_ganglie_sourceIndex?: number
    /** 刚烈（谋夏侯惇）：受伤者下标与伤害来源下标（选项1/2 链式结算用） */
    xiahoudun_ganglie_mouOwnerIndex?: number
    xiahoudun_ganglie_mouSourceIndex?: number
    chenqun_zu_gezhi_sourceIndex?: number
chenqun_zu_damage_order_sourceIndex?: number
    chenqun_zu_gezhi_give_step?: number
    pangtong_sp_guolun_swap_glShownId?: string
    pangtong_sp_guolun_swap_glTargetIndex?: number
    /** 攻心（界吕蒙）：展示的♥牌与目标下标 */
    lvmeng_jie_gongxin_cardId?: string
    lvmeng_jie_gongxin_targetIndex?: number
    panjun_guanwei_targetIndex?: number
    guanxingBottomLabel?: string
    guanxingCards?: Card[]
    guanxingEndPhase?: boolean
    guanxingTopLabel?: string
    /** 果毅（SP罗宪）：本回合失去过的牌类型数，卜算排列完由它续第 2/3 项 */
    luoxian_sp_guoyi_kinds?: number
    /** 辖命（刘辩）：询问发生在出牌阶段开始还是结束 / 选定的受牌者 */
    liubian_xiaming_at?: string
    liubian_xiaming_targetIndex?: number
    zhangzhao_guzheng_cardIds?: string[]
    zhangzhao_guzheng_giverIndex?: number
    zhangzhao_guzheng_orderedIds?: string[]
    taishici_hanzhan_cardId?: string
    lusu_haoshi_count?: number
    lusu_jie_haoshi_guardOwnerIndex?: number
    lusu_jie_haoshi_receiverIndex?: number
    lusu_jie_haoshi_skipAction?: boolean
    sp_sunshangxiang_liangzhu_healerIndex?: number
    wujing_heji_cardIds?: string[]
    wujing_heji_targetIndex?: number
    feiyi_hezhong_mode_shown?: number
    zhugejin_hongyuan_candidates?: number[]
    equip_kylin_bow_auto_horseType?: string
    /** 麒麟弓（加强）：伤害后的「弃1张手牌、拆同花色装备」分支 */
    equip_kylin_bow_afterDamage?: boolean
    zhongyu_zu_huanghan_discard?: number
    zhongyu_zu_huanghan_drawCount?: number
    /** 智对（钟毓）：触发询问时记录刚使用的牌（用于“不计入次数”回退杀/酒额度） */
    zhongyu_zhidui_card_id?: string
    /** 惶汗：因次数大于 1 需复原的保族技能 id（选牌弃置完成后结算） */
    zhongyu_zu_huanghan_baozuId?: string
    /** 惶汗：选牌弃置阶段展示本次已摸的牌数 */
    zhongyu_zu_huanghan_drawn?: number
    zhugejin_huanshi_ownerIndex?: number
    /** 缓释两段式：ask=问诸葛瑾是否发动，pick=由判定者从他手里挑牌 */
    zhugejin_huanshi_stage?: 'ask' | 'pick'
    caorui_huituo_amount?: number
    huban_huiyun_ownerIndex?: number
    huban_huiyun_recastAll?: boolean
    huban_huiyun_use_recastShown?: boolean
    huban_huiyun_use_card?: string
    huban_huiyun_shownCardId?: string
    huban_huiyun_targetIndex?: number
    gongsunyuan_jie_huaiyi_blackCount?: number
    gongsunyuan_jie_huaiyi_redCount?: number
    iceTargetIndex?: number
    /** 弃目标两张牌的来源标签：寒冰剑 / 冰杀 */
    iceLabel?: string
    initiatorGeneralIndex?: number
    /** 坚白②（族陆郁生）：已选定的交付对象 */
    luyusheng_zu_jianbai_recipientIndex?: number
    pangde_jianchu_targetIndex?: number
    pangde_jianchu_userIndex?: number
    sunce_jiang_jieCardId?: string
    zhanghua_jianhe_category?: CardCategory
    zhanghua_jianhe_count?: number
    zhanghua_jianhe_ownerIndex?: number
    huangquan_jianji_canSlash?: boolean
    huangquan_jianji_cardId?: string
    wangguang_zu_jianji_turnIndex?: number
    zhangchunhua_jianmie_opponentIndex?: number
    zhangchunhua_jianmie_ownerIndex?: number
    /** 翦灭：伤逝结算后补开的【决斗】使用者 / 目标下标 */
    zhangchunhua_jianmie_duel_userIndex?: number
    zhangchunhua_jianmie_duel_targetIndex?: number
    jiangqin_jianyi_cardIds?: string[]
    qinmi_jianzheng_attackerIndex?: number
    caoshuang_mou_jianzhuan_activateCount?: number
    jushou_jianying_cardId?: string
    jushou_jie_jianying_target_nature?: 'normal' | 'fire' | 'thunder'
    jushou_jie_jianying_target_suit?: CardSuit
    jushou_jie_jianying_target_value?: number
    simayi_jing_jiaozhao_ownerIndex?: number
    simayi_jing_jiaozhao_virtual?: boolean
    simayi_jing_jiaozhao_virtualName?: string
    handang_jiefan_remaining?: number[]
    handang_jiefan_targetIndex?: number
    zhongyu_zu_jiejian_cardOrdinal?: number
    zhongyao_zu_jieli_candidateIndices?: number[]
    zhongyao_zu_jieli_maxNameLength?: number
    /** 诫厉：选牌交换的目标角色、最多交换张数 */
    zhongyao_zu_jieli_targetIndex?: number
    zhongyao_zu_jieli_maxSwap?: number
    xunyu_jieming_candidates?: number[]
    xunyu_jieming_mode?: number
    /** 举才（界曹丕）：获得摸牌的主公下标 */
    caopi_jie_jucai_lord_index?: number
    /** 若愚 / 勤王 / 兴衰 / 助势 / 立军 / 横槊 / 黄天 / 暴虐：主公技上下文键 */
    liuchen_qinwang_stage?: string
    liuchen_qinwang_owner_index?: number
    liuchen_qinwang_allies?: number[]
    liuchen_qinwang_target_index?: number
    liuchen_qinwang_opponent_index?: number
    liuchen_qinwang_next_required?: number
    liuchen_qinwang_initiator_index?: number
    liuchen_qinwang_duel_target_index?: number
    liuchen_qinwang_duel_card_id?: string
    caorui_xingshuai_stage?: string
    caorui_xingshuai_owner_index?: number
    caorui_xingshuai_wei?: number[]
    caorui_xingshuai_rest?: number[]
    caorui_xingshuai_payers?: number[]
    caomao_zhushi_lord_index?: number
    caomao_zhushi_target_index?: number
    sunce_lijun_lord_index?: number
    sunce_lijun_slash_id?: string
    zhangjiao_jie_huangtian_lord_index?: number
    dongzhuo_baonue_lord_index?: number
    /** 激将（刘备 / 界刘备）：阶段、发动者 / 受托者与所选【杀】 */
    liubei_jijiang_stage?: string
    liubei_jijiang_owner_index?: number
    liubei_jijiang_slash_card_id?: string
    /** 任能（孙权系列）：接收装备的主公下标 */
    sunquan_renneng_lord_index?: number
    yujin_mou_jieyue_ownerIndex?: number
    lingju_jieyuan_amount?: number
    lingju_jieyuan_attackerIndex?: number
    lingju_jieyuan_cardId?: string
    /** 竭缘（灵雎）：弃牌修正的数值（背水后为 2） */
    lingju_jieyuan_delta?: number
    lingju_jieyuan_resumeOpts?: DamageOpts
    lingju_jieyuan_targetIndex?: number
    /** 捷悟（族杨修）：展示对象的座位、所用牌的花色、以及要置顶牌的所有者 */
    yangxiu_zu_jiewu_victimIndex?: number
    yangxiu_zu_jiewu_cardSuit?: string
    yangxiu_zu_jiewu_top_richIndex?: number
    shamoke_jili_count?: number
    guohuai_jingce_count?: number
    caimao_jingzhou_max?: number
    wangji_jinqu_qizhiLimit?: number
    huangyueying_jizhi_cardId?: string
    /** 集智①：使用普通锦囊时的摸牌询问，答完继续本次用牌 */
    huangyueying_jizhi_prompt?: boolean
    huangyueying_jizhi_casterIndex?: number
    huangyueying_jizhi_targetIndices?: number[]
    huangyueying_jizhi_extra?: Record<string, unknown>
    /** 集智①：无懈响应链上的摸牌询问（答完直接摸，不再续接结算） */
    huangyueying_jizhi_drawAsk?: boolean
    judgeCard?: Card
    judgeCardId?: string
    judgeName?: string
    /** 天妒（谋郭嘉）：阳面弃两张后的锦囊选择 / 指定目标阶段 */
    tianduYang?: boolean
    guojia_mou_tiandu_trick?: string
    judgeType?: SkillJudgeType
    judgingGeneralIndex?: number
    xiahouhui_shidu_value?: number
    hanfu_weipo_userIndex?: number
    guohuai_sp_jingce_both?: boolean
    zhouyu_shan_mieguo_victimIndex?: number
    zhouyu_shan_mieguo_remaining?: number
    zhouyu_shan_mieguo_chosen?: number[]
    zhouyu_shan_mieguo_ownerIndex?: number
    caomao_juetao_candidates?: number[]
    caomao_juetao_next_castIndex?: number
    caomao_juetao_next_targetIndex?: number
    caomao_juetao_next_used?: number
    lujing_zu_juewei_cardId?: string
    lujing_zu_juewei_mode?: string
    lujing_zu_juewei_targetIndices?: number[]
    lujing_zu_juewei_incoming?: boolean
    lujing_zu_juewei_repeatCardId?: string
    /** 绝途（族杨众）：发动者下标（令目标弃牌、花色比对与回到弃牌阶段都靠它） */
    yangzhong_zu_juetu_ownerIndex?: number
    /** 谏直（族杨赐）：待分配判定牌、剩余判定次数与本回合用过的花色 */
    yangci_zu_jiandzhi_cardId?: string
    yangci_zu_jiandzhi_remaining?: number
    yangci_zu_jiandzhi_usedSuits?: string[]
    /** 间难（族杨彪）：已选选项，等待发动者选择执行角色 */
    yangbiao_zu_jiannan_option?: number
    /** 义叱（族杨彪）：本次拼点获胜后要执行的间难选项数（X 取本回合发动间难次数，至多 4） */
    yangbiao_zu_yichi_x?: number
    /** 间难选项四：由被执行角色选择锦囊置顶或失去体力 */
    yangbiao_zu_jiannan_opt4_trickId?: string
    gaolan_jungong_cost?: number
    manchong_junxing_count?: number
    manchong_junxing_targetIndex?: number
    yanyan_juzhan_phase?: string
    /** 馈珠（李肃）：牌的所有者下标、弃置/获得的张数，以及由谁造成伤害 */
    lisu_kuizhu_kuizhuOwnerIndex?: number
    lisu_kuizhu_victimFrom?: number
    lisu_kuizhu_option_victims?: number[]
    /** 利熏②（李肃）：判定时的“珠”数 */
    lisu_lixun_discard_marks?: number
    /** 鬻爵（刘宏）：交牌者的技能拥有者下标 */
    liuhong_yujue_ownerIndex?: number
    /** 授符（张宝）：选定放置“箓”的目标下标 */
    zhangbao_shoufu_targetIndex?: number
    /** 咒缚（张宝）：观看手牌的伤害来源下标 */
    zhangbao_zhoufu_attackerIndex?: number
    /** 托心（夏侯霸）：收牌者下标 */
    xiahouba_tuoxin_ownerIndex?: number
    /** 克坚（卢植）：可选的共同目标下标 */
    luzhi_lu_kejian_sharedIndices?: number[]
    /** 克坚（卢植）：选中的弃牌目标下标 */
    luzhi_lu_kejian_targetIndex?: number
    lidian_ji_kaigong_otherIndex?: number
    caoang_kangkai_equipId?: string
    caoang_kangkai_targetIndex?: number
    /** 惊惧（曹芳）：目标下标、视为基本牌名、花色、点数 */
    caofang_jingju_targetIndex?: number
    caofang_jingju_basic?: string
    caofang_jingju_suit?: string
    caofang_jingju_value?: number
    /** 惊惧响应链：模式（闪/万箭闪/濒死桃）、濒死者是否为自己、素材牌名 */
    caofang_jingju_response_mode?: string
    caofang_jingju_response_selfDying?: boolean
    /** 危坠（曹芳）：发动者所针对的曹芳下标 */
    caofang_weizhui_host_index?: number
    lukang_keshou_amount?: number
    lukang_keshou_attackerIndex?: number
    lukang_keshou_cardId?: string
    lukang_keshou_opts?: DamageOpts
    lukang_keshou_side?: string
    lukang_keshou_targetIndex?: number
    killDamage?: number
    killTargetIndex?: number
    /** 款塞（牵招）：阶段（owner=牵招决定是否发动 / target=目标二选一）与目标下标 */
    qianzhao_kuansai_ownerIndex?: number
    qianzhao_kuansai_targetIndex?: number
    qianzhao_kuansai_candidates?: number[]
    qianzhao_kuansai_stage?: string
    label?: string
    wuyan_lanjiang_asked?: number[]
    wuyan_lanjiang_eligible?: number[]
    wuyan_lanjiang_ownerIndex?: number
    wuyan_lanjiang_yesCount?: number
    zhangjiao_leiji_targetIndex?: number
    /** 联对（李婉）：令上一张牌的使用者摸两张牌 */
    liwan_liandui_targetIndex?: number
    zhoufei_liangyin_victimIndex?: number
    /** 良姻②：指定弃牌角色所属界周妃下标（用于结算后标记本回合已用） */
    zhoufei_liangyin_ownerIndex?: number
    /** 连环（界庞统）：为此牌增加目标的牌、使用者、原目标与候选 */
    pangtong_jie_lianhuan_baseTargets?: number[]
    pangtong_jie_lianhuan_cardId?: string
    pangtong_jie_lianhuan_casterIndex?: number
    pangtong_jie_lianhuan_extra?: Record<string, unknown>
    luxun_jie_lianying_discardPhase?: boolean
    luxun_jie_lianying_max?: number
    huangzhong_liegong_bonus?: boolean
    huangzhong_liegong_noDodge?: boolean
    huangzhong_liegong_targetIndex?: number
    zhurong_lierend_targetIndex?: number
    xuncai_zu_lieshi_ownerIndex?: number
    xuncai_zu_lieshi_remaining?: string[]
    /** 烈誓：发动时已点好的目标下标（首问即选目标；选完自己选项后直接令其选择） */
    xuncai_zu_lieshi_targetIndex?: number
    lvbu_liyu_triggered?: boolean
    lvbu_liyu_targetIndex?: number
    lvbu_liyu_userIndex?: number
    zhaoyun_shan_longlin_userIndex?: number
    guanping_jie_longyin_red?: boolean
    /** 龙吟（关平·SP）：当前【杀】颜色与使用者下标 */
    guanping_sp_longyin_red?: boolean
    guanping_sp_longyin_color?: 'red' | 'black' | string
    guanping_sp_longyin_userIndex?: number
    /** 双雄（颜良）：弃牌后是否跳过出牌阶段 */
    yanliang_shuangxiong_skipAction?: boolean
    sunjian_yinghun_lostHp?: number
    jiaxu_luanwu_userIndex?: number
    mandatory?: boolean
    menghuo_sp_manwang_item_remaining?: number
    menghuo_sp_manwang_step?: number
    maxCards?: number
    weiyan_qimou_maxHpLoss?: number
    /** 奇谋：已失去的体力数，濒死结算后据此续接摸牌与加成 */
    weiyan_qimou_finish_amount?: number
    maxPicks?: number
    maxTargets?: number
    sunluyu_meibu_targetIndex?: number
    liru_mieji_ownerIndex?: number
    liru_mieji_second?: boolean
    wangyi_miji_drawCount?: number
    minCards?: number
    minCount?: number
    minTargets?: number
    chengong_mingce_draw_otherIndex?: number
    chengong_mingce_fromIndex?: number
    chengong_mingce_slashTargetIndex?: number
    /** 众信（志张角）：发动者下标 / 触发牌 id 与牌名 / 本次可选选项 / 强攻后是否接着删选项 */
    zhangjiao_zhi_zhongxin_ownerIndex?: number
    zhangjiao_zhi_zhongxin_cardId?: string
    zhangjiao_zhi_zhongxin_cardName?: string
    zhangjiao_zhi_zhongxin_choices?: number[]
    zhangjiao_zhi_zhongxin_deleteAfter?: boolean
    /** 天启（志张角）：被放置手牌的角色下标 */
    zhangjiao_zhi_tianqi_targetIndex?: number
    /** 密图（SP伏皇后）：本轮的发动者 / 拼点对象 / 展示牌 / 参与者下标 */
    fuhuanghou_sp_mitu_ask_ownerIndex?: number
    fuhuanghou_sp_mitu_opponentIndex?: number
    mode?: string
    caiwenji_sp_moshi_cardId?: string
    caiwenji_sp_moshi_category?: CardCategory
    caiwenji_sp_moshi_name?: string
    caiwenji_sp_moshi_stage?: number
    caiwenji_sp_linglong_ownerIndex?: number
    caiwenji_sp_linglong_targetIndex?: number
    caiwenji_sp_linglong_cardId?: string
    fuwan_moukui_jingCard?: Card
    fuwan_moukui_jingSettleCard?: Card
    fuwan_moukui_jingTargetIndex?: number
    fuwan_moukui_penalty?: boolean
    fuwan_moukui_slashInfo?: { attackerGeneralIndex: number; attackCard: Card; requiredDodges: number; targetIndex: number; fuwan_moukui_penalty: boolean }
    fuwan_moukui_targetIndex?: number
    machao_mou_tieqi_mouyi_attackerIndex?: number
    machao_mou_tieqi_mouyi_gain?: boolean
    machao_mou_tieqi_mouyi_side?: string
    machao_mou_tieqi_mouyi_victimIndex?: number
    multi?: boolean
    sunluyu_mumu_mode?: string
    jiaxu_luanwu_nearestIndices?: number[]
    neededHp?: number
    needsNegate?: boolean
    sunchen_shi_nigu_ownerIndex?: number
    quhuang_nishou_cardId?: string
    opponentIndex?: number
    options?: PendingSkillOption[]
    otherIndex?: number
    zhonghui_paiyi_targetIndex?: number
    menghuo_panqin_count?: number
    menghuo_panqin_ownerIndex?: number
    menghuo_panqin_resume?: string
    phase?: string
    pickStep?: number
    zhangliao_tuxi_pickedIndices?: number[]
    chenqun_pindi_targetIndex?: number
    chenqun_pindi_times?: number
    xushao_pingjian_timing?: string
    xushao_jie_pingjian_visitorId?: string
    ganning_shen_poxi_targetIndex?: number
    zhangsong_qiangshi_victimIndex?: number
    caomao_qianlong_max?: number
    caomao_fensi_owner?: number
    /** 决讨（SP曹髦）：可失去的“决”数上限 */
    caomao_sp_juetao_jueMax?: number
    /** 岸然（族王沈）：这次询问来自「出牌阶段开始」还是「受到伤害后」 */
    wangchen_zu_anran_kind?: string
    /** 告变（族王沈）：本回合进入弃牌堆待使用的【杀】牌 id */
    wangchen_zu_gaobian_slashId?: string
    /** 潜流（SP伏皇后）：观看的牌与发动者下标 */
    fuhuanghou_sp_qianliu_gain_cards?: Card[]
    madai_qianxi_candidates?: number[]
    zhanghe_jie_qiaobian_moveDest?: number
    zhanghe_jie_qiaobian_moveSource?: number
    zhanghe_qiaobian_phase?: string
    zhanghe_qiaobian_draw_skipAction?: boolean
    xiahoushi_qiaoshi_partnerIndex?: number
    xunyou_qice_targetIndices?: number[]
    /** 奇策：AI 在发动时预先选好的普通锦囊（缺省由面板/AI 兜底为 duel） */
    xunyou_qice_trick?: string
    /** 奇策（族荀攸）：本次作为奇策代价弃置的全部实体手牌 id（供蹈节回收） */
    xunyou_qice_costIds?: string[]
    /** 偕举（文钦）：依次视为使用【杀】的角色队列、当前位置与技能拥有者下标 */
    wenqin_xieju_users?: number[]
    wenqin_xieju_pos?: number
    wenqin_xieju_owner_index?: number
    quhuang_qiejian_targetIndex?: number
    hetaihou_qiluan_count?: number
    xiahoudun_qingjian_cardId?: string
    xiahoudun_qingjian_targetIndex?: number
    /** 清俭（谋夏侯惇）：被弃的单张牌与弃牌角色下标 */
    xiahoudun_mou_qingjian_cardId?: string
    xiahoudun_mou_qingjian_discarderIndex?: number
    caoxiu_jie_qingxi_amount?: number
    caoxiu_jie_qingxi_attackerIndex?: number
    caoxiu_jie_qingxi_cardId?: string
    caoxiu_jie_qingxi_count?: number
    caoxiu_jie_qingxi_dropWeapon?: boolean
    caoxiu_jie_qingxi_hasWeapon?: boolean
    caoxiu_jie_qingxi_jieAttackerIndex?: number
    caoxiu_jie_qingxi_jieTargetIndex?: number
    caoxiu_jie_qingxi_pos?: number
    caoxiu_jie_qingxi_resumeOpts?: DamageOpts
    caoxiu_jie_qingxi_targetIndices?: number[]
    caocao_jie_qingzheng_suit?: CardSuit
    /** 兴作（阮瑀）：观看的牌堆底三张（换牌选择面板的候选） */
    ruanyu_xingzuo_viewedIds?: string[]
    /** 妙弦②（阮瑀）：被当作锦囊使用的最后一张黑牌的颜色与点数，及选定的目标锦囊 */
    ruanyu_miaoxian_suit?: CardSuit
    ruanyu_miaoxian_value?: number
    ruanyu_miaoxian_trick?: string
    ruanyu_miaoxian_stage?: string
    ruanyu_miaoxian_holder?: number
    caocao_jie_qingzheng_targetIndex?: number
    wanglun_zu_qiuxin_ownerIndex?: number
    wanglun_zu_qiuxin_reward_targetIndex?: number
    wangji_qizhi_candidates?: number[]
    /** 奇制（界王基）：可选的“非目标角色”候选 */
    wangji_qizhi_jieCandidates?: number[]
    /** 奇制（界王基）：本次选定的搭档 / 发起者下标 */
    wangji_jie_qizhi_partner?: number
    wangji_jie_qizhi_owner?: number
    /** 进趋（界王基）：可选目标与伤害牌数 */
    wangji_jinqu_candidates?: number[]
    wangji_jie_jinqu_count?: number
    wangji_jinqu_qizhiTarget?: number
    wangji_qizhi_userIndex?: number
    zhonghui_quanji_ownerIndex?: number
    wenyang_quedi_both?: boolean
    wenyang_quedi_cardId?: string
    wenyang_quedi_targetIndex?: number
    xunyu_quhu_opponentIndex?: number
    /** 矜谨（SP秦朗）：令谁弃牌、可弃几张、弃完谁摸牌 */
    qinlang_sp_jinjin_sourceIndex?: number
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
    caoshuang_tuogu_victimIndex?: number
    yanghuiyu_quanfeng_death_victimIndex?: number
    wangyi_miji_receiverIndex?: number
    remaining?: number
    remainingAskers?: number[]
    /** 本次濒死里封锁【桃】（并压制非锁定技）的角色座位；-1 / 缺省表示没有完杀生效 */
    wanshaOwnerIndex?: number
    /** 神司马懿·极略·完杀：这次用【桃】已经问过是否取消，续跑时别重复弹窗 */
    simayiWanshaCheckedKey?: string
    /** 神司马懿·极略·完杀：正被问是否取消的那次用【桃】（含“视为使用”） */
    wanshaUseKey?: string
    wanshaResumeAction?: string
    wanshaResumeCardId?: string
    wanshaResumeCardIds?: string[]
    wanshaRealCard?: boolean
    /** 虚拟【桃】没有牌 id 时给这次发动一个稳定序号（续跑时仍用同一个键） */
    wanshaSkillSeq?: number
    wanshaUserIndex?: number
    wanshaDyingIndex?: number
    jiaxu_luanwu_remainingIndices?: number[]
    remainingPicks?: number
    liubei_jie_rende_slash_nature?: string
    caochong_renxin_targetIndex?: number
    /** 仁心（SP曹冲）：濒死角色的下标（与界曹冲分开记，回复口径不同） */
    caochong_shu_renxin_targetIndex?: number
    /** 称象（SP曹冲）：这次要算出的点数（版面上给玩家提示用） */
    caochong_shu_chengxiang_value?: number
    /** 称象（SP曹冲）：逐张要牌时这一步要求的点数 */
    caochong_shu_chengxiang_pick_value?: number
    /** 自守（刘表）：触发它的那张牌的花色 / 点数（按它在牌堆里找同花色点数的牌） */
    liubiao_zishou_suit?: CardSuit
    liubiao_zishou_value?: number
    /** 宗室（刘表）：这次重铸发生在判定阶段还是弃牌阶段 */
    liubiao_zongshi_phase?: 'judge' | 'discard'
    requiredAttacks?: number
    requiredDodges?: number
    xunchen_zu_sankuang_cardId?: string
    xunchen_zu_sankuang_min?: number
    xunchen_zu_sankuang_ownerIndex?: number
    xunchen_zu_sankuang_preHandCount?: number
    xunchen_zu_sankuang_targetIndex?: number
    xunchen_zu_sankuang_givenCardCount?: number
    xuncan_zu_shangshen_ownerIndex?: number
    xuncan_zu_shangshen_targetIndex?: number
    zhangchunhua_shangshi_target?: number
    /** 伤逝由弃牌阶段触发：结算后续接弃牌阶段的收尾流程 */
    zhangchunhua_shangshi_discardPhase?: boolean
    /** 失去手牌/已损失体力变化后延后到伤逝结算完再执行的摸牌（张数 / 方式 / 日志） */
    zhangchunhua_shangshi_draw_count?: number
    zhangchunhua_shangshi_draw_mode?: 'general' | 'raw'
    zhangchunhua_shangshi_draw_log?: string
    zhangchunhua_shangshi_draw_cause?: 'card'
    /** 延后摸牌完成后的内存收尾回调序号（shangshi-timing.ts 内部使用） */
    zhangchunhua_shangshi_draw_after?: number
    jiangqin_shangyi_cards?: Card[]
    jiangqin_shangyi_targetIndex?: number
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
    /** 设伏打断乱武 / 借刀杀人后的续接描述（见 ShefuResumeContext） */
    shefuResume?: ShefuResumeContext
    /** 设伏续接时的结果：true = 牌已被无效 */
    shefuNegated?: boolean
    /** 铁索连环：属性伤害传导，排在濒死结算之后由 autoExecute 续接 */
    chainTargetIndices?: number[]
    chainAmount?: number
    chainCardId?: string
    chainNature?: 'fire' | 'thunder'
    chainAttackerIndex?: number
    hanhaoshihuan_shenduan_cardId?: string
    jiangwan_jing_shengxi_count?: number
    jiangwan_jing_shengxi_targetIndex?: number
    xiahouyuan_shensu_remaining?: number
    /** 拼点：initiator = 发起方选牌、opponent = 对手选牌；供界面与检查识别阶段 */
    pindianStage?: string
    /** 神速：1 = ①跳过判定和摸牌、2 = ②弃装备跳过出牌阶段；界神速多项选择不写（靠 xiahouyuan_shensu_remaining 计数） */
    xiahouyuan_shensu_phase?: number
    dongyun_sheyan_baseTargets?: number[]
    dongyun_sheyan_cardId?: string
    dongyun_sheyan_cardName?: CardName
    dongyun_sheyan_casterIndex?: number
    dongyun_sheyan_defer?: boolean
    dongyun_sheyan_extra?: Record<string, unknown>
    dongyun_sheyan_extraTarget?: number
    dongyun_sheyan_ownerIndex?: number
    xuyou_shicai_cardId?: string
    guotu_jie_shifei_tried?: boolean
    luyusheng_zu_shixi_suit?: string
    /** 拾昔：本次视为使用的记录牌名与借刀第一目标下标 */
    luyusheng_zu_shixi_name?: string
    luyusheng_zu_shixi_holder?: number
    jiangwan_jing_shoucheng_targetIndex?: number
    shownCard?: Card
    /** 输粮①（李丰）：被其改为获得“粮”的摸牌者下标 */
    lifeng_shuliang_drawTarget?: number
    lifeng_shuliang_targetIndex?: number
    /** 说盟（孙乾）：本次询问来自哪个阶段结束的检查点，结算完按此续接 */
    sunqian_shuomeng_resume?: string
    /** 说盟（孙乾）：续接时需要带回的“跳过出牌 / 跳过摸牌”标记 */
    sunqian_shuomeng_skipAction?: boolean
    sunqian_shuomeng_skipDraw?: boolean
    /** 偏宠（闪郭照）：本次询问来自哪个阶段结束的检查点，结算完按此续接 */
    guozhao_shan_pianchong_resume?: string
    guozhao_shan_pianchong_skipAction?: boolean
    guozhao_shan_pianchong_skipDraw?: boolean
    /** 尊位（闪郭照）：已选中的其他角色下标 */
    guozhao_shan_zunwei_target?: number
    /** 称贤（闪甄姬）：选中的手牌 id / 当作的锦囊名与花色点数 */
    zhenji_shan_chengxian_cardId?: string
    zhenji_shan_chengxian_name?: TrickCardName
    zhenji_shan_chengxian_suit?: CardSuit
    zhenji_shan_chengxian_value?: number
    /** 辟奇（闪邓艾）：顺手牵羊的原目标，以及以此法打出【闪】的角色 */
    dengai_shan_piqi_target?: number
    dengai_shan_piqi_extra?: number[]
    /** 乘流（闪王濬）：当前结算的目标座位 */
    wangjun_shan_chengliu_target?: number
    /** 济乡（闪甄姬）：需要代打的基本牌名，以及被帮助角色的座位 */
    zhenji_shan_jixiang_needed?: string
    zhenji_shan_jixiang_target?: number
    /** 济乡：被帮助角色原本的「放弃」意图（甄姬不发动时原样重放） */
    zhenji_shan_jixiang_pass?: Record<string, unknown>
    zhenji_shan_jixiang_pass_playerId?: string
    /** 说盟（孙乾）：检查点阶段键与统计到的失去牌数（日志 / 界面用） */
    caocao_jie_shuzhi_start?: boolean
    /** 镇军（界于禁）：所选目标座位 / 其中非装备牌数 */
    yujin_jie_zhenjun_target?: number
    yujin_jie_zhenjun_nonEquip?: number
    yujin_jie_zhenjun_phase?: 'prepare' | 'end'
    yujin_jie_zhenjun_x?: number
    /** 溃诛（界孙亮）：本次可摸牌 / 可造成伤害的数量 */
    sunliang_jie_kuizhu_count?: number
    /** 掣政②（界孙亮）：被弃置一张牌的受伤角色座位 */
    sunliang_jie_chezheng_target?: number
    /** 去疾（司马朗）：本次可令其回复体力的角色数上限 */
    simalang_quji_x?: number
    /** 备诛（孙峻）：须执行「弃置X张牌」的角色座位 / 张数 */
    sunjun_beizhu_discardee?: number
    sunjun_beizhu_count?: number
    /** 备诛：本回合选项排列（0=受到伤害 / 1=弃置牌 / 2=摸牌 的次序） */
    sunjun_beizhu_plan?: number[]
    /** 嬉战（花鬘）：本回合开始的其他角色座位 */
    huaman_xizhan_target?: number
    /** 象阵（花鬘）：待结算的【南蛮入侵】牌 id / 伤害来源座位（autoExecute 靠它结算） */
    huaman_xiangzhen_cardId?: string
    huaman_xiangzhen_sourceIndex?: number
    /** 剿狄（谋公孙瓒）：本次【杀】的指定目标座位 */
    gongsunzan_mou_jiaodi_target?: number
    /** 剿狄（谋公孙瓒）：追加目标时被挂起的【杀】牌 id / 原目标座位 / 透传的用牌 extra */
    gongsunzan_mou_jiaodi_cardId?: string
    gongsunzan_mou_jiaodi_baseTargets?: number[]
    gongsunzan_mou_jiaodi_extra?: { [x: string]: unknown; } | Record<string, unknown>
    /** 保京（谋公孙瓒）：被调整攻击范围的角色座位 */
    gongsunzan_mou_baojing_target?: number
    skillId?: string
    skillName?: string
    skipAction?: boolean
    skipDraw?: boolean
    slashSourceIndex?: number
    slashTargetIndex?: number
    sourceCardId?: string
    sourceGeneralIndex?: number
    stage?: string
    dengzhi_sujian_cardId?: string
    dengzhi_sujian_target_count?: number
    dengzhi_sujian_eligibleIds?: string[]
    dengzhi_sujian_remaining?: string[]
    dengzhi_sujian_targetIndex?: number
    lusu_jing_tamo_partnerIndex?: number
    lusu_jing_tamo_stage?: number
    /** 挟征（司马昭）：依次置顶手牌的发起者座位、剩余待选角色与已置顶张数 */
    simazhao_xiezheng_ownerIdx?: number
    simazhao_xiezheng_remaining?: number[]
    simazhao_xiezheng_placed?: number
    targetCandidates?: number[]
    targetIndex?: number
    targetIndices?: number[]
    targetSelectOnActivate?: boolean
    /** 响应类询问（乱武出杀）：允许在确认前先点选目标 */
    targetSelectOnRespond?: boolean
    /** 选项型询问：每个选项各自要求的选牌张数（没列出的选项不要求选牌） */
    optionCardCounts?: Record<string, number>
    /** 选项型询问：每个选项各自的合法目标（没列出的选项不要求目标） */
    optionTargetCandidates?: Record<string, number[]>
    /** 选项型询问：哪些选项允许一次预选多名目标 */
    optionTargetMulti?: Record<string, boolean>
    /** 选项型询问：目标手牌数之和的约束（如党伐需等于 X） */
    optionTargetSum?: Record<string, number>
    tianduCardId?: string
    jiangwei_tiaoxin_canSlash?: boolean
    jiangwei_tiaoxin_userIndex?: number
    machao_tieqi_targetIndex?: number
    /** 谋马超铁骑：双黑时由发动者挑牌，被挑牌的目标下标（询问发给发动者本人） */
    machao_mou_tieqi_victimIndex?: number
    /** 界马超铁骑：判定结果花色（目标须弃同花色牌才能出闪） */
    machao_jie_tieqi_keep_suit?: CardSuit
    lujing_zu_tanfeng_missOwner?: number
    zhangfei_tishen_recoverCount?: number
    /** 暴喝（SP张飞）：出牌阶段结束者下标、可攻击目标与续接出牌阶段结束的角色下标 */
    zhangfei_sp_baohe_actor?: number
    zhangfei_sp_baohe_targets?: number[]
    zhangfei_sp_baohe_resumeActor?: number
    /** 闺忌（星孙尚香）：再次交换时出牌阶段结束者下标 */
    sunshangxiang_xing_guiji_actor?: number
    toIndex?: number
    toJudgeCardIds?: string[]
    trickCardName?: CardName
    trickTargetName?: string
    trickType?: string
    /** 拆/顺选牌时只允许选目标手牌（手牌不公开，随机抽一张） */
    onlyHand?: boolean
    /**
     * 拆/顺选牌时只允许选目标的手牌或装备区。
     * 判定区的牌不属于该角色，凡是文本写「弃置/获得其一张牌」（而非「区域内」「场上一张牌」）的技能都要置 true。
     */
    noJudge?: boolean
    liuyan_tuyi_count?: number
    /** 屯田在弃牌阶段里触发：结算完要把弃牌阶段收尾，否则会停在「还需弃 0 张」 */
    dengai_tuntian_discardPhase?: boolean
    zhangliao_tuxi_cap?: number
    zhangliao_tuxi_skipAll?: boolean
    unavoidable?: boolean
    userIndex?: number
    victimIndex?: number
    virtual?: boolean
    liufeng_xiansi_ownerIndex?: number
    zhangsong_xiantu_giveCount?: number
    zhangsong_xiantu_giveToIndex?: number
    zhangsong_xiantu_targetIndex?: number
    caifuren_xianzhou_chooserIndex?: number
    caifuren_xianzhou_count?: number
    caifuren_xianzhou_userIndex?: number
    /** 行殇（界曹丕）：阵亡者区域牌 id（阵亡流程会先把牌推进弃牌堆，结算时按 id 找回） */
    caopi_jie_xingshang_cardIds?: string[]
    /** 行殇：阵亡者的下标 */
    caopi_jie_xingshang_targetIndex?: number
    yuejin_xiaoguo_apply_sourceIndex?: number
    yuejin_xiaoguo_targetIndex?: number
    /** 界乐进【骁果】：准备阶段弃牌，目标弃装备时不摸牌 */
    multiSelect?: boolean
    areaPickTargetIndex?: number
    areaPickAction?: string
    areaPickAllowDecline?: boolean
    weiguan_zhongyun_owner?: number
    zhugedan_cuibing_remaining?: number[]
    zhugedan_cuibing_left?: number
    yuejin_xiaoguo_areaPick?: boolean
    /** 张虎乐綝【骁果】：只能弃置基本牌（确认时按此重算候选，避免快照过期） */
    yuejin_xiaoguo_basicOnly?: boolean
    kanze_xiashu_ownerIndex?: number
    kanze_xiashu_gain_shownIds?: string[]
    kanze_xiashu_targetIndex?: number
    yujin_mou_xiayuan_armor?: number
    yujin_mou_xiayuan_targetIndex?: number
    zhonghui_zu_xieshu_drawCount?: number
    zhonghui_zu_xieshu_discardCount?: number
    xijueCost?: boolean
    qiaozhou_xingbu_mode?: string
    sunxiu_xingxue_ownerIndex?: number
    sunxiu_xingxue_picks?: number[]
    sunxiu_xingxue_pos?: number
    dengzhi_xiuhao_amount?: number
    dengzhi_xiuhao_attackerIndex?: number
    dengzhi_xiuhao_cardId?: string
    dengzhi_xiuhao_opts?: DamageOpts
    dengzhi_xiuhao_ownerIndex?: number
    dengzhi_xiuhao_targetIndex?: number
    lingtong_xuanfeng_candidates?: number[]
    lingtong_xuanfeng_discardPhase?: boolean
    lingtong_xuanfeng_remaining?: number
    fazheng_jie_xuanhuo_resumeIndex?: number
    fazheng_jie_xuanhuo_receiverIndex?: number
    fazheng_jie_xuanhuo_skipAction?: boolean
    fazheng_jie_xuanhuo_stage?: string
    fazheng_jie_xuanhuo_slashTargetIndex?: number
    fazheng_jie_xuanhuo_userIndex?: number
    fuhuanghou_xuanqiu_cardCategory?: CardCategory
    fuhuanghou_xuanqiu_cardId?: string
    fuhuanghou_xuanqiu_cardName?: CardName
    fuhuanghou_xuanqiu_casterIndex?: number
    fuhuanghou_xuanqiu_resumeCtx?: PendingContext
    fuhuanghou_xuanqiu_extraTarget?: number
    fuhuanghou_xuanqiu_ownerIndex?: number
    fuhuanghou_xuanqiu_targetIndices?: number[]
    fuhuanghou_xuanqiu_userIndex?: number
    xushu_jianyan_cardId?: string
    feiyi_yanru_drawAfter?: boolean
    feiyi_yanru_min?: number
    sunxiu_yanzhu_ownerIndex?: number
    quancong_yaoming_targetIndex?: number
    sunshao_yidian_baseTargets?: number[]
    sunshao_yidian_cardId?: string
    sunshao_yidian_cardName?: CardName
    sunshao_yidian_extra?: { [x: string]: unknown; } | Record<string, unknown>
    guojia_yiji_cardIds?: string[]
    /** 遗计（界郭嘉）：摸完牌后可交出任一手牌，不限于刚摸的两张 */
    guojia_yiji_anyHand?: boolean
    guanyu_jie_yijue_healIndex?: number
    baoxin_yimou_fromIndex?: number
    baoxin_yimou_targetIndex?: number
    baoxin_yimou_toIndex?: number
    zumao_yinbing_max?: number
    /** 应援（马良）：待交给其他角色的牌 id */
    maliang_yingyuan_cardId?: string
    wuxian_zu_yirong_limit?: number
    hanhaoshihuan_yonglue_ownerIndex?: number
    hanhaoshihuan_yonglue_targetIndex?: number
    /** 御策（满宠）：阶段（owner=满宠决定是否发动 / target=伤害来源二选一）、发动者与伤害来源下标、伤害牌类别 */
    manchong_yuce_category?: CardCategory
    manchong_yuce_ownerIndex?: number
    manchong_yuce_attackerIndex?: number
    manchong_yuce_stage?: string
    zhanjueUserIndex?: number
    zhaoyun_shan_zhendan_drawCount?: number
    hetaihou_zhendu_targetIndex?: number
    haozhao_zhengu_ownerIndex?: number
    haozhao_zhengu_targetIndex?: number
    wangyi_zhenlie_aoe?: { responseType: ResponseType; sourceIndex: number; cardId: string; cardName: string; }
    wangyi_zhenlie_effect?: DeferredTrickEffect
    wangyi_jie_zhenlie_choice_sourceIndex?: number
    masu_zhiman_amount?: number
    masu_zhiman_cardId?: string
    masu_zhiman_resumeOpts?: DamageOpts
    masu_zhiman_targetIndex?: number
    qiaozhou_zhiming_timing?: string
    xunyou_jie_zhiyu_allSame?: boolean
    xunyou_zhiyu_ownerIndex?: number
    zhoucang_zhongyong_allCards?: boolean
    zhoucang_zhongyong_noRange?: boolean
    zhoucang_zhongyong_damagePlus?: boolean
    zhoucang_jie_zhongyong_trickCardId?: string
    zhanghe_sp_zhouxuan_max?: number
    zhanghe_sp_zhouxuan_resume?: boolean
    qinmi_zhuandui_duiAttackerIndex?: number
    qinmi_zhuandui_duiTargetIndex?: number
    xushu_zhuhai_targetIndex?: number
    xushu_zhuhai_choice?: 'slash' | 'dismantle'
    machao_shan_zhuiming_cardId?: string
    machao_shan_zhuiming_color?: string
    machao_shan_zhuiming_ownerIndex?: number
    machao_shan_zhuiming_targetIndex?: number
    zhuqueTargetIndex?: number
    lukang_zhuwei_cardId?: string
    mizhu_ziyuan_targetIndex?: number
    zhugezhan_zuilun_gainCount?: number
    zhugezhan_zuilun_met?: string[]
    zumao_juedi_candidates?: number[]
    cuiyan_zundi_moveSource?: number
    cuiyan_zundi_moveDest?: number
    /** 善刀（田畴）：尚未取牌的已选目标下标（按座次，队首为当前目标） */
    tianchou_shandao_pick_picks?: number[]
    tianchou_shandao_pick_queue?: number[]
    /** 善刀（田畴）：已经取下、等待统一置于牌堆顶的牌（按取牌顺序） */
    tianchou_shandao_pick_stolen?: Card[]
    /** 巧变（张郃）：已选定、等待移动的具体牌 id */
    /** 营图（陈珪）：获得牌的角色下标 / 接收牌的角色下标 */
    chengui_yingtu_gainerIndex?: number
    chengui_yingtu_recipientIndex?: number
    /** 佐军（谋沮授）：本次摸到的牌 / 尚未尝试使用的牌 */
    jushou_mou_zuojun_drawnIds?: string[]
    jushou_mou_zuojun_useIds?: string[]
    /** 离叛（SP许攸）：许攸下标 / 待响应角色下标 */
    xuyou_sp_lipan_backfire_index?: number
    xuyou_sp_lipan_candidates?: number[]
    /** 暮往（谋沮授）：弃牌的角色下标 */
    /** 刺【杀】：攻击者下标 / 闪避成功后的悬壶续接 */
    stab_discard_attackerIndex?: number
    /** 亢锐（SP张翼）：本回合首次受伤的角色下标 */
    zhangyi_sp_kangrui_targetIndex?: number
    /** 暮锐（张翼）：本次询问的时机（1 每轮开始 / 2 死亡回合结束 / 3 回合开始）与待使用牌 */
    zhangyi_murui_slot?: number
    zhangyi_murui_cardId?: string
    /** 鏖刃（张翼）：待收回的实体基本牌 id */
    zhangyi_aoren_cardId?: string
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
    zhangliao_mou_dengfeng_mode?: string
    /** 登锋（谋张辽）：选定的角色下标 */
    zhangliao_mou_dengfeng_targetIndex?: number
    /** 登锋（谋张辽）：本次选项为背水，选牌后还要执行选项2并失去1点体力 */
    zhangliao_mou_dengfeng_beishui?: boolean
    /** 穷途（闪张郃）：被响应的牌 id */
    /** 先著（闪张郃）：使用的弃置牌 id */
    zhanghe_shan_xianzhu_use_cardId?: string
    /** 选备（杨艳）：被指定出杀的角色下标 / 视为【杀】的牌 id */
    yangyan_xuanbei_targetIndex?: number
    /** 博览（钟琰）：当前回合角色下标 / 随机技能三选一 */
    zhongyan_bolan_turnIndex?: number
    zhongyan_bolan_candidates?: string[]
    /** 畜鸣（成济）：债务来源角色下标 / 造成伤害的牌 id */
    chengji_chuming_end_sourceIndex?: number
    chengji_chuming_end_cardId?: string
    /** 薪传（谋戏志才）：发起者下标 / 当前执行者下标 / 当前阶段 / 已完成步数 / 当前X */
    xizhicai_mou_xinchuan_done?: number
    xizhicai_mou_xinchuan_drawCount?: number
    /** 十计（周不疑）：周不疑下标 / 结束回合的角色下标 / 声明的牌名 */
    zhoubuyi_shiji_endingIndex?: number
    zhoubuyi_shiji_name?: string
    /** 四论（周不疑）：是否准备阶段触发 / 剩余次数 / 当前选的牌 id */
    zhoubuyi_silun_prep?: boolean
    zhoubuyi_silun_remaining?: number
    zhoubuyi_silun_cardId?: string
    /** 四论：当前牌是否可置入装备区 / 判定区 */
    zhoubuyi_silun_fieldEquip?: boolean
    zhoubuyi_silun_fieldDelay?: boolean
    /** 金烬（谋戏志才）：声明的锦囊牌名 */
    xizhicai_mou_jinjin_name?: string
    /** 金烬 / 十计：视为牌的花色与点数 */
    xizhicai_mou_jinjin_suit?: CardSuit
    xizhicai_mou_jinjin_value?: number
    zhoubuyi_shiji_suit?: CardSuit
    zhoubuyi_shiji_value?: number
    /** 借刀杀人：已选定的持刀角色下标 */
    jinjinHolderIndex?: number
    zhoubuyi_shiji_holderIndex?: number
    /** 金烬 / 十计：被声明的虚拟锦囊是否禁止指定自己 */
    virtualTrickNoSelf?: boolean
    /** 雄进②：令其摸牌的角色下标 */
    dongzhuo_xing_xiongjin_drawTargetIndex?: number
    /** 暴袭（星董卓）：本次发动的是①决斗还是②杀 */
    dongzhuo_xing_baoxi_mode?: 'duel' | 'slash'
    /** 暴袭：选牌阶段的牌 id */
    dongzhuo_xing_baoxi_cardId?: string
    /** 横征（界董卓）：本轮要取牌的角色下标 */
    dongzhuo_hengzheng_targetIndex?: number
    /** 横征：还没问到的角色下标（选完一个自动接下一个） */
    dongzhuo_hengzheng_remaining?: number[]
    /** 横征：摸牌阶段的「跳过出牌」标记，收尾时要原样传给 finishDrawPhaseTail */
    dongzhuo_hengzheng_skipAction?: boolean
    /** 金烬：技能拥有者下标（归还阶段） */
    jinjinOwnerIndex?: number
    /** 善断（周处）：本次可选数值快照 */
    zhouchu_shanduan_choices?: number[]
    /** 义烈（周处）：本次转化的两张手牌 id */
    zhouchu_yilie_cardIds?: string[]
    /** 义烈：主动使用时预选的目标下标 */
    zhouchu_yilie_targetIndices?: number[]
    /** 怀远（羊祜）：获得加值的角色下标 */
    yanghu_huaiyuan_option_targetIndex?: number
    /** 崇信（羊祜）：发起重铸的角色下标 */
    /** 落英（界曹植）：本次可获得的判定/弃置牌 id */
    caozhi_jie_luoying_cardIds?: string[]
    /** 酒诗（界曹植）：受到此伤害时是否背面朝上（濒死被救回后补开受伤结算用） */
    damageFlippedAt?: boolean
    /** 死谏（势田丰）：此时没有角色处于濒死状态，可以“背水” */
    tianfeng_shi_sijian_canBeishui?: boolean
    /** 三陈（杜预）：发动者下标（弃牌结算后判断是否增加次数上限） */
    duyu_sanchen_ownerIndex?: number
    /** 贤膺（秦朗）：发动者下标 / 待弃置的牌 id / 本轮以此法弃置的牌数 */
    qinlang_xianying_discardCounts?: number[]
    qinlang_xianying_endCardId?: string
    qinlang_xianying_holderIndex?: number
    /** 明访（谋蒋干）：发动者、目标与展示的牌 id */
    jianggan_mou_mingfang_ownerIndex?: number
    /** 急辩（谋蒋干）：本次拼点摸牌数与发动者下标 */
    jianggan_mou_jibian_side?: 'initiator' | 'opponent'
    /** 伪诚（蒋干）：发动者下标 */
    caoren_weikui_targetIndex?: number
    /** 苦肉（界黄盖）：交给牌的目标下标 */
    huanggai_jie_kurou_targetIndex?: number
    /** 弼政（孙邵）：获得弃牌堆牌的目标下标 */
    sunshao_bizheng_targetIndex?: number
    /** 盗书（蒋干）：发动者、选择的花色与目标 */
    jianggan_daoshu_target_suit?: CardSuit
    jianggan_daoshu_targetIndex?: number
    jianggan_daoshu_cardSuit?: CardSuit
    jianggan_daoshu_phaseKey?: string
    jianggan_daoshu_candidates?: number[]
    /** 抚宁（赵俨-竞）：发动者下标与本次弃牌数 */
    zhaoyan_sp_funing_discardCount?: number
    /** 秉纪（赵俨-竞）：发动者、花色与视为使用的牌名 */
    zhaoyan_sp_bingji_suit?: CardSuit
    zhaoyan_sp_bingji_asCard?: 'peach' | 'slash'
    /** 秉纪：可选目标按「桃 / 杀」分开列，供界面在选项上判断目标是否走通 */
    zhaoyan_sp_bingji_peachTargets?: number[]
    zhaoyan_sp_bingji_slashTargets?: number[]
    /** 绝烈（闪孙坚）：触发的那张【杀】、至多弃几张、被令弃牌的目标 */
    sunjian_shan_juelie_cardId?: string
    sunjian_shan_juelie_max?: number
    sunjian_shan_juelie_targetIndices?: number[]
    /** 制衡（SP孙权）：「弃至」这一项要弃几张，界面据此放开手牌多选 */
    sunquan_sp_zhiheng_discardCount?: number
    /** 制衡（SP孙权）：点选弃牌阶段本次需弃几张 */
    sunquan_sp_zhiheng_pickCount?: number
    /** 克己（SP吕蒙）：点选弃牌阶段本次需弃几张 */
    lvmeng_sp_keji_pickCount?: number
    /** 牙镰（谋祝融）：本回合弃牌堆中【杀】数量（至少 1），用于选项说明 */
    zhurong_mou_yalian_x?: number
    /** 荡异（司马昭）：伤害前确认的发动者/目标/伤害值/伤害牌与恢复结算参数 */
    simazhao_dangyi_attackerIndex?: number
    simazhao_dangyi_targetIndex?: number
    simazhao_dangyi_amount?: number
    simazhao_dangyi_cardId?: string
    simazhao_dangyi_opts?: DamageOpts
    /** 问计（刘琦）：发起者下标 */
    liuqi_wenji_owner?: number
    /** 以逸待劳（EX）：发起者下标、待结算目标清单、当前目标位置 */
    ex_yiyi_dailao_owner?: number
    ex_yiyi_dailao_targets?: number[]
    ex_yiyi_dailao_pos?: number
    /** 普济（华佗·界）：发动者下标 */
    huatuo_jie_puji_ownerIndex?: number
    /** 廖化·当先：本回合执行的阶段顺序 */
    liaohua_dangxian_order?: TurnPlanPhase[]
    /** 廖化·伏枥：交接阶段、伏枥发动者、双方下标 */
    liaohua_fuxi_phase?: 'prep' | 'end'
    liaohua_fuxi_owner?: number
    liaohua_fuxi_duel_src?: number
    liaohua_fuxi_duel_tgt?: number
    /** 伺攻（枣祗）：翻倍技能数值的发动者下标 */
    huojun_sigong_double_ownerIndex?: number
    /** 长驱（SP徐晃）：被观看手牌的角色下标与选中的牌 */
    xuhuang_sp_changqu_ownerIndex?: number
    xuhuang_sp_changqu_cardId?: string
    /** 凶算（李傕郭汜）：可使用的【杀】 */
    lijue_guosi_xiongsuan_cardId?: string
    /** 将驰（曹彰）：第一名角色下标与可使用的【杀】 */
    caozhang_jiangchi_firstIndex?: number
    caozhang_jiangchi_slashCardId?: string
    /** 勤国（吕岱）：本次选择的原项 */
    lvdai_qinguo_changed?: 'hp' | 'hand' | 'range' | 'quota'
    /** 趫猛（SP公孙瓒）：发动者下标与触发的牌 */
    gongsunzan_sp_qiaomeng_ownerIndex?: number
    gongsunzan_sp_qiaomeng_cardId?: string
    /** 驰阵（诸葛尚）：发动者下标与本次转化方式 / 牌名 */
    zhugeshan_chizhen_ownerIndex?: number
    zhugeshan_chizhen_usedMode?: string
    zhugeshan_chizhen_usedName?: string
    /** 识变（吴懿）：复制使用的牌与目标下标 */
    wuyi_shibian_cardId?: string
    wuyi_shibian_targetIndices?: number[]
    /** 竭战（界赵云）：发动者下标 */
    zhaoyun_jie_jiezhan_activeIndex?: number
    /** 义绝（界关羽）：发动者下标 */
    guanyu_jie_yijue_ownerIndex?: number
    /** 铁骑（谋马超）：发动者下标 */
    machao_mou_tieqi_ownerIndex?: number
    /** 铸币（刘巴）：待确认置顶的【无中生有】牌 id */
    liuba_zhubi_cardId?: string
    /** 捐往（张嶷）：输家的拼点牌与赢家下标 */
    zhangni_juanwang_loserCardId?: string
    zhangni_juanwang_winnerIndex?: number
    /** 捐往：没赢的是张嶷时，付完代价要继续拼点的对手下标（-1 表示流程结束） */
    zhangni_juanwang_repeatOpponentIndex?: number
    /** 辩眉（马伦）：赢后选项要还牌的角色下标与拼点牌 id */
    malun_bianmei_opponentIndex?: number
    malun_bianmei_opponentCardId?: string
    /** 踏浪（王濬）：跳过出牌阶段标记与交换轮次 */
    wangjun_talang_skipAction?: boolean
    wangjun_talang_rounds?: number
    /** 乘流（王濬）：被交换减少手牌的角色的下标与交换轮次 */
    wangjun_chengliu_lostIndices?: number[]
    wangjun_chengliu_rounds?: number
    /** 同协（赵俨）：发动者、目标与本次【杀】牌 id */
    zhaoyan_tongxie_damage_targetIndex?: number
    zhaoyan_tongxie_damage_cardId?: string
    /** 同协：后续【杀】不再触发同协 */
    /** 同协①：待询问的“协”角色与当前位置 */
    zhaoyan_tongxie_candidates?: number[]
    zhaoyan_tongxie_candidatePos?: number
    /** 同协②：伤害来源、伤害值与恢复结算参数 */
    zhaoyan_tongxie_damage_attackerIndex?: number
    zhaoyan_tongxie_damage_amount?: number
    zhaoyan_tongxie_damage_opts?: DamageOpts
    /** 嚣翻（彭羕）：发动者、观看的牌 id、X 与所选牌 id */
    pengyang_xiaofan_cardIds?: string[]
    pengyang_xiaofan_lostCategoryCount?: number
    pengyang_xiaofan_pickedId?: string
    /** 嚣翻：借刀杀人结算时持有武器的角色下标 */
    pengyang_xiaofan_holderIndex?: number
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
    xizheng_wenkan_ownerIndex?: number
    xizheng_wenkan_queue?: number[]
    xizheng_wenkan_done?: number
    /** 夺荆（谋吕蒙）：目标下标与本次【杀】牌 id */
    /** 领戍（谋淳于琼）：所选非基本牌 id 与目标下标 */
    chunyuqiong_mou_lingshu_cardId?: string
    chunyuqiong_mou_lingshu_targetIndices?: number[]
    /** 动虚（族陈泰）：被抵消【杀】的目标下标 */
    chentai_zu_dongxu_pierceTarget?: number
    chentai_zu_dongxu_yang?: boolean
    chentai_zu_dongxu_fenjian?: boolean
    /** 安国（界朱治）：发动者、目标、当前项、已获得牌数与此项要使用的【杀】 */
    zhuzhi_anguo_ownerIndex?: number
    zhuzhi_anguo_targetIndex?: number
    zhuzhi_anguo_step?: number
    zhuzhi_anguo_gained?: number
    zhuzhi_anguo_slashCardId?: string
    /** 威风（星张辽）：当前为阳/阴，以及本次可用目标 */
    zhangliao_xing_weifeng_yang?: boolean
    zhangliao_xing_weifeng_targets?: number[]
    /** 威风·阴：本次选牌要获得牌的角色下标 */
    zhangliao_xing_weifeng_gain_target?: number
    /** 审时（蒯良蒯越）：本次为阳面 */
    kuailiang_shenshi_yang?: boolean
    /** 知略（星张郃）：视为【杀】的目标选择；移动牌的来源与牌 id */
    zhanghe_xing_zhilue_slash?: boolean
    zhanghe_xing_zhilue_cardOwners?: Record<string, number>
    zhanghe_xing_zhilue_moveCardId?: string
    zhanghe_xing_zhilue_moveSource?: number
    /** 率俭（王元姬）：选择的区域与本次弃置的张数 */
    wangyuanji_shuaijian_area?: 'hand' | 'equip'
    wangyuanji_shuaijian_discardCount?: number
    /** 识预（王元姬）：被猜测的角色、第几项与已给出的三项猜测 */
    wangyuanji_shiyu_targetIndex?: number
    wangyuanji_shiyu_step?: number
    wangyuanji_shiyu_guesses?: string[]
    /** 兵临城下（爬塔模式）：展示区的牌、下一张待结算下标与已使用的牌 id */
    rogue_binglin_next_casterIndex?: number
    rogue_binglin_next_targetIndex?: number
    rogue_binglin_next_cards?: unknown[]
    rogue_binglin_next_index?: number
    rogue_binglin_next_usedIds?: string[]
    rogue_binglin_next_finishToken?: string
    /** 趁火打劫（爬塔模式）：被展示的手牌 id */
    rogue_chenhuo_cardId?: string
    /** 推心置腹（爬塔模式）：已获得的张数 */
    rogue_tuixin_gained?: number
    /** 佯北（曹仁）：阶段（prep / end），缺省表示这是目标的拆解询问 */
    /** 佯北（曹仁）：被拆解的曹仁下标（目标弃光手牌后令其本回合失效） */
    caoren_bangbei_declineOwner?: number
    /** 保城（严夫人）：被改成【兵临城下】的目标下标 / 原【杀】的使用者下标 */
    yanfuren_baocheng_targetIndex?: number
    yanfuren_baocheng_casterIndex?: number
    /** 保城（严夫人）：【兵临城下】当前亮出的牌 */
    yanfuren_baocheng_cards?: Card[]
    /** 火厄（糜芳）：发动者下标 / 目标序列 / 当前进度 / 展示区 / 点数之和 */
    mifang_huoe_ownerIndex?: number
    mifang_huoe_targets?: number[]
    mifang_huoe_targetIndex?: number
    mifang_huoe_cursor?: number
    mifang_huoe_pool?: Card[]
    mifang_huoe_pips?: number
    /** 定安（族荀彧）：本次使用的牌的目标下标 / 本回合已摸过牌的角色下标 */
    xunyu_zu_dingan_drewIndices?: number[]
    /** 定安（族荀彧）：后续「造成伤害 / 弃置同名牌」的目标下标 */
    xunyu_zu_dingan_targetIndex?: number
    /** 抚宁（族荀彧）：需要交出的下限（已损失体力值） */
    xunyu_zu_funing_min?: number
    /** 抚宁（族荀彧）：收牌的角色下标 */
    xunyu_zu_funing_recipientIndex?: number
    /** 谄谀（SP陆逊）：拼点赢家 / 输家下标 */
    luxun_sp_chanju_winnerIndex?: number
    luxun_sp_chanju_loserIndex?: number
    /** 从风（SP陆逊）：本次是否是①（阳）；以及此牌使用者的下标 */
    luxun_sp_congfeng_yang?: boolean
    luxun_sp_congfeng_userId?: number
    // 疑城（徐盛）已随技能删除
    /** 破军（徐盛）：已迁到出牌阶段主动技，询问走 `skillId` + `candidateIndices` 通用字段 */
    /** 射却（星甘宁）：被【杀】的目标序号 */
    xingganning_sheque_victimIndex?: number
    /** 奋剑（夏侯荣）：本次濒死救援的濒死者下标（【桃】分支） */
    xiahourong_fenjian_dyingIndex?: number
    /** 奋剑（夏侯荣）：发动者下标（【完杀】取消时回收对应询问用） */
    xiahourong_fenjian_userIndex?: number
    /** 乘变（SP刘备）：本场决斗是否由乘变发起；发起者下标 */
    liubei_sp_chengbian_active?: boolean
    liubei_sp_chengbian_ownerIndex?: number
    /** 乘变：双方还可把几张手牌当【杀】打出（下标 0=发起者，1=决斗目标） */
    liubei_sp_chengbian_caps?: number[]
    /** 乘变：双方已经用掉的手牌当【杀】次数 */
    liubei_sp_chengbian_uses?: number[]
    /** 乘变：刘备拼点牌的点数加成（当前轮数，至多 4） */
    liubei_sp_chengbian_bonus?: number
    /** 对辩（SP蒋干）：伤害来源下标 / 受伤者下标 / 伤害值 / 伤害牌 id / 恢复结算用的参数 */
    jianggan_sp_zongheng_source?: number
    jianggan_sp_zongheng_other?: number
    jianggan_sp_zongheng_attr?: string
    jianggan_sp_zongheng_attr_rest?: string[]
    jianggan_sp_zongheng_category?: string
    jianggan_sp_zongheng_suit?: string
    jianggan_sp_zongheng_value?: number
    jianggan_sp_duibian_attackerIndex?: number
    jianggan_sp_duibian_targetIndex?: number
    jianggan_sp_duibian_amount?: number
    jianggan_sp_duibian_cardId?: string
    jianggan_sp_duibian_opts?: unknown

    /** 积善（闪刘备）：被救者下标 / 伤害来源下标 / 伤害值 / 伤害牌 id / 恢复结算参数 */
    liubei_shan_jishan_targetIndex?: number
    liubei_shan_jishan_attackerIndex?: number
    liubei_shan_jishan_amount?: number
    liubei_shan_jishan_cardId?: string
    liubei_shan_jishan_opts?: unknown

    /** 怀橘（陆绩）：受伤者下标（=“橘”的持有者）/ 伤害来源下标 / 伤害值 / 伤害牌 id / 放弃后继续结算的参数 */
    luji_huaiyu_targetIndex?: number
    luji_huaiyu_attackerIndex?: number
    luji_huaiyu_amount?: number
    luji_huaiyu_cardId?: string
    luji_huaiyu_resumeOpts?: unknown

    // ── 相濡 / 惊雷（闪张角） ──
    zhangjiao_shan_xiangru_targetIndex?: number
    zhangjiao_shan_xiangru_payerIndex?: number
    zhangjiao_shan_xiangru_attackerIndex?: number
    zhangjiao_shan_xiangru_amount?: number
    zhangjiao_shan_xiangru_opts?: unknown
    zhangjiao_shan_xiangru_giftReceiverIndex?: number
    zhangjiao_shan_xiangru_giftContributors?: number[]
    zhangjiao_shan_xiangru_giftPos?: number
    zhangjiao_shan_xiangru_giftGiven?: number
    zhangjiao_shan_xiangru_payKind?: string
    zhangjiao_shan_xiangru_ownerIndex?: number
    zhangjiao_shan_xiangru_receiverIndex?: number
    // ── 强峙（郑浑）/ 祸首（界孟获）/ 抚驭（族诸葛诞）/ 断鞅（黄祖） ──
    zhenghun_qiangzhi_targetIndex?: number
    menghuo_jie_huoshou_sourceIndex?: number
    menghuo_jie_huoshou_targetIndex?: number
    menghuo_jie_huoshou_cardId?: string
    // ── 卫兹 / 界孟获（窄读取补齐）──
    weizi_yuanzi_targetIndex?: number
    weizi_liejie_attackerIndex?: number
    weizi_liejie_red?: number
    menghuo_jie_zaiqi_count?: number
    menghuo_jie_zaiqi_owner?: number
    menghuo_jie_zaiqi_targets?: number[]
    // ── 乐綝 / 张虎（窄读取补齐）──
    lechen_porui_candidates?: number[]
    lechen_porui_give_target?: number
    lechen_porui_give_count?: number
    zhanghu_cuijian_give_target?: number
    zhanghu_cuijian_give_count?: number
    lechen_empower_extra_cardId?: string
    lechen_empower_extra_casterIndex?: number
    lechen_empower_extra_baseTargets?: number[]
    lechen_empower_extra_extra?: Record<string, unknown>
    lechen_empower_extra_targetIndex?: number
    // ── 族荀淑 / 族荀灌（窄读取补齐）──
    xunshu_zu_shenjun_names?: string[]
    xunshu_zu_shenjun_trick?: string
    xunshu_zu_shenjun_suit?: CardSuit
    xunshu_zu_shenjun_value?: number
    xunguan_zu_dunji_cardId?: string
    xunguan_zu_dunji_cardIds?: string[]
    xunguan_zu_dunji_ownerIdx?: number
    /** 云影：先杀后摸（两项均满足、玩家选择先结算杀时带入目标询问） */
    xunguan_zu_yunying_thenDraw?: boolean
    /** 云影：顺序选择询问记录的两项状态 */
    xunguan_zu_yunying_handLost?: boolean
    xunguan_zu_yunying_ownerIdx?: number
    // ── 步骘（窄读取补齐）──
    buzhi_hongde_candidates?: number[]
    buzhi_hongde_action?: string
    buzhi_dingpan_ownerIndex?: number
    buzhi_dingpan_targetIndex?: number
    // ── 昌豨 / 刘兰芝（窄读取补齐）──
    changxi_fance_action?: string
    changxi_fance_suit?: CardSuit
    changxi_fance_value?: number
    liulanzhi_xiangfu_generalIndex?: number
    liulanzhi_xiangfu_targetIndex?: number
    liulanzhi_xiangfu_d0?: number
    liulanzhi_xiangfu_remain?: number[]
    liulanzhi_xiangfu_receiverIndex?: number
    // ── 界孙鲁班（窄读取补齐）──
    sunluban_jie_zengling_ownerIndex?: number
    sunluban_jie_zengling_chooserIndex?: number
    sunluban_jie_zengling_targetIndices?: number[]
    sunluban_jie_zengling_cardId?: string
    sunluban_jie_zengling_extra?: Record<string, unknown>
    sunluban_jie_jiaojin_ownerIndex?: number
    sunluban_jie_jiaojin_userIndex?: number
    sunluban_jie_jiaojin_cardId?: string
    sunluban_jie_jiaojin_targetIndices?: number[]
    sunluban_jie_jiaojin_extra?: Record<string, unknown>
    zhugedan_zu_fuyu_candidates?: number[]
    zhugedan_zu_fuyu_targetIndex?: number
    zhugedan_zu_fuyu_givenId?: string
    huangzu_shi_duanyang_victimIndex?: number
    huangzu_shi_duanyang_cardId?: string
    // 黄祖（精弓 / 骁隽）
    huangzu_jinggong_cardId?: string
    huangzu_xiaojun_cardId?: string
    huangzu_xiaojun_targetIndex?: number
    huangzu_xiaojun_suit?: CardSuit
    huangzu_xiaojun_selfCount?: number
    zhangjiao_shan_jinglei_cands?: number[]
    zhangjiao_shan_jinglei_targetIndex?: number

    // ── 筑围 / 匡谏（闪陆抗） ──
    lukang_shan_zhuwei_cands?: number[]
    // ── 殷鉴（界程普） ──
    chengpu_jie_yinjian_count?: number
    lukang_shan_zhuwei_src?: number
    lukang_shan_zhuwei_dest?: number
    lukang_shan_kuangjian_cardId?: string

    // ── 乱斗技能实现：兀突骨 / 谋黄权 / 族荀莳 ──
    /** 悍勇：询问中的牌 id 与目标数（伤害 +1 按目标数记次数） */
    wutugu_hanyong_cardId?: string
    wutugu_hanyong_targetCount?: number
    wangai_qinli_end_owner?: number
    /** 巧对：询问中的牌 id、属于哪一半、原目标下标 */
    huangquan_mou_qiaodui_cardId?: string
    huangquan_mou_qiaodui_kind?: string
    huangquan_mou_qiaodui_targets?: number[]
    huangquan_mou_qiaodui_userIndex?: number
    huangquan_mou_qiaodui_cardIdx?: number
    huangquan_mou_qiaodui_targetIndices?: number[]
    /** 推诚：给出方下标、张数、本回合已交给接收者因而不能交回的牌 */
    huangquan_mou_tuicheng_giverIndex?: number
    huangquan_mou_tuicheng_count?: number
    huangquan_mou_tuicheng_excluded?: string[]
    /** 清绝：等待交给目标的牌 id */
    xunshi_zu_qingjue_cardIds?: string[]
    /** 观骨：本次观看来自牌堆顶（deck）还是某人的手牌（hand）、来源角色下标、看过的牌 id */
    zhongyan_zu_guangu_kind?: string
    zhongyan_zu_guangu_sourceIndex?: number
    zhongyan_zu_guangu_viewedIds?: string[]
    /** 观骨：本次最多可观看的牌数（选择“看几张”时用） */
    /** 观骨：等待使用的那张牌 */
    /** 观骨：这张牌取走前的原区域（deck / hand）、来源角色下标、原下标（用不出去时复位） */
    zhongyan_zu_guangu_restoreKind?: string
    zhongyan_zu_guangu_restoreSource?: number
    zhongyan_zu_guangu_restoreIndex?: number
    /** 观骨：正在使用的临时手牌 id，以及已选定的借刀杀人持刀者下标 */
    zhongyan_zu_guangu_useCardId?: string
    zhongyan_zu_guangu_holderIndex?: number
    /** 笔心：本次声明的类别、洗墨进度、参与转化的手牌 id */
    /** 笔心：挂起时所在的阶段（prep / end），用于答完后续跑 */
    zhangzhi_bixin_cardIds?: string
    zhangzhi_bixin_category?: string
    zhangzhi_bixin_stage?: number
    zhangzhi_bixin_phase?: string
    /** 据土（谋刘璋）：本次被防止的伤害来源 / 受伤者下标、点数、伤害牌 id 与恢复结算用的 opts */
    liuzhang_mou_jutu_targetIndex?: number
    liuzhang_mou_jutu_attackerIndex?: number
    liuzhang_mou_jutu_amount?: number
    liuzhang_mou_jutu_cardId?: string
    liuzhang_mou_jutu_opts?: DamageOpts
    /** 逐波（谋杨奉）：伤害三方的下标、点数、伤害牌 id 与恢复结算用的 opts */
    yangfeng_mou_zhuobo_attackerIndex?: number
    yangfeng_mou_zhuobo_targetIndex?: number
    yangfeng_mou_zhuobo_otherIndex?: number
    yangfeng_mou_zhuobo_amount?: number
    yangfeng_mou_zhuobo_cardId?: string
    yangfeng_mou_zhuobo_opts?: DamageOpts
    /** 歧抉（谋杨奉）：进入濒死的角色下标 */
    yangfeng_mou_qijue_dyingIndex?: number
    /** 征荣（毌丘俭）：置“荣”的毌丘俭下标（取牌与本人不是同一人） */
    guanqiujian_zhengrong_owner?: number
    /** 瞒天过海（董昭）：第一个目标结算完后还要依次结算的目标下标 */
    dongzhao_mantian_pick_rest?: number[]
    /** 迎驾（董昭）：可执行额外回合的候选下标 */
    dongzhao_yingjia_candidates?: number[]

    /** 观象（管辂）：这次拼点询问的是哪一侧（initiator / opponent） */
    guanlu_guanxiang_side?: 'initiator' | 'opponent'
    /** 稽疑（管辂）：闪电判定的归属者索引 */
    guanlu_jiyi_owner?: number
    /** 诱阙（管亥）：拼点发起者下标、对手下标与管亥出的“饵”牌 id */
    guanhai_youque_ownerIndex?: number
    guanhai_youque_targetIndex?: number
    guanhai_youque_erId?: string
    /** 照骨镜（宝物）：视为使用的【杀】伤害属性 / 普通锦囊牌名、花色与点数 */
    zhaogu_mirror_nature?: 'normal' | 'fire' | 'thunder'
    zhaogu_mirror_trick?: TrickCardName
    zhaogu_mirror_suit?: CardSuit
    zhaogu_mirror_value?: number
    /** 问计（SP刘琦）：发起者下标、交牌者下标 */
    liuqi_sp_wenji_owner?: number
    liuqi_sp_wenji_target?: number
    /** 问计（SP刘琦）：选项1选择“视为使用”的已记录牌 */
    liuqi_sp_wenji_use_card?: {
        name: string
        category: CardCategory
        trickType?: TrickType
        suit: CardSuit
        value: number
        nature?: string
    }
    /** 镇舷（志孙权）：重铸后选择是否失去1志并使用此牌 */
    sunquan_zhi_zhenxian_cardId?: string
    /** 破虏（孙坚 / 界孙坚）：主公下标 */
    sunjian_polu_lord_index?: number
    /** 礼下（士燮）：正在使用的牌与目标增减候选 */
    shixie_lixia_cardId?: string
    shixie_lixia_baseTargets?: number[]
    shixie_lixia_extra?: Record<string, unknown>
    shixie_lixia_addIndices?: number[]
    shixie_lixia_removeIndices?: number[]
    /** 礼下（士燮）：受术者下次同类别用牌时的二选一 */
    shixie_lixia_debt_cardId?: string
    shixie_lixia_debt_targets?: number[]
    shixie_lixia_debt_owner?: number
    shixie_lixia_debt_extra?: Record<string, unknown>

    /** 先谋（SP郭嘉）：当前转换技形态、X（本回合失去牌数） */
    guojia_sp_xianmou_form?: 'yang' | 'yin'
    guojia_sp_xianmou_x?: number
    /** 先谋·阳：观看的牌堆顶牌 id（按牌堆顺序） */
    guojia_sp_xianmou_top_ids?: string[]
    /** 先谋·阴：被观看手牌的目标下标 */
    guojia_sp_xianmou_target?: number
    /** 先谋·阳：通用选牌面板展示牌堆顶牌时的来源标签 */
    guojia_sp_xianmou_source_label?: string

    /** 守玺（界曹节）：成为伤害牌目标时的牌 id/牌名/标签/使用者下标 */
    caojie_jie_shouxi_cardId?: string
    caojie_jie_shouxi_cardName?: string
    caojie_jie_shouxi_cardLabel?: string
    caojie_jie_shouxi_userIndex?: number
    /** 魅步（SP孙鲁育）：目标角色下标 */
    sunluyu_sp_meibu_targetIndex?: number
    /** 穆穆（SP孙鲁育）：动作（discard/gain） */
    sunluyu_sp_mumu_action?: 'discard' | 'gain'
    /** 止息（SP孙鲁育）：被授予者下标、弃牌花色与阶段键 */
    sunluyu_sp_zhixi_ownerIndex?: number
    sunluyu_sp_zhixi_suit?: CardSuit
    sunluyu_sp_zhixi_phaseKey?: string
    sunluyu_sp_zhixi_cardId?: string
    /** 救陷（陈泰）：重铸张数 */
    chentai_jiuxian_count?: number
    /** 沉勇（陈泰）：本回合使用牌的类别数 */
    chentai_chenyong_count?: number
    /** 泽光（董予安）：伤害牌 id 与重铸得牌 id 列表 */
    dongyuan_zeguang_cardId?: string
    dongyuan_zeguang_give_ids?: string[]
    /** 承恩（董予安）：拼点牌 id、拼点发起者下标与剩余待询问牌 id */
    dongyuan_chengen_cardId?: string
    dongyuan_chengen_cardIds?: string[]
    dongyuan_chengen_initiatorIndex?: number
    dongyuan_chengen_remainingIds?: string[]
    /** 严教（张昌蒲）：发起者下标与当前亮出的牌是否存在可分配的非空等和两组 */
    zhangchangpu_yanjiao_ownerIndex?: number
    zhangchangpu_yanjiao_hasSplit?: boolean
    /** 严教（徐母 ☆严教 / 舌耕）：通用分牌上下文；kind='xumu' 时按徐母的惩罚字段与舌耕结算 */
    yanjiao_kind?: 'zhangchangpu' | 'xumu'
    yanjiao_ownerIndex?: number
    yanjiao_hasSplit?: boolean
    xumu_yanjiao_shegeng?: boolean
    /** 呈策（谋马谡）：发动者 / 目标下标与当前替换位置 */
    masu_mou_chengce_ownerIndex?: number
    masu_mou_chengce_targetIndex?: number
    masu_mou_chengce_replaceIndex?: number
    /** 心战（谋马谡）：牌 id、牌使用者 / 技能持有者 / 唯一目标下标与类别 */
    masu_mou_xinzhan_cardId?: string
    masu_mou_xinzhan_userIndex?: number
    masu_mou_xinzhan_ownerIndex?: number
    masu_mou_xinzhan_targetIndex?: number
    masu_mou_xinzhan_targetIndices?: number[]
    /** 并才（谋黄月英）：发动者 / 牌使用者 / 第一张基本牌 id 与目标下标 */
    huangyueying_mou_bingcai_ownerIndex?: number
    huangyueying_mou_bingcai_userIndex?: number
    huangyueying_mou_bingcai_cardId?: string
    huangyueying_mou_bingcai_targetIndices?: number[]
    /** 理贤（谋黄月英）：发动者下标、选择的牌名与牌 id */
    huangyueying_mou_lixian_ownerIndex?: number
    huangyueying_mou_lixian_name?: string
    huangyueying_mou_lixian_cardId?: string

    /** 智诫（甘夫人）：本阶段被展示手牌的出牌角色下标 */
    ganfuren_zhijie_target?: number
    /** 智诫（甘夫人）：弃牌结算归属的甘夫人下标与应弃牌数 */
    ganfuren_zhijie_owner?: number
    ganfuren_zhijie_count?: number
    /** 淑慎（甘夫人）：触发分支（heal / gain）与可选的其他角色下标 */
    ganfuren_shushen_kind?: 'heal' | 'gain'
    ganfuren_shushen_candidates?: number[]
    /** 振锋（SP太史慈）：本次触发的【杀】目标与可选分支 */
    taishici_sp_zhenfeng_target?: number
    taishici_sp_zhenfeng_canGain?: boolean
    taishici_sp_zhenfeng_canDiscard?: boolean
    /** 振锋：手牌差 0 时「对一名其他角色造成伤害」的发起者下标 */
    taishici_sp_zhenfeng_owner?: number

    // ── 丁夫人 / SP陈登 / 胡烈 / 徐妏 / SP文聘 / 乐就 ──
    /** 讽言（丁夫人）：选择的模式与目标 */
    dingfuren_fengyan_mode?: string
    dingfuren_fengyan_target?: number
    /** 望族（SP陈登）：被减伤的伤害参数与恢复选项 */
    chendeng_sp_wangzu_attacker?: number
    chendeng_sp_wangzu_target?: number
    chendeng_sp_wangzu_amount?: number
    chendeng_sp_wangzu_cardId?: string
    chendeng_sp_wangzu_opts?: DamageOpts
    /** 营说（SP陈登）：目标、交出牌与选择的选项 */
    chendeng_sp_yingshuo_target?: number
    chendeng_sp_yingshuo_owner?: number
    /** 扶援（SP陈登）：令谁摸一张牌 */
    chendeng_sp_fuyuan_target?: number
    /** 传舆（胡烈）：阶段、牌与获得者下标 */
    hulie_chuanyu_stage?: string
    hulie_chuanyu_cardId?: string
    hulie_chuanyu_target?: number
    hulie_chuanyu_recipients?: number[]
    /** 赋绘（徐妏）：选出的两张手牌、类别、牌名与花色组合 */
    xuwen_fuhui_cardIds?: string[]
    xuwen_fuhui_category?: string
    xuwen_fuhui_name?: string
    xuwen_fuhui_pairNew?: boolean
    /** 摹画（徐妏）：目标角色的出牌阶段用牌记录 */
    xuwen_mohua_actor?: number
    xuwen_mohua_cards?: Array<{ name: string; suit: string; value: number; targets: number[]; category: string }>
    /** 庇部（SP文聘）：被改目标的牌、原目标与阶段 */
    wenpin_sp_bibu_cardId?: string
    wenpin_sp_bibu_cardIdx?: number
    wenpin_sp_bibu_user?: number
    wenpin_sp_bibu_target?: number
    /** 催进（乐就）：待结算的牌、使用者、目标与发动者 */
    lejiu_cuijin_ownerIndex?: number
    lejiu_cuijin_userIndex?: number
    lejiu_cuijin_cardId?: string
    lejiu_cuijin_targetIndices?: number[]
    lejiu_cuijin_card?: Card
    lejiu_cuijin_extra?: Record<string, unknown>

    // ── 徐氏 / 张布 / SP朱治 ──
    /** 问卦（徐氏）：阶段键、徐氏/交牌者下标与待放置的牌 */
    xushi_phase_key?: string
    xushi_holder_index?: number
    xushi_giver_index?: number
    xushi_card_id?: string
    /** 伏诛（徐氏）：发动者、目标与依次使用的【杀】 */
    xushi_fuzhu_owner?: number
    xushi_fuzhu_target?: number
    xushi_fuzhu_cards?: Card[]
    xushi_fuzhu_next?: number
    /** 惩凶（张布）：X、锦囊颜色与选择的目标 */
    zhangbu_chengxiong_x?: number
    zhangbu_chengxiong_color?: string
    zhangbu_chengxiong_target?: number
    /** 奉贽（SP朱治）：手牌增加的角色、SP朱治下标与本回合限次键 */
    zhuzhi_sp_fengzhi_target?: number
    zhuzhi_sp_fengzhi_owner?: number
    zhuzhi_sp_fengzhi_key?: string

    // ── 仓慈 / 董和 ──
    /** 抑挫（仓慈）：仓慈下标、手牌超过仓慈的角色下标 */
    cangci_yicuo_owner?: number
    cangci_yicuo_target?: number
    /** 清约（仓慈）：伤害值、伤害来源下标、伤害牌 id 与恢复用 opts */
    cangci_qingyue_amount?: number
    cangci_qingyue_attacker?: number
    cangci_qingyue_cardId?: string
    cangci_qingyue_resumeOpts?: Record<string, unknown>
    /** 抑盈（董和）：董和下标、于摸牌阶段外获得不少于三张牌的角色下标 */
    donghe_yiying_owner?: number
    donghe_yiying_target?: number
    /** 抑盈（董和）：被挂起的那次用牌（含原样回传的 targetIndices 与 extra） */
    donghe_yiying_use?: {
        playerId: string
        cardId: string
        targetIndices: number[]
        extra?: Record<string, unknown>
    }
    /** 抚恤（董和）：董和下标、回合结束的角色下标与阶段（''=首次询问，'give'=交给一张牌） */
    donghe_fuxu_owner?: number
    donghe_fuxu_target?: number
    donghe_fuxu_stage?: string
    /** 绮胄（势贺齐）：势贺齐下标、被标记者下标、来源牌 id 与阶段 */
    heqi_shi_qizhou_owner?: number
    heqi_shi_qizhou_target?: number
    heqi_shi_qizhou_card_id?: string
    /** 督佐（势程普）：势程普下标与目标下标 */
    chengpu_shi_duzuo_owner?: number
    chengpu_shi_duzuo_target?: number
    /** 蔽扦（势程普）：势程普下标、受伤者下标、原伤害值、伤害牌 id、恢复 opts 与选项 */
    chengpu_shi_biqian_owner?: number
    chengpu_shi_biqian_attacker?: number
    chengpu_shi_biqian_target?: number
    chengpu_shi_biqian_amount?: number
    chengpu_shi_biqian_card_id?: string
    chengpu_shi_biqian_opts?: Record<string, unknown>
    chengpu_shi_biqian_pick_owner?: number
    chengpu_shi_biqian_pick_chosen?: number
    chengpu_shi_biqian_pick_amount?: number
    chengpu_shi_biqian_pick_card_id?: string
    chengpu_shi_biqian_pick_opts?: Record<string, unknown>
    chengpu_shi_biqian_pick_target?: number
    chengpu_shi_biqian_pick_attacker?: number
    // ── 乱斗池 ──
    chenshi_qingbei_owner?: number
    linglie_ningzhun_owner?: number
    linglie_ningzhun_src?: number
    linglie_ningzhun_dest?: number
    zhangrang_taoluan_owner?: number
    zhangrang_taoluan_category?: string
    zhangrang_xing_duhai_owner?: number
    zhangrang_xing_duhai_user?: number
    dongyun_xing_bishi_target?: number
    dongyun_xing_zhengting_target?: number
    dongyun_xing_zhengting_owner?: number
    huangzhong_xing_yishi_target?: number
    huangzhong_xing_yishi_amount?: number
    huangzhong_xing_yishi_resumeOpts?: DamageOpts
    zhangrang_mou_lucun_action?: string
    duanwei_langmie_kind?: string
    duanwei_langmie_target?: number
    zhangchunhua_sp_jueqing_target?: number
    zhangchunhua_sp_jueqing_amount?: number
    zhangchunhua_sp_jueqing_resumeOpts?: DamageOpts
    duyu_sp_qingshi_owner?: number
    duyu_sp_qingshi_target?: number
    xuelingyun_xialei_owner?: number
    xuelingyun_xialei_cards?: string[]
    xuelingyun_xialei_count?: number
    xuelingyun_anzhi_owner?: number
    zhangxuan_tongli_owner?: number
    zhangxuan_tongli_name?: string
    zhangxuan_tongli_targets?: number[]
    zhangxuan_tongli_times?: number
    zhangxuan_shezang_owner?: number
    renwan_renshuang_owner?: number
    gongsundu_zhenze_owner?: number
    // ── 乱斗池（SP朱绩 / SP薛灵芸）──
    zhuji_sp_shizun_owner?: number
    zhuji_sp_shizun_card_id?: string
    zhuji_sp_shizun_card_name?: string
    zhuji_sp_shizun_card_suit?: string
    zhuji_sp_shizun_card_value?: number
    zhuji_sp_shizun_card_category?: string
    zhuji_sp_shizun_card_trick_type?: string
    zhuji_sp_shizun_card_nature?: string
    zhuji_sp_shizun_targets?: number[]
    zhuji_sp_danwei_owner?: number
    zhuji_sp_danwei_target_count?: number
    xuelingyun_sp_siqi_owner?: number
    xuelingyun_sp_siqi_cards?: string[]
    xuelingyun_sp_siqi_unusable?: number
    xuelingyun_sp_siqi_used?: boolean
    xuelingyun_sp_siqi_card_id?: string
    xuelingyun_sp_qiaozhi_owner?: number
    xuelingyun_sp_qiaozhi_top_ids?: string[]
    // ── 乱斗池（孙翊 / 曹轶 / 徐馨 / 势曹真）──
    sunyi_jiqiao_owner?: number
    sunyi_xiongyi_owner?: number
    caoyi_miyi_owner?: number
    caoyi_yinjun_owner?: number
    caoyi_yinjun_target?: number
    huzun_zhantao_owner?: number
    huzun_zhantao_attacker?: number
    huzun_zhantao_damageCardId?: string
    huzun_anjing_owner?: number
    huzun_anjing_x?: number
    xuxin_yuxian_owner?: number
    xuxin_minshan_owner?: number
    caozhen_shi_sifeng_owner?: number
    caozhen_shi_sifeng_target?: number
    // ── 乱斗池（吕玲绮 / 陶谦 / 谋张绣 / 曹嵩 / 曹宪 / 管宁）──
    lvlingqi_guowu_owner?: number
    taoqian_yirang_owner?: number
    taoqian_yirang_targetIndex?: number
    taoqian_yixiang_owner?: number
    mouzhangxiu_fuxi_owner?: number
    mouzhangxiu_fuxi_target?: number
    mouzhangxiu_haoyi_owner?: number
    mouzhangxiu_haoyi_cards?: string[]
    mouzhangxiu_haoyi_giveIds?: string[]
    mouzhangxiu_haoyi_giveStep?: number
    caosong_lilu_owner?: number
    caosong_lilu_skipAction?: boolean
    caosong_lilu_target?: number
    caosong_yizheng_owner?: number
    caoxian_lingxi_owner?: number
    caoxian_lingxi_phase?: string
    caoxian_zhifou_owner?: number
    caoxian_zhifou_remove?: number
    caoxian_zhifou_opt?: number
    caoxian_zhifou_target?: number
    guanning_dunshi_owner?: number
    guanning_dunshi_attacker?: number
    guanning_dunshi_target?: number
    guanning_dunshi_amount?: number
    guanning_dunshi_card_name?: string
    panghong_pingzhi_target?: number
    panghong_pingzhi_yang?: boolean
    panghong_pingzhi_phaseKey?: string
    // ── 乱斗池（来莺儿 / SP董昭 / 界袁绍 / 神貂蝉 / 何进 / 阎柔 / 谋袁术）──
    laiyinger_xiaowu_dirList?: number[]
    laiyinger_xiaowu_owner?: number
    laiyinger_xiaowu_participants?: number[]
    laiyinger_xiaowu_pos?: number
    laiyinger_xiaowu_you?: number
    laiyinger_xiaowu_self?: number
    laiyinger_xiaowu_selfDrawers?: number[]
    laiyinger_huaping_dead?: number
    laiyinger_shawu_target?: number
    laiyinger_shawu_remaining?: number[]
    dongzhao_sp_xianlve_drawn?: string[]
    diaochan_shen_active?: number
    diaochan_shen_mimeng_user?: number
    diaochan_shen_mimeng_need?: number
    diaochan_shen_mimeng_cardId?: string
    diaochan_shen_shenmei_owner?: number
    diaochan_shen_shenmei_active?: number
    hejin_zhuhuan_x?: number
    hejin_zhuhuan_owner?: number
    hejin_zhaobing_owner?: number
    hejin_zhaobing_remaining?: number
    hejin_zhaobing_chosen?: number[]
    hejin_zhaobing_target?: number
    yanrou_choutao_user?: number
    yanrou_choutao_cardId?: string
    yanrou_choutao_self?: boolean
    yuanshu_mou_jinming_choice?: number
    yuanshu_mou_xiaoshi_targets?: number[]
    yuanshu_mou_xiaoshi_cardId?: string
    // ── SP姜维 / 何晏 / 伍孚 / 黄承彦 / SP严夫人 / 庞德公 / 张曼成 / 魏讽 ──
    jiangwei_sp_youfu_owner?: number
    jiangwei_sp_youfu_actor?: number
    jiangwei_sp_youfu_target?: number
    jiangwei_sp_youfu_round?: number
    heyan_qingtan_owner?: number
    heyan_qingtan_participants?: number[]
    heyan_qingtan_pos?: number
    heyan_yaichai_owner?: number
    wufu_zhonge_owner?: number
    wufu_zhonge_target?: number
    wufu_zhonge_selfChoice?: string
    yanfuren_sp_channi_owner?: number
    yanfuren_sp_channi_recipient?: number
    yanfuren_sp_channi_count?: number
    pangdegong_heqia_owner?: number
    pangdegong_heqia_target?: number
    pangdegong_heqia_mode?: string
    zhangmancheng_luecheng_owner?: number
    zhangmancheng_zhongji_dumpN?: number
    weifeng_huozhong_owner?: number
    weifeng_huozhong_targets?: number[]
    // ── 星文丑 / 星颜良 / 朱佩兰 / 笮融 / 主公技 ──
    wenchou_xing_lianzhan_card_id?: string
    wenchou_xing_lianzhan_base_target?: number
    wenchou_xing_lianzhan_extra?: Record<string, unknown>
    yanliang_xing_xiaojue_target?: number
    zhupeilan_cilv_card_id?: string
    zhupeilan_cilv_target_idx?: number
    zhupeilan_cilv_remain?: number[]
    zhupeilan_tongdao_owner?: number
    zerong_cansi_owner?: number
    zerong_fozong_owner?: number
    caocao_hengshuo_slash_id?: string
    yangfeng_xuetu_mode?: string
    yangfeng_xuetu_owner_index?: number
    yangwan_mou_mingxuan_owner_index?: number
    yangwan_mou_xianchou_owner_index?: number
    yangwan_mou_xianchou_attacker_index?: number
    liubei_jijiang_lord_index?: number
    liubei_jijiang_candidates?: number[]
    liubei_jijiang_next_pending?: Record<string, unknown>
    liubei_jie_rende_jiedao_holder?: number

    // ── 吉平 / 数张梁 / 王荣 / 数曹冲 / 闪孙坚 ──
    jiping_zhishi_owner?: number
    shu_zhangliang_jijun_owner?: number
    shu_zhangliang_jijun_ownerIdx?: number
    shu_zhangliang_jijun_remaining?: number[]
    shu_zhangliang_jijun_step?: number
    wangrong_jizhan_owner?: number
    wangrong_jizhan_skipAction?: boolean
    wangrong_fusong_target?: number
    sunjian_shan_juelie_remaining?: number[]
    sunjian_shan_juelie_count?: number
    sunjian_shan_juelie_owner?: number
    sunjian_shan_juelie_myCategory?: number
    sunjian_shan_juelie_targetIdx?: number
    xinxianying_caijian_try?: number
    // ── 张梁（集军 / 方统）──
    zhangliang_jijun_ownerIndex?: number
    zhangliang_jijun_placeId?: string
    zhangliang_fangtong_targetIndex?: number
    zhangliang_fangtong_removedSum?: number
    zhangliang_fangtong_removedCount?: number
    // ── SP貂蝉 / 董白 / 高定 / 闪黄忠 / 谋孟获（窄读取补齐）──
    diaochan_sp_mihui_partnerIndex?: number
    dongbai_lianzhu_cardId?: string
    dongbai_lianzhu_choice?: boolean
    dongbai_lianzhu_ownerIndex?: number
    dongbai_lianzhu_phaseKey?: string
    gaoding_pantan_cardId?: string
    gaoding_manyi_damageCands?: number[]
    gaoding_manyi_drawCands?: number[]
    gaoding_manyi_startKingdom?: string
    gaoding_manyi_both?: boolean
    huangzhong_shan_cuifeng_cands?: number[]
    menghuo_mou_jixu_swapStage?: string
    menghuo_mou_jixu_targetIndex?: number
    menghuo_mou_jixu_damageName?: string
    menghuo_mou_jixu_cardId?: string
    menghuo_mou_jixu_targetIndices?: number[]
    menghuo_mou_jixu_origTargets?: number[]
    menghuo_mou_jixu_extra?: Record<string, unknown>
    // ── 皇甫嵩 / 孙资刘放 / 杨仪（窄读取补齐）──
    huangfusong_yanjing_cands?: number[]
    huangfusong_fenyue_form?: string
    sunziliufang_qinshen_count?: number
    sunziliufang_weidang_x?: number
    sunziliufang_weidang_useCardId?: string
    yangyi_xiaan_cands?: number[]
    yangyi_xiaan_slashCount?: number
    yangyi_xiaan_ownerIndex?: number
    // ── SP鲁肃 / 吴匡 / 势诸葛亮 / 向宠（窄读取补齐）──
    lusu_sp_zhenji_stage?: string
    wukuang_lianzhu_target?: number
    zhugeliang_shi_kongcheng_cardId?: string
    zhugeliang_shi_kongcheng_userIndex?: number
    zhugeliang_shi_kongcheng_targetIndex?: number
    xiangchong_weilv_slot?: EquipSlot
    // ── SP钟繇（窄读取补齐）──
    zhongyao_sp_huomo_pickCardId?: string
    zhongyao_sp_huomo_name?: string
    zhongyao_sp_huomo_trick?: string
    zhongyao_sp_huomo_stage?: string
    zhongyao_sp_huomo_holder?: number
    zhongyao_sp_zuoding_cardId?: string
    zhongyao_sp_zuoding_userIndex?: number
    zhongyao_sp_zuoding_targetIndex?: number
    zhongyao_sp_zuoding_targets?: number[]
    zhongyao_sp_zuoding_remaining?: number[]
    zhongyao_sp_zuoding_canceled?: number[]
    zhongyao_sp_zuoding_revealedSuit?: CardSuit
    // ── SP司马懿（窄读取补齐）──
    simayi_sp_xumou_cardId?: string
    simayi_sp_fuxiao_cardId?: string
    simayi_sp_fuxiao_userIndex?: number
    simayi_sp_fuxiao_targetIndices?: number[]
    simayi_sp_xuying_heal_amount?: number
    // ── 王必（指逆 / 炴营）──
    wangbi_zhini_recast_targetIndex?: number
    wangbi_zhini_recast_damageCount?: number
    wangbi_zhini_recast_recastCount?: number
    wangbi_zhini_discard_targetIndex?: number
    wangbi_zhini_discard_damageCount?: number
    wangbi_yingying_xumou_chosenIds?: string[]
    wangbi_yingying_use_card_mode?: string
    // ── SP诸葛亮 / 谋周瑜 / 界左慈 / SP甘宁 / 星丁奉 / 星诸葛瑾 / 势赵云（窄读取补齐）──
    zhugeliang_sp_bingqu_ownerIndex?: number
    zhugeliang_sp_bingqu_stage?: 'self' | 'other'
    zhugeliang_sp_bingqu_trick?: TrickCardName
    zhugeliang_sp_bingqu_targetIndices?: number[]
    zhugeliang_sp_fanxin_candidates?: number[]
    zhugeliang_sp_fanxin_victimIndex?: number
    zhouyu_mou_zuifeng_suit?: CardSuit
    zhouyu_mou_zuifeng_targetIndex?: number
    zhouyu_mou_zuifeng_wineCardId?: string
    zuoci_jie_xinsheng_skillIds?: string[]
    ganning_sp_fenwei_count?: number
    ganning_sp_fenwei_remaining?: number
    dingfeng_xing_dangchen_ownerIndex?: number
    dingfeng_xing_dangchen_max?: number
    dingfeng_xing_dangchen_targetIndex?: number
    dingfeng_xing_dangchen_cardName?: string
    dingfeng_xing_dangchen_cardSuit?: CardSuit
    dingfeng_xing_dangchen_cardValue?: number
    dingfeng_xing_dangchen_isSlash?: boolean
    zhugejin_xing_zunjian_ownerIndex?: number
    zhugejin_xing_hongya_use?: unknown
    // ── SP文鸯（窄读取补齐）──
    wenyang_sp_fuzhen_candidates?: number[]
    wenyang_sp_fuzhen_picks?: number[]
    // ── SP关羽（窄读取补齐）──
    guanyu_sp_wusheng_candidates?: number[]
    guanyu_sp_yijue_ownerIndex?: number
    guanyu_sp_yijue_queue?: number[]
    guanyu_sp_yijue_at?: number
    // ── 朱绩（窄读取补齐）──
    zhuji_jiezhu_x?: number
    // ── 曹真（窄读取补齐）──
    caozhen_zhendi_from?: string
    // ── SP于禁（窄读取补齐）──
    yujin_sp_lixing_cardId?: string
    yujin_sp_lixing_cardIdx?: number
    yujin_sp_lixing_userIndex?: number
    yujin_sp_lixing_targetIndices?: number[]
    yujin_sp_lixing_voidIndices?: number[]
    yujin_sp_lixing_resumeExtra?: Record<string, unknown>
    yujin_sp_tansheng_skipperIndex?: number
    // ── 徐盛（窄读取补齐）──
    xusheng_pojun_targetIndex?: number
    xusheng_pojun_limit?: number
    xusheng_pojun_return_targetIndex?: number
    // ── 势魏延（窄读取补齐）──
    weiyan_shi_yinzhan_targetIndex?: number
    weiyan_shi_yinzhan_chenshi?: boolean
    // ── 张任（窄读取补齐）──
    zhangren_chuanxin_actor?: number
    zhangren_chuanxin_cardId?: string
    zhangren_funi_remaining?: number
    // ── 田丰（窄读取补齐）──
    tianfeng_gangjian_activeIndex?: number
    // ── 轻袭（窄读取补齐）──
    qingxi_discard_targetIndex?: number
    /** 权势（陈祗） */
    chenzhi_quanshi_use?: unknown
    /** 仇隙（陈祗） */
    chenzhi_chouxi_names?: string[]
    /** 邀作 / 撰文（谋陈琳） */
    chenlin_mou_yaozuo_ownerIndex?: number
    chenlin_mou_yaozuo_queue?: number[]
    chenlin_mou_yaozuo_at?: number
    chenlin_mou_zhuanwen_revealed?: string[]
    chenlin_mou_zhuanwen_target?: number
    chenlin_mou_zhuanwen_option?: string
    chenlin_mou_zhuanwen_ownerIndex?: number
    chenlin_mou_zhuanwen_endPhase?: boolean
    /** 威势（谋关羽） */
    guanyu_mou_weishi_use?: unknown
    /** 倨傲（谋关羽） */
    guanyu_mou_juao_name?: string
    /** 举策 / 抗明（谋骆统） */
    luotong_mou_juce_use?: unknown
    luotong_mou_kangming_use?: unknown
    luotong_mou_kangming_cardIds?: string[]
    /** 英博（谋吕蒙） */
    lvmeng_mou_yingbo_cardId?: string
    /** 同醉 / 咏怀（阮籍，窄读取补齐） */
    ruanji_tongzui_cardId?: string
    ruanji_tongzui_cardName?: string
    ruanji_tongzui_userIndex?: number
    ruanji_tongzui_ruanjiIndex?: number
    ruanji_tongzui_extra?: Record<string, unknown>
    ruanji_yonghuai_owner?: number
    ruanji_yonghuai_cardId?: string
    ruanji_yonghuai_cardName?: string
    ruanji_yonghuai_aoe?: boolean
    /** 剩墨 / 开济（族王明山 / 族王昶，窄读取补齐） */
    wangmingshan_zu_shengmo_cardId?: string
    wangchang_zu_kaiji_cardId?: string
    /** 龙魂双牌弃置当前回合角色一张牌（神赵云，人工选牌） */
    zhaoyun_shen_longhun_discard_targetIndex?: number
    /** 狭援代价（谋于禁，人工选两张手牌弃置） */
    yujin_mou_xiayuan_cost_targetIndex?: number
    yujin_mou_xiayuan_cost_armor?: number
    /** 佯疾 / 款曲 / 暗流（族荀爽 / 鲁肃，窄读取补齐） */
    xunshuang_zu_banji_targetIndex?: number
    xunshuang_zu_banji_cardId?: string
    lutan_zu_kuqu_targetIndex?: number
    lutan_zu_kuqu_remainItems?: number[]
    lutan_zu_kuqu_chain_owner?: number
    lutan_zu_kuqu_chain_actor?: number
    lutan_zu_kuqu_chain_rest?: number[]
    lutan_zu_kuqu_chain_then?: 'owner-check' | 'finish'
    lutan_zu_anliu_ownerIndex?: number
    lutan_zu_anliu_picked?: number[]
    lutan_zu_anliu_pos?: number
    lutan_zu_anliu_x?: number
    /** 矫节 / 扶摇 / 厚德 / 鸱张（族诸葛诞 / 族诸葛果 / 谋诸葛瑾 / 黄祖，窄读取补齐） */
    zhugedan_zu_jiaojie_firstType?: string
    zhugedan_zu_jiaojie_remaining?: number
    zhugeguo_zu_fuyao_cardId?: string
    zhugeguo_zu_fuyao_cardName?: string
    zhugeguo_zu_fuyao_holderIndex?: number
    zhugeguo_zu_fuyao_needReveal?: number
    zhugezhan_zu_chengwang_suit?: string
    zhugezhan_zu_chengwang_need?: number
    zhugejin_mou_houde_userIndex?: number
    zhugejin_mou_houde_targets?: number[]
    zhugejin_mou_houde_cardId?: string
    zhugejin_mou_houde_extra?: Record<string, unknown>
    huangzu_shi_chizhang_use?: {
        playerId: string
        cardId: string
        cardName?: string
        targetIndices: number[]
        extra?: Record<string, unknown>
    }
    /** 凌人（曹婴，窄读取补齐） */
    caoying_lingren_targetIndex?: number
    caoying_lingren_cardId?: string
    caoying_lingren_step?: number
    caoying_lingren_guesses?: boolean[]
    /** 利驭 / 谏立 / 清政 / 扫奸 / 周旋 / 猝袭 / 夺锐 / 鱼授（窄读取补齐） */
    lvbu_mou_liyu_gainCount?: number
    lvbu_mou_liyu_ownerIndex?: number
    huanjie_jianli_ownerIndex?: number
    huanjie_qingzheng_x?: number
    yangqiu_saojian_targetIndex?: number
    chendeng_zhouxuan_targetIndex?: number
    chendeng_zhouxuan_ownerIndex?: number
    /** 荐才（司马徽）：当前询问阶段（1=火计目标，2=连环目标） */
    sima_hui_jiancai_stage?: number
    /** 隐士（司马徽）：发动者下标与观看牌堆顶张数 */
    sima_hui_yinshi_ownerIndex?: number
    sima_hui_yinshi_x?: number
    zhangliao_shen_cuxi_targetIndex?: number
    zhangliao_shen_cuxi_ownerIndex?: number
    zhangliao_shen_duorui_targetIndex?: number
    wenpin_yushou_targetIndex?: number
    wenpin_yushou_userId?: number
    wenpin_yushou_cardId?: string
    /** 擅专 / 赏誉（曹爽 / SP徐敬，窄读取补齐） */
    caoshuang_shanzhuan_targetIndex?: number
    xujing_sp_shangyu_ownerIndex?: number
    /** 蛮后 / 探乱（SP祝融）、契心（刘衿刘佩）、捷思（钟毓） */
    zhurong_sp_manhou_n?: number
    zhurong_sp_manhou_victimIndex?: number
    zhurong_sp_tanluan_turn?: number
    liujinliupei_qixin_cardId?: string
    zhongyu_jiesi_x?: number
    zhongyu_jiesi_limit?: number
    /** 野破 / 狭局（刘繇） */
    liuyao_yepo_ownerIndex?: number
    liuyao_yepo_otherName?: string
    liuyao_xiaju_ownerIndex?: number
    liuyao_xiaju_healIndex?: number
    liuyao_xiaju_sign?: number
    liuyao_xiaju_cardId?: string
    /** 识预（王元姬） */
    wangyuanji_shiyu_ownerIndex?: number
    wangyuanji_shiyu_victimIndex?: number
    wangyuanji_shiyu_correct?: number
    wangyuanji_shiyu_wrong?: number
    wangyuanji_shiyu_gained?: number
    wangyuanji_shiyu_blindIds?: string[]
    /** 博名（界徐靖） */
    xujing_boming_x?: number
    /** 诫节（辛宪英） */
    xinxianying_jieji_target?: number
    xinxianying_jieji_owner?: number
    /** 铭戒（族王允）、平讨（闪孙坚） */
    wangyun_zu_mingjie_targetIndex?: number
    wangyun_zu_mingjie_cardId?: string
    wangyun_zu_mingjie_usedIds?: string[]
    sunjian_shan_pingtao_ownerIndex?: number
    /** 独断（谋鲁肃） */
    lusu_mou_duduan_skip?: string
    /** 藏拙（界卧龙诸葛） */
    wolong_jie_cangzhuo_max?: number
    wolong_jie_cangzhuo_casterIndex?: number
    wolong_jie_cangzhuo_cardId?: string
    wolong_jie_cangzhuo_cardName?: string
    wolong_jie_cangzhuo_targetIndices?: number[]
    wolong_jie_cangzhuo_extra?: Record<string, unknown>
    /** 诳城（张特）：阶段 / 来源 / 目标 / 展示牌 / 伤害恢复参数 */
    zhangte_kuangcheng_stage?: string
    zhangte_kuangcheng_owner?: number
    zhangte_kuangcheng_source?: number
    zhangte_kuangcheng_count?: number
    zhangte_kuangcheng_cardId?: string
    zhangte_kuangcheng_shownIds?: string[]
    zhangte_kuangcheng_shownCats?: string[]
    zhangte_kuangcheng_opts?: DamageOpts
    /** 量资（张特）：阶段键 */
    zhangte_liangzi_phaseKey?: string
    /** 缮垣（张特）：挑牌花色 / 牌 id / 目标下标 */
    zhangte_shanyuan_suit?: CardSuit
    zhangte_shanyuan_cardIds?: string[]
    zhangte_shanyuan_value?: number
    zhangte_shanyuan_damage_target?: number
    zhangte_shanyuan_damage_owner?: number
    /** 寅谋（谋庞统）：阶段、发起者 / 标记类型 / 观看的牌 */
    pangtong_mou_yinmou_stage?: string
    pangtong_mou_yinmou_owner?: number
    pangtong_mou_yinmou_mark?: 'yang' | 'yin'
    pangtong_mou_yinmou_cards?: Card[]
    /** 宏策（谋庞统）：阶段、发起者、执行选项的角色 / 选项 / 锦囊牌名 / 重铸牌花色点数 */
    pangtong_mou_hongce_stage?: string
    pangtong_mou_hongce_owner?: number
    pangtong_mou_hongce_actor?: number
    pangtong_mou_hongce_option?: number
    pangtong_mou_hongce_trick?: string
    pangtong_mou_hongce_suit?: CardSuit
    pangtong_mou_hongce_value?: number
    /** 张特：缮垣额外目标不受原距离限制 */
    zhangte_shanyuan_ignore_range?: boolean
    /** 王越·试锋：改目标 / 反击决斗 */
    wangyue_shifeng_stage?: string
    wangyue_shifeng_caster_index?: number
    wangyue_shifeng_card_id?: string
    wangyue_shifeng_target_indices?: number[]
    /** 王越·剑道：杀目标抉择 / 弃基本牌 / 偶数次弃非伤害牌 */
    wangyue_jiandao_stage?: string
    wangyue_jiandao_caster_index?: number
    wangyue_jiandao_target_index?: number
    wangyue_jiandao_card_id?: string

    /** 王粲·散文：发动者、待弃置的新获得同名牌、展示的手牌 */
    wangcan_sanwen_ownerIndex?: number
    wangcan_sanwen_discardIds?: string[]
    /** 王粲·七哀：发动者与待交牌的其他角色座位 */
    wangcan_qiai_ownerIndex?: number
    wangcan_qiai_givers?: number[]
    /** 王粲·登楼：发动者、阶段、待处理非基本牌、当前选用牌、借刀目标对 */
    wangcan_denglou_ownerIndex?: number
    wangcan_denglou_stage?: string
    wangcan_denglou_remaining?: Card[]
    wangcan_denglou_cardId?: string
    wangcan_denglou_borrowPairs?: number[][]

    /** 杨修·啖酪 */
    yangxiu_danlao_kind?: 'slash' | 'trick' | 'aoe'
    yangxiu_danlao_cardId?: string
    yangxiu_danlao_cardObj?: Card
    yangxiu_danlao_unavoidable?: boolean
    yangxiu_danlao_effect?: unknown
    yangxiu_danlao_aoe?: {
        responseType: ResponseType
        sourceIndex: number
        cardId: string
        cardName: string
        pendingContext?: Record<string, unknown>
    }

    /** 严白虎·雉盗 */
    yanbaihu_zhidao_targetIndex?: number
    yanbaihu_zhidao_area?: string
    yanbaihu_zhidao_remaining?: string[]
    yanbaihu_zhidao_candidateIds?: string[]

    /** 谋赵云·积著：本次协力亮出的牌 id（结算“置为积著牌”时只移动这些牌） */
    zhaoyun_mou_jizhu_revealIds?: string[]

    /** 傅肜·益烈 / 断拒 */
    furong_duanju_use_cardId?: string
    /** 谋黄盖·趋舟：等待选目标的【杀】牌 id */
    huanggai_mou_quzhou_cardId?: string

    /** SP曹真·司敌 */
    caozhen_sp_sidi_mode?: 'start' | 'end' | 'actionStart'
    caozhen_sp_sidi_actionIndex?: number
    caozhen_sp_sidi_phaseKey?: string

    /** 夏侯尚·问锋：逐名角色猜测与无【杀】分支的选牌弃置 */
    xiahoushang_wenfeng_owner?: number
    xiahoushang_wenfeng_targets?: number[]
    xiahoushang_wenfeng_index?: number
    xiahoushang_wenfeng_yes?: number[]
    xiahoushang_wenfeng_no?: number[]
    xiahoushang_wenfeng_discard_target?: number
    xiahoushang_wenfeng_discard_rest?: number[]
    xiahoushang_wenfeng_wrong_count?: number

    // 谋许攸 / 谋董昭 / 郭图 / 逄纪 / 谋田丰
    xuyou_mou_mouyou_turn?: number
    dongzhao_mou_shunji_target?: number
    dongzhao_mou_shunji_count?: number
    dongzhao_mou_yishi_owner?: number
    dongzhao_mou_yishi_no_loss?: number
    dongzhao_mou_yishi_src?: number
    dongzhao_mou_yishi_dest?: number
    guotu_qushi_card_id?: string
    pangji_biguo_skip_action?: boolean
    pangji_biguo_user?: number
    pangji_douyu_side?: string
    tianfeng_mou_zhijian_repeat?: number
    tianfeng_mou_zhijian_target?: number
    tianfeng_mou_xiaojie_card?: string
    tianfeng_mou_xiaojie_last?: string
    yangfeng_mou_xieshi_card_id?: string
    yangfeng_mou_xieshi_cost_card?: Record<string, unknown>

    // 赵昂
    zhaoang_zhongjie_dyingIndex?: number
    zhaoang_sushou_active?: number
    zhaoang_sushou_shown?: string[]
    zhaoang_sushou_own_ids?: string[]
    zhaoang_sushou_x?: number

    // 徐夫人 · 至柔（选失效技能/之前之后口径）
    xufuren_zhiro_dodgeId?: string
    xufuren_zhiro_asName?: string
    xufuren_zhiro_ownerIndex?: number

    // 马钧 · 巧思（选目标牌名）
    majun_qiaosi_cardId?: string
    majun_qiaosi_ownerIndex?: number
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

const SHARED_PENDING_KEYS = [
    'skillId', 'skillName', 'description', 'count', 'mode', 'candidateCardIds', 'candidateIndices', 'targetIndices', 'options',
] as const
type SharedPendingKey = typeof SHARED_PENDING_KEYS[number]

/** 技能私有上下文的窄视图：只暴露公共协议键与该技能前缀的字段 */
export type SkillPendingContext<K extends string> = Pick<
    PendingContext,
    Extract<keyof PendingContext, SharedPendingKey | `${K}_${string}`>
>

/**
 * 按技能 id 收窄上下文字段；运行时仍复用 pendingCtx()，不改变字段形状。
 * 用于已按 `<skillId>_<语义>` 前缀化的技能族，字段拼错或串到别的技能会在编译期报错。
 */
export function skillPendingCtx<K extends string>(
    pending: { context?: Record<string, unknown> } | null | undefined,
    _skillId: K,
): SkillPendingContext<K> {
    return pendingCtx(pending) as SkillPendingContext<K>
}




