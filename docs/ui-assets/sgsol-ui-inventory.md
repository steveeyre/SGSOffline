# 三国杀OL互通版 UI 素材清单

来源：`三国杀OL互通版 4.0.4` APK（豌豆荚渠道包）内的 LayaAir 离线缓存 `assets/cache/https.__web.sanguosha.com_220_sgsolApp/`。

- 解包整理：63 个核心 UI 图集，共 **2626** 张透明 PNG 切片，约 **27.5 MB**，落在 `client/public/image/ui/sgsol/`。
- 预览图：`docs/ui-assets/previews/`（按图集生成的缩略图拼版，文件名可对应下表）。
- 原理：缓存文件名 = `CRC32("/res/" + 资源相对路径)` 的 8 位十六进制；KTX 为 ASTC 4×4/8×8/12×12，可用 `texture2ddecoder` 解码；`.atlas` 实为 TexturePacker JSON，按 `frame/rotated/trimmed/spriteSourceSize` 切图。
- 授权提示：素材版权归游卡桌游/三国杀OL 所有，本目录仅作风格研究与个人非商用参考，不要二次分发或商用。

## 与当前改进方向的对应关系

| 方向 | 推荐素材 | 说明 |
|---|---|---|
| 大按钮层级 / 取消 / 确定 / 结束回合状态 | `table/Common__baseUI1`：`btn_nrm`、`secbtn_nrm/dis/recv/sp/sub`、`pribtn_*`、`wndbtn_cls/nrm/special`；`table/game__gameBase`：`btn_continue2`、`btn_giveup2_0`、`btn_menu3_0`、`btn_setting2_0` | 区分主/次/禁用按钮，统一按下/禁用态 |
| 技能按钮与技能区融合 | `table/game__gamewindow`：`skill2025_option_normal/select/disable/lock`、`skill2025_bg_card/content/ex`、`skill_win_close/hide`、`skill_tab_normal/select`；`table/game__gameBase`：`fxSkill_active/normal/preview` | 技能按钮、技能面板、选项卡状态成套 |
| 选中目标 / 反选 / 取消反馈 | `select_result/selectGeneral__selectGeneral`：`select_general_kuang_self_new`、`select_general_kuang_other_new`、`normal_select_border`、`normal_select_border_2`、`confirm_select_word`、`cancel_select_word`、`had_select_word` | 目标框、已选/未选、确认/取消文字可直接参考 |
| 手牌上限 / 手牌区提示 | `table/game__seat`：`card_num_bg_new`、`card_num_mingpai_bg`；`table/game__seatBottom`：`other_hand_card_bg`、`seat_bottom_alpha_img`；`cards/cards__cards`：`C_*_Nor` 牌名横幅 | 手牌数量角标、明牌角标、牌名条 |
| 标记 / 状态 / 转换技进度图形化 | `table/game__seat`：`SeatRoundState_0`、`SeatSate_Yin/Yang`、`Seat_ClickTipTex`、`bao_ji_0..9`、`FX_LS_Hong_0..9`；`table/game__seatDead`：`Seat_Dead_0..4`、`Seat_Dead_Special_*` | 阴阳、标记、断肠/濒死等字形与数字 |
| 牌面 / 牌背 / 可用牌区分 | `cards/cards__cards`（494 张牌名横幅）、`cards/emptyCards__emptyCards`（`cardBack_0..5,12`）、`cards/pokerCards__pokerCards`（`poker_*` 红黑牌、`dizhu_logo`、`JiaoDiZhu/QiangDiZhu/BuJiao/buchu`） | 牌背、牌名、叫分/不叫按钮 |
| 座位 / 头像 / 势力 / 身份 | `table/game__seat`：`general_seat_base`、`SeatRoundState_*`、`countryWarForce*`；`table/game__seatBottom`：`general_seat_base/bottom`、`seat_select_state_1/3`、`game_grade2..5` | 座位底框、选座态、势力条 |
| 斗地主 / 欢乐成双 | `modes/doudizhu/douDiZhu__*`、`matchddz__*`、`offlinematch__*`、`pokerddzui__*`、`selectGeneral__ddz` | 叫地主、底分、分数、离线/匹配界面 |
| 统率三军 / 4v4 排位 / 2v2 | `modes/rank/match2v2__match2v2`（`match2v2_captain`、`match2v2_confirm_*`、`match2v2_flag_*`、`match2v2_seat_*`）、`match__matchScene`、`paiwei__paiwei`、`matchServer__*`、`room__hallCreateRoom` | 队长、确认条、红蓝座位/旗帜、段位与排位入口 |
| 结算 / 胜负 / 连击 | `select_result/gameResult__gameResult`、`gameover`、`gameMVP`；`modes/rank/.../matchobgameresult` | 胜负底框、连击数字、赞/踩、最佳 |
| 弹窗 / 页签 / 开关 | `table/Common__baseUI1`：`popwin_bg`、`popwnd_bg2`、`window_bg2`、`check_box_*`、`switch_on/off`、`toggle_*`、`tip_bg`、`text_tips_bg`、`common_tab_bg1`、`dmdtab_nrm/sel` | 通用弹窗、复选、开关、页签 |

## 完整图集清单

> 本地目录均相对 `client/public/image/ui/sgsol/`；预览图相对 `docs/ui-assets/`。

| 分区 | 原图集 | 切片数 | 本地目录 | 代表切片 / 预览 |
|---|---|---:|---|---|
| table | `assets/Common/baseUI1.atlas` | 335 | `table/Common__baseUI1/` | btn_nrm / secbtn_nrm / popwin_bg / check_box_normal / switch_on；previews/Common_baseUI1_1.png, previews/Common_baseUI1_2.png |
| table | `assets/game/banCountry.atlas` | 8 | `table/game__banCountry/` |  |
| table | `assets/game/gameBase.atlas` | 177 | `table/game__gameBase/` | btn_continue2 / fxSkill_active / game_tips_bg / gameview_tool_btn_chat；previews/game_gameBase_1.png, previews/game_gameBase_2.png |
| table | `assets/game/gamewindow.atlas` | 33 | `table/game__gamewindow/` | skill2025_option_* / skill_win_close / card_refresh_btn；previews/game_gamewindow.png |
| table | `assets/game/generalToolView.atlas` | 19 | `table/game__generalToolView/` | generalTool_*_icon / general_sealSkill_icon；previews/game_generalToolView.png |
| table | `assets/game/gusheWords.atlas` | 78 | `table/game__gusheWords/` |  |
| table | `assets/game/rogueSelect.atlas` | 12 | `table/game__rogueSelect/` |  |
| table | `assets/game/seat.atlas` | 293 | `table/game__seat/` | SeatRoundState_0 / card_num_bg_new / BaoJi 数字 / FX_LS_Hong_*；previews/game_seat_1.png, previews/game_seat_2.png |
| table | `assets/game/seatBottom.atlas` | 23 | `table/game__seatBottom/` | general_seat_base / seat_select_state_1/3；previews/game_seatBottom.png |
| table | `assets/game/seatDead.atlas` | 28 | `table/game__seatDead/` | Seat_Dead_0..4 / Seat_Dead_Special_*；previews/game_seatDead.png |
| table | `assets/game/selectSkin.atlas` | 20 | `table/game__selectSkin/` |  |
| table | `assets/game/shouQiKaWindow.atlas` | 14 | `table/game__shouQiKaWindow/` |  |
| table | `assets/game/tianshu.atlas` | 5 | `table/game__tianshu/` |  |
| table | `assets/skill/peixiuSpBg.atlas` | 11 | `table/skill__peixiuSpBg/` |  |
| cards | `assets/cards/activityCards.atlas` | 2 | `cards/cards__activityCards/` |  |
| cards | `assets/cards/cards.atlas` | 494 | `cards/cards__cards/` | C_BaiChu_Nor / C_HuoGong_Nor / C_Sha_Nor 等 494 张；previews/cards_cards_1.png, previews/cards_cards_2.png |
| cards | `assets/cards/emptyCards.atlas` | 7 | `cards/cards__emptyCards/` | cardBack_0..5 / cardBack_12；previews/cards_emptyCards.png |
| cards | `assets/cards/pokerCards.atlas` | 75 | `cards/cards__pokerCards/` | poker_black_A / poker_red_K / JiaoDiZhu / QiangDiZhu / BuJiao；previews/cards_pokerCards.png |
| modes/doudizhu | `assets/douDiZhu/doudizhu.atlas` | 47 | `modes/doudizhu/douDiZhu__doudizhu/` | ddz 入口与奖励图标；previews/douDiZhu_doudizhu.png |
| modes/doudizhu | `assets/douDiZhu/jbs.atlas` | 34 | `modes/doudizhu/douDiZhu__jbs/` |  |
| modes/doudizhu | `assets/douDiZhu/jbsLvUp.atlas` | 10 | `modes/doudizhu/douDiZhu__jbsLvUp/` |  |
| modes/doudizhu | `assets/douDiZhu/jfsLvUp.atlas` | 16 | `modes/doudizhu/douDiZhu__jfsLvUp/` |  |
| modes/doudizhu | `assets/douDiZhu/matchSceneBtn.atlas` | 14 | `modes/doudizhu/douDiZhu__matchSceneBtn/` |  |
| modes/doudizhu | `assets/matchddz/MatchCurrentMvpScoreWindow.atlas` | 3 | `modes/doudizhu/matchddz__MatchCurrentMvpScoreWindow/` |  |
| modes/doudizhu | `assets/matchddz/ObGameTeamTitleInfo.atlas` | 19 | `modes/doudizhu/matchddz__ObGameTeamTitleInfo/` |  |
| modes/doudizhu | `assets/matchddz/OfflineDDZScoreAndToolView.atlas` | 30 | `modes/doudizhu/matchddz__OfflineDDZScoreAndToolView/` |  |
| modes/doudizhu | `assets/matchddz/OfflineTableUserSeat.atlas` | 18 | `modes/doudizhu/matchddz__OfflineTableUserSeat/` | 离线桌座位/座位号；previews/matchddz_OfflineTableUserSeat.png |
| modes/doudizhu | `assets/matchddz/matchddz.atlas` | 36 | `modes/doudizhu/matchddz__matchddz/` | ob_game_player_blue/red_bg / offlineddzs_* / ob_score_0..9；previews/matchddz_matchddz.png |
| modes/doudizhu | `assets/matchddz/matchddzSelectGeneral.atlas` | 29 | `modes/doudizhu/matchddz__matchddzSelectGeneral/` | ddz_selectgeneral_bg / ddz_dizhu_icon / ddz_be_dizhu；previews/matchddz_matchddzSelectGeneral.png |
| modes/doudizhu | `assets/matchddz/matchobgameresult.atlas` | 6 | `modes/doudizhu/matchddz__matchobgameresult/` |  |
| modes/doudizhu | `assets/offlinematch/offlineddzscoreandtool.atlas` | 12 | `modes/doudizhu/offlinematch__offlineddzscoreandtool/` |  |
| modes/doudizhu | `assets/offlinematch/offlinematchjoinui.atlas` | 4 | `modes/doudizhu/offlinematch__offlinematchjoinui/` |  |
| modes/doudizhu | `assets/offlinematch/offlinematchobgameresult.atlas` | 4 | `modes/doudizhu/offlinematch__offlinematchobgameresult/` |  |
| modes/doudizhu | `assets/offlinematch/offlinematchpause.atlas` | 2 | `modes/doudizhu/offlinematch__offlinematchpause/` |  |
| modes/doudizhu | `assets/pokerddzui/ResultPokerWindow.atlas` | 6 | `modes/doudizhu/pokerddzui__ResultPokerWindow/` |  |
| modes/doudizhu | `assets/pokerddzui/pokerddztip.atlas` | 1 | `modes/doudizhu/pokerddzui__pokerddztip/` |  |
| modes/doudizhu | `assets/pokerddzui/pokerddzui.atlas` | 15 | `modes/doudizhu/pokerddzui__pokerddzui/` |  |
| modes/doudizhu | `assets/selectGeneral/ddz.atlas` | 12 | `modes/doudizhu/selectGeneral__ddz/` |  |
| modes/rank | `assets/exportCommon/matchServerBaseUI.atlas` | 2 | `modes/rank/exportCommon__matchServerBaseUI/` |  |
| modes/rank | `assets/exportCommon/matchServerWinBase.atlas` | 3 | `modes/rank/exportCommon__matchServerWinBase/` |  |
| modes/rank | `assets/exportCommon/winAtlas.atlas` | 4 | `modes/rank/exportCommon__winAtlas/` |  |
| modes/rank | `assets/exportCommon/winBase.atlas` | 9 | `modes/rank/exportCommon__winBase/` | wnd_bg_small/dec / wnd_cls / sqtab_nrm/sel；previews/exportCommon_winBase.png |
| modes/rank | `assets/hero1v1/hero1v1.atlas` | 5 | `modes/rank/hero1v1__hero1v1/` |  |
| modes/rank | `assets/match/matchScene.atlas` | 24 | `modes/rank/match__matchScene/` | ddz_tab_0/1 / eliteRankUI_tab_line；previews/match_matchScene.png |
| modes/rank | `assets/match2v2/match2v2.atlas` | 22 | `modes/rank/match2v2__match2v2/` | match2v2_captain / confirm_* / flag_* / seat_*；previews/match2v2_match2v2.png |
| modes/rank | `assets/matchServer/matchServer.atlas` | 32 | `modes/rank/matchServer__matchServer/` |  |
| modes/rank | `assets/matchServer/national.atlas` | 19 | `modes/rank/matchServer__national/` |  |
| modes/rank | `assets/matchServerPaiWei/matchServerPaiWei.atlas` | 19 | `modes/rank/matchServerPaiWei__matchServerPaiWei/` |  |
| modes/rank | `assets/paiwei/FRankUI.atlas` | 69 | `modes/rank/paiwei__FRankUI/` |  |
| modes/rank | `assets/paiwei/dfmatchrankwinui.atlas` | 9 | `modes/rank/paiwei__dfmatchrankwinui/` |  |
| modes/rank | `assets/paiwei/newpaiweielitepart.atlas` | 30 | `modes/rank/paiwei__newpaiweielitepart/` |  |
| modes/rank | `assets/paiwei/paiwei.atlas` | 86 | `modes/rank/paiwei__paiwei/` | paiwei 段位、连胜、任务；previews/paiwei_paiwei_1.png, previews/paiwei_paiwei_2.png |
| modes/rank | `assets/paiwei/paiweiAdv.atlas` | 7 | `modes/rank/paiwei__paiweiAdv/` |  |
| modes/rank | `assets/playMethod/playmethod.atlas` | 24 | `modes/rank/playMethod__playmethod/` |  |
| modes/rank | `assets/record/recordUI.atlas` | 16 | `modes/rank/record__recordUI/` |  |
| modes/rank | `assets/room/hallCreateRoom.atlas` | 84 | `modes/rank/room__hallCreateRoom/` | 房间/模式选择底图与座位；previews/room_hallCreateRoom_1.png, previews/room_hallCreateRoom_2.png |
| modes/rank | `assets/roomTable/friendInvite.atlas` | 13 | `modes/rank/roomTable__friendInvite/` |  |
| modes/rank | `assets/selectGeneral/selectgeneraldfmatch.atlas` | 22 | `modes/rank/selectGeneral__selectgeneraldfmatch/` |  |
| select_result | `assets/gameResult/gameMVP.atlas` | 6 | `select_result/gameResult__gameMVP/` |  |
| select_result | `assets/gameResult/gameResult.atlas` | 34 | `select_result/gameResult__gameResult/` | zhanji_barBg* / get_zan_*；previews/gameResult_gameResult.png |
| select_result | `assets/gameResult/gameover.atlas` | 28 | `select_result/gameResult__gameover/` | window_gameresult_bg / r_liansheng_0..9 / shibai_kuang；previews/gameResult_gameover.png |
| select_result | `assets/selectGeneral/figure.atlas` | 12 | `select_result/selectGeneral__figure/` |  |
| select_result | `assets/selectGeneral/selectGeneral.atlas` | 95 | `select_result/selectGeneral__selectGeneral/` | confirm/cancel_select_word / select_general_kuang_* / ban_mask；previews/selectGeneral_selectGeneral_1.png, previews/selectGeneral_selectGeneral_2.png |

## 复现脚本（`.batch/`，不入库）

- `.batch/extract_png_cache.py`：从 APK 缓存按魔数分拣 PNG/KTX/JSON。
- `.batch/decode_ktx_thumbs.py`：ASTC KTX 解码与缩略图。
- `.batch/resolve_resources.py`：按 CRC32 解析 `resources_map.json`（路径 ↔ 缓存文件 ↔ 贴图）。
- `.batch/extract_tp.py` + `.batch/build_ui_pack.py`：TexturePacker JSON 切片并复制到 `client/public/image/ui/sgsol/`。
