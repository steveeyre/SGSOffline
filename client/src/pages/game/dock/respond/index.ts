// 生成的注册表：action-dock 的响应块按**原始顺序**渲染（顺序有意义——兜底块依赖它）
import { ActionGuideBlock } from './action-guide'
import { PlayDockBlock } from './play-dock'
import { DiscardDockBlock } from './discard-dock'
import { RespondWaitingHintBlock } from './respond-waiting-hint'
import { RespondPeachSaveAskBlock } from './respond-peach-save-ask'
import { RespondSkillActivateConfirmBlock } from './respond-skill-activate-confirm'
import { RespondFireAttackShowBlock } from './respond-fire-attack-show'
import { RespondSkillZhongyongGiveBlock } from './respond-skill-zhongyong-give'
import { RespondSkillZhongyongSlashBlock } from './respond-skill-zhongyong-slash'
import { RespondJudgeInterveneBlock } from './respond-judge-intervene'
import { RespondSkillLeijiTargetBlock } from './respond-skill-leiji-target'
import { RespondSkillFanjianSuitBlock } from './respond-skill-fanjian-suit'
import { RespondSkillQicePickBlock } from './respond-skill-qice-pick'
import { RespondSkillGanglieChoiceBlock } from './respond-skill-ganglie-choice'
import { RespondSkillFanjianChoiceBlock } from './respond-skill-fanjian-choice'
import { RespondSkillGanglieTargetBlock } from './respond-skill-ganglie-target'
import { RespondSkillDianhuTargetBlock } from './respond-skill-dianhu-target'
import { RespondSkillShuomengTargetBlock } from './respond-skill-shuomeng-target'
import { RespondSkillShuomengCardBlock } from './respond-skill-shuomeng-card'
import { RespondSkillMijiGiveBlock } from './respond-skill-miji-give'
import { RespondSkillQizhiTargetBlock } from './respond-skill-qizhi-target'
import { RespondSkillJinquDiscardBlock } from './respond-skill-jinqu-discard'
import { RespondSkillDufengChoiceBlock } from './respond-skill-dufeng-choice'
import { RespondSkillChooseTargetBlock } from './respond-skill-choose-target'
import { RespondSkillGiveCardsBlock } from './respond-skill-give-cards'
import { RespondSkillPickCardYufanJieZongxuanBlock } from './respond-skill-pick-card-yufan-jie-zongxuan'
import { RespondSkillPickCardZhujiJiezhuBlock } from './respond-skill-pick-card-zhuji-jiezhu'
import { RespondSkillPickCardXizhicaiMouJinjinPickBlock } from './respond-skill-pick-card-xizhicai-mou-jinjin-pick'
import { RespondSkillPickCardMachaoMouTieqiGainBlock } from './respond-skill-pick-card-machao-mou-tieqi-gain'
import { RespondSkillPickCardZhangsongQiangshiBlock } from './respond-skill-pick-card-zhangsong-qiangshi'
import { RespondSkillPickCardZhangliaoMouDengfengPickBlock } from './respond-skill-pick-card-zhangliao-mou-dengfeng-pick'
import { RespondSkillPickCardZhujunShanFendiPickBlock } from './respond-skill-pick-card-zhujun-shan-fendi-pick'
import { RespondSkillPickCardOtherBlock } from './respond-skill-pick-card-other'
import { RespondSkillPindianBlock } from './respond-skill-pindian'
import { RespondSkillQianxiPickBlock } from './respond-skill-qianxi-pick'
import { RespondSkillYijiDistributeBlock } from './respond-skill-yiji-distribute'
import { RespondSkillLuanwuPickTargetBlock } from './respond-skill-luanwu-pick-target'
import { RespondSkillLuanwuExtraSlashBlock } from './respond-skill-luanwu-extra-slash'
import { RespondHarvestPickBlock } from './respond-harvest-pick'
import { RespondBorrowSwordResponseBlock } from './respond-borrow-sword-response'
import { RespondSkillTuxiChooseBlock } from './respond-skill-tuxi-choose'
import { RespondSkillShensuTargetBlock } from './respond-skill-shensu-target'
import { RespondSkillShensuEquipBlock } from './respond-skill-shensu-equip'
import { RespondSkillYinghunDiscardBlock } from './respond-skill-yinghun-discard'
import { RespondSkillFankuiPickBlock } from './respond-skill-fankui-pick'
import { RespondSkillShangyiPickBlock } from './respond-skill-shangyi-pick'
import { RespondSkillAreaPickBlock } from './respond-skill-area-pick'
import { RespondSkillGuanxingArrangeBlock } from './respond-skill-guanxing-arrange'
import { RespondSkillYinghunChooseBlock } from './respond-skill-yinghun-choose'
import { RespondSkillTianxiangChooseBlock } from './respond-skill-tianxiang-choose'
import { RespondSkillTianxiangOptionBlock } from './respond-skill-tianxiang-option'
import { RespondSkillKuangguChoiceBlock } from './respond-skill-kuanggu-choice'
import { RespondSkillQimouHpBlock } from './respond-skill-qimou-hp'
import { RespondSkillQianlongJueBlock } from './respond-skill-qianlong-jue'
import { RespondSkillLiuliRedirectBlock } from './respond-skill-liuli-redirect'
import { RespondTrickTargetCardPickBlock } from './respond-trick-target-card-pick'
import { RespondEquipDoubleSwordsChoiceBlock } from './respond-equip-double-swords-choice'
import { RespondEquipKylinBowChoiceBlock } from './respond-equip-kylin-bow-choice'
import { RespondEquipIceSwordPickBlock } from './respond-equip-ice-sword-pick'
import { RespondLandlordRewardBlock } from './respond-landlord-reward'
import { RespondFourMulliganBlock } from './respond-four-mulligan'
import { RespondFallbackBlock } from './respond-fallback'

export const RESPOND_BLOCKS = [
    ActionGuideBlock, // 原 2384 行
    PlayDockBlock, // 原 2419 行
    DiscardDockBlock, // 原 2615 行
    RespondWaitingHintBlock, // 原 2640 行
    RespondPeachSaveAskBlock, // 原 2649 行
    RespondSkillActivateConfirmBlock, // 原 2765 行
    RespondFireAttackShowBlock, // 原 3005 行
    RespondSkillZhongyongGiveBlock, // 原 3034 行
    RespondSkillZhongyongSlashBlock, // 原 3067 行
    RespondJudgeInterveneBlock, // 原 3079 行
    RespondSkillLeijiTargetBlock, // 原 3130 行
    RespondSkillFanjianSuitBlock, // 原 3145 行
    RespondSkillQicePickBlock, // 原 3154 行
    RespondSkillGanglieChoiceBlock, // 原 3176 行
    RespondSkillFanjianChoiceBlock, // 原 3187 行
    RespondSkillGanglieTargetBlock, // 原 3206 行
    RespondSkillDianhuTargetBlock, // 原 3218 行
    RespondSkillShuomengTargetBlock, // 原 3229 行
    RespondSkillShuomengCardBlock, // 原 3242 行
    RespondSkillMijiGiveBlock, // 原 3250 行
    RespondSkillQizhiTargetBlock, // 原 3281 行
    RespondSkillJinquDiscardBlock, // 原 3297 行
    RespondSkillDufengChoiceBlock, // 原 3310 行
    RespondSkillChooseTargetBlock, // 原 3336 行
    RespondSkillGiveCardsBlock, // 原 3388 行
    RespondSkillPickCardYufanJieZongxuanBlock, // 原 3412 行
    RespondSkillPickCardZhujiJiezhuBlock, // 原 3447 行
    RespondSkillPickCardXizhicaiMouJinjinPickBlock, // 原 3466 行
    RespondSkillPickCardMachaoMouTieqiGainBlock, // 原 3558 行
    RespondSkillPickCardZhangsongQiangshiBlock, // 原 3580 行
    RespondSkillPickCardZhangliaoMouDengfengPickBlock, // 原 3602 行
    RespondSkillPickCardZhujunShanFendiPickBlock, // 原 3640 行
    RespondSkillPindianBlock,
    RespondSkillPickCardOtherBlock, // 原 3689 行
    RespondSkillQianxiPickBlock, // 原 3746 行
    RespondSkillYijiDistributeBlock, // 原 3758 行
    RespondSkillLuanwuPickTargetBlock, // 原 3785 行
    RespondSkillLuanwuExtraSlashBlock, // 原 3797 行
    RespondHarvestPickBlock, // 原 3813 行
    RespondBorrowSwordResponseBlock, // 原 3830 行
    RespondSkillTuxiChooseBlock, // 原 3858 行
    RespondSkillShensuTargetBlock, // 原 3876 行
    RespondSkillShensuEquipBlock, // 原 3888 行
    RespondSkillYinghunDiscardBlock, // 原 3914 行
    RespondSkillFankuiPickBlock, // 原 3954 行
    RespondSkillShangyiPickBlock, // 原 3989 行
    RespondSkillAreaPickBlock,
    RespondSkillGuanxingArrangeBlock,
    RespondSkillYinghunChooseBlock, // 原 4130 行
    RespondSkillTianxiangChooseBlock, // 原 4184 行
    RespondSkillTianxiangOptionBlock, // 原 4202 行
    RespondSkillKuangguChoiceBlock, // 原 4221 行
    RespondSkillQimouHpBlock, // 原 4233 行
    RespondSkillQianlongJueBlock, // 原 4248 行
    RespondSkillLiuliRedirectBlock, // 原 4263 行
    RespondTrickTargetCardPickBlock, // 原 4283 行
    RespondEquipDoubleSwordsChoiceBlock, // 原 4348 行
    RespondEquipKylinBowChoiceBlock, // 原 4362 行
    RespondEquipIceSwordPickBlock, // 原 4399 行
    RespondLandlordRewardBlock, // 原 4443 行
    RespondFourMulliganBlock,
    RespondFallbackBlock, // 原 4453 行
]
