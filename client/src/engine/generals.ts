import {
    GeneralDefinition,
    SkillDefinition,
    SkillType,
    SkillTrigger,
    type GeneralPoolVersion,
} from 'sgsoffline-shared'

export type { GeneralPoolVersion }

/**
 * 2013经典版
 */
export const GENERALS: GeneralDefinition[] = [
    // ══════════════════════════════════════════
    // 2013 经典版（32 名）
    // ══════════════════════════════════════════

    // ── 辅助（5 名）──
    {
        id: 'guojia', name: '郭嘉', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guojia_tiandu', name: '天妒',
                description: '你的判定牌生效后，你可获得此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'guojia_yiji', name: '遗计',
                description: '你受到1点伤害后，可观看牌堆顶两张牌，分别交给任意角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'liubei', name: '刘备', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [{
            id: 'liubei_rende', name: '仁德',
            description: '出牌阶段，你可将若干张手牌给予其他角色。每通过此技能给出第二张牌时，回复1点体力。',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
        }, {
            id: 'liubei_jijiang', name: '激将',
            description: '主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END, commanderOnly: true,
        }],
    },

    {
        id: 'xiaoqiao', name: '小乔', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'xiaoqiao_tianxiang', name: '天香',
                description: '当你受到伤害时，你可以弃置一张♥手牌并选择一名其他角色。若如此做，你将此伤害转移给该角色，然后其摸X张牌（X为该角色已损失的体力值）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'xiaoqiao_hongyan', name: '红颜',
                description: '锁定技，你的♠牌视为♥牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhugejin', name: '诸葛瑾', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhugejin_huanshi', name: '缓释',
                description: '当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你打出此牌代替判定牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'zhugejin_hongyuan', name: '弘援',
                description: '摸牌阶段，你可以少摸一张牌，令至多两名其他角色各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'zhugejin_mingzhe', name: '明哲',
                description: '当你于回合外因使用、打出或弃置而失去一张红色牌时，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'simayi', name: '司马懿', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'simayi_fankui', name: '反馈',
                description: '你受到1点伤害后，可获得伤害来源的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'simayi_guicai', name: '鬼才',
                description: '一名角色的判定牌生效前，你可打出一张手牌代替之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
        ],
    },

    // ── 牌差（7 名）──
    {
        id: 'huanggai', name: '黄盖', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'huanggai_jiangji', name: '将计',
            description: '锁定技，游戏开始时，你从以下两个技能中选择一个获得：苦肉、诈降',
            type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
        }],
        grantedSkills: [
            {
                id: 'huanggai_kurou', name: '苦肉',
                description: '出牌阶段，你可以失去1点体力，然后摸两张牌',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'huanggai_jiangji_zhaxiang', name: '诈降',
                description: '①出牌阶段限一次，你可以弃置一张牌，失去1点体力；②锁定技，当你失去1点体力后，你摸三张牌，然后若此时是你的出牌阶段，你本阶段：使用红色【杀】无距离限制且不能被【闪】响应、使用【杀】的次数上限+1',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhangliao', name: '张辽', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'zhangliao_tuxi', name: '突袭',
            description: '摸牌阶段，你可以放弃摸牌，改为获得至多两名角色的各一张手牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
        }],
    },

    {
        id: 'huangyueying', name: '黄月英', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'huangyueying_jizhi', name: '集智',
                description: '当你使用一张非延时锦囊牌时，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'huangyueying_qicai', name: '奇才',
                description: '锁定技，你使用锦囊牌无距离限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunquan', name: '孙权', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'sunquan_zhiheng', name: '制衡',
            description: '出牌阶段限一次，你可弃置若干张牌，然后摸等量的牌。',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
        }, {
            id: 'sunquan_renneng', name: '任能',
            description: '主公技，其他吴势力角色的出牌阶段，其可以将装备区的一张牌交给你。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET, commanderOnly: true,
        }],
    },

    {
        id: 'zhenji', name: '甄姬', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhenji_luoshen', name: '洛神',
                description: '准备阶段，你可以进行判定，若结果为黑色，你获得此牌并可重复此流程。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhenji_qingguo', name: '倾国',
                description: '你可以将一张黑色手牌当【闪】使用或打出。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'jiangwei', name: '姜维', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'jiangwei_tiaoxin', name: '挑衅',
                description: '出牌阶段限一次，指定一名你在其攻击范围内的角色，该角色须对你使用一张【杀】，否则你弃其一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'jiangwei_zhiji', name: '志继',
                description: '觉醒技，准备阶段，若你没有手牌，你须回复1点体力或摸两张牌，然后减1点体力上限，获得技能"观星"。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        // 衍生技：志继觉醒后获得（定义属诸葛亮）
        grantedSkills: [
            {
                id: 'zhugeliang_guanxing', name: '观星',
                description: '准备阶段，观看牌堆顶X张牌（X为存活角色数，最多5），以任意顺序置于牌堆顶或底。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhouyu', name: '周瑜', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhouyu_yingzi', name: '英姿',
                description: '锁定技，摸牌阶段你多摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'zhouyu_fanjian', name: '反间',
                description: '出牌阶段限一次，令一名其他角色选择一种花色，然后该角色获得你的一张手牌并展示之，若花色不同则你对其造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 菜刀（6 名）──
    {
        id: 'zhangfei', name: '张飞', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [{
            id: 'zhangfei_paoxiao', name: '咆哮',
            description: '锁定技，你使用【杀】不计入次数限制。',
            type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
        }],
    },

    {
        id: 'xiahouyuan', name: '夏侯渊', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'xiahouyuan_shensu', name: '神速',
            description: '可选一至两项：①跳过判定和摸牌阶段；②跳过出牌阶段弃一张装备牌。每选一项视为对一名角色使用一张无距离限制的【杀】。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
        }],
    },

    {
        id: 'guanyu', name: '关羽', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'guanyu_wusheng', name: '武圣',
                description: '你可以将一张红色牌当【杀】使用或打出；你使用♦【杀】无距离限制。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'guanyu_zhongyi', name: '忠义',
                description: '限定技，出牌阶段，你可以在任意名己方角色武将上各放置一张牌，然后摸等量张牌。武将牌上有“忠义”牌的角色使用【杀】无视目标防具，且下一次【杀】造成的伤害+1。此【杀】结算完毕后，将“忠义”牌置入弃牌堆。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'lvbu', name: '吕布', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [{
            id: 'lvbu_wushuang', name: '无双',
            description: '锁定技，你使用【杀】时目标需打出两张【闪】才能抵消；你使用/成为【决斗】目标时，对方每次需打出两张【杀】。',
            type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
        }],
    },

    {
        id: 'machao', name: '马超', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'machao_mashu', name: '马术',
                description: '锁定技，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'machao_tieqi', name: '铁骑',
                description: '你使用【杀】指定目标后，可判定：红色则目标不能使用【闪】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'pangde', name: '庞德', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'pangde_mashu', name: '马术',
                description: '锁定技，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'pangde_jianchu', name: '鞬出',
                description: '当你使用【杀】指定其他角色为目标后，你可以弃置该角色的一张牌，若此牌不为基本牌，则其不能使用【闪】响应此【杀】，否则其获得此【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 直伤（2 名）──
    {
        id: 'jiaxu', name: '贾诩', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'jiaxu_wansha', name: '完杀',
                description: '锁定技，你的回合内，不处于濒死状态的其他角色不能使用【桃】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'jiaxu_luanwu', name: '乱武',
                description: '限定技，出牌阶段，你可令所有其他角色依次选择：对距离最近的另一名角色使用一张【杀】，或失去1点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'jiaxu_weimu', name: '帷幕',
                description: '锁定技，你不能被选择为黑色锦囊牌的目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'diaochan', name: '貂蝉', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'diaochan_lijian', name: '离间',
                description: '出牌阶段限一次，你可以弃置一张牌，依次选择两名男性角色，视为后者对前者使用一张【决斗】（此【决斗】可被【无懈可击】响应）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'diaochan_biyue', name: '闭月',
                description: '结束阶段，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // ── 控制（5 名）──
    {
        id: 'daqiao', name: '大乔', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'daqiao_guose', name: '国色',
                description: '你可将一张♦牌当【乐不思蜀】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'daqiao_liuli', name: '流离',
                description: '你成为【杀】的目标时，可弃置一张牌，将此【杀】转移给你攻击范围内的另一名角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'ganning', name: '甘宁', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'ganning_qixi', name: '奇袭',
            description: '你可将一张黑色牌当【过河拆桥】使用。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
        }],
    },

    {
        id: 'zhugeliang', name: '诸葛亮', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhugeliang_guanxing', name: '观星',
                description: '准备阶段，观看牌堆顶X张牌（X为存活角色数，最多5），以任意顺序置于牌堆顶或底。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhugeliang_kongcheng', name: '空城',
                description: '锁定技，若你没有手牌，你不能成为【杀】或【决斗】的目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'xuhuang', name: '徐晃', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xuhuang_duanliang', name: '断粮',
                description: '①你可以将一张黑色非锦囊牌当【兵粮寸断】使用；②你对距离为2的其他角色使用【兵粮寸断】无距离限制。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'wenpin', name: '文聘', maxHp: 4, gender: 'male', kingdom: 'wei',
        // 与文聘-竞（wenpin_jing）共用 wenpin_zhenwei
        skills: [
            {
                id: 'wenpin_zhenwei', name: '镇卫',
                description: '锁定技，对方角色计算与其他己方角色的距离时，始终+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 防御（4 名）──
    {
        id: 'caocao', name: '曹操', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'caocao_jianxiong', name: '奸雄',
            description: '你受到伤害后，可获得造成此伤害的牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
        }, {
            id: 'caocao_hengshuo', name: '横槊',
            description: '主公技，准备阶段，你可以对一名魏势力角色使用一张无距离限制的【杀】',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START, commanderOnly: true,
        }],
    },

    {
        id: 'xiahoudun', name: '夏侯惇', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'xiahoudun_ganglie', name: '刚烈',
            description: '你受到1点伤害后，可判定：非♥则伤害来源须弃两张手牌或受1点伤害。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
        }],
    },

    {
        id: 'sunce', name: '孙策', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunce_jiang', name: '激昂',
                description: '当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'sunce_hunzi', name: '魂姿',
                description: '觉醒技，准备阶段，若你的体力值为1，你减1点体力上限，然后获得技能"英姿"和"英魂"。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'sunce_lijun', name: '立军',
                description: '主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD, commanderOnly: true,
            },
        ],
        // 衍生技：魂姿觉醒后获得（定义属周瑜 / 孙坚）
        grantedSkills: [
            {
                id: 'zhouyu_yingzi', name: '英姿',
                description: '锁定技，摸牌阶段你多摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'sunjian_yinghun', name: '英魂',
                description: '准备阶段，若你已受伤，可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'sunjian', name: '孙坚', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'sunjian_yinghun', name: '英魂',
            description: '准备阶段，若你已受伤，可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
        }, {
            id: 'sunjian_polu', name: '破虏',
            description: '主公技，当吴势力角色杀死一名角色或死亡后，你可以令任意名角色各摸X+1张牌（X为你此前发动过此技能的次数）。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_KILLED, commanderOnly: true,
        }],
    },

    // ── 回复（3 名）──
    {
        id: 'huatuo', name: '华佗', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huatuo_jijiu', name: '急救',
                description: '你的回合外，你可以将一张红色牌当【桃】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'huatuo_qingnang', name: '青囊',
                description: '出牌阶段限一次，你可以弃置一张手牌，令一名已受伤的角色回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'sunshangxiang', name: '孙尚香', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'sunshangxiang_jieyin', name: '结姻',
                description: '出牌阶段限一次，你可弃置两张手牌并选择一名已受伤的男性角色，你与其各回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunshangxiang_xiaoji', name: '枭姬',
                description: '当你失去装备区里的一张牌时，你可摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    {
        id: 'zhaoyun_jing', name: '赵云-竞', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhaoyun_longdan', name: '龙胆',
                description: '你可将【杀】当【闪】使用或打出，也可将【闪】当【杀】使用或打出。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhaoyun_jiuzhu', name: '救主',
                description: '己方其他角色濒死时，若你体力值大于1，你可失去1点体力并弃一张牌，令其回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    // ══════════════════════════════════════════
    // 平衡版（48 个）
    // ══════════════════════════════════════════

    // ── 辅助（7 个）──
    {
        id: 'guojia_jie', name: '界郭嘉', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guojia_jie_tiandu', name: '天妒',
                description: '当你的判定牌生效后，你可以获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'guojia_jie_yiji', name: '遗计',
                description: '当你受到1点伤害后，你可以摸两张牌，然后你可以将至多两张手牌分配给其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'liubei_jie', name: '界刘备', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [{
            id: 'liubei_jie_rende', name: '仁德',
            description: '出牌阶段，你可以交给一名其他角色若干张手牌，然后若你此次给出了本阶段的第二张“仁德”牌，你可以视为使用一张基本牌',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
        }, {
            id: 'liubei_jie_jijiang', name: '激将',
            description: '主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END, commanderOnly: true,
        }],
    },

    {
        id: 'chengong', name: '陈宫', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chengong_mingce', name: '明策',
                description: '出牌阶段限一次，你可将一张装备牌或【杀】交给一名其他角色，然后其选择：视为对其攻击范围内由你指定的一名角色使用一张【杀】；或摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chengong_zhichi', name: '智迟',
                description: '锁定技，你于回合外受到伤害后，本回合【杀】和普通锦囊牌对你无效。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'sunqian', name: '孙乾', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'sunqian_qianya', name: '谦雅',
                description: '当你成为锦囊牌的目标后，你可以将任意张手牌交给一名其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'sunqian_shuomeng', name: '说盟',
                description: '出牌阶段结束时，你可以与一名角色拼点。若你赢，则你视为使用一张【无中生有】，否则其视为对你使用一张【过河拆桥】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // 小乔（xiaoqiao）：同 2013 经典版
    // 诸葛瑾（zhugejin）：同 2013 经典版
    {
        id: 'simayi_jing', name: '司马懿-竞', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'simayi_jing_guicai', name: '鬼才',
                description: '一名角色的判定牌生效前，你可以打出一张牌代替之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'simayi_jing_jiaozhao', name: '矫诏',
                description: '出牌阶段限一次，你可以将一张牌当任意基本牌使用。修改一：每轮限一次，你可以将一张牌当任意基本牌或普通锦囊牌使用。修改二：每轮限一次，你可以视为使用一张基本牌或普通锦囊牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'simayi_jing_cangqi', name: '藏器',
                description: '当你受到1点伤害后，你可以获得伤害来源的一张牌，并修改一次“矫诏”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    // ── 牌差（10 个）──
    // 黄盖（huanggai）：同 2013 经典版
    // 黄月英（huangyueying）：同 2013 经典版
    // 孙权（sunquan）：同 2013 经典版
    {
        id: 'lidian', name: '李典', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'lidian_xunxun', name: '恂恂',
                description: '摸牌阶段开始时，你可以观看牌堆顶四张牌，将其中两张以任意顺序置于牌堆顶，其余置于牌堆底。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'lidian_wangxi', name: '忘隙',
                description: '当你对其他角色造成1点伤害后，或受到其他角色造成的1点伤害后，你可以与其各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'zhouyu_jie', name: '界周瑜', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhouyu_jie_yingzi', name: '英姿',
                description: '锁定技，摸牌阶段你多摸一张牌；弃牌阶段，你改为调整手牌至三张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'zhouyu_jie_fanjian', name: '反间',
                description: '出牌阶段限一次，你可以展示一张手牌，将其交给一名其他角色并令其本回合非锁定技失效，然后其选择一项：1.展示所有手牌并弃置与其花色相同的所有牌（至少两张）；2.失去1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'huangquan', name: '黄权', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huangquan_dianhu', name: '点虎',
                description: '锁定技，游戏开始前，你令一名敌方角色获得“筹进”标记。每回合限两次，己方角色对拥有“筹进”标记的角色造成伤害后摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'huangquan_jianji', name: '谏计',
                description: '出牌阶段限一次，你可以令一名其他角色摸一张牌，然后其可以使用该牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // 甄姬（zhenji）：同 2013 经典版
    {
        id: 'guyong', name: '顾雍', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'guyong_shenxing', name: '慎行',
                description: '出牌阶段，你可以弃置两张牌，然后摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'guyong_bingyi', name: '秉壹',
                description: '结束阶段，你可以展示所有手牌。若你的手牌颜色均相同，你令至多等同于你手牌数名角色各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'yufan', name: '虞翻', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'yufan_zongxuan', name: '纵玄',
                description: '当你的牌因弃置而置入弃牌堆时，你可以将其中若干张牌置于牌堆顶。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'yufan_zhiyan', name: '直言',
                description: '结束阶段，你可以令一名角色摸一张牌并展示之，若此牌为装备牌，其使用此牌并回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // 姜维（jiangwei）：同 2013 经典版

    // ── 菜刀（9 个）──
    // 关羽（guanyu）：同 2013 经典版
    // 夏侯渊（xiahouyuan）：同 2013 经典版
    // 张飞（zhangfei）：同 2013 经典版
    {
        id: 'xuchu_jie', name: '界许褚', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'xuchu_jie_luoyi', name: '裸衣',
            description: '摸牌阶段开始时，你可以亮出牌堆顶的X张牌（X为你的空白装备栏数），你可以获得其中的基本牌、武器牌和【决斗】并放弃摸牌；若如此做，直到你的下回合开始，你为伤害来源的【杀】或【决斗】造成的伤害+1。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
        }],
    },

    {
        id: 'lvbu_jing', name: '吕布-竞', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'lvbu_jing_wushuang', name: '无双',
                description: '锁定技，①当你使用【杀】指定一名角色为目标后，其需连续使用两张【闪】才能抵消；②当你使用【决斗】指定其他角色为目标后，或成为其他角色使用【决斗】的目标后，其每次响应需连续打出两张【杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'lvbu_jing_zhanshen', name: '战神',
                description: '准备阶段，你选择一项未获得的效果获得直到本局结束：1.摸牌阶段，你多摸一张牌；2.你使用【杀】造成的伤害+1；3.你使用【杀】可以额外选择一个目标。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'lvbu_jing_xiaoxiong', name: '虓雄',
                description: '边锋技，当你的身份为边锋时，“战神”增加第四个效果：出牌阶段，你可以多使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'machao_jie', name: '界马超', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'machao_mashu', name: '马术',
                description: '锁定技，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'machao_jie_tieqi', name: '铁骑',
                description: '当你使用【杀】指定目标后，你可以令其本回合所有非锁定技失效，然后判定；除非其弃置一张与判定结果花色相同的牌，否则其不能使用【闪】响应此【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhoucang', name: '周仓', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [{
            id: 'zhoucang_zhongyong', name: '忠勇',
            description: '当你对其他角色使用【杀】结算结束后，你可以将此【杀】或目标角色使用的【闪】交给另一名其他角色，然后若你交给其的牌为红色，其可以对你攻击范围内的一名角色使用一张【杀】。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
        }],
    },

    {
        id: 'fuwan', name: '伏完', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'fuwan_moukui', name: '谋溃',
                description: '当你使用【杀】指定一名角色为目标后，你可以选择一项：1.摸一张牌；2.弃置该角色的一张牌。若如此做，当此【杀】被该角色的【闪】抵消时，其弃置你的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // 庞德（pangde）：同 2013 经典版

    // ── 直伤（4 个）──
    {
        id: 'zhangjiao', name: '张角', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangjiao_leiji', name: '雷击',
                description: '当你使用或打出【闪】时，你可以令一名其他角色进行一次判定，若结果为：♠，你对其造成2点雷电伤害；♣，你回复1点体力并对其造成1点雷电伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhangjiao_guidao', name: '鬼道',
                description: '当一名角色的判定牌生效前，你可以打出一张黑色牌替换之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
        ],
    },

    // 贾诩（jiaxu）：同 2013 经典版
    // 貂蝉（diaochan）：同 2013 经典版
    {
        id: 'dianwei_jie', name: '界典韦', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'dianwei_jie_qiangxi', name: '强袭',
            description: '出牌阶段限两次，你可以受到1点伤害或弃置一张武器牌，对一名其他角色造成1点伤害（每名角色每阶段限一次）。',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
        },
        {
            id: 'dianwei_jie_ninge', name: '狞恶',
            description: '锁定技，当一名角色每回合第二次受到伤害后，若受伤角色或伤害来源为你，你摸一张牌并弃置其场上一张牌。',
            type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
        }],
    },

    // ── 控制（8 个）──
    {
        id: 'daqiao_jie', name: '界大乔', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'daqiao_jie_guose', name: '国色',
                description: '出牌阶段每项限一次，你可以：1.将一张♦牌当【乐不思蜀】使用，然后摸一张牌；2.弃置一张♦牌，并弃置场上的一张【乐不思蜀】，然后摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'daqiao_jie_liuli', name: '流离',
                description: '当你成为其他角色使用【杀】的目标时，你可以弃置一张牌，将此【杀】转移给你攻击范围内的另一名其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'sunluban_jie', name: '界孙鲁班', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'sunluban_jie_zengling', name: '谮毁',
                description: '出牌阶段，当你使用【杀】或黑色普通锦囊牌指定唯一目标时，你可令另一名角色选择一项：1.交给你一张牌，然后代替你成为此牌的使用者；2.也成为此牌的目标（然后此技能本回合失效）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'sunluban_jie_jiaojin', name: '骄矜',
                description: '当你成为男性角色使用【杀】或普通锦囊牌的目标后，你可以弃置一张装备牌，然后此牌对你无效并获得此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'ganning_jie', name: '界甘宁', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'ganning_jie_qixi', name: '奇袭',
                description: '出牌阶段限一次，你可以弃置一名角色区域内的一张牌，然后你可以弃置一张黑色牌并复原此技能。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'ganning_jie_fenwei', name: '奋威',
                description: '限定技，当一张锦囊牌指定多个目标后，你可以令此牌对其中任意个目标无效，此牌结算后，再对其余目标额外结算一次。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // 徐晃（xuhuang）：同 2013 经典版
    {
        id: 'lingtong', name: '凌统', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'lingtong_xuanfeng', name: '旋风',
            description: '当你于弃牌阶段弃置至少两张牌，或当你失去装备区里的牌后，你可以依次弃置任意名其他角色的共计至多两张牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_LOSE_EQUIP,
        }],
    },

    {
        id: 'xunyou', name: '荀攸', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xunyou_qice', name: '奇策',
                description: '出牌阶段限一次，你可以将所有手牌当任意一张普通锦囊牌使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xunyou_zhiyu', name: '智愚',
                description: '当你受到伤害后，你可以摸一张牌，然后展示所有手牌，若颜色均相同，伤害来源弃置一张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    // 诸葛亮（zhugeliang）：同 2013 经典版
    // 文聘（wenpin）：同 2013 经典版
    {
        id: 'zhangliao_jie', name: '界张辽', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'zhangliao_jie_tuxi', name: '突袭',
            description: '摸牌阶段结束时，你可以弃置至多两张手牌，选择等量名其他角色，获得其各一张手牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
        }],
    },

    // ── 防御（6 个）──
    {
        id: 'xiahoudun_jing', name: '夏侯惇-竞', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xiahoudun_jing_ganglie', name: '刚烈',
                description: '当你受到1点伤害后，你可以选择一名其他角色并进行一次判定，若结果为：红色，你对其造成1点伤害；黑色，你弃置其一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'xiahoudun_qingjian', name: '清俭',
                description: '每回合限一次，当你于你的摸牌阶段外获得牌后，你可以展示若干张牌并将这些牌交给一名其他角色，然后当前回合角色本回合的手牌上限+X（X为给出的牌包含的类别数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'dengai', name: '界邓艾', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'dengai_tuntian', name: '屯田',
                description: '当你于回合外失去牌后，或于回合内弃置【杀】后，你可以进行一次判定，若结果不为♥，你将此判定牌置于你的武将牌上，称为“田”（你计算与其他角色的距离-X，X为“田”的数量）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'dengai_zaoxian', name: '凿险',
                description: '觉醒技，准备阶段，若“田”数不小于3，你减1点体力上限，然后获得技能“急袭”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        // 衍生技：凿险觉醒后获得，开局不拥有
        grantedSkills: [
            {
                id: 'dengai_jixi', name: '急袭',
                description: '出牌阶段，你可以将一张“田”当【顺手牵羊】使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wangyi', name: '王异', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'wangyi_zhenlie', name: '贞烈',
                description: '当你成为其他角色使用【杀】或普通锦囊牌的目标后，你可以失去1点体力，令此牌对你无效，然后你弃置其一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'wangyi_miji', name: '秘计',
                description: '结束阶段，你可以摸X张牌（X为你已损失的体力值），然后可以将等量的手牌交给其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'caocao_jie', name: '界曹操', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'caocao_jie_jianxiong', name: '奸雄',
            description: '当你受到伤害后，你可以获得对你造成伤害的牌和一张本回合进入弃牌堆的牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
        }, {
            id: 'caocao_jie_qingzheng', name: '清正',
            description: '出牌阶段开始时，你可以弃置手牌中一种花色的所有牌，并观看一名有手牌的其他角色的手牌，弃置其中一种花色的所有牌，若其被弃置的牌数小于你弃置的牌数，你对其造成1点伤害。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
        }, {
            id: 'caocao_jie_shuzhi', name: '述志',
            description: '游戏开始时，你将【清正】或【奸雄】之一修改为限定技。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
        }, {
            id: 'caocao_jie_hengshuo', name: '横槊',
            description: '主公技，准备阶段，你可以对一名魏势力角色使用一张无距离限制的【杀】',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START, commanderOnly: true,
        }],
    },

    {
        id: 'sunce_jie', name: '界孙策', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunce_jie_jiang', name: '激昂',
                description: '①当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可以摸一张牌；②当每回合首次有【决斗】和红色【杀】因弃置进入弃牌堆后，你可以失去1点体力并获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'sunce_jie_hunzi', name: '魂姿',
                description: '觉醒技，若你的体力值为1，你加1点体力上限，获得“英姿”和“英魂”，然后你选择一项：1.摸两张牌；2.回复1点体力。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'sunce_jie_lijun', name: '立军',
                description: '主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD, commanderOnly: true,
            },
        ],
        // 衍生技：魂姿觉醒后获得（英姿用界周瑜版，英魂用界孙坚版）
        grantedSkills: [
            {
                id: 'zhouyu_jie_yingzi', name: '英姿',
                description: '锁定技，摸牌阶段你多摸一张牌；弃牌阶段，你改为调整手牌至三张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'sunjian_yinghun', name: '英魂',
                description: '准备阶段，若你已受伤，可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'sunjian_jie', name: '界孙坚', maxHp: 5, startingHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunjian_yinghun', name: '英魂',
                description: '准备阶段，你可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'sunjian_wulie', name: '武烈', description: '限定技，结束阶段，你可以失去任意点体力，令等量的其他角色各获得1个“烈”标记（有“烈”的角色受到伤害时，防止此伤害，然后移去“烈”）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'sunjian_polu', name: '破虏',
                description: '主公技，当吴势力角色杀死一名角色或死亡后，你可以令任意名角色各摸X+1张牌（X为你此前发动过此技能的次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_KILLED, commanderOnly: true,
            },
        ],
    },

    // ── 回复（4 个）──
    // 华佗（huatuo）：同 2013 经典版
    // 赵云-竞（zhaoyun_jing）：同 2013 经典版
    // 孙尚香（sunshangxiang）：同 2013 经典版
    {
        id: 'chengpu', name: '程普', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'chengpu_lihuo', name: '疠火',
                description: '①当你使用火【杀】时，你可以多选择一个目标；②当你使用普通【杀】时，你可以将此【杀】改为火【杀】，然后此【杀】结算结束后，若此【杀】造成过伤害，你失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'chengpu_chunlao', name: '醇醪',
                description: '结束阶段，若你的武将牌上没有“醇”，你可以将若干张【杀】置于你的武将牌上，称为“醇”（当一名角色处于濒死状态时，你可以移去一张“醇”，令该角色视为使用一张【酒】）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // ══════════════════════════════════════════
    // 平衡扩展版（60 个）
    // ══════════════════════════════════════════

    // ── 辅助（9 个）──
    // 界郭嘉（guojia_jie）：同平衡版
    // 界刘备（liubei_jie）：同平衡版
    {
        id: 'luxun_jie', name: '界陆逊', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luxun_jie_qianxun', name: '谦逊',
                description: '当一张延时锦囊牌或其他角色使用的普通锦囊牌对你生效时，若你是此牌的唯一目标，你可以将所有手牌置于武将牌上，然后于当前回合结束时获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'luxun_jie_lianying', name: '连营',
                description: '当你失去最后的手牌后，你可以令至多X名角色各摸一张牌（X为你此次失去的手牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    // 孙乾（sunqian）：同平衡版
    // 小乔（xiaoqiao）：同 2013 经典版
    // 诸葛瑾（zhugejin）：同 2013 经典版
    {
        id: 'sunshangxiang_sp', name: 'SP孙尚香', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'sp_sunshangxiang_liangzhu', name: '良助',
                description: '当一名角色于其出牌阶段内回复体力后，你可以选择一项：1.摸一张牌；2.令其摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'sp_sunshangxiang_fanxiang', name: '返乡',
                description: '觉醒技，准备阶段，若场上有已受伤且你发动过“良助”令其摸牌的角色，你加1点体力上限并回复1点体力，势力变更为“吴”，然后获得“枭姬”',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    // 陈宫（chengong）：同平衡版
    // 司马懿-竞（simayi_jing）：同平衡版

    // ── 牌差（14 个）──
    // 孙权（sunquan）：同 2013 经典版
    // 黄月英（huangyueying）：同 2013 经典版
    // 李典（lidian）：同平衡版
    {
        id: 'wangji', name: '王基', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangji_qizhi', name: '奇制',
                description: '当你于回合内使用一张非装备牌指定目标后，你可以弃置不是此牌目标的一名角色的一张牌，然后该角色摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wangji_jinqu', name: '进趋',
                description: '结束阶段，你可以摸两张牌，然后将手牌弃置至X张（X为你本回合发动“奇制”的次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // 黄盖（huanggai）：同 2013 经典版
    {
        id: 'jushou', name: '沮授', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'jushou_jianying', name: '渐营',
                description: '当你于出牌阶段内使用与此阶段上一张使用的牌花色或点数相同的牌时，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'jushou_shibei', name: '矢北',
                description: '锁定技，当你受到伤害后：若此伤害是你本回合第一次受到的伤害，你回复1点体力；否则你失去1点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'wangping', name: '王平', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'wangping_feijun', name: '飞军',
                description: '出牌阶段限一次，你可弃置任意张牌并选择一名其他角色，然后若其：1.手牌数大于你，你获得其一张牌；2.装备区里的牌数大于你，你弃置其装备区里的一张牌；3.不是此技能上次发动的目标，你摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangping_binglue', name: '兵略',
                description: '你一次性弃置恰好X张牌名相同的牌后（X为你的体力值），可对一名其他角色造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    // 界周瑜（zhouyu_jie）：同平衡版
    // 黄权（huangquan）：同平衡版
    // 甄姬（zhenji）：同 2013 经典版
    // 顾雍（guyong）：同平衡版
    // 虞翻（yufan）：同平衡版
    // 姜维（jiangwei）：同 2013 经典版
    {
        id: 'zumao', name: '祖茂', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zumao_yinbing', name: '引兵',
                description: '出牌阶段结束时，你可以将若干张非基本牌置于你的武将牌上；当你受到【杀】或【决斗】造成的伤害后，你移去一张“引兵”牌，然后摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'zumao_juedi', name: '绝地',
                description: '准备阶段，若你的武将牌上有“引兵”牌，你可以选择一项：1.移去所有“引兵”牌，将手牌摸至体力上限；2.令一名角色获得所有“引兵”牌，然后其回复1点体力并摸等量的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    // ── 菜刀（12 个）──
    // 关羽（guanyu）：同 2013 经典版
    // 吕布-竞（lvbu_jing）：同平衡版
    // 夏侯渊（xiahouyuan）：同 2013 经典版
    // 张飞（zhangfei）：同 2013 经典版
    // 界许褚（xuchu_jie）：同平衡版
    // 界马超（machao_jie）：同平衡版
    {
        id: 'dingfeng', name: '丁奉', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'dingfeng_duanbing', name: '短兵',
                description: '锁定技，当你使用【杀】时，可以额外选择一名距离为1的角色为目标；当你使用【杀】指定距离为1的角色为目标后，其需使用两张【闪】才能抵消。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'dingfeng_fenxun', name: '奋迅',
                description: '出牌阶段限一次，你可以令你本回合计算与一名其他角色的距离视为1，然后直到此回合结束时，若你未对其造成过伤害，你弃置一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'madai', name: '界马岱', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'madai_mashu', name: '马术',
                description: '锁定技，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'madai_qianxi', name: '潜袭',
                description: '出牌阶段开始时，你可以展示一张牌，令距离为1的其他角色本回合不能使用或打出与展示牌颜色相同的手牌。若如此做，你本回合使用此牌造成的伤害+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
        ],
    },

    {
        id: 'lingcao', name: '凌操', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'lingcao_dufeng', name: '独锋',
            description: '锁定技，出牌阶段开始时，你选择至少一项：1.失去1点体力；2.废除一个装备栏。然后你摸X张牌，且本阶段攻击范围与使用【杀】的次数上限+X-1（X=已废除装备栏数+已损失体力值，至多体力上限）。',
            type: SkillType.LOCKED, trigger: SkillTrigger.ON_ACTION_START,
        }],
    },

    // 周仓（zhoucang）：同平衡版
    // 伏完（fuwan）：同平衡版
    // 庞德（pangde）：同 2013 经典版

    // ── 直伤（5 个）──
    // 张角（zhangjiao）：同平衡版
    // 贾诩（jiaxu）：同 2013 经典版
    // 貂蝉（diaochan）：同 2013 经典版
    // 界典韦（dianwei_jie）：同平衡版
    {
        id: 'yuejin', name: '乐进', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'yuejin_xiaoguo', name: '骁果',
            description: '其他角色的结束阶段，你可以弃置一张手牌，令该角色选择一项：1.弃置一张装备牌且你摸一张牌；2.受到1点伤害。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
        }],
    },

    // ── 控制（9 个）──
    // 界大乔（daqiao_jie）：同平衡版
    // 界甘宁（ganning_jie）：同平衡版
    // 徐晃（xuhuang）：同 2013 经典版
    // 凌统（lingtong）：同平衡版
    // 荀攸（xunyou）：同平衡版
    // 诸葛亮（zhugeliang）：同 2013 经典版
    // 文聘（wenpin）：同 2013 经典版
    // 界张辽（zhangliao_jie）：同平衡版
    {
        id: 'caifuren', name: '蔡夫人', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'caifuren_qieting', name: '窃听',
                description: '其他角色的回合结束时，若其本回合没有对其他角色使用过牌，你可以选择一项：1.将其装备区里的一张牌置入你的装备区；2.摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'caifuren_xianzhou', name: '献州',
                description: '限定技，出牌阶段，你可以将装备区里的所有牌交给一名其他角色，然后该角色选择一项：1.令你回复X点体力；2.对其攻击范围内的至多X名角色各造成1点伤害（X为你交给其的牌数）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 防御（7 个）──
    // 夏侯惇-竞（xiahoudun_jing）：同平衡版
    // 界邓艾（dengai）：同平衡版
    // 王异（wangyi）：同平衡版
    // 界曹操（caocao_jie）：同平衡版
    // 界孙策（sunce_jie）：同平衡版
    // 界孙坚（sunjian_jie）：同平衡版
    {
        id: 'zhugeke', name: '诸葛恪', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhugeke_aocai', name: '傲才',
                description: '你的回合外，每当你需要使用或打出一张基本牌时，你可以观看牌堆顶的两张牌，然后使用或打出其中一张。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhugeke_duwu', name: '黩武',
                description: '出牌阶段，你可以弃置X张牌，对你攻击范围内的一名其他角色造成1点伤害（X为其体力值）；若其因此进入濒死，结算后你失去1点体力且本阶段此技能失效。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 回复（4 个）──
    // 华佗（huatuo）：同 2013 经典版
    // 赵云-竞（zhaoyun_jing）：同 2013 经典版
    // 孙尚香（sunshangxiang）：同 2013 经典版
    // 程普（chengpu）：同平衡版

    // ── 已移出将池（保留定义）──
    {
        id: 'litong', name: '李通', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'litong_tuifeng', name: '推锋',
            description: '当你受到1点伤害后，你可以将一张牌置于武将牌上，称为“锋”。准备阶段，你移去所有“锋”，摸等量的牌，然后本回合你使用【杀】的次数上限+X（X为移去的“锋”数）。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
        }],
    },

    {
        id: 'yanyan', name: '严颜', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [{
            id: 'yanyan_juzhan', name: '拒战',
            description: '转换技，阳：当你成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌；阴：当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
        }],
    },


    // ══════════════════════════════════════════
    // 乱斗版（536 个）
    // ══════════════════════════════════════════

    // ── 特殊（5 个）──

    {
        id: 'xushao', name: '许劭', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'xushao_pingjian', name: '评荐',
                description: '出牌阶段限一次，或结束阶段，或当你受到伤害后，你可以从对应时机的技能池中随机抽取三个技能，然后你选择并获得其中一个技能直到时机结束或你发动完此技能或你再次发动“评荐”（每个技能限获得一次）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xushao_jie', name: '界许劭', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'xushao_jie_yingmen', name: '盈门',
                description: '锁定技，游戏开始时，你将剩余武将牌堆中随机四张武将牌置于你的武将牌上，称为“访客”，回合开始时，你将“访客”牌补至四张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'xushao_jie_pingjian', name: '评鉴',
                description: '你可以于对应时机发动“访客”的一个锁定技或无类型标签技能，然后你选择一项：1.移去该“访客”并摸一张牌；2.移去另一张“访客”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhangyu', name: '张裕', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangyu_xiangchen', name: '相谶',
                description: '出牌阶段限一次，你可以选择一名角色，然后从随机三个与其势力和初始体力值相同的武将的技能中选择一个获得（限定技、觉醒技、主公技除外；若已有三个以此法获得的技能则改为摸一张牌）；回合结束时，你失去以此法获得的技能。当你或上次发动此技能的目标角色体力值变化后，你可以发动此技能。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangyu_mingding', name: '命定',
                description: '限定技，当你进入濒死状态时，你可以将体力值回复至1点，然后直到你的下个回合结束，当你受到伤害时，防止之。若如此做，你失去除此技能外的所有技能，摸发动“相谶”获得过的技能数张牌（至多摸五张）并随机获得三个技能，然后你的回合结束时，你失去1点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'zhongyan', name: '钟琰', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhongyan_bolan', name: '博览',
                description: '出牌阶段开始时，或其他角色的出牌阶段限一次，当前回合角色可以依次执行以下所有项：1.若当前回合角色不为你，其失去1点体力；2.令你从技能池中随机抽取三个技能，然后你选择并令当前回合角色本阶段视为拥有其中一个技能。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'zhongyan_yifa', name: '仪法',
                description: '锁定技，当其他角色使用【杀】或黑色普通锦囊牌指定你为目标后，其本回合的手牌上限-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'zhugeliang_sp', name: 'SP诸葛亮', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhugeliang_sp_bingqu', name: '并驱',
                description: '准备阶段，你可以与一名其他角色各声明一种普通锦囊牌，然后双方依次将半数手牌（向上取整）当对方声明的牌使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhugeliang_sp_fanxin', name: '燔心',
                description: '游戏开始或“燔心”角色死亡后，你可以令一名其他角色获得“狂暴”“无谋”；其回合开始时，你可以移去其至多5个“暴怒”并摸等量的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    // ── 辅助/主动补牌（14 个）──

    {
        id: 'caorui', name: '界曹叡', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caorui_huituo', name: '恢拓',
                description: '当你受到伤害后，你可以令一名角色进行一次判定，若结果为：红色，其回复1点体力；黑色，其摸X张牌（X为此伤害的伤害值）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caorui_mingjian', name: '明鉴',
                description: '出牌阶段限一次，你可以将所有手牌交给一名其他角色，该角色于其下个回合内：手牌上限+1、出牌阶段内使用【杀】的次数上限+1、第一次造成伤害后你可以发动一次“恢拓”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caorui_xingshuai', name: '兴衰',
                description: '主公技，限定技，当你进入濒死状态时，你可以令其他魏势力角色选择是否令你回复1点体力，选择是的角色于此次濒死结算结束后受到1点无伤害来源的伤害。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING, commanderOnly: true,
            },
        ],
    },

    {
        id: 'guyong_jie', name: '界顾雍', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'guyong_jie_shenxing', name: '慎行',
                description: '出牌阶段，你可以弃置两张牌，摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'guyong_jie_bingyi', name: '秉壹',
                description: '每阶段限一次，当你的牌因弃置而置入弃牌堆后，你可以展示所有手牌，若这些牌颜色均相同，你与至多手牌数名角色各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'jushou_mou', name: '谋沮授', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'jushou_mou_zuojun', name: '佐军',
                description: '出牌阶段限一次，你可以令一名角色摸三张牌，然后其选择一项：1.直到其下个回合结束，不能使用这些牌且这些牌不计入手牌上限；2.失去1点体力，摸一张牌并使用此次摸的四张牌中的任意张牌（不计入次数限制），然后弃置未使用的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'jushou_mou_muwang', name: '暮往',
                description: '锁定技，当你的基本牌或普通锦囊牌每回合首次进入弃牌堆后，你从弃牌堆中随机收回其中一张牌，且你本回合下一次失去此牌后，你弃置一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'liuxie', name: '刘协', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liuxie_tianming', name: '天命',
                description: '当你成为【杀】的目标后，你可以弃置两张牌（不足则全弃）并摸两张牌。然后全场体力值唯一最多的其他角色也可以如此做。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'liuxie_mizhao', name: '密诏',
                description: '出牌阶段限一次，你可以将所有手牌（至少一张）交给一名其他角色，令其与你选择的另一名其他角色拼点。赢的角色视为对没赢的角色使用一张普通【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'liuxie_zhuiting', name: '坠庭',
                description: '主公技，在一张锦囊牌对你生效前，其他群势力角色可将一张与之颜色相同的手牌当【无懈可击】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET, commanderOnly: true,
            },
        ],
    },

    {
        id: 'lusu_jie', name: '界鲁肃', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lusu_jie_haoshi', name: '好施',
                description: '摸牌阶段，你可以多摸两张牌，然后若你的手牌数大于5，你将一半的手牌（向下取整）交给手牌最少的一名其他角色。然后直到你的下个回合开始，当你成为【杀】或普通锦囊牌的目标后，其可以交给你一张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'lusu_jie_dimeng', name: '缔盟',
                description: '出牌阶段限一次，你可以选择X不大于你的牌数的两名其他角色（X为这两名角色手牌数的差），令这两名角色交换手牌。若如此做，此阶段结束时，你弃置X张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'maliang', name: '马良', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'maliang_zishu', name: '自书',
                description: '锁定技，①其他角色的结束阶段结束时，你将本回合获得的牌置入弃牌堆；②你的回合内，当你不是因此技能获得牌时，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'maliang_yingyuan', name: '应援',
                description: '当你于回合内使用牌结算结束置入弃牌堆时，你可以将之交给一名其他角色（每种牌名的牌每回合限一次）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunqian_jie', name: '界孙乾', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'sunqian_jie_qianya', name: '谦雅',
                description: '当你成为【杀】或锦囊牌的目标后，你可以将若干张牌交给一名其他角色。每阶段限一次，若你以此法交给了一名角色所有手牌或交给其他角色的手牌数大于等于你的体力值，则你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'sunqian_jie_shuomeng', name: '说盟',
                description: '每个阶段结束时，如果你本阶段失去至少2张牌，你可以与另一名其他角色拼点。若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'sunshao', name: '孙邵', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunshao_bizheng', name: '弼政',
                description: '出牌阶段限一次，你可以令一名角色获得弃牌堆中的两张普通锦囊牌或装备牌',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunshao_yidian', name: '佚典',
                description: '当你使用基本牌或普通锦囊牌指定目标后，若弃牌堆中没有与之牌名相同的牌，你可以额外选择一个目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xuhuang_xing', name: '星徐晃', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xuhuang_xing_zhiyan', name: '治严',
                description: '出牌阶段各限一次，你可以将多于体力值的手牌（手牌数−体力值张）交给一名其他角色，或将手牌数补至体力上限。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xujing_sp', name: 'SP许靖', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'xujing_sp_shangyu', name: '赏誉',
                description: '锁定技，游戏开始时，你获得一张【杀】并标记之，然后将之交给一名角色：1.当一名角色使用此【杀】造成伤害后，你与其各摸一张牌；2.当此【杀】进入弃牌堆后，你将之交给一名本回合未以此法获得过此【杀】的角色。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'xujing_sp_caixia', name: '才瑕',
                description: '当你造成或受到伤害后，你可以摸至多X张牌（X为游戏人数且至多为5），此技能失效直到你之后累计使用等量张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'yangbiao_zu', name: '族杨彪', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yangbiao_zu_jiannan', name: '间难',
                description: '出牌阶段开始时，你可以摸两张牌。若如此做，此阶段一名角色失去所有“间难”牌或最后的手牌后，若没有角色处于濒死状态，你令一名角色执行一项：1.弃置两张牌；2.摸两张牌；3.重铸所有装备牌；4.将一张锦囊牌置于牌堆顶或失去 1 点体力。每回合每个选项限一次。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'yangbiao_zu_yichi', name: '义叱',
                description: '结束阶段，你可以拼点，若你赢，没赢的角色依次执行“间难”前 X 个选项（X 为你本回合发动“间难”的次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'yangbiao_zu_quhuo', name: '去惑',
                description: '宗族技，当你每回合第一次不因使用、打出或弃置而失去手牌中的【酒】或装备牌后，你可以令一名同族角色回复 1 点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'yuanhuan', name: '袁涣', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yuanhuan_qushu', name: '取书',
                description: '出牌阶段开始时，你可以从弃牌堆中获得一张非基本牌。若如此做：你本阶段内不能使用基本牌，且本回合的弃牌阶段结束时，你可以依次使用本阶段内弃置的基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'yuanhuan_liming', name: '厉名',
                description: '锁定技，当你于回合内使用锦囊牌或装备牌后，你令自己本回合的手牌上限-1且选择一项：1.从牌堆获得一张基本牌。2.令一种牌名的基本牌于本回合内不计入手牌上限。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhangsong_jie', name: '界张松', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhangsong_qiangshi', name: '强识',
                description: '出牌阶段开始时，你可以观看一名其他角色的手牌并展示其中一张牌，然后你本阶段使用此类别的牌后可摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'zhangsong_xiantu', name: '献图',
                description: '其他角色出牌阶段开始时，你可以摸至多两张牌，然后交给其等量的牌。此阶段结束时，若其造成伤害小于你以此法交给其的牌数，你失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhugejin_xing', name: '星诸葛瑾', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhugejin_xing_zunjian', name: '尊谏',
                description: '出牌阶段每种花色限一次，你可以弃置一种花色的所有手牌并令一名角色摸X张牌（X为4减去你手牌中包含的花色数）。若其手牌数为全场唯一最多，本回合此技能失效且其可以交给你至多两张手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhugejin_xing_hongya', name: '弘雅',
                description: '每回合限一次，当你成为其他角色使用牌的目标时，你可以重铸一张点数大于其的手牌，令此牌对你无效。若你重铸的牌点数大于你的其他手牌，你本次重铸时多摸X张牌（X为4减去你手牌中包含的花色数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 辅助/受伤补牌（4 个）──

    {
        id: 'guojia_mou', name: '谋郭嘉', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guojia_mou_tiandu', name: '天妒',
                description: '转换技，出牌阶段开始时：阳，你可以弃置两张手牌，视为使用一张普通锦囊牌；阴，你判定并获得判定牌，若判定结果与你本局游戏内发动此技能弃置过的牌的其中一种花色相同，你受到1点无来源伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'guojia_mou_yiji', name: '遗计',
                description: '①当你受到1点伤害后，你可以摸两张牌，然后你可以将至多等量张手牌分配给其他角色；②当你每轮首次进入濒死状态时，你可以摸两张牌，然后你可以将至多等量张牌交给一名其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'xiaoqiao_jie', name: '界小乔', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'xiaoqiao_jie_tianxiang', name: '天香',
                description: '当你受到伤害时，你可以弃置一张♥牌，防止此伤害并选择一名其他角色，若如此做，你选择一项：1.令其受到伤害来源对其造成的1点伤害，然后其摸X张牌（X为其已损失的体力值，且至多为5）；2.令其失去1点体力，然后其获得你弃置的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'xiaoqiao_jie_hongyan', name: '红颜',
                description: '锁定技，你的♠牌视为♥牌。游戏开始时，你选择获得其他男性角色的一个含颜色或花色的技能。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xizhicai', name: '戏志才', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xizhicai_tiandu', name: '天妒',
                description: '当你的判定牌生效后，你可以获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'xizhicai_xianfu', name: '先辅',
                description: '锁定技，游戏开始时，你选择一名其他角色。当该角色受到伤害后，你受到等量的伤害；当该角色回复体力后，你回复等量的体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'xizhicai_chouce', name: '筹策',
                description: '当你受到1点伤害后，你可以进行一次判定，若结果为黑色，你弃置一名角色区域里的一张牌；若结果为红色，你令一名角色摸一张牌（若其为“先辅”角色，其改为摸两张牌）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'xunyu', name: '界荀彧', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xunyu_quhu', name: '驱虎',
                description: '出牌阶段限一次，你可以与一名体力值大于你的角色拼点，若你赢，则该角色对其攻击范围内你选择的一名角色造成1点伤害，否则其对你造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xunyu_jieming', name: '节命',
                description: '当你受到1点伤害后，你可以选择一项：1.令一名角色摸X张牌，然后其将手牌弃置至X张（X为其体力上限且至多为5）；2.令一名角色摸两张牌，然后若其手牌数小于体力上限，则你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    // ── 辅助/条件补牌（36 个）──

    {
        id: 'bianyue', name: '卞玥', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'bianyue_bizu', name: '庇族',
                description: '出牌阶段，你可以令所有手牌数与你相同的角色各摸一张牌，然后若此次的目标角色与你本回合任意一次发动此技能的目标角色均相同，本回合此技能失效且你回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'bianyue_wuxie', name: '无胁',
                description: '回合结束时，你可以选择一名其他角色，与其交换手牌，随后你将手牌中的所有伤害牌均置于牌堆底。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'buzhi', name: '步骘', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'buzhi_hongde', name: '弘德',
                description: '当你一次性获得或失去至少两张牌时，你可以令一名角色摸一张牌或弃置一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'buzhi_dingpan', name: '定叛',
                description: '出牌阶段限X次（X为你本回合使用过的类别数），你可以令一名装备区有牌的角色摸一张牌并选择一项：1.你弃置其两张牌；2.收回装备区所有牌，然后你对其造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'caojie_jie', name: '界曹节', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'caojie_jie_shouxi', name: '守玺',
                description: '每回合限一次，当你成为伤害牌的目标后，你可弃置包含伤害牌的若干张手牌，对使用者造成1点伤害。然后若此牌未对你造成伤害，你摸牌至手牌上限。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'caojie_jie_huimin', name: '惠民',
                description: '出牌阶段限一次，你可令你与任意手牌数小于等于体力值的角色摸一张牌，然后你的手牌上限+X至你的下个回合开始（X为这些角色数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'chendeng', name: '陈登', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chendeng_zhouxuan', name: '周旋',
                description: '出牌阶段限一次，你可以弃置一张牌，选择一名敌方其他角色并记录一种非基本牌的类别或一种基本牌的牌名，然后当该角色下一次使用或打出牌时，若此牌与你记录的牌名相同，你观看牌堆顶的三张牌，并分配给任意角色。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chendeng_fengji', name: '丰积',
                description: '锁定技，回合开始时，若你的手牌数不小于你的上个回合结束时的手牌数，你摸两张牌且你本回合的手牌上限等于体力上限。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'chendeng_sp', name: 'SP陈登', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chendeng_sp_wangzu', name: '望族',
                description: '每回合限一次，当你受到其他角色造成的伤害时，你可以弃置一张手牌，令此伤害-1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'chendeng_sp_yingshuo', name: '营说',
                description: '出牌阶段限一次，你可以交给你攻击范围内的一名其他角色一张牌，令其选择一项：1.受到你对其造成的1点伤害；2.交给你至少两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chendeng_sp_fuyuan', name: '扶援',
                description: '当一名角色成为【杀】的目标后，若其本回合此前没有成为过红色牌的目标，你可以令其摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'chenqun', name: '界陈群', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chenqun_pindi', name: '品第',
                description: '出牌阶段，你可以弃置一张牌并选择一名角色（每种类别的牌每回合限一次，每名角色每阶段限一次），令其摸X张牌或令其弃置X张牌（X为本回合此技能发动次数）。若其已受伤且你未横置/已横置，你横置/重置武将牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chenqun_faen', name: '法恩',
                description: '当一名角色翻面或横置后，你可以令其摸一张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'chenqun_shi', name: '势陈群', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chenqun_shi_dingpin', name: '定品',
                description: '每轮限一次，每回合结束时，你可以令本回合失去牌最多的一名角色摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'chenqun_shi_faen', name: '法恩',
                description: '每回合限两次，一名角色使用牌时，若上一张牌的使用者为你，你可以执行一项：【1】令其摸一张牌；【2】令其弃置一张牌。若如此做，本回合下一张牌被使用时，你令使用者额外执行另一项。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'chenqun_sp', name: 'SP陈群', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chenqun_sp_dingpin', name: '定品',
                description: '出牌阶段，你可以弃置一张手牌（不能是本回合使用或弃置过的类型），令一名已受伤的角色进行一次判定，若结果为：黑色，该角色摸X张牌（X为其已损失的体力值），且本回合不能再对其发动此技能；红色，你翻面。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chenqun_sp_faen', name: '法恩',
                description: '当一名角色翻面或横置后，你可以令其摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'chenqun_zu', name: '族陈群', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chenqun_zu_gezhi', name: '革制',
                description: '每回合限一次，当你或你攻击范围内的角色受到伤害后，若伤害来源不为你，你可以弃置你与伤害来源各一张牌，且可分配这些牌。若以此法弃置的两张牌类别不同，你与伤害来源本回合只能使用这些类别的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'chenqun_zu_mingdian', name: '明典',
                description: '出牌阶段或当你受到伤害后，你可以重铸若干张基本牌（每轮每个牌名限一次）。若你重铸了你本回合使用过的牌名，你获得一张手牌中未拥有牌名的基本牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chen_zu_shize', name: '士则',
                description: '锁定技，你于回合内使用牌首次被响应后，你令一名同族角色攻击范围+1，直到其下次受到伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'cuiyan', name: '崔琰', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'cuiyan_yajun', name: '雅俊',
                description: '①摸牌阶段，你多摸一张牌；②出牌阶段开始时，你可以与一名其他角色拼点，若你赢，你可以将其中一张拼点牌置于牌堆顶；若你没赢，你本回合的手牌上限-1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'cuiyan_zundi', name: '尊嫡',
                description: '出牌阶段限一次，你可以弃置一张手牌并选择一名角色，然后你进行一次判定，若结果为：黑色，其摸三张牌；红色，其可以移动场上的一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'dingfuren', name: '丁夫人', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'dingfuren_fengyan', name: '讽言',
                description: '出牌阶段各限一次，你可以选择一名体力值/手牌数不大于你的其他角色，令其交给你一张手牌/视为对其使用一张无次数限制的【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'dingfuren_fudao', name: '抚悼',
                description: '游戏开始时，你选择一名其他角色：1.当你或其每回合第一次使用牌指定另一方为目标后，各摸两张牌；2.当你或该角色死亡后，杀死你或其的角色获得“决裂”标记（“决裂”角色：1.受到你或“抚悼”角色造成的伤害+1；2.使用黑色牌指定你为目标后本回合不能再使用牌）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
        ],
    },

    {
        id: 'donghe', name: '董和', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'donghe_yiying', name: '抑盈',
                description: '锁定技，当其他角色于摸牌阶段外获得不少于三张牌后，你选择一项：1.令其本回合每使用一张牌时须弃置一张手牌，否则此牌无效；2.令其将手牌数调整至体力上限',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'donghe_fuxu', name: '抚恤',
                description: '一名角色的回合结束时，若其未于摸牌阶段外获得牌，你可以与其各摸两张牌；然后你可以交给其一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'fazheng_jie', name: '界法正', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'fazheng_jie_enyuan', name: '恩怨',
                description: '①当你一次性获得一名其他角色的至少两张牌后，你可以令其摸一张牌；②当你受到1点伤害后，你可以令伤害来源选择一项：1.交给你一张手牌，然后若此牌的花色不为♥，你摸一张牌；2.失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'fazheng_jie_xuanhuo', name: '眩惑',
                description: '摸牌阶段结束时，你可以将两张手牌交给一名其他角色，并选择另一名其他角色，然后令该角色选择一项：1.视为对你选择的角色使用一张任意类型的【杀】或【决斗】；2.将所有手牌交给你。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'ganfuren', name: '甘夫人', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'ganfuren_zhijie', name: '智诫',
                description: '每轮限一次，一名角色的出牌阶段开始时，你可以展示其一张手牌。每当其于此阶段内使用与此牌类别相同的牌后，其摸一张牌并弃置X张牌（X为本回合其使用此类别牌的次数-1）；此阶段结束时，若其此阶段内以此法获得的牌数大于弃置的牌数，你与其各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'ganfuren_shushen', name: '淑慎',
                description: '每名角色的回合各限一次，当你回复体力后，你可以令一名其他角色摸两张牌；当你一次获得至少两张牌后，你可以令一名其他角色回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'huangquan_mou', name: '谋黄权', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huangquan_mou_qiaodui', name: '巧对',
                description: '每回合限一次，当你使用牌指定其他角色为目标/成为其他角色使用牌的目标后，你可以交给一名其他角色至多两张牌，令此牌额外结算一次/无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'huangquan_mou_tuicheng', name: '推诚',
                description: '锁定技，当你交给其他角色牌后，该角色选择一项：1.交给你等量张牌（不能为你本回合交给其的牌）；2.令你摸等量张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'kuailiangkuaiyue', name: '蒯良蒯越', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'kuailiang_jiandjiang', name: '荐降',
                description: '当你成为其他角色使用牌的目标后，你可以令全场手牌数最少的一名角色摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'kuailiang_shenshi', name: '审时',
                description: '转换技，出牌阶段限一次，阳：你令任意名角色各将手牌摸至5-X张（X为所选角色数）；阴：你弃置任意名角色的各一张牌，然后对其中手牌数唯一最多的角色造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'liuhong', name: '刘宏', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liuhong_yujue', name: '鬻爵',
                description: '出牌阶段限一次，你可以废除你的一个装备栏，然后选择有手牌的一名其他角色，令其交给你一张手牌，然后其获得技能“执笏”直到你的下回合开始。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'liuhong_tuxing', name: '图兴',
                description: '锁定技，每当你废除一个装备栏时，你加1点体力上限并回复1点体力。你所有装备栏均废除后，你减4点体力上限，然后本局游戏你造成的伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
        grantedSkills: [
            {
                id: 'liuhong_zhihu', name: '执笏',
                description: '锁定技，当你对其他角色造成伤害后，你摸两张牌（每回合限两次）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'liwan', name: '李婉', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'liwan_liandui', name: '联对',
                description: '你使用一张牌时，若上一张牌的使用者不为你，你可以令其摸两张牌；其他角色使用一张牌时，若上一张牌的使用者为你，其可以令你摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'liwan_biejun', name: '别君',
                description: '①其他角色的出牌阶段限一次，其可以交给你一张手牌；②每回合限一次，当你受到伤害时，若你的手牌中没有本回合以此法获得的牌，你可以翻面，防止此伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'luzhi', name: '鲁芝', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'luzhi_qingzhong', name: '清忠',
                description: '出牌阶段开始时，你可以摸两张牌，然后本阶段结束时，你与一名全场手牌数最少的角色交换手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'luzhi_weijing', name: '卫境',
                description: '每轮限一次，当你需要使用【杀】或【闪】时，你可以视为使用一张【杀】或【闪】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'ruanyu', name: '阮瑀', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'ruanyu_xingzuo', name: '兴作',
                description: '出牌阶段开始时，你可以观看牌堆底的三张牌并用若干张手牌替换其中等量的牌，然后本回合的结束阶段，你可以令一名有手牌的角色用所有手牌替换牌堆底的三张牌。若其替换前手牌数大于3，你失去1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'ruanyu_miaoxian', name: '妙弦',
                description: '锁定技，①当你使用最后一张红色手牌时，你摸一张牌；②每回合限一次，你可以将你的最后一张黑色手牌当任意一种普通锦囊牌使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'sunziliufang', name: '孙资刘放', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'sunziliufang_qinshen', name: '勤慎',
                description: '弃牌阶段结束时，你可以摸X张牌（X为本回合没有进入过弃牌堆的花色数量）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'sunziliufang_weidang', name: '伪谠',
                description: '其他角色的结束阶段，你可以将一张字数为X的牌置于牌堆底，然后获得牌堆中相同字数的牌（X为本回合没有进入过弃牌堆的花色数量），若你能使用此牌，使用之。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'tianfeng_shi', name: '势田丰', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'tianfeng_shi_ganggeng', name: '刚鲠',
                description: '出牌阶段限一次，你可以将至少两张手牌交给一名其他角色。回合结束时，若其手牌数：为全场最多，你摸一张牌；不为全场最多，你弃置其区域里的一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'tianfeng_shi_sijian', name: '死谏',
                description: '每回合限两次，当你失去最后一张手牌后，或者当你进入濒死状态时，你可以选择一项：1.选择一名其他角色，其使用下一张牌后需弃置一张牌。2.令当前回合角色摸两张牌。若此时没有角色处于濒死状态，你可以“背水”：失去X点体力（X为此技能发动过背水的次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'wangcan', name: '王粲', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangcan_sanwen', name: '散文',
                description: '每回合限一次，当你获得牌时，若你手中有与这些牌牌名相同的牌，你可以展示之，弃置获得的同名牌，摸弃牌数两倍数量的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'wangcan_qiai', name: '七哀',
                description: '限定技，当你进入濒死状态时，你可以令所有其他角色同时交给你一张牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'wangcan_denglou', name: '登楼',
                description: '限定技，结束阶段，若你没有手牌，你可以观看牌堆顶的四张牌，然后获得其中的基本牌，并以任意顺序使用其中的非基本牌（不能使用则弃置）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'wanghun_zu', name: '族王浑', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wanghun_zu_fuxun', name: '抚循',
                description: '出牌阶段限一次，你可以选择一项：1.获得一名其他角色的一张手牌；2.交给一名其他角色一张手牌。若其手牌数与你相同且于本阶段仅以此法变化过，你可以将一张牌当任意一张基本牌使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wanghun_zu_chenya', name: '沉雅',
                description: '当一名角色发动“出牌阶段限一次”的技能后，你可以令其重铸若干张牌名字数为 X 的牌（X 为其手牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangling_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'weizi', name: '卫兹', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'weizi_yuanzi', name: '援资',
                description: '每轮限一次，其他角色的准备阶段，你可以交给其所有手牌。然后当其本回合造成伤害后，若你手牌数不大于其，你可以摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'weizi_liejie', name: '烈节',
                description: '当你受到伤害后，你可以弃置至多三张牌并摸等量的牌，然后你可以弃置伤害来源至多X张牌（X为你以此法弃置的红色牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'xiahoushi', name: '界夏侯氏', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'xiahoushi_qiaoshi', name: '樵拾',
                description: '每个结束阶段，你可以与当前回合角色各摸一张牌。然后若其与你手牌数不相等，此技能本轮失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'xiahoushi_yanyu', name: '燕语',
                description: '出牌阶段，你可以重铸【杀】。你第三次以此法重铸不为【杀】的牌后，此技能本回合失效。出牌阶段结束时，若你本阶段失去过至少两张【杀】，你可以令一名男性角色摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xizhicai_mou', name: '谋戏志才', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xizhicai_mou_xinchuan', name: '薪传',
                description: '当你使用的锦囊牌置入弃牌堆后，你可以令一名角色依次摸X张牌并依次弃置X张牌（X为本回合弃牌堆缺失的花色数），若其手牌数变为体力值，其下家继续执行剩余流程。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'xizhicai_mou_jinjin', name: '金烬',
                description: '你可以移出本回合弃牌堆中任意张不同花色的牌并失去本技能，视为使用一张普通锦囊牌，然后你下次受到伤害的回合结束时令一名角色获得移出牌和本技能。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xunyu_zu', name: '族荀彧', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xunyu_zu_dingan', name: '定安',
                description: '锁定技，当一个牌名的牌每回合第二次被使用后，若本回合未有角色进入过濒死状态，你与一名非目标角色各摸一张牌（每回合每名角色限一次），然后你对手牌最多的其他角色造成1点伤害，或令其弃置手牌中最多的同名牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xunyu_zu_funing', name: '抚宁',
                description: '每轮你的体力值首次变化后，你可将至少X张牌交给一名角色（X为你已损失体力值）。若你交给的牌颜色均相同，你回复1点体力；若你交给的牌数量大于本回合受到过伤害的角色数，你将手牌数调整至体力上限。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'xunyu_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xushi', name: '徐氏', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'xushi_wengua', name: '问卦',
                description: '每名角色的出牌阶段限一次，其可以交给你一张牌，然后你可以将此牌置于牌堆顶或牌堆底，你（若其不为你，改为你与其）从另一端摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'xushi_fuzhu', name: '伏诛',
                description: '一名男性角色的结束阶段，若牌堆剩余牌数不大于你体力值的十倍，你可以对其依次使用牌堆中所有的【杀】（至多为游戏人数），然后洗牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'xushu', name: '界徐庶', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'xushu_zhuhai', name: '诛害',
                description: '其他角色的结束阶段，若该角色本回合造成过伤害，你可以将一张手牌当【杀】或【过河拆桥】对其使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'xushu_qianxin', name: '潜心',
                description: '觉醒技，当你造成伤害后，若你已受伤，你减1点体力上限，然后获得技能“荐言”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
        // 衍生技：潜心觉醒后获得，开局不拥有
        grantedSkills: [
            {
                id: 'xushu_jianyan', name: '荐言',
                description: '出牌阶段各限一次，你可以选择一种类别或颜色，随机亮出牌堆中一张此类别或颜色的牌，然后令一名角色获得之。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xuxin', name: '徐馨', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'xuxin_yuxian', name: '育贤',
                description: '①每轮开始时，你可依次选择至多四张手牌，展示并依次记录花色直到下一轮开始时；②当其他角色于其出牌阶段内使用牌时，若你记录的第X个花色与此牌相同（X为其本阶段使用的牌数），你可以与其各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'xuxin_minshan', name: '愍善',
                description: '当你受到1点伤害后，你可以令一名角色随机获得两张牌堆中的牌（优先获得“育贤”记录的花色）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'yangfeng', name: '杨奉', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yangfeng_xuetu', name: '血途',
                description: '转换技，出牌阶段限一次，阳：你可以令一名角色回复1点体力；阴：你可以令一名角色摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'yangfeng_weiming', name: '威命',
                description: '使命技，出牌阶段开始时，你选择一名未被记录过的其他角色，记录之。成功：若你杀死一名未被记录过的角色，则“血途”改为“出牌阶段每项限一次，你可以：1.令一名角色回复1点体力；2.令一名角色摸两张牌”。失败：若一名被记录过的角色死亡，则“血途”改为“转换技，出牌阶段限一次，阳：你可以回复1点体力，令一名角色弃置两张牌；阴：你可以摸一张牌，对一名角色造成1点伤害”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
        ],
    },

    {
        id: 'yangwan', name: '杨婉', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'yangwan_youyan', name: '诱言',
                description: '你的回合内限一次（弃牌阶段开始前复原此技能），当你的牌不因使用或打出而置入弃牌堆时，你可以从牌堆中获得本次置入弃牌堆的牌之外每种花色的牌各一张。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'yangwan_zhuihuan', name: '追还',
                description: '结束阶段，你可以选择一名角色。然后该角色的下个准备阶段，若此期间内对其造成过伤害的角色体力值大于其，则受到其造成的2点伤害，否则随机弃置两张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhangchangpu', name: '张昌蒲', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhangchangpu_yanjiao', name: '严教',
                description: '出牌阶段限一次，你可以选择一名其他角色并亮出牌堆顶的四张牌，令该角色将这些牌分成点数之和相等的两组并将这两组牌分配给你与其，然后将剩余未分组的牌置入弃牌堆。若未分组的牌数大于1，你本回合的手牌上限-1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangchangpu_shenshen', name: '省身',
                description: '当你受到伤害后，你可以摸一张牌（若你的手牌数为全场最少，改为摸两张牌），令下一次发动“严教”亮出的牌数+1（若你的体力值为全场最少，改为+2）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'zhongyao', name: '钟繇', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhongyao_huomo', name: '活墨',
                description: '当你需要使用基本牌时（你本回合使用过的基本牌除外），你可以将一张黑色非基本牌置于牌堆顶，视为使用此基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhongyao_zuoding', name: '佐定',
                description: '当其他角色于其出牌阶段内使用♠牌指定目标后，若本阶段没有角色受到过伤害，你可以令其中一名目标角色摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhoufei_jie', name: '界周妃', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'zhoufei_liangyin', name: '良姻',
                description: '①当有牌移出游戏时，你可以令一名手牌数大于你的其他角色摸一张牌；②当有游戏外的牌进入角色的手牌区时，你可以令一名手牌数小于你的其他角色弃置一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'zhoufei_kongsheng', name: '箜声',
                description: '准备阶段、当你失去或回复体力时，你可以将当前回合角色的若干张牌扣置于其武将牌上。若如此做，该角色的结束阶段，你可以使用其中一张牌，然后其获得其余的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    // ── 辅助/特殊辅助（33 个）──

    {
        id: 'caosong', name: '曹嵩', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caosong_lilu', name: '礼赂',
                description: '摸牌阶段，你可以改为将手牌摸至体力上限（至多摸至五张），然后交给一名其他角色至少一张手牌。若你给出的牌数大于你上一次以此法给出的牌数，你加1点体力上限并回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'caosong_yizheng', name: '翊正',
                description: '结束阶段，你可以选择一名其他角色。直到你的下回合开始，当该角色造成伤害或回复体力时，若其体力上限小于你，你减1点体力上限，然后此伤害值或回复值+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'changxi', name: '昌豨', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'changxi_fance', name: '反侧',
                description: '若本阶段没有角色使用/获得牌，你可以将你场上一张牌当【无懈可击】／【洞烛先机】使用。若你的体力值/手牌数等于上限，你可以将至少半数手牌当【桃园结义】/【出其不意】使用。若场上没有武器牌/与你势力不同的角色，你可以视为使用【借刀杀人】/【远交近攻】。结算后，若上文的所有前半句皆不满足，你交换之。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'chengong_jie', name: '界陈宫', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chengong_jie_mingce', name: '明策',
                description: '出牌阶段限一次，你可以交给一名其他角色一张装备牌或【杀】，并选择另一名角色，令其选择一项：1.视为对你选择的角色使用一张【杀】，若此【杀】造成过伤害，你与其各摸一张牌；2.令你与其各摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chengong_jie_zhichi', name: '智迟',
                description: '锁定技，当你于回合外受到伤害后，本回合【杀】和普通锦囊牌对你无效。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'diaochan_sp', name: 'SP貂蝉', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'diaochan_sp_mihui', name: '秘会',
                description: '每轮结束时，你可以选择一名男性角色，你先执行一个含三个你选择的阶段的额外回合，然后其执行一个含剩余三个阶段的额外回合。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'diaochan_sp_sizhi', name: '死志',
                description: '准备阶段或当你受到伤害后，你可摸两张牌并拼点：除非赢的拼点牌为红色，否则须重复此流程；然后此回合结束阶段，你失去没赢次数点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'dongzhao_sp', name: 'SP董昭', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'dongzhao_sp_xianlve', name: '先略',
                description: '①己方主公的回合开始时，你可以记录一个普通锦囊牌的牌名（覆盖之前的记录）；②每回合限一次，当其他角色使用与记录的牌牌名相同的牌结算后，你摸两张牌并将其中任意张牌分配给任意角色，然后你记录一个普通锦囊牌的牌名。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'dongzhao_sp_zaowang', name: '造王',
                description: '限定技，出牌阶段，你可以令一名角色加1点体力上限，回复1点体力并摸三张牌，然后若其为：己方忠臣，当己方主公死亡时，其与己方主公交换身份牌；敌方忠臣，当其被己方主公或己方忠臣杀死时，己方获胜。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'feishi', name: '费诗', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'feishi_zanhe', name: '攒和',
                description: '当你需要使用基本牌时，可依次与你手牌数相差一、二、三的其他角色交换手牌，若因此交换了三次，你视为使用之；若你手牌数未减少，此技能本轮失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'feishi_anzuo', name: '按祚',
                description: '限定技，出牌阶段，你可令一名角色加1点体力上限，其每回合首次：失去所有手牌后，回复1点体力；回满体力后，减1点体力上限。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'guanning', name: '管宁', maxHp: 7, startingHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'guanning_dunshi', name: '遁世',
                description: '每回合限一次，你可以视为使用或打出一张【杀】／【闪】／【桃】／【酒】。然后当前回合角色本回合下次造成伤害时，你选择两项：1.防止此伤害，然后你从三个其未拥有的包含“仁义礼智信”的技能中选择一个令其获得；2.减1点体力上限并摸X张牌（X为你选择过选项3的次数）；3.删除此技能描述中你本次视为使用或打出的牌名。【包含“仁义礼智信”的技能：仁-仁德（liubei_jie_rende）、仁心、仁善、仁政；义-忠义、义烈、义绝（guanyu_jie_yijue、guanyu_sp_yijue）、天义、义从、尚义、豪义、义襄；礼-同礼、礼赂；智-集智、智诫、智盟、智愚、智迟、智对；信-崇信、众信】',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'guanping_jie', name: '界关平', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'guanping_jie_longyin', name: '龙吟',
                description: '当一名角色于其出牌阶段内使用【杀】时，你可以弃置一张牌，令此【杀】不计入此阶段使用次数，若此【杀】为红色，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'guanping_jie_jieyong', name: '竭勇',
                description: '你可将手牌中最后一张红色牌当【杀】使用或打出。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huanjie', name: '桓阶', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'huanjie_jianli', name: '谏立',
                description: '出牌阶段限两次，你可以交给一名其他角色至多两张牌，令其可以使用一张手牌。除非其使用牌且造成了伤害，否则其对你造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'huanjie_qingzheng', name: '清政',
                description: '每回合每项限一次，当X增大时（X为你的体力值、手牌数、装备区牌数中为1的数量），你可以选择一项：1.摸X张牌；2.回复X点体力；3.随机将牌堆中的X张装备牌置入装备区。然后若发动此技能时X为3，此技能视为未发动过且你使用当前手牌无次数限制。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'huanjie_shi', name: '势桓阶', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'huanjie_shi_gongmou', name: '共谋',
                description: '准备阶段，你可以与一名其他角色交换手牌，然后你获得技能“奇策”且其获得技能“看破”直至本回合结束。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'huanjie_shi_zhengshuo', name: '正朔',
                description: '限定技，出牌阶段，你可以令所有角色弃置所有手牌并洗牌，然后所有角色各摸四张牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'huban', name: '胡班', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huban_huiyun', name: '晖云',
                description: '你可以将一张牌当【火攻】使用，然后于此牌结算结束后选择一项（每个选项每轮限一次）：1.令目标可以使用其展示的牌，然后重铸你的所有手牌；2.令目标可以使用一张手牌，然后重铸展示牌；3.令目标摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'hulie', name: '胡烈', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'hulie_chuanyu', name: '传舆',
                description: '每轮开始时，你可交给一名角色1张牌，称为“舆”。每当“舆”因使用进入弃牌堆时，你可将其交给本轮未获得过“舆”的一名角色。每轮结束时，弃置所有“舆”，你可令本轮所有获得过“舆”的角色依次视为对你指定的一名角色使用【杀】（不限距离）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'hulie_yitou', name: '倚投',
                description: '其他角色的出牌阶段开始时，若其手牌数为全场最多，你可将所有手牌交给该角色，直到本回合结束，该角色造成伤害后，你摸1张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'liaohua', name: '廖化', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liaohua_dangxian', name: '当先',
                description: '锁定技，回合开始时，你选择并执行除结束阶段和准备阶段外两个不同的阶段，若你选择的阶段相邻，你失去1点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'liaohua_fuxi', name: '伏枥',
                description: '准备/结束阶段，你可以与一名其他角色交换手中的【闪】/【杀】，交换完后，手牌数少的角色可以视为对手牌数多的角色使用一张【决斗】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'lisu', name: '李肃', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'lisu_lixun', name: '利熏',
                description: '锁定技，①当你受到伤害时，防止此伤害，然后你获得伤害值数个“珠”标记；②出牌阶段开始时，你进行一次判定，若判定结果点数小于“珠”的数量，你弃置任意张手牌（至多为“珠”的数量），然后你失去X点体力（X为“珠”的数量与你弃置的牌数之差）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'lisu_kuizhu', name: '馈珠',
                description: '出牌阶段结束时，你可以将手牌摸至与一名其他角色相同（至多摸至五张），然后你选择一项：1.移去1个“珠”；2.令其对其攻击范围内的一名角色造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'liulanzhi', name: '刘兰芝', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'liulanzhi_xiangfu', name: '相赴',
                description: '每回合每项限一次，当你需要使用基本牌时，你可以选择一名其他异性角色，与其同时将手牌向对方调整一张，若你与其手牌数之差（你的手牌数减其手牌数）变化符合以下条件，则视为使用之：1.相思·正负性不变，【杀】；2.相逢·变为0，【酒】；3.相失·变为之前的相反数，【闪】；4.相守·未变化，【桃】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'liulanzhi_yixin', name: '一心',
                description: '锁定技，你“相赴”唯一选择的其他角色视为拥有技能“相赴”。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'liushan_jie', name: '界刘禅', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liushan_jie_xiangle', name: '享乐',
                description: '锁定技，当你成为一名角色使用【杀】的目标后，该角色选择一项：1.弃置一张基本牌；2.令此【杀】对你无效。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'liushan_jie_fangquan', name: '放权',
                description: '出牌阶段开始前，你可以跳过出牌阶段，令你本回合的手牌上限等于体力上限。若如此做，本回合结束时，你可以弃置一张手牌，令一名其他角色执行一个额外的回合。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'liushan_jie_ruoyu', name: '若愚',
                description: '主公技，觉醒技，准备阶段，若你是体力值最小的角色，你加1点体力上限并回复1点体力，然后获得技能“激将”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START, commanderOnly: true,
            },
        ],
    },

    {
        id: 'liuyao', name: '刘繇', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liuyao_yepo', name: '野破',
                description: '每回合限一次，若已受伤角色数等于你的手牌数，你可以将至少一张牌当【桃】或【杀】使用。然后若仍等于，你可以再重铸另一牌名的若干张牌，以分配等量点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'liuyao_xiaju', name: '狭局',
                description: '出牌阶段，你可以令上一名使用回复牌的角色摸一张牌、上一名使用伤害牌的角色弃置至少一张牌。然后若二者手牌数大小关系未因此改变，你结束本回合、使用任意张弃置牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'liuyong', name: '刘永', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            { 
	id: 'liuyong_zhuning', name: '诛佞', 
	description: '出牌阶段限一次，你可以交给一名其他角色若干张牌并这些牌标记为“隙”，然后你可以视为使用一张无次数限制的【杀】或伤害类锦囊牌，若此牌未造成伤害，此技能视为未发动过。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
            { 
	id: 'liuyong_fengxiang', name: '封乡', 
	description: '锁定技，①当一名角色的手牌数改变后，若手牌中“隙”唯一最多的角色改变，你摸一张牌；②当你受到伤害后，手牌中“隙”唯一最多的角色回复1点体力（若不存在，则你摸一张牌）。', type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD },
        ],
    },

    {
        id: 'lusu_mou', name: '谋鲁肃', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lusu_mou_duduan', name: '独断',
                description: '回合开始时，你可以摸一张牌，令你本回合跳过判定、摸牌、出牌、弃牌中的一个阶段，然后交换另外两个阶段的顺序（每阶段限跳过一次）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'lusu_mou_yinglue', name: '英略',
                description: '出牌阶段各限一次，你可以令一名角色：1.失去1点体力，下个摸牌阶段摸牌数+2；2.摸两张牌，下个弃牌阶段手牌上限-2。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lusu_mou_mengshi', name: '盟势',
                description: '限定技，结束阶段，你可失去X点体力，然后选择两名其他角色，令体力较少的角色回复X点体力（至多回复至其体力上限），再令体力较多的角色失去X点体力（X为两者体力值的差）。每回合结束时，你摸一张牌并回复1点体力直到一名“盟势”角色死亡。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'lusu_sp', name: 'SP鲁肃', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lusu_sp_zhenji', name: '赈济',
                description: '你可以跳过摸牌阶段并视为使用一张【五谷丰登】，若如此做，之结算结束后，你可以获得于本回合置入弃牌堆的所有牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'lusu_sp_mengmo', name: '盟谟',
                description: '你可以将手牌弃至与一名其他角色等量，视为使用一张【无懈可击】并与其交换区域内的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'majun', name: '马钧', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'majun_qiaosi', name: '巧思',
                description: '你可以将【杀/酒/铁索连环】【闪/桃/过河拆桥】当另一侧一张牌使用并将两者移至同侧。任意侧唯一需要使用的牌名改为【无中生有】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'mazhong', name: '马忠', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'mazhong_fuman', name: '抚蛮',
                description: '出牌阶段每名角色限一次，你可以将一张手牌交给一名其他角色并令此牌视为【杀】，然后其使用此【杀】结算结束后，若此【杀】造成过伤害，则你摸两张牌，否则你摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'pangdegong', name: '庞德公', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'pangdegong_heqia', name: '和洽',
                description: '出牌阶段开始时，你可以选择一项：1.交给一名其他角色若干张牌；2.令一名有手牌的其他角色交给你若干张牌。获得牌的角色可以将一张手牌当任意一张无距离与次数限制的基本牌使用（此牌目标数上限至多为其获得的牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'pangdegong_yinyi', name: '隐逸',
                description: '锁定技，每回合限一次，当你受到其他角色造成的普通伤害时，若该角色的手牌数和体力值与你均不相等，防止此伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'panjun', name: '潘濬', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'panjun_guanwei', name: '观微',
                description: '每回合限一次，一名角色的出牌阶段结束时，若其本回合使用过至少两张牌且这些牌花色均相同，你可以弃置一张牌，令其摸两张牌并于此阶段结束后执行一个额外的出牌阶段。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'panjun_gongqing', name: '公清',
                description: '锁定技，当你受到伤害时，若伤害来源的攻击范围小于3，此伤害调整为1；若大于3，防止此伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'ruanji', name: '阮籍', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'ruanji_tongzui', name: '同醉',
                description: '其他角色使用仅指定自己为目标的基本牌或普通锦囊牌时，你可以翻面并成为此牌的额外目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'ruanji_yonghuai', name: '咏怀',
                description: '你仅成为过一张牌的目标的回合结束时，你可以视为使用一张与该牌牌名字数和为 5 的基本牌或普通锦囊牌；若你不处于【酒】状态，以此法使用的牌仅对一个目标生效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'wangchang_zu', name: '族王昶', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangchang_zu_kaiji', name: '开济',
                description: '出牌阶段限一次，你可以选择一名角色（每名角色每轮限一次），令其弃置你的一张手牌。若此牌可以使用，你可以使用之并摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangchang_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xiangchong', name: '向宠', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'xiangchong_weilv', name: '维律',
                description: '出牌阶段，你可以废除一个装备栏，令一名其他角色获得一张牌堆中对应类型的装备牌并回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xiangchong_tongshang', name: '同裳',
                description: '每轮开始时，你指定一名其他角色，本轮与其共享双方所有装备效果。你发动对方装备的效果时可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'yangzhong_zu', name: '族杨众', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yangzhong_zu_juetu', name: '绝途',
                description: '锁定技，弃牌阶段开始时，你选择手牌中每种花色的牌各一张，将其余的手牌置入弃牌堆，然后令一名角色弃置一张手牌。若你手牌中没有此花色的牌，则你对其造成1点伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'yangzhong_zu_kudu', name: '苦渡',
                description: '限定技，结束阶段，你可以重铸两张牌，令一名角色于其回合结束时摸一张牌直到其以此法获得了X张牌（X为你重铸的牌的点数之差且至多为5），然后其于最后一个以此法获得牌的回合结束后执行一个额外的回合。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'yang_zu_quhuo', name: '去惑',
                description: '当你每回合第一次不因使用、打出或弃置而失去手牌中的【酒】或装备牌后，你可以令一名同族角色回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'yuanshu_mou', name: '谋袁术', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yuanshu_mou_jinming', name: '矜名',
                description: '回合开始时，你选择一项。若如此做，回合结束时，你摸记录的数值张牌并记录本次选择的选项的序号（覆盖之前的记录），然后若你未于本回合〔1.回复过1点体力；2.弃置过两张牌；3.使用过三种类型的牌；4.造成过4点伤害〕，你移除该选项。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'yuanshu_mou_xiaoshi', name: '枭噬',
                description: '出牌阶段限一次，当你使用基本牌或普通锦囊牌时，你可以额外指定一个目标（无距离限制）。若此牌未造成伤害，你选择一项：1.失去1点体力；2.令其中一名目标角色摸记录的数值张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'yuanshu_mou_weidi', name: '伪帝',
                description: '锁定技，你视为拥有主公的主公技。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zaozhi', name: '枣祗', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zaozhi_jisu', name: '积粟',
                description: '锁定技，若如下做后X未增加，你以将牌置于武将牌上的方式使用牌并摸牌至X张。（X为点数大于手牌数的武将牌上牌数）',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhangyi_sp', name: 'SP张翼', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhangyi_sp_dianjun', name: '殿军',
                description: '锁定技，回合结束时，你受到1点伤害并执行一个额外的出牌阶段。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'zhangyi_sp_kangrui', name: '亢锐',
                description: '当一名角色于其回合内首次受到伤害后，你可以摸一张牌并选择一项：1.其回复1点体力；2.其本回合下次造成的伤害+1。若如此做，当其于本回合造成伤害时，其本回合的手牌上限等于0。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'zhaoyan', name: '赵俨', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhaoyan_tongxie', name: '同协',
                description: '出牌阶段开始时，你可以令你和至多两名其他角色获得“协”标记直到你的下回合开始，然后其中手牌唯一最少的角色摸一张牌（当有“协”标记的角色：1.不因此技能使用的仅指定唯一目标的【杀】结算结束后，其他有“协”标记的角色可以依次对目标使用一张无距离限制的【杀】；2.受到伤害时，本回合未失去过体力的一名其他有“协”标记的角色可以防止此伤害并失去1点体力）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhaoang', name: '赵昂', maxHp: 4, startingHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhaoang_zhongjie', name: '忠节',
                description: '每轮限一次，当一名角色因失去体力而进入濒死状态时，你可以令其回复1点体力并摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'zhaoang_sushou', name: '夙守',
                description: '一名角色的出牌阶段开始时，若其手牌数是全场唯一最多的，你可以失去1点体力并摸X张牌。若此时不是你的回合内，你观看当前回合角色一半数量的手牌（向下取整），你可以用至多X张手牌替换其中等量的牌。（X为你已损失的体力值）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
        ],
    },

    {
        id: 'zhongyao_sp', name: 'SP钟繇', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhongyao_sp_huomo', name: '活墨',
                description: '每回合限一次，你可将一张黑色牌置于牌堆顶，视为使用同花色的基本牌或仅存在黑色实体的普通锦囊牌，然后从牌堆底摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhongyao_sp_zuoding', name: '佐定',
                description: '当一名角色成为♠牌的目标后，你可以令其摸一张牌，并选择是否展示：若此牌为黑色则取消该目标；若此牌为红色则你弃置一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'zhongyao_sp_huihao', name: '挥毫',
                description: '锁定技，发动“佐定”后，若你本局使用过所有基本牌和仅存在黑色实体的普通锦囊牌，重置“活墨”。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sima_hui', name: '司马徽', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'sima_hui_jiancai', name: '荐才',
                description: '游戏开始时，你令一名角色获得技能“火计”（一回合限2次），然后令一名角色获得“连环”（一回合限2次）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'sima_hui_yinshi', name: '隐士',
                description: '①当一名角色受到属性伤害时，若其处于连环状态且是此次伤害传导的起点，你可观看牌堆顶的X张牌并分配给任意角色（X为横置的角色数量）；②锁定技，当你受到属性伤害或锦囊牌造成的伤害时，若你未拥有技能“火计”和“连环”，你防止此伤害',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
        grantedSkills: [
            {
                id: 'wolong_huoji', name: '火计',
                description: '出牌阶段，你可以将一张红色手牌当【火攻】使用。一回合限2次。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'pangtong_lianhuan', name: '连环',
                description: '出牌阶段，你可以将一张手牌当【铁索连环】使用或重铸。一回合限2次。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'tang_zhou', name: '唐周', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'tangzhou_xieji', name: '泄机',
                description: '锁定技，每回合结束后，你依次执行前两个可完全执行项：1.明置你和一名其他角色所有手牌；2.弃置所有【闪】；3.获得或弃置一张明置的【杀】并对其所有者造成1点伤害；4.执行一个额外回合。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // ── 辅助/进攻辅助（10 个）──

    {
        id: 'caomao_sp', name: 'SP曹髦', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caomao_sp_qianlong', name: '潜龙',
                description: '锁定技，①当你：1.获得牌后，你获得1个“决”；2.受到1点伤害后，你获得2个“决”；3.造成1点伤害后，你获得3个“决”（你至多拥有20个“决”）。②若你拥有的“决”不少于：1个，你获得技能“清正”；5个，你获得技能“酒诗”；10个，你获得技能“放逐”；15个，你获得技能“决进”。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caomao_sp_juetao', name: '决讨',
                description: '出牌阶段限一次，你可以失去任意个“决”，摸失去“决”数量一半（向下取整）的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caomao_sp_zhushi', name: '助势',
                description: '主公技，每名其他魏势力的角色的回合限一次，当该角色回复体力时，其可以令你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED, commanderOnly: true,
            },
        ],
        // 潜龙达到阈值后获得的技能（清正 / 酒诗 / 放逐复用已有实现，只有决进是本武将独有）
        grantedSkills: [
            {
                id: 'caocao_jie_qingzheng', name: '清正',
                description: '出牌阶段开始时，你可以弃置手牌中一种花色的所有牌，并观看一名有手牌的其他角色的手牌，弃置其中一种花色的所有牌，若其被弃置的牌数小于你弃置的牌数，你对其造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'caozhi_jie_jiushi', name: '酒诗',
                description: '①当你需要使用【酒】时，若你的武将牌正面朝上，你可以翻面，视为使用一张【酒】；②当你受到伤害后，若你的武将牌背面朝上且于受到此伤害时也背面朝上，你可以翻面；③当你翻面后，你从牌堆中随机获得一张锦囊牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caopi_jie_fangzhu', name: '放逐',
                description: '当你受到伤害后，你可以令一名其他角色选择一项：1.摸X张牌并翻面；2.弃置X张牌并失去1点体力。（X为你已损失的体力值）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caomao_sp_juejin', name: '决进',
                description: '限定技，出牌阶段，你可以将牌堆、弃牌堆、场上、所有角色的【闪】【桃】【酒】移出游戏。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'dongyun_xing', name: '星董允', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'dongyun_xing_bishi', name: '弼士',
                description: '每轮限一次，一名角色的回合结束时，你可以：交给其任意张牌，然后若其手牌数与体力值相等，其于此回合结束后执行一个仅有出牌阶段的额外回合（此出牌阶段内：1.其使用的第一张牌不能被响应；2.其使用伤害牌时，你摸一张牌）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'dongyun_xing_zhengting', name: '正听',
                description: '出牌阶段限一次，你可以与一名其他角色观看对方的手牌，然后你选择一项：1.你与其各选择手牌中每种花色各一张，然后弃置其余的手牌；2.你与其随机获得手牌中每种未包含的花色的牌各一张。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'duanwei', name: '段煨', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'duanwei_langmie', name: '狼灭',
                description: '其他角色的出牌阶段结束时，若其此阶段使用过两张或更多同类型的牌，你可以摸一张牌；其他角色的结束阶段，若其此回合造成了2点或更多伤害，你可以弃置一张牌对其造成1点伤害',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'hanfu', name: '韩馥', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'hanfu_jieying', name: '节应',
                description: '结束阶段，你可以选择一名其他角色，该角色下回合使用仅指定一个目标的【杀】或普通锦囊牌无距离限制且可多指定一个目标，且当其造成伤害后，其无法再使用牌直到回合结束。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'hanfu_weipo', name: '危迫',
                description: '锁定技，其他角色使用【杀】或普通锦囊牌指定你为目标后，你将手牌摸至体力上限，然后若此牌结算完毕时你的手牌数减少，你交给使用者一张手牌且此技能失效直到你的下回合开始。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'laiyinger', name: '来莺儿', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'laiyinger_xiaowu', name: '绡舞',
                description: '出牌阶段限一次，你可以选择你的上家或下家并选择一名终止角色，这些角色按此方向依次选择一项：1.令你摸一张牌；2.摸一张牌。若选择令你摸牌的角色较多，你获得1个“沙”标记；若选择令自己摸牌的角色较多，你对令自己摸牌的角色各造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'laiyinger_huaping', name: '化萍',
                description: '限定技，当一名角色死亡时，若该角色不为你，则你可以获得该角色当前所有武将技能并失去技能“绡舞”、移去所有“沙”标记并摸等量张牌，否则你可以令一名其他角色获得技能“沙舞”并将所有“沙”标记交给其。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'laiyinger_shawu', name: '☆沙舞',
                description: '当你使用【杀】指定一名角色为目标后，你可以弃置两张手牌或移去1个“沙”标记，对其造成1点伤害。若你移去了“沙”标记，你摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'lusu_shen', name: '神鲁肃', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lusu_jing_tamo', name: '榻谟',
                description: '限定技，出牌阶段，你失去1点体力，然后重新排列所有角色的座次（统率三军模式中，此调整不影响行动顺序）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lusu_jing_dingzhou', name: '定州',
                description: '出牌阶段限一次，你可以交给一名场上有牌的其他角色X张牌（X为其场上的牌的数量），然后你获得其场上的所有牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lusu_jing_zhimeng', name: '智盟',
                description: '回合结束后，你可以选择一名手牌数不大于Y的其他角色（Y为你的手牌数+1），与其交换手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'wanniangongzhu', name: '万年公主', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'wanniangongzhu_zhenge', name: '枕戈',
                description: '准备阶段，你可以令一名角色的攻击范围+1（每名角色至多+5）。若所有除其以外的角色都在其攻击范围内，你可以令其视为对你选择的另一名角色使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'wanniangongzhu_xinghan', name: '兴汉',
                description: '锁定技，当被“枕戈”选择过的角色使用本回合的第一张【杀】造成伤害后，你摸一张牌（若你的手牌数不是全场唯一最多的，改为摸X张牌，X为其攻击范围且至多为5）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'wuyi', name: '吴懿', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'wuyi_benxi', name: '奔袭',
                description: '每轮开始时，你可以选择一名其他角色，本轮内：1.其攻击范围内的其他角色视为在你的攻击范围内；2.当你使用【杀】或普通锦囊牌时，可以额外指定其攻击范围内的一名其他角色为目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'wuyi_shibian', name: '识变',
                description: '当你距离1以内的角色每回合首次使用【杀】或普通锦囊牌结算结束后，你可以摸一张牌，然后你可以视为使用此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'yangzhi', name: '杨芷', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'yangzhi_huaishuang', name: '怀霜',
                description: '锁定技，结束阶段，你从牌堆/弃牌堆获得一张【桃】，然后失去1点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'yangzhi_wanyi', name: '婉嫕',
                description: '回合结束时，你可以选择一名其他角色并展示所有手牌直到你的下回合开始。当该角色于回合外需要使用或打出牌时，其可暗置你的一张明置手牌，然后视为使用或打出之。当你的明置手牌减少时，你可令一名手牌数小于你的角色摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'yuejiu', name: '乐就', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'lejiu_cuijin', name: '催进',
                description: '当你或你攻击范围内的其他角色使用【杀】或【决斗】时，你可以弃置一张牌，令此牌对目标角色造成的伤害 + 1。每名目标限一次，当此牌被无效或抵消后、或造成的伤害被防止时，你摸两张牌，对使用者造成 1 点伤害',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 辅助/团队保护（1 个）──

    {
        id: 'caochong_shu', name: '数曹冲', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caochong_shu_chengxiang', name: '称象',
                description: '你的手牌上限 +2。当你成为其他角色使用牌的目标时，你可以弃置至少两张 能通过加、减、乘、除和括号（每张牌恰好使用一次）算出此牌点数的 牌，以取消此牌的任意个目标，然后你摸两张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'caochong_shu_renxin', name: '仁心',
                description: '当其他角色进入濒死状态时，你可以翻面并弃置一张装备牌，令其将体力回复至1点。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    // ── 辅助/控制（1 个）──

    {
        id: 'yangxiu', name: '杨修', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yangxiu_danlao', name: '啖酪',
                description: '当你成为【杀】或普通锦囊牌的目标后，若你不是此牌的唯一目标，你可以摸一张牌，令此牌对你无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'yangxiu_jilei', name: '鸡肋',
                description: '当你受到伤害后，你可以声明一种牌的类别，令伤害来源不能使用、打出或弃置你声明的此类手牌直到该角色的下个回合开始。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    // ── 牌差/多摸牌（79 个）──

    {
        id: 'bulianshi_jie', name: '界步练师', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'bulianshi_anxu', name: '安恤',
                description: '出牌阶段限一次，你可以获得两名角色各一张牌。然后你展示一张牌并交给其中手牌较少的角色，若不为♠，你摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'bulianshi_zhuiyi', name: '追忆',
                description: '限定技，结束阶段，你可令一名其他角色摸三张牌并回复1点体力。然后你死亡时，可以对其再次发动本技能。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'caoren', name: '曹仁', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caoren_bangbei', name: '佯北',
                description: '准备阶段和结束阶段，你可以翻面并摸三张牌。当你使用【杀】或普通锦囊牌指定唯一目标后，其可以弃置所有手牌令此技能本回合失效。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caoren_yinfeng', name: '阴锋',
                description: '锁定技，当你每回合首次造成伤害后，将受伤角色体力上限减至其体力值，且其接下来造成和受到的伤害均视为失去体力，直到你下回合开始。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'caoxian', name: '曹宪', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'caoxian_lingxi', name: '灵犀',
                description: '出牌阶段开始时或结束时，你可以将至多体力上限张牌置于你的武将牌上，称为“翼”（当有一张“翼”被移去后，你将手牌数调整至“翼”包含的花色数的两倍）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'caoxian_zhifou', name: '知否',
                description: '当你使用牌结算结束后，若你本回合未选择过此技能的所有选项，你可以移去至少X张“翼”（X为你本回合发动此技能的次数），选择一名角色并选择本回合未选择过的一项，令其执行之：1.将一张牌置入“翼”；2.弃置两张牌；3.失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'chengui', name: '陈珪', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chengui_yingtu', name: '营图',
                description: '每回合限一次，当你距离1的其他角色于摸牌阶段外获得牌后，你可以获得该角色的一张牌，然后交给你的下家/上家一张牌。若以此法给出的牌为装备牌，获得牌的角色使用之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'chengui_congshi', name: '从势',
                description: '锁定技，当一名角色使用一张装备牌结算结束后，若其装备区里的牌数为全场最多的，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'chenshi', name: '陈式', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            { 
	id: 'chenshi_qingbei', name: '擎北', 
	description: '①每轮开始时，你选择任意种花色，令你本轮不能使用这些花色的牌；②当你使用一张有花色的手牌后，你摸X张牌（X为你本轮选择的花色数）。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START },
        ],
    },

    {
        id: 'chenwu', name: '陈武', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'chenwu_yilie', name: '毅烈',
                description: '锁定技，若你本回合使用基本牌和摸两张牌的次数相同，你使用【杀】无次数限制，锦囊牌视为【无中生有】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'chenzhi', name: '陈祗', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'chenzhi_quanshi', name: '权势',
                description: '转换技，当你使用牌时，你可以：阳：摸此牌名字数张牌，令此牌不可响应，若此牌未造成伤害则此技能本回合失效；阴：弃此牌名字数张牌，令此牌不可响应，若此牌造成伤害则此技能本回合失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'chenzhi_chouxi', name: '仇隙',
                description: '当你受到伤害后，你可视为使用一张无次数限制的牌名字数至多为X的伤害牌（X为本轮此技能发动的次数）。当你弃置手牌后，若弃置手牌数大于当前你剩余手牌数，你随机获得一张牌名字数至多为X的伤害牌且此牌使用无次数限制。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'duyu', name: '杜预', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'duyu_sanchen', name: '三陈',
                description: '出牌阶段限一次，你可以令一名角色摸三张牌并弃置三张牌。若其弃置的牌类别均不同，其摸一张牌，本技能视为未发动过且本阶段不能再选择其为目标。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'duyu_zhaotao', name: '昭讨',
                description: '觉醒技，准备阶段，若你发动过至少3次“三陈”，你减1点体力上限并获得技能“破竹”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        grantedSkills: [
            {
                id: 'duyu_pozhou', name: '破竹',
                description: '出牌阶段，你弃置一张手牌并展示一名其他角色的一张手牌，若花色不同，你对其造成一点伤害。若未造成伤害，此技能本回合失效。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'feiyi', name: '费祎', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'feiyi_yanru', name: '晏如',
                description: '出牌阶段各限一次，若你的手牌数为：奇数，你可以摸三张牌并弃置至少半数手牌；偶数，你可以弃置至少半数手牌并摸三张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'feiyi_hezhong', name: '和衷',
                description: '每回合各限一次，当你的手牌数变化为1后，你可以展示之并摸一张牌，然后你可以令你本回合使用下一张点数大于/小于展示牌的普通锦囊牌额外结算一次。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'guohuai_jie', name: '界郭淮', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guohuai_jingce', name: '精策',
                description: '①一名角色的出牌阶段结束时，你可以摸你本回合使用过的牌的类别数张牌；②当你于回合内使用每种花色的第一张牌结算结束后，你的手牌上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'guotu_jie', name: '界郭图逢纪', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'guotu_jie_jigong', name: '急攻',
                description: '出牌阶段开始时，你可以摸至多三张牌，令你本回合的手牌上限等于X（X为你本阶段造成的伤害值），然后此阶段结束时，若X不小于你摸的牌数，你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'guotu_jie_shifei', name: '饰非',
                description: '当你需要使用或打出【闪】时，你可以令当前回合角色摸一张牌，然后若其手牌不是全场唯一最多，你弃置手牌全场最多的角色一张牌，视为你使用或打出一张【闪】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'handang_jie', name: '界韩当', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'handang_gongqi', name: '弓骑',
                description: '出牌阶段限一次，你可以弃置一张牌，令你本阶段攻击范围无限且使用与此牌花色相同的【杀】不计入次数限制，然后若此牌为装备牌，你可以弃置一名其他角色的一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'handang_jiefan', name: '解烦',
                description: '限定技，出牌阶段，你可以选择一名角色，令所有攻击范围内含有其的角色依次选择一项：1.弃置一张武器牌；2.令其摸一张牌。然后若此时是第一轮，你于此回合结束时复原此技能。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'heqi_shi', name: '势贺齐', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'heqi_shi_shanxi', name: '闪袭',
                description: '出牌阶段每名角色限一次，你可以将一张“应机”牌当作【决斗】对一名其他角色使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'heqi_shi_qizhou', name: '绮胄',
                description: '①有牌进入你的判定区或者装备区后，你可以将一名角色的一张手牌标记为“应机”牌；然后若此牌为【杀】，则你下次以此法发动后摸两张牌且标记为“应机”牌。②摸牌阶段，你额外摸两张牌且标记为“应机”牌。【“应机”牌：每名角色的回合结束后，所有角色将其手牌中的“应机”牌置入弃牌堆】',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'huangyueying_jie', name: '界黄月英', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'huangyueying_jie_jizhi', name: '集智',
                description: '当你使用一张非转化的锦囊牌时，你可以摸一张牌。若此牌为基本牌，你可以弃置此牌，令你本回合的手牌上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'huangyueying_jie_qicai', name: '奇才',
                description: '锁定技，①你使用锦囊牌无距离限制；②当其他角色弃置你装备区里的防具牌时，取消之。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huangyueying_mou', name: '谋黄月英', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'huangyueying_mou_lixian', name: '理贤',
                description: '①当你受到伤害后，你可将一张牌当【无中生有】使用；②当你以此法使用过三种不同牌名的锦囊牌后，你可以于结束阶段发动此技能。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'huangyueying_mou_bingcai', name: '并才',
                description: '当每回合的第一张基本牌被使用时，你可以重铸一张牌。若这两张牌均为伤害牌或非伤害牌，你令第一张基本牌对目标角色再结算一次。若你以此法重铸了锦囊牌，你为“理贤”添加一种牌名：【顺手牵羊】；【过河拆桥】；【铁索连环】。若以上牌名均已添加，你可以于准备阶段发动“理贤”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'jianggan_mou', name: '谋蒋干', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'jianggan_mou_mingfang', name: '明访',
                description: '①回合开始时，你可令一名其他角色展示一张手牌，以此法展示的牌在其手牌中时，其受到的伤害+1；②出牌阶段开始时，你可与一名其他角色拼点。若你赢，你对其造成1点伤害且本回合结束阶段可再次拼点；若你没赢，你摸一张牌并与其横置。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'jianggan_mou_jibian', name: '急辩',
                description: '你拼点时，可以摸至多三张牌。若如此做，你本次拼点的牌点数-X。（X为本次摸牌数）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'jiping', name: '吉平', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'jiping_dandu', name: '酖毒',
                description: '锁定技，其他角色的出牌阶段，其使用锦囊牌结算结束后，其于摸牌阶段外获得的锦囊牌均视为【毒】直至进入弃牌堆',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'jiping_zhishi', name: '指誓',
                description: '你出牌阶段使用【杀】的次数上限 +X（X 为“指”的数量）。回合结束时，若你本回合的剩余可使用【杀】次数为 0，你可摸牌至手牌上限并获得一个“指”；若不为 0，你摸剩余可使用【杀】次数张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'jushou_jie', name: '界沮授', maxHp: 3, startingHp: 2, startingArmor: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'jushou_jie_jianying', name: '渐营',
                description: '①当你于你的出牌阶段内使用牌时，若此牌与你本阶段使用的上一张牌点数或花色相同，你可以摸一张牌；②出牌阶段限一次，你可以将一张牌当任意一张基本牌使用（若你本阶段使用的上一张牌有花色，此牌花色视为与上一张牌花色相同）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'jushou_jie_shibei', name: '矢北',
                description: '锁定技，当你受到伤害后，若此次伤害是你本回合受到的第一次伤害，则你回复1点体力，否则你失去1点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'lidian_jie', name: '界李典', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'lidian_xunxun', name: '恂恂',
                description: '摸牌阶段开始时，你可以观看牌堆顶四张牌，将其中两张以任意顺序置于牌堆顶，其余置于牌堆底。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'lidian_jie_wangxi', name: '忘隙',
                description: '当你对其他角色造成1点伤害后，或受到其他角色造成的1点伤害后，你可以摸两张牌，然后交给其一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'lifeng', name: '李丰', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'lifeng_tunchu', name: '屯储',
                description: '出牌阶段结束时，你可以将若干张手牌置于你的武将牌上，称为“粮”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'lifeng_shuliang', name: '输粮',
                description: '一名其他角色的摸牌阶段开始时，若你有“粮”，你可以令其改为获得X张“粮”（X为你的体力值且至多为5，不足则全获得）。一名角色的结束阶段，若该角色的手牌数小于体力值，你可以移去一张“粮”，令其摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'liuba', name: '刘巴', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liuba_liuzhuan', name: '流转',
                description: '锁定技，其他角色的回合内，其于摸牌阶段外获得的牌无法对你使用，这些牌本回合进入弃牌堆后，你获得之。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'liuba_zhubi', name: '铸币',
                description: '当♦牌因弃置而进入弃牌堆后，你可从牌堆或弃牌堆将一张【无中生有】置于牌堆顶。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'liubian', name: '刘辩', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liubian_xiaming', name: '辖命',
                description: '出牌阶段开始和结束时，你可以交给一名其他角色一张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'liubian_xuzun', name: '虚尊',
                description: '锁定技，出牌阶段，当你使用一张牌后，你摸两张牌，然后若你的手牌多于体力上限的两倍，结束此出牌阶段。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'liubiao', name: '刘表', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liubiao_zishou', name: '自守',
                description: '出牌阶段，你使用的牌结算结束后，你可以获得牌堆中所有与此牌花色点数均相同的牌。若如此做，本回合你不能对其他角色使用牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'liubiao_zongshi', name: '宗室',
                description: '回合开始时，你可以防止你本回合造成的伤害，且判定阶段和弃牌阶段的效果改为重铸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'liujinliupei', name: '刘衿刘佩', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'liujinliupei_qixin', name: '契心',
                description: '每回合限两次，当你不因此技能而使用一张基本牌/一次性摸两张牌时，你可以摸两张牌/使用一张基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'liujinliupei_jiusi', name: '纠思',
                description: '每回合限一次，你可以翻面，视为使用一张基本牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'liuzan', name: '留赞', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'liuzan_fenyin', name: '奋音',
                description: '锁定技，你的回合内，当每种花色的牌本回合第一次进入弃牌堆时，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'liuzan_liji', name: '力激',
                description: '出牌阶段限X次，你可以弃置一张牌，对一名其他角色造成1点伤害（X为本回合置入弃牌堆的牌数除以6，向下取整）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'lukang_zu', name: '族陆康', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lukang_zu_xiubei', name: '修备',
                description: '锁定技，你参与的拼点中，拼点双方若装备区有牌，须用其装备区里的牌拼点。然后若你没赢，你从牌堆中获得与你拼点牌颜色相同的基本牌与装备牌各一张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lukang_zu_gucheng', name: '孤城',
                description: '出牌阶段限一次，你可以与一名其他角色依次拼点，直到你没赢，然后你摸X张牌（X为本阶段你拼点的次数）。若X为1，你弃置其一张牌，然后本回合你使用【杀】不计入次数限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lu_zu_zelie', name: '泽烈',
                description: '当同族角色失去其场上最后一张牌后，你可以令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌/弃一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    {
        id: 'luoxian', name: '罗宪', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'luoxian_daili', name: '带砺',
                description: '当你的手牌被展示时，你将此牌标记为“带砺”牌：1.“带砺”牌始终对所有角色可见；2.一名角色的回合结束时，若你的“带砺”牌数为偶数，你可以翻面，摸三张牌并展示之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'luoxian_sp', name: 'SP罗宪', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'luoxian_sp_guoyi', name: '果毅',
                description: '你失去过的牌的回合结束时，你可以根据失去牌类型数依次执行到某一项：1、卜算3；2、摸两张牌；3、造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'luyusheng_zu', name: '族陆郁生', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'luyusheng_zu_shixi', name: '拾昔',
                description: '每局游戏每个花色限一次，当你使用一个花色的单目标普通锦囊牌时，你记录此牌的牌名与花色。当你需要使用记录的牌时，你可以将你手中所有对应花色的牌置入弃牌堆，然后视为使用此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'luyusheng_zu_jianbai', name: '坚白',
                description: '锁定技，每回合每种类别限一次，当你使用一种类别的牌后，你保留手中一个已有花色的所有牌并重铸其余牌。每回合结束时，若你本回合发动过此技能，你交给一名其他角色一张牌并摸X张牌（X为此牌本回合被保留的次数）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'lu_zu_zelie', name: '泽烈',
                description: '当同族角色失去其场上最后一张牌后，你可以令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌/弃一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    {
        id: 'lvfan', name: '吕范', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lvfan_diaodu', name: '调度',
                description: '出牌阶段开始时，你可以获得距离1以内的一名角色装备区里的一张牌，将此牌交给另一名角色，然后该角色可以使用此牌。若其使用，则你摸一张牌，否则其摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lvfan_diancai', name: '典财',
                description: '其他角色的出牌阶段结束时，若你本阶段失去过至少体力值数张牌，你可以将手牌摸至体力上限（至多摸至五）。若如此做，你可以发动一次“调度”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'lvmeng_mou', name: '谋吕蒙', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lvmeng_mou_hengye', name: '横野',
                description: '锁定技，你造成伤害后，你令你本局游戏以下每个数值各+1（最多+3）：1.摸牌阶段额定摸牌数；2.出牌阶段使用【杀】次数；3.攻击范围；4.手牌上限。有数值+3后，你每回合开始时回复1点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'lvmeng_mou_yingbo', name: '英博',
                description: '你使用的伤害牌若已有角色本轮使用过，则此牌造成的伤害改为火属性伤害且伤害+1；若本轮没有角色使用过，则此牌不能被响应且结算后你可将其交给一名其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'lvmeng_sp', name: 'SP吕蒙', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lvmeng_sp_keji', name: '克己',
                description: '弃牌阶段，若你本回合未使用过【杀】，你可以弃置1张牌，将此阶段改为摸牌阶段。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'lvmeng_sp_botu', name: '博图',
                description: '每轮限1次，回合结束时，若本回合有四种花色的牌进入弃牌堆，你可以执行一个额外回合。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'lvmeng_sp_jiejiang', name: '揭江',
                description: '限定技，出牌阶段，你可以减1点体力上限，然后将“克己”“博图”中的“1”改为“2”。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'mengda', name: '孟达', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'mengda_goude', name: '苟得',
                description: '一名角色的回合结束时，若与你势力相同的角色于本回合执行过摸牌、弃置一名角色的手牌、视为使用【杀】、变更势力中的任意项，你可以选择一个未被执行过的项并执行。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'menghuo', name: '孟获', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'menghuo_manwang', name: '蛮王',
                description: '出牌阶段，你可以将X张牌置于你的武将牌上，称为“蛮”，并依次执行前X项：1.获得技能“叛侵”；2.摸一张牌；3.回复1点体力；4.摸两张牌并失去技能“叛侵”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
        // 衍生技：蛮王第1项获得、第4项失去，开局不拥有
        grantedSkills: [
            {
                id: 'menghuo_panqin', name: '叛侵',
                description: '出牌阶段限一次，你可以将你的所有“蛮”当【南蛮入侵】使用，若这些“蛮”数不大于此牌造成的伤害值，你执行并移除“蛮王”的最后一项。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'pangtong_sp', name: 'SP庞统', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'pangtong_sp_guolun', name: '过论',
                description: '出牌阶段限一次，你可以展示一名其他角色的一张手牌，然后你可以用你的一张牌交换此牌。若如此做，交换前点数小的一方摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'pangtong_sp_songsang', name: '送丧',
                description: '觉醒技，当其他角色死亡时，你加1点体力上限并回复1点体力，然后获得技能“展骥”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_KILLED,
            },
        ],
        // 衍生技：送丧发动后获得，开局不拥有
        grantedSkills: [
            {
                id: 'pangtong_sp_zhanji', name: '展骥',
                description: '锁定技，当你于出牌阶段内不因此技能摸牌时，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'pengyang', name: '彭羕', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'pengyang_xiaofan', name: '嚣翻',
                description: '当你需要使用牌时，你可以观看牌堆底的X+1张牌（X为你本回合使用过牌的类别数），并可以使用之，然后此牌结算结束后，你依次执行前X项：1.弃置判定区里的所有牌；2.弃置装备区里的所有牌；3.弃置所有手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'pengyang_tuishi', name: '侻失',
                description: '锁定技，①你不能使用【无懈可击】；②当你使用牌时，若此牌的点数为字母，你令此牌无效并摸一张牌，然后你对手牌数小于你的角色使用的下一张牌无距离和次数限制；③当你于一回合内第三次使用伤害牌未造成伤害后，本回合“嚣翻”失效。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'pengyang_cunmu', name: '寸目',
                description: '锁定技，当你摸牌时，改为从牌堆底摸牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'qinlang', name: '秦朗', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'qinlang_xianying', name: '贤膺',
                description: '准备阶段，或当你受到伤害后，你可以摸两张牌，弃置任意张牌（不能为你本轮以此法弃置过的牌的数量）。若弃置的牌牌名均相同，你可以于当前回合结束时视为使用之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'qinlang_sp', name: 'SP秦朗', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'qinlang_sp_haochong', name: '昊宠',
                description: '当你使用一张牌后，你可以将手牌摸至/弃置至手牌上限（至多摸五张）并令手牌上限-1/+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'qinlang_sp_jinjin', name: '矜谨',
                description: '每回合限两次，当你造成或受到伤害后，你可以将手牌上限调整至体力值，令伤害来源弃置任意张牌（至多为X张，X为你调整的手牌上限数的差值且至少为1），然后你摸Y张牌（Y为X减其弃置的牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'shamoke', name: '沙摩柯', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'shamoke_jili', name: '蒺藜',
                description: '当你于一回合内使用或打出第X张牌时，你可以摸X张牌（X为你的攻击范围）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'shu_zhangliang', name: '数张梁', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'shu_zhangliang_jijun', name: '集军',
                description: '出牌阶段限一次，你可以弃置二至四张牌，并摸等量的牌。若弃置牌的点数能通过加、减、乘、除和括号（每张牌恰好使用一次）算出下列数值：10，你摸一张牌；24，你对一名其他角色造成1点伤害；36，你摸两张牌；53，你对其他角色造成2点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'sundeng_jie', name: '界孙登', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'sundeng_jie_kuangbi', name: '匡弼',
            description: '出牌阶段开始时，你可以令一名其他角色将至多三张牌置于你的武将牌上直到本阶段结束（当你使用牌时，若“匡弼”牌中没有与此牌花色相同的牌，则你随机移去一张“匡弼”牌并摸一张牌，否则移去一张此花色的“匡弼”牌并与该角色各摸一张牌）。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
        }],
    },

    {
        id: 'sunquan_shen', name: '神孙权', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunquan_shen_yuheng', name: '驭衡',
                description: '锁定技，回合开始时，你弃置任意张花色不同的牌，从技能池中随机抽取并获得等量个技能，然后本回合结束时，你失去这些技能，摸失去的技能数张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'sunquan_shen_dianli', name: '帝力',
                description: '觉醒技，当你的技能数大于体力上限时，你减1点体力上限，失去任意个其他技能并获得技能“圣质”“权道”“持纲”中的前等量个。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        // 衍生技：帝力觉醒时按失去技能数依次获得，开局不拥有
        grantedSkills: [
            {
                id: 'sunquan_shen_shengzhi', name: '圣质',
                description: '锁定技，当你发动非锁定技后，你本回合使用的下一张牌无距离和次数限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'sunquan_shen_quandao', name: '权道',
                description: '锁定技，当你使用【杀】或普通锦囊牌时，你将手牌中两者数量弃至相同并摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'sunquan_shen_chigang', name: '持纲',
                description: '转换技，锁定技，判定阶段开始前，阳：将此阶段改为摸牌阶段；阴：将此阶段改为出牌阶段。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_JUDGE,
            },
        ],
        // 驭衡技能池：回合开始时从技能池随机获得等量个技能（定义属各技能原本的武将）
        obtainableSkills: [
            'sunquan_jing_zhiheng', 'lusu_jie_dimeng', 'bulianshi_anxu',
            'guyong_jie_bingyi', 'guyong_jie_shenxing', 'sunxiu_xingxue',
            'zhuzhi_anguo', 'xuezong_jiexun', 'kanze_xiashu',
            'zhugejin_jie_hongyuan', 'zhoufang_youdi', 'panjun_guanwei',
            'wuyan_lanjiang', 'lvfan_diaodu', 'sunshao_bizheng',
        ],
    },

    {
        id: 'sunquan_zhi', name: '志孙权', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunquan_zhi_chengfan', name: '承帆',
                description: '锁定技，游戏开始时，你获得2个“志”（你最多拥有8个“志”）。摸牌阶段，你改为从牌堆或弃牌堆获得X张点数在6到5+X之间的牌（X为“志”的数量）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'sunquan_zhi_zhenxian', name: '镇舷',
                description: '出牌阶段限X次（X为出牌阶段开始时“志”的数量），你可以重铸一张牌。当你重铸一张牌时，若此牌与你本阶段重铸过的牌点数相同，你获得一个“志”；若此牌与你本阶段重铸的上一张牌点数相差1，你可以失去一个“志”并使用此牌，你以此法使用牌无距离和次数限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'sunyi', name: '孙翊', maxHp: 5, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunyi_jiqiao', name: '激峭',
                description: '①出牌阶段开始时，你可以将牌堆顶的体力上限数张牌置于你的武将牌上直到此阶段结束；②当你使用一张牌后，若你的武将牌上有“激峭”牌，你获得其中一张，若剩余其中两种颜色的牌数量相等，则你回复1点体力，否则你失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'sunyi_xiongyi', name: '凶疑',
                description: '限定技，当你处于濒死状态时，若“徐氏”不在场，则你可以将体力值回复至3点并将武将牌替换为“徐氏”（体力上限不变），否则你可以将体力值回复至1点并获得技能“魂姿”。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
        grantedSkills: [
            {
                id: 'sunyi_hunzi', name: '魂姿',
                description: '觉醒技，准备阶段，若你的体力值为1，你减1点体力上限，获得技能“英姿”和“英魂”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhouyu_jie_yingzi', name: '英姿',
                description: '锁定技，摸牌阶段你多摸一张牌；弃牌阶段，你改为调整手牌至三张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'sunjian_yinghun', name: '英魂',
                description: '准备阶段，你可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'wangchen_zu', name: '族王沈', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangchen_zu_anran', name: '岸然',
                description: '出牌阶段开始时，或当你受到伤害时，你可以选择一项：1.摸X张牌；2.令至多X名角色各摸一张牌（X为发动此技能的次数且至多为4）。若如此做，获得了“岸然”牌的角色于本回合使用的下一张牌不能为“岸然”牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'wangchen_zu_gaobian', name: '告变',
                description: '锁定技，其他角色的回合结束时，若本回合仅有一名角色受到过伤害，你令受伤角色选择一项：1.使用本回合进入弃牌堆的一张【杀】；2.失去一点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'wangchen_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'wangjun', name: '王濬', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wangjun_talang', name: '踏浪',
                description: '摸牌阶段，你可以改为与手牌多你一张的角色交换手牌并重复此流程。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'wangjun_chengliu', name: '乘流',
                description: '弃牌阶段，你可以改为与手牌数少于你的角色交换手牌至你的手牌不多于上限。然后你可以对期间失去牌的其他角色各造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'wangling', name: '王凌', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangling_mibei', name: '秘备',
                description: '出牌阶段限一次，你可以与一名有手牌的其他角色各扣置一张手牌，然后亮出牌堆顶的一张牌，称为“密”。然后其与你依次选择一项：1.收回并重新扣置一张手牌；2.弃置“密”并重新亮出牌堆顶的一张牌，称为“密”。然后展示扣置的牌，点数较小者将“密”的点数加到其展示牌上，双方比较大小后弃置展示牌，若你赢，你摸两张牌，此技能视为未发动。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wangrong', name: '王荣', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'wangrong_jizhan', name: '吉占',
                description: '摸牌阶段，你可以改为展示牌堆顶的一张牌，若点数和不大于 21，你可以重复此流程。你获得你以此法展示的所有牌。摸牌阶段结束时，若此阶段你获得的牌点数和：等于 21，你可以对一名其他角色造成 1 点伤害；大于 21，你失去 1 点体力',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'wangrong_fengzi', name: '丰姿',
                description: '出牌阶段限一次，当你使用基本牌或普通锦囊牌时，你可弃置一张同类型的手牌，令此牌额外结算一次。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wangrong_fusong', name: '赋颂',
                description: '当你死亡时，你可以令一名体力上限大于你的角色选择一项：1.获得技能“丰姿”；2.获得技能“吉占”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'wuban_zu', name: '族吴班', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'wuban_zu_zhanding', name: '斩钉',
                description: '可将若干张牌当【杀】使用并令你本回合手牌上限-1：若造成伤害，你将手牌数调整至手牌上限；若未造成伤害，此【杀】不计入次数限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wuban_zu_muyin', name: '穆荫',
                description: '准备阶段，你可以令一名手牌上限不为全场最多的同族角色手牌上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'wuxian_zu', name: '族吴苋', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'wuxian_zu_yirong', name: '移荣',
                description: '出牌阶段限两次，你可以将手牌摸至/弃置至手牌上限，然后你的手牌上限-1/+1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wuxian_zu_guixiang', name: '贵相',
                description: '锁定技，你本回合的第X个阶段开始前，将此阶段改为出牌阶段（X为你的手牌上限）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'wuxian_zu_muyin', name: '穆荫',
                description: '回合开始时，你可以令一名手牌上限不为全场最大的同族角色手牌上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'wuyan', name: '吾彦', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'wuyan_lanjiang', name: '澜疆',
                description: '结束阶段，你可以令所有手牌数不小于你的角色依次选择是否令你摸一张牌。若如此做，你可以对其中一名手牌数等于你的角色造成1点伤害，然后令其中一名手牌数小于你的角色摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'xiahouhui', name: '夏侯徽', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'xiahouhui_yishi', name: '宜室',
                description: '出牌阶段限一次，你可以弃置若干张点数之和为13的牌，然后摸两倍数量的牌。以此法获得的牌中，黑色牌本回合无距离和次数限制，红色牌本回合不计入手牌上限。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xiahouhui_shidu', name: '识度',
                description: '当你受到伤害后，你可以进行一次判定，然后若你弃置若干张点数之和与判定结果点数相同的牌，你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'xiahouhui_zhuide', name: '追德',
                description: '你死亡时，可令一名其他角色摸四张不同牌名的基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'xiahoujie', name: '夏侯杰', maxHp: 5, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xiahoujie_liedan', name: '裂胆',
                description: '锁定技，其他角色的准备阶段，你摸X张牌（X为你的手牌数、体力值、装备区里的牌数中大于其的数值的个数）。若X为：3，你加1点体力上限（至多加至8）；0，你失去1点体力并获得1个“裂”标记（准备阶段，若你的“裂”标记数不小于5，你死亡）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'xiahoujie_zhuangdan', name: '壮胆',
                description: '锁定技，其他角色的回合结束时，若你的手牌数是全场唯一最大，“裂胆”失效直到你的下个回合结束。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'xizheng', name: '郤正', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'xizheng_danyi', name: '耽意',
                description: '当你使用牌指定目标后，若此牌与你使用的上一张牌有相同的目标，你可以摸X张牌（X为相同的目标数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xizheng_wenkan', name: '文灿',
                description: '出牌阶段限一次，你可以令至多两名体力值不同的其他角色依次选择一项：1.弃置两张花色不同的牌；2.令你本回合对其使用牌无距离与次数限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xuelingyun', name: '薛灵芸', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            { 
	id: 'xuelingyun_xialei', name: '霞泪', 
	description: '当你的红色牌进入弃牌堆后，你可以观看牌堆顶的X张牌（X为3减此前本回合发动过此技能的次数），获得其中一张并可以将其余牌置于牌堆底。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD },
            {
	id: 'xuelingyun_anzhi', name: '暗织', 
	description: '出牌阶段，或当你受到伤害后，你可以进行一次判定，若结果为：红色，你重置“霞泪”的发动次数；黑色，你可以令一名角色（当前回合角色除外）获得本回合进入弃牌堆的两张牌且本回合此技能失效。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED },
        ],
    },

    {
        id: 'xuelingyun_sp', name: 'SP薛灵芸', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'xuelingyun_sp_siqi', name: '思泣',
                description: '①当你的红色牌进入弃牌堆后，你将之置于牌堆底；②当你受到伤害后，你可以亮出牌堆底的至多三张连续的红色牌，然后可以使用其中的【桃】、【无中生有】和装备牌（你可以将以此法使用的牌的目标改为一名其他角色）。若如此做，你摸其中无法使用的牌数张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xuelingyun_sp_qiaozhi', name: '巧织',
                description: '出牌阶段，你可以弃置一张牌，亮出牌堆顶的两张牌并获得其中一张，然后此技能失效直到你失去此牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xunshu_zu', name: '族荀淑', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'xunshu_zu_shenjun', name: '神君',
                description: '当一名角色使用【杀】或普通锦囊牌时，你展示所有与此牌同名的手牌并记为“神君”，本阶段结束时，你可以将X张牌当任意“神君”牌使用（X为“神君”牌数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xunshu_zu_balong', name: '八龙',
                description: '锁定技，当你每回合体力值首次变化后，若你手牌中锦囊牌为唯一最多的类别，你展示手牌并将手牌摸至场上角色数张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'xunshu_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xunshuang_zu', name: '族荀爽', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'xunshuang_zu_banji', name: '佯疾',
                description: '准备阶段，或你已损体力值变化过的阶段结束时，你可以使用一张牌。若此牌未造成伤害，你可以将一张牌当做【乐不思蜀】对当前回合角色使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'xunshuang_zu_dandao', name: '耽道',
                description: '锁定技，每名角色首次判定后，你的体力上限 +1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xunshuang_zu_qingli', name: '清励',
                description: '锁定技，每回合结束时，你将手牌摸至已损失体力值（至多摸至 5）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'xunshuang_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去 1 点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xunxu', name: '荀勖', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            { 
	id: 'xunxu_diyin', name: '笛音', 
	description: '锁定技，①当你每累计失去七次牌后，你获得下一次进入弃牌堆的牌；②当你受到伤害后，体力值等于你的角色各摸一张牌。', type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD },
            { 
	id: 'xunxu_boqia', name: '博洽', 
	description: '每回合每种牌名限一次，你可以将三张牌当一张基本牌或非伤害普通锦囊牌使用。若这三张牌的花色或类别均不同，则此牌结算结束后你令一名角色将手牌数调整至体力上限，否则你本回合不能再发动此技能。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
        ],
    },

    {
        id: 'xunyou_zu', name: '族荀攸', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xunyou_zu_baichu', name: '百出',
                description: '锁定技，当你使用牌结算结束后，你依次执行以下所有项：1.若此牌花色和类别的组合为你第一次使用，则你记录一个未被记录的普通锦囊牌的牌名，否则你本轮视为拥有技能“奇策”；2.若此牌为“百出”已记录的牌，你摸一张牌或回复1点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xunyou_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
        grantedSkills: [
            {
                id: 'xunyou_zu_qice', name: '奇策',
                description: '出牌阶段限一次，你可以将所有手牌当任意一张普通锦囊牌使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xuwen', name: '徐妏', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'xuwen_fuhui', name: '赋绘',
                description: '每种牌名每回合限一次，你可将两张手牌当作任意一张基本牌或普通锦囊牌使用，若两张手牌的花色组合为本回合首次，你可摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xuwen_mohua', name: '摹画',
                description: '每轮限一次，其他角色回合结束时，你可依序使用其出牌阶段使用的相同牌名的基本牌或普通锦囊牌（视为该角色使用），若此牌目标与其使用该牌时存在相同目标，你摸此牌相同目标数的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'yanghu', name: '羊祜', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yanghu_huaiyuan', name: '怀远',
                description: '①当你失去一张“绥”时（“绥”为你的初始手牌），你令一名角色执行一项：1.手牌上限+1；2.攻击范围+1；3.摸一张牌。②当你死亡时，你可以令一名其他角色获得你以此法增加的手牌上限和攻击范围的加值。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'yanghu_chongxin', name: '崇信',
                description: '出牌阶段限一次，你可以令一名有手牌的其他角色与你各重铸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'yanghu_dezhang', name: '德彰',
                description: '觉醒技，准备阶段，若你没有“绥”，你减1点体力上限，并获得技能“卫戍”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        grantedSkills: [
            {
                id: 'yanghu_weishu', name: '卫戍',
                description: '锁定技，①你的摸牌阶段外，当你不是因此技能摸牌后，你令一名角色摸一张牌；②你的弃牌阶段外，当你弃置牌后，你弃置一名其他角色的一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'yangxiu_zu', name: '族杨修', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yangxiu_zu_jiewu', name: '捷悟',
                description: '出牌阶段开始时，你可以令一名角色的手牌于本阶段始终对你可见，然后你可以于本阶段使用牌指定其他角色为目标后展示该角色的一张手牌。若两张牌花色相同/此牌于本回合以此法被展示过，你摸一张牌/将你与其之中手牌较多的角色的一张手牌置于牌堆顶。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'yangxiu_zu_gaoshi', name: '高视',
                description: '结束阶段，你可以亮出牌堆顶的一张牌并重复此流程直到亮出了你于本回合使用过的牌或X张牌（X为你本回合发动“捷悟”的次数），然后你可以使用其中的任意张牌。若你使用了所有亮出的牌，你摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'yang_zu_quhuo', name: '去惑',
                description: '当你每回合第一次不因使用、打出或弃置而失去手牌中的【酒】或装备牌后，你可以令一名同族角色回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'yangyan', name: '杨艳', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'yangyan_xuanbei', name: '选备',
                description: '出牌阶段限一次，你可以选择一名其他角色区域内的一张牌，令其将此牌当无距离限制的【杀】对你使用。然后若此【杀】未对你造成伤害，则你摸一张牌，否则你摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'yangyan_xianwan', name: '娴婉',
                description: '当你需要使用【杀】／【闪】时，若你横置/未横置，你可以重置/横置你的武将牌，视为使用之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'yanjun', name: '严峻', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'yanjun_chaoxi', name: '潮汐',
                description: '转换技，锁定技，准备阶段，阳：你摸两张牌。阴：你弃两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'yanjun_guanchao', name: '观潮',
                description: '你使用锦囊牌后，令一名角色获得或转换“潮汐”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhanghe_sp', name: 'SP张郃', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhanghe_sp_zhouxuan', name: '周旋',
                description: '①弃牌阶段开始时，你可以将至多五张手牌置于你的武将牌上直到你的下个出牌阶段结束，称为“旋”；②当你使用牌时，你摸X张牌（若你的手牌数为全场唯一最多，则X为1，否则X为“旋”的数量），移去一张“旋”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhangni', name: '张嶷', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhangni_juanwang', name: '捐往',
                description: '出牌阶段限一次，你可以与一名其他角色拼点，然后没赢的角色使用拼点牌中的伤害牌或失去 1 点体力，此流程重复至你赢。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangni_shizhi', name: '矢志',
                description: '锁定技，你失去最后手牌后，摸四张牌，然后若你体力上限大于1，减1点体力上限，否则结束回合。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'zhangrang_mou', name: '谋张让', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangrang_mou_lucun', name: '赂存',
                description: '每轮各限一次，你可视为使用一张有目标角色的基本或普通锦囊牌（未以此法使用），然后目标中手牌最多的随机一名角色将一张手牌置为“赂”。一个回合结束时，随机移去一张“赂”，你摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangrang_mou_tuisheng', name: '蜕生',
                description: '限定技，准备阶段或当你进入濒死状态时，你可以重置本局使用过的牌名，然后选择一项并回复1点体力：1.将你所有手牌置为“赂”；2.你随机从弃牌堆中获得游戏轮数张重置前“赂存”使用牌名的牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhangzhi', name: '张芝', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangzhi_bixin', name: '笔心',
                description: '一名角色的准备阶段或结束阶段，你可以声明一种牌的类别并摸3张牌，然后将所有此类别的手牌当任意一张基本牌使用（每种类别限声明1次；你本轮使用过的基本牌除外）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhangzhi_ximuo', name: '洗墨',
                description: '锁定技，当你发动“笔心”后，你对技能“笔心”依次执行以下一项修改：1.删去“一名角色的”；2.删去“准备阶段或”；3.删去“结束阶段，”并交换描述中的两个数字，然后你失去此技能并获得技能“飞白”。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
        grantedSkills: [
            {
                id: 'zhangzhi_feibai',
                name: '飞白',
                description: '转换技，锁定技，阳：当你使用非黑色牌对一名角色造成伤害时，此伤害+1；阴：当你使用非红色牌令一名角色回复体力时，此回复+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'zhenji_jie', name: '界甄姬', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhenji_jie_luoshen', name: '洛神',
                description: '准备阶段，你可以进行判定，并获得生效后的判定牌，然后若你本次获得的牌颜色均相同，你可以重复此流程；你的手牌上限 +X（X 为你本回合因“洛神”获得的牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhenji_qingguo', name: '倾国',
                description: '你可以将一张黑色手牌当【闪】使用或打出。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhonghui_zu', name: '族钟会', maxHp: 4, startingHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhonghui_zu_yuzhi', name: '迂志',
                description: '锁定技，①每轮开始时，你展示一张手牌，标记之并摸 X 张牌（X 为此牌牌名字数）；②每轮结束时，你弃置标记的牌，然后若你本轮使用过的牌数或上一轮因此技能摸的牌数小于 X，你选择一项：1.受到 1 点雷电伤害；2.失去技能“保族”。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhonghui_zu_xieshu', name: '挟术',
                description: '当你使用牌造成伤害后，或受到牌造成的伤害后，你可以横置并弃置伤害牌名字数张牌，摸已损失体力值数张牌。若本回合有角色进入过濒死状态，本回合此技能失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhonghui_zu_baozu', name: '保族',
                description: '限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'zhongyu', name: '钟毓', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhongyu_zhidui', name: '智对',
                description: '当你使用牌时，若此牌与上一张被使用的牌牌名字数与类别：均相同，你可以摸两张牌或令此牌不计入次数；均不同，此技能本回合失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhongyu_jiesi', name: '捷思',
                description: '出牌阶段限一次，你可以选择一个不大于5的正整数，随机获得一张此牌名字数的牌。若本阶段未以此法获得过此牌名的牌，你可以弃置此牌牌名字数张牌，令此技能本阶段发动次数上限+1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhongyu_zu', name: '族钟毓', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhongyu_zu_jiejian', name: '捷谏',
                description: '当你使用非装备牌指定目标后，若此牌为你本回合使用的第 X 张牌（X 为此牌牌名字数），你可以令其中一名目标角色摸 X 张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhongyu_zu_huanghan', name: '惶汗',
                description: '当你受到牌造成的伤害后，你可以摸伤害牌名字数张牌，弃置已损失体力值数张牌。然后若你本回合发动此技能的次数大于 1，你复原技能“保族”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhongyu_zu_baozu', name: '保族',
                description: '限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'zhouchu', name: '周处', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhouchu_shanduan', name: '善断',
                description: '锁定技，①当你于回合外受到伤害后，你令你的可选数值（1，2，3，4）中一个最小的数值+1（至多加至9）直到你的下个回合结束。②你的对应阶段开始时，你将本阶段的对应数值改为本回合未选择过的一个数值（摸牌阶段，摸牌数；出牌阶段，攻击范围、使用【杀】的次数上限；弃牌阶段，手牌上限）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhouchu_yilie', name: '义烈',
                description: '当你需要使用基本牌时（每种基本牌每轮限一次），你可以将两张颜色相同的手牌当此牌使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhoufang', name: '周鲂', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhoufang_duanfa', name: '断发',
                description: '出牌阶段，你可以弃置若干张黑色牌，然后摸等量的牌（本阶段以此法弃置的牌的总数至多为你的体力上限）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhoufang_youdi', name: '诱敌',
                description: '结束阶段，你可以令一名其他角色弃置你的一张手牌，若此牌不为【杀】，你获得其一张牌；若为黑色牌，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhugeguo', name: '诸葛果', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'zhugeguo_qirang', name: '祈禳',
                description: '当装备牌进入你的装备区后，你可以获得牌堆中的一张锦囊牌。若此牌为普通锦囊牌，你本回合使用此牌时可以多选择一个目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhugeguo_yuhua', name: '羽化',
                description: '锁定技，①非基本牌不计入你的手牌上限；②结束阶段，若你的手牌数大于体力上限，你观看牌堆顶的 X 张牌（X 为你的手牌类别数），将其中任意数量的牌置于牌堆顶，然后将其余的牌置于牌堆底',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhugezhan', name: '诸葛瞻', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhugezhan_zuilun', name: '罪论',
                description: '结束阶段，你可以观看牌堆顶的三张牌，获得其中X张（X为你满足的选项数），然后以任意顺序放回其余的牌：1.本回合造成过伤害；2.本回合未弃置过牌；3.手牌数为全场最少。若均不满足，你与一名其他角色各失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'zhugezhan_fuyin', name: '父荫',
                description: '锁定技，当你成为【杀】或【决斗】的目标后，若你的手牌数不大于使用者，此牌对你无效。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'zhuzhi_jie', name: '界朱治', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhuzhi_anguo', name: '安国',
                description: '出牌阶段限一次，你可以选择一名角色并选择其中一项令其执行：1.其可以使用一张【杀】，然后其将手牌中【杀】数补至1；2.将弃牌堆中的一张随机装备牌置入其装备栏；3.其将手牌中【闪】数量补至1，然后你摸一张牌；4.令其获得1点“护甲”。当一名角色执行“安国”的一项后，若其此阶段因此技能获得的牌数不大于1，其继续执行下一项。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zuoci_jie', name: '界左慈', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zuoci_jie_yihun', name: '役魂',
                description: '游戏开始时，你选择一种花色，你于游戏开始时、受到伤害后、准备阶段，获得一张该花色的牌。当你使用或打出该花色的牌时，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'zuoci_jie_xinsheng', name: '新生',
                description: '当你获得“役魂”指定花色的牌后，你从三个随机未登场的武将牌中选择其中一个武将牌上的一个技能获得之（以此法获得的技能仅能发动一次，发动后你失去此技能），若是本回合首次发动“新生”，你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'pang_yu', name: '庞淯', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'pangyu_fujian', name: '伏剑',
                description: '出牌阶段，你可以将最后一张手牌当作【无中生有】使用。你于出牌阶段使用普通锦囊牌不能被响应。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'pangyu_ganyi', name: '感义',
                description: '锁定技，所有角色摸牌阶段改为摸一张牌，然后上家与下家各摸一张牌',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    // ── 牌差/少弃牌（5 个）──

    {
        id: 'dengzhi', name: '邓芝', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'dengzhi_xiuhao', name: '修好',
                description: '每回合限一次，当你对其他角色造成伤害时，或受到其他角色造成的伤害时，你可以防止此伤害，然后伤害来源摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'dengzhi_sujian', name: '素俭',
                description: '锁定技，弃牌阶段，你改为选择不为本回合获得的所有手牌并选择一项：1.将选择的牌分配给其他角色；2.弃置选择的牌，然后弃置一名其他角色至多等量张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'lvmeng_jie', name: '界吕蒙', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lvmeng_jie_keji', name: '克己',
                description: '锁定技，若你未于本回合的出牌阶段内使用或打出过【杀】，你跳过弃牌阶段。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'lvmeng_jie_qinxue', name: '勤学',
                description: '觉醒技，准备阶段或结束阶段，若你的手牌数减体力值至少为2，你减1点体力上限并选择一项：1.摸两张牌；2.回复1点体力。若如此做，你获得技能“攻心”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'lvmeng_jie_botu', name: '博图',
                description: '每轮限X次（X为存活角色数且至多为3），回合结束时，若本回合置入弃牌堆的牌中包含四种花色，你可以执行一个额外的回合。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        // 衍生技：勤学觉醒后获得，开局不拥有
        grantedSkills: [
            {
                id: 'lvmeng_jie_gongxin', name: '攻心',
                description: '出牌阶段限一次，你可以观看一名其他角色的手牌，然后你可以展示其中一张♥牌并选择一项：1.弃置此牌；2.将此牌置于牌堆顶。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xingganning', name: '星甘宁', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'xingganning_jinfan', name: '锦帆',
                description: '①弃牌阶段开始时，你可以将若干张手牌置于你的武将牌上，称为“铃”（每种花色的“铃”至多各一张）。②你可以将“铃”当做你的手牌使用或打出。③当你的“铃”离开武将牌上时，你从牌堆中获得一张同花色的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'xingganning_sheque', name: '射却',
                description: '其他角色的准备阶段，若其装备区里有牌，你可以对其使用一张【杀】（此【杀】无视防具）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'xunshi_zu', name: '族荀莳', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'xunshi_zu_qingjue', name: '清绝',
                description: '锁定技，①你手牌中每个花色仅一张的牌不计入手牌上限。②当你每回合体力值首次变化后，你弃置手牌中若干张花色数量不为一的牌，并执行以下等量项：1.将这些牌交给一名其他角色；2.获得手牌中未拥有花色的牌各一张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'xunshi_zu_yingxiang', name: '萦香',
                description: '锁定技，其他角色获得你的牌称为“萦香”。“萦香”被使用后，你和有“萦香”的角色各摸一张牌。若“萦香”不因使用而失去，你发动一次“清绝”（每轮限一次）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'xunshi_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhangzhaozhanghong_jie', name: '界张昭张纮', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhangzhao_zhijian', name: '直谏',
                description: '出牌阶段，你可以将一张装备牌置入一名其他角色的装备区（可替换原装备），然后摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangzhao_guzheng', name: '固政',
                description: '每阶段限一次，当其他角色的至少两张牌因弃置而置入弃牌堆后，你可以将其中一张牌交给该角色，然后你可以获得其余的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    // ── 牌差/利用废牌（14 个）──

    {
        id: 'caozhi_jie', name: '界曹植', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caozhi_jie_luoying', name: '落英',
                description: '当其他角色的牌因判定或弃置而置入弃牌堆时，你可以获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'caozhi_jie_jiushi', name: '酒诗',
                description: '①当你需要使用【酒】时，若你的武将牌正面朝上，你可以翻面，视为使用一张【酒】；②当你受到伤害后，若你的武将牌背面朝上且于受到此伤害时也背面朝上，你可以翻面并从牌堆中随机获得一张普通锦囊牌或延时锦囊牌。（修改后：②翻面后不再获得牌；③每当你翻面后，你从牌堆中随机获得一张普通锦囊牌或延时锦囊牌）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caozhi_jie_chengzhang', name: '成章',
                description: '觉醒技，准备阶段，若你本局游戏造成与受到的伤害值之和不小于7，你回复1点体力并摸一张牌，然后修改“酒诗”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'lingtong_jie', name: '界凌统', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lingtong_jie_xuanfeng', name: '旋风',
                description: '当你失去装备区里的牌后，或一次性失去至少两张牌后，你可以依次弃置至多两名其他角色共计至多两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    {
        id: 'malun', name: '马伦', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'malun_bianmei', name: '辩眉',
                description: '出牌阶段限一次，你可以与一名手牌比你多一张的角色拼点，赢者可以摸一张牌，或摸两张牌并令对方收回拼点牌，若你赢，你可以再一次发动“辩眉”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'malun_yingying', name: '营盈',
                description: '你可以将手牌数调整为手牌上限，视为使用或打出一张【杀】或【闪】。若你因“营盈”累计的摸牌数大于弃牌数，则你只能通过弃牌发动“营盈”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'sunquan_jing', name: '孙权-竞', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [{
            id: 'sunquan_jing_zhiheng', name: '制衡',
            description: '出牌阶段限一次，你可以弃置若干张牌，然后摸等量的牌。若己方有角色阵亡且你以此法弃置了全部的手牌，你额外摸X张牌（X为己方阵营阵亡武将数）。',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
        }, {
            id: 'sunquan_jing_renneng', name: '任能',
            description: '主公技，其他吴势力角色的出牌阶段，其可以将装备区的一张牌交给你。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET, commanderOnly: true,
        }],
    },

    {
        id: 'sunquan_sp', name: 'SP孙权', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunquan_sp_zhiheng', name: '制衡',
                description: '出牌阶段每项限一次，你可以将手牌数弃或摸至本回合弃牌堆牌数。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunquan_sp_renneng', name: '任能',
                description: '主公技，其他吴势力角色的出牌阶段，其可以将装备区的一张牌交给你。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET, commanderOnly: true,
            },
        ],
    },

    {
        id: 'wangguang_zu', name: '族王广', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangguang_zu_lilun', name: '离论',
                description: '出牌阶段限一次，你可以重铸两张牌名相同的牌（每种牌名每回合限一次），然后你可以使用其中一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangguang_zu_jianji', name: '见机',
                description: '限定技，一名角色的回合结束时，若此时与其相邻的角色未于本回合：使用过牌，你可以与其各摸一张牌；成为过【杀】或【决斗】的目标，你可以视为使用一张【杀】。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'wangling_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'wangji_jie', name: '界王基', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangji_jie_qizhi', name: '奇制',
                description: '当你使用牌指定目标后，你可以令你与一名非目标角色依次弃置一张牌，然后各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wangji_jie_jinqu', name: '进趋',
                description: '结束阶段，你可以选择一名本回合弃置过非伤害牌的其他角色，对其依次使用弃牌堆中本回合弃置的伤害牌；否则你摸等同这些牌数张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'xujing', name: '许靖', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'xujing_boming', name: '博名',
                description: '你获得过牌的回合结束时，你可展示所有手牌，令至多X名角色各摸一张牌（X为本次与上次展示牌中相同的牌数），若恰好令X名角色摸牌，你可使用一张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'xujing_ejian', name: '恶荐',
                description: '你使用锦囊牌结算后，可令一名目标角色随机获得一张♠牌。有角色失去最后一张因此获得的手牌后，其失去1点体力，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhangrang', name: '张让', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            { id: 'zhangrang_taoluan', name: '滔乱', description: '你可以将一张牌当任意一张基本牌或普通锦囊牌使用（每种牌名限一次，每种花色每回合限一次），然后此牌结算结束后令一名其他角色选择一项：1.交给你一张与“滔乱”声明的牌类别不同的牌；2.令本回合“滔乱”失效且你于此回合结束时失去1点体力。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
        ],
    },

    {
        id: 'zhongyao_zu', name: '族钟繇', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhongyao_zu_chengqi', name: '承启',
                description: '你可以将至少两张手牌当任意一张牌名字数不大于 X 的基本牌或普通锦囊牌使用（你本回合使用过的基本牌或普通锦囊牌除外；X 为这些牌转化前的牌名字数之和），然后当你使用此牌时，若此牌的牌名字数等于 X，你令一名角色摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhongyao_zu_jieli', name: '诫厉',
                description: '结束阶段，你可以观看一名角色的牌名字数最大的手牌，然后你可以用其中任意张牌交换牌堆顶的 Y 张牌中的等量张（Y 为你本回合使用过的牌中牌名字数的最大值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'zhongyao_zu_baozu', name: '保族',
                description: '限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'zhugeguo_zu', name: '族诸葛果', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'zhugeguo_zu_fuyao', name: '扶摇',
                description: '转换技，出牌阶段，你可以将手牌中展示过和未展示过的牌：阳：展示至两者数量相同；阴：弃置至两者数量相同。然后视为使用一张本阶段未以此法使用过的单目标普通锦囊牌，并重铸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhuge_zu_fenshi', name: '纷势',
                description: '每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhugezhan_zu', name: '族诸葛瞻', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhugezhan_zu_chengwang', name: '承望',
                description: '转换技，每轮你首次使用一个花色的牌后，若体力值大于等于0，可对自己造成一点伤害，阳：然后从弃牌堆中获得X张花色不同的牌；阴：然后重铸至多X张与此牌花色相同的牌。（X为你已损失体力值+2）若你因此手牌数变为全场最多或最少，你可令一名角色回复一点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhuge_zu_fenshi', name: '纷势',
                description: '每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhuhuan', name: '界朱桓', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhuhuan_fenli', name: '奋励',
                description: '若你的手牌数为全场最多，你可以跳过摸牌阶段；若你的体力值为全场最多，你可以跳过出牌阶段；若你的装备区里有牌且数量为全场最多，你可以跳过弃牌阶段。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhuhuan_pingkou', name: '平寇',
                description: '回合结束时，你可以对至多X名其他角色各造成1点伤害（X为你本回合跳过的阶段数）。你每以此法造成1次伤害，摸一张牌（每名角色限一次）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhurong_sp', name: 'SP祝融', maxHp: 4, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'zhurong_sp_manhou', name: '蛮后',
                description: '出牌阶段限一次，你可以摸至多四张牌并依次执行前等量项：1.失去技能“探乱”；2.弃置一张手牌；3.弃置场上的一张牌；4.失去1点体力并获得未发动过的“探乱”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhurong_sp_tanluan', name: '探乱',
                description: '出牌阶段限一次，你可以使用一张本回合因弃置而置入弃牌堆且本回合未因此法使用过的牌。若被【无懈可击】抵消或对其他角色造成了伤害，“蛮后”视为未发动过。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 牌差/需牌（1 个）──

    {
        id: 'simayi_shen', name: '神司马懿', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'simayi_shen_renjie', name: '忍戒',
                description: '锁定技，当你受到伤害后，或于弃牌阶段弃置手牌后，你获得X个“忍”（X为伤害值或弃置的手牌数）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'simayi_shen_baiyin', name: '拜印',
                description: '觉醒技，准备阶段，若“忍”的数量不小于4，你减1点体力上限，然后获得技能“极略”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'simayi_shen_lianpo', name: '连破',
                description: '一名角色的回合结束时，若你本回合杀死过角色，你可以执行一个额外的回合。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        // 衍生技：拜印觉醒获得极略，极略再按“忍”移去指定技能
        grantedSkills: [
            {
                id: 'simayi_shen_jilue', name: '极略',
                description: '你可以移去1个“忍”，于对应时机发动下列一项技能：“鬼才”、“放逐”、“集智”、“制衡”或“完杀”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'simayi_shen_guicai', name: '鬼才',
                description: '当一名角色的判定牌生效前，你可以打出一张牌代替之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'simayi_shen_fangzhu', name: '放逐',
                description: '当你受到伤害后，你可以令一名其他角色选择一项：1.摸X张牌并翻面；2.弃置X张牌并失去1点体力。（X为你已损失的体力值）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'simayi_shen_jizhi', name: '集智',
                description: '当你使用一张非转化的锦囊牌时，你可以摸一张牌。若此牌为基本牌，你可以弃置此牌，令你本回合的手牌上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'simayi_shen_zhiheng', name: '制衡',
                description: '出牌阶段限一次，你可以弃置若干张牌，然后摸等量的牌（若你以此法弃置了所有的手牌，则多摸一张牌）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'simayi_shen_wansha', name: '完杀',
                description: '当一名未处于濒死状态的角色于你的回合内使用【桃】时，你可以取消之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 牌差/偷牌（4 个）──

    {
        id: 'chenlin_mou', name: '谋陈琳', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chenlin_mou_yaozuo', name: '邀作',
                description: '出牌阶段限一次，你可以令所有其他角色选择是否交给你一张牌（你以此法获得的牌不计入手牌上限）。选择不交给你牌的角色本回合下一次受到你造成的伤害+1。然后你对一名其他角色发动一次“撰文”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chenlin_mou_zhuanwen', name: '撰文',
                description: '结束阶段，你可以展示牌堆顶的X张牌（X为你的手牌数，至多为5）并选择一项对一名角色执行：1.对其使用其中的伤害牌（无距离次数限制）；2.令其获得其中的非伤害牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'liufeng_sp', name: 'SP刘封', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liufeng_sp_huaibing', name: '怀兵',
                description: '准备阶段，你可以获得两名其他角色各一张手牌，然后你展示手牌，令其中体力值较少的角色下个摸牌阶段摸牌数、出牌阶段【杀】的使用次数、弃牌阶段手牌上限改为其中红色牌的数量。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'liyan', name: '李严', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liyan_duliang', name: '督粮',
                description: '使命技，出牌阶段限一次，你可以获得一名其他角色的一张牌并选择一项：1.观看牌堆顶的三张牌，选择其中的至多三张基本牌并令其获得之；2.令其于其下个回合的摸牌阶段多摸两张牌。成功：若你因“督粮”使其他角色获得的牌不少于三张，则你获得技能“辅汉”。失败：若你失去最后一张手牌，则你获得技能“庸肆”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
        grantedSkills: [
            {
                id: 'liyan_fuhan', name: '☆辅汉',
                description: '限定技，准备阶段，你可以从五张蜀势力武将牌中选择两张，各获得其一个技能，并回复所有体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'liyan_yongsi', name: '☆庸肆',
                description: '锁定技，摸牌阶段，你多摸X张牌（X为场上势力数）；弃牌阶段开始时，你弃置X张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'zhugedan_zu', name: '族诸葛诞', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhugedan_zu_jiaojie', name: '矫节',
                description: '魏势力技，当你使用牌后，你可以获得其他角色各一张牌。每有一张获得牌与本回合被使用的首张牌类型不同，你便失去1点体力或变更势力至吴。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhugedan_zu_fuyu', name: '抚驭',
                description: '吴势力技，每回合限一次，当你造成或受到伤害后，你可以交给一名角色一张牌，获得其X张牌（X为你已损失体力值）。若你与其获得牌类型均相同，你回复1点体力或令其摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhuge_zu_fenshi', name: '纷势',
                description: '每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 牌差/拆牌（1 个）──

    {
        id: 'quancong', name: '界全琮', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'quancong_yaoming', name: '邀名',
                description: '每回合限一次，当你造成或受到伤害后，你可以选择一名角色，若其手牌数：大于等于你，你弃置其一张牌；小于等于你，其摸一张牌。然后本回合内，你发动【赈赡】无次数限制。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'quancong_zhenshan', name: '赈赡',
                description: '每回合限一次，当你需要使用或打出基本牌时，你可以与手牌数小于你的一名角色交换手牌，视为使用或打出之，然后可以发动一次【邀名】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 牌差/破坏手牌（4 个）──

    {
        id: 'dongbai', name: '董白', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'dongbai_lianzhu', name: '连诛',
                description: '出牌阶段限一次，你可以展示并交给一名其他角色一张黑色牌，其选择一项：1.你摸两张牌；2.弃置两张牌。然后若其：1.未横置，你可对本回合未成为过本技能目标的一名角色重复此流程；2.选择与本回合上个选择不同，横置其。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'dongbai_xiahui', name: '黠慧',
                description: '锁定技，你的黑色牌不计入手牌上限；当其他角色获得你的黑色牌后，将这些牌标记为“黠慧”牌：1.其体力值减少前不能使用、打出或弃置“黠慧”牌；2.每名角色回合结束时，若有角色本回合手牌中的“黠慧”牌减少，你可对一名角色发动“连诛”。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'dongzhuo_xing', name: '星董卓', maxHp: 4, startingHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'dongzhuo_xing_xiongjin', name: '雄进',
                description: '每轮各限一次，①出牌阶段开始时，你可以摸X张牌（X为你已损失的体力值，至少为1且至多为3），然后本回合的弃牌阶段开始时，你弃置所有非基本牌。②其他角色的出牌阶段开始时，你可以令其摸X张牌（X为你已损失的体力值，至少为1且至多为3），然后本回合的弃牌阶段开始时，其弃置所有基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'dongzhuo_xing_zhenbian', name: '镇边',
                description: '锁定技，①你的手牌上限等于你的体力上限。②当有牌不因使用置入弃牌堆时，你记录这些牌的花色，然后若你记录了四种花色且体力上限小于8，你清除记录的花色并加1点体力上限。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'dongzhuo_xing_baoxi', name: '暴袭',
                description: '每轮各限一次，①当一次性至少两张基本牌进入弃牌堆后，你可以减1点体力上限，将一张手牌当【决斗】使用。②当一次性至少两张非基本牌进入弃牌堆后，你可以减1点体力上限，将一张手牌当不计入次数限制的【杀】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'kanze', name: '阚泽', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'kanze_xiashu', name: '下书',
                description: '出牌阶段开始时，你可以将所有手牌交给一名其他角色，令该角色展示任意张手牌，然后你选择一项：1.获得其展示的手牌；2.获得其未展示的手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'kanze_kuanshi', name: '宽释',
                description: '结束阶段，你可以选择一名角色。直到你的下个回合开始前，该角色于一回合内受到第2点伤害后回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'xuezong', name: '薛综', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'xuezong_funan', name: '复难',
                description: '当其他角色使用或打出牌响应你使用的牌时，你可以令其获得你使用的牌（其本回合不能使用或打出此牌），然后你获得其使用或打出的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xuezong_jiexun', name: '诫训',
                description: '结束阶段，你可以令一名其他角色摸等同于场上♦牌数的牌，然后其弃置X张牌（X为此前此技能发动过的次数）。若该角色因此弃置了所有牌，你将复难改为“当其他角色使用或打出牌响应你使用的牌时，你获得其使用或打出的牌，并可以令其获得你使用的牌（其本回合不能使用或打出此牌）”',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // ── 牌差/爆发式牌差（2 个）──

    {
        id: 'chenlin', name: '陈琳', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chenlin_bifa', name: '笔伐',
                description: '结束阶段，你可以将一张牌扣置于一名没有“笔伐”牌的其他角色武将牌上。有“笔伐”牌的角色的回合开始时，其观看此牌并选择一项：1.交给你一张与此牌类别相同的手牌，获得此牌；2.移去此牌，失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'chenlin_songci', name: '颂词',
                description: '出牌阶段每项限一次，你可以选择一名角色，①若该角色的手牌数不大于体力值，令其摸两张牌；②大于体力值，令其弃置两张手牌',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'yangyi', name: '杨仪', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'yangyi_xiaan', name: '狷狭',
                description: '结束阶段，你可以选择一名其他角色，视为依次使用至多三张牌名各不相同的仅指定唯一目标的普通锦囊牌。若如此做，该角色的下一个结束阶段开始时，其可以视为对你使用等量张【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'yangyi_dingcuo', name: '定措',
                description: '每回合限一次，当你对其他角色造成伤害后，或受到伤害来源不为你的伤害后，你可以摸两张牌，然后若这两张牌颜色不同，你弃置一张手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    // ── 牌差/蓄势牌差（1 个）──

    {
        id: 'simayi_shan', name: '闪司马懿', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'simayi_shan_yingshi', name: '鹰视',
                description: '当你翻面时，你可以观看牌堆底3张牌并用其中的牌蓄谋0次（每有一名角色死亡，你令其中一个数字+1，每个数字至多+2），然后将其余牌和你区域内的一张牌以任意顺序放回牌堆顶和底。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'simayi_shan_tuigu', name: '蜕骨',
                description: '回合开始时，你可以翻面，若如此做，你摸X张牌且本回合手牌上限+X（X为存活势力数），然后你可以选择一名装备区里有牌的角色，令其获得其装备区里的所有牌。每轮结束时，若你本回合未行动过，你执行一个额外回合。当你失去装备区里的最后一张牌后，你回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'simayi_shan_beishi', name: '背誓',
                description: '锁定技，当有角色于你的回合内失去装备牌后，其下次受到的伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    // ── 牌差/装备牌差（1 个）──

    {
        id: 'lukang_shan', name: '闪陆抗', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lukang_shan_zhuwei', name: '筑围',
                description: '出牌阶段限一次或其他角色使用牌指定多个目标后，你可以移动场上一张装备牌，然后你可以令一名攻击范围内的角色数变为0的角色失去2点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lukang_shan_kuangjian', name: '匡谏',
                description: '你可以将一张装备牌当任意基本牌使用（无次数限制），结算后若此牌目标为其他角色：其使用弃牌堆中的此装备牌；不为其他角色：当前回合角色使用的下一张牌可额外指定你为目标。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 牌差/阶段牌差（3 个）──

    {
        id: 'guohuai_sp', name: 'SP郭淮', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guohuai_sp_jingce', name: '精策',
                description: '结束阶段，若你本回合使用过的牌数不小于体力值，你可以在此阶段结束后执行一个摸牌阶段或出牌阶段（若你本回合使用过的牌的花色数也不小于体力值，改为两个阶段均执行）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'guozhao_shan', name: '闪郭照', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'guozhao_shan_pianchong', name: '偏宠',
                description: '每回合限一次，每阶段结束时，若你于此阶段内失去过牌，你可以进行一次判定，若结果为：红色/黑色，你摸此阶段进入弃牌堆的红色/黑色牌数量的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'guozhao_shan_zunwei', name: '尊位',
                description: '出牌阶段限一次，你可以选择一名其他角色并选择一项，然后移除该项：1.将手牌数摸至与该角色相同（最多摸五张）；2.将其装备牌移至你的装备区直到你装备区的牌不少于其；3.将体力回复至与该角色相同。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'niufu', name: '牛辅', maxHp: 6, startingHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'niufu_xiaoxi', name: '宵袭',
                description: '锁定技，出牌阶段开始时，你减1或2点体力上限（至多减至1），选择一名你攻击范围内的其他角色，获得其X张牌或视为对其使用X张【杀】（X为你本次减少的上限数）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'niufu_xiong_rao', name: '熊扰',
                description: '限定技，准备阶段，你可以令所有其他角色本回合所有技能失效（锁定技、限定技除外），然后你将体力上限增至6点，并摸增加上限数张牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    // ── 菜刀/加伤（11 个）──

    {
        id: 'caoxiu_jie', name: '界曹休', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caoxiu_qianju', name: '千驹',
                description: '锁定技，你每损失1点体力，你计算与其他角色的距离便-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'caoxiu_jie_qingxi', name: '倾袭',
                description: '当你使用【杀】时，你可以令所有目标分别选择一项：1.弃置你攻击范围张牌；2.此【杀】伤害+1。若你的装备区有武器牌，则改为其依次执行这两项，然后弃置此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'caoying', name: '曹婴', maxHp: 4, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'caoying_lingren', name: '凌人',
                description: '出牌阶段限一次，当你使用【杀】或伤害类锦囊牌指定目标后，你可以猜测其中一名目标角色的手牌区中是否有基本牌、锦囊牌或装备牌。若你猜对：至少一项，此牌对其造成的伤害+1；至少两项，你摸两张牌；三项，你获得技能“奸雄”和“行殇”直到你的下个回合开始。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'caoying_fujian', name: '伏间',
                description: '准备阶段，你可以观看一名其他角色的X张手牌（X为你的体力值）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        // 衍生技：凌人三项全中后获得，开局不拥有
        grantedSkills: [
            {
                id: 'caocao_jianxiong', name: '奸雄',
                description: '当你受到伤害后，你可以获得对你造成伤害的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caoying_xingshang', name: '行殇',
                description: '当其他角色死亡时，你可以获得其所有牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_KILLED,
            },
        ],
    },

    {
        id: 'gongsunzan_mou', name: '谋公孙瓒', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'gongsunzan_mou_jiaodi', name: '剿狄',
                description: '锁定技，①你的攻击范围为体力值数；②当你使用【杀】指定一名角色为唯一目标时，若其攻击范围不大于/不小于你，你对其造成的伤害+1/弃置其区域内的一张牌，然后获得其一张手牌/额外指定一名角色为目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'gongsunzan_mou_baojing', name: '保京',
                description: '出牌阶段限一次，你可以令一名其他角色的攻击范围+1或-1直到你的下个出牌阶段开始。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'guanyu_jie', name: '界关羽', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'guanyu_jie_wusheng', name: '武圣',
                description: '①你可以将一张红色牌当【杀】使用或打出；②你使用【杀】无距离限制。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'guanyu_jie_yijue', name: '义绝',
                description: '出牌阶段限一次，你可以弃置一张牌，令一名其他角色展示一张手牌，若此牌为：红色，你获得此牌且你可以令其回复1点体力；黑色，其所有非锁定技失效且不能使用或打出手牌、你使用♥【杀】对其造成的伤害+1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'guanyu_mou', name: '谋关羽', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'guanyu_mou_guanwu', name: '冠武',
                description: '锁定技，回合开始时，你从场上，弃牌堆，牌堆中获得【青龙偃月刀】。本轮你每使用两张【杀】后，你本轮通过【杀】造成的伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'guanyu_mou_weishi', name: '威势',
                description: '每回合每项限一次，1.你成为其他角色非伤害牌目标后，可弃置半数手牌（向上取整），令此牌对你无效；2.其他角色使用目标包括你的伤害牌结算后，你可摸两张牌，并可对其使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'guanyu_mou_juao', name: '倨傲',
                description: '出牌阶段限一次，你可弃置一张牌然后视为对攻击范围内任意名其他角色使用一张无次数限制的【杀】或普通锦囊牌，若如此做，此牌目标下次使用的【杀】或普通锦囊牌无次数限制且须额外指定你为目标。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'lingju', name: '灵雎', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'lingju_jieyuan', name: '竭缘',
                description: '当你造成或受到伤害时，你可以选择一项：1.获得牌堆中一张黑色牌（造成伤害时）/红色牌（受到伤害时）；2.弃置一张黑色牌/红色牌，令此伤害+1（造成伤害时）/-1（受到伤害时）。背水：删除另一个时机的效果，然后修改此技能（获得两张、弃牌令伤害±2）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'lingju_fenxin', name: '焚心',
                description: '当你杀死一名角色后，你可以获得其武将牌上的所有技能（限定技、觉醒技、使命技、主公技和持恒技除外）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_KILLED,
            },
        ],
    },

    {
        id: 'lukang', name: '陆抗', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lukang_keshou', name: '恪守',
                description: '当你受到/造成伤害时，你可以弃置两张颜色相同的手牌，令此伤害-1/+1。然后你进行一次判定，若结果为红色，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'lukang_zhuwei', name: '筑围',
                description: '当你的判定牌生效后，若此牌为【杀】或伤害类锦囊牌，你可以获得之，然后你可以令当前回合角色本回合：出牌阶段内使用【杀】的次数上限+1、手牌上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
        ],
    },

    {
        id: 'taishici_sp', name: 'SP太史慈', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'taishici_sp_zhenfeng', name: '振锋',
                description: '你使用杀指定目标时，若其手牌数≥你，你可以获得其一张手牌或弃置其区域内的一张牌；若其手牌数≤你，此杀伤害+1。此杀结算完成后，若你与其的手牌数之差为：0，你对一名其他角色造成1点伤害；1，你失去1点体力并摸1张牌，此杀不计入次数；2，你摸两张牌；3及以上，你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'taishici_sp_yinzhan', name: '饮战',
                description: '出牌阶段限一次，你可以将一张手牌当酒使用。若如此做，此阶段你使用的下一张杀伤害-1，下下张杀伤害+1',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wangling_zu', name: '族王凌', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangling_zu_bolong', name: '驳龙',
                description: '出牌阶段限一次，你可以令一名其他角色选择一项：1.你交给其一张牌，然后你视为对其使用一张雷【杀】；2.交给你X张牌（X为你的手牌数），然后其视为对你使用一张【酒】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangling_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'weiyan_shi', name: '势魏延', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'weiyan_shi_zhuangshi', name: '壮誓',
                description: '出牌阶段开始时，你可以执行其中的任意项：1.弃置任意张手牌，然后你于此阶段内使用的前等量张牌无距离限制且不可被响应；2.失去任意点体力，然后你于此阶段内使用的前等量张牌不计入次数。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'weiyan_shi_yinzhan', name: '饮战',
                description: '锁定技，当你使用【杀】对一名角色造成伤害时，若你的体力值小于等于其，则此伤害+1；牌数小于等于其，则你于此【杀】结算结束后弃置其一张牌。「乘势」：你回复1点体力并获得其以此法弃置的牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'weiyan_shi_guli', name: '孤厉',
                description: '锁定技，你杀死一名角色/进入濒死状态后，你获得「狂骨」/「困奋」，然后失去「孤厉」/「孤厉」与「壮誓」。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_KILLED,
            },
        ],
    },

    {
        id: 'zhangliao_xing', name: '星张辽', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhangliao_xing_weifeng', name: '威风',
                description: '转换技，你使用伤害牌指定目标后，你可：阳，令任意名目标角色下次受到的伤害+1直至你下回合开始；阴，获得一名目标角色的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 菜刀/多刀（65 个）──

    {
        id: 'caiwenji_sp', name: 'SP蔡文姬', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'caiwenji_sp_chenqing', name: '陈情',
                description: '每轮限一次，当一名角色进入濒死状态时，你可以令另一名其他角色摸四张牌并弃置四张牌。若其以此法弃置的牌花色均不相同，其视为对前者使用一张【桃】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'caiwenji_sp_moshi', name: '默识',
                description: '弃牌阶段开始时，你可以将一张牌当你本回合出牌阶段内使用过的第一张基本牌或普通锦囊牌使用，然后你可以将一张牌当你本回合出牌阶段内使用过的第二张基本牌或普通锦囊牌使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'caiwenji_sp_linglong', name: '玲珑',
                description: '出牌阶段限一次，你可以交给一名其他角色一张牌，令其选择一项：1.令你回复1点体力；2.令你摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'caochun', name: '曹纯', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caochun_shanjia', name: '缮甲',
                description: '出牌阶段开始时，你可以摸三张牌，然后弃置X张牌（X为3减去你失去过装备牌的数量，使用装备牌除外）。若你未以此法弃置基本牌，本阶段使用【杀】的次数上限+1；若你未以此法弃置锦囊牌，本阶段使用牌无距离限制；若你未以此法弃置非装备牌，你可以视为使用一张不计入次数的【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
        ],
    },

    {
        id: 'caomao', name: '曹髦', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caomao_qianlong', name: '潜龙',
                description: '当你受到伤害后，你可以亮出牌堆顶的三张牌，获得其中的任意张牌（至多为你已损失的体力值数张），然后将剩余的牌以任意顺序置于牌堆底。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caomao_fensi', name: '忿肆',
                description: '锁定技，准备阶段，你对一名体力值不小于你的角色造成1点伤害。若该角色不为你，其视为对你使用一张【杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'caomao_juetao', name: '决讨',
                description: '限定技，出牌阶段开始时，若你的体力值为1，你可以选择一名角色，依次使用牌堆底的牌直到不能使用为止（只能指定你或该角色为目标）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'caomao_zhushi', name: '助势',
                description: '主公技，每名其他魏势力的角色的回合限一次，当该角色回复体力时，其可以令你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED, commanderOnly: true,
            },
        ],
    },

    {
        id: 'caoxing', name: '曹性', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'caoxing_liushi', name: '流矢',
                description: '①出牌阶段，你可以将一张♥牌置于牌堆顶，视为使用一张无距离与次数限制的【杀】，目标角色的手牌上限-1；②当你受到1点伤害后，你可以令当前回合角色本回合的手牌上限-1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caoxing_zhanwan', name: '斩腕',
                description: '锁定技，因“流矢”而减少手牌上限的角色的弃牌阶段结束时，若其本阶段弃置过牌，你摸等同于其弃牌数的牌，然后恢复其因“流矢”减少的手牌上限；否则你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'caoyi', name: '曹轶', maxHp: 4, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'caoyi_miyi', name: '蜜饴',
                description: '准备阶段，你可以选择任意名角色并选择一项：1.令这些角色回复1点体力；2.对这些角色造成1点伤害。然后本回合的结束阶段，你执行另一项。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'caoyi_yinjun', name: '寅君',
                description: '当你对其他角色使用手牌结算结束后，若其为此牌的唯一目标，你可以视为对其使用一张无次数限制且无伤害来源的【杀】。若此技能本回合发动次数大于你的体力值，此技能本回合失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'chentai_zu', name: '族陈泰', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chentai_zu_fenjian', name: '奋剑',
                description: '出牌阶段每项限一次，你可以视为对一名角色使用一张不计入次数限制的【杀】。该角色攻击范围须：1.小于你；2.等于你；3.大于你。若选择角色与上次不同，你须先弃置一张牌。此【杀】造成伤害后，你本回合攻击范围-1（至多减至0）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chentai_zu_dongxu', name: '动虚',
                description: '转换技，当你需要使用【闪】时，或你的【杀】被抵消后，你可以将：阳：你装备区里的一张牌置于其他角色装备区（替换原装备）；阴：你可以将手牌摸至攻击范围（至多为5）。然后视为使用一张【闪】，或令你被抵消的【杀】依然造成伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'chen_zu_shize', name: '士则',
                description: '锁定技，你于回合内使用牌首次被响应后，你令一名同族角色攻击范围+1，直到其下次受到伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'dingfeng_jie', name: '界丁奉', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'dingfeng_jie_duanbing', name: '短兵',
                description: '锁定技，当你使用【杀】时，可以额外选择一名距离为1的角色为目标。当你使用【杀】指定距离为1的角色为目标后，其需使用两张【闪】才能抵消。当你使用牌结算后，若此牌目标与你本回合使用的上一张牌目标不完全相同，你可以对两张牌的重合目标各造成1点伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'dingfeng_jie_fenxun', name: '奋迅',
                description: '出牌阶段限一次，你可以令你本回合计算与一名其他角色的距离视为1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'dongcheng', name: '董承', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'dongcheng_chengzhao', name: '承诏',
                description: '一名角色的结束阶段，若你本回合获得过至少两张手牌，则你可以与一名其他角色拼点：若你赢，则视为你对其使用一张无视防具的普通【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'furong', name: '傅肜', maxHp: 5, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'furong_yilie', name: '益烈',
                description: '你可以将所有手牌当作【杀】使用，此【杀】无视距离，并可以选择至多等量名角色为目标。然后你可以体力上限-1，并将手牌摸至体力上限。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'furong_duanju', name: '断拒',
                description: '每个回合限一次，你可以将所有手牌当作【闪】使用，并摸等量减一张牌。然后你可以使用一张牌，或弃置一名其他角色装备区的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'gaolan', name: '高览', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'gaolan_jungong', name: '峻攻',
                description: '出牌阶段，你可以弃置X张牌或者失去X点体力，视为使用一张无距离次数限制的【杀】（X为你本阶段此前发动过此技能的次数+1），然后当此【杀】造成伤害后，此技能失效直至本回合结束。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'gaolan_dengli', name: '等力',
                description: '当你使用【杀】指定一名角色为目标时，或当你成为其他角色使用【杀】的目标时，若你与其体力值相等，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'gaoshun_jie', name: '界高顺', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'gaoshun_xianzhen', name: '陷阵',
                description: '出牌阶段限一次，你可以与一名其他角色拼点，然后你本回合根据拼点结果获得对应效果：若你赢，则你无视该角色的防具、对其使用牌无距离和次数限制、使用【杀】或普通锦囊牌时可以额外选择该角色为目标；否则其不能成为你使用【杀】的目标且【杀】不计入你的手牌上限，你本回合使用下一张牌时，取消之并令唯一目标摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'gaoshun_jinjiu', name: '禁酒',
                description: '锁定技，①你的【酒】均视为点数为K的【杀】；②你的回合内，其他角色不能使用【酒】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'gongsunzan', name: '公孙瓒', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'gongsunzan_yicong', name: '义从',
                description: '锁定技，你使用牌时执行首个可执行项：重铸0张明置基本牌；明置1张牌；摸牌至2张；以上数值+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'guanhai', name: '管亥', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'guanhai_xiewan', name: '卸尾',
                description: '你可以将两张手牌置于你的武将牌上，称为“饵”，视为使用一张【杀】或【闪】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'guanhai_youque', name: '诱阙',
                description: '出牌阶段，你可以用点数最小的一张“饵”与一名其他角色拼点，没赢的角色弃置点数大于其拼点牌的所有手牌，视为对赢的角色使用一张【杀】，然后你于此【杀】造成伤害后摸两张牌。若你没有♠“饵”，此技能本阶段失效。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'guanyu_sp', name: 'SP关羽', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'guanyu_sp_wusheng', name: '武圣',
                description: '你可以将一张手牌当【杀】使用或打出。出牌阶段开始时，你可以令一名其他角色展示手牌，然后此阶段你对其使用的前X张【杀】无距离及次数限制且结算后你摸一张牌（X为其以此法展示的红色牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'guanyu_sp_yijue', name: '义绝',
                description: '锁定技，准备阶段，其他角色依次选择是否交给你一张牌，然后以此法交给你牌的角色本回合首次受到你【杀】的伤害时，你防止此伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'huanggai_jie', name: '界黄盖', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'huanggai_jie_kurou', name: '苦肉',
                description: '①出牌阶段开始时，你可以交给一名其他角色一张牌，然后你失去1点体力（若你以此法交出的牌为【桃】或者【酒】，则你改为失去2点体力）；②当你失去1点体力后，你获得2点“护甲”（护甲值上限为5）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'huanggai_zhaxiang', name: '诈降',
                description: '锁定技，①摸牌阶段，你多摸X张牌；②你每回合使用的前X张牌无距离与次数限制且不能被响应。（X为你已损失的体力值）',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'huanggai_mou', name: '谋黄盖', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'huanggai_mou_lieji', name: '烈计',
                description: '当你使用一张锦囊牌后，你可以令你手牌中的伤害牌本回合造成的伤害+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'huanggai_mou_quzhou', name: '趋舟',
                description: '出牌阶段限一次，你可以重复亮出牌堆顶的一张牌的流程直到亮出【杀】或存活角色数张。若最后亮出的为【杀】，则你使用之，否则你获得所有亮出的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'huatuo_sp', name: 'SP华佗', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huatuo_sp_miehai', name: '灭害',
                description: '你可以将两张牌当无距离和次数限制的刺【杀】使用，然后于此【杀】的使用流程中正面朝上失去过牌的已受伤角色，依次摸两张牌并回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'huojun', name: '霍峻', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huojun_jieyu', name: '竭御',
                description: '锁定技，每轮限0.5次，你仅能将目标为你/其他角色的手牌当【无中生有】／【杀】使用。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'huojun_sigong', name: '伺攻',
                description: '锁定技，你使用牌后攻击范围、出牌阶段使用【杀】的限制次数、技能限制次数+0.1，你造成伤害后翻倍你一个技能的数值。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huzun', name: '胡遵', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'huzun_zhantao', name: '斩涛',
                description: '当你或你攻击范围内的角色受到有点数的牌造成的伤害后，若伤害来源不为你，你可以进行一次判定，若判定结果点数大于造成伤害的牌的点数，你视为对伤害来源使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'huzun_anjing', name: '安境',
                description: '每回合限一次，当你造成伤害后，你可以令至多X名已受伤的角色摸一张牌，然后其中体力值最少的角色回复1点体力（X为此技能的发动次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'jiangwei_mou', name: '谋姜维', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'jiangwei_mou_zhuri', name: '逐日',
                description: '你的一个阶段结束时，若你的手牌数于此阶段内变化过，你可以与一名其他角色拼点。若你赢，则你可以使用其中一张拼点牌，否则你选择一项：1.失去1点体力；2.失去此技能直到回合结束。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'jiangwei_mou_ranji', name: '燃己',
                description: '限定技，结束阶段，若你本回合使用过牌的阶段数：大于等于体力值，你可以获得“困奋”；小于等于体力值，你可以获得“诈降”。若如此做，你将手牌数或体力值调整至上限，然后你不能回复体力直到你杀死角色。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        grantedSkills: [
            {
                id: 'jiangwei_mou_kunfen', name: '困奋',
                description: '结束阶段，你可以失去1点体力，然后摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'jiangwei_shen', name: '神姜维', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'jiangwei_shen_tianren', name: '天任',
                description: '锁定技，当有基本牌或普通锦囊牌不是因使用而进入弃牌堆后，你获得一个“天任”标记。当你的“天任”标记大于等于你的体力上限时，你移除等量的“天任”然后增加1点体力上限并摸两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'jiangwei_shen_jiufa', name: '九伐',
                description: '你每次使用或打出九张不同牌名的牌后，你可以亮出牌堆顶的九张牌，你选择并获得其中点数重复的牌各一张，其余的牌置入弃牌堆。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'jiangwei_shen_pingxiang', name: '平襄',
                description: '限定技，出牌阶段，你可以减9点体力上限。若如此做，你视为使用至多九张火【杀】。然后你失去“九伐”且本局游戏你的手牌上限改为体力上限。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'jiangwei_sp', name: 'SP姜维', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'jiangwei_sp_youfu', name: '幽复',
                description: '出牌阶段开始时，你可以令两名角色依次对对方发动“挑衅”，结束阶段，你获得以此法使用和弃置的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'jiangwei_sp_anji', name: '暗计',
                description: '当你每回合首次受到无色牌或非游戏牌造成的伤害时，防止此伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'lechen', name: '乐綝', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'lechen_porui', name: '破锐',
                description: '每轮限一次，其他角色的结束阶段，你可以弃置一张牌并选择本回合失去过牌的另一名其他角色，视为对其使用X+1张【杀】，然后你交给其X张手牌（X为其本回合失去的牌数且至多为5，不足则全给）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'lechen_gonghu', name: '共护',
                description: '锁定技，①你的回合外，当你于一回合内失去第二张基本牌后，“破锐”改为“每轮限两次”；②你的回合外，当你于一回合内造成或受到第2点伤害后，你删去“破锐”中“然后你交给其X张手牌”的描述。当以上两个效果均被触发后，你接下来使用红色基本牌不能被响应、使用红色普通锦囊牌可以额外指定一个目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'linglie', name: '凌烈', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            { id: 'linglie_shouhu', name: '狩虎', description: '出牌阶段限一次，你可以视为使用一张无次数限制的【杀】，然后你本回合计算与目标角色的距离+1。若其因此进入濒死状态，你摸体力上限数张牌（因此获得的牌使用时无次数限制）。当其他角色于本阶段进入你的攻击范围后，此技能视为未发动过。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
            { id: 'linglie_ningzhun', name: '凝准', description: '每回合每项限一次，当你每回合累计使用两张牌结算结束后，你可以选择一项：1.攻击范围-1；2.攻击范围+1；3.移动场上的一张牌。然后若你本回合执行过其中两个选项，复原此技能。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD },
        ],
    },

    {
        id: 'litong_jie', name: '界李通', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'litong_jie_tuifeng', name: '推锋',
            description: '当你受到或造成1点伤害后，你可以摸一张牌，然后将一张牌置于武将牌上，称为“锋”。你的准备阶段，你可以移去所有“锋”，摸等量的牌，然后本回合你使用【杀】无距离限制且次数上限+X（X为移去的“锋”数）。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
        }],
    },

    {
        id: 'liubei_shen', name: '神刘备', maxHp: 6, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liubei_shen_longnu', name: '龙怒',
                description: '转换技，锁定技，出牌阶段开始时，阳：你失去1点体力并摸已损失体力值数张牌，然后本阶段你的红色手牌均视为火【杀】且你使用火【杀】无距离限制；阴：你减1点体力上限并摸体力值数张牌，然后本阶段你的锦囊牌均视为雷【杀】且你使用雷【杀】不计入次数限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'liubei_shen_jieying', name: '结营',
                description: '锁定技，①游戏开始时，你横置自己；②当你即将重置武将牌时，取消之；③已横置的角色手牌上限+2；④结束阶段，你横置一名其他角色并令任意名已横置的角色各摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'liuyan', name: '刘焉', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liuyan_tuyi', name: '图射',
                description: '当你使用非装备牌指定目标后，若你没有基本牌，你可以摸X张牌（X为此牌目标数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'liuyan_limu', name: '立牧',
                description: '①出牌阶段，你可以将一张♦牌当【乐不思蜀】对自己使用，并回复1点体力；②若你的判定区里有牌，你对你攻击范围内的其他角色使用牌无距离和次数限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'liuyan_tongjue', name: '通绝',
                description: '主公技，出牌阶段限一次，你可以将若干张手牌交给等量的其他群势力角色各一张，若如此做，于此回合内不能选择这些角色为你使用牌的目标。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE, commanderOnly: true,
            },
        ],
    },

    {
        id: 'lujing_zu', name: '族陆景', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lujing_zu_tanfeng', name: '探锋',
                description: '出牌阶段限一次，你可以视为使用一张不计入次数限制且无视防具的【杀】。若此【杀】造成伤害，你摸X张牌（X为你与其装备区内牌数之差）；否则其可以视为对你使用一张【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lujing_zu_juewei', name: '绝围',
                description: '每回合限一次，当你使用伤害牌指定目标后，或成为伤害牌的目标后，你可以选择一项：1.重铸一张装备牌，此牌结算结束后，你视为对其中一个除你以外的目标使用此牌；2.弃置一张装备牌，令此牌无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'lu_zu_zelie', name: '泽烈',
                description: '当同族角色失去其场上最后一张牌后，你可以令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌/弃一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    {
        id: 'lvlingqi', name: '吕玲绮', maxHp: 4, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'lvlingqi_guowu', name: '帼武',
                description: '出牌阶段开始时，你可以展示所有手牌，若包含的类别数不小于：1，你从弃牌堆中获得一张【杀】；2，你本阶段使用牌无距离限制；3，你本阶段使用【杀】或普通锦囊牌可以多指定至多两个目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'lvlingqi_zhuangrong', name: '妆戎',
                description: '觉醒技，一名角色的回合结束时，若你的手牌数或体力值为1，你减1点体力上限，将体力值回复至体力上限并将手牌摸至体力上限，然后你获得技能“神威”和“无双”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        grantedSkills: [
            {
                id: 'lvlingqi_shenwei', name: '☆神威',
                description: '锁定技，①摸牌阶段，你多摸两张牌；②你的手牌上限+2。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'lvlingqi_wushuang', name: '☆无双',
                description: '锁定技，①当你使用【杀】指定一名角色为目标后，其需使用两张【闪】才能抵消；②当你使用【决斗】指定其他角色为目标后，或成为其他角色使用【决斗】的目标后，其每次响应需打出两张【杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'machao_sp', name: 'SP马超', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'machao_sp_zhuiji', name: '追击',
                description: '锁定技，你计算与体力值小于等于你的其他角色的距离视为1；你使用【杀】指定目标后，弃置目标角色所有与之花色相同的牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'machao_sp_shicou', name: '誓仇',
                description: '你使用【杀】可多选择X名角色为目标（X为你已损失的体力值）。你使用【杀】结算后，若其造成了至少X点伤害，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'madai_xing', name: '星马岱', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                // 与界马岱共用马术
                id: 'madai_mashu', name: '马术',
                description: '锁定技，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'madai_xing_yinfeng', name: '隐锋',
                description: '锁定技，当你造成伤害时或者受到伤害时，你选择一项：【1】令伤害来源与受伤角色本回合无法回复体力；【2】受伤角色获得此伤害牌，并于此伤害结算完毕后减少1点体力上限。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'madai_xing_longxiao', name: '陇骁',
                description: '锁定技，一名角色的体力上限变化时，你摸一张牌；你对已损失体力值小于你的角色使用牌不计入次数限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'madai_xing_juechou', name: '决仇',
                description: '限定技，出牌阶段，你可以令距离1以内的所有角色各将其体力上限调整至与其当前体力值相同。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'menghuo_mou', name: '谋孟获', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'menghuo_mou_jixu', name: '击虚',
                description: '每回合限一次，你使用伤害牌时，你可观看一个目标的手牌并可用一张手牌交换其中一张。若交换牌中有能响应该伤害牌的牌，你摸两张牌。你使用伤害牌后，若造成了伤害，你可将若干张牌当【决斗】对等量角色使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'menghuo_mou_zaili', name: '再砺',
                description: '每回合限一次，当本回合弃牌堆中【杀】的数量等于你的已损体力值时，你可将这些【杀】交给一名角色，然后“击虚”视为未发动过。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'peixiu', name: '裴秀', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'peixiu_xingtu', name: '行图',
                description: '锁定技，当你使用一张牌时，若此牌的点数为你使用的上一张牌的点数的约数，你摸一张牌；若为倍数，你使用此牌不计入次数限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'peixiu_juezhi', name: '爵制',
                description: '出牌阶段，你可以弃置至少两张牌，然后随机获得牌堆中一张点数为X的牌（X为你弃置的牌的点数之和除以13的余数，若余数为0，则X为13）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'qianzhao', name: '牵招', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'qianzhao_weifu', name: '威抚',
                description: '出牌阶段，你可以弃置一张牌并进行一次判定，然后你本回合使用的下一张与判定牌类别相同的牌无距离限制且可以额外指定一名角色为目标。若你以此法弃置的牌与判定牌类别相同，你摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'qianzhao_kuansai', name: '款塞',
                description: '每回合限一次，当一名角色使用牌指定目标后，若此牌的目标数不小于你的体力值，你可以令其中一名目标角色选择一项：1.交给你一张牌；2.令你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'tadun', name: '蹋顿', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'tadun_luanzhan', name: '乱战',
                description: '锁定技，当你造成或受到伤害后，你获得1个“乱战”标记：1.当你使用【杀】或黑色普通锦囊牌时，你可以额外选择X名角色为目标（X为“乱战”标记数）；2.当你使用【杀】或黑色普通锦囊牌指定目标后，若此牌的目标角色数小于X，你移去一半（向下取整）“乱战”标记。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'taishici_jie', name: '界太史慈', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'taishici_tianyi', name: '天义',
                description: '出牌阶段限一次，你可以与一名其他角色拼点，然后你本回合根据拼点结果获得对应效果：若你赢，则你使用【杀】的次数上限+1、使用【杀】无距离限制、使用【杀】的目标数上限+1，否则你不能使用【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'taishici_hanzhan', name: '酣战',
                description: '①当你拼点时，你可以令其改为用随机的一张手牌拼点；②当你拼点结束后，你可以获得拼点牌中点数最大的【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'weiyan', name: '魏延', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'weiyan_kuanggu', name: '狂骨',
                description: '当你对一名角色造成1点伤害后，若其扣减体力前你计算与其的距离不大于1，你可以选择一项：1.回复1点体力；2.摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'weiyan_qimou', name: '奇谋',
                description: '限定技，出牌阶段，你可以失去任意点体力，摸X张牌，然后你本回合计算与其他角色的距离-X、使用【杀】的次数上限+X（X为你以此法失去的体力数）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wenchou_xing', name: '星文丑', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wenchou_xing_lianzhan', name: '连战',
                description: '当你使用伤害牌指定唯一目标时，你可以额外选择一个目标或令此牌额外结算一次。此牌结算结束后，若此牌对目标角色造成过伤害的次数为：2，你可以回复 1 点体力（若你未受伤则改为摸两张牌）；0，目标角色视为对你使用一张同名牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wenchou_xing_weiming', name: '威名',
                description: '锁定技，当你成为其他角色使用牌的目标时，若其体力值小于你或其本轮受到过你造成的伤害，你令其随机弃置一张手牌（若其两个条件均满足，则你摸一张牌）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'wenqin', name: '文钦', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wenqin_kuangao', name: '犷骜',
                description: '锁定技，你使用【杀】可以额外指定一名角色为目标，其他角色使用【杀】可以额外指定你为目标（须合法），然后若你的手牌数为偶数，你摸一张牌并可以令此【杀】对任意名目标角色无效。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wenqin_huiqi', name: '彗企',
                description: '觉醒技，一名角色的回合结束时，若本回合成为过牌的目标的角色数为3且其中一名为你，你获得技能“偕举”，然后你执行一个额外的回合。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        grantedSkills: [
            {
                id: 'wenqin_xieju', name: '偕举',
                description: '出牌阶段限一次，你可以选择任意名本回合成为过牌的目标的角色，这些角色依次视为使用一张【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wenyang_sp', name: 'SP文鸯', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wenyang_sp_fuzhen', name: '覆阵',
                description: '准备阶段，你可以失去1点体力，视为使用一张无距离限制的雷【杀】，此【杀】可以额外指定至多两名目标，然后你秘密选择其中一名目标角色。此【杀】结算结束后：你摸造成伤害数张牌；若未对秘密选择的角色造成伤害，你视为对所有目标再使用一张雷【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'wufu', name: '伍孚', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wufu_zhonge', name: '忠锷',
                description: '出牌阶段限一次，你可以将手牌数调整至体力上限，然后与一名其他角色同时选择一项并依次执行：1.你与其依次摸一张牌；2.你与其依次视为对对方使用一张无距离与次数限制的【杀】。若其选择的项与你不同，每项操作在你执行时均多执行一次。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wufu_juekai', name: '绝忾',
                description: '限定技，出牌阶段，你可以重置“忠锷”，然后直到出牌阶段结束，此阶段获得过牌的角色无法再使用手牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wujing', name: '吴景', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'wujing_heji', name: '合击',
                description: '当一名角色对其他角色使用仅指定一个目标的【决斗】或红色【杀】结算结束后，你可以对该目标角色使用一张无距离与次数限制的【杀】或【决斗】，然后若你使用的牌不为转化牌，你随机获得一张红色牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wujing_liubing', name: '流兵',
                description: '锁定技，①当你于出牌阶段内使用第一张非虚拟【杀】时，此牌的花色视为♦；②当其他角色于其出牌阶段内使用非转化的黑色【杀】结算结束后，若此牌未造成过伤害，你获得之。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xiahouba', name: '夏侯霸', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'xiahouba_huijia', name: '毁驾',
                description: '出牌阶段限一次，你可以弃置场上一张装备牌，视为使用一张无距离与次数限制的【杀】。此【杀】结算结束后，若弃置的不为你/为你的牌且此【杀】未造成/造成过伤害，你弃置两张手牌/你摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xiahouba_tuoxin', name: '托心',
                description: '出牌阶段开始时，你可以令一名其他角色交给你至少一张牌，然后直到回合结束，当你造成伤害时，其摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
        ],
    },

    {
        id: 'xiahouyuan_jie', name: '界夏侯渊', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xiahouyuan_jie_shensu', name: '神速',
                description: '你可以选择至多三项：1.跳过判定阶段和摸牌阶段；2.跳过出牌阶段并弃置一张装备牌；3.翻面。你每选择一项，便视为你使用一张无距离限制的【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'xiahouyuan_shebian', name: '设变',
                description: '当你翻面时，你可以移动场上一张装备牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'xiahouyuan_zhengzi', name: '整辎',
                description: '回合结束时，若你于本回合造成了大于等于X点伤害（X为你的体力值），你可以回复1点体力并复原武将牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'xiahouyuan_sp', name: 'SP夏侯渊', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xiahouyuan_sp_shensu', name: '神速',
                description: '每轮开始时，你可以进行一个使用牌无距离限制的额外回合，在此回合结束时，你将武将牌翻面。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'xunguan_zu', name: '族荀灌', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'xunguan_zu_dunji', name: '遁迹',
                description: '锁定技，当你每回合首次使用黑色牌后，你令一名角色用一张手牌交换此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xunguan_zu_yunying', name: '云影',
                description: '锁定技，每个结束阶段，上次“遁迹”目标角色每满足一项，你便执行一项：1.本回合扣减过体力，你将所有黑色手牌当无距离限制的【杀】使用；2.本回合失去过手牌，你将手牌摸至X张（X为本回合弃牌堆中黑色牌数且至多为5）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'xunguan_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xuyou_sp', name: 'SP许攸', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xuyou_sp_lipan', name: '离叛',
                description: '回合结束时，你可以变更势力，然后摸X张牌并执行一个额外的出牌阶段，此阶段结束时，所有势力与你相同的角色依次可以将一张牌当【决斗】对你使用（X为势力与你相同的其他角色数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'xuyou_sp_qingxi', name: '轻袭',
                description: '群势力技，出牌阶段对每名角色限一次，你可以选择一名手牌数小于你的角色，你将手牌数弃至与其相同，然后视为对其使用一张无次数距离限制的刺【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE, kingdomOnly: 'qun',
            },
            {
                id: 'xuyou_sp_jinmie', name: '烬灭',
                description: '魏势力技，出牌阶段限一次，你可以选择一名手牌数大于你的角色，视为你对其使用一张无次数距离限制的火【杀】，此牌造成伤害后，你将其手牌弃至与你相同。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE, kingdomOnly: 'wei',
            },
        ],
    },

    {
        id: 'yanbaihu', name: '严白虎', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yanbaihu_zhidao', name: '雉盗',
                description: '锁定技，当你于出牌阶段内第一次对其他角色造成伤害后，你获得其每个区域内的各一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'yanbaihu_jili', name: '寄篱',
                description: '锁定技，当一名与你距离为1的角色成为红色基本牌或红色普通锦囊牌的目标时，若你不为此牌的目标，你成为此牌的目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'yanfuren', name: '严夫人', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'yanfuren_baocheng', name: '保城',
                description: '与你距离1以内的角色每回合首次成为【杀】的唯一目标后，你可以将之改为【兵临城下】；此牌亮出♥牌时，你可令其获得这些♥牌，然后此牌再亮出两倍获得数量的牌（可重复获得）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'yanfuren_changzui', name: '长醉',
                description: '你的【酒】对一回合内的【杀】均生效；你可以将装备牌当【酒】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'yanrou', name: '阎柔', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yanrou_choutao', name: '仇讨',
                description: '当你使用【杀】指定目标后/成为【杀】的目标后，你可以弃置此【杀】使用者的一张牌，令目标角色/你不能响应此【杀】。若使用者为你，此【杀】不计入次数。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'yanrou_xiangxu', name: '襄戌',
                description: '限定技，结束阶段，若你本回合造成过伤害，你可以令一名已受伤的角色回复X点体力并摸X张牌（X为你本回合造成的伤害值且至多为5）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhangfei_jie', name: '界张飞', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhangfei_jie_paoxiao', name: '咆哮',
                description: '锁定技，①你使用【杀】不计入次数限制；②当你使用的【杀】被其他角色使用【闪】抵消后，你本回合下一次使用【杀】造成伤害时，此伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhangfei_tishen', name: '替身',
                description: '限定技，准备阶段，你可以将体力回复至体力上限，摸以此法回复的体力值数张牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhangfei_mou', name: '谋张飞', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhangfei_mou_paoxiao', name: '咆哮',
                description: '锁定技，①你使用【杀】无次数限制；②若你装备了武器牌，你使用【杀】无距离限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhangfei_mou_xieji', name: '协击',
                description: '准备阶段，你可以与一名其他角色“协力”。然后你选择其和至多X名其他角色，视为依次对这些角色使用一张普通【杀】（X为协力点数和÷9，向下取整），且你于这些【杀】全部结算完毕后摸造成伤害数张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhangfei_sp', name: 'SP张飞', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhangfei_sp_baohe', name: '暴喝',
                description: '一名角色的出牌阶段结束时，你可以弃置两张牌，然后视为你对攻击范围内包含其的所有角色使用一张无距离限制的【杀】，当其中一名目标响应此【杀】后，此【杀】对剩余目标造成的伤害+1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangfei_sp_xushi', name: '虚势',
                description: '出牌阶段限一次，你可以交给任意名角色各一张牌，然后你获得两倍数量的【影】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhanghe_xing', name: '星张郃', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhanghe_xing_zhilue', name: '知略',
                description: '出牌阶段各限一次，你可：1.移动场上的一张牌；2.摸一张牌并视为使用普通【杀】（不计入次数且无距离次数限制）。你于一个阶段内第二次发动“知略”后，手牌上限+1并失去1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhangmancheng', name: '张曼成', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangmancheng_luecheng', name: '掠城',
                description: '出牌阶段限一次，你可以选择一名其他角色并标记所有手牌中的【杀】，令你本回合对其使用标记过的【杀】无次数限制，然后此回合结束时，其展示所有手牌，若其中有【杀】，其可以对你依次使用这些【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangmancheng_zhongji', name: '螽集',
                description: '当你使用牌时，若你没有与此牌花色相同的手牌，你可以将手牌摸至体力上限，然后弃置X张牌（X为你本回合发动此技能的次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhangren', name: '张任', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangren_funi', name: '伏匿',
                description: '锁定技，你的攻击范围始终为0；每轮开始时，你令任意名角色获得共计X张【影】（X为存活角色数的一半，向上取整）；当一张【影】被置入弃牌堆时，令你本回合使用牌无距离限制且不能被响应。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhangren_chuanxin', name: '穿心',
                description: '一名角色结束阶段，你可以将一张牌当伤害值+X的【杀】使用（X为当前目标本回合回复过的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhangxiu_mou', name: '谋张绣', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'mouzhangxiu_fuxi', name: '附袭',
                description: '其他角色的出牌阶段开始时，若其手牌数为全场最多，你可以选择一项：1.交给其一张牌，然后你摸两张牌；2.弃置其一张牌，然后你视为对其使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'mouzhangxiu_haoyi', name: '豪义',
                description: '结束阶段，你可以获得本回合进入弃牌堆的未造成伤害的伤害牌，然后你可以将这些牌分配给其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhangyi', name: '张翼', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhangyi_murui', name: '暮锐',
                description: '你可于以下时机使用一张牌：①每轮开始时；②有角色死亡的回合结束后；③你的回合开始时。若此牌造成了伤害，则你摸2张牌并删除对应选项。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangyi_aoren', name: '鏖刃',
                description: '每轮限X次（X为“暮锐”中已删除选项数），你使用的基本牌结算后，可将之收回手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhaoyan_sp', name: 'SP赵俨', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhaoyan_sp_funing', name: '抚宁',
                description: '当你使用一张牌时，你可以摸两张牌，弃置X张牌（X为本回合此技能发动次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhaoyan_sp_bingji', name: '秉纪',
                description: '出牌阶段每种花色限一次，若你有手牌且花色均相同，你可以展示所有手牌，视为对一名其他角色使用一张【桃】或不计入次数限制的【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhaoyun', name: '赵云', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhaoyun_zhaduo', name: '诈夺',
                description: '结束阶段，你可以获得两名其他角色各一张牌，视为对其中一名角色使用一张【杀】，然后另一名角色视为对你使用一张【决斗】；在和其中一名角色的结算过程中，你视为拥有另一名角色的所有技能。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhaoyun_mou', name: '谋赵云', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhaoyun_mou_longdan', name: '龙胆',
                description: '每回合限一次，你可以将【杀】【闪】当【杀】【闪】使用或打出并摸一张牌；你参与“协力”每亮出过四张牌，可在上方一处描述中增添一种基本牌牌名。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhaoyun_mou_jizhu', name: '积著',
                description: '准备阶段，你可与一名其他角色“协力”：若“协力”牌数量大于3，你对一名角色造成1点伤害；否则你将“协力”牌中一种牌名的所有牌置为“积著”牌。你的出【杀】次数+X（X为“积著”牌名数），且“积著”牌可用于“协力”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhaoyun_shi', name: '势赵云', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhaoyun_shi_wuyi', name: '武翊',
                description: '若你从手牌中使用或者打出过的基本牌牌名数大于等于：【1】你拥有技能“龙胆”；【2】你使用基本牌无次数限制；【3】你拥有技能“龙魂”；【4】你的手牌数始终为4。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhaoyun_shi_zhenyi', name: '振翼',
                description: '出牌阶段限一次，你可以弃置一张牌，从牌堆或弃牌堆获取一张与你本局已从手牌使用或打出过的牌牌名不同的基本牌或普通锦囊牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhugeshan', name: '诸葛尚', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhugeshan_chizhen', name: '驰阵',
                description: '你可以将三张牌或最后一张手牌当作无次数限制的【杀】或【决斗】使用，然后你选择一项：1.下次仅能以另一种方式转化；2.下次仅能转化为另一种牌名。背水：此牌伤害+1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhugeshan_sidi', name: '死地',
                description: '你进入濒死状态时，你可以将手牌摸至体力上限并横置两名角色，若其中包含你，你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'zhugeshan_junsheng', name: '捐生',
                description: '限定技，出牌阶段，若你没有手牌，你可以对自己造成1点火焰伤害，然后获得所有本回合进入弃牌堆的牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhuji', name: '朱绩', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhuji_jiezhu', name: '竭逐',
                description: '每回合限一次，你可以将手牌弃置至最接近的唯一值（场上没有其他角色持有该手牌数），然后视为使用一张指定至多X名角色为目标且无距离限制的普通【杀】（X为你以此法弃置的牌数）。此【杀】结算完毕后，若此【杀】指定的目标数为X且对所有目标均造成过伤害，则你将手牌数摸至最接近的唯一值。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhuji_huanshi', name: '还施',
                description: '使命技，①你于每回合使用的第一张【杀】造成的伤害+1；②若你此时不为濒死阶段，你不能使用【酒】；③出牌阶段，你可以重铸【酒】。成功：当你造成或者受到伤害后，若本次造成或者受到的伤害值等于你的体力值，你获得技能“兼虑”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
        grantedSkills: [
            {
                id: 'zhuji_jianlv', name: '兼虑',
                description: '当你一次性弃置至少X张牌时（X为此技能已触发的次数+1），你可以对一名其他角色造成1点伤害。若其因此死亡，你选择一项：1.重置此技能的X；2.对一名其他角色造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'zuti', name: '祖逖', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zuti_jigu', name: '积谷',
                description: '锁定技，若你在出牌阶段没有使用【杀】，你跳过弃牌阶段，并且你之后每个出牌阶段的出杀次数+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'zuti_zhubing', name: '铸兵',
                description: '出牌阶段限一次，你可以将弃牌堆中的所有【杀】洗回牌堆，然后你摸牌直至摸到的牌不是【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 菜刀/强中（20 个）──

    {
        id: 'chengji', name: '成济', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chengji_tousui', name: '透髓',
                description: '你可以将若干张牌置于牌堆底，视为使用一张需要等量张【闪】才能抵消的【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chengji_chuming', name: '畜鸣',
                description: '锁定技，当你对其他角色造成伤害时，或受到其他角色造成的伤害时，若此伤害不为使用实体牌造成的伤害，则此伤害+1，否则当前回合结束时，其将造成伤害的牌当【借刀杀人】或【过河拆桥】对你使用。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'dianwei_mou', name: '谋典韦', maxHp: 5, startingHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'dianwei_mou_kuangzhan', name: '狂战',
                description: '出牌阶段限一次，你可以将手牌摸至体力上限并进行X次拼点（X为你以此法获得的牌数）。若你赢，则你视为对所有本回合拼点未赢的其他角色使用一张【杀】，否则此次与你拼点的角色视为对你使用一张【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'dianwei_mou_kangyong', name: '亢勇',
                description: '锁定技，回合开始时，你将体力值回复至体力上限，然后于此回合结束时失去等量点体力（至多失去至1点）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'fuwan_jie', name: '界伏完', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'fuwan_jie_moukui', name: '谋溃',
                description: '当你使用牌指定一名其他角色为目标后，你可以选择一项：1.摸一张牌，此牌结算后若未造成过伤害，你弃置一张牌；2.弃置其一张牌，此牌结算后若未造成过伤害，其摸一张牌；背水：若此牌未造成过伤害，你失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'gongsunzan_sp', name: 'SP公孙瓒', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'gongsunzan_sp_qiaomeng', name: '趫猛',
                description: '当你使用基本牌/黑色牌/伤害牌后，你可以摸一张牌并明置之，令你下次使用牌须满足剩余项，无剩余项则将一项改为“明置牌”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huangzhong_jie', name: '界黄忠', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huangzhong_liegong', name: '烈弓',
                description: '①你对你计算与其距离不大于【杀】的点数的其他角色使用此【杀】无距离限制；②当你使用【杀】指定一名角色为目标后，你可以执行符合条件的项：1.若你的手牌数不小于其，其不能使用【闪】响应此【杀】；2.若你的体力值不大于其，此【杀】对其造成的伤害+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huangzhong_xing', name: '星黄忠', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huangzhong_xing_shidi', name: '势敌',
                description: '锁定技，①你的回合内，你计算与其他角色的距离-1且你使用的黑色【杀】不能被响应；②你的回合外，其他角色计算与你的距离+1且你不能响应对你使用的红色【杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'huangzhong_xing_yishi', name: '义释',
                description: '当你对其他角色造成伤害时，若其装备区里有牌，你可以令此伤害-1，然后获得该角色装备区里的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'huangzhong_xing_qishe', name: '骑射',
                description: '①你可以将一张装备牌当作【酒】使用；②你的手牌上限和攻击范围+X（X为你装备区内的牌数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'huangzu', name: '黄祖', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huangzu_jinggong', name: '精弓',
                description: '你可以将装备牌当无距离限制的【杀】使用。此【杀】造成的伤害改为X（X为你计算与该角色的距离且至多为3）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'huangzu_xiaojun', name: '骁隽',
                description: '你使用牌指定唯一目标后，你可以弃置其一半数量的手牌（向下取整）。若其中有与你指定其为目标的牌花色相同的牌，你弃置一半数量的手牌（向下取整）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huangzu_shi', name: '势黄祖', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huangzu_shi_chizhang', name: '鸱张',
                description: '你使用伤害类卡牌无距离限制。当你使用手牌中除闪电外的伤害类卡牌指定目标后，你可以弃置若干张手牌，令其他角色不能使用或者打出与你以此法弃置牌颜色相同的牌响应此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'huangzu_shi_duanyang', name: '断鞅',
                description: '每回合限一次，当你不因使用失去手牌后，你可以将其中随机一张【杀】置于武将牌上，并于本阶段结束时使用之（无次数限制）；当你以此法使用【杀】造成伤害后，你可以重铸受伤角色区域里的至多两张牌，然后你摸四张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huoyi', name: '霍弋', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huoyi_jifeng', name: '继锋',
                description: '锁定技，当你需要使用你上两次使用的基本牌或普通锦囊牌中的唯一一张时，你将【杀】当之或将之当【无中生有】使用。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'lukai', name: '陆凯', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lukai_xuanzhu', name: '玄注',
                description: '转换技，每回合限一次，你可以将一张牌置于你的武将牌上。若如此做，阳：你视为使用任意一张基本牌；阴：你视为使用任意一张仅指定唯一目标的普通锦囊牌。若此次被置于武将牌上的牌不为装备牌，则你弃置一张牌，否则你移去所有“玄注”牌，摸等量的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lukai_jiane', name: '謇谔',
                description: '锁定技，①当你对其他角色使用的牌生效后，其本回合不能再抵消牌；②当你抵消牌后，你本回合不能再成为所有角色使用牌的目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'lvbu_jie', name: '界吕布', maxHp: 5, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'lvbu_wushuang', name: '无双',
                description: '锁定技，你使用【杀】时目标需打出两张【闪】才能抵消；你使用/成为【决斗】目标时，对方每次需打出两张【杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'lvbu_jie_liyu', name: '利驭',
                description: '当你使用【杀】对其他角色造成伤害后，你可以获得其区域里的一张牌，若你获得的牌不为装备牌，则其摸一张牌，否则视为你对其指定的另一名其他角色使用一张【决斗】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'lvbu_mou', name: '谋吕布', maxHp: 5, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'lvbu_mou_wushuang', name: '无双',
                description: '锁定技，①你使用的【杀】需两张【闪】才能抵消；与你进行【决斗】的角色每次需要打出两张【杀】。②每回合限一次，若对方没有使用或者打出【杀】或【闪】，则此【杀】或【决斗】对其造成的伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'lvbu_mou_liyu', name: '利驭',
                description: '当你使用【杀】对其他角色造成伤害后，你可以获得其区域里至多等同于伤害数张牌，若你获得的牌不包含装备牌，则其摸一张牌，否则视为你对其指定的另一名其他角色使用一张【决斗】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'lvbu_shen', name: '神吕布', maxHp: 5, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'shenlvbu_kuangbao', name: '狂暴',
                description: '锁定技，①游戏开始时，你获得2个“暴怒”标记；②当你造成或受到1点伤害后，你获得1个“暴怒”标记。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'lvbu_shen_wumou', name: '无谋',
                description: '锁定技，你的普通锦囊牌只能当作普通【杀】使用或者打出；你以此法使用的【杀】指定的目标数等同于转化前普通锦囊牌指定的目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'lvbu_shen_wuqian', name: '无前',
                description: '①出牌阶段，你可以移去2个“暴怒”标记令一名角色防具牌失效且你获得技能“无双”，直至你下次使用伤害类卡牌未造成伤害；②你使用【杀】的次数+X（X为当前被“无双”的角色数）；③结束阶段，若你的手牌中没有伤害类卡牌，你从牌堆或者弃牌堆中获得一张伤害类卡牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'lvbu_shen_shenfen', name: '神愤',
                description: '出牌阶段限一次，你可以移去6个“暴怒”标记，对所有其他角色各造成1点伤害，然后这些角色依次弃置装备区里的所有牌并依次弃置四张手牌，若如此做，你翻面。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
        grantedSkills: [
            // ☆ 衍生技：开局不拥有，由【无前】授予
            {
                id: 'lvbu_wushuang', name: '☆无双',
                description: '锁定技，你使用【杀】时目标需打出两张【闪】才能抵消；你使用/成为【决斗】目标时，对方每次需打出两张【杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'machao_mou', name: '谋马超', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'machao_mashu', name: '马术',
                description: '锁定技，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'machao_mou_tieqi', name: '铁骑',
                description: '当你使用【杀】指定一名角色为目标后，你可以令此【杀】不可响应并令该角色非锁定技于本回合内失效，然后你与其同时展示一张手牌，若你与其展示牌的颜色均为：红，你摸两张牌；黑，你获得其一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'machao_shan', name: '闪马超', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'machao_shan_zhuiming', name: '追命',
                description: '当你使用【杀】指定唯一目标后，你可以声明一种颜色并令目标弃置任意张牌，然后你展示目标一张牌，若此牌颜色与你声明的相同，则此【杀】不计入次数限制、不可被响应且伤害+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'machao_shan_yangju', name: '飏驹',
                description: '锁定技，摸牌阶段，你多摸X张牌（X为你与全场角色的最远距离）。本回合你每对其他角色使用一张牌，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'pangde_jie', name: '界庞德', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'pangde_mashu', name: '马术',
                description: '锁定技，你计算与其他角色的距离-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'pangde_jie_jianchu', name: '鞬出',
                description: '当你使用【杀】指定其他角色为目标后，你可以弃置该角色的一张牌，若此牌不为基本牌，则其不能使用【闪】响应此【杀】、你本回合使用【杀】的次数上限+1，否则其获得此【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunjian_shan', name: '闪孙坚', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunjian_shan_pingtao', name: '平讨',
                description: '出牌阶段限一次，你可以令一名其他角色选择一项：1.其交给你一张牌，然后你本回合使用的下一张【杀】可以多指定一个目标；2.你视为对其使用一张【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunjian_shan_juelie', name: '绝烈',
                description: '当你使用【杀】指定目标后，你可以弃置一至五张牌，令目标角色弃置等量的牌，比较两组牌的牌型：同花顺＞四条＞葫芦＞同花＞顺子＞三条＞两对＞一对＞高牌。若你的牌型较大，此【杀】伤害 +1；相同，你摸一张牌。若你因此【杀】杀死一名角色，你将手牌摸至体力上限。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xusheng', name: '徐盛', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'xusheng_pojun', name: '破军',
                description: '出牌阶段限一次，你可以将一名角色的至多X张牌置于你的武将牌上，称为“军”。此回合结束时，你交给该角色X张“军”，获得剩余的“军”（X为该角色的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhangxingcai', name: '张星彩', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'zhangxingcai_shenxian', name: '甚贤',
                description: '锁定技，有角色的基本牌因弃置进入弃牌堆后，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'zhangxingcai_qiangwu', name: '枪舞',
                description: '出牌阶段限一次，你可弃置手牌或牌堆顶的一张牌，然后直到此阶段结束：1.你使用点数小于等于弃置牌的【杀】无距离限制且不可被响应；2.你使用点数大于等于弃置牌的【杀】不计入次数限制。乘势：此【杀】伤害+1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhoucang_jie', name: '界周仓', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [{
            id: 'zhoucang_jie_zhongyong', name: '忠勇',
            description: '当你使用的【杀】或红色伤害牌结算完成后，你可将此牌和抵消此牌的牌，交给一名角色（需本回合未因此获得牌）。若交给的牌颜色相同，其可使用一张无距离限制且伤害+1的【杀】。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
        }],
    },

    {
        id: 'zhujun_shan', name: '闪朱儁', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhujun_shan_fendi', name: '分敌',
                description: '当你使用【杀】指定唯一目标后，你可以展示该角色的至多X张手牌（X为你的体力上限）。若如此做，直到此【杀】结算结束，其只能使用或打出这些牌，当此【杀】对其造成伤害后，你获得其手牌或弃牌堆中的这些牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhujun_shan_jujiang', name: '拒降',
                description: '每回合限一次，当你于摸牌阶段外获得牌后，你可以弃置之，你每以此法弃置一张牌，当前回合角色本回合使用【杀】的次数便+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    // ── 菜刀/连杀（1 个）──

    {
        id: 'guanping_sp', name: 'SP关平', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'guanping_sp_yiji', name: '义继',
                description: '你可以将一张红色牌当【杀】使用或打出。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'guanping_sp_longyin', name: '龙吟',
                description: '当一名角色使用或打出【杀】时，你可以弃置一张牌令此【杀】不计入次数限制。若此【杀】为红色，你于回合结束时摸一张牌；若你弃置的牌与此【杀】颜色相同，其于回合结束时摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 直伤/技能直伤（36 个）──

    {
        id: 'baoxin', name: '鲍信', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'baoxin_taotao', name: '募讨',
                description: '出牌阶段限一次，你可以选择一名角色，令其将手牌中所有的【杀】置于其武将牌上，然后其依次将这些【杀】随机交给由其下家开始的每一名角色，然后其对最后一名角色造成X点伤害（X为最后一名角色手牌中【杀】的数量且至多为2）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'baoxin_yimou', name: '毅谋',
                description: '当一名角色受到伤害后，若你与其距离1以内，你可以选择一项令其执行之：1.从牌堆中获得一张【杀】；2.将一张手牌交给另一名角色，然后摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'caifuren_jie', name: '界蔡夫人', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'caifuren_jie_qieting', name: '窃听',
                description: '其他角色的回合结束时，若其本回合没有对其他角色造成过伤害，你可以选择一项（若其本回合没有对其他角色使用过牌，则改为至多两项）：1.将其装备区里的一张牌置入你的装备区；2.摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'caifuren_xianzhou', name: '献州',
                description: '限定技，出牌阶段，你可以将装备区里的所有牌交给一名其他角色，然后该角色选择一项：1.令你回复X点体力；2.对其攻击范围内的至多X名角色各造成1点伤害（X为你交给其的牌数）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'guanyinping', name: '关银屏', maxHp: 4, startingHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'guanyinping_xuehen', name: '雪恨',
                description: '当你每回合首次造成或受到伤害后，你可以展示至多X张手牌（X为你已损失的体力值），这些牌只能当不计入次数限制的【杀】使用或打出，直到你使用这些牌造成伤害。（修改后：使用以此法转化的【杀】结算结束后摸一张牌）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'guanyinping_huxiao', name: '虎啸',
                description: '出牌阶段限一次，你可以对一名体力值大于等于你的角色造成1点火焰伤害，然后你本回合使用牌无距离限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'guanyinping_wuji', name: '武继',
                description: '限定技，出牌阶段，你可以修改“雪恨”直到本阶段结束。若你因“雪恨”获得大于等于两张牌，你改为永久修改“雪恨”。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'hejin', name: '何进', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'hejin_zhaobing', name: '诏兵',
                description: '结束阶段，你可以弃置全部手牌，令至多X名其他角色依次选择一项（X为你以此法弃置的牌数）：1.展示并交给你一张【杀】；2.失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'hejin_zhuhuan', name: '诛宦',
                description: '准备阶段，你可以展示所有手牌并弃置其中所有的【杀】，然后令一名其他角色选择一项（X为你以此法弃置【杀】的数量）：1.受到1点伤害，然后弃置X张牌；2.令你回复1点体力，然后你摸X张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'hejin_yanhuo', name: '延祸',
                description: '锁定技，当你死亡时，你令场上获得“延祸无穷”光环效果（本局游戏内，使用【杀】对目标角色造成伤害时，此伤害+1）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'hetaihou', name: '何太后', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'hetaihou_zhendu', name: '鸩毒',
                description: '一名角色的出牌阶段开始时，你可以弃置一张手牌，依次执行以下所有项：1.令该角色视为使用一张【酒】；2.若该角色不为你，你对其造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'hetaihou_qiluan', name: '戚乱',
                description: '一名角色的回合结束时，你可以摸X张牌（X为你本回合杀死的角色数的两倍加本回合死亡的角色数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'huangfusong', name: '皇甫嵩', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huangfusong_yanjing', name: '焰靖',
                description: '准备阶段，你可以指定一名其他角色，对其造成1点火焰伤害，然后跳过本回合下X个阶段，跳过其下回合第X个阶段（X为其体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'huangfusong_fenyue', name: '奋钺',
                description: '转换技，每回合结束时，若本回合你受到过伤害，或有角色受到过属性伤害，你可以：阳：摸两张牌；阴：使用一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'huangzhong_shan', name: '闪黄忠', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huangzhong_shan_cuifeng', name: '摧锋',
                description: '限定技，出牌阶段，你可以视为使用一张唯一目标的伤害牌（无距离次数限制）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'huangzhong_shan_dennan', name: '登难',
                description: '限定技，出牌阶段，你可以视为使用一张非伤害类普通锦囊牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'huangzhong_shan_xianguo', name: '献馘',
                description: '锁定技，回合结束时，若你未造成伤害或造成的伤害值大于1，你重置“摧锋”；你发动“登难”指定过的目标若均受到过伤害，你重置“登难”。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'jiaxu_jie', name: '界贾诩', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'jiaxu_jie_wansha', name: '完杀',
                description: '锁定技，你的回合内，当一名角色进入濒死状态时，你令除你和其以外的角色不能对其使用【桃】且所有非锁定技失效直到此次濒死结算结束。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'jiaxu_jie_luanwu', name: '乱武',
                description: '限定技，出牌阶段，你可以令所有其他角色依次选择一项：1.对其攻击范围内距离最近的另一名角色使用一张【杀】；2.失去1点体力。所有结算结束后，你可以视为使用一张无距离限制的【杀】。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'jiaxu_jie_weimu', name: '帷幕',
                description: '锁定技，①你不能成为黑色锦囊牌的目标；②当你于回合内受到伤害时，防止此伤害并摸伤害值的两倍数量的牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'jiaxu_sp', name: 'SP贾诩', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'jiaxu_sp_wansha', name: '完杀',
                description: '锁定技，你的回合内，除濒死角色外，所有其他角色的红色基本牌均视为【杀】，且使用时你摸两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'jiaxu_sp_weimu', name: '帷幕',
                description: '你可以将一张黑色非锦囊牌当【借刀杀人】使用。黑色锦囊牌对你无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'jiaxu_luanwu', name: '乱武',
                description: '限定技，出牌阶段，你可令所有其他角色依次选择：对距离最近的另一名角色使用一张【杀】，或失去1点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'lijue_guosi', name: '李傕郭汜', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'lijue_guosi_xiongsuan', name: '凶算',
                description: '限定技，准备阶段，你可以摸三张牌并可以使用一张【杀】，然后你对一名角色造成1点伤害并重置其一个限定技。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'liru', name: '界李儒', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liru_juece', name: '绝策',
                description: '结束阶段，你可以对一名本回合失去过牌的其他角色造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'liru_mieji', name: '灭计',
                description: '出牌阶段限一次，你可以将一张黑色锦囊牌置于牌堆顶并选择一名有牌的其他角色，然后你令其选择一项：1.交给你一张锦囊牌（没有锦囊牌不可选择此项）；2.依次弃置两张非锦囊牌（没有非锦囊牌不可选择此项；不足则只需弃置一张）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'liru_fencheng', name: '焚城',
                description: '限定技，出牌阶段，你可以令所有其他角色依次选择一项：1.弃置至少X张牌（X为上一名此技能的目标因此弃置的牌数+1）；2.受到2点火焰伤害。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'luxun', name: '陆逊', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luxun_lianying', name: '连营',
                description: '你可以将手牌数调整至1，视为使用【火攻】或【无懈可击】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'masu_jie', name: '界马谡', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'masu_sanyao', name: '散谣',
                description: '出牌阶段限一次，你可以弃置若干张牌，对等量名除你以外全场体力值最大的角色各造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'masu_zhiman', name: '制蛮',
                description: '当你对其他角色造成伤害时，你可以防止此伤害，然后获得其区域里的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'mifang', name: '糜芳', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'mifang_huoe', name: '火厄',
                description: '结束阶段，你可视为对至多四名其他角色使用一张【火攻】，若能造成伤害，须造成伤害并取消剩余目标（否则当前目标观看你的手牌）。最后你分配因此展示的牌，点数之和小于13则失去1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'mifang_tanduo', name: '贪惰',
                description: '锁定技，你需要弃牌的弃牌阶段改为摸牌阶段。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'pangtong_shen', name: '神庞统', maxHp: 1, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'pangtong_shen_luansuo', name: '鸾锁',
                description: '锁定技，回合开始时，本回合所有角色：1.不能弃置手牌；2.手牌视为【铁索连环】直到与之花色相同的牌进入弃牌堆。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'pangtong_shen_fengliao', name: '凤燎',
                description: '锁定技，转换技，当你使用牌指定一名角色为唯一目标后，阳：你令其摸一张牌；阴：你对其造成1点火焰伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'pangtong_shen_kunyu', name: '鹍浴',
                description: '锁定技，①你的体力上限始终为1；②当你濒死求桃结束后，若你未脱离濒死状态，你随机将牌堆或弃牌堆中一张火属性伤害牌永久移出游戏，将体力值调整至1点。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'quyi', name: '麹义', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'quyi_fuqi', name: '伏骑',
                description: '锁定技，当你使用【杀】或普通锦囊牌指定目标后，与你距离为1的其他角色不能响应此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'quyi_jiaozi', name: '骄恣',
                description: '锁定技，当你造成或受到伤害时，若你的手牌数为全场唯一最多，此伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'sunchen', name: '孙綝', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunchen_zigu', name: '自固',
                description: '出牌阶段限一次，你可以弃置一张牌，选择自己或一名装备区里有牌的其他角色，你获得其装备区里的一张牌。若你手牌中没有此次以此法获得的其他角色的装备牌，你摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunchen_zuowei', name: '作威',
                description: '当你于回合内使用牌时，若你的手牌数：大于X，你可以令此牌不能被响应；等于X，你可以对一名其他角色造成1点伤害；小于X，你可以摸两张牌且本回合不能再发动此项效果（X为你装备区里的牌数，至少为1）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunchen_shi', name: '势孙綝', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunchen_shi_nigu', name: '逆固',
                description: '出牌阶段限一次，你可以弃置若干张花色不同的牌，令攻击范围内的所有角色同时选择是否交给你一张牌，然后你本回合下X次造成的伤害+1（X为以此法选择不交给你牌的角色数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunchen_shi_lulian', name: '戮连',
                description: '锁定技，当你使用手牌中某种类别的最后一张牌结算完成后，若其中有目标角色：【体力值小于等于你】令此牌指定的所有目标角色进入连环状态；【装备区牌数小于等于你】你摸一张牌。乘势：对一名不为体力值最小的角色造成1点火焰伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunjun', name: '孙峻', maxHp: 5, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunjun_beizhu', name: '备诛',
                description: '每回合结束时，若你本回合此前满足以下至少一项，你可执行与这些项相邻的一项，然后你令一名角色执行剩余的另一项：1.至少受到 1 点伤害；2.至少弃置 2 张牌；3.至少摸 3 张牌。你的回合开始时，你可以交换两个相邻的选项且选项里的数字改为此项序号数。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'wangguan', name: '王瓘', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangguan_miaoyan', name: '谬焰',
                description: '转换技，你可以将一张黑色牌当【火攻】使用，阳：若此牌造成了伤害，你获得本阶段展示过的所有手牌；阴：若此牌没有造成伤害，本轮此技能失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wangguan_shilu', name: '失路',
                description: '锁定技，当你受到伤害后，你摸体力值数张牌，然后展示你攻击范围内的一名其他角色的一张手牌并令此牌视为【杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'wangmingshan_zu', name: '族王明山', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangmingshan_zu_dianque', name: '弹雀',
                description: '①当你使用一张牌后，记录其点数。②每回合限一次，当你使用一张牌后，若一名角色的手牌数或体力值恰好等于该牌点数和已记录点数的差值，你可以对其造成一点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wangmingshan_zu_shengmo', name: '剩墨',
                description: '每轮限一次，你于出牌阶段内的任意空闲时点，或需要使用基本牌时，可以获得本回合弃牌堆中的一张牌（不能是以此法选择过的点数）。若此牌点数在弃牌堆中的所有牌中不为最大或最小，你视为使用一张未以此法使用过的基本牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangmingshan_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'wenyang', name: '文鸯', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wenyang_quedi', name: '却敌',
                description: '每回合限一次，当你使用【杀】或【决斗】指定一名角色为唯一目标后，你可以选择一项：1.获得该角色的一张手牌；2.弃置一张基本牌，令此牌造成的伤害+1；背水：你减1点体力上限。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wenyang_qiujue', name: '仇决',
                description: '锁定技，当你杀死其他角色后，你加1点体力上限并摸两张牌，然后你本回合发动“却敌”的次数上限+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_KILLED,
            },
            {
                id: 'wenyang_zhuifeng', name: '椎锋',
                description: '出牌阶段限一次，你可以失去1点体力，视为使用一张【决斗】。然后若你因此受到伤害，你防止此伤害且此技能视为未发动过。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xuncai_zu', name: '族荀采', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'xuncai_zu_lieshi', name: '烈誓',
                description: '出牌阶段，你可以选择一项：1.废除判定区并受到1点火焰伤害；2.弃置所有【闪】；3.弃置所有【杀】。然后令一名其他角色选择其他两项中的一项。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xuncai_zu_dianzhan', name: '点盏',
                description: '锁定技，当你每轮第一次使用一种花色的牌后，你依次执行以下所有项：1.横置此牌的唯一目标；2.重铸此花色的所有手牌。若你均执行，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xuncai_zu_huanyin', name: '还阴',
                description: '锁定技，当你进入濒死状态时，你将手牌摸至四张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'xuncai_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xunyu_sp', name: 'SP荀彧', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'xunyu_sp_huice', name: '迴策',
                description: '出牌阶段限一次，你可以依次与两名不同的角色拼点，然后每次赢的角色各对另一次拼点中没赢的角色造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xunyu_sp_yihe', name: '异合',
                description: '锁定技，回合内各限一次，当一名角色受到伤害时，若其与来源的体力值和手牌数大小关系：不同，此伤害+1；相同，双方各摸两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'xunyu_sp_jizhi', name: '赍志',
                description: '锁定技，其他角色不能对你使用【桃】；当你每回合首次进入濒死状态时，你回复1点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'yuejin_jie', name: '界乐进', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'yuejin_jie_xiaoguo', name: '骁果',
            description: '①其他角色的开始阶段，你可以弃置一张牌，令该角色选择一项：1.弃置一张装备牌；2.受到你对其造成的1点伤害。②一名角色的结束阶段，若本回合有装备牌进入弃牌堆，你摸一张牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
        }],
    },

    {
        id: 'yufan_jie', name: '界虞翻', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'yufan_jie_zongxuan', name: '纵玄',
                description: '当你距离1以内角色的牌每回合第一次因弃置而置入弃牌堆时，你可以将其中若干张牌置于牌堆顶。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'yufan_jie_zhiyan', name: '直言',
                description: '你距离1以内角色的结束阶段，你可以令一名角色摸一张牌并展示之，若此牌为装备牌，则其使用此牌并回复1点体力，否则若其体力值不等于你，其失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zerong', name: '笮融', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zerong_cansi', name: '残肆',
                description: '锁定技，准备阶段，你回复 1 点体力，然后你令一名其他角色回复 1 点体力并视为对其依次使用【杀】、【决斗】与【火攻】（其每因这些牌受到 1 点伤害，你便摸两张牌）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zerong_fozong', name: '佛宗',
                description: '锁定技，出牌阶段开始时，若你的手牌数大于 7，你将 X 张手牌置于你的武将牌上（X 为你的手牌数减 7），然后若武将牌上的牌数不小于 7，所有其他角色选择一项：1.获得其中一张牌并令你回复 1 点体力；2.令你失去 1 点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_ACTION_START,
            },
        ],
    },

    {
        id: 'zhanghua', name: '张华', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhanghua_bihun', name: '弼昏',
                description: '锁定技，当你使用牌指定其他角色为目标时，若你的手牌数大于手牌上限，你取消之，然后若其为此牌的唯一目标，其获得之。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhanghua_jianhe', name: '剑合',
                description: '出牌阶段每名角色限一次，你可以重铸至少两张同名牌或装备牌，令一名角色选择一项：1.重铸等量张此类别的牌；2.受到你造成的1点雷电伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhanghua_chuanwu', name: '穿屋',
                description: '锁定技，当你造成或受到伤害后，你失去武将牌上前X个技能直到回合结束（X为你的攻击范围）并摸本次失去的技能数张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'zhangjiao_jie', name: '界张角', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangjiao_jie_leiji', name: '雷击',
                description: '①当你使用或打出【闪】时，或使用【闪电】时，你可以进行一次判定；②当你的判定牌生效后，若此牌为黑色，你可以选择一名角色，然后若此牌的花色为：♠，你对其造成2点雷电伤害；♣，你回复1点体力并对其造成1点雷电伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'zhangjiao_jie_guidao', name: '鬼道',
                description: '当一名角色的判定牌生效前，你可以打出一张黑色牌替换之，然后若你打出的牌为♠2~9，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'zhangjiao_jie_huangtian', name: '黄天',
                description: '主公技，其他群势力角色的出牌阶段限一次，该角色可以交给你一张【闪】或【闪电】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD, commanderOnly: true,
            },
        ],
    },

    {
        id: 'zhangliang', name: '张梁', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangliang_jijun', name: '集军',
                description: '当你使用牌指定自己为目标后，你可以进行一次判定，然后你获得判定牌或将判定牌置于你的武将牌上，称为“方”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhangliang_fangtong', name: '方统',
                description: '结束阶段，你可以将一张手牌置入“方”中，然后你可以移去若干张“方”，对一名其他角色造成1点雷电伤害（若移去的“方”的点数之和等于36，改为造成3点雷电伤害）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhangxiu', name: '张绣', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangxiu_xiongluan', name: '雄乱',
                description: '限定技，出牌阶段，你可以废除你的判定区和装备区并选择一名其他角色，然后本回合：你对其使用牌无距离和次数限制、其不能使用或打出手牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangxiu_congjian', name: '从谏',
                description: '当你成为目标数大于1的普通锦囊牌的目标时，你可以交给一名其他目标角色一张牌。若你给出的牌为装备牌，则你摸两张牌，否则你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'zhaoyun_sp', name: 'SP赵云', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhaoyun_longdan', name: '龙胆',
                description: '你可将【杀】当【闪】使用或打出，也可将【闪】当【杀】使用或打出。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhaoyun_sp_chongzhen', name: '冲阵',
                description: '当你发动“龙胆”使用或打出一张手牌时，你可以获得对方的一张手牌或对对方造成1点伤害。若其因此失去了最后一张手牌或进入了濒死状态，你摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhouyu_shan', name: '闪周瑜', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhouyu_shan_jiehuo', name: '劫火',
                description: '使命技，回合开始时，你可以令场上下次出现的伤害改为3点火焰伤害。失败：若造成此伤害的角色不为你；你减1点体力上限。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhouyu_shan_xianger', name: '香饵',
                description: '使命技，出牌阶段限一次，你可以令一名角色于其下个结束阶段回复2点体力，期间其不能使用点数大于6的牌。失败：期间其受到的伤害值小于2；你减1点体力上限。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhouyu_shan_mieguo', name: '灭虢',
                description: '使命技，额定回合结束后，你可以获得一名其他角色至多三张牌并令其指定等量角色，然后你执行一个不能对其指定角色使用牌的额外回合：失败：此回合你未使用过牌；你减1点体力上限。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhugeke_jie', name: '界诸葛恪', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhugeke_jie_aocai', name: '傲才',
                description: '你的回合外，每当你需要使用或打出一张基本牌时，你可以观看牌堆顶的两张牌（若你没有手牌，则改为四张牌），然后使用或打出其中一张。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhugeke_jie_duwu', name: '黩武',
                description: '出牌阶段，你可以选择你攻击范围内的一名其他角色并弃置X张牌（X为该角色的体力值），然后对其造成1点伤害。若其因受到此伤害而进入濒死状态，则当此濒死结算结束后，若其存活，你失去1点体力，此技能于此回合内无效。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhujun', name: '朱儁', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [{
            id: 'zhujun_cuipo', name: '摧破',
            description: '锁定技，当你于一回合内使用第X张牌时（X为此牌牌名字数），若此牌为伤害牌，则此牌造成的伤害+X，否则你摸X张牌。',
            type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
        }],
    },

    {
        id: 'zhurong_mou', name: '谋祝融', maxHp: 4, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'zhurong_mou_renche', name: '刃掣',
                description: '出牌阶段限X次，你可弃置X张牌并令至多X名其他角色各弃置一张牌（X为本回合弃牌堆中【杀】的数量且至少为1）。每有角色因此弃置牌不为【杀】，你便摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhurong_mou_yalian', name: '牙镰',
                description: '每阶段结束时，若你此阶段失去过【杀】（不因使用），你可以视为对任意名手牌数小于等于X的角色使用一张火【杀】（X为本回合弃牌堆中【杀】的数量且至少为1）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 直伤/群体锦囊（4 个）──

    {
        id: 'menghuo_sp', name: 'SP孟获', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'menghuo_sp_manwang', name: '蛮王',
                description: '出牌阶段，你可以弃置若干张牌并依次执行等量项：1.获得技能“叛侵”；2.摸一张牌；3.回复1点体力；4.摸两张牌并失去技能“叛侵”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
        // 衍生技：蛮王第1项获得、第4项失去，开局不拥有
        grantedSkills: [
            {
                id: 'menghuo_sp_panqin', name: '叛侵',
                description: '出牌阶段结束时，或弃牌阶段结束时，你可以将你本阶段弃置的牌当【南蛮入侵】使用，若这些牌数不大于此牌目标数，你执行并移除“蛮王”的最后一项。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'tianchou', name: '田畴', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'tianchou_shandao', name: '善刀',
                description: '出牌阶段限一次，你可以将任意名角色的各一张牌置于牌堆顶，视为对这些角色使用一张【五谷丰登】，然后视为对除这些角色外的其他角色使用一张【万箭齐发】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'yuanshao_jie', name: '界袁绍', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yuanshao_jie_luanji', name: '乱击',
                description: '①出牌阶段，你可以将两张花色相同的手牌当一张【万箭齐发】使用；②你使用【万箭齐发】时，可以少选择一个目标。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'yuanshao_jie_xueyi', name: '血裔',
                description: '主公技，锁定技，每有一个其他群势力角色，你的手牌上限便+2。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS, commanderOnly: true,
            },
        ],
    },

    {
        id: 'zhurong_jie', name: '界祝融', maxHp: 4, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'zhurong_juxiang', name: '巨象',
                description: '锁定技，①【南蛮入侵】对你无效；②当其他角色使用的【南蛮入侵】结算结束后置入弃牌堆时，你获得之。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhurong_lierend', name: '烈刃',
                description: '当你使用【杀】指定目标后，你可以与目标角色拼点，若你赢，你获得其一张牌；若你没赢，你与其交换拼点的牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhurong_changbiao', name: '长标',
                description: '出牌阶段限一次，你可以将若干张手牌当一张无距离限制的【杀】使用。若此【杀】对目标角色造成过伤害，你于本阶段结束时摸等量的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 直伤/决斗（11 个）──

    {
        id: 'chentai', name: '陈泰', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chentai_jiuxian', name: '救陷',
                description: '出牌阶段限一次，你可以重铸一半的手牌（向上取整），视为使用一张【决斗】（此牌对目标角色造成伤害后，你可以令其攻击范围内的一名其他角色回复1点体力）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'chentai_chenyong', name: '沉勇',
                description: '结束阶段，你可以摸X张牌（X为你本回合使用过牌的类别数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'diaochan_jie', name: '界貂蝉', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'diaochan_jie_qiaoji', name: '巧计',
                description: '锁定技，游戏开始时，你从以下两个技能中选择一个获得：离间、离魂。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'diaochan_jie_biyue', name: '闭月',
                description: '结束阶段，若你有手牌，则你可以摸一张牌，否则你可以摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        grantedSkills: [
            {
                id: 'diaochan_jie_lihun', name: '离魂',
                description: '出牌阶段限一次，你可以弃置一张牌并翻面，然后获得一名男性角色的所有手牌。若如此做，该阶段结束时，你交给其X张牌（X为其体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'huaxiong_jie', name: '界华雄', maxHp: 6, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huaxiong_yaowu', name: '耀武',
                description: '锁定技，当你受到牌造成的伤害时，若此牌为红色，则伤害来源摸一张牌，否则你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'huaxiong_shizhan', name: '势斩',
                description: '出牌阶段限两次，你可以令一名其他角色视为对你使用一张【决斗】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'liubei_sp', name: 'SP刘备', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liubei_sp_chengbian', name: '乘变',
                description: '准备阶段和结束阶段，你可以摸一张牌并与一名角色延时拼点，然后视为对其使用一张【决斗】。此【决斗】结算过程中，双方各限X次（X为各自手牌数的一半，向下取整）可以将一张手牌当【杀】打出。结算后公开结果，拼点赢的角色将手牌摸至体力上限。你的拼点牌点数+X（X为当前游戏轮数且至多为4）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'liuchen', name: '界刘谌', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [{
            id: 'liuchen_zhanjue', name: '战绝',
            description: '出牌阶段，你可以将所有手牌当【决斗】使用，然后你和因此受伤的角色各摸一张牌。若你本阶段以此法摸过至少三张牌，本阶段此技能失效。',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
        }, {
            id: 'liuchen_qinwang', name: '勤王',
            description: '主公技，当你需要使用或打出【杀】时，你可以令所有其他蜀势力角色依次选择是否打出一张【杀】，若有角色打出【杀】，视为你使用或打出此【杀】，然后打出【杀】的其他角色摸一张牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD, commanderOnly: true,
        }],
    },

    {
        id: 'liyixiejing', name: '李异谢旌', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'liyixiejing_douzhen', name: '斗阵',
                description: '转换技，锁定技，你的回合内，阳：你的黑色基本牌只能当【决斗】使用，且使用时获得目标一张牌；阴：你的红色基本牌只能当【杀】使用或打出，且使用时无次数限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'wangyue', name: '王越', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wangyue_shifeng', name: '试锋',
                description: '每回合每项限一次：1.当其他角色使用目标包含你的伤害牌结算结束后，你可以视为对其使用一张【决斗】；2.当其他角色使用【决斗】指定目标后，若目标不包含你，你可以获得此牌并将目标改为你。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wangyue_jiandao', name: '剑道',
                description: '锁定技，①你的伤害类锦囊牌均视为【决斗】；②当你使用的【决斗】或目标包含你的伤害牌结算结束后，你随机获得一张伤害牌（此牌使用时无次数限制）；③当你因【决斗】造成伤害后，你使用下一张【杀】指定目标后，目标角色选择一项：弃置一张基本牌，或不能响应此【杀】；④当你偶数次造成伤害后，你本局游戏【杀】造成的伤害+1，然后将手牌中一张非伤害牌置入弃牌堆并随机获得一张伤害牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xiahourong', name: '夏侯荣', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xiahourong_fenjian', name: '奋剑',
                description: '每回合各限一次，当你需要对其他角色使用【决斗】或【桃】时，你可以令你受到的伤害+1直到本回合结束，然后你视为使用之。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'yanfuren_sp', name: 'SP严夫人', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'yanfuren_sp_channi', name: '谗逆',
                description: '出牌阶段限一次，你可以交给一名其他角色若干张手牌，然后该角色可以将至多等量张手牌当一张【决斗】使用。当其因此【决斗】：造成伤害后，其摸X张牌（X为其转化此【决斗】的牌数）；受到伤害后，你弃置所有手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'yanfuren_sp_nifu', name: '匿伏',
                description: '锁定技，一名角色的结束阶段，你将手牌摸至或弃置至三张。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'yanliang_xing', name: '星颜良', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yanliang_xing_xiaojue', name: '骁决',
                description: '出牌阶段限两次，你可视为使用一张【决斗】。你使用【决斗】指定唯一目标后，你可重铸若干张牌，然后你重铸此牌目标等量张牌，且令你与其本回合只能使用或打出因此重铸获得的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'yanliang_xing_cuxia', name: '促狭',
                description: '锁定技，体力值大于你或本轮对你造成过伤害的其他角色对你使用牌时，你令其随机弃置一张手牌（若其两个条件均满足，则你摸一张牌）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'yanliangwenchou_jie', name: '界颜良文丑', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [{
            id: 'yanliang_shuangxiong', name: '双雄',
            description: '①摸牌阶段结束时，你可以弃置一张牌，若如此做，本回合你可以将任意一张与以此法弃置的牌颜色不同的牌当【决斗】使用；②结束阶段，你获得本回合对你造成伤害的牌。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
        }],
    },

    // ── 直伤/属性传导（3 个）──

    {
        id: 'caimao', name: '蔡瑁', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'caimao_zuolian', name: '佐练',
                description: '出牌阶段限一次，你可以令至多体力值数名有手牌的角色各随机展示一张手牌，然后你可以用牌堆或弃牌堆中的火【杀】随机交换这些牌（若牌堆或弃牌堆中没有火【杀】，则改为用雷【杀】随机交换）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caimao_jingzhou', name: '精舟',
                description: '当你受到伤害时，你可以选择至多体力值数名角色，若这些角色已横置，则其重置，否则其横置。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'cenhun', name: '岑昏', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'cenhun_jishe', name: '极奢',
                description: '①出牌阶段，若你的手牌上限大于0，你可以摸一张牌，令你本回合的手牌上限-1；②结束阶段，若你没有手牌，你可以横置至多X名角色（X为你的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'cenhun_lianhuo', name: '链祸',
                description: '锁定技，当你受到火焰伤害时，若你处于“连环状态”且是传导伤害的起点，此伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'pangtong_jie', name: '界庞统', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'pangtong_jie_lianhuan', name: '连环',
                description: '你可以将一张手牌当【铁索连环】使用或重铸。每回合限一次，一名角色首次对连环状态的目标使用牌时，你可以为此牌增加任意名处于连环状态的目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'pangtong_jie_niepan', name: '涅槃',
                description: '限定技，出牌阶段或你处于濒死状态时，你可以弃置你区域里所有的牌，摸三张牌，将体力值回复至3点，复原武将牌，并获得技能“覆火”。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
        grantedSkills: [
            {
                id: 'pangtong_jie_fuhuo', name: '覆火',
                description: '①当你造成或受到火焰伤害后，你摸一张牌；②你造成伤害时，可以改为造成等量的火焰伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    // ── 直伤/循环直伤（1 个）──

    {
        id: 'wangjun_shan', name: '闪王濬', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wangjun_shan_chengliu', name: '乘流',
                description: '准备阶段，你可以对一名装备区内牌数小于你的角色造成1点伤害或视为对其使用火【杀】，然后你可以弃置装备区内的一张牌，对一名本回合未以此法选择过的角色重复此流程。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'wangjun_shan_jianlou', name: '舰楼',
                description: '当你使用装备牌时，你可以摸一张牌。每回合每个副类别限一次，当一张装备牌进入弃牌堆时，你可以获得之，若不为本回合第一次，你弃置一张牌，然后若此牌对应的装备栏中没有牌，你使用之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 控制/限制出牌（13 个）──

    {
        id: 'caopi_jie', name: '界曹丕', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caopi_jie_xingshang', name: '行殇',
                description: '当其他角色死亡时，你可以选择一项：1.获得其所有牌；2.回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_KILLED,
            },
            {
                id: 'caopi_jie_fangzhu', name: '放逐',
                description: '当你受到伤害后，你可以令一名其他角色选择一项：1.摸X张牌并翻面；2.弃置X张牌并失去1点体力。（X为你已损失的体力值）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caopi_jie_jucai', name: '举才',
                description: '主公技，其他魏势力角色跳过阶段或回合时，可以令你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS, commanderOnly: true,
            },
        ],
    },

    {
        id: 'caozhen', name: '曹真', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caozhen_zhendi', name: '镇敌',
                description: '出牌阶段开始时或当你受到伤害后，你可以令一名角色摸一张牌，然后其不能使用和打出牌直到本回合结束或其的体力值改变。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'caozhen_mingfa', name: '明伐',
                description: '出牌阶段，你可以对一名体力值大于1的角色造成1点伤害，然后此技能失效直到其死亡或回复体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'fuhuanghou_jie', name: '界伏皇后', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'fuhuanghou_zhuikong', name: '惴恐',
                description: '其他角色的回合开始时，若你已受伤，你可以与其拼点。若你赢，则其本回合使用牌只能指定自己为目标；否则你获得其拼点的牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'fuhuanghou_xuanqiu', name: '求援',
                description: '当你成为其他角色使用伤害牌的目标时，你可以选择另一名其他角色（若此牌为锦囊牌，则改为另一名不为目标的其他角色），除非其交给你一张与此牌类别相同且牌名不同的牌，否则其也成为此牌的目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'luxun_mou', name: '谋陆逊', maxHp: 3, startingHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luxun_mou_junmou', name: '隽谋',
                description: '转换技，当一张目标包含你的牌结算结束后，你可以选择一张手牌：阳：此牌视为无距离与次数限制的火【杀】并选择一项：1.摸一张牌；2.摸两张牌，本阶段此技能失效；阴：手牌中此颜色的牌不计入手牌上限，然后横置至多两名角色，若横置两名角色，本阶段此技能失效',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'luxun_mou_zhanyan', name: '绽炎',
                description: '限定技，出牌阶段，你可回复所有体力并横置所有对你造成过伤害的角色，然后选择任意名已横置的其他角色，所选角色同时展示一张手牌，然后你可以弃置若干张与展示牌有相同花色的牌并对展示此花色的角色各造成1点火焰伤害，若所选角色均受到伤害则重复此流程。当你于此技能结算期间失去牌时，摸等量张牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'luxun_shan', name: '闪陆逊', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luxun_shan_yujin', name: '诱进',
                description: '出牌阶段开始时，你可以与一名其他角色拼点，双方本回合不能使用或打出点数小于各自拼点牌的手牌，赢的角色视为对没赢的角色使用一张【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'luxun_shan_dailao', name: '待劳',
                description: '出牌阶段，若你没有可以使用的手牌，你可以展示所有手牌并摸两张牌，然后结束此回合。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'luxun_shan_zhubei', name: '逐北',
                description: '锁定技，你对本回合受到过伤害或失去过最后手牌的角色造成的伤害+1，且你对其使用牌无次数限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'manchong_jie', name: '界满宠', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'manchong_junxing', name: '峻刑',
                description: '出牌阶段限一次，你可以弃置若干张手牌，令一名其他角色选择一项：1.弃置等量张牌，失去1点体力；2.翻面，摸等量的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'manchong_yuce', name: '御策',
                description: '当你受到伤害后，你可以展示一张手牌，令伤害来源选择一项：1.弃置一张与你展示的牌类别不同的手牌；2.令你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'qiaozhou', name: '谯周', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'qiaozhou_zhiming', name: '知命',
                description: '准备阶段，或弃牌阶段结束时，你摸一张牌，然后你可以将一张牌置于牌堆顶。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'qiaozhou_xingbu', name: '星卜',
                description: '结束阶段，你可以亮出牌堆顶的三张  ，然后你可以选择一名其他角色，令其根据本次亮出的红色牌数执行对应的效果：为3，其摸牌阶段多摸两张牌、出牌阶段使用【杀】的次数上限+1；为2，其出牌阶段使用【杀】的次数上限-1、跳过弃牌阶段；不大于1，其准备阶段弃置一张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'shenpei', name: '审配', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'shenpei_gangzhi', name: '刚直',
                description: '锁定技，其他角色对你造成的伤害，和你对其他角色造成的伤害均视为失去体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'shenpei_beizhan', name: '备战',
                description: '回合结束时，你可以失去一点体力，令一名角色将手牌补至X张（X为其体力上限且至多为5）。该角色回合开始时，若其手牌数为全场最多，则其本回合内不能使用牌指定其他角色为目标。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'sunluyu', name: '孙鲁育', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'sunluyu_meibu', name: '魅步',
                description: '其他角色的出牌阶段开始时，若你在其攻击范围内，你可以弃置一张牌，令该角色本阶段视为拥有技能“止息”。若你以此法弃置的牌不为【杀】或黑色锦囊牌，其本阶段计算与你的距离视为1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'sunluyu_mumu', name: '穆穆',
                description: '出牌阶段开始时，你可以选择一项：1.弃置场上的一张装备牌；2.获得场上的一张防具牌且你本阶段不能使用或打出【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'sunluyu_zhixi', name: '☆止息',
                description: '锁定技，当你的出牌阶段内使用第X张牌后，或使用锦囊牌结算结束后，你本阶段不能再使用牌（X为你的体力值）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunluyu_sp', name: 'SP孙鲁育', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'sunluyu_sp_meibu', name: '魅步',
                description: '其他角色的出牌阶段开始时，若你在其攻击范围内，你可以弃置一张牌，令该角色于本阶段获得技能“止息”。当其因“止息”弃置牌时，若此牌与你发动此技能弃置的牌花色相同，你获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'sunluyu_sp_mumu', name: '穆穆',
                description: '出牌阶段开始时，你可以弃置/获得一名其他角色装备区里的一张牌，然后你本阶段使用【杀】的次数上限+1/-1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'sunluyu_sp_zhixi', name: '☆止息',
                description: '锁定技，当你于出牌阶段使用【杀】或普通锦囊牌时，弃置一张手牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'tianfeng', name: '田丰', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'tianfeng_gangjian', name: '刚谏',
                description: '其他角色的准备阶段，你可以令其视为对你使用一张【杀】，若此【杀】未造成伤害，其本回合不能使用锦囊牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'tianfeng_guijie', name: '瑰杰',
                description: '你可以弃置两张同色牌，然后摸一张牌，视为使用或打出一张【闪】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'yujin_sp', name: 'SP于禁', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yujin_sp_lixing', name: '厉行',
                description: '你可以将一张黑色基本牌或装备牌当【兵粮寸断】对自己或其他角色使用；当一名角色成为其他角色使用牌的目标时，若其判定区里有同色的牌，你可以取消之。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'yujin_sp_tansheng', name: '贪生',
                description: '当一名角色跳过摸牌阶段后，你可以与其各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'zhangbao', name: '张宝', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangbao_shoufu', name: '授符',
                description: '出牌阶段限一次，你可以摸一张牌，将一张手牌明置于一名武将牌上没有“箓”的其他角色的武将牌上，称为“箓”，直到其受到伤害或于其弃牌阶段弃置至少两张与“箓”同类型的牌。有“箓”的角色不能使用或打出与“箓”同类型的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangbao_zhoufu', name: '咒缚',
                description: '当你受到1点伤害后，你可以观看伤害来源的所有手牌，然后弃置其中一种花色的所有手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    // ── 控制/限制摸牌（2 个）──

    {
        id: 'hanhaoshihuan', name: '界韩浩史涣', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'hanhaoshihuan_shenduan', name: '慎断',
                description: '当你的黑色非锦囊牌因弃置而置入弃牌堆时，你可以将此牌当无距离限制的【兵粮寸断】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'hanhaoshihuan_yonglue', name: '勇略',
                description: '其他角色的判定阶段开始时，你可以弃置其判定区内的一张牌。若该角色在你的攻击范围内，则你摸一张牌，否则你视为对其使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'xuhuang_jie', name: '界徐晃', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xuhuang_jie_duanliang', name: '断粮',
                description: '①你可以将一张黑色非锦囊牌当【兵粮寸断】使用；②你对手牌数不小于你的其他角色使用【兵粮寸断】无距离限制。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xuhuang_jiezi', name: '截輜',
                description: '锁定技，当一名其他角色跳过摸牌阶段后，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    // ── 控制/减少手牌（33 个）──

    {
        id: 'cangci', name: '仓慈', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'cangci_yicuo', name: '抑挫',
                description: '每回合限一次，当其他角色于摸牌阶段外获得牌后，若其手牌数因此超过你，你可以选择一项：1.弃置一张牌，令其弃置两张牌；2.获得其一张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'cangci_qingyue', name: '清约',
                description: '每回合限一次，当你受到伤害时，若伤害来源的手牌数大于你，你可以摸一张牌并弃置两张牌，防止此伤害',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'caoshuang', name: '曹爽', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caoshuang_tuogu', name: '托孤',
                description: '当其他角色死亡时，你可以令其选择其武将牌上的一个技能（限定技、觉醒技、主公技除外），然后你依次执行以下所有项：1.失去上次以此法获得的技能；2.获得此技能。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'caoshuang_shanzhuan', name: '擅专',
                description: '①当你对其他角色造成伤害后，若其判定区没有牌，你可以将其一张牌置于其判定区，若此牌不是延时锦囊牌，则红色牌视为【乐不思蜀】，黑色牌视为【兵粮寸断】；②结束阶段，若你本回合未造成过伤害，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'caoshuang_mou', name: '谋曹爽', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caoshuang_mou_jianzhuan', name: '渐专',
                description: '锁定技，出牌阶段每项限一次，当你使用牌时，选择一项：1.令一名角色弃置X张牌；2.摸X张牌；3.重铸X张牌；4.弃置X张牌（X为此技能本阶段发动次数）。若你本阶段选择过所有选项，你于本阶段结束时随机删除一个选项。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'caoshuang_mou_fanshi', name: '返势',
                description: '觉醒技，结束阶段，若“渐专”的选项数小于2，你执行三次剩余选项（X视为1），加2点体力上限并回复2点体力，失去技能“渐专”，获得技能“覆斗”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        grantedSkills: [
            {
                id: 'caoshuang_mou_fudou', name: '覆斗',
                description: '当你使用黑色/红色牌指定其他角色为唯一目标后，若其已对你/未对你造成过伤害，你可以与其各失去1点体力/摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'dingfeng_xing', name: '星丁奉', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'dingfeng_xing_dangchen', name: '荡尘',
                description: '出牌阶段开始时，你可以令一名其他角色交给你任意牌，然后你可以弃置等量张牌，令你本阶段内使用【杀】或普通锦囊牌指定该角色为目标后，可以进行一次判定，若判定结果的点数为X的倍数（X为你弃置的牌数），此牌对其额外结算一次。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'dingfeng_xing_jianyu', name: '翦羽',
                description: '锁定技，当其他角色于你的回合内失去装备区里的牌后，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'dongzhao', name: '董昭', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'dongzhao_miaolue', name: '妙略',
                description: '游戏开始时，你获得两张【瞒天过海】。当你受到伤害后，你可以选择一项：1.摸两张牌；2.从牌堆或者弃牌堆中获得一张你指定牌名的【过河拆桥】/【无懈可击】/【无中生有】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'dongzhao_yingjia', name: '迎驾',
                description: '限定技，一名角色的回合结束后，若你本回合使用了大于等于两张同名锦囊牌，你可以弃置一张手牌，令一名角色执行一个额外的回合。此额外回合开始时，其摸两张牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'duyu_sp', name: 'SP杜预', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            { 
	id: 'duyu_sp_jianguo', name: '谏国', 
	description: '出牌阶段各限一次，你可以选择一名角色并令其摸一张牌/弃置一张牌，然后其弃置一半的手牌/摸手牌数的半数张牌（向上取整）。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
            { 
	id: 'duyu_sp_qingshi', name: '倾势', 
	description: '当你于回合内使用【杀】或锦囊牌指定目标后，若此牌为你本回合使用的第X张牌（X为你的手牌数），你可以对一名其他目标角色造成1点伤害。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD },
        ],
    },

    {
        id: 'ganning_sp', name: 'SP甘宁', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'ganning_sp_qixi', name: '奇袭',
                description: '每回合限一次，你可以将一张牌当【过河拆桥】使用。结算期间，每有一张黑色牌置入弃牌堆，此技能本回合可发动次数+1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'ganning_sp_fenwei', name: '奋威',
                description: '结束阶段，你可以使用X张本回合置入弃牌堆的【杀】（X为“奇袭”的可发动次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'gongsunyuan_jie', name: '界公孙渊', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [{
            id: 'gongsunyuan_jie_huaiyi', name: '怀异',
            description: '出牌阶段限一次，你可以展示所有手牌，若包含：一种颜色，你摸一张牌，然后此技能视为未发动过；两种颜色，你弃置其中一种颜色的所有牌，获得至多X名角色的各一张牌（X为你以此法弃置的手牌数），然后若你获得的牌大于两张，你失去1点体力。',
            type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
        }],
    },

    {
        id: 'guanlu', name: '管辂', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guanlu_jiyi', name: '稽疑',
                description: '出牌阶段或当你受到1点伤害后，你可以与一名其他角色拼点，重复直至你没赢，视为你使用一张目标和效果从所有拼点牌中组合的基本牌或普通锦囊牌。然后你判定【闪电】，结果由最后一轮拼点的赢家从所有拼点牌的花色和点数中组合。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'guanlu_guanxiang', name: '观象',
                description: '你拼点时可选择用牌堆顶的牌拼点。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'guanqiujian', name: '毌丘俭', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guanqiujian_zhengrong', name: '征荣',
                description: '当你使用伤害牌指定目标后，你可以将其中一名手牌数不小于你的目标角色的一张牌置于你的武将牌上，称为“荣”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'guanqiujian_hongju', name: '鸿举',
                description: '觉醒技，准备阶段，若“荣”数不小于3且有角色已死亡，你摸等同于“荣”数张牌，且可以用若干张手牌替换等量的“荣”，然后你减少1点体力上限并获得技能“清侧”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        grantedSkills: [
            {
                id: 'guanqiujian_qingce', name: '清侧',
                description: '出牌阶段，你可以移去一张“荣”，弃置场上的一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'haozhao', name: '界郝昭', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'haozhao_zhengu', name: '镇骨',
            description: '结束阶段，你可以选择一名其他角色，你的回合结束时和该角色的下个回合结束时，其将手牌摸至（至多摸至五张）或弃置至与你手牌数相同。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
        }, {
            id: 'haozhao_zhengbei', name: '整备',
            description: '结束阶段开始时，你可以选择一项：①失去1点体力，然后摸两张牌；②弃置两张牌，若你已受伤，则回复1点体力。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
        }],
    },

    {
        id: 'jiangwei_jie', name: '界姜维', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'jiangwei_jie_tiaoxin', name: '挑衅',
                description: '出牌阶段限一次，你可以令一名其他角色选择一项：1.若你在其攻击范围内，对你使用一张【杀】；2.令你弃置其一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'jiangwei_jie_zhiji', name: '志继',
                description: '觉醒技，准备阶段，若你没有手牌，你选择一项：1.回复1点体力；2.摸两张牌。若如此做，你减1点体力上限，获得技能“观星”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        // 衍生技：志继觉醒后获得（用界诸葛亮的观星）
        grantedSkills: [
            {
                id: 'zhugeliang_jie_guanxing', name: '观星',
                description: '准备阶段，你可以观看牌堆顶的五张牌（当存活角色数小于4时改为三张），然后将这些牌以任意顺序置于牌堆顶或牌堆底。若你将这些牌均置于牌堆底，你可以于结束阶段再次“观星”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'lidian_ji', name: '骥李典', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'lidian_ji_duanjin', name: '断津',
                description: '当你使用一张基本牌结算完毕后，你可以弃置一名本回合使用过牌的其他角色的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'lidian_ji_kaigong', name: '慨公',
                description: '每回合限一次，当你对其他角色造成伤害后或者受到其他角色造成的伤害后，你可以选择并展示你或者该角色的至多两张手牌并与牌堆底的等量张牌交换；若此过程中交换的牌至少包含三种花色，你可以使用其中一张牌（不计入次数限制）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'liuqi', name: '刘琦', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liuqi_wenji', name: '问计',
                description: '出牌阶段开始时，你可以令一名其他角色交给你一张牌，然后你本回合使用与此牌类别相同的牌不能被其他角色响应。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'liuqi_tunjiang', name: '屯江',
                description: '结束阶段，若你本回合未造成过伤害，你可以摸X张牌（X为全场势力数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'liuqi_sp', name: 'SP刘琦', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liuqi_sp_wenji', name: '问计',
                description: '出牌阶段限一次，你可以令一名其他角色交给你一张牌，然后你选择一项：1.你视为使用一张对你造成过伤害的基本牌或普通锦囊牌；2.其不计入距离和座次的计算，不能使用牌且不能成为任何牌的目标，直到回合结束。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'liuqi_sp_tunjiang', name: '屯江',
                description: '锁定技，回合结束时，你弃置“问计”牌；当你手牌中有“问计”牌时，你视为拥有来源角色的技能。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'lutan_zu', name: '族陆昙', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lutan_zu_kuqu', name: '款曲',
                description: '出牌阶段开始时，你可执行至多两项：1、弃置至多两张牌；2、受到1点伤害；3、回复1点体力。然后若你手牌数等于体力值，你获得一名角色一张牌，令其依次执行剩余项。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'lutan_zu_anliu', name: '暗流',
                description: '当你受到伤害后，你可以令至多X名角色各弃置一张牌，然后你摸X张牌（X为与你手牌数相同的角色数，至多为5）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'lutan_zu_zelie', name: '泽烈',
                description: '当同族角色失去其场上最后一张牌后，你可令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌／弃一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunliang_jie', name: '界孙亮', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunliang_jie_kuizhu', name: '溃诛',
                description: '每阶段结束时，若你本阶段有牌不因使用进入弃牌堆，你可以令一名角色摸等量的牌，或对至多等量名角色各造成 1 点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'sunliang_jie_chezheng', name: '掣政',
                description: '锁定技，你对攻击范围内不包含你的角色使用牌时弃置一张牌；一名角色受到非实体牌造成的伤害后，你弃置其一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'sunxiu_jie', name: '界孙休', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'sunxiu_yanzhu', name: '宴诛',
                description: '出牌阶段限一次，你可以令一名其他角色选择一项：1.弃置一张牌并获得“诛”直到其下个回合开始（当有“诛”的角色受到伤害时，移去“诛”，此伤害+1）；2.令你获得其装备区里的所有牌（至少一张），然后你将此技能修改为：出牌阶段限一次，你可以令一名其他角色获得“诛”直到其下个回合开始。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunxiu_xingxue', name: '兴学',
                description: '结束阶段，你可以令至多X名角色依次摸一张牌，然后其中手牌数大于体力值的角色依次将一张牌置于牌堆顶（若你拥有技能“宴诛”且未修改过之，则X为你的体力值，否则X为你的体力上限）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'sunxiu_jie_zhaofu', name: '诏缚',
                description: '主公技，锁定技，你距离为1的角色视为在其他吴势力角色的攻击范围内。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD, commanderOnly: true,
            },
        ],
    },

    {
        id: 'wangyun_zu', name: '族王允', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wangyun_zu_jiexuan', name: '解悬',
                description: '转换技，限定技，阳：你可以将一张红色牌当【顺手牵羊】使用；阴：你可以将一张黑色牌当【过河拆桥】使用。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangyun_zu_mingjie', name: '铭戒',
                description: '限定技，出牌阶段，你可以选择一名角色：1.你使用牌可以额外选择该角色为目标直到其下个回合结束；2.其下个回合结束时，你可以使用弃牌堆中本回合使用过的牌和被抵消的牌。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangyun_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xunchen_zu', name: '族荀谌', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xunchen_zu_sankuang', name: '三恇',
                description: '锁定技，当你每轮首次使用一种类别的牌后，你令一名其他角色交给你至少X张牌并获得你使用的牌（X为其满足的条件数：场上有牌、已受伤、体力值小于手牌数）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xunchen_zu_beishi', name: '卑势',
                description: '锁定技，当你第一次发动“三恇”选择的角色失去最后的手牌后，你回复 1 点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'xunchen_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'yangqiu', name: '阳球', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yangqiu_saojian', name: '扫奸',
                description: '出牌阶段限一次，你可以观看一名其他角色的手牌并秘密选择其中一张牌，然后其重复弃置一张手牌直至其弃置了五张牌或者你选择的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'yujin_jie', name: '界于禁', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yujin_jie_zhenjun', name: '镇军',
                description: '准备阶段或结束阶段，你可以弃置一名角色的X张牌（X为其手牌数减体力值且至少为1），若其中没有装备牌，你选择一项：1.你弃置一张牌；2.该角色摸X张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'yujin_jie_yizhong', name: '毅重',
                description: '锁定技，当 体力值不小于你的角色/你 使用黑色【杀】指定 你/手牌数不大于你的角色 为目标后，你令此牌无效/不能被响应。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'zhangbu', name: '张布', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhangbu_chengxiong', name: '惩凶',
                description: '当你使用锦囊牌仅指定其他角色为目标后，你可以选择一名牌数大于等于X的角色（X为你此阶段内使用的牌数），然后你可以弃置其一张牌，若此牌颜色与你使用的锦囊牌颜色相同，你对其造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhangbu_wangzhuan', name: '妄专',
                description: '当一名角色受到没有对应实体牌造成的伤害后，若你为伤害来源或者受伤角色，你可以摸一张牌，然后当前回合角色本回合非锁定技失效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'zhanghuyuechen', name: '张虎乐綝', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhanghuyuechen_xijue', name: '袭爵',
                description: '①游戏开始时，或回合结束时，你获得X个“爵”标记（若为回合结束时，X为你本回合造成的伤害值；否则X为4）；②你可以移去1个“爵”标记，于对应时机发动一次“突袭”或“骁果”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhanghuyuechen_tuxi', name: '突袭',
                description: '摸牌阶段，你可以少摸若干张牌，然后获得等量名其他角色的各一张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'zhanghuyuechen_xiaoguo', name: '骁果',
                description: '其他角色的结束阶段，你可以弃置一张基本牌，令其选择一项：1.弃置一张装备牌，并令你摸一张牌；2.受到你对其造成的1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhangliao_mou', name: '谋张辽', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhangliao_mou_tuxi', name: '突袭',
                description: '你的回合内限两次，当你不因此技能获得牌后，你可以将其中任意若干牌置入弃牌堆，并获得至多 X 名其他角色各一张手牌（X 为你此次以此法置入弃牌堆的牌数），然后你可以依次选择是否重铸获得的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'zhangliao_mou_dengfeng', name: '登锋',
                description: '准备阶段，你可以选择一名其他角色并选择一项：1.选择其装备区里至多两张牌，令其获得之；2.你从牌堆中获得一张【杀】。背水：失去 1 点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhangliao_shan', name: '闪张辽', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangliao_shan_zhengbing', name: '整兵',
                description: '群势力技，出牌阶段限三次，你可以重铸一张牌：若此牌为【杀】，本回合你的手牌上限+2；【闪】，你摸一张牌；【桃】或【酒】，你视为使用此牌。若以上效果你均触发过，你变更势力至魏。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE, kingdomOnly: 'qun',
            },
            {
                id: 'zhangliao_shan_tuwei', name: '突围',
                description: '魏势力技，出牌阶段每名角色限一次，你可以获得攻击范围内任意名角色各一张牌，然后你使用的下一张牌无次数限制。此阶段内你对其造成伤害后，你视为未对其发动过此技能。本回合结束时，这些角色中本回合未受到过伤害的角色各获得你一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE, kingdomOnly: 'wei',
            },
        ],
    },

    {
        id: 'zhangliao_shen', name: '神张辽', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhangliao_shen_cuxi', name: '猝袭',
                description: '其他角色的回合开始时，你可以弃置一张牌，令其选择一项：1.跳过本回合的下个摸牌阶段；2.受到1点伤害',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhangliao_shen_duorui', name: '夺锐',
                description: '锁定技，当你对其他角色造成伤害时，你废除其一个装备栏直到你的下个出牌阶段开始。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'zhangliao_shen_zhiti', name: '止啼',
                description: '锁定技，①摸牌阶段，你多摸X张牌（X为场上被废除的装备栏数）；②其他角色的弃牌阶段结束时，若其有被废除的装备栏，你弃置其等量张牌',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'zhangrang_xing', name: '星张让', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            { 
	id: 'zhangrang_xing_duhai', name: '蠹害', 
	description: '你成为其他角色使用牌的目标后，你可以选择一种花色，然后令其增加此花色的“蠹”标记。该角色的回合结束时，若其手牌中有与“蠹”花色相同的牌，则其失去对应花色数点体力，然后移去这些花色的“蠹”。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET },
            { 
	id: 'zhangrang_xing_lingse', name: '令色', 
	description: '出牌阶段限一次，你可交给一名其他角色1张牌，然后随机获得该角色与此牌类型相同的2张牌，不足两张则视为其对你使用1张【杀】。若此【杀】造成伤害，则视为此技能未发动过。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
        ],
    },

    {
        id: 'zhenghun', name: '郑浑', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhenghun_qiangzhi', name: '强峙',
                description: '出牌阶段限一次，你可以弃置你与一名其他角色的共计三张牌。若其中一名角色因此失去三张牌，其对另一名角色造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhenghun_pitian', name: '辟田',
                description: '①当你的牌因弃置而置入弃牌堆时，或当你受到伤害后，你的手牌上限+1；②结束阶段，若你的手牌数小于手牌上限，你可以将手牌摸至手牌上限（至多摸五张），然后失去因此技能获得的手牌上限加值。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'zhuran_jie', name: '界朱然', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhuran_danshou', name: '胆守',
                description: '出牌阶段每项限一次，若你有牌，你可以选择一名角色执行以下一项：1.你弃置其一张牌；2.你获得其一张牌；3.你对其造成1点伤害；4.你与其各摸两张牌。然后你弃置本次执行序号数张牌（不足则全弃）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhuran_mou', name: '谋朱然', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhuran_mou_zhenyu', name: '镇御',
                description: '当你需要使用基本牌时，你可以横置一名未被横置的角色，视为使用之。若如此做，此技能失效直到本轮结束，或你使用手牌中与之相同基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhuran_mou_jielu', name: '截路',
                description: '出牌阶段，你可以重置一名已横置的角色的武将牌并弃置其一张牌。若如此做，当本回合下一张牌进入弃牌堆时，若此牌点数大于其被弃置的牌，你对其造成1点伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhuzhi_sp', name: 'SP朱治', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhuzhi_sp_anguo', name: '安国',
                description: '出牌阶段限一次，你可以选择一名角色，令其获得其装备区的所有牌，然后若其攻击范围内的角色数小于获取之前的，你摸一张牌',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhuzhi_sp_fengzhi', name: '奉贽',
                description: '你的回合内每名角色限一次，当一名其他角色手牌数增加时，你选择一项：1.令其交给你一张牌；2.令其弃置两张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'sunluban_sp', name: 'SP孙鲁班', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'sunluban_sp_dangfa', name: '党伐',
                description: '每个回合限一次，任一阶段结束时，你可弃置任意名手牌数之和为X的角色的所有牌。回合结束时，本回合未受过伤且因此技能弃牌的角色摸两倍于其弃牌数张牌（X为存活角色数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'sunluban_sp_changxiu', name: '长袖',
                description: '限定技，出牌阶段，你可固定所有角色的X。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },
    // ── 控制/控制判定（4 个）──

    {
        id: 'weiguan', name: '卫瓘', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'weiguan_zhongyun', name: '忠允',
                description: '锁定技，每回合每项限一次，当你的体力值/手牌数变化后（失去体力除外），若你的体力值等于手牌数，你执行对应效果：回复 1 点体力或对你攻击范围内的一名角色造成 1 点伤害/摸一张牌或弃置一名其他角色的一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'weiguan_shenpin', name: '神品',
                description: '当一名角色的判定牌生效前，你可以打出一张与判定牌颜色不同的牌代替之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'yangci_zu', name: '族杨赐', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yangci_zu_qieyi', name: '切议',
                description: '出牌阶段开始时，你可以观看牌堆顶的两张牌，然后你于本回合第一次使用一种花色的牌结算结束后亮出牌堆顶的一张牌。若这两张牌颜色或类别相同，则你获得展示的牌，否则你将一张牌置于牌堆顶。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'yangci_zu_jiandzhi', name: '谏直',
                description: '锁定技，结束阶段，你进行至多 X 次判定（X 为你本回合发动“切议”的次数），然后你将判定牌中你本回合使用过的花色的牌分配给任意角色。若判定牌中有你本回合未使用过的花色的牌，你受到 1 点无伤害来源的雷电伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'yangci_zu_quhuo', name: '去惑',
                description: '当你每回合第一次不因使用、打出或弃置而失去手牌中的【酒】或装备牌后，你可以令一名同族角色回复 1 点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhugejin_jie', name: '界诸葛瑾', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhugejin_jie_mingzhe', name: '明哲',
                description: '锁定技，当你于出牌阶段外失去红色牌后，你展示之并摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhugejin_jie_huanshi', name: '缓释',
                description: '当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你用此牌代替判定牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_JUDGE,
            },
            {
                id: 'zhugejin_jie_hongyuan', name: '弘援',
                description: '每阶段限一次，当你一次获得至少两张牌后，你可以交给至多两名其他角色各一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'zhugeliang_jie', name: '界诸葛亮', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhugeliang_jie_guanxing', name: '观星',
                description: '准备阶段，你可以观看牌堆顶的五张牌（当存活角色数小于4时改为三张），然后将这些牌以任意顺序置于牌堆顶或牌堆底。若你将这些牌均置于牌堆底，你可以于结束阶段再次“观星”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhugeliang_kongcheng', name: '空城',
                description: '锁定技，若你没有手牌，你不能成为【杀】或【决斗】的目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    // ── 控制/影响手牌（33 个）──

    {
        id: 'caoren_sp', name: 'SP曹仁', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caoren_weikui', name: '伪溃',
                description: '出牌阶段限一次，你可以失去1点体力并选择一名其他角色，你观看其手牌并获得其中一张，然后视为对其使用一张不计入次数限制的【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caoren_lizhan', name: '励战',
                description: '结束阶段结束时，你可以令任意名已受伤的角色各摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'chengong_sp', name: 'SP陈宫', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chengong_sp_xiace', name: '狭策',
                description: '准备阶段，你可以令一名角色于其下个出牌阶段仅能使用一张手牌，且此牌额外结算两次。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'chengong_sp_mangfu', name: '莽伏',
                description: '其他角色准备阶段，你可以获得其至多两张手牌并发动等量次“设伏”，此回合结束时，你移去你的剩余“伏兵”并失去等量体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'chengong_sp_shefu', name: '设伏',
                description: '结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'dongyuan', name: '董予安', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'dongyuan_hexu', name: '和煦',
                description: '锁定技，你每有一个类别的非伤害牌，你的手牌上限便+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'dongyuan_zeguang', name: '泽光',
                description: '每回合限一次，当你成为伤害牌的目标后，可重铸三张牌（不足则全部重铸）。然后若此牌造成伤害，你可令一名角色获得重铸牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'dongyuan_chengen', name: '承恩',
                description: '每回合结束时，若当前回合角色的手牌数小于等于你，你可与一名角色进行拼点。若你赢，你可使用拼点牌（无距离限制）；若你没赢，拼点角色可对你使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'fuhuanghou_sp', name: 'SP伏皇后', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'fuhuanghou_sp_mitu', name: '密图',
                description: '准备阶段，你可以令至多三名角色各摸一张牌并展示之，这些角色可以与你指定的另一名角色拼点，赢的角色视为对没赢的角色使用一张【杀】，然后你减X点体力上限（X为其中未用展示牌拼点的角色数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'fuhuanghou_sp_qianliu', name: '潜流',
                description: '当与你距离1以内的角色成为【杀】的目标后，你可以观看牌堆底的四张牌并以任意顺序置于牌堆顶或牌堆底，若这些牌花色各不同，你可以展示并获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'ganning_shen', name: '神甘宁', maxHp: 6, startingHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'ganning_shen_poxi', name: '魄袭',
                description: '出牌阶段限一次，你可以观看一名其他角色的手牌，且你可以弃置你与其手牌中共计四张不同花色的牌，然后若你以此法被弃置的牌数为：0，你减1点体力上限；1，你结束出牌阶段且你本回合的手牌上限-1；3，你回复1点体力；4，你摸四张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'ganning_shen_jieying', name: '劫营',
                description: '①回合开始时，若没有有“营”标记的角色，你获得“营”标记；②结束阶段，你可以将“营”标记交给一名其他角色；③有“营”标记的其他角色的回合结束时，移去“营”标记，你获得其所有手牌。（“营”：摸牌阶段多摸一张牌、使用【杀】次数上限+1、手牌上限+1）',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'gaoding', name: '高定', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'gaoding_pantan', name: '叛探',
                description: '出牌阶段限一次，你可以将一张牌当【知己知彼】使用，若因此转化与观看的牌包含：伤害牌，你摸一张牌；相同牌名，你视为使用【决斗】，若均满足，你变更势力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'gaoding_manyi', name: '蛮异',
                description: '结束阶段，你可以选择一项：1.对一名与你本回合开始时势力相同但此时不同的角色造成1点伤害；2.令一名与你此时势力相同的角色摸两张牌，背水：你不能变更至本回合开始时的势力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'guojia_sp', name: 'SP郭嘉', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'guojia_sp_xianmou', name: '先谋',
                description: '转换技，一名角色的回合结束时，若你本回合失去过牌，阳：你可以观看牌堆顶的五张牌并获得其中任意张（至多X张），若获得的牌数小于X，你获得技能“遗计”直到你下一次发动此状态效果；阴：你可以观看一名角色的手牌并弃置其中任意张（至多X张），若弃置的牌数等于X，你执行一次【闪电】判定（X为你本回合失去的牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'guojia_sp_lunshi', name: '论世',
                description: '当一名角色使用的普通锦囊牌即将对除其以外的目标角色生效时，若你的黑色手牌数等于红色手牌数，你可以将一张手牌当不能被响应的【无懈可击】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
        grantedSkills: [
            {
                id: 'guojia_sp_yiji', name: '☆遗计',
                description: '当你受到1点伤害后，你可以摸两张牌，然后你可以将至多两张手牌分配给其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'heyan', name: '何晏', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'heyan_yaichai', name: '崖柴',
                description: '当你受到伤害后，你可以令伤害来源选择一项：1.弃置一半的手牌（向上取整且至少一张）；2.本回合不能再使用手牌，然后你摸两张牌；3.展示所有手牌，然后将其中一种花色的所有牌交给你。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'heyan_qingtan', name: '清谈',
                description: '出牌阶段限一次，你可以令所有有手牌的角色选择一张手牌并同时展示之，然后你可以获得其中一种花色的牌，展示此花色的牌的角色各摸一张牌，且弃置其他展示的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'jianggan', name: '蒋干', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'jianggan_weicheng', name: '伪诚',
                description: '当你交给其他角色手牌后，或你的手牌被其他角色获得后，若你的手牌数小于体力值，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'jianggan_daoshu', name: '盗书',
                description: '出牌阶段限一次，你可以选择一种花色，获得其他角色的一张手牌。若此牌与你选择的花色：相同，你对其造成1点伤害且此技能视为未发动过；不同，你交给该角色一张其他花色的手牌（若没有需展示所有手牌）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'jianggan_sp', name: 'SP蒋干', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'jianggan_sp_zongheng', name: '纵横',
                description: '准备阶段，你可以观看两名其他角色的手牌，你展示并获得其中一名角色一张手牌，然后你弃置另一名角色与展示牌类别、花色、点数相同的至多各一张手牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'jianggan_sp_duibian', name: '对辩',
                description: '当你每回合首次受到伤害时，你可以与伤害来源延时拼点并防止此伤害，然后其可以令你弃置其一张牌并公开结果：若其赢，你失去1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'jiangqin', name: '蒋钦', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'jiangqin_shangyi', name: '尚义',
                description: '出牌阶段限一次，你可以弃置一张牌，令一名有手牌的其他角色观看你的手牌，然后你观看其手牌，并获得其中的一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'jiangqin_jianyi', name: '俭衣',
                description: '锁定技，其他角色的回合结束时，若弃牌堆中有本回合因弃置而置入的防具牌，你选择一张获得之。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'jianyong', name: '界简雍', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'jianyong_qiaoshuo', name: '巧说',
                description: '出牌阶段，你可以与一名其他角色拼点，若你赢，则你本回合使用下一张基本牌或普通锦囊牌时可以为此牌增加或减少一个目标，否则你本回合不能使用锦囊牌且此技能本回合失效。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'jianyong_zongshi', name: '纵适',
                description: '当你拼点结束后，若你赢，则你可以获得两张拼点牌中点数较小的一张，否则你可以收回你拼点的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'luxun_sp', name: 'SP陆逊', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luxun_sp_chanju', name: '谄谀',
                description: '出牌阶段限一次，你可以令一名其他角色摸其体力值张牌并用各自点数最小的手牌拼点，然后双方展示手牌：赢的角色可交换双方一种颜色或类别的所有手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'luxun_sp_congfeng', name: '从风',
                description: '转换技，当你使用牌指定或成为牌的目标后，你可以①与使用者各摸一张牌；②弃置使用者两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'luzhi_lu', name: '卢植', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'luzhi_lu_kejian', name: '克坚',
                description: '每名角色的回合限一次，当你使用牌指定目标后，若此牌与上一张牌有相同的目标，则你可以弃置其至多两张牌，并获得其中的【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'luzhi_lu_kuimang', name: '溃蟒',
                description: '一名角色死亡时，若你对其造成过伤害，你可以摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_KILLED,
            },
        ],
    },

    {
        id: 'lvboshe', name: '吕伯奢', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'lvboshe_qingjun', name: '请君',
                description: '每轮结束时，你可以令一名其他角色执行一个额外回合，然后你和攻击范围内包含其的角色各摸两张牌并发动“设伏”。此回合结束时：移去所有“伏兵”；未于本回合受到伤害的“设伏”角色各视为对其使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'lvboshe_shefu', name: '设伏',
                description: '结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'masu_mou', name: '谋马谡', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'masu_mou_chengce', name: '呈策',
                description: '每轮开始时，你可以观看牌堆顶的两张牌并可以用手牌替换其中的牌，然后你令一名其他角色选择其中一张牌获得。若其本次获得非伤害牌，你获得三张非伤害牌，并令其获得“心战”直到本轮结束；若其本次获得伤害牌，你获得三张伤害牌，并令其随机三张非伤害手牌视为【杀】直到本轮结束。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'masu_mou_xinzhan', name: '心战',
                description: '你每回合首次使用【杀】或首次使用普通锦囊牌指定其他角色为唯一目标时，你可以猜测此牌是否会被响应，此牌结算完毕后，若你猜对，你观看此牌目标的手牌并获得其一张手牌；若你猜错，其视为对你使用一张【决斗】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'pangtong_mou', name: '谋庞统', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'pangtong_mou_yinmou', name: '寅谋',
                description: '转换技，①游戏开始时，你可以选择此技能的阴阳状态；②一名角色的回合结束时，若有角色本回合失去的手牌数不小于其当前手牌数，你可以观看牌堆顶的三张牌，将其中一张牌交给其中一名角色，然后：阳：将此牌标记为阳牌；阴：将此牌标记为阴牌。当一名角色失去一张阳/阴牌时，其摸体力值数张牌（至多摸五张）/弃置体力值数张手牌（不足则全弃）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'pangtong_mou_hongce', name: '宏策',
                description: '首轮开始时，你令一名角色选择一项：1.将一半手牌（向上取整）置入弃牌堆并随机获得等量张伤害牌，然后视为使用一张无次数限制的【杀】；2.重铸一张手牌，视为使用一张仅指定一个目标的普通锦囊牌；3.摸三张牌且这些牌不计入手牌上限。若如此做，将此技能改为“出牌阶段限一次”且仅保留选择的选项。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'quhuang', name: '屈晃', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'quhuang_qiejian', name: '切谏',
                description: '当一名角色失去最后的手牌后，你可以与其各摸一张牌，然后你选择一项：1.弃置你或其场上一张牌；2.你本轮不能对其发动此技能。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'quhuang_nishou', name: '泥首',
                description: '锁定技，当你装备区里的牌进入弃牌堆后，你选择一项：1.将此牌当【闪电】使用；2.于本阶段结束时与一名全场手牌数最少的角色交换手牌且本阶段你不能再发动此项效果。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    {
        id: 'simayi_sp', name: 'SP司马懿', maxHp: 4, startingHp: 2, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'simayi_sp_fuxiao', name: '伏枭',
                description: '其他角色使用牌指定你为目标时，若你武将牌正面朝上，你可以翻面并令此牌无效。一个回合结束时，若你武将牌背面朝上，你回复一点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'simayi_sp_xuying', name: '蓄逆',
                description: '你回复体力时，可以改为蓄谋牌堆顶的两张牌；你翻至正面时，可以获得任意张蓄谋牌并令一名角色执行一个额外的判定阶段。此阶段内，你视为拥有“鬼才”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'simazhao', name: '司马昭', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'simazhao_qiantun', name: '谦吞',
                description: '出牌阶段限一次，你可以令一名其他角色展示至少一张手牌，并与其拼点，其本次拼点牌只能从展示牌中选择。若你赢，你获得其展示的手牌；若你没赢，你获得其未展示的手牌。然后你展示手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'simazhao_xiezheng', name: '挟征',
                description: '结束阶段，你可以令至多三名角色依次将一张手牌置于牌堆顶，然后视为你使用一张【兵临城下】，结算后若未造成过伤害，你失去1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'simazhao_zhaoxiong', name: '昭凶',
                description: '限定技，准备阶段，若你已受伤且发动过“挟征”，你可以变更势力至晋，失去“谦吞”，然后获得“威肆”“荡异”。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'simazhao_weisi', name: '威肆',
                description: '出牌阶段限一次，你可以选择一名其他角色，令其选择其任意张手牌移出游戏直到回合结束，然后视为对其使用一张【决斗】，此牌对其造成伤害后，你获得其所有手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'simazhao_dangyi', name: '荡异',
                description: '主公技，当你造成伤害时，你可以令此伤害值+1，本局游戏限X次（X为你获得此技能时已损失体力值+1）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT, commanderOnly: true,
            },
        ],
    },

    {
        id: 'sunshangxiang_xing', name: '星孙尚香', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'sunshangxiang_xing_guiji', name: '闺忌',
                description: '每回合限一次，出牌阶段，你可以与一名手牌数小于你的男性角色交换手牌，然后其下个出牌阶段结束时，你可以与其交换手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunshangxiang_xing_jiaohao', name: '骄豪',
                description: '其他角色出牌阶段限一次，其可以将手牌中的一张装备牌置于你的装备区中；准备阶段，你获得X张【影】（X为你空置的装备栏数的一半且向上取整）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wangbi', name: '王必', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wangbi_zhini', name: '指逆',
                description: '准备阶段，你可以选择一名其他角色并依次执行下列操作：展示其三张牌；重铸其两张牌；弃置其一张牌，然后若此过程中：出现过三张伤害牌，你对其造成1点伤害；三次均出现伤害牌，其翻面。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'wangbi_yingying', name: '炴营',
                description: '结束阶段，你可以重铸任意名角色共计三张牌，若均为你的牌，你可以依次蓄谋之；失去基本牌的角色可以将一张牌当【火攻】或火【杀】对你使用，且你可以使用被重铸的牌进行响应。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'wanglun_zu', name: '族王沦', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wanglun_zu_qiuxin', name: '求心',
                description: '出牌阶段限一次，你可以令一名其他角色选择一项。若如此做，当你对其使用的下一张〔1.【杀】；2.普通锦囊牌〕结算结束后，你视为对其使用一张〔1.任意一种普通锦囊牌；2.【杀】〕。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wanglun_zu_jianyuan', name: '简远',
                description: '当一名角色发动“出牌阶段限一次”的技能后，你可以令其重铸若干张牌名字数为 X 的牌（X 为其本阶段使用的牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wangling_zu_zhongliu', name: '中流',
                description: '锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'wangyuanji', name: '王元姬', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'wangyuanji_shiyu', name: '识预',
                description: '每轮限一次，其他角色的回合开始时，你可以猜测其本回合使用的牌的类别，然后本回合结束时，你获得其X张牌并防止其本轮下一次对你造成的伤害（X为你猜对的类别数），然后你与其各对对方造成猜错数次1点伤害。若你均猜对，本轮此技能发动次数上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'wangyuanji_shuaijian', name: '率俭',
                description: '回合开始时或结束时，你可以令一名手牌区/装备区里牌数为全场最多的角色将此区域内的牌数弃置至不为全场最多，然后令一名角色摸弃牌数张牌/回复弃牌数点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'weifeng', name: '魏讽', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'weifeng_huozhong', name: '惑众',
                description: '出牌阶段限两次，你可以展示一张手牌并选择攻击范围内任意名其他角色，这些角色依次选择一项：1.获得一名不为其与你的角色一张牌；2.交给你一张牌。全部结算后，手牌数最多的其他角色展示手牌并将所有与你展示牌类型相同的牌置入牌堆顶。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'weifeng_zhuguo', name: '蛀国',
                description: '锁定技，每回合限三次，牌堆牌数量增加后，你从牌堆底摸两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'wukuang', name: '吴匡', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wukuang_lianzhu', name: '联诛',
                description: '出牌阶段各限一次，你可以将手牌数调整至1/3/5，然后本回合无法整理手牌且使用最中间的牌无距离与次数限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xinxianying', name: '辛宪英', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'xinxianying_caijian', name: '才鉴',
                description: '出牌阶段限一次，你可以与一名有手牌的其他角色各扣置一张手牌，你首先提问，问其一个只能用“是/否”回答的问题，回答的角色根据自己扣置的牌如实回答；然后其提问，轮流进行直至一方猜对对方扣置牌的牌名。猜对者获得双方扣置的牌并摸两张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xinxianying_jieji', name: '诫节',
                description: '出牌阶段限一次，你可以选择一名角色并选择一项：直到你的下个回合开始，当其下一次造成/受到伤害后，其弃置/摸两张牌，你摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xuhuang_sp', name: 'SP徐晃', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xuhuang_sp_changqu', name: '长驱',
                description: '你使用牌结算后，你可以观看一名手牌数为偶数的角色的手牌，然后你可以对其的上家或下家使用其中一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xumu', name: '徐母', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'xumu_xiaohuang', name: '嚣獚',
                description: '出牌阶段限一次或你造成伤害后，你可以对一名手牌数大于体力值的其他角色发动“挑衅”，若其因此使用【杀】，你下一次发动“严教”时额外亮出一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xumu_shegeng', name: '舌耕',
                description: '你受到伤害后，你可以对一名除伤害来源外的其他角色发动“严教”。若你因此获得的牌更多，你下一次发动“挑衅”时额外弃置一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'tiaoxin', name: '☆挑衅',
                description: '出牌阶段限一次，你可以选择一名攻击范围内含有你的角色，然后除非该角色对你使用一张【杀】，否则你弃置其一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xumu_yanjiao', name: '☆严教',
                description: '出牌阶段限一次，你可以选择一名其他角色并亮出牌堆顶的四张牌，令该角色将这些牌分成点数之和相等的两组并将这两组牌分配给你与其，然后将剩余未分组的牌置入弃牌堆。若未分组的牌数大于1，你本回合的手牌上限-1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'xuyou', name: '许攸', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'xuyou_chenglue', name: '成略',
                description: '转换技，出牌阶段限一次。阳：你可以摸一张牌，然后弃置两张手牌；阴：你可以摸两张牌，然后弃置一张手牌。若如此做，直到回合结束，你使用与弃置牌相同花色的牌无距离和次数限制。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xuyou_shicai', name: '恃才',
                description: '当你使用一张牌结算结束后，若此牌与你本回合使用过的牌类型均不同，你可以将此牌置于牌堆顶，然后摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xuyou_cunmu', name: '寸目',
                description: '锁定技，当你摸牌时，改为从牌堆底摸牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'zhangjiao_zhi', name: '志张角', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangjiao_zhi_zhongxin', name: '众信',
                description: '你使用非装备牌结算结束后，可令一名其他角色获得此牌并选择本回合未选择过的一项（每种牌名限一次）：1.令其交给你一张牌名不同的牌；2.令你获得其手牌中所有“众信”记录牌名的牌；3.令其本回合受到的伤害+1；4.强攻：记录一个基本牌名。【选择强攻时先执行强攻效果，然后依次执行其余选项，执行完毕后须选择除强攻外的一项将其删除；当选项仅剩强攻和另一项时无法选择强攻。】',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhangjiao_zhi_tianqi', name: '天启',
                description: '出牌阶段限一次，你可以选择一名角色，将其手牌中本回合被使用过牌名的牌置于其武将牌上，直到其下一次受到伤害。若其因此放置了众信记录牌名的牌或所有手牌，你可以令其将手牌摸至体力上限。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhongyan_zu', name: '族钟琰', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhongyan_zu_guangu', name: '观骨',
                description: '转换技，出牌阶段限一次，阳：你可以观看牌堆顶的至多四张牌；阴：你可以观看一名角色的至多四张手牌。然后你可以使用其中一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhongyan_zu_xiaoyong', name: '啸咏',
                description: '锁定技，当你于回合内首次使用牌名字数为X的牌时（X为上次发动“观骨”时观看的牌数），“观骨”视为未发动过。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhongyan_zu_baozu', name: '保族',
                description: '限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复1点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'zhouyu_mou', name: '谋周瑜', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhouyu_mou_zuifeng', name: '醉锋',
                description: '出牌阶段限X次（X为你的体力上限），你可以弃置一个花色的唯一手牌并选择一名角色，你观看其手牌并展示其中一张。若弃置牌与展示牌花色相同，你对其造成1点火焰伤害。其可以将此牌当【酒】对你使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhouyu_mou_guqu', name: '顾曲',
                description: '锁定技，你的回合内：被展示过的手牌称为“阙”；手牌中有“阙”的其他角色只能使用“阙”；当有“阙”被使用后，你摸两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xiahou_shang', name: '夏侯尚', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xiahoushang_wenfeng', name: '问锋',
                description: '出牌阶段限一次，你可令任意名其他角色各猜测你的手牌中是否有【杀】。然后你展示手牌，若你的手牌中：有【杀】，当你于此阶段内使用【杀】选择目标后，你令所有选择“否”的角色也成为此【杀】的目标；没有【杀】，你弃置所有选择“是”的角色的各一张牌。你摸 X 张牌（X 为猜错的角色数）',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 控制/控制距离（3 个）──

    {
        id: 'liufeng_jie', name: '界刘封', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liufeng_xiansi', name: '陷嗣',
                description: '①准备阶段，你可以将至多两名角色的各一张牌置于你的武将牌上，称为“逆”；②其他角色可以移去两张“逆”，视为对你使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'liufeng_qinling', name: '侵凌',
                description: '每回合限一次，你可以弃置一张牌，视为使用一张【杀】。若此【杀】造成了伤害，你摸一张牌，否则将你弃置的牌置为“逆”。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wenpin_jing', name: '文聘-竞', maxHp: 4, gender: 'male', kingdom: 'wei',
        // 与文聘（wenpin）共用 wenpin_zhenwei
        skills: [
            {
                id: 'wenpin_zhenwei', name: '镇卫',
                description: '锁定技，对方角色计算与其他己方角色的距离时，始终+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wenpin_yushou', name: '守御',
                description: '当一名体力值小于你的其他角色成为另一名其他角色使用【杀】或黑色锦囊牌的唯一目标时，你可以弃置一张牌并选择一项：1.摸一张牌，将此牌转移给你；2.令此牌无效，然后使用者于当前回合结束时重新获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'zhanghe_jie', name: '界张郃', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhanghe_jie_qiaobian', name: '巧变',
                description: '游戏开始时，你额外摸两张牌。回合结束时，若本回合你有阶段被跳过，你摸一张牌。你可以弃置一张手牌，跳过一个阶段（准备阶段和结束阶段除外）。若你以此法跳过了：摸牌阶段，你可以获得至多两名角色的各一张手牌；出牌阶段，你可以移动场上的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
        ],
    },

    // ── 控制/特殊控制（14 个）──

    {
        id: 'caofang', name: '曹芳', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caofang_zhaotu', name: '诏图',
                description: '每轮限一次，你可以将一张红色非锦囊牌当【乐不思蜀】使用，此回合结束后，目标执行一个手牌上限-2的额外回合。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caofang_jingju', name: '惊惧',
                description: '你可以将其他角色判定区里的一张牌移至你的判定区里，视为你使用一张基本牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caofang_weizhui', name: '危坠',
                description: '主公技，其他魏势力角色结束阶段，其可以将一张黑色手牌当【过河拆桥】对你使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE, commanderOnly: true,
            },
        ],
    },

    {
        id: 'caozhang', name: '曹彰', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caozhang_jiangchi', name: '将驰',
                description: '准备阶段，你可以选择至多两名角色，令其于本回合使用基本牌结算后翻面。若其中包含你，你可以摸三张牌或使用一张【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'caozhen_shi', name: '势曹真', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caozhen_shi_sifeng', name: '伺锋',
                description: '①结束阶段，你可以将牌堆顶三张牌以任意顺序置为“伺锋”，然后将这些牌分配并扣置在任意名其他角色的武将牌上。②其于回合内使用牌后，你移去其武将牌上的首张“伺锋”，若此牌与移去的“伺锋”颜色不同，其弃置一张手牌；③其回合结束时，若有“伺锋”未被移去，你选择一项：【1】获得其武将牌上的“伺锋”；【2】移去其剩余的“伺锋”，然后对该角色造成1点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'diaochan_shen', name: '神貂蝉', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'diaochan_shen_feihuo', name: '绯祸',
                description: '锁定技，每轮开始时，你令所有其他角色获得“迷朦”。若有角色“迷朦”可用次数大于2，其所有非锁定技失效。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'diaochan_shen_shenmei', name: '神魅',
                description: '每轮限一次，一名角色的出牌阶段开始时，你可与其各弃置任意牌，然后若：其弃置的牌不大于你；你弃置的牌包含♥或♠；你们为异性，每满足一项其“迷朦”可发动次数便+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'diaochan_shen_mimeng', name: '迷朦',
                description: '锁定技，每局游戏限0次，你使用牌指定目标时，改为由神貂蝉选择其视角内等量名此牌的合法的目标，然后其使用之（若其视角内没有合法目标则你继续使用），此牌结算后神貂蝉摸一张牌。当你每回合首次对神貂蝉造成伤害后，本技能可发动次数+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'huangchengyan', name: '黄承彦', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'huangchengyan_jiezhen', name: '解阵',
                description: '出牌阶段限一次，你可以令一名其他角色将其所有技能替换为“八阵”（锁定技、限定技、主公技除外），你的下个回合开始时或当其发动【八卦阵】进行判定后，其失去“八阵”并获得原技能，然后你获得其区域里的一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'huangchengyan_zecai', name: '择才',
                description: '限定技，一轮游戏结束时，你可以令一名其他角色获得技能“集智”直到下一轮游戏结束。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'huangchengyan_yinshi', name: '隐世',
                description: '锁定技，①当你受到属性伤害或锦囊牌造成的伤害时，防止此伤害；②当一名角色发动【八卦阵】进行判定时，你获得其生效的判定牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'panghong', name: '庞宏', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'panghong_pingzhi', name: '评骘',
                description: '转换技，出牌阶段限一次，你可以观看一名角色的手牌并展示其中一张，阳：你弃置此牌，视为其对你使用一张【火攻】，若未造成伤害，此技能本回合可再次发动；阴：若该角色可以使用此牌，其使用此牌，然后若此牌造成伤害，此技能本回合可再次发动。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'panghong_gangjian', name: '刚简',
                description: '锁定技，一名角色的回合结束时，若你本回合未受到过伤害，你摸X张牌（X为本回合被展示过的牌数，至多为5）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'renwan', name: '任婉', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            { id: 'renwan_juanji', name: '狷急', description: '出牌阶段每项限一次，你可以选择一项：1.与一名其他角色各回复X点体力，然后对你与其各造成X点伤害；2.弃置至多X名其他角色的各一张牌，然后翻面；3.摸X张牌，然后弃置等量张牌（X为你本回合发动此技能的次数）。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
            { id: 'renwan_renshuang', name: '纫霜', description: '锁定技，当你的体力值变为1时，你复原武将牌，然后你可以视为使用一张普通锦囊牌（每种牌名每轮限一次）。', type: SkillType.LOCKED, trigger: SkillTrigger.ON_HP_CHANGED },
        ],
    },

    {
        id: 'shixie', name: '士燮', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'shixie_bili', name: '避乱',
                description: '锁定技，其他角色对你使用牌后，本回合其他角色计算与你的距离+1，然后若你不在当前回合角色的攻击范围内，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'shixie_lixia', name: '礼下',
                description: '你使用基本牌或普通锦囊牌指定目标时，可为之增加或减少一个目标（每名角色每回合限一次），然后对应角色于下次使用此类别牌指定目标时选择一项：1.将手牌中的花色数调整至与你相同；2.增加你为目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'shixie_xiuwen', name: '修文',
                description: '主公技，锁定技，任意角色对你使用牌均可触发“避乱”；你对其他群势力角色发动“礼下”无次数限制。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD, commanderOnly: true,
            },
        ],
    },

    {
        id: 'xufuren', name: '徐夫人', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'xufuren_zhiro', name: '至柔',
                description: '你可以将【闪】当任意基本牌或普通锦囊牌使用，令你一个技能于你再使用X张牌之前或之后失效（X为此牌目标数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xufuren_donggang', name: '动刚',
                description: '锁定技，在你的回合内，你的手牌除目标外视为弃牌堆顶的基本牌或普通锦囊牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'yuanshu', name: '袁术', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yuanshu_qingding', name: '倾鼎',
                description: '锁定技，每回合限一次，当你摸牌、回复体力、造成伤害时，若你本轮已执行：仅一项，多执行一次；另两项，取消之；所有项，删除本行。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'zhanghu', name: '张虎', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhanghu_cuijian', name: '摧坚',
                description: '出牌阶段限一次，你可以选择一名有手牌的角色，若其手牌中有【闪】，其将所有【闪】和防具牌交给你，然后你交给其等量的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhanghu_tongyuan', name: '同援',
                description: '锁定技，①当你使用红色锦囊牌后，“摧坚”增加描述“若其没有【闪】，你摸两张牌”；②当你使用或打出红色基本牌后，你删去“摧坚”中“然后你交给其等量的牌”的描述。当以上两个效果均被触发后，你接下来使用红色普通锦囊牌不能被响应、使用红色基本牌可以额外指定一个目标。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhangxuan', name: '张璇', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            { id: 'zhangxuan_tongli', name: '同礼', description: '出牌阶段，当你使用牌指定目标后，若你本阶段使用过X张牌（X为你手牌中的花色数），你可以令此牌效果额外执行X次。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD },
            { id: 'zhangxuan_shezang', name: '奢葬', description: '每轮限一次，当你进入濒死状态时，或当其他角色于你的回合内进入濒死状态时，你可以从牌堆底开始依次获得每种花色的牌各一张。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING },
        ],
    },

    {
        id: 'zhugejin_mou', name: '谋诸葛瑾', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhugejin_mou_houde', name: '厚德',
                description: '当你于其他角色出牌阶段内第一次成为红色【杀】/黑色普通锦囊牌的目标后，你可以弃置你/其的一张牌，令此牌对你无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'zhugejin_mou_taozhou', name: '讨州',
                description: '出牌阶段，你可以选择一名有手牌的其他角色并选择一个不大于 3 的正整数（选择的数字其他角色不可见），令其交给你任意张手牌（至多三张），此技能失效直到接下来选择数字轮游戏开始。若其给出的牌数不小于你选择的数字，则你与其各摸一张牌，否则其下 X 次受到的伤害 +1（若 X 不小于 2，其获得技能“自矜”，X 为你选择的数字减去其给出的牌数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhugejin_mou_ziqing', name: '☆自矜',
                description: '锁定技，当你使用牌后，若此牌未造成过伤害，你弃置一张牌或失去 1 点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhugeliang_shi', name: '势诸葛亮', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhugeliang_shi_kongcheng', name: '空城',
                description: '你成为伤害类牌目标时，你可令此牌伤害+1，然后使用者选择一项1.此牌无效2.若你未因此受到伤害，其失去一点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'zhugeliang_shi_yuanlv', name: '远虑',
                description: '一名角色的回合结束时，若你本回合未受到伤害，你可以获得一张本回合内进入弃牌堆的牌（每轮每种牌名限一次）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    // ── 控制/拆牌控制（1 个）──

    {
        id: 'dengai_shan', name: '闪邓艾', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'dengai_shan_piqi', name: '辟奇',
                description: '出牌阶段限两次，你可以视为对一名其他角色使用【顺手牵羊】（两次目标不能为同一名）。此牌结算过程中目标及其相邻角色可令【闪】视为【无懈可击】直到本回合结束，然后你再视为对其及一名如此做的角色使用【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'dengai_shan_zhoushuo', name: '骤临',
                description: '锁定技，当你使用【杀】造成伤害时，若本回合开始时你不在受伤角色的攻击范围内，此伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    // ── 控制/攻击范围控制（1 个）──

    {
        id: 'zhugedan_shan', name: '闪诸葛诞', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhugedan_shan_zuozhan', name: '坐瞻',
                description: '游戏开始时，你选择你与两名其他角色，你的攻击范围+X（X为这些角色中最大的体力值且至多为5）。当“坐瞻”角色死亡后，你与一名“坐瞻”角色从弃牌堆中各获得两张牌名各不相同的基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'zhugedan_shan_cuibing', name: '摧冰',
                description: '锁定技，出牌阶段结束时，你将手牌摸或弃至与你攻击范围内的角色数相同。若你因此弃置牌，你弃置场上至多等量张牌，否则你跳过弃牌阶段。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'zhugedan_shan_langan', name: '阑干',
                description: '锁定技，当其他角色死亡后，你选择任意项：1.回复1点体力；2.摸两张牌。你每选择一项你的攻击范围-1（至多-X）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_KILLED,
            },
        ],
    },

    // ── 控制/伤害节奏（4 个）──

    {
        id: 'gongsundu', name: '公孙度', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            { id: 'gongsundu_zhenze', name: '震泽', description: '弃牌阶段开始时，你可以选择一项：1.令所有手牌数和体力值的大小关系与你不同的角色失去1点体力；2.令所有手牌数和体力值的大小关系与你相同的角色回复1点体力。', type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD },
            { id: 'gongsundu_anliao', name: '安辽', description: '出牌阶段限X次（X为己方角色数），你可以重铸一名角色的一张牌。', type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE },
        ],
    },

    {
        id: 'luotong_mou', name: '谋骆统', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luotong_mou_juce', name: '举策',
                description: '当你于回合内使用第一张基本牌或普通锦囊牌指定目标时，你可以多选择一名角色为目标。若如此做，该角色于其下个回合内使用第一张基本牌或普通锦囊牌时，额外选择你为目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'luotong_mou_kangming', name: '抗明',
                description: '当一张目标包含你的牌结算结束后，你摸一张牌并选择一项：1.展示一张本回合未以此法展示过的且可对使用者使用的【杀】或普通锦囊牌，视为对使用者使用之；2.摸两张牌，此技能失效直到你的回合开始或结束。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'yangfeng_mou', name: '谋杨奉', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'yangfeng_mou_zhuobo', name: '逐波',
                description: '每回合限一次，一名角色于其出牌阶段外造成伤害时，你可以失去1点体力并选择一项：1.你与其各摸两张牌；2.此伤害+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'yangfeng_mou_xieshi', name: '挟势',
                description: '其他角色的结束阶段，若你手牌数与本回合开始时不同，你将一张牌当做本回合进入弃牌堆的基本牌或单目标普通锦囊牌使用。若本回合你手牌变化数不小于此牌目标手牌变化数，此牌不可被响应',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'yangfeng_mou_qijue', name: '歧抉',
                description: '限定技，一名角色进入濒死状态时，你可以令其回复两点体力并摸两张牌，然后你将“逐波”中的“造成”改为“受到”；若该角色为你，你将“逐波”的触发条件修改为“你于回合外造成或受到伤害时”并且不再需要失去体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'yangwan_mou', name: '谋杨婉', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'yangwan_mou_mingxuan', name: '暝眩',
                description: '锁定技，出牌阶段开始时，若你有手牌且有未被“暝眩”记录的其他角色，你选择至多X张花色各不相同的手牌（X为场上未被“暝眩”记录的其他角色数），将这些牌随机交给等量名未被“暝眩”记录的其他角色（每名角色各一张牌）。然后依次令这些角色依次选择一项：1.对你使用一张【杀】，然后记录该角色；2.交给你一张牌，并令你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'yangwan_mou_xianchou', name: '陷仇',
                description: '当你受到其他角色造成的伤害后，你可以选择一名其他角色（伤害来源除外）并令其选择是否弃置一张牌，然后令其视为对伤害来源使用一张无距离次数限制的普通【杀】。若其选择是，则此牌结算完毕后，若此牌造成过伤害，其摸一张牌，你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    // ── 控制/封牌（1 个）──

    {
        id: 'caozhen_sp', name: 'SP曹真', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caozhen_sp_sidi', name: '司敌',
                description: '游戏开始时和结束阶段，你可以将一张非基本牌置于武将牌上，称为“司”。其他角色的出牌阶段开始时，你可以移去一张“司”，然后该角色于此阶段内不能使用或打出与此“司”颜色相同的牌。此阶段结束时，若其没有使用【杀】，视为对其使用一张【杀】；若其没有使用锦囊牌，你摸两张牌',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
        ],
    },

    // ── 防御/团队防御（3 个）──

    {
        id: 'caoang', name: '曹昂', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caoang_kangkai', name: '慷忾',
                description: '当一名角色成为【杀】的目标后，若你与其距离1以内，你可以摸一张牌，然后交给其一张牌并展示之。若此牌为装备牌，该角色可以使用此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'luji', name: '陆绩', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luji_huaiyu', name: '怀橘',
                description: '游戏开始时，你获得3个“橘”标记。（有“橘”的角色受到伤害时，其可以防止此伤害，然后移去一个“橘”；有“橘”的角色摸牌阶段额外摸一张牌）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
            {
                id: 'luji_yili', name: '遗礼',
                description: '出牌阶段开始时，你可以失去1点体力或移去1个“橘”，令一名其他角色获得“橘”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_ACTION_START,
            },
            {
                id: 'luji_zhenglun', name: '整论',
                description: '摸牌阶段开始时，若你的“橘”数量小于你的体力上限，你可以跳过此阶段并获得一个“橘”，然后将手牌摸至X（X为“橘”的数量）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'qinmi', name: '秦宓', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'qinmi_jianzheng', name: '谏征',
                description: '当其他角色使用【杀】指定目标时，若你在其攻击范围内且你不是目标，你可以将一张手牌置于牌堆顶，取消所有目标，然后若此【杀】不为黑色，你成为目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'qinmi_zhuandui', name: '专对',
                description: '当你使用【杀】指定其他角色为目标后/成为其他角色使用【杀】的目标后，你可以与其拼点，若你赢，其不能使用【闪】响应此【杀】/此【杀】对你无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'qinmi_tianbian', name: '天辩',
                description: '①当你拼点时，你可以改为用牌堆顶的一张牌拼点；②当你的拼点牌亮出后，若花色为♥，则点数视为K。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 防御/团队保护（16 个）──

    {
        id: 'caiwenji_jie', name: '界蔡文姬', maxHp: 3, gender: 'female', kingdom: 'qun',
        skills: [
            {
                id: 'caiwenji_jie_beige', name: '悲歌',
                description: '当一名角色受到【杀】造成的伤害后，你可以弃置一张牌，令其进行判定：♥，其回复1点体力；♦，其摸三张牌；♣，伤害来源弃置两张牌；♠，伤害来源翻面。若你因此判定过四种花色，你获得“曲终”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caiwenji_jie_duanchang', name: '断肠',
                description: '锁定技，当你死亡时，你选择一项：①杀死你的角色选择失去一个技能；②杀死你的角色弃置所有牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_KILLED,
            },
        ],
        // 悲歌判定过四种花色后获得
        grantedSkills: [
            {
                id: 'caiwenji_jie_qvzhong', name: '曲终',
                description: '每个结束阶段，你可以将你本回合弃置的一张牌当【杀】使用。你拥有此技能时，【悲歌】判定结果中的“其”与“伤害来源”互换。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'caoren_mou', name: '谋曹仁', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caoren_mou_jushou', name: '据守',
                description: '①出牌阶段限一次，若你的武将牌正面朝上，你可以翻面，然后你弃置至多两张牌并获得等量的“护甲”，若弃置的牌为装备牌，你可以改为使用之；②你可以将装备区里的一张牌当【无懈可击】使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'caoren_mou_jiewei', name: '解围',
                description: '①当你受到伤害后，若你的武将牌背面朝上，你可以选择一项：1.翻面；2.获得1点“护甲”；②当你的武将牌从背面翻至正面时，你摸等同于你“护甲”值的牌，并可以弃置一张牌，然后移动场上的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'chengpu_shi', name: '势程普', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'chengpu_shi_duzuo', name: '督佐',
                description: '当你不因此技能获得牌后，你可以令一名角色从牌堆或者弃牌堆中获得一张火【杀】。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'chengpu_shi_biqian', name: '蔽扦',
                description: '当一名角色受到【杀】造成的伤害时，你可以令你或者其将手牌数弃置至当前体力值（手牌数大于体力值方可选择），然后令此伤害-1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'chengyu', name: '程昱', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chengyu_shefu', name: '设伏',
                description: '结束阶段，你可以记录一个非装备牌的牌名，称为“伏兵”。你的回合外，当其他角色使用牌时，你可以移去一张记录名称相同的“伏兵”，令此牌无效并摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'chengyu_benyu', name: '贲育',
                description: '当你受到伤害后，若你的手牌数小于X，你可以将手牌摸至X张（至多摸至五）；若你的手牌数大于X，你可以将手牌数调整至X，对伤害来源造成1点伤害（X为伤害来源的手牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'chengyu_sp', name: 'SP程昱', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'chengyu_sp_shefu', name: '设伏',
                description: '结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'chengyu_sp_benyu', name: '贲育',
                description: '当你受到伤害后，若你的手牌数：小于X，你可以将手牌摸至X张；等于X，你可以令伤害来源所有技能无效直至本回合结束；若你的手牌数大于X，你可以将手牌数调整至X，对伤害来源造成1点伤害（X为伤害来源的手牌数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'dongyun', name: '董允', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'dongyun_bingzheng', name: '秉正',
                description: '出牌阶段结束时，你可以选择一名手牌数不等于体力值的角色并选择一项：1.令其弃置一张手牌；2.令其摸一张牌。然后若该角色的手牌数等于体力值，你摸一张牌，且可以交给其一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'dongyun_sheyan', name: '舍宴',
                description: '当你成为普通锦囊牌的目标时，你可以选择一名不为此牌唯一目标的角色，若其为此牌的目标，则此牌对其无效，否则其成为此牌的目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'liubei_shan', name: '闪刘备', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'liubei_shan_jishan', name: '积善',
                description: '每名角色的回合限一次，当一名其他角色受到伤害时，你可以失去1点体力并防止此伤害，然后你与其各摸一张牌。每名角色的回合限一次，当你造成伤害后，你可以在体力值最少的角色中选择一名因“积善”而防止过伤害的角色，令其回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'liubei_shan_zhenqiao', name: '振鞘',
                description: '锁定技，①你的攻击范围+1。②当你使用【杀】指定目标后，若你的武器栏中没有牌，你令此【杀】的结算执行两次。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'liuzhang_mou', name: '谋刘璋', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'liuzhang_mou_jutu', name: '据土',
                description: '①若你手牌数大于体力值，当你受到伤害时，你可以弃置一张红色牌防止该伤害；②每回合结束时，若你本回合未受到过伤害且手牌数小于等于体力值，你可以摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'liuzhang_mou_renshan', name: '仁善',
                description: '每回合限X次，你可以交给一名手牌数不大于你的其他角色一张牌（X为你的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wolong_jie', name: '界卧龙诸葛', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'wolong_jie_bazhen', name: '八阵',
                description: '锁定技，若你的装备区里没有防具牌，视为你装备着【八卦阵】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wolong_jie_huoji', name: '火计',
                description: '出牌阶段，你可以将一张红色手牌当【火攻】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wolong_jie_kanpo', name: '看破',
                description: '你可以将一张黑色手牌当【无懈可击】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'wolong_jie_cangzhuo', name: '藏拙',
                description: '游戏开始时，你可以选择并记录至多X个牌名（可以同时记录多个同一种牌名；X为己方阵营人数）。每当有其他角色于本轮使用“藏拙”记录的牌名时，你可以移去一个对应牌名的记录，然后你摸一张牌并令此牌无效。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_GAME_START,
            },
        ],
    },

    {
        id: 'xunyou_jie', name: '界荀攸', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xunyou_qice', name: '奇策',
                description: '出牌阶段限一次，你可以将所有手牌当任意一张普通锦囊牌使用。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xunyou_jie_zhiyu', name: '智愚',
                description: '当你受到伤害后，你可以摸一张牌并展示所有手牌，然后令伤害来源弃置一张手牌。若你的手牌颜色均相同，你获得弃置的牌且“奇策”的发动次数上限+1直到你的回合结束。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'yanghuiyu', name: '羊徽瑜', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'yanghuiyu_hongyi', name: '弘仪',
                description: '出牌阶段限一次，你可以选择一名其他角色，然后直到你的下个回合开始，当该角色造成伤害时，其进行一次判定，若结果为：红色，受伤角色摸一张牌；黑色，此伤害-1。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'yanghuiyu_quanfeng', name: '劝封',
                description: '限定技，①当一名其他角色死亡后，你可以失去技能“弘仪”，然后获得其武将牌上的技能。若如此做，你加1点体力上限并回复1点体力；②当你处于濒死状态时，你可以加2点体力上限并回复4点体力。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'yujin_mou', name: '谋于禁', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'yujin_mou_xiayuan', name: '狭援',
                description: '每轮限一次，当其他角色受到伤害后，若此次伤害令其失去了全部的“护甲”，你可以弃置两张手牌，令其重新获得失去的“护甲”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'yujin_mou_jieyue', name: '节钺',
                description: '结束阶段，你可以令一名其他角色获得1点“护甲”，然后其可以交给你一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'zhanghe_shan', name: '闪张郃', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhanghe_shan_qiongtu', name: '穷途',
                description: '群势力技，每回合限一次，你可视为使用一张【无懈可击】并摸一张牌。若此【无懈可击】生效，你将被响应牌置于你的武将牌上，否则，你将势力变更至魏，并获得武将牌上的所有牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD, kingdomOnly: 'qun',
            },
            {
                id: 'zhanghe_shan_xianzhu', name: '先著',
                description: '魏势力技，出牌阶段每个类型限一次，你可以弃置一张非伤害牌，视为使用一张不计入次数限制的【杀】。若此【杀】造成伤害，你可使用本次弃置的牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE, kingdomOnly: 'wei',
            },
        ],
    },

    {
        id: 'zhangjiao_shan', name: '闪张角', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'zhangjiao_shan_xiangru', name: '相濡',
                description: '当一名已受伤其他角色/你受到致命伤害时，你/已受伤其他角色可以交给伤害来源一张牌防止此伤害，然后本回合发动此技能改为弃置两张。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhangjiao_shan_wudao', name: '悟道',
                description: '觉醒技，当一名角色进入濒死状态时，若你没有手牌，你加1点体力上限并回复1点体力，获得“惊雷”并修改“相濡”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'zhangjiao_shan_jinglei', name: '惊雷',
                description: '准备阶段或当有角色死亡后，你可以选择一名角色，然后你令任意名手牌数之和小于其的角色各对其造成1点雷电伤害。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhenji_shan', name: '闪甄姬', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhenji_shan_jixiang', name: '济乡',
                description: '回合内每种牌名限一次，当一名其他角色需要使用或打出一张基本牌时，你可以弃置一张牌令其视为使用或打出之，然后你摸一张牌并令“称贤”于此阶段可发动次数+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhenji_shan_chengxian', name: '称贤',
                description: '出牌阶段限两次，你可以将一张手牌当一张本回合未以此法使用过的普通锦囊牌使用，目标由你选择且数量最多为原卡牌的合法目标数。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhupeilan', name: '朱佩兰', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'zhupeilan_cilv', name: '辞虑',
                description: '当你成为普通锦囊牌的目标后，你可以摸此技能剩余选项数张牌，然后若你的手牌数大于体力上限，你选择一项并移除之：1.令此牌对你无效；2.防止此牌造成的伤害；3.于此牌结算结束后获得之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'zhupeilan_tongdao', name: '痛悼',
                description: '限定技，当你处于濒死状态时，你可以令一名角色重置其当前武将牌上的技能；若该角色不为你，你将体力值回复至与其相同。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    // ── 防御/肉盾（27 个）──

    {
        id: 'caochong_jie', name: '界曹冲', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'caochong_chengxiang', name: '称象',
                description: '当你受到1点伤害后，你可以亮出牌堆顶的四张牌，获得其中任意张点数之和不大于13的牌。若你以此法获得的牌点数之和为13，你下一次发动此技能亮出的牌数+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'caochong_renxin', name: '仁心',
                description: '当其他角色进入濒死状态时，你可以翻面并弃置一张装备牌，令其将体力回复至1点。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'chunyuqiong_mou', name: '谋淳于琼', maxHp: 5, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'chunyuqiong_mou_lingshu', name: '领戍',
                description: '①若你当前回合没有造成或受到过伤害，你可以将一张非基本牌当基本牌使用或打出；②你每回合首次造成或受到伤害后，可随机获得一张本回合进入弃牌堆的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'chunyuqiong_mou_wankang', name: '顽抗',
                description: '当你进入濒死状态时，你可以回复1点体力，然后获得一个“抗”并摸两张牌。若如此做，此回合结束时，你可对本回合对你造成伤害的角色使用任意张【杀】，每使用一张【杀】移去一个“抗”（若有一名伤害来源死亡则移去所有“抗”）。停止使用【杀】后若仍然有“抗”，则你阵亡。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'dengai_sp', name: 'SP邓艾', maxHp: 6, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'dengai_sp_juntun', name: '军屯',
                description: '锁定技，当你一回合失去共至少 X 张牌后（X 为你体力上限与额定摸牌数之差，X 须为正），你将额定摸牌数调整为 X，体力上限 +1，本回合不能使用牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'dongzhuo', name: '界董卓', maxHp: 8, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'dongzhuo_jiuse', name: '酒色',
                description: '你可以将一张手牌或一名女性角色装备区里的一张牌当【酒】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'dongzhuo_hengzheng', name: '横征',
                description: '摸牌阶段，若你没有手牌或体力值为1，你可以放弃摸牌，改为获得每名其他角色区域内的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'dongzhuo_banghuai', name: '崩坏',
                description: '锁定技，结束阶段，若你不是全场体力值最低的角色，你选择一项：1.失去1点体力；2.减1点体力上限。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'dongzhuo_baonue', name: '暴虐',
                description: '主公技，当其他群势力角色造成伤害后，其可以进行一次判定，若结果为♠️，你回复1点体力。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT, commanderOnly: true,
            },
        ],
    },

    {
        id: 'fuqian', name: '傅佥', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'fuqian_pojiang', name: '破降',
                description: '出牌阶段限一次，你可以交给一名其他角色一张牌并摸三张牌，然后你移去所有“绝”并失去1点体力（你以此法获得的牌本回合不计入你的手牌上限）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'fuqian_jueyong', name: '绝勇',
                description: '锁定技，①当你成为一张不因“绝勇”使用的非转换且非虚拟的牌（【桃】和【酒】除外）指定的目标时，若你是此牌的唯一目标且此时“绝”的数量小于你的体力值，你取消之，然后将此牌置于你的武将牌上，称为“绝”。②结束阶段，若你有“绝”，则按照置入顺序从前到后依次结算“绝”，令其原使用者对你使用此牌（若此牌使用者不在场，则将此牌置入弃牌堆）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'huaman', name: '花鬘', maxHp: 3, gender: 'female', kingdom: 'shu',
        skills: [
            {
                id: 'huaman_xiangzhen', name: '象阵',
                description: '锁定技，①【南蛮入侵】对你无效；②【南蛮入侵】结算结束后，若此牌造成过伤害，你与伤害来源各摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'huaman_fangzong', name: '芳踪',
                description: '锁定技，①你使用伤害类卡牌不能对你攻击范围内的角色为目标；②攻击范围内含有你的其他角色使用伤害类卡牌时，不能指定你为目标；③结束阶段，你将手牌摸至X张（X为场上存活人数）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'huaman_xizhan', name: '嬉战',
                description: '锁定技，其他角色的回合开始时，你选择一项：【1】弃置一张牌令你本回合“芳踪”失效；【2】失去1点体力。若你以此法弃置的牌的花色为：【♠️】令其视为使用一张【酒】；【♥️】你视为使用一张【无中生有】;【♣️】你视为对其使用一张【铁索连环】；【♦️】你视为对其使用一张【火杀】。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'liuling', name: '刘伶', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'liuling_shizui', name: '酾醉',
                description: '每回合限一次。当你成为基本牌或普通锦囊牌的目标后，你可以弃置一张牌，然后视为使用一张【酒】。若你弃置的牌与其使用的牌花色相同，则此牌对你无效：若你弃置的牌为♣️，则你获得其使用的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'liuling_xiaoye', name: '啸野',
                description: '一名角色的结束阶段开始时，若你于当前回合内使用过【酒】，则你可以视为使用一张其于本回合内使用过的【杀】或普通锦囊牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'luotong', name: '骆统', maxHp: 3, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'luotong_renzheng', name: '仁政',
                description: '锁定技，当一次伤害结算结束后，若此次伤害被减少或防止过，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'luotong_jinjian', name: '进谏',
                description: '当你造成/受到伤害时，你可以令此伤害+1/-1，然后你本回合下一次造成/受到伤害时，你不能发动此技能且此伤害-1/+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
        ],
    },

    {
        id: 'luyusheng', name: '陆郁生', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'luyusheng_runwei', name: '润微',
                description: '已受伤角色的弃牌阶段开始时，你可以选择一项：1.令其摸一张牌且此阶段手牌上限-1；2.令其弃置一张牌且此阶段手牌上限+1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'luyusheng_cangxin', name: '藏心',
                description: '锁定技，摸牌阶段开始时，你展示牌堆底三张牌并摸等于其中♥牌数张牌。当你受到伤害时，你展示牌堆底三张牌并弃置其中任意张牌，若包含♥牌，防止此伤害。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
        ],
    },

    {
        id: 'lvdai', name: '吕岱', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'lvdai_qinguo', name: '勤国',
                description: '当你于出牌阶段内①体力值②手牌数③攻击范围④可使用【杀】的次数变化时，可改为另一项并删除之直至本回合结束，然后原项数值+1；仅存一项时，你减少1点体力上限并重置该技能。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'menghuo_jie', name: '界孟获', maxHp: 4, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'menghuo_jie_huoshou', name: '祸首',
                description: '锁定技，【南蛮入侵】对你无效；当其他角色使用【南蛮入侵】指定目标后，你代替其成为此牌造成的伤害的来源。当其他角色受到【南蛮入侵】造成的伤害时，你可以弃一张牌令此伤害+1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'menghuo_jie_zaiqi', name: '再起',
                description: '弃牌阶段结束时，你可以令至多X名角色各选择一项（X为本回合置入弃牌堆的红色牌数量）：1.摸一张牌；2.令你回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'taoqian', name: '陶谦', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'taoqian_zhaohe', name: '招祸',
                description: '锁定技，当其他角色进入濒死状态时，若你的体力上限大于1，你将体力上限减至1点，然后你摸减少的上限数张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'taoqian_yixiang', name: '义襄',
                description: '每回合限一次，当你成为一名体力值大于你的角色使用牌的目标后，你可以从牌堆中随机获得一张你没有的基本牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'taoqian_yirang', name: '揖让',
                description: '出牌阶段限一次，你可以将若干张非基本牌交给一名其他角色，然后若其体力上限大于你，将体力上限增至与该角色相同并回复X点体力（X为你给出的牌数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'wangai', name: '王皑', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [{
            id: 'wangai_qinli', name: '勤励',
            description: '准备阶段或当你受到1点伤害后，你摸一张牌。每回合结束时，你可将所有“勤励”牌置入弃牌堆，对当前回合角色造成1点伤害；若你因此失去所有手牌，改为对其造成等量伤害。',
            type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
        }],
    },

    {
        id: 'wangyi_jie', name: '界王异', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'wangyi_jie_zhenlie', name: '贞烈',
                description: '当你成为其他角色使用【杀】或普通锦囊牌的目标后，你可以失去1点体力，令此牌对你无效，然后你选择一项：1.获得其一张牌；2.于本回合的结束阶段发动一次“秘计”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'wangyi_jie_miji', name: '秘计',
                description: '结束阶段，你可以摸X张牌（X为你已损失的体力值），然后可以将至多等量的牌交给其他角色。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
    },

    {
        id: 'wenpin_sp', name: 'SP文聘', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'wenpin_sp_bibu', name: '庇部',
                description: '当你距离1以内的角色每回合首次成为不为你使用的【杀】或普通锦囊牌的唯一目标时，你可以弃置一张牌，将此牌的目标改为你',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
            {
                id: 'wenpin_sp_jintang', name: '金汤',
                description: '一名角色的回合结束时，每达成一项，你便摸一张牌：1.本回合没有其他角色受到过伤害；2.你的手牌数不小于体力值。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'wutugu', name: '兀突骨', maxHp: 15, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'wutugu_ranshang', name: '燃殇',
                description: '锁定技，①当你受到1点火焰伤害后，你获得1个“燃”标记；②结束阶段，你失去X点体力（X为你的“燃”标记数），然后若X大于2，你减2点体力上限并摸两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'wutugu_hanyong', name: '悍勇',
                description: '当你使用【南蛮入侵】【万箭齐发】或【杀】指定目标后，你可以选择一项：1.摸两张牌；2.令此牌造成的伤害+1。背水：获得一个“燃”。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'xiahoudun_mou', name: '谋夏侯惇', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xiahoudun_mou_ganglie', name: '刚烈',
                description: '当你受到伤害后，你可以执行一项：1.弃置你或伤害来源的一张牌，若此牌为黑色，你执行选项2；2.对伤害来源造成1点伤害，若你与其手牌数相同，你执行选项1。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'xiahoudun_mou_qingjian', name: '清俭',
                description: '每轮每名角色限一次，当一名角色的仅一张牌被弃置后，你可以令其获得之，然后你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'yanyan_jie', name: '界严颜', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'yanyan_jie_juzhan', name: '拒战',
                description: '当你成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌。当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    {
        id: 'zhangchunhua_jie', name: '界张春华', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhangchunhua_jueqing', name: '绝情',
                description: '每当你造成或受到伤害后，你可以弃置伤害来源和受伤害角色各一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhangchunhua_shangshi', name: '伤逝',
                description: '当你的手牌数小于X时，你可以将手牌摸至X张（X为你已损失的体力值）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'zhangchunhua_jianmie', name: '翦灭',
                description: '出牌阶段限一次，你可以与一名其他角色同时在红色或黑色中选择一种颜色，你与其各弃置此颜色的所有手牌，然后弃牌数较多的角色视为对弃牌数较少的角色使用一张【决斗】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhangchunhua_sp', name: 'SP张春华', maxHp: 3, gender: 'female', kingdom: 'wei',
        skills: [
            {
                id: 'zhangchunhua_sp_jueqing', name: '绝情',
                description: '当你造成伤害时，你可以失去等量的体力。若如此做，此伤害值翻倍。伤害结算完毕后，修改“绝情”为“锁定技，你即将造成的伤害视为失去体力”',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_DEALT,
            },
            {
                id: 'zhangchunhua_shangshi', name: '伤逝',
                description: '当你的手牌数小于X时，你可以将手牌摸至X张（X为你已损失的体力值）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'zhangte', name: '张特', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhangte_kuangcheng', name: '诳城',
                description: '当你受到其他角色对你造成的伤害时，你可以令其观看你若干张手牌并令其选择一项：1.获得这些牌中的一张，防止此伤害，然后本阶段你不能再对其发动此技能；2.交给你一张与这些牌类别均不同的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhangte_liangzi', name: '量资',
                description: '出牌阶段限一次，你可以弃置一张手牌，随机获得此牌类别外的牌各一张。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'zhangte_shanyuan', name: '缮垣',
                description: '若你手中：锦囊牌最多，你使用非伤害牌指定唯一目标后，可对其造成1点伤害；装备牌最多，你使用基本或普通锦囊牌可以指定攻击范围内所有角色为目标；基本牌最多，你可以将两张手牌当【顺手牵羊】使用（不能使用本回合此前发动本技能时已用过的花色）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhaoyun_jie', name: '界赵云', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhaoyun_jie_jiezhan', name: '竭战',
                description: '其他角色的出牌阶段开始时，若其在你攻击范围内，你可以摸一张牌，然后其视为对你使用一张无距离限制的普通【杀】（计入【杀】的使用次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
            {
                id: 'zhaoyun_jie_longjin', name: '龙烬',
                description: '觉醒技，当你进入濒死状态时，你将体力回复至2点，此后的五个回合，你视为拥有技能“龙胆”和“冲阵”，且你计算与其他角色的距离视为1。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'zhonghui_jie', name: '界钟会', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhonghui_quanji', name: '权计',
                description: '当你造成或受到1点伤害后，你可以摸一张牌并令当前回合角色将一张手牌置于你的武将牌上，称为“权”（你的手牌上限增加“权”的数量）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'zhonghui_zili', name: '自立',
                description: '觉醒技，一名角色的准备阶段，若“权”的数量不小于3，你选择一项：1.回复1点体力；2.摸两张牌。若如此做，你减1点体力上限，获得技能“排异”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        grantedSkills: [
            {
                id: 'zhonghui_paiyi', name: '排异',
                description: '出牌阶段限一次，你可以移去一张“权”，选择一名角色并选择一项：1.令其摸两张牌；2.对其造成1点伤害。然后若其手牌数大于你，你执行另一项并将本技能于本阶段内改为限两次。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'zhoubuyi', name: '周不疑', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhoubuyi_shiji', name: '十计',
                description: '一名角色的结束阶段，若其本回合未造成过伤害，你可以声明一种普通锦囊牌的牌名（没有目标角色与默认目标为自己的牌除外，每种牌名每轮限一次），然后其可以将一张牌当你声明的牌使用（其不能指定自己为目标）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'zhoubuyi_silun', name: '四论',
                description: '准备阶段，或当你受到伤害后，你可以摸四张牌，然后依次重复以下操作四次：将一张牌置于场上、牌堆顶或牌堆底（装备区里牌数因此变化的角色复原其武将牌）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'zhoutai', name: '周泰', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhoutai_buqu', name: '不屈',
                description: '锁定技，当你处于濒死状态时，将牌堆顶的一张牌置于你的武将牌上，称为“创”。若此牌点数与已有的“创”均不相同，则你将体力回复至1点，否则你将此“创”置入弃牌堆（若你的武将牌上有“创”，你的手牌上限为“创”数）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'zhoutai_fenji', name: '奋激',
                description: '当一名角色被另一名角色弃置或获得而失去手牌后，你可以失去1点体力，令该角色摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'zhugedan', name: '诸葛诞', maxHp: 4, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'zhugedan_gongao', name: '功獒',
                description: '锁定技，每当一名其他角色首次进入濒死时，你增加一点体力上限，然后回复一点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'zhugedan_juyi', name: '举义',
                description: '觉醒技，准备阶段开始时，若你已受伤且体力上限大于存活角色数，你须将手牌摸至体力上限，然后获得技能“崩坏”和“威重”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
        grantedSkills: [
            {
                id: 'zhugedan_benghuai', name: '崩坏',
                description: '锁定技，结束阶段，若你的体力值不为最小，你失去1点体力或减1点体力上限。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'zhugedan_weizhong', name: '威重',
                description: '锁定技，当你的体力上限变化时，你摸两张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_HP_CHANGED,
            },
        ],
    },

    {
        id: 'zhuji_sp', name: 'SP朱绩', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'zhuji_sp_shizun', name: '事尊',
                description: '每回合限一次，其他角色使用的目标不包括你的基本或普通锦囊牌结算后，你可选择一项执行：1、弃置1张装备牌，然后令此牌额外结算1次；2、失去1点体力，然后你视为使用此牌；3、回复1点体力，然后令此牌目标视为对你使用此牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhuji_sp_chengye', name: '承业',
                description: '觉醒技，每个回合结束时，若你装备区的牌数不是场上唯一最多且你已受伤，你加1点体力上限并回复1点体力，然后从牌堆或弃牌堆中随机使用装备牌至你装备区的牌数为场上最多，然后你获得“胆卫”。',
                type: SkillType.AWAKENED, trigger: SkillTrigger.ON_TURN_END,
            },
        ],
        grantedSkills: [
            {
                id: 'zhuji_sp_danwei', name: '☆胆卫',
                description: '每回合你首次成为一名角色使用的牌的目标时，你可摸此牌目标数张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    // ── 回复（10 个）──

    {
        id: 'chengpu_jie', name: '界程普', maxHp: 4, gender: 'male', kingdom: 'wu',
        skills: [
            {
                id: 'chengpu_jie_chunlao', name: '醇醪',
                description: '当你或与你相邻的角色的【杀】因弃置而置入弃牌堆后，你将此【杀】置于你的武将牌上，称为“醇”（你至多拥有九张“醇”；当一名角色处于濒死状态时，你可以移去X张“醇”，令该角色视为使用一张【酒】，X为你本轮以此法使用【酒】的次数）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'chengpu_jie_yinjian', name: '殷鉴',
                description: '当有至少两张牌不因使用或打出一次性进入弃牌堆时，你可以摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
        ],
    },

    {
        id: 'huatuo_jie', name: '界华佗', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'huatuo_jijiu', name: '急救',
                description: '你的回合外，你可以将一张红色牌当【桃】使用。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'huatuo_jie_qingnang', name: '青囊',
                description: '出牌阶段限一次，你可以弃置一张手牌，令一名角色回复1点体力。若你弃置的牌为红色，你本阶段可以再次发动此技能（每名角色每阶段限一次）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'huatuo_jie_puji', name: '普济',
                description: '当你对一名角色使用【桃】后，你令目标角色选择是否重铸一张黑色牌，然后其可以展示所有手牌，若均为红色，你摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'jiangwan_jing', name: '蒋琬-竞', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'jiangwan_jing_shengxi', name: '生息',
                description: '一名角色回合结束时，若其已受伤，你可以弃置其X张牌，然后其回复1点体力（X为其已损失的体力值）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_TURN_END,
            },
            {
                id: 'jiangwan_jing_shoucheng', name: '守成',
                description: '当一名角色于其出牌阶段外失去最后的手牌后，你可以令其摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DISCARD,
            },
            {
                id: 'jiangwan_jing_jincui', name: '尽瘁',
                description: '限定技，出牌阶段，你可以与一名其他角色交换位置且你失去X点体力（X为你当前体力值-本局发动“生息”的次数，X不小于0。统率三军模式中，此调整不影响行动顺序）。',
                type: SkillType.LIMITED, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'mizhu', name: '糜竺', maxHp: 3, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'mizhu_ziyuan', name: '资援',
                description: '出牌阶段限一次，你可以交给一名其他角色若干张点数之和为13的牌，然后该角色回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'mizhu_jujia', name: '巨贾',
                description: '锁定技，①你的手牌上限+X；②游戏开始时，你多摸X张牌（X为你的体力上限）。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
            },
        ],
    },

    {
        id: 'simalang', name: '司马朗', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'simalang_xinghua', name: '兴化',
                description: '锁定技，当你不因此技能而回复 1 点体力后，你摸两张牌；当你不因此技能而一次性摸至少两张牌后，你回复 1 点体力。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_HP_CHANGED,
            },
            {
                id: 'simalang_quji', name: '去疾',
                description: '出牌阶段限一次，你可以弃置两张牌，若包含黑色牌，你失去 1 点体力，然后令至多 X 名角色各回复 1 点体力（X 为你当前的体力值）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    {
        id: 'sunshangxiang_jie', name: '界孙尚香', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'sunshangxiang_jie_jieyin', name: '结姻',
                description: '出牌阶段限一次，你可以选择一名男性角色，然后你弃置一张手牌或将一张装备牌置入其装备区。若如此做，你与其之中体力值较高的角色摸一张牌，体力值较低的角色回复1点体力。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'sunshangxiang_jie_xiaoji', name: '枭姬',
                description: '当你失去装备区里的一张牌后，你可以摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_LOSE_EQUIP,
            },
        ],
    },

    {
        id: 'wuguotai_jie', name: '界吴国太', maxHp: 3, gender: 'female', kingdom: 'wu',
        skills: [
            {
                id: 'wuguotai_jie_ganlu', name: '甘露',
                description: '出牌阶段限一次，你可以令两名角色交换装备区里的牌，然后若他们装备区里的牌数之差大于X（X为你已损失的体力值），你弃置两张手牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'wuguotai_jie_buyi', name: '补益',
                description: '当一名角色进入濒死状态时，你可以展示其一张手牌，然后若此牌不为基本牌，该角色弃置此牌并回复1点体力。若其因此弃置了最后的手牌，其摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DYING,
            },
        ],
    },

    {
        id: 'xuncan_zu', name: '族荀粲', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'xuncan_zu_fushen', name: '熨身',
                description: '出牌阶段限一次，你可以令一名其他角色回复 1 点体力，然后选择一项：1.其视为对你使用一张冰【杀】；2.视为对其使用一张冰【杀】。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'xuncan_zu_shangshen', name: '伤神',
                description: '当每回合第一次有角色受到属性伤害后，你可以执行一次【闪电】判定，令其将手牌摸至四张。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'xuncan_zu_fenchai', name: '分钗',
                description: '锁定技，若首次成为你技能目标的异性角色存活，你的判定牌视为♥️，否则视为♠️。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xuncan_zu_daojie', name: '蹈节',
                description: '锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去 1 点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    {
        id: 'zhaoyun_shan', name: '闪赵云', maxHp: 4, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhaoyun_shan_longlin', name: '龙临',
                description: '当其他角色于其出牌阶段内第一次使用【杀】指定目标后，你可以弃置一张牌，令此【杀】无效。若如此做，其可以视为对你使用一张【决斗】，然后当你以此法造成伤害后，其本阶段使用的下一张牌只能指定自己为目标。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'zhaoyun_shan_zhendan', name: '镇胆',
                description: '①你可以将一张非基本手牌当任意一张基本牌使用或打出（你本轮使用过的基本牌除外）；②当你受到伤害后，或每轮结束时，你摸X张牌，然后本轮此技能失效（X为本轮所有角色执行过的回合数且至多为5）。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
        ],
    },

    {
        id: 'zhaoyun_shen', name: '神赵云', maxHp: 2, gender: 'male', kingdom: 'shu',
        skills: [
            {
                id: 'zhaoyun_shen_juejing', name: '绝境',
                description: '锁定技，①你的手牌上限+2；②当你进入或脱离濒死状态时，你摸一张牌。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_DYING,
            },
            {
                id: 'zhaoyun_shen_longhun', name: '龙魂',
                description: '你可以将一至两张花色相同的牌当对应牌使用或打出：♥当【桃】；♦当火【杀】；♣当【闪】；♠当【无懈可击】。若你以此法转化了两张：红色牌，此牌使用时回复值或伤害值+1；黑色牌，你弃置当前回合角色的一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 谋许攸 ──
    {
        id: 'xuyou_mou', name: '谋许攸', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'xuyou_mou_mouyou', name: '谟猷',
                description: '当你每回合累计使用两张牌结算结束后，你可以摸三张牌且你本回合使用牌无距离限制，然后弃置一种花色的手牌。若你的手牌包含的类别数小于3，你本回合：使用下一张基本牌无次数限制，使用下一张锦囊牌不能被响应。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
            {
                id: 'xuyou_mou_shiao', name: '恃傲',
                description: '锁定技，当你的非装备牌进入弃牌堆时，若此牌：被使用且造成过伤害/被弃置而进入弃牌堆，本回合你摸牌时，摸牌数+1/-1。',
                type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 谋董昭 ──
    {
        id: 'dongzhao_mou', name: '谋董昭', maxHp: 3, gender: 'male', kingdom: 'wei',
        skills: [
            {
                id: 'dongzhao_mou_shunji', name: '顺机',
                description: '每轮每名角色限一次，当一名角色受到伤害后，你可摸至多两张牌，然后交给其等量张牌。若你因此失去了一个牌名的所有牌（每个牌名限一次），你对其造成一点伤害。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DAMAGE_RECEIVED,
            },
            {
                id: 'dongzhao_mou_yishi', name: '移势',
                description: '出牌阶段限一次，你可保留手牌中每个花色各一张牌并展示，将其余牌置入弃牌堆，然后移动场上的一张牌。若你未因此失去手牌，直到你的下个回合开始，你不因使用失去与移动牌花色相同的牌后，摸一张牌。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
        ],
    },

    // ── 郭图 ──
    {
        id: 'guotu', name: '郭图', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'guotu_qushi', name: '趋势',
                description: '出牌阶段限一次，你可以摸一张牌，然后将一张手牌扣置于一名其他角色的武将牌上，称为“趋”（一名武将牌上有“趋”的角色的结束阶段，其移去该“趋”，然后若其本回合使用过与“趋”类型相同的牌，你摸X张牌，X为其本回合使用牌指定过的目标数且至多为5）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'guotu_weijie', name: '诿解',
                description: '每回合限一次，当你于回合外需要使用或打出基本牌时，你可以弃置一名距离为1的其他角色的一张手牌，若此牌与你需要使用或打出的牌牌名相同，你视为使用或打出之。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },

    // ── 逄纪 ──
    {
        id: 'pangji', name: '逄纪', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'pangji_biguo', name: '愎果',
                description: '摸牌阶段结束时，你可弃置一张牌，改为从牌堆中展示并获得每个类型的牌各一张。然后你本回合成为牌的目标后，你可以迸点，没赢的角色本回合不能使用或打出与双方迸点牌类型相同的牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_DRAW_CARDS,
            },
            {
                id: 'pangji_douyu', name: '斗誉',
                description: '你的迸点牌亮出前，你可以与对方交换迸点牌，若你赢，你摸两张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
            },
        ],
    },

    // ── 谋田丰 ──
    {
        id: 'tianfeng_mou', name: '谋田丰', maxHp: 3, gender: 'male', kingdom: 'qun',
        skills: [
            {
                id: 'tianfeng_mou_zhijian', name: '执谏',
                description: '出牌阶段限一次，你可以摸3-X张牌并交给一名其他角色一张牌，此牌称为“谏”至其下个回合结束时或其使用了“谏”。然后若其使用的下一张牌不为“谏”，你可再对其发动此技能（X为此技能本回合此前已发动次数）。',
                type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
            },
            {
                id: 'tianfeng_mou_xiaojie', name: '效竭',
                description: '当你成为【杀】的目标后，你可令你不可响应之。若如此做，你于此【杀】结算完毕后，视为使用你使用的上一张普通锦囊牌或摸一张牌。',
                type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USED_AS_TARGET,
            },
        ],
    },
];

/** 没有对应武将的衍生技：斗地主的地主技，开局由模式直接授予 */
const MODE_GRANTED_SKILL_DEFS: SkillDefinition[] = [
    {
        id: 'doudizhu_feiyang', name: '飞扬',
        description: '判定阶段开始时，若你的判定区内有牌，你可以弃置两张手牌，然后弃置自己判定区内的一张牌。每回合限一次。',
        type: SkillType.ACTIVE, trigger: SkillTrigger.ON_JUDGE,
    },
    // 欢乐成双 4 号位限定技：与斗地主【飞扬】同名但时机、限次口径不同，独立 id
    {
        id: 'huanle_feiyang', name: '飞扬',
        description: '限定技，准备阶段，若你的判定区内有牌，你可以弃置两张手牌，然后弃置判定区内的一张牌。',
        type: SkillType.LIMITED, trigger: SkillTrigger.ON_TURN_START,
    },
    {
        id: 'doudizhu_bahu', name: '跋扈',
        description: '锁定技，准备阶段，你摸一张牌。出牌阶段，你使用【杀】的次数上限+1。',
        type: SkillType.LOCKED, trigger: SkillTrigger.ON_TURN_START,
    },
    {
        id: 'doudizhu_qiangyi', name: '强易',
        description: '整局游戏每个角色限一次，你可以获得一名其他角色的一张手牌，然后交给其一张牌。',
        type: SkillType.ACTIVE, trigger: SkillTrigger.ACTIVE,
    },
    // 势桓阶【共谋】授予的通用“看破”（本作只有界卧龙诸葛原生持有 wolong_jie_kanpo；
    // 授予时写基础 id wolong_kanpo，这里补上定义，界面与技能文本才能按 id 查到）
    {
        id: 'wolong_kanpo', name: '看破',
        description: '你可以将一张黑色手牌当【无懈可击】使用。',
        type: SkillType.PASSIVE, trigger: SkillTrigger.ON_USE_CARD,
    },
    // 燔心（SP诸葛亮）授予的技能：按神吕布的【狂暴】【无谋】实现
    {
        id: 'shenlvbu_kuangbao', name: '狂暴',
        description: '锁定技，游戏开始时，你获得2个“暴怒”标记；每当你造成或受到1点伤害后，你获得1个“暴怒”标记。',
        type: SkillType.LOCKED, trigger: SkillTrigger.ON_GAME_START,
    },
    {
        id: 'shenlvbu_wumou', name: '无谋',
        description: '锁定技，当你使用非延时类锦囊牌时，你须弃1个“暴怒”标记，否则此牌无效。',
        type: SkillType.LOCKED, trigger: SkillTrigger.ON_USE_CARD,
    },
]

/** 觉醒/转化获得、未挂在武将原生技能列表里的技能（仅用于展示与查询） */
export const GRANTED_SKILL_DEFS: SkillDefinition[] = [
    ...GENERALS.flatMap((general) => general.grantedSkills ?? []),
    ...MODE_GRANTED_SKILL_DEFS,
]

/**
 * 同名但机制不同的变体使用独立基 id，不参与 `_jie` / `_jing` 归一。
 */
export const SEPARATE_BASE_SKILL_IDS: ReadonlySet<string> = new Set([
    'fazheng_jie_xuanhuo',
    'sundeng_jie_kuangbi',
    // 界甘宁【奇袭】与甘宁的「黑牌当过河拆桥」机制不同（限一次 + 弃黑牌复原），走独立基 id
    'ganning_jie_qixi',
    // 界公孙渊【怀异】含「一种颜色 → 摸一张 + 本阶段改为限两次」分支，机制独立，走独立基 id
    'gongsunyuan_jie_huaiyi',
    // 闪王濬【乘流】是准备阶段的循环点伤/火杀，与本体弃牌阶段换手牌完全不同，走独立基 id
    'wangjun_shan_chengliu',
    // 界诸葛恪【黩武】改为“濒死结算后若其存活才失去体力且本回合失效”，与本体文本/机制不同，走独立基 id
    'zhugeke_jie_duwu',
    // 吕玲绮【无双】文本独立编号①②（杀需两闪、决斗双方每次两杀），与吕布【无双】共用判定但走独立基 id
    'lvlingqi_wushuang',
])

/**
 * 界/竞版技能 id 形如 `<武将>_jie_<技能>` / `<武将>_jing_<技能>`，取基础 id 让同一技能的不同形态共用判定。
 * 纯函数但被 generalHasSkill / skillMatches 高频调用（一次 AI 决策里上千次），按 id 缓存结果避免反复跑正则。
 */
const baseIdCache = new Map<string, string>()
export const skillBaseId = (id: string): string => {
    const hit = baseIdCache.get(id)
    if (hit !== undefined) return hit
    const base = SEPARATE_BASE_SKILL_IDS.has(id) ? id : id.replace(/_(jie|jing)_/g, '_')
    baseIdCache.set(id, base)
    return base
}

/** 界/竞形态标记：技能 id 或武将 id 中的 jie / jing 段 */
export const skillForm = (id: string): string | undefined => id.match(/_(jie|jing)(?:_|$)/)?.[1]

/** 技能 id 匹配：基础 id 匹配任意形态；带 _jie/_jing 的 id 只匹配同形态武将 */
export function skillMatches(generalId: string, ownId: string, queryId: string): boolean {
    if (ownId === queryId) return true
    if (skillBaseId(ownId) !== skillBaseId(queryId)) return false
    const qForm = skillForm(queryId)
    return !qForm || skillForm(generalId) === qForm
}

/** 技能 id → 定义。原先每次线性扫全部武将，而它在技能失效判定里是必经路径，改成一次性索引 */
const SKILL_DEF_BY_ID = new Map<string, SkillDefinition>()
for (const general of GENERALS) {
    for (const skill of general.skills) {
        // 保持原线性扫描「取第一个命中」的语义
        if (!SKILL_DEF_BY_ID.has(skill.id)) SKILL_DEF_BY_ID.set(skill.id, skill)
    }
}
for (const skill of GRANTED_SKILL_DEFS) {
    if (!SKILL_DEF_BY_ID.has(skill.id)) SKILL_DEF_BY_ID.set(skill.id, skill)
}

/** 按技能 id 取技能定义（原生技能 + 觉醒获得技能） */
export function getSkillDefById(skillId: string): SkillDefinition | undefined {
    return SKILL_DEF_BY_ID.get(skillId)
}

/** 按技能显示名取技能定义（日志结构化事件带的是中文技能名，不是 id） */
const SKILL_DEF_BY_NAME = new Map<string, SkillDefinition>()
for (const skill of SKILL_DEF_BY_ID.values()) {
    if (!SKILL_DEF_BY_NAME.has(skill.name)) SKILL_DEF_BY_NAME.set(skill.name, skill)
}
export function getSkillDefByName(skillName: string): SkillDefinition | undefined {
    return SKILL_DEF_BY_NAME.get(skillName)
}

/**
 * 全部合法技能 id：原生技能 + 觉醒/转化获得技能，且含 `_jie` / `_jing` 归一后的基础 id。
 * 引擎、界面与 AI 里的 `skillId` 字面量都应能在这里查到——查不到就是拼错或已废弃。
 * 子阶段询问用 `<skillId>_<后缀>` 派生（见 _skill-id-check.ts），不单独进这张表。
 */
export const ALL_SKILL_IDS: ReadonlySet<string> = (() => {
    const ids = new Set<string>()
    for (const id of SKILL_DEF_BY_ID.keys()) {
        ids.add(id)
        ids.add(skillBaseId(id))
    }
    for (const id of SEPARATE_BASE_SKILL_IDS) ids.add(id)
    return ids
})()

// ─────────────────────────────────────────────────────────────
// 武将池版本（单机对战可选）
// ─────────────────────────────────────────────────────────────


const POOL_PREF_KEY = 'sgsoffline.pool'
/** 早期版本用的旧键名（下划线分隔），首次读取时搬到新键 */
const LEGACY_POOL_PREF_KEY = 'sgs3v3_pool'

/** 读取武将池偏好（默认 2013 版，脏值/异常回退默认） */
export function getPoolPreference(): GeneralPoolVersion {
    try {
        if (typeof localStorage === 'undefined') return 'classic2013'
        let raw = localStorage.getItem(POOL_PREF_KEY)
        if (raw === null) {
            raw = localStorage.getItem(LEGACY_POOL_PREF_KEY)
            if (raw !== null) {
                localStorage.setItem(POOL_PREF_KEY, raw)
                localStorage.removeItem(LEGACY_POOL_PREF_KEY)
            }
        }
        if (raw === 'classic2013' || raw === 'balance' || raw === 'balance_ext' || raw === 'brawl') return raw
        if (raw === 'custom') return 'balance_ext'
        return 'classic2013'
    } catch {
        return 'classic2013'
    }
}

/** 保存武将池偏好 */
export function setPoolPreference(v: GeneralPoolVersion): void {
    try {
        if (typeof localStorage === 'undefined') return
        localStorage.setItem(POOL_PREF_KEY, v)
    } catch {
        // 隐私模式等场景忽略存储异常
    }
}

/**
 * 2013 经典版武将名单（32 名），按 `general-archetypes.ts` 的主分类 / 子流派分组，组内按 id 排序
 */
export const CLASSIC_POOL_IDS: string[] = [
    // 辅助 · 主动补牌（1 名）
    'liubei',
    // 辅助 · 受伤补牌（3 名）
    'guojia', 'simayi', 'xiaoqiao',
    // 辅助 · 条件补牌（1 名）
    'zhugejin',
    // 牌差 · 多摸牌（3 名）
    'huangyueying', 'zhenji', 'zhouyu',
    // 牌差 · 利用废牌（1 名）
    'sunquan',
    // 牌差 · 偷牌（1 名）
    'zhangliao',
    // 牌差 · 破坏手牌（1 名）
    'jiangwei',
    // 牌差 · 爆发式牌差（1 名）
    'huanggai',
    // 菜刀 · 加伤（1 名）
    'guanyu',
    // 菜刀 · 多刀（2 名）
    'xiahouyuan', 'zhangfei',
    // 菜刀 · 强中（3 名）
    'lvbu', 'machao', 'pangde',
    // 直伤 · 技能直伤（1 名）
    'jiaxu',
    // 直伤 · 决斗（1 名）
    'diaochan',
    // 控制 · 限制出牌（1 名）
    'daqiao',
    // 控制 · 限制摸牌（1 名）
    'xuhuang',
    // 控制 · 减少手牌（1 名）
    'ganning',
    // 控制 · 控制判定（1 名）
    'zhugeliang',
    // 控制 · 控制距离（1 名）
    'wenpin',
    // 防御 · 肉盾（4 名）
    'caocao', 'sunce', 'sunjian', 'xiahoudun',
    // 回复（3 名）
    'huatuo', 'sunshangxiang', 'zhaoyun_jing',
]

/**
 * 平衡版武将名单（48 名），按 `general-archetypes.ts` 的主分类 / 子流派分组，组内按 id 排序
 */
export const BALANCE_POOL_IDS: string[] = [
    // 辅助 · 主动补牌（2 名）
    'liubei_jie', 'sunqian',
    // 辅助 · 受伤补牌（2 名）
    'guojia_jie', 'xiaoqiao',
    // 辅助 · 条件补牌（3 名）
    'huangquan', 'xiahoudun_jing', 'zhugejin',
    // 辅助 · 特殊辅助（1 名）
    'chengong',
    // 牌差 · 多摸牌（5 名）
    'huangyueying', 'lidian', 'sunjian_jie', 'zhenji', 'zhouyu_jie',
    // 牌差 · 利用废牌（3 名）
    'guyong', 'sunquan', 'yufan',
    // 牌差 · 破坏手牌（2 名）
    'ganning_jie', 'jiangwei',
    // 牌差 · 爆发式牌差（1 名）
    'huanggai',
    // 菜刀 · 加伤（2 名）
    'guanyu', 'xuchu_jie',
    // 菜刀 · 多刀（4 名）
    'lvbu_jing', 'xiahouyuan', 'zhangfei', 'zhoucang',
    // 菜刀 · 强中（3 名）
    'fuwan', 'machao_jie', 'pangde',
    // 直伤 · 技能直伤（3 名）
    'dianwei_jie', 'jiaxu', 'zhangjiao',
    // 直伤 · 决斗（1 名）
    'diaochan',
    // 控制 · 限制出牌（1 名）
    'daqiao_jie',
    // 控制 · 限制摸牌（1 名）
    'xuhuang',
    // 控制 · 减少手牌（2 名）
    'lingtong', 'zhangliao_jie',
    // 控制 · 控制判定（2 名）
    'simayi_jing', 'zhugeliang',
    // 控制 · 控制距离（1 名）
    'wenpin',
    // 防御 · 团队保护（1 名）
    'xunyou',
    // 防御 · 肉盾（4 名）
    'caocao_jie', 'dengai', 'sunce_jie', 'wangyi',
    // 回复（4 名）
    'chengpu', 'huatuo', 'sunshangxiang', 'zhaoyun_jing',
]

/**
 * 平衡扩展版武将名单（60 名），按 `general-archetypes.ts` 的主分类 / 子流派分组，组内按 id 排序
 */
export const BALANCE_EXT_POOL_IDS: string[] = [
    // 辅助 · 主动补牌（2 名）
    'liubei_jie', 'sunqian',
    // 辅助 · 受伤补牌（2 名）
    'guojia_jie', 'xiaoqiao',
    // 辅助 · 条件补牌（5 名）
    'huangquan', 'luxun_jie', 'sunshangxiang_sp', 'xiahoudun_jing', 'zhugejin',
    // 辅助 · 特殊辅助（1 名）
    'chengong',
    // 牌差 · 多摸牌（8 名）
    'huangyueying', 'jushou', 'lidian', 'sunjian_jie', 'wangping', 'zhenji', 'zhouyu_jie', 'zumao',
    // 牌差 · 利用废牌（4 名）
    'guyong', 'sunquan', 'wangji', 'yufan',
    // 牌差 · 破坏手牌（2 名）
    'ganning_jie', 'jiangwei',
    // 牌差 · 爆发式牌差（1 名）
    'huanggai',
    // 菜刀 · 加伤（2 名）
    'guanyu', 'xuchu_jie',
    // 菜刀 · 多刀（6 名）
    'dingfeng', 'lingcao', 'lvbu_jing', 'xiahouyuan', 'zhangfei', 'zhoucang',
    // 菜刀 · 强中（4 名）
    'fuwan', 'machao_jie', 'madai', 'pangde',
    // 直伤 · 技能直伤（4 名）
    'dianwei_jie', 'jiaxu', 'yuejin', 'zhangjiao',
    // 直伤 · 决斗（1 名）
    'diaochan',
    // 控制 · 限制出牌（1 名）
    'daqiao_jie',
    // 控制 · 限制摸牌（1 名）
    'xuhuang',
    // 控制 · 减少手牌（2 名）
    'lingtong', 'zhangliao_jie',
    // 控制 · 控制判定（2 名）
    'simayi_jing', 'zhugeliang',
    // 控制 · 影响手牌（1 名）
    'caifuren',
    // 控制 · 控制距离（1 名）
    'wenpin',
    // 防御 · 团队保护（1 名）
    'xunyou',
    // 防御 · 肉盾（5 名）
    'caocao_jie', 'dengai', 'sunce_jie', 'wangyi', 'zhugeke',
    // 回复（4 名）
    'chengpu', 'huatuo', 'sunshangxiang', 'zhaoyun_jing',
]

/**
 * 乱斗版武将名单（560 名），按 `general-archetypes.ts` 的主分类 / 子流派分组，组内按 id 排序
 */
export const BRAWL_POOL_IDS: string[] = [
    // 特殊（5 名）
    'xushao', 'xushao_jie', 'zhangyu', 'zhongyan', 'zhugeliang_sp',
    // 辅助 · 主动补牌（15 名）
    'caorui', 'guyong_jie', 'jushou_mou', 'liubei_jie', 'liuxie', 'lusu_jie', 'maliang', 'sunqian_jie',
    'sunshao', 'xuhuang_xing', 'xujing_sp', 'yangbiao_zu', 'yuanhuan', 'zhangsong_jie', 'zhugejin_xing',
    // 辅助 · 受伤补牌（5 名）
    'guojia_jie', 'guojia_mou', 'xiaoqiao_jie', 'xizhicai', 'xunyu',
    // 辅助 · 条件补牌（41 名）
    'bianyue', 'buzhi', 'caojie_jie', 'chendeng', 'chendeng_sp', 'chenqun', 'chenqun_shi', 'chenqun_sp',
    'chenqun_zu', 'cuiyan', 'dingfuren', 'donghe', 'fazheng_jie', 'ganfuren', 'huangquan', 'huangquan_mou',
    'kuailiangkuaiyue', 'liuhong', 'liwan', 'luxun_jie', 'luzhi', 'ruanyu', 'sunshangxiang_sp', 'sunziliufang',
    'tianfeng_shi', 'wangcan', 'wanghun_zu', 'weizi', 'xiahoudun_jing', 'xiahoushi', 'xizhicai_mou', 'xunyu_zu',
    'xushi', 'xushu', 'xuxin', 'yangfeng', 'yangwan', 'zhangchangpu', 'zhaoang', 'zhongyao', 'zhoufei_jie',
    // 辅助 · 特殊辅助（33 名）
    'caosong', 'changxi', 'chengong_jie', 'diaochan_sp', 'dongzhao_mou', 'feishi', 'guanning', 'guanping_jie', 'huanjie',
    'huanjie_shi', 'huban', 'hulie', 'liaohua', 'lisu', 'liulanzhi', 'liushan_jie', 'liuyao',
    'liuyong', 'lusu_mou', 'lusu_sp', 'majun', 'mazhong', 'pangdegong', 'panjun', 'ruanji',
    'sima_hui', 'tang_zhou', 'tianfeng_mou', 'wangchang_zu', 'xiangchong', 'yangzhong_zu', 'yuanshu_mou', 'zaozhi', 'zhangyi_sp', 'zhaoyan', 'zhongyao_sp',
    // 辅助 · 进攻辅助（10 名）
    'caomao_sp', 'dongyun_xing', 'duanwei', 'hanfu', 'laiyinger', 'lusu_shen', 'wanniangongzhu', 'wuyi',
    'yangzhi', 'yuejiu',
    // 辅助 · 团队保护（1 名）
    'caochong_shu',
    // 辅助 · 控制（1 名）
    'yangxiu',
    // 牌差 · 多摸牌（84 名）
    'bulianshi_jie', 'caoren', 'caoxian', 'chengui', 'chenshi', 'chenwu', 'chenzhi', 'duyu', 'feiyi',
    'guohuai_jie', 'guotu_jie', 'handang_jie', 'heqi_shi', 'huangyueying_jie', 'huangyueying_mou', 'jianggan_mou', 'jiping',
    'jushou_jie', 'lidian_jie', 'lifeng', 'liuba', 'liubian', 'liubiao', 'liujinliupei', 'liuzan',
    'lukang_zu', 'luoxian', 'luoxian_sp', 'luyusheng_zu', 'lvfan', 'lvmeng_mou', 'lvmeng_sp', 'mengda',
    'menghuo', 'pang_yu', 'pangtong_sp', 'pengyang', 'qinlang', 'qinlang_sp', 'shamoke', 'shu_zhangliang', 'sundeng_jie',
    'sunjian_jie', 'sunquan_shen', 'sunquan_zhi', 'sunyi', 'wangchen_zu', 'wangjun', 'wangling', 'wangping',
    'wangrong', 'wuban_zu', 'wuxian_zu', 'wuyan', 'xiahouhui', 'xiahoujie', 'xizheng', 'xuelingyun',
    'xuelingyun_sp', 'xunshu_zu', 'xunshuang_zu', 'xunxu', 'xunyou_zu', 'xuwen', 'yanghu', 'yangxiu_zu',
    'yangyan', 'yanjun', 'zhanghe_sp', 'zhangni', 'zhangrang_mou', 'zhangzhi', 'zhenji_jie',
    'zhonghui_zu', 'zhongyu', 'zhongyu_zu', 'zhouchu', 'zhoufang', 'zhouyu_jie', 'zhugeguo', 'zhugezhan',
    'zhuzhi_jie', 'zumao', 'zuoci_jie', 'pangji', 'xuyou_mou',
    // 牌差 · 少弃牌（5 名）
    'dengzhi', 'lvmeng_jie', 'xingganning', 'xunshi_zu', 'zhangzhaozhanghong_jie',
    // 牌差 · 利用废牌（14 名）
    'caozhi_jie', 'lingtong_jie', 'malun', 'sunquan_jing', 'sunquan_sp', 'wangguang_zu', 'wangji_jie', 'xujing',
    'zhangrang', 'zhongyao_zu', 'zhugeguo_zu', 'zhugezhan_zu', 'zhuhuan', 'zhurong_sp',
    // 牌差 · 需牌（1 名）
    'simayi_shen',
    // 牌差 · 偷牌（4 名）
    'chenlin_mou', 'liufeng_sp', 'liyan', 'zhugedan_zu',
    // 牌差 · 拆牌（1 名）
    'quancong',
    // 牌差 · 破坏手牌（5 名）
    'dongbai', 'dongzhuo_xing', 'ganning_jie', 'kanze', 'xuezong',
    // 牌差 · 爆发式牌差（2 名）
    'chenlin', 'yangyi',
    // 牌差 · 蓄势牌差（1 名）
    'simayi_shan',
    // 牌差 · 装备牌差（1 名）
    'lukang_shan',
    // 牌差 · 阶段牌差（3 名）
    'guohuai_sp', 'guozhao_shan', 'niufu',
    // 菜刀 · 加伤（12 名）
    'caoxiu_jie', 'caoying', 'gongsunzan_mou', 'guanyu_jie', 'guanyu_mou', 'lingju', 'lukang', 'taishici_sp',
    'wangling_zu', 'weiyan_shi', 'xuchu_jie', 'zhangliao_xing',
    // 菜刀 · 多刀（67 名）
    'caiwenji_sp', 'caochun', 'caomao', 'caoxing', 'caoyi', 'chentai_zu', 'dingfeng_jie', 'dongcheng',
    'furong', 'gaolan', 'gaoshun_jie', 'gongsunzan', 'guanhai', 'guanyu_sp', 'huanggai_jie', 'huanggai_mou',
    'huatuo_sp', 'huojun', 'huzun', 'jiangwei_mou', 'jiangwei_shen', 'jiangwei_sp', 'lechen', 'lingcao',
    'linglie', 'litong_jie', 'liubei_shen', 'liuyan', 'lujing_zu', 'lvbu_jing', 'lvlingqi', 'machao_sp',
    'madai_xing', 'menghuo_mou', 'peixiu', 'qianzhao', 'tadun', 'taishici_jie', 'weiyan', 'wenchou_xing',
    'wenqin', 'wenyang_sp', 'wufu', 'wujing', 'xiahouba', 'xiahouyuan_jie', 'xiahouyuan_sp', 'xunguan_zu',
    'xuyou_sp', 'yanbaihu', 'yanfuren', 'yanrou', 'zhangfei_jie', 'zhangfei_mou', 'zhangfei_sp', 'zhanghe_xing',
    'zhangmancheng', 'zhangren', 'zhangxiu_mou', 'zhangyi', 'zhaoyan_sp', 'zhaoyun', 'zhaoyun_mou', 'zhaoyun_shi',
    'zhugeshan', 'zhuji', 'zuti',
    // 菜刀 · 强中（21 名）
    'chengji', 'dianwei_mou', 'fuwan_jie', 'gongsunzan_sp', 'huangzhong_jie', 'huangzhong_xing', 'huangzu', 'huangzu_shi', 'huoyi',
    'lukai', 'lvbu_jie', 'lvbu_mou', 'lvbu_shen', 'machao_mou', 'machao_shan', 'madai', 'pangde_jie',
    'sunjian_shan', 'xusheng', 'zhangxingcai', 'zhoucang_jie', 'zhujun_shan',
    // 菜刀 · 连杀（1 名）
    'guanping_sp',
    // 直伤 · 技能直伤（37 名）
    'baoxin', 'caifuren_jie', 'dianwei_jie', 'guanyinping', 'hejin', 'hetaihou', 'huangfusong', 'huangzhong_shan',
    'jiaxu_jie', 'jiaxu_sp', 'lijue_guosi', 'liru', 'luxun', 'masu_jie', 'mifang', 'pangtong_shen',
    'quyi', 'sunchen', 'sunchen_shi', 'sunjun', 'wangguan', 'wangmingshan_zu', 'wenyang', 'xuncai_zu',
    'xunyu_sp', 'yuejin_jie', 'yufan_jie', 'zerong', 'zhanghua', 'zhangjiao_jie', 'zhangliang', 'zhangxiu',
    'zhaoyun_sp', 'zhouyu_shan', 'zhugeke_jie', 'zhujun', 'zhurong_mou',
    // 直伤 · 群体锦囊（4 名）
    'menghuo_sp', 'tianchou', 'yuanshao_jie', 'zhurong_jie',
    // 直伤 · 决斗（11 名）
    'chentai', 'diaochan_jie', 'huaxiong_jie', 'liubei_sp', 'liuchen', 'liyixiejing', 'wangyue', 'xiahourong',
    'yanfuren_sp', 'yanliang_xing', 'yanliangwenchou_jie',
    // 直伤 · 属性传导（3 名）
    'caimao', 'cenhun', 'pangtong_jie',
    // 直伤 · 循环直伤（1 名）
    'wangjun_shan',
    // 控制 · 限制出牌（15 名）
    'caopi_jie', 'caozhen', 'daqiao_jie', 'fuhuanghou_jie', 'luxun_mou', 'luxun_shan', 'manchong_jie', 'qiaozhou',
    'shenpei', 'sunluban_jie', 'sunluyu', 'sunluyu_sp', 'tianfeng', 'yujin_sp', 'zhangbao',
    // 控制 · 限制摸牌（2 名）
    'hanhaoshihuan', 'xuhuang_jie',
    // 控制 · 减少手牌（34 名）
    'cangci', 'caoshuang', 'caoshuang_mou', 'dingfeng_xing', 'dongzhao', 'duyu_sp', 'ganning_sp', 'gongsunyuan_jie',
    'guanlu', 'guanqiujian', 'haozhao', 'jiangwei_jie', 'lidian_ji', 'liuqi', 'liuqi_sp', 'lutan_zu',
    'sunliang_jie', 'sunluban_sp', 'sunxiu_jie', 'wangyun_zu', 'xunchen_zu', 'yangqiu', 'yujin_jie', 'zhangbu', 'zhanghuyuechen',
    'zhangliao_jie', 'zhangliao_mou', 'zhangliao_shan', 'zhangliao_shen', 'zhangrang_xing', 'zhenghun', 'zhuran_jie', 'zhuran_mou',
    'zhuzhi_sp',
    // 控制 · 控制判定（5 名）
    'simayi_jing', 'weiguan', 'yangci_zu', 'zhugejin_jie', 'zhugeliang_jie',
    // 控制 · 影响手牌（34 名）
    'caoren_sp', 'chengong_sp', 'dongyuan', 'fuhuanghou_sp', 'ganning_shen', 'gaoding', 'guojia_sp', 'heyan',
    'jianggan', 'jianggan_sp', 'jiangqin', 'jianyong', 'luxun_sp', 'luzhi_lu', 'lvboshe', 'masu_mou',
    'pangtong_mou', 'quhuang', 'simayi_sp', 'simazhao', 'sunshangxiang_xing', 'wangbi', 'wanglun_zu', 'wangyuanji',
    'weifeng', 'wukuang', 'xiahou_shang', 'xinxianying', 'xuhuang_sp', 'xumu', 'xuyou', 'zhangjiao_zhi', 'zhongyan_zu',
    'zhouyu_mou', 'guotu',
    // 控制 · 控制距离（3 名）
    'liufeng_jie', 'wenpin_jing', 'zhanghe_jie',
    // 控制 · 特殊控制（14 名）
    'caofang', 'caozhang', 'caozhen_shi', 'diaochan_shen', 'huangchengyan', 'panghong', 'renwan', 'shixie',
    'xufuren', 'yuanshu', 'zhanghu', 'zhangxuan', 'zhugejin_mou', 'zhugeliang_shi',
    // 控制 · 拆牌控制（1 名）
    'dengai_shan',
    // 控制 · 攻击范围控制（1 名）
    'zhugedan_shan',
    // 控制 · 伤害节奏（4 名）
    'gongsundu', 'luotong_mou', 'yangfeng_mou', 'yangwan_mou',
    // 控制 · 封牌（1 名）
    'caozhen_sp',
    // 防御 · 团队防御（3 名）
    'caoang', 'luji', 'qinmi',
    // 防御 · 团队保护（16 名）
    'caiwenji_jie', 'caoren_mou', 'chengpu_shi', 'chengyu', 'chengyu_sp', 'dongyun', 'liubei_shan', 'liuzhang_mou',
    'wolong_jie', 'xunyou_jie', 'yanghuiyu', 'yujin_mou', 'zhanghe_shan', 'zhangjiao_shan', 'zhenji_shan', 'zhupeilan',
    // 防御 · 肉盾（30 名）
    'caocao_jie', 'caochong_jie', 'chunyuqiong_mou', 'dengai', 'dengai_sp', 'dongzhuo', 'fuqian', 'huaman',
    'liuling', 'luotong', 'luyusheng', 'lvdai', 'menghuo_jie', 'sunce_jie', 'taoqian', 'wangai',
    'wangyi_jie', 'wenpin_sp', 'wutugu', 'xiahoudun_mou', 'yanyan_jie', 'zhangchunhua_jie', 'zhangchunhua_sp', 'zhangte',
    'zhaoyun_jie', 'zhonghui_jie', 'zhoubuyi', 'zhoutai', 'zhugedan', 'zhuji_sp',
    // 回复（10 名）
    'chengpu_jie', 'huatuo_jie', 'jiangwan_jing', 'mizhu', 'simalang', 'sunshangxiang_jie', 'wuguotai_jie', 'xuncan_zu',
    'zhaoyun_shan', 'zhaoyun_shen',
]

function poolFromIds(ids: string[]): GeneralDefinition[] {
    return ids
        .map((id) => GENERALS.find((g) => g.id === id))
        .filter((g): g is GeneralDefinition => g !== undefined)
}

/**
 * 获取武将池（浅拷贝，防选将池污染原表）
 * @param version 默认读取 localStorage 偏好
 */
export function getGeneralPool(
    version: GeneralPoolVersion = getPoolPreference()
): GeneralDefinition[] {
    if (version === 'balance') return poolFromIds(BALANCE_POOL_IDS)
    if (version === 'balance_ext') return poolFromIds(BALANCE_EXT_POOL_IDS)
    if (version === 'brawl') return poolFromIds(BRAWL_POOL_IDS)
    if (version === 'classic2013') return poolFromIds(CLASSIC_POOL_IDS)
    // 产局脚本会把 --pool 的原始字符串透传到这里；静默回落经典池会让整批数据跑错池子，
    throw new Error(`未知武将池：${String(version as string)}`)
}

/** 本局武将池：对局记录了就用记录的池，旧存档/未记录时回退本地偏好 */
export function getMatchGeneralPool(state: { poolVersion?: GeneralPoolVersion }): GeneralDefinition[] {
    return getGeneralPool(state.poolVersion ?? getPoolPreference())
}

/**
 * `getGeneralById` 的 id → 定义 索引。
 *
 * 原来是 `GENERALS.find(...)`：446 条线性扫，而推演里每个克隆世界、每条候选、每个技能判定
 * 都要问一次（`generalHasSkill` 的前置判断曾经每次也走它）。剖面里这是最热的单点。
 * `GENERALS` 是模块加载时固定的常量表，长度不变就沿用同一张索引；
 * 长度变了（例如测试临时补定义）就重建，语义与线性查找完全一致。
 */
let generalByIdIndex: Map<string, GeneralDefinition> | null = null

/** 按 ID 获取武将定义 */
export function getGeneralById(id: string): GeneralDefinition | undefined {
    if (!generalByIdIndex || generalByIdIndex.size !== GENERALS.length) {
        generalByIdIndex = new Map(GENERALS.map((g) => [g.id, g]))
    }
    return generalByIdIndex.get(id)
}

export function getGeneralName(general: { generalId: string }): string {
    return getGeneralById(general.generalId)?.name ?? general.generalId
}





