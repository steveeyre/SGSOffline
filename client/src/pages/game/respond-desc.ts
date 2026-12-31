/**
 * 中央横幅的一句话说明：现在在等**谁**做**什么**。
 *
 * 从 `GamePage` 搬来的纯查表（60 余个 `ResponseType` → 中文短句）。它原先是一段 70 行的内联 IIFE，
 * 夹在中央区的 JSX 里；查表与渲染无关，放在这里可以直接被测试和复用（右侧操作条也用同一套措辞）。
 *
 * 惯例：句子以「等待 / 选择 / 是否」开头时主语是 `whoName`，不要写成“你”以外的视角以外的描述——
 * 观战与分屏共用同一份文案。
 */
import { ResponseType, type Faction, type GeneralClientView, type PendingResponse } from 'sgsoffline-shared'
import { GENERAL_NAMES } from './display-parts'
import { pendingCtx } from '../../engine/pending-context'

export interface PendingResponseDescInput {
    pendingResponse: PendingResponse
    generals: GeneralClientView[]
    myFaction: Faction | null
    /** 欢乐成双用「同阵营阵亡补偿」，其它模式用「阵亡奖励」 */
    isPair: boolean
    /** 翦灭（界张春华）的发动者名：这条不是「是否发动」，不能把对方的选择写进提示 */
    jianmiePromptOwner: string | null
}

export function pendingResponseDescOf(input: PendingResponseDescInput): string {
    const { pendingResponse, generals, myFaction, isPair, jianmiePromptOwner } = input
    const who = generals[pendingResponse.targetGeneralIndex]
    const isMe = who?.faction === myFaction
    const whoName = isMe ? '你' : (GENERAL_NAMES[who?.generalId ?? ''] ?? '对方')
    const ctx = pendingCtx(pendingResponse)
    const selectParts = [
        ctx?.targetSelectOnActivate || Object.keys((ctx?.optionTargetCandidates as Record<string, unknown> | undefined) ?? {}).length > 0 ? '目标' : '',
        ctx?.cardSelectOnActivate || Object.keys((ctx?.optionCardCounts as Record<string, unknown> | undefined) ?? {}).length > 0 ? '牌' : '',
    ].filter(Boolean)
    const descMap: Record<string, string> = {
        [ResponseType.PEACH_SAVE_ASK]: `濒死！等待${whoName}出【桃】救援`,
        [ResponseType.DODGE]: `等待${whoName}出【闪】`,
        [ResponseType.ATTACK_DUEL]: `等待${whoName}出【杀】（决斗）`,
        [ResponseType.JUDGE_INTERVENE]: `等待${whoName}修改判定牌（鬼才/缓释/鬼道）`,
        [ResponseType.SKILL_ACTIVATE_CONFIRM]: ctx?.caopi_jie_fangzhu_stage === 'choice'
            || ctx?.simayi_shen_fangzhu_stage === 'choice'
            // 放逐的第二段是「你选哪一项」，不是「是否发动」：目标已经定了，别再问一次发动
            ? `${whoName}：${ctx?.description ?? '选择一项'}`
            : jianmiePromptOwner
                ? `【${jianmiePromptOwner}】发动技能【翦灭】`
                : selectParts.length > 0
                    ? `${whoName}：请选择${selectParts.join('和')}后发动【${ctx?.skillName ?? '技能'}】`
                    : `${whoName}：是否发动【${ctx?.skillName ?? '技能'}】`,
        [ResponseType.SKILL_FANJIAN_SUIT]: `等待${whoName}猜花色（反间）`,
        [ResponseType.SKILL_GANGLIE_CHOICE]: `等待${whoName}选择（刚烈）`,
        [ResponseType.SKILL_GANGLIE_TARGET]: `等待${whoName}选择刚烈的判定对象`,
        [ResponseType.SKILL_FANJIAN_CHOICE]: `等待${whoName}选择（反间）`,
        [ResponseType.SKILL_QIANXI_PICK]: `等待${whoName}弃牌并选择目标（潜袭）`,
        [ResponseType.SKILL_DIANHU_TARGET]: `等待${whoName}选择点虎目标`,
        // 奇策 / 天妒 / 妙弦 是「视为使用一张普通锦囊牌」；并驱是「声明一种普通锦囊牌」
        [ResponseType.SKILL_QICE_PICK]: ctx?.skillId === 'zhugeliang_sp_bingqu_declare'
            || /声明/.test(String(ctx?.description ?? ''))
            ? `${whoName}：声明一种普通锦囊牌`
            : `${whoName}：视为使用一张普通锦囊牌`,
        [ResponseType.SKILL_YIJI_DISTRIBUTE]: `等待${whoName}分配遗计牌`,
        [ResponseType.SKILL_TIAOXIN_RESPONSE]: `等待${whoName}出杀（挑衅）`,
        [ResponseType.SKILL_LUANWU_RESPONSE]: `等待${whoName}出杀或放弃（乱武）`,
        [ResponseType.SKILL_LUANWU_PICK_TARGET]: `等待${whoName}选择杀的目标（乱武）`,
        [ResponseType.SKILL_LUANWU_EXTRA_SLASH]: `${whoName}：乱武 — 视为使用一张无距离限制的【杀】`,
        [ResponseType.HARVEST_PICK]: `等待${whoName}从五谷丰登中选牌`,
        [ResponseType.AOE_DODGE]: `等待${whoName}出闪（万箭齐发）`,
        [ResponseType.AOE_ATTACK]: `等待${whoName}出杀（南蛮入侵）`,
        [ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE]: `${whoName}：弃1手牌或让对方摸1牌（雌雄双股剑）`,
        [ResponseType.EQUIP_KYLIN_BOW_CHOICE]: ctx?.equip_kylin_bow_afterDamage
            ? `${whoName}：弃1张手牌并弃目标同花色装备（麒麟弓）`
            : `${whoName}：选择弃目标哪匹马（麒麟弓）`,
        [ResponseType.EQUIP_ICE_SWORD_PICK]: `${whoName}：选择弃目标的牌（寒冰剑）`,
        [ResponseType.TRICK_TARGET_CARD_PICK]: `${whoName}：${ctx.trickType === 'xuanbei'
            ? '选择令其当【杀】对你使用的牌（选备）'
            : `${ctx.label ? `【${ctx.label}】` : ''}选择${ctx.trickType === 'dismantle' ? '弃' : '拿'}目标的哪张牌`}`,
        [ResponseType.BORROW_SWORD_RESPONSE]: `${whoName}：出杀或交出武器（借刀杀人）`,
        [ResponseType.SKILL_TUXI_CHOOSE]: `${whoName}：选择至多2名角色获取手牌（突袭）`,
        [ResponseType.SKILL_SHENSU_TARGET]: `${whoName}：选择神速杀的目标`,
        [ResponseType.SKILL_SHENSU_EQUIP]: `${whoName}：选择弃哪件装备（神速二）`,
        [ResponseType.SKILL_FANKUI_PICK]: `${whoName}：选择获取伤害来源的一张牌（反馈）`,
        [ResponseType.SKILL_GUANXING_ARRANGE]: `${whoName}：${ctx?.mode === 'yanjiao' ? '严教 — 将亮出的牌分成等和两组并分配给双方' : ctx?.mode === 'qianlong' ? '潜龙 — 选择获得的牌并排列牌堆底' : ctx?.mode === 'aocai' ? '傲才 — 观看牌堆顶并选择一张可用的【闪】' : '观星 — 排列牌堆顶/底'}`,
        [ResponseType.SKILL_YINGHUN_CHOOSE]: `${whoName}：英魂 — 选一名角色和模式`,
        [ResponseType.SKILL_TIANXIANG_CHOOSE]: `${whoName}：天香 — 选择转移伤害的目标`,
        [ResponseType.SKILL_TIANXIANG_OPTION]: `${whoName}：天香 — 选择后续效果`,
        [ResponseType.SKILL_KUANGGU_CHOICE]: `${whoName}：狂骨 — 回复体力或摸牌`,
        [ResponseType.SKILL_QIMOU_HP]: `${whoName}：奇谋 — 选择失去的体力数`,
        [ResponseType.SKILL_QIANLONG_JUE]: `${whoName}：决讨 — 选择失去的“决”数`,
        [ResponseType.SKILL_LIULI_REDIRECT]: `${whoName}：流离 — 选择杀的转移目标`,
        [ResponseType.SKILL_YINGHUN_DISCARD]: `${whoName}：英魂 — 弃${ctx.discardCount ?? 1}张牌（手牌/装备）`,
        [ResponseType.SKILL_LEIJI_TARGET]: `${whoName}：雷击 — 选择令哪名角色判定（可放弃）`,
        [ResponseType.SKILL_ZHONGYONG_GIVE]: `${whoName}：忠勇 — 选择一名角色交出牌`,
        [ResponseType.SKILL_ZHONGYONG_SLASH]: `${whoName}：忠勇 — 可选择一张【杀】指定目标`,
        [ResponseType.SKILL_SHUOMENG_TARGET]: `${whoName}：说盟 — 选择拼点对象`,
        [ResponseType.SKILL_SHUOMENG_CARD]: `${whoName}：说盟 — 选择拼点用的手牌`,
        [ResponseType.SKILL_MIJI_GIVE]: `${whoName}：秘计 — 选择交牌对象与手牌`,
        [ResponseType.SKILL_QIZHI_TARGET]: `${whoName}：奇制 — 选择弃置谁的一张牌`,
        [ResponseType.SKILL_DUFENG_CHOICE]: `${whoName}：独锋 — 失去体力或废除装备栏`,
        [ResponseType.SKILL_JINQU_DISCARD]: `${whoName}：进趋 — 选择弃置的手牌`,
        [ResponseType.SKILL_CHOOSE_TARGET]: `${whoName}：选择技能目标`,
        [ResponseType.SKILL_GIVE_CARDS]: `${whoName}：选择要交给对方的牌`,
        // 询问自己带了 description 就用它：「观看某人的手牌，秘密选择一张」这类说明
        // 比笼统的“选择一张牌”更像是让人知道自己在选什么
        [ResponseType.SKILL_PICK_CARD]: ctx?.description ? `${whoName}：${ctx.description}` : `${whoName}：选择一张牌`,
        // 横征：从对方「区域」拿一张，同一句 description 由引擎给（含角色名）
        [ResponseType.SKILL_AREA_PICK]: ctx?.description ? `${whoName}：${ctx.description}` : `${whoName}：选择对方区域内的一张牌`,
        [ResponseType.LANDLORD_REWARD]: `${whoName}：${isPair ? '同阵营阵亡补偿' : '阵亡奖励'} — 摸两张牌或回复1点体力`,
        [ResponseType.FOUR_MULLIGAN]: ctx?.description ? `${whoName}：${ctx.description}` : `等待${whoName}置换起始手牌`,
        [ResponseType.BLOODY_REPLACE_GENERAL]: `${whoName}：血战到底 — 从备选池选择一名新武将上场`,
        [ResponseType.BLOODY_KEEP_HAND]: `${whoName}：血战到底 — 选择至多 5 张手牌保留`,
    }
    return descMap[pendingResponse.type] ?? `等待${whoName}响应`
}
