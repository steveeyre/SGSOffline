# 设计文档整理（2026-12-26）

按 `docs/README.md` 的文档分流规则清理 `docs/design/`：设计稿里的实施流水与历史读数迁到本日志，删掉会过期的硬计数，并把重叠的小文档合并；设计文档只留口径、命令与指针。

## 本次结构改动

- `data-context-taxonomy.md` 与 `data-context-stages.md` 合并进 `data-pending-context.md`（成为「语义分类与命名模板」「响应阶段与字段分布」两节），旧文件删除。
- `mode-oddity.md` 与 `mode-point-pick.md` 合并为 `mode-pick-extras.md`（「选将附加规则：奇技与点将」），旧文件删除；`arch-overview.md`、`mode-four-v-four.md`、`docs/README.md` 的引用同步更新。
- `ai-opponent-model.md` §7 压缩为入口段：机制方向表、集中度 / 单花色维度说明、从 xlsx 映射规则与新增武将检查清单并入 `ai-keep-tendency.md`。
- 去掉 `data-pending-context.md`、`arch-trigger-model.md`、`data-general-calibration.md` 里的硬计数（字段数、函数个数、局数等）与 `RESUME_VERSION` 具体值；`test-skill-audit.md` 的「当前约 29 组 / 123 对」改为以命令输出为准。
- `arch-overview.md` 补上 `FourVFour` 模式与 Roguelike 新增模块；`docs/README.md` 同步索引并对 `test-skill-audit.md` 的描述去掉「B/C/D 规划」。
- `test-skill-rule-baseline.md` 的「相关文档」补到 `test-skill-audit.md` 的互链。

验证：`node scripts/run-checks.mjs doc-links`（在 `client/` 下）通过。

## 迁出：PendingContext 改名已还清单

以下原样迁自 `data-pending-context.md`「已还清单（按语义改名的收尾）」一节，保留当时的字段名与数字。

### 已还清单（按语义改名的收尾）

`shensuPhase` → `xiahouyuan_shensu_phase`（1 = 神速①跳过判定+摸牌、2 = 神速②弃装备跳过出牌阶段；
界神速多选项不写）。原来写了两个值却没人读，接上读取方后由日志标注与「②出牌阶段必须已跳过」的幂等校正消费，
基神速一/二 的 9 条断言在 `_checks-skills-3b.ts`。

`X` / `Y` 这种单字母占位名已全部读出语义并改名（`chengqiX` 除外，见下）：

| 旧名 | 新名 | 语义来源 |
|---|---|---|
| `benyuX` | `chengyu_benyu_attackerHandCount` | 贲育：伤害来源的手牌数，作为「摸至 / 弃至」的基准 |
| `chenyaX` | `wanghun_zu_chenya_nameLength` | 沉雅：要求重铸的牌名字数（取目标手牌数） |
| `huaiyiX` | `gongsunyuan_huaiyi_maxPicks` | 怀异：本次最多可选的牌数 |
| `huanghanX` | `zhongyu_zu_huanghan_drawCount` | 惶汗：摸牌数 |
| `jianzhuanX` | `caoshuang_mou_jianzhuan_activateCount` | 渐专：本阶段第几次发动（X） |
| `jiejianX` | `zhongyu_zu_jiejian_cardOrdinal` | 捷谏：本回合使用的第几张牌 |
| `jieliY` | `zhongyao_zu_jieli_maxNameLength` | 诫厉：本回合用过的牌名字数最大值（Y） |
| `jinjinX` | `qinlang_sp_jinjin_handLimitGap` | 竲谨：手牌上限与体力的差值 |
| `sankuangX` | `xunchen_zu_sankuang_givenCardCount` | 三恇：本次给出的牌数 |
| `shanjiaX` | `caochun_shanjia_discardCount` | 缮甲：摸完后需弃置的张数 |
| `xiaofanX` | `pengyang_xiaofan_lostCategoryCount` | 嚣翻：已损失牌类别的计数（X，决定观看张数 X+1） |
| `xieshuX` | `zhonghui_zu_xieshu_discardCount` | 挟术：弃置张数 |
| `xinchuanX` | `xizhicai_mou_xinchuan_drawCount` | 薪传：先摸的张数 |
| `jieliCandidates` | `zhongyao_zu_jieli_candidateIndices` | 诫厉：可选目标的座位集合 |
| `chengqiX`（`GeneralInstance` 上也有一份） | `zhongyao_zu_chengqi_nameLength` | 承启：转化牌的名字数之和 X；`shared` 与引擎一起改 |
| `chengqiName`（同上） | `zhongyao_zu_chengqi_name` | 承启：本次选定的牌名 |
| `chengqiCostIds` | `zhongyao_zu_chengqi_costIds` | 承启：本次转化的牌 id |

按「单文件私有包」整批还的 60 个（47 个技能前缀，涉及 34 个文件），挑几个典型的：

| 旧名 | 新名 |
|---|---|
| `xuanzhuName` / `xuanzhuSuit` / `xuanzhuValue` / `xuanzhuYangForm` | `lukai_xuanzhu_cardName` / `_suit` / `_value` / `_yangForm` |
| `sheyanCardId` / `sheyanExtra` / `sheyanExtraTarget` | `dongyun_sheyan_cardId` / `_extra` / `_extraTarget` |
| `anGuoStep` / `anGuoGained` / `anGuoSlashCardId` | `zhuzhi_anguo_step` / `_gained` / `_slashCardId` |
| `runweiTargetIndex` / `runweiOwnerIndex` | `luyusheng_runwei_targetIndex` / `_ownerIndex` |
| `shiyuStep`（`shiyuGuesses` 保留原名） | `wangyuanji_shiyu_step` |

两个字段没能改：`shiyuGuesses`（王元姬诗娱）与 `qizhiJiePartner`（王基奇制）同时是
`GeneralInstance` 的字段，前缀化要连 `shared` 一起改，退回原名留在基线。
全量映射见 `docs/log/2026-12-09-index-wiring.md` §24。

**shared 同名集中处理（18 个）**：先按「`general.x` / `state.x` 与 `ctx.x` 同时出现」筛出真·两处存的字段，
`shared/src/types/general.ts` 与引擎一起改：`bixinCardIds/Category/Stage` → `zhangzhi_bixin_*`、
`fumanCardId` → `mazhong_fuman_cardId`、`huiyunShownCardId/TargetIndex` → `huban_huiyun_*`、
`jueweiRepeatCardId` → `lujing_zu_juewei_repeatCardId`、`manwangStep` → `menghuo_sp_manwang_step`、
`mituOpponentIndex` → `fuhuanghou_sp_mitu_opponentIndex`、`qizhiJiePartner` → `wangji_jie_qizhi_partner`、
`tieqiVictimIndex` → `machao_mou_tieqi_victimIndex`、`xingbuMode` → `qiaozhou_xingbu_mode`、
`xianyingDiscardCounts` → `qinlang_xianying_discardCounts`、`daoshuPhaseKey` → `jianggan_daoshu_phaseKey`、
`weifengYang` → `zhangliao_xing_weifeng_yang`、`shiyuGuesses` → `wangyuanji_shiyu_guesses`、
`congfengYang` → `luxun_sp_congfeng_yang`、`guanguSourceIndex` → `zhongyan_zu_guangu_sourceIndex`。

同名但不是「两处存同一值」的（`extraTargetIndex`、`fendiTargetIndex`、`tianduYang`、`pingjianTiming`、
`xiantuTargetIndex`）保持原样 —— 它们确实是公共语义，按武将前缀反而错。

**私有参数（40 个）**：逐个读完结算再定名，例如 `bingjiAs` → `zhaoyan_sp_bingji_asCard`、
`cangqiUpgrade` → `simayi_jing_cangqi_upgradeOwnerIndex`、`hyRed/hyBlack` → `gongsunyuan_huaiyi_redCount/blackCount`、
`jinjuQizhi` → `wangji_jinqu_qizhiLimit`、`moukuiSlash` → `fuwan_moukui_slashInfo`、
`xiaoguoJie` → `yuejin_xiaoguo_areaPick`、`zhongyongAll` → `zhoucang_zhongyong_allCards`。
剩下 8 个是跨技能通用或共享实现族，进白名单：`description`、`faction`、`options`、`killDamage`、
`prepSkill`、`liyu`、`mouyiGain`、`tianduYang`。

**单文件字段再收一批（39 个，22 个文件）**：基线从 652 降到 613，前缀化 176 → 215。
做法是先把「只出现在 1 个文件」的 55 个列出来，再用「字段名首词的拼音 → `generals.ts` 里唯一匹配的技能 id」
生成候选，人工复核后定名：

| 旧名 | 新名 | 依据 |
|---|---|---|
| `bolongOwnerIndex` / `bolongTargetIndex` | `wangling_zu_bolong_ownerIndex` / `_targetIndex` | 驳龙是族王凌唯一技能 |
| `chenqingOwnerIndex` | `caiwenji_sp_chenqing_ownerIndex` | 陈情（SP蔡文姬） |
| `moshiCategory` / `moshiName` | `caiwenji_sp_moshi_category` / `_name` | 模式（SP蔡文姬） |
| `fuxunGiveToIndex` / `fuxunConvertName` / `fuxunCostCardId` | `wanghun_zu_fuxun_*` | 抚循（族王浑）三个子阶段 |
| `daoshuTargetIndex` / `daoshuCardSuit` | `jianggan_daoshu_*` | 稻述（蒋干） |
| `shijiHolderIndex` / `shijiSuit` / `shijiValue` | `zhoubuyi_shiji_*` | 识记（周不疑）虚拟锦囊三元组 |
| `tuxiMouGainIds` / `tuxiMouDiscardCount` | `zhangliao_mou_tuxi_*` | 突袭（谋）与界版分开 |
| `tuxiJieSkipAction` | `zhangliao_jie_tuxi_skipAction` | 突袭（界） |
| `fendiMax` | `zhujun_shan_fendi_max` | 分地（朱儁·山） |
| `xuanqiuCtx` | `fuhuanghou_xuanqiu_resumeCtx` | 旋丘续跑快照 |
| `zhenlieDeclined` | `wangyi_zhenlie_declined` | 贞烈（王异，界版共用同一键） |

这一批又踩到「同名字段在 `GeneralInstance` 上」：`dinganDrewIndices` 与 `silunRemaining` 两处
`tsc` 报 `Property does not exist`，必须连 `shared/src/types/general.ts` 一起改（见下「两个坑」）。

同批判定为**不该按武将前缀**、留在基线的：`shefu*`（8 个，三个设伏共用 `shefu.ts`）、
`jinjin*`（3 个，`promptVirtualTrickTargets` 的 `kind: 'jinjin'` 公共询问形状）、
`fubingName` / `fubingCount`（同在 `shefu.ts`，属设伏族的「伏兵」子询问）、
`virtualTrickNoSelf`、`discardedCardId`、`firstOwnerIndex`、`declinedIntervenors`（响应链公共语义）。

**批量收口（335 个，128 个文件）**：基线从 613 降到 **278**，前缀化 215 → 550。
前两批靠「字段只出现在一个文件 / 只被一处写」，这批剩下的都是跨 2–3 个文件的，改用**两条互证的机械判据**，
不靠读名字猜归属：

1. 取该字段每个写入点的前 50 行，只保留其中**唯一**出现的技能 id（从 `generals.ts` 的 1625 个真 id 里匹配，
   `baseOf` 把 `_jie_` / `_jing_` / `_mou_` / `_sp_` 变体归到基 id）；
2. 「字段名首词」要与该 id 的片段互证（`anxuReceiverIndex` ↔ `bulianshi_anxu`）。

两条都满足才出候选，任一不满足就留空待人工判断——这条纪律来自用户明确的「不接受按名字猜归属」。
产物 `.batch/p2-attr-map.json`（335 条旧→新），全仓替换 `src` / `checks` / `shared/src`。

为什么必须用写入点而不是读取点：一个公共字段（`attackCard`）会被几十个技能读，写入点却只有出牌流程一处；
按读取点取邻域 id 会把它错判给「最后一个读它的武将」。这也是剩下 278 个迟迟不能继续的原因——
它们多是响应链公共语义（`attackerIndex`、`allowEquip`、`attackCardId` 这类），要先扩白名单再谈前缀化。

## 迁出：抓将决策审计首轮读数与下一步

以下原样迁自 `test-draft-audit.md` §4 与 §6，保留当时的样本、读数与计划。

### 首轮读数（20 局 / 300 个 pick 决策，种子 2000–2019，brawl）

```
选中 = 总分最高                  300 / 300 = 100%
第一/第二名分差中位数            3.0
分桶（<1 / 1–5 / 5–15 / ≥15）   52 / 152 / 82 / 14

项            翻转率   非零占比   量级(中位|值|)
base            61%      100%        58
composition     20%       67%         3
position        18%      100%      11.9
counter          7%       85%       0.5
denial           1%        0%         0
synergy          0%        0%         0
rivalStep        0%        9%         0

抢人步改写选择    17 个（6%）
标签口径后悔值    中位 −5.3；6 套里 1 套差 >1 分
```

四条结论：

1. **选将近似等于「按 `base` 排序」**：`base = maxHp×10 + Σ SKILL_SCORE[skillId]`，
   单项翻转率 61%，量级 58 分，其他项都在 ±12 以内。
2. **`synergy` / `denial` 在乱斗池完全为 0**：`SYNERGY` 配合表收录的是经典池武将
   （郭嘉、刘备、华佗一线），brawl 池的新武将一条都没有——非零占比 0%，不是「影响小」而是「没生效」。
3. **17% 的决策分差 <1**：这些点换任何评分改动都不会改变选择，整局胜率 A/B 在这些点上没有任何分辨率。
4. **后悔值中性偏负**：AI 阵容的标签分中位比「标签贪心」高 5.3 分，6 套里只有 1 套落后 19.6 分。
   也就是说，**在「选谁」这一层，现有评分在标签口径下并不差**——「选将差」目前不是数据支持的结论。

### 下一步

按读数排序，可动的只有两处：

- **补 `synergy` / `denial`**：现在是 0 覆盖，补上一定不会更差（等于把已经写好的项接上）。
  两条路：人工补 `SYNERGY` 表到 brawl 池（工作量大、要人工判断），
  或改用不依赖手写表的信号（例如「对手拿走该将时对手阵容 `teamValue` 的提升」）。
- **提高区分度**：23% 的决策挤在 1 分以内，说明评分在这些局面近乎等价。
  先做这一步，后面任何 A/B 才有分辨率。
