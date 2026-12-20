/**
 * 结算途中的临时标记。
 *
 * 一批技能需要在「这张牌 / 这个角色」上挂一次性状态：无距离、本回合不计入次数、
 * 已造成过伤害、横锋的发起者与目标、九连环的剩余目标数……这些标记由引擎在结算
 * 过程中写入、结算完删除，既不显示给玩家，也不是武将或牌的固有属性。
 *
 * 过去它们一律用 `(card as any).xxx` / `(general as any).xxx` 读写：拼错字段名不会报错，
 * 字段改名也不会被 tsc 发现，而这类标记漏读的后果是技能静默失效（肉林就是栽在这里）。
 * 这里用模块扩展把它们声明出来，读写都走普通属性访问，拼错即编译失败。
 */
import type { CardCategory, CardSuit } from 'sgsoffline-shared'

/** 谋溃（麹义）：一张【杀】上记录的「谁对谁宣告过哪一项」 */
export interface MoukuiJingMark {
    ownerIdx: number
    targetIdx: number
    mode: 'draw' | 'discard' | 'both'
}

declare module 'sgsoffline-shared' {
    interface Card {
        /** 此牌无距离限制（奔袭、奇才等） */
        noRange?: boolean
        /** 此牌不计入本回合的使用次数（流兵、咆哮等） */
        noAttackLimit?: boolean
        /** 此牌已经造成过伤害（谋溃、侵凌按此结算） */
        didDamage?: boolean
        /** 侻失（彭羕）：本次使用是否已造成伤害（用于第三次未造成伤害后封印嚣翻） */
        __tuishiPending?: boolean
        __tuishiHit?: boolean
        /** 九连环：还需要依次结算的目标数 */
        __ljPending?: number
        /** 花色视为（流兵：第一张【杀】视为方块） */
        suitOverride?: CardSuit
        /** 合击：发起者在场上的下标 */
        __hejiUser?: number
        /** 合击：待依次结算的目标下标 */
        __hejiTargets?: number[]
        /** 此牌不能被【闪】响应（诈降等） */
        unavoidable?: boolean
        /** 横锋：发起者在场上的下标 */
        tanfengOwner?: number
        /** 横锋：目标在场上对的下标 */
        tanfengTarget?: number
        /** 此牌造成的伤害无视防具（青釭剑、贯石斧等虚拟牌） */
        ignoreArmor?: boolean
        /** 流矢（曹性）：伤害成立时目标手牌上限-1 */
        liushi?: boolean
        /** 矫诏：被视为此牌之前的原始牌 */
        jiaozhaoOriginal?: Card
        /** 谋溃：记录在【杀】上的宣告 */
        __moukuiJing?: MoukuiJingMark[]
        /** 透髓（成济）：抵消此【杀】所需的【闪】数 */
        requiredDodges?: number
        /** 同协（赵俨）：这张【杀】的唯一目标，结算结束后触发同协后续 */
        __tongxieTarget?: number
        /** 誓仇（SP马超）：这张【杀】的使用者下标与已造成的伤害 */
        __shichou?: { user: number; damage: number }
        /** 绮胄（势贺齐）：此牌被标记为“应机”牌 */
        yingji?: boolean
        /** 诛佞（刘永）：此牌被标记为“隙” */
        liuyongXi?: boolean
        /** 狩虎（凌烈）：因此获得、使用时无次数限制的牌 */
        linglieFreeUse?: boolean
        /** 事尊（SP朱绩）：已作为额外结算再次结算过，避免递归触发 */
        zhujiSpShizunExtraDone?: boolean
        /** 事尊（SP朱绩）：此牌已经触发过询问，避免同一张牌重复触发 */
        zhujiSpShizunAsked?: boolean
        /** 此牌结算时记录的目标下标（供结算后钩子读取） */
        resolvedTargetIndices?: number[]
        /** 此牌是否由手牌使用（cardIdx >= 0） */
        usedFromHand?: boolean
        /** 此牌造成的伤害无伤害来源 */
        noDamageSource?: boolean
        /** 寅君（曹轶）：视为使用的无伤害来源【杀】 */
        caoyiYinjunVirtual?: boolean
        /** 豪义（谋张绣）：此牌本回合实际造成过伤害（伤害结算时写入回合号） */
        dealtDamageTurn?: number
    }

    interface GeneralInstance {
        /** 求援（界伏皇后）：本次用牌被强行追加的目标下标——它由伏皇后指定，
         *  不是使用者自选的额外目标，因此不受【短兵】距离1之类“自选额外目标”的约束 */
        xuanqiuForcedTarget?: number
        /** 盈门/评鉴（界许劭）：本阶段已用过的技能类别，防止同类重复 */
        yingyuanCategories?: CardCategory[]
        /** 流兵（界徐盛）：本回合已经用过的回合序号 */
        liubingTurn?: number
        /** 审时（谋法正）：当前是否为阴 */
        shenshiYin?: boolean
        /** 审时（阴）：交给对方的牌，用于回合结束时判断是否仍在其区域 */
        shenshiGiftCardId?: string
        shenshiGiftReceiverIndex?: number
        shenshiGiftTurn?: number
        /** 弘援（诸葛瑾）：待依次交牌的角色下标（与 GeneralInstance 上的同名字段同源） */
        hongyuanGiveQueue?: number[]
        /** 清忠（界陈群）：本回合的清忠状态是否生效 */
        qingzhongActive?: boolean
        /** 渐营②（界沮授）：已发动过的阶段键（出牌阶段限一次） */
        jianyingUsePhase?: string
        /** 雪恨（关银屏）：本回合已触发过伤害时机的回合序号 */
        xuehenTurn?: number
        /** 雪恨（关银屏）：被展示、只能当【杀】使用或打出的牌 id */
        xuehenCardIds?: string[]
        /** 武继（关银屏）：永久修改【雪恨】 */
        xuehenPermanent?: boolean
        /** 武继（关银屏）：阶段性修改【雪恨】所在的阶段键 */
        xuehenPhaseKey?: string
        /** 武继（关银屏）：修改期间因【雪恨】摸到的牌数（满 2 张改为永久） */
        xuehenModifyGain?: number
        /** 虎啸（关银屏）：本回合使用牌无距离限制的回合序号 */
        huxiaoNoRangeTurn?: number
        /** 放权（刘禅）：跳过出牌阶段的回合序号 */
        fangquanTurn?: number
        /** 生息（蒋琬-竞）：本局发动次数 */
        jiangwan_jing_shengxi_count?: number
        /** 应援（马良）：本回合已交给过其他角色的牌名 */
        yingyuanNames?: string[]
        /** 问计（刘琦）：本回合获得牌后，使用同类别牌不能被响应的类别列表 */
        liuqiWenjiCategories?: string[]
        /** 问计（刘琦）：类别列表对应的回合序号 */
        liuqiWenjiTurn?: number
        /** 问计（刘琦）：已弹过出牌阶段开始询问的出牌阶段序号 */
        liuqiWenjiStartSerial?: number
        /** 问卦（徐氏）：已发动过的「出牌阶段 + 当前角色」键（每名角色出牌阶段限一次） */
        xushiWenguaPhaseKeys?: string[]
        /** 奉贽（SP朱治）：本回合已对哪些角色发动过（键为 `${turnSerial}:${目标下标}`） */
        zhuzhiSpFengzhiKeys?: string[]
        /** 抑挫（仓慈）：本回合已发动过的回合序号 */
        cangciYicuoTurn?: number
        /** 清约（仓慈）：本回合已发动过的回合序号 */
        cangciQingyueTurn?: number
        /** 抑盈（董和）：本回合使用牌后须弃手牌否则无效的回合序号 */
        dongheYiyingTaxTurn?: number
        /** 抑盈（董和）：施加上一条标记的董和下标（记日志用） */
        dongheYiyingTaxOwner?: number
        /** 抚恤（董和）：该角色于本回合摸牌阶段外获得过牌的回合序号 */
        gainedOutsideDrawTurn?: number
        /** 装备区武器最近一次于本回合装备的回合序号（连弩信号用） */
        weaponEquipTurn?: number
        /** 闪袭（势贺齐）：已发动过的出牌阶段键（出牌阶段每名角色限一次） */
        heqiShiShanxiPhaseKey?: string
        /** 绮胄（势贺齐）：已标记过“应机”牌后，下次发动是否摸两张并标记（上次标到【杀】） */
        heqiShiQizhouBonus?: boolean
        /** 督佐（势程普）：因本技能交给角色的牌 id（这些牌获得时不触发督佐） */
        chengpuShiDuzuoIgnoreIds?: string[]
        // ── 乱斗池新批次 ──
        chenshiQingbeiRound?: number
        chenshiQingbeiSuits?: string[]
        linglieShouhuPhaseKey?: string
        linglieShouhuDistTargets?: { idx: number; turn: number }[]
        linglieShouhuOutRange?: number[]
        linglieNingzhunTurn?: number
        linglieNingzhunCount?: number
        linglieNingzhunUsed?: string[]
        linglieNingzhunRange?: number
        zhangrangTaoluanNames?: string[]
        zhangrangTaoluanSuitTurnKeys?: string[]
        zhangrangTaoluanDisabledTurn?: number
        zhangrangTaoluanEndLoseHp?: boolean
        zhangrangXingDuhaiSuitsByOwner?: Record<string, string[]>
        zhangrangXingLingsePhaseKey?: string
        duyuSpJianguoPhaseKeys?: string[]
        duyuSpQingshiTurn?: number
        gongsunduAnliaoTurn?: number
        gongsunduAnliaoCount?: number
        liuyongZhuningPhaseKeys?: string[]
        liuyongZhuningDoublePhaseKey?: string
        liuyongFengxiangTop?: number
        xuelingyunXialeiTurn?: number
        xuelingyunXialeiCount?: number
        xuelingyunAnzhiPhaseKey?: string
        xuelingyunAnzhiDisabledTurn?: number
        zhangxuanTongliPhaseKey?: string
        zhangxuanTongliCount?: number
        zhangxuanTongliAskedCardId?: string
        zhangxuanShezangRound?: number
        xunxuDiyinLostCount?: number
        xunxuDiyinPendingGain?: boolean
        xunxuBoqiaTurn?: number
        xunxuBoqiaNames?: string[]
        xunxuBoqiaBannedTurn?: number
        renwanJuanjiTurn?: number
        renwanJuanjiPhaseKey?: string
        renwanJuanjiCount?: number
        renwanJuanjiUsed?: string[]
        renwanRenshuangLastHp?: number
        renwanRenshuangRoundNames?: string[]
        // ── 乱斗池新批次（SP朱绩 / SP薛灵芸）──
        /** 事尊（SP朱绩）：本回合已触发/已使用的回合序号 */
        zhujiSpShizunTurn?: number
        /** 事尊：当前是否已有待响应的确认，避免同回合重复入队 */
        zhujiSpShizunPending?: boolean
        /** 胆卫（SP朱绩）：本回合首次成为目标的回合序号 */
        zhujiSpDanweiTurn?: number
        /** 巧织（SP薛灵芸）：以此法获得的牌 id；仍拥有此牌时技能失效 */
        xuelingyunSpQiaozhiGainedId?: string
        // ── 乱斗池新批次（孙翊 / 曹轶 / 徐馨 / 势曹真）──
        /** 激峭（孙翊）：置于武将牌上的“激峭”牌，直到出牌阶段结束 */
        sunyiJiqiaoCards?: Card[]
        /** 蜜饴（曹轶）：本回合已发动并记录的回合序号 */
        caoyiMiyiTurn?: number
        /** 蜜饴：本回合准备阶段选择的角色下标 */
        caoyiMiyiTargets?: number[]
        /** 蜜饴：本回合准备阶段执行过的选项（1回复 / 2伤害），结束阶段执行另一项 */
        caoyiMiyiFirstOption?: number
        /** 蜜饴：已入队结束阶段询问，防止重复 */
        caoyiMiyiEndAskedTurn?: number
        /** 寅君（曹轶）：本回合累计发动次数及所属回合 */
        caoyiYinjunTurn?: number
        caoyiYinjunCount?: number
        /** 寅君：本回合失效的回合序号（发动次数大于体力值后） */
        caoyiYinjunDisabledTurn?: number
        /** 育贤（徐馨）：本轮记录的花色顺序及所属轮 */
        xuxinYuxianSuits?: string[]
        xuxinYuxianRound?: number
        /** 伺锋（势曹真）：扣置在该角色武将牌上的“伺锋”牌 */
        caozhenShiSifeng?: Card[]
        /** 伺锋：该角色回合结束时已询问过，防止重复 */
        caozhenShiSifengEndTurn?: number
        // ── 乱斗池新批次（吕玲绮 / 陶谦 / 谋张绣 / 曹嵩 / 曹宪 / 管宁）──
        /** 帼武（吕玲绮）：本阶段可额外指定的目标数（0/2） */
        lvlingqiGuowuExtraTargets?: number
        /** 义襄（陶谦）：已因第一张牌减免过伤害的回合序号/牌 id */
        taoqianYixiangTurn?: number
        /** 揖让（陶谦）：已发动过的回合序号 */
        taoqianYirangTurn?: number
        /** 附袭（谋张绣）：每名其他角色回合只能问一次，记录最近询问的回合号 */
        mouzhangxiuFuxiTurn?: number
        /** 礼赂（曹嵩）：上一次以此法给出的牌数 */
        caosongLiluLastGiven?: number
        /** 翊正（曹嵩）：结束阶段选定的目标下标；仅到曹嵩下回合开始 */
        caosongYizhengTarget?: number
        /** 灵犀（曹宪）：置于武将牌上的“翼”牌 */
        caoxianYiCards?: Card[]
        /** 灵犀：本阶段是否已询问过（阶段 key） */
        caoxianLingxiPhaseKey?: string
        /** 知否（曹宪）：本回合发动次数与已选选项 */
        caoxianZhifouTurn?: number
        caoxianZhifouCount?: number
        caoxianZhifouOptions?: number[]
        /** 遁世（管宁）：本回合是否已发动、本次视为使用的牌名 */
        guanningDunshiTurn?: number
        guanningDunshiCardName?: string
        /** 遁世：当前回合角色下标与待生效的“下次造成伤害” */
        guanningDunshiActiveIndex?: number
        guanningDunshiPendingDamageTurn?: number
        guanningDunshiEffectDoneTurn?: number
        /** 遁世：选择过选项3的次数、已删除的牌名 */
        guanningDunshiOpt3Count?: number
        guanningDunshiDeletedNames?: string[]
        // ── 乱斗池新批次（庞宏 / 夏侯杰）──
        /** 评骘（庞宏）：转换技形态，true/undefined=阳，false=阴 */
        panghongPingzhiYang?: boolean
        /** 评骘：上次发动所在阶段键与回合序号 */
        panghongPingzhiLastPhaseKey?: string
        panghongPingzhiUsedTurn?: number
        /** 评骘：等待本次结算是否造成伤害的观察窗口 */
        panghongPingzhiWatchMode?: 'yang' | 'yin'
        panghongPingzhiWatchCardId?: string
        panghongPingzhiWatchActorIndex?: number
        panghongPingzhiWatchTurn?: number
        panghongPingzhiWatchDamaged?: boolean
        /** 刚简（庞宏）：本回合被展示过的牌数 */
        panghongShownTurn?: number
        panghongShownCount?: number
        /** 裂胆（夏侯杰）：“裂”标记数 */
        xiahoujieLieMarks?: number
        /** 壮胆（夏侯杰）：裂胆失效直到夏侯杰下个回合结束 */
        xiahoujieLiedanDisabled?: boolean
    }
}
