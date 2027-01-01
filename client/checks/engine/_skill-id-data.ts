/**
 * 技能 id 的登记表：`_skill-id-check` 与 `_pending-coverage-check` 共用。
 *
 * 两个检查覆盖的是同一组 id 的两件事：
 *   - 每个书写位置（skillId / hasSkill / register*）都能归属到一个技能或机制；
 *   - 每个询问（skillId 写进 pending）都能找到处理它的分支。
 * 登记表放这里，避免「新增子阶段只在一个检查里加了一行」导致两边口径分叉。
 */

/** 子阶段/分段询问的后缀：`<skillId>_<后缀>` */
export const PHASE_SUFFIXES = new Set([
    '1', '2', '3', '4', 'action', 'adjust', 'after', 'again', 'apply', 'ask', 'atk', 'backfire', 'black',
    'buff', 'choice', 'choose', 'cleanup', 'continue', 'convert', 'cost', 'damage', 'declare',
    'trigger', 'turnend',
    'death', 'def', 'discard', 'draw', 'draw4', 'duel', 'dying', 'effect', 'end', 'end_card', 'end_finish', 'end_holder',
    'end_target', 'equal', 'expire', 'extra', 'field', 'finish', 'flip', 'free', 'front', 'gain', 'after_slash',
    'give', 'guard', 'heal', 'holder', 'in', 'invalid', 'item', 'jie', 'join', 'keep', 'kind', 'limit', 'lose', 'mode',
    'move', 'mouyi', 'name', 'negate', 'next', 'opp', 'option', 'other', 'penalty', 'pick', 'place', 'range',
    'recast', 'record', 'red', 'remove', 'remove_pick', 'respond', 'resume', 'return', 'reveal', 'reuse', 'reuse_target', 'reward', 'self', 'settle', 'sha',
    'secret', 'show', 'skip', 'slash', 'slash_target', 'start', 'start_give', 'suit', 'swap', 'target', 'targets',
    'top', 'trick_target', 'use', 'use_next', 'use_target', 'attacker', 'victim', 'wine', 'wuzhong', 'yin',
    // SP诸葛亮【燔心】：令他人获得“狂暴”“无谋”后，移去其“暴怒”并摸牌的子阶段
    'take',
    // 吴懿【识变】②：额外指定目标那张牌的结算（与主询问分开，避免覆盖原牌的目标结算）
    'extra_resolve',
    // 界刘备【仁德】：视为使用【借刀杀人】的两段目标选择
    'jiedao_first', 'jiedao_second',
    // 凝准（凌烈）移牌三步窗口：来源 / 去向 / 具体牌；纵横（SP蒋干）查看后选获得牌
    'src', 'dest', 'card', 'gain_card',
    // 甘宁（奋威/遁世授技）、曹芳（景居响应段）、族陈群（伤害排序）、SP蔡文姬（弃牌续接）、
    // 星张辽（魏风获得选牌）、族钟琰（贯古计数）子阶段
    'grant_skill', 'response_use', 'damage_order', 'discard_resume', 'gain_pick', 'guangu_count',
    // 族钟琰【观骨】选定观看张数后的确认阶段（基技能 zhongyan_zu_guangu + 后缀）
    'count',
    // 技能发动前的确认窗口（如界简雍【纵适】：赢拿较小牌/没赢收回自己的拼点牌）
    'confirm',
])

/** 不属于任何武将技能的机制 id */
export const MECHANIC_IDS = new Map<string, string>([
    ['equip_double_swords', '雌雄双股剑：武器效果询问'],
    ['equip_green_dragon', '青龙偃月刀：武器效果询问'],
    ['equip_ice_sword', '寒冰剑：武器效果询问'],
    ['equip_kylin_bow', '麒麟弓：武器效果询问'],
    ['equip_kylin_bow_auto', '麒麟弓：命中后自动结算'],
    ['equip_stone_axe', '贯石斧：武器效果询问'],
    ['equip_zhuque_chain', '朱雀羽扇：武器效果询问'],
    ['extra_target_use', '额外目标（方天画戟等）确认'],
    ['jiaozhao_declare', '矫诏：声明牌名'],
    ['pindian', '拼点流程'],
    ['pindian_pick', '拼点：选牌'],
    ['stab_discard', '刺【杀】：被闪抵消后弃一张手牌（弃不出则此闪无效）'],
    ['tie_chain_transmit', '铁索连环：属性伤害的传导结算（濒死之后执行）'],
    ['shangshi_deferred_draw', '失去手牌/已损失体力变化触发伤逝时，把随后的摸牌排到伤逝之后'],
    ['shefu_resume', '设伏打断乱武/借刀杀人后的流程续接'],
    // 宝物牌【玉玺】：视为使用【知己知彼】时的选目标询问，属于装备效果而不是武将技能
    ['yuxi_zhibi_target', '玉玺：视为使用【知己知彼】的选目标询问'],
    ['zhaogu_mirror', '照骨镜：出牌阶段结束时展示牌并视为使用的询问'],
    ['ex_yiyi_dailao', '以逸待劳：目标弃置两张牌的选牌询问（扩展锦囊效果，不是武将技能）'],
    // Roguelike 模式的扩展牌（树上开花 / 水淹七军 / 趁火打劫 / 推心置腹 / 兵临城下）的
    // 结算询问，属于牌的效果而不是任何武将的技能
    ['rogue_shushang', '树上开花：结算选牌'],
    ['rogue_shuiyan', '水淹七军：结算确认'],
    ['rogue_chenhuo', '趁火打劫：结算确认'],
    ['rogue_tuixin', '推心置腹：选牌'],
    ['rogue_tuixin_give', '推心置腹：交出选中的牌'],
    ['rogue_binglin_next', '兵临城下：下一张牌的结算询问'],
    // 董昭【妙略】发给自己的衍生锦囊【瞒天过海】的结算询问：属于牌的效果而不是武将技能，
    // 与上面 roguelike 扩展牌同一口径（`dongzhao_mantian` 不是技能 id，所以也不走子阶段后缀）
    ['dongzhao_mantian_pick', '瞒天过海：取目标一张牌'],
    ['dongzhao_mantian_give', '瞒天过海：把取到的牌交给目标'],
    // 管辂【稽疑】的六个子询问：技能本体是 guanlu_jiyi，这些只是它弹出的步骤
    ['guanlu_jiyi_again', '稽疑：赢了之后是否继续拼点'],
    ['guanlu_jiyi_target', '稽疑：选择继续拼点的对象'],
    ['guanlu_jiyi_effect', '稽疑：选择一张拼点牌作为效果'],
    ['guanlu_jiyi_target_card', '稽疑：选择一张拼点牌取目标'],
    ['guanlu_jiyi_judge_suit', '稽疑：由拼点赢家选【闪电】判定牌花色'],
    ['guanlu_jiyi_judge_value', '稽疑：由拼点赢家选【闪电】判定牌点数'],
    ['guanlu_jiyi_damage', '稽疑：受伤后是否拼点'],
    // 技能内部的「弃一张牌」选牌询问：技能本体另有 id，这两条只是它弹出的子阶段
    ['zhangliao_shen_cuxi_pay', '神张辽·猝袭：弃置一张牌的选牌询问'],
    ['simayi_shen_wansha_fenjian', '神司马懿·完杀：濒死求桃时改判是否完杀的选牌询问'],
    ['caiwenji_jie_beige_pay', '界蔡文姬·悲歌：弃一张牌的选牌询问'],
    ['qingxi_discard', '轻袭：弃到手牌数与目标相同的选牌询问'],
    ['chenqun_shi_faen_extra_discard', '法恩追加项：令持有者弃一张牌的选牌询问'],
    ['zelie_extra_discard', '泽烈：额外弃置一张牌的选牌询问'],
    ['xunyu_funing_discard', '抚宁：手牌调整至体力上限的选牌询问'],
    ['chenqun_zu_damage_order', '族陈群【革制】【明典】同时触发时的结算顺序确认'],
    ['caiwenji_sp_discard_resume', 'SP蔡文姬【默识】弃牌后继续结算的续接询问'],
])

/**
 * 不是技能、但会通过 skillId 字段传递的询问（选势力等）。
 * 这类 id 在武将定义里查不到是正常的；新增前先确认真的是「不是技能的询问」，
 * 否则就是又一处「注册了但武将没有此技能」的死代码。
 */
export const NON_SKILL_IDS = new Map<string, string>([
    ['setup_kingdom', '势力技武将的开局选势力询问（闪张辽/闪张郃/承许攸），不是技能'],
])
