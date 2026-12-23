/**
 * 技能登记表：谁在什么时候被登记进注册表。
 *
 * 这里只有 `register*` 调用，没有实现——实现按武将放在各自的 `*-skills.ts` / 分包里。
 * 由 `index.ts` 以副作用方式导入一次，保证"从 game-actions 入口进来"时全部登记完成。
 *
 * 只收「一行、处理器在别的模块」的登记；绑定本文件内实现的登记与内联闭包仍留在 index.ts，
 * 因为它们和实现写在一起更好读。搬出与否的统计见 docs/log/2026-12-09-index-wiring.md。
 */
import { ResponseType } from 'sgsoffline-shared'
import { registerSkillHandler, registerSkillResponse, registerSkillResponseMatched, registerSkillOption } from '../skill-registry'
import { respondPangtongFuhuoConvert, respondDanyi, respondWenkanChoice, respondTianfengSijianTarget, respondLisuKuizhuTarget, respondLisuKuizhuDamage, respondPangtongLianhuan, respondWuyanLanjiangAsk, respondLvfanDiaoduTarget, respondSunshaoBizhengTarget, respondSunshaoYidian, respondWuyanLanjiangDamage, respondWuyanLanjiangDraw, respondJueTuTarget, respondJieXuanhuoTarget, respondLipanConfirm, respondLipanBackfire, respondStabDiscard, respondMingfangShow, respondDaoshuSuit, respondTongxieSlash, respondWankangSlash, applyStabSlashHit } from './skill-response'
import { runLiuyanLimu, runChenlinSongci, runLushuJingTamo, runLushuJingDingzhou, runSunchenShiNigu, runPeixiuJuezhi, runBaoxinTaotao, runLiuxieMizhao, runManchongJunxing, runMazhongFuman, runZhanghuaJianhe, runSunchenZigu, runZhenghunQiangzhi, runWuxianZuYirong, runQianzhaoWeifu, runTianchouShandao, runGaolanJungong, runCuiyanZundi, runLukaiXuanzhu, runXizhengWenkan, runZhangliaoShanZhengbing, runZhangheShanXianzhu, runChengjiTousui, runYangyanXuanbei, runYangyanXianwan, runZhouchuYilie, runYanghuChongxin, runTianfengGanggeng, runDuyuSanchen, runDuyuPozhou, handleChengqi, useZuojun, useQingxi, useJinmie, useJinjin, runLvmengMouKeji, runCaorenMouJushou, runChunyuqiongMouLingshu, runWuguotaiGanlu, runZhuranMouJielu } from './skill-resolve'
import { chooseXuanzhuPlace, chooseXuanzhuName, chooseXuanzhuSlashTarget, chooseXuanzhuTrickTarget, chooseXuanzhuHolder, chooseXuanzhuVictim, chooseXuanzhuDiscard, chooseWenkanTargets, pickWenkanDiscard, confirmBolan, pickBolanSkill, confirmZhouchuYiliePick, confirmLusuJieHaoshiGuard, confirmLiyanDuliangChoice, confirmLiyanFuhan, confirmLiyanFuhanPick, confirmLiyanFuhanSkill, confirmLiyanYongsiDiscard, confirmLifengShuliangDraw, confirmFeiyiHezhongMode, confirmFeiyiHezhong, confirmCaomaoQianlong, confirmCaomaoJuetao, confirmPangtongSpGuolunSwap, confirmPangtongSpSongsang, confirmCaiwenjiJieDuanchang, confirmLvmengJieBotu, confirmLukangZhuweiBuff, confirmLukangZhuwei, confirmLukangKeshou, confirmLvbuJingZhanshen, confirmCaiwenjiJieBeige, confirmDongchengChengzhao, confirmGuanpingLongyin, confirmXushuZhuhai, confirmZhoutaiFenji, confirmLuzhiQingzhong, confirmDengzhiXiuhao, confirmMenghuoSpPanqin, confirmMenghuoSpManwangItem, confirmYujinMouXiayuan, confirmJiangqinJianyi, confirmGuojiaTiandu, confirmLvbuJieLiyu, confirmQiaozhouXingbu, confirmLiuyanTushe, confirmLisuKuizhu, pickLisuKuizhuDiscard, pickLisuKuizhuGain, confirmLisuKuizhuOption, pickLisuLixunDiscard, confirmLvfanDiaodu, confirmLvfanDiaoduUse, confirmLvfanDiancai, confirmSunshaoBizheng, confirmWuyanLanjiang, pickJueTuDiscard, pickLvfanDiaodu, pickSunshaoBizhengDiscard, pickJieTianxiangCard, pickJieXuanhuoGive, pickSunquanShenYuheng, confirmSunquanShenDianli, confirmYingtu, chooseZuojunOption, chooseZuojunTarget, chooseQingxiTarget, chooseJinmieTarget, confirmXiongjinSelf, confirmXiongjinOther, confirmBaoxi, pickBaoxiCard, chooseBaoxiTarget, confirmXinchuan, chooseXinchuanTarget, pickXinchuanDiscard, chooseJinjinName, chooseJinjinCards, chooseVirtualTrickSingleTarget, chooseVirtualTrickHolder, chooseJinjinReturnTarget, confirmShiji, pickShijiCard, confirmSilun, pickSilunCard, chooseSilunPlace, chooseSilunField, confirmXianying, pickXianyingDiscard, confirmXianyingEnd, finishXianyingEnd, chooseXianyingEndTarget, chooseXianyingEndHolder, chooseMingfangRevealTarget, chooseMingfangTarget, chooseMingfangEndTarget, confirmWeicheng, chooseDaoshuTarget, pickDaoshuGive, confirmFuning, pickFuningDiscard, chooseBingjiCard, chooseBingjiTarget, confirmTongxie, chooseTongxieTargets, confirmTongxieDamage, chooseXiaofanCard, chooseXiaofanTarget, chooseXiaofanHolder, chooseXiaofanResponse, confirmLvmengMouKeji, pickLvmengMouKejiCard, pickCaorenMouJushouCard, confirmDuojing, confirmLingshuPick, confirmWankang, confirmDongxuPierce, confirmWuguotaiBuyi } from './skill-asks'
import { resolveGanningShenPoxiPick, confirmXushuJianyanKind, respondXushuJianyanTarget } from './card-play'
import { confirmDengzhiSujian } from './respond-batch'
import { respondJibian } from './pindian'
import { maybeJiaodiDefer } from './gongsunzan-mou-skills'


registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_fuhuo_convert', respondPangtongFuhuoConvert)

registerSkillHandler('liuyan_limu', runLiuyanLimu)
registerSkillHandler('chenlin_songci', runChenlinSongci)
registerSkillHandler('lusu_jing_tamo', runLushuJingTamo)
registerSkillHandler('lusu_jing_dingzhou', runLushuJingDingzhou)
registerSkillHandler('sunchen_shi_nigu', runSunchenShiNigu)
registerSkillHandler('peixiu_juezhi', runPeixiuJuezhi)
registerSkillHandler('baoxin_taotao', runBaoxinTaotao)
registerSkillHandler('liuxie_mizhao', runLiuxieMizhao)
registerSkillHandler('manchong_junxing', runManchongJunxing)
registerSkillHandler('mazhong_fuman', runMazhongFuman)
registerSkillHandler('zhanghua_jianhe', runZhanghuaJianhe)
registerSkillHandler('sunchen_zigu', runSunchenZigu)
registerSkillHandler('zhenghun_qiangzhi', runZhenghunQiangzhi)
registerSkillHandler('wuxian_zu_yirong', runWuxianZuYirong)
registerSkillHandler('qianzhao_weifu', runQianzhaoWeifu)
registerSkillHandler('tianchou_shandao', runTianchouShandao)
registerSkillHandler('gaolan_jungong', runGaolanJungong)
registerSkillHandler('cuiyan_zundi', runCuiyanZundi)
registerSkillHandler('lukai_xuanzhu', runLukaiXuanzhu)
registerSkillHandler('xizheng_wenkan', runXizhengWenkan)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_place', chooseXuanzhuPlace)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukai_xuanzhu_name', chooseXuanzhuName)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_slash_target', chooseXuanzhuSlashTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_trick_target', chooseXuanzhuTrickTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_holder', chooseXuanzhuHolder)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_victim', chooseXuanzhuVictim)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_discard', chooseXuanzhuDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_danyi', respondDanyi)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizheng_wenkan_targets', chooseWenkanTargets)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_wenkan', respondWenkanChoice)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizheng_wenkan_discard', pickWenkanDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'ganning_shen_poxi_pick', resolveGanningShenPoxiPick)
registerSkillHandler('zhangliao_shan_zhengbing', runZhangliaoShanZhengbing)
registerSkillHandler('zhanghe_shan_xianzhu', runZhangheShanXianzhu)
registerSkillHandler('chengji_tousui', runChengjiTousui)
registerSkillHandler('yangyan_xuanbei', runYangyanXuanbei)
registerSkillHandler('yangyan_xianwan', runYangyanXianwan)
registerSkillHandler('zhouchu_yilie', runZhouchuYilie)
registerSkillHandler('yanghu_chongxin', runYanghuChongxin)
registerSkillHandler('tianfeng_shi_ganggeng', runTianfengGanggeng)
registerSkillHandler('duyu_sanchen', runDuyuSanchen)
registerSkillHandler('duyu_pozhou', runDuyuPozhou)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'tianfeng_shi_sijian_target', respondTianfengSijianTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhongyan_bolan', confirmBolan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhongyan_bolan_pick', pickBolanSkill)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_yilie_pick', confirmZhouchuYiliePick)

registerSkillHandler('zhongyao_zu_chengqi', handleChengqi)

// 发动确认结算：从 handleSkillActivateConfirm 前置链迁移而来
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lusu_jie_haoshi_guard', confirmLusuJieHaoshiGuard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_duliang_choice', confirmLiyanDuliangChoice)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan', confirmLiyanFuhan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan_pick', confirmLiyanFuhanPick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan_gain', confirmLiyanFuhanSkill)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'liyan_yongsi_discard', confirmLiyanYongsiDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lifeng_shuliang_draw', confirmLifengShuliangDraw)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'feiyi_hezhong_mode', confirmFeiyiHezhongMode)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'feiyi_hezhong', confirmFeiyiHezhong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caomao_qianlong', confirmCaomaoQianlong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xushu_jianyan_kind', confirmXushuJianyanKind)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xushu_jianyan_target', respondXushuJianyanTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caomao_juetao', confirmCaomaoJuetao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_sp_guolun_swap', confirmPangtongSpGuolunSwap)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_sp_songsang', confirmPangtongSpSongsang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caiwenji_jie_duanchang', confirmCaiwenjiJieDuanchang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvmeng_jie_botu', confirmLvmengJieBotu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_zhuwei_buff', confirmLukangZhuweiBuff)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_zhuwei', confirmLukangZhuwei)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_keshou', confirmLukangKeshou)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvbu_jing_zhanshen', confirmLvbuJingZhanshen)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caiwenji_jie_beige', confirmCaiwenjiJieBeige)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongcheng_chengzhao', confirmDongchengChengzhao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanping_jie_longyin', confirmGuanpingLongyin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xushu_zhuhai', confirmXushuZhuhai)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoutai_fenji', confirmZhoutaiFenji)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luzhi_qingzhong', confirmLuzhiQingzhong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dengzhi_xiuhao', confirmDengzhiXiuhao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dengzhi_sujian', confirmDengzhiSujian)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_sp_panqin', confirmMenghuoSpPanqin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_sp_manwang_item', confirmMenghuoSpManwangItem)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yujin_mou_xiayuan', confirmYujinMouXiayuan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yujin_mou_jieyue', confirmYujinMouXiayuan)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jiangqin_jianyi', confirmJiangqinJianyi)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guojia_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guojia_jie_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvbu_jie_liyu', confirmLvbuJieLiyu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qiaozhou_xingbu', confirmQiaozhouXingbu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liuyan_tushe', confirmLiuyanTushe)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lisu_kuizhu', confirmLisuKuizhu)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lisu_kuizhu', respondLisuKuizhuTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_kuizhu_discard', pickLisuKuizhuDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_kuizhu_gain', pickLisuKuizhuGain)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lisu_kuizhu_option', confirmLisuKuizhuOption)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lisu_kuizhu_damage', respondLisuKuizhuDamage)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_lixun_discard', pickLisuLixunDiscard)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_lianhuan', respondPangtongLianhuan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diaodu', confirmLvfanDiaodu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diaodu_use', confirmLvfanDiaoduUse)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diancai', confirmLvfanDiancai)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunshao_bizheng', confirmSunshaoBizheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuyan_lanjiang', confirmWuyanLanjiang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuyan_lanjiang_ask', respondWuyanLanjiangAsk)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lvfan_diaodu', respondLvfanDiaoduTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'sunshao_bizheng', respondSunshaoBizhengTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'sunshao_yidian', respondSunshaoYidian)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wuyan_lanjiang_damage', respondWuyanLanjiangDamage)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wuyan_lanjiang_draw', respondWuyanLanjiangDraw)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'yangzhong_zu_juetu_target', respondJueTuTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'yangzhong_zu_juetu_discard', pickJueTuDiscard)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lvfan_diaodu', pickLvfanDiaodu)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sunshao_bizheng_discard', pickSunshaoBizhengDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xiaoqiao_jie_tianxiang', pickJieTianxiangCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'fazheng_jie_xuanhuo', respondJieXuanhuoTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'fazheng_jie_xuanhuo', pickJieXuanhuoGive)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sunquan_shen_yuheng', pickSunquanShenYuheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunquan_shen_dianli', confirmSunquanShenDianli)

// ─────────────────────────────────────────────────────────────
// 注册
// ─────────────────────────────────────────────────────────────
registerSkillHandler('jushou_mou_zuojun', useZuojun)
registerSkillHandler('xuyou_sp_qingxi', useQingxi)
registerSkillHandler('xuyou_sp_jinmie', useJinmie)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengui_yingtu', confirmYingtu)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jushou_mou_zuojun_choose', chooseZuojunOption)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jushou_mou_zuojun', chooseZuojunTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xuyou_sp_lipan', respondLipanConfirm)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xuyou_sp_lipan_backfire', respondLipanBackfire)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_sp_qingxi', chooseQingxiTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_sp_jinmie', chooseJinmieTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'stab_discard', respondStabDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_self', confirmXiongjinSelf)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_other', confirmXiongjinOther)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_baoxi', confirmBaoxi)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'dongzhuo_xing_baoxi_pick', pickBaoxiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'dongzhuo_xing_baoxi_target', chooseBaoxiTarget)
registerSkillHandler('xizhicai_mou_jinjin', useJinjin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_xinchuan', confirmXinchuan)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_xinchuan_target', chooseXinchuanTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_xinchuan_discard', pickXinchuanDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_jinjin_name', chooseJinjinName)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_jinjin_pick', chooseJinjinCards)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_target', chooseVirtualTrickSingleTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_holder', chooseVirtualTrickHolder)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_return', chooseJinjinReturnTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_shiji', confirmShiji)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhoubuyi_shiji_use', pickShijiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_target', chooseVirtualTrickSingleTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_holder', chooseVirtualTrickHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun', confirmSilun)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhoubuyi_silun_pick', pickSilunCard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun_place', chooseSilunPlace)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_silun_field', chooseSilunField)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying', confirmXianying)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'qinlang_xianying_discard', pickXianyingDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying_end', confirmXianyingEnd)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying_end_finish', finishXianyingEnd)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'qinlang_xianying_end_target', chooseXianyingEndTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'qinlang_xianying_end_holder', chooseXianyingEndHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_mou_jibian', respondJibian)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_choose', chooseMingfangRevealTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_target', chooseMingfangTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_end', chooseMingfangEndTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_mou_mingfang_show', respondMingfangShow)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_weicheng', confirmWeicheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_daoshu_suit', respondDaoshuSuit)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_daoshu_target', chooseDaoshuTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_daoshu_give', pickDaoshuGive)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_sp_funing', confirmFuning)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhaoyan_sp_funing_discard', pickFuningDiscard)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_sp_bingji_choose', chooseBingjiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhaoyan_sp_bingji_target', chooseBingjiTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_tongxie', confirmTongxie)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhaoyan_tongxie_targets', chooseTongxieTargets)
registerSkillResponse(ResponseType.BORROW_SWORD_RESPONSE, 'zhaoyan_tongxie_slash', respondTongxieSlash)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_tongxie_damage', confirmTongxieDamage)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pengyang_xiaofan_choose', chooseXiaofanCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'pengyang_xiaofan_target', chooseXiaofanTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'pengyang_xiaofan_holder', chooseXiaofanHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pengyang_xiaofan_respond', chooseXiaofanResponse)

registerSkillHandler('lvmeng_mou_keji', runLvmengMouKeji)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvmeng_mou_keji', confirmLvmengMouKeji)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lvmeng_mou_keji_discard', pickLvmengMouKejiCard)
registerSkillHandler('caoren_mou_jushou', runCaorenMouJushou)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caoren_mou_jushou', pickCaorenMouJushouCard)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvmeng_mou_duojing', confirmDuojing)
registerSkillHandler('chunyuqiong_mou_lingshu', runChunyuqiongMouLingshu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_lingshu_pick', confirmLingshuPick)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_wankang', confirmWankang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_wankang_slash', respondWankangSlash)
import { ResponseHandler, resolveTargets } from '../skill-registry'
import { Card } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { dealDamage, initDamageJudge, initDiaochanSpSizhi, drawForGeneral, registerDamageHook, registerDamageInterceptHook } from './damage'
import { initDelayedPindianStart } from './delayed-pindian-start'
import { pindianStart } from './pindian'
import { initJudge, performSkillJudge } from './judge'
import { advanceTurnGuarded, maybeShize } from './skill-core'
import { calcKillDamage, flipGeneral, handleDodgeSucceededAfterRemoval, zhongxinOptionLabel, resolveBorrowSwordSlashUse, settleXuanzhu, resolveJiandjiangTarget, startXiaofanResponse, maybeLiyanDuliangFailure } from './respond'
import { slashDamageOpts, useVirtualSlash, handleTrickCard, zhongxinAvailableOf, runQiangyiSkill, runZhendanSkill, runFanJianSkill, runZhanJueSkill, runDuwuSkill, handleSlashUse, isCardUsableAsAttack, maybeQianya } from './card-play'
import { maybeDiaochanSpSizhi } from './jiaxu-sp-skills'
import { initShefu, ShefuResume } from './shefu'
import { handleUseCardImpl } from './card-use'
import { continueFromPrepPhase, enterDiscardPhaseOrSkip, continueEndPhase, continueJudgePhase, continueTurnFromJudge, findJudgeIntervenor, finishDrawPhaseAfterXunxun, finishJudgePhaseAndContinue, finishTurn, judgeInterveneSkillName, proceedAfterShuomeng, resumeShuomengPhase } from '../turn-manager'
import { initLvboshe } from './lvboshe-skills'
import { initWangjiJie } from './wangji-jie-skills'
import { initCaiwenjiJie } from './caiwenji-jie-skills'
import { initHuatuoSp } from './huatuo-sp-skills'
import { hasSkill, indexOfGeneral, registerDiscardBatchHook, currentRound } from './base'
import { registerAutoExecute } from './auto-execute'
import { resolveLuanwuSlashUse, initRespondSimple } from './respond-simple'
import { confirmShanduanChoice, gainArmorPoints } from './skill-asks'
import { resolveYuzhiReveal } from './skill-resolve'
import { dropLuoyingAskFor, pushHuiyunOptions, tuxiShownCard, validateTuxiRequestedCard } from './respond-helpers'
import { initLiufengSp } from './liufeng-sp-skills'
import { setJudgeRunner } from './guojia-mou-skills'
import { zhangyuPreventDamage } from './zhangyu-skills'
import { guanyuSpYijuePrevent } from './guanyu-sp-skills'
import { huanshiDamageBonus } from './zhuji-skills'
import { maybeZhandingHit, maybeCangxinPrevent } from './buzhi-skills'
import { maybeGuanhaiYouqueHit } from './guanhai-skills'
import { cardDisplayName } from '../card-utils'

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chentai_zu_dongxu_damage', confirmDongxuPierce)
registerSkillHandler('wuguotai_jie_ganlu', runWuguotaiGanlu)
registerSkillHandler('zhuran_mou_jielu', runZhuranMouJielu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuguotai_jie_buyi', confirmWuguotaiBuyi)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'masu_sanyao_target', ((state, general, pending, data) => {
    const syCtx = (pending as { context: Record<string, any> }).context
    state.pendingResponseQueue.shift()
    const syCands = (syCtx.candidateIndices as number[]) ?? []
    const syMax = Math.max(1, (syCtx.maxPicks as number) ?? 1)
    const syPicks = [...new Set((data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : []))
        .filter((i: number) => syCands.includes(i)))].slice(0, syMax)
    if (syPicks.length === 0) return
    for (const idx of syPicks) {
        const victim = state.generals[idx]
        if (!victim?.alive) continue
        addLog(state, `【${getGeneralName(general)}】【散谣】对【${getGeneralName(victim)}】造成1点伤害`)
        dealDamage(state, general, victim, 1)
    }
}) as ResponseHandler)

// 拼点流程在 ./pindian；结算依赖（伤害、虚拟杀、修备收益）在这里注入，保持 index → pindian 单向
initDelayedPindianStart(pindianStart)

// 判定流程在 ./judge；结算依赖在这里注入，保持 index → judge 单向
initJudge({
    advanceTurnGuarded,
    calcKillDamage, flipGeneral, afterDodgeCancelled, maybeShize, slashDamageOpts,
})

// 弘仪（羊徽瑜）在伤害时机发起判定：judge.ts 依赖 damage.ts，反过来注入以免成环
initDamageJudge(performSkillJudge)

// 死志（SP貂蝉）：受伤后的询问由 jiaxu-sp 提供，damage 只持有回调
initDiaochanSpSizhi((state, general) => maybeDiaochanSpSizhi(state, general, 'damage'))

// autoExecute 型 pending 的处理表在 ./auto-execute；结算依赖在这里注入
// 设伏放弃时要重放被扣住的用牌，重放入口在本文件，注入给 shefu.ts（依赖方向守卫不允许反向 import）
// 设伏的扣置链走完后要接回回合推进 / 准备阶段，入口都在本文件与 turn-manager，注入进去
initShefu({ handleUseCardImpl, advanceTurnGuarded, continueFromPrepPhase })

initLvboshe({ useVirtualSlash, advanceTurnGuarded })

initWangjiJie({ useVirtualSlash, handleTrickCard, advanceTurnGuarded })

initCaiwenjiJie({ useVirtualSlash, advanceTurnGuarded })

initHuatuoSp({ useVirtualSlash })

registerSkillOption('zhangjiao_zhi_zhongxin_remove', (state, owner, pending, action) => {
    state.pendingResponseQueue.shift()
    const opt = Number(action)
    const avail = zhongxinAvailableOf(owner)
    const at = avail.indexOf(opt)
    if (at < 0) return
    avail.splice(at, 1)
    addLog(state, `【${getGeneralName(owner)}】【众信】删除选项${zhongxinOptionLabel(opt)}`)
})

// ── 天启（志张角） ─────────────────────────────────────────
registerSkillHandler('zhangjiao_zhi_tianqi', (state, general) => {
    if (!general.alive || !hasSkill(general, 'zhangjiao_zhi_tianqi')) return { error: '未拥有【天启】' }
    // 出牌阶段限一次
    if ((general.skillsUsedThisTurn ?? []).includes('zhangjiao_zhi_tianqi')) {
        return { error: '【天启】本回合已发动过' }
    }
    general.skillsUsedThisTurn = [...(general.skillsUsedThisTurn ?? []), 'zhangjiao_zhi_tianqi']
    const cands = state.generals.map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (cands.length === 0) return { error: '没有可以放置手牌的角色' }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhangjiao_zhi_tianqi', skillName: '天启',
            description: '选择一名角色：将其手牌中本回合被使用过牌名的牌置于其武将牌上，直到其下一次受到伤害',
            candidateIndices: cands,
        },
    })
})

// 设伏之后续接乱武 / 借刀杀人：放弃则按原流程执行，无效则只推进收尾
registerAutoExecute('shefu_resume', (state, _general, _pending, ctx) => {
    const resume = ctx.shefuResume as ShefuResume | undefined
    if (!resume) return
    const negated = !!ctx.shefuNegated
    if (resume.kind === 'luanwu_slash') {
        if (negated) {
            state.pendingLuanwu = {
                jiaxu_luanwu_userIndex: resume.jiaxu_luanwu_userIndex,
                jiaxu_luanwu_remainingIndices: resume.jiaxu_luanwu_remainingIndices,
            }
            return
        }
        resolveLuanwuSlashUse(state, resume.userIndex, resume.cardId,
            resume.jiaxu_luanwu_userIndex, resume.jiaxu_luanwu_remainingIndices, resume.jiaxu_luanwu_nearestIndices)
    } else if (resume.kind === 'borrow_slash') {
        if (negated) return
        resolveBorrowSwordSlashUse(state, resume.userIndex, resume.cardId,
            resume.bladeUserIndex, resume.killTargetIndex)
    }
})

registerSkillHandler('doudizhu_qiangyi', (state, general, data) =>
    runQiangyiSkill(state, general, getGeneralName(general), resolveTargets(state, data)))

registerSkillHandler('zhaoyun_shan_zhendan', (state, general, data) =>
    runZhendanSkill(state, general, data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('zhouyu_jie_fanjian', (state, general, data) =>
    runFanJianSkill(state, general, getGeneralName(general), data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('liuchen_zhanjue', (state, general, data) =>
    runZhanJueSkill(state, general, getGeneralName(general), resolveTargets(state, data)))

registerSkillHandler('zhugeke_duwu', (state, general, data) =>
    runDuwuSkill(state, general, getGeneralName(general), data.cardIds ?? [], resolveTargets(state, data)))

// ── 陆凯 / 郤正：响应、阶段收尾与“指定目标后”的分派 ──
registerAutoExecute('lukai_xuanzhu_settle', (state, general) => settleXuanzhu(state, general))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_draw',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'draw'))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_range',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_sha',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_limit',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'discard'))

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhonghui_zu_yuzhi_reveal',
    (state, general, pending, data) => {
        state.pendingResponseQueue.shift()
        const picked = (data.cardIds as string[] | undefined)?.[0] ?? (data.cardId as string | undefined)
        resolveYuzhiReveal(state, general, picked)
    })

registerAutoExecute('lisu_kuizhu_resume', (state, general) => enterDiscardPhaseOrSkip(state, general))

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'kuailiang_jiandjiang_target',
    (state, general, _pending, data) => {
        state.pendingResponseQueue.shift()
        return resolveJiandjiangTarget(state, general, data.targetIndex as number | undefined)
    })

registerAutoExecute('yangzhong_zu_juetu_resume', (state, general) => {
    enterDiscardPhaseOrSkip(state, general)
})

initRespondSimple({
    advanceTurnGuarded,
    continueEndPhase,
    continueFromPrepPhase,
    continueJudgePhase,
    continueTurnFromJudge,
    dropLuoyingAskFor,
    enterDiscardPhaseOrSkip,
    findJudgeIntervenor,
    finishDrawPhaseAfterXunxun,
    finishJudgePhaseAndContinue,
    finishTurn,
    handleSlashUse,
    isCardUsableAsAttack,
    judgeInterveneSkillName,
    maybeQianya,
    proceedAfterShuomeng,
    resumeShuomengPhase,
    pushHuiyunOptions,
    startXiaofanResponse,
    tuxiShownCard,
    validateTuxiRequestedCard,
    continueAfterBusuan: (state, general, ctx) =>
        continueGuoyiAfterBusuan(state, general, Number(ctx.luoxian_sp_guoyi_kinds ?? 0)),
})

/** 解围①（谋曹仁）：受伤后背面朝上时选择翻面或获得1点护甲 */
registerSkillOption('caoren_mou_jiewei', (state, general, pending, action) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, 'caoren_mou_jiewei')) return
    if (action === 'armor') {
        gainArmorPoints(state, general, 1, '解围')
        return
    }
    if (action === 'flip' && general.flipped) flipGeneral(state, general, '解围')
})

/** 急攻（界郭图逢纪）：选择摸牌数 */
registerSkillOption('guotu_jie_jigong', (state, general, pending, action) => {
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const count = action === 'draw1' ? 1 : action === 'draw2' ? 2 : action === 'draw3' ? 3 : 0
    if (count <= 0) return
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    general.jigongActive = true
    general.jigongDrawn = drawn.length
    addLog(state, `【${getGeneralName(general)}】发动【急攻】，摸${drawn.length}张牌，本回合手牌上限等于本阶段造成的伤害`)
})

initLiufengSp({ continueFromPrepPhase })

// 督粮（李严）：弃置类失去手牌（含弃牌阶段、技能弃置）后判定使命是否失败
registerDiscardBatchHook((state) => maybeLiyanDuliangFailure(state))

setJudgeRunner(performSkillJudge)

// 斩钉（族吴班）：命中时计入次数限制并整理手牌；藏心②（陆郁生）：红桃牌防伤
registerDamageHook(zhangyuPreventDamage)

registerDamageHook(guanyuSpYijuePrevent)

// 还施①（朱绩）：本回合第一张【杀】伤害 +1
registerDamageHook(huanshiDamageBonus)

registerDamageHook((state, _attacker, _target, amount, info) => {
    maybeZhandingHit(state, info?.cardId)
    // 诱阙（管亥）：拼点后那张【杀】造成伤害则管亥摸两张
    maybeGuanhaiYouqueHit(state, info?.cardId)
    return amount
})

registerDamageInterceptHook(({ state, target }) => maybeCangxinPrevent(state, target))
import { guardSkill } from './skill-primitives'
import { resolveMingdian, handleFenjian, useLuyushengShixi, useLujingTanfeng, useLukangGucheng, useYangxiuJiewu, useWanglingBolong } from './skill-resolve'

// 经典 / 平衡池的补丁技能（界张辽突袭、界刘备激将）：注册表在 import 时生效，
// 只把 index 私有原语与摸牌阶段收尾注进去
/** 藏拙（界卧龙诸葛）：记录一个牌名；未满 X 个时继续询问 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wolong_jie_cangzhuo', ((state, general, pending, data) => {
    const ctx = (pending as { context: Record<string, unknown> }).context
    state.pendingResponseQueue.shift()
    const max = (ctx.cangzhuoMax as number | undefined) ?? 1
    // action 是"这次记录的牌名"，`done` 表示到此为止，`decline` 表示不发动。
    // 原来只排除了 done，于是点"不发动"会把字符串 decline 当牌名记进 cangzhuoNames，
    // 还写一条「记录【decline】」的日志，并继续追问（checks/engine/_decline-probe.ts 抓到）。
    const action = data.action as string | undefined
    const name = action && action !== 'done' && action !== 'decline' ? action : undefined
    const names = [...(general.cangzhuoNames ?? [])]
    if (name) {
        if (names.length >= max) return
        names.push(name)
        general.cangzhuoNames = names
        general.cangzhuoRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【藏拙】记录【${cardDisplayName({ name } as Card)}】`)
    }
    if (name && names.length < max) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: { ...ctx, cangzhuoMax: max },
        })
    }
}) as ResponseHandler)
// 族系列：每个技能一个处理器，不再分组分派
registerSkillHandler('chenqun_zu_mingdian',
    guardSkill('chenqun_zu_mingdian', (state, general, data) => resolveMingdian(state, general, data.cardIds ?? [])))

registerSkillHandler('chentai_zu_fenjian', guardSkill('chentai_zu_fenjian', handleFenjian))

registerSkillHandler('luyusheng_zu_shixi', guardSkill('luyusheng_zu_shixi', useLuyushengShixi))

registerSkillHandler('lujing_zu_tanfeng', guardSkill('lujing_zu_tanfeng', useLujingTanfeng))

registerSkillHandler('lukang_zu_gucheng', guardSkill('lukang_zu_gucheng', useLukangGucheng))

registerSkillHandler('yangxiu_zu_jiewu', guardSkill('yangxiu_zu_jiewu', useYangxiuJiewu))
import { initPindian } from './pindian'
import { applyXiubeiGain, dropSlashDodgePrompts, applyLingshuResponse, applyDongxuDodge, expirePingjian, resumeXuanqiuExtra, zuojunCleanupUse, zuojunUseNextStep, shefuNegateApplies } from './stage-impls'
import { handAndEquipOf, resumeMituPindian, applyXuanzhuResponse, applyZhendanRespond, blockedByQianxi, markPlayedBasic, discardRandomHandCardOf, useVirtualDuel, confirmCaseYangzhongJueTuKeep, resolveSkillOption, zhenshanRequiredBasic } from './respond'
import { gainRandomCardFrom, maybeZhongyong, noteSlashTargetResolved, resolveMoukuiJingAfter, resumeSheyanExtra, binglinResume, dispatchCardUse, handleBasicCard, maybeXiaceExtraResolve, handleWushengAttack, maybeJuewei, markBasicUsed, maybeDoubleSwords, maybeWenyangQuedi, startBinglin, triggerJianjiang, consumeWineBonus, getDirectionalTargets } from './card-play'
import { recordYujinRestriction } from './luxun-mou-skills'
import { resumeWuyiShibianExtraTrick as resumeWuyiShibianExtraTrickFn } from './wuyi-skills'
import { initDuelResponse } from './duel-response'
import { resolveChengbianDuel } from './liubei-sp-skills'
import { triggerChongzhen, drawTwoCount, resolveXiantuCost, cannotUseHandCards, triggerJianying, ZHENLIE_TRICK_NAMES, fuqiBlocksResponse, equippedCount, isZhichiImmune, maybeCongjian, resolveNegateWindow } from './skill-core'
import { triggerWujingDuelResolved, maybeXuanqiu, maybeYidianDefer, maybePangtongLianhuanDefer, maybeHongyuan, maybeWeishuDraw, maybeYingtuTrigger } from './skill-hooks'
import { maybeXingwenchouLianzhanDefer } from './zhugeguo-skills'
import { afterDodgeCancelled, initDodgeResponse } from './dodge-response'
import { initAutoExecute } from './auto-execute'
import { juetaoStep, lanjiangDrawStep, maybeXianyingEnd, resumeAfterBizheng, xiaofanAfter, consumeTuishiBuff } from './skill-asks'
import { initCardUse } from './card-use'
import { GameState, GeneralInstance } from 'sgsoffline-shared'
import { handleUseSkillImpl, slashLimitReached } from './skill-use'
import { maybeKuangaoDefer } from './wenqin-kuangao'
import { maybeChengxiangSpDefer } from './caochong-sp-skills'
import { initRespondConfirm } from './respond-confirm'
import { beginActionPhase, finishDiscardPhaseTail, startJudgePhase } from '../turn-manager'
import { continueYingtuGive } from './chengui-skills'
import { initRespondBatch } from './respond-batch'
import { gainedHandBaseline, ownershipBaseline, tuxiPickCap } from './respond-helpers'
import { continueGuoyiAfterBusuan } from './luoxian-sp-skills'

registerSkillHandler('wangling_zu_bolong', guardSkill('wangling_zu_bolong', useWanglingBolong))
initPindian({
    applyXiubeiGain, calcKillDamage, dropSlashDodgePrompts,
    gainRandomCardFrom, handAndEquipOf, slashDamageOpts, useVirtualSlash,
    continueMitu: resumeMituPindian,
    recordYujinRestriction,
})

// 决斗响应在 ./duel-response；结算依赖在这里注入，保持 index → duel-response 单向
initDuelResponse({
    triggerChengbianDuelResolved: resolveChengbianDuel,
    applyXuanzhuResponse, applyZhendanRespond, applyLingshuResponse, blockedByQianxi, isCardUsableAsAttack,
    markPlayedBasic, maybeShize, startXiaofanResponse, triggerChongzhen, triggerWujingDuelResolved,
})

// 闪/杀响应在 ./dodge-response；结算依赖在这里注入，保持 index → dodge-response 单向
initDodgeResponse({
    applyDongxuDodge,
    applyLingshuResponse,
    applyXuanzhuResponse, applyZhendanRespond, blockedByQianxi, calcKillDamage, discardRandomHandCardOf,
    applyStabSlashHit,
    handleDodgeSucceededAfterRemoval, markPlayedBasic, maybeZhongyong, noteSlashTargetResolved,
    slashDamageOpts, startXiaofanResponse, triggerChongzhen,
})

initAutoExecute({
    advanceTurnGuarded, drawTwoCount, expirePingjian, handleTrickCard, juetaoStep, lanjiangDrawStep,
    maybeXianyingEnd, resolveMoukuiJingAfter, resolveXiantuCost, resumeAfterBizheng, resumeSheyanExtra,
    resumeXuanqiuExtra, useVirtualDuel, xiaofanAfter, zuojunCleanupUse, zuojunUseNextStep,
    resumeWuyiShibianExtraTrick: resumeWuyiShibianExtraTrickFn,
    binglinResume,
    // const 声明在文件后段，这里用惰性转发，避免模块顶层求值时命中 TDZ
    respondSunshaoBizhengTarget: (state, general, pending, data) =>
        respondSunshaoBizhengTarget(state, general, pending, data),
})

// 用牌入口在 ./card-use；下游分发在这里注入
initCardUse({
    cannotUseHandCards, consumeTuishiBuff, dispatchCardUse, shefuNegateApplies,
    // 狭策（SP陈宫）：武圣 / 龙怒 / 朱雀羽扇等转化牌分支直接调这个入口，不经 dispatchCardUse，
    // 额外结算在这里补齐
    handleBasicCard: (state: GameState, general: GeneralInstance, card: Card, cardIdx: number, targets: GeneralInstance[]) => {
        const outcome = handleBasicCard(state, general, card, cardIdx, targets)
        if (!(outcome && 'error' in outcome)) maybeXiaceExtraResolve(state, general, card, targets)
        return outcome
    },
    handleTrickCard, handleUseSkillImpl, handleWushengAttack, isCardUsableAsAttack, maybeJuewei,
    maybeXuanqiu, maybeYidianDefer, maybeXingwenchouLianzhanDefer, maybePangtongLianhuanDefer, triggerJianying,
    maybeKuangaoDefer, maybeJiaodiDefer, maybeChengxiangSpDefer,
})

initRespondConfirm({
    ZHENLIE_TRICK_NAMES,
    advanceTurnGuarded,
    applyXuanzhuResponse,
    beginActionPhase,
    blockedByQianxi,
    calcKillDamage,
    confirmCaseYangzhongJueTuKeep,
    continueFromPrepPhase,
    continueTurnFromJudge,
    continueYingtuGive,
    drawTwoCount,
    enterDiscardPhaseOrSkip,
    finishDiscardPhaseTail,
    finishDrawPhaseAfterXunxun,
    finishJudgePhaseAndContinue,
    finishTurn,
    fuqiBlocksResponse,
    markBasicUsed,
    maybeDoubleSwords,
    maybeWenyangQuedi,
    proceedAfterShuomeng,
    resolveSkillOption,
    resumeShuomengPhase,
    slashDamageOpts,
    startBinglin,
    startJudgePhase,
    startXiaofanResponse,
    triggerJianjiang,
})

initRespondBatch({
    applyDongxuDodge,
    applyLingshuResponse,
    applyXuanzhuResponse,
    applyZhendanRespond,
    blockedByQianxi,
    cannotUseHandCards,
    consumeWineBonus,
    continueFromPrepPhase,
    equippedCount,
    finishTurn,
    fuqiBlocksResponse,
    gainedHandBaseline,
    getDirectionalTargets,
    isZhichiImmune,
    isCardUsableAsAttack,
    maybeCongjian,
    maybeDoubleSwords,
    maybeHongyuan,
    maybeQianya,
    maybeWeishuDraw,
    maybeYingtuTrigger,
    ownershipBaseline,
    resolveNegateWindow,
    slashLimitReached,
    triggerJianjiang,
    tuxiPickCap,
    tuxiShownCard,
    validateTuxiRequestedCard,
    zhenshanRequiredBasic,
})

