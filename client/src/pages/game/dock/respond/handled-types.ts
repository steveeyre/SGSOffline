import { ResponseType } from 'sgsoffline-shared'

/**
 * 兜底块（`RespondFallbackBlock`）**不该接管**的询问类型——也就是已经有专属块的类型。
 *
 * 这张表原来不在这里，而是兜底块条件里一段 46 行的 `!==` 清单。那种写法的问题是：
 * 新增一个专属块时，必须**同时**回去把兜底块的清单补上，否则两层按钮会同时亮；
 * 而这段清单已经漏了一项（`SKILL_SHANGYI_PICK`，见 2026-12-10 日志 §4.18.5），
 * 说明靠人肉同步迟早会破。
 *
 * 新增专属块时只改这里一行；每行的注释就是负责它的文件。
 */
export const HANDLED_RESPONSE_TYPES: ReadonlySet<ResponseType> = new Set([
    ResponseType.BORROW_SWORD_RESPONSE, // respond-borrow-sword-response
    ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE, // respond-equip-double-swords-choice
    ResponseType.EQUIP_ICE_SWORD_PICK, // respond-equip-ice-sword-pick
    ResponseType.EQUIP_KYLIN_BOW_CHOICE, // respond-equip-kylin-bow-choice
    ResponseType.FIRE_ATTACK_SHOW, // respond-fire-attack-show
    ResponseType.FOUR_MULLIGAN, // respond-four-mulligan
    ResponseType.HARVEST_PICK, // respond-harvest-pick
    ResponseType.JUDGE_INTERVENE, // respond-judge-intervene
    ResponseType.LANDLORD_REWARD, // respond-landlord-reward
    ResponseType.PEACH_SAVE_ASK, // respond-peach-save-ask
    ResponseType.SKILL_ACTIVATE_CONFIRM, // respond-skill-activate-confirm
    ResponseType.SKILL_AREA_PICK, // respond-skill-area-pick
    ResponseType.SKILL_CHOOSE_TARGET, // respond-skill-choose-target
    ResponseType.SKILL_DIANHU_TARGET, // respond-skill-dianhu-target
    ResponseType.SKILL_DUFENG_CHOICE, // respond-skill-dufeng-choice
    ResponseType.SKILL_FANJIAN_CHOICE, // respond-skill-fanjian-choice
    ResponseType.SKILL_FANJIAN_SUIT, // respond-skill-fanjian-suit
    ResponseType.SKILL_FANKUI_PICK, // respond-skill-fankui-pick
    ResponseType.SKILL_GANGLIE_CHOICE, // respond-skill-ganglie-choice
    ResponseType.SKILL_GANGLIE_TARGET, // respond-skill-ganglie-target
    ResponseType.SKILL_GIVE_CARDS, // respond-skill-give-cards
    ResponseType.SKILL_GUANXING_ARRANGE, // respond-skill-guanxing-arrange
    ResponseType.SKILL_JINQU_DISCARD, // respond-skill-jinqu-discard
    ResponseType.SKILL_KUANGGU_CHOICE, // respond-skill-kuanggu-choice
    ResponseType.SKILL_LEIJI_TARGET, // respond-skill-leiji-target
    ResponseType.SKILL_LIULI_REDIRECT, // respond-skill-liuli-redirect
    ResponseType.SKILL_LUANWU_EXTRA_SLASH, // respond-skill-luanwu-extra-slash
    ResponseType.SKILL_LUANWU_PICK_TARGET, // respond-skill-luanwu-pick-target
    ResponseType.SKILL_MIJI_GIVE, // respond-skill-miji-give
    ResponseType.SKILL_PICK_CARD, // respond-skill-pick-card-machao-mou-tieqi-gain
    ResponseType.SKILL_QIANLONG_JUE, // respond-skill-qianlong-jue
    ResponseType.SKILL_QIANXI_PICK, // respond-skill-qianxi-pick
    ResponseType.SKILL_QICE_PICK, // respond-skill-qice-pick
    ResponseType.SKILL_QIMOU_HP, // respond-skill-qimou-hp
    ResponseType.SKILL_QIZHI_TARGET, // respond-skill-qizhi-target
    ResponseType.SKILL_SHANGYI_PICK, // respond-skill-shangyi-pick
    ResponseType.SKILL_SHENSU_EQUIP, // respond-skill-shensu-equip
    ResponseType.SKILL_SHENSU_TARGET, // respond-skill-shensu-target
    ResponseType.SKILL_SHUOMENG_CARD, // respond-skill-shuomeng-card
    ResponseType.SKILL_SHUOMENG_TARGET, // respond-skill-shuomeng-target
    ResponseType.SKILL_TIANXIANG_CHOOSE, // respond-skill-tianxiang-choose
    ResponseType.SKILL_TIANXIANG_OPTION, // respond-skill-tianxiang-option
    ResponseType.SKILL_TUXI_CHOOSE, // respond-skill-tuxi-choose
    ResponseType.SKILL_YIJI_DISTRIBUTE, // respond-skill-yiji-distribute
    ResponseType.SKILL_YINGHUN_CHOOSE, // respond-skill-yinghun-choose
    ResponseType.SKILL_YINGHUN_DISCARD, // respond-skill-yinghun-discard
    ResponseType.SKILL_ZHONGYONG_GIVE, // respond-skill-zhongyong-give
    ResponseType.SKILL_ZHONGYONG_SLASH, // respond-skill-zhongyong-slash
    ResponseType.TRICK_TARGET_CARD_PICK, // respond-trick-target-card-pick
    ResponseType.BLOODY_REPLACE_GENERAL, // BloodyGamePanels（血战到底替补）
    ResponseType.BLOODY_KEEP_HAND, // BloodyGamePanels（血战到底留牌）
])
