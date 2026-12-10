# 待响应上下文（pending.context）的字段归属与命名

`client/src/engine/pending-context.ts` 的 `PendingContext` 类型目前有 870 个可选字段。
它被当作整条响应链的公共背包：任何技能都能往里塞键，读取方靠字符串键取回。
`context` 的静态类型是 `Record<string, unknown>`，键名写错 `tsc` 不会报，症状只会是「结算里少了一步」。

这篇定两件事：字段怎么命名才能一眼看出归属，以及存量怎么还。

## 命名规则

新字段一律 `<skillId>_<语义>`：

```ts
luotong_jinjian_attackerIndex?: number      // 进谏：伤害来源的座位
zhangjiao_zhi_zhongxin_ownerIndex?: number  // 志张角众信：牌主
```

- `skillId` 取 `generals.ts` 里技能条目的 `id` 原值，不做缩写。前缀里已经带了武将拼音，
  不必再拼第二个前缀，也不要为了短而删字（`xuanqiuCaster` 这种读不出是谁的字段就是反例）。
- 语义段用 camelCase 名词短语：`_attackerIndex`、`_cardId`、`_opts`、`_deleteAfter`。
- 前缀必须真能对上 `generals.ts` 的某个 `id`，否则断言会拦。共享字段见下方白名单。

### 共享字段白名单

这些字段被几十个技能共用，按归属命名反而失义，保持短名：

| 字段 | 用途 |
|---|---|
| `skillId` | 当前正在结算的技能 id（响应链的入口参数） |
| `count` | 数量参数（摸几张、弃几张） |
| `mode` | 子阶段/模式分支 |
| `candidateCardIds` | 候选牌集合 |
| `attackCard` / `attackCardId` | 杀的目标牌与 id |

新增共享字段要在本表登记后再放宽，否则按新字段处理。

## 存量

一次性把几百个字段全改名会让 review 不可读，所以存量走基线文件：

- `client/checks/data/ctx-unprefixed.txt` — 一个字段一行，是「还没带前缀」的名单（行数看命令输出，不写死在这里）。
- 规则是**只减不增**：新字段不在名单里、又没有技能 id 前缀，`_context-keys-check` 直接红。
- 每批只搬一类：按武将包把 `xxx-yyy-skills.ts` 里出现的字段改名前缀化，改完重写基线，
  名单只往下掉。已前缀化的技能族：骆统进谏、谋马超铁骑谋弈、谋沮授佐军、陈珪营图、伏皇后求援、
  志张角众信、乌突骨悍勇、黄权（谋）巧对 / 推城、荀氏（族）清绝、钟琰（族）观骨、张志洗墨、
  糜芳活饿、蒋干（SP）对辩、王基（界）奇制 / 进趋、麻袋（星）阴风、李严赴汉、赵云（转）诈夺、
  张春华缄灭、董允舍宴、孙乾说梦、马谡智满、马超（转）追命、张郃（星）智略、肉鸽兵临。
- 全仓零引用的死字段已删除（`911 → 870`），并加第三条断言防回流：
  「没有声明了却没人读的上下文键」。
- 只写不读的字段（净删 43 个，`870 → 826`）也已删除，并加第四条断言：「没有只写不读的上下文键」。
  这批的判断依据见 [data-context-stages.md](data-context-stages.md)：出现在 `pendingResponseQueue.push`
  的对象字面量里、却没有任何 `ctx.xxx` / 解构读取，就是只写不读。
  判断读取方时**必须把 `checks/` 算进去**：`pindianStage` 只被检查代码读，第一版探针漏掉 `checks/`
  就误删了它（已按 HEAD 恢复 6 处写点并放回基线）。
- 基线里的字段允许出现在老代码里；**新增代码读到基线字段不算违规，写下新基线字段算违规**。

### 白名单（`ctx-shared.txt`）

有些键压根不属于某个技能，按技能 id 前缀化会让读者以为它归某个武将。这类键单独放
`client/checks/data/ctx-shared.txt`，基线在写盘时先扣掉它们，剩下的才是「真·待还」。

只收三种，其余一律不许进：

- **询问协议词**：`candidateCardIds` / `targetIndices` / `minCount` / `maxPicks` / `mode` / `options` /
  `skillId` / `skillName` / `description` / `label` —— 描述「一次询问的形状」，任何技能都会写。
- **响应链公共语义**：`attackCard` / `attackerIndex` / `dodgeCardIds` / `requiredDodges` / `damageAmount` /
  `dyingGeneralIndex` / `chainTargetIndices` —— 在出牌、响应、伤害、濒死链上传递，不属于单个技能。
  装备技专用字段（`iceTargetIndex`、`zhuqueTargetIndex`）也在这里，因为它们没有武将技能 id 可挂。
- **共享实现族**：`shefu*`（三个设伏共用一份实现）、`fubing*`（设伏族的伏兵子询问）、`jinjin*`（
  `promptVirtualTrickTargets` 的公共询问形状）、`tiandu*`、`mouyiGain` 所在的谋弈子阶段 —— 一份实现服务
  多个技能，字段用**实现名**做前缀而不是武将 id。这类如果留在待还基线里，数字永远不会掉，因为它们永远
  不可能以「某个技能 id」开头。

**变体共享族不进白名单**：同一技能的「界 / 谋 / SP」几个版本共用一份实现时（叶例：利驭只有界吕布
`lvbu_jie_liyu` 与谋吕布 `lvbu_mou_liyu`），前缀用 `<武将>_<技能名>`，即 `lvbu_liyu_targetIndex`。
守卫允许两种前缀：**技能 id** 或 **武将 id**（`generals.ts` 里带 `maxHp` 的条目）。这样共用实现不会
被判给其中某一个变体，也不需要进白名单把「待还」数字做假。

判据一句话：**它描述的是「一次询问 / 结算的形状」，还是「某个技能的私有参数」**。落到后者就必须前缀化，
哪怕它被十几个文件读到——「被谁读得多」不等于「公共」。

白名单不是豁免通道，两条守则跟着一起上（`_context-keys-check`）：

1. 每个白名单键必须在代码里真有出现（标识符出现 ≥ 2 次），否则删掉；
2. 白名单键不许同时留在待还基线里，否则「待还」的数字是假的。

### 待还字段挂在哪

`npm run map:ctx -- --dist` 给出分布：只出现在 1 个文件的、跨文件的各有多少，以及字段最集中的文件。
判读方式：

- **只在一个文件**（多为某个武将包）→ 归属干净，可直接按包整批改名。
- **跨多个文件**（`attackCard`、`allowEquip`、`anxuReceiverIndex` 这类）→ 是响应链上的公共语义，
  改名要先定它属于哪条响应阶段，别按「谁用得最多」判。
- **一个实现服务多个技能**（`shefu.ts` 的 8 个 `shefu*` 字段服务吕伯奢 / 陈宫（SP）/ 程昱三个设伏）→
  不按武将 id 前缀化，保持技能名做前缀（`shefu`），归入共享实现族。

## 命令

```bash
npm run map:ctx              # 只读：打印覆盖率与待还数量
npm run map:ctx -- --dist    # 额外打印分布：按文件聚合的待还字段
npm run map:ctx -- --write   # 重写基线文件（只应在改名之后跑；写盘前已扣掉白名单）
```

前缀判定的技能 id 集合 = 注册调用里的裸字符串（`registerSkillHandler('...')`、`skillId: '...'`、
`guardSkill('...')`）+ `generals.ts` 里全部 `id: '...'`。少任何一边都会误判：
骆统进谏注册用的阶段名是 `jinjian`，真正的技能 id 是 `luotong_jinjian`。

## 守护

`client/checks/engine/_context-keys-check.ts` 六条断言：

1. 每个被读取的键都有对应写入（原有，防「写得进读不出」）；
2. 新增的上下文键都以技能 id 开头（基线内的存量豁免）；
3. 没有声明了却没人读的键（全仓零引用，防死字段靠改名蒙混过关）；
4. 没有只写不读的键（键位出现次数 = 总出现次数，说明只有 `foo:` 没有 `ctx.foo`）；
5. 白名单里的键都真被用到（标识符出现 ≥ 2 次）；
6. 白名单与待还基线不重叠。

第二条挡不住「写了没人读」——写点本身就是一次出现，所以第三条也拦不住它，第四条才拦。

第二、三、四条都做过反证：加 `zzzProbeField?: number` 即红（无前缀），加 `zzzDeadOnly?: number`
也红（没人读），加 `zzzWriteOnly?: number` + 一处 `{ zzzWriteOnly: 1 }` 只红第四条，删掉即绿。
第五条反证：往 `ctx-shared.txt` 追加 `zzzBogusKey`，立刻红。


## 已还清单（按语义改名的收尾）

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

## 两个坑

- **同名字段可能在别的类型上**：`shared/src/types/general.ts` 里的 `GeneralInstance` 有一批与
  `PendingContext` 同名的字段（`bixin*`、`chengqi*`、`qizhi*`、`shiyu*` 等）。只改引擎侧会报
  `Property does not exist`。这类字段已经集中处理过一轮：**要改就连 `shared` 一起改**；
  做不到就留在基线里，不要只改一半。判别方法：先看客户端有没有 `general.x` / `state.x` 与 `ctx.x` 同时出现。
- **改字段会作废旧存档**：`local-dispatch.ts` 的断点续局把整局 `state`（含 `pending.context` 与
  `GeneralInstance` 上的私有字段）写进 `localStorage`。批量改名后旧存档里的键读不出来，
  `chengqiX` 这种「读不到就当 0」的字段会静默改变结算。所以每轮批量改名要同步 bump
  `RESUME_VERSION`（当前 9），让版本校验把旧存档直接丢弃。
- **归属 ≠ 出现位置**：一个字段出现在某个武将包里，不代表它归该武将 ——
  `bixinCardIds` 写在 `zhongyan-zu-skills.ts`，实际载体却是 `general`。
  改名前的判据要看读取的前缀是 `ctx.` 还是 `general.`。

## 相关文档

- [arch-trigger-model.md](arch-trigger-model.md) — 五种挂法与响应链的阶段划分（字段在哪个阶段被写）
- [arch-overview.md](arch-overview.md) — `game-actions/` 各模块职责，字段读写方分布在这些模块
- [../log/2026-12-08-onboarding-review.md](../log/2026-12-08-onboarding-review.md) — 评审里「908 个上下文字段」的来源与九项方案
- [../log/2026-12-09-index-wiring.md](../log/2026-12-09-index-wiring.md) — P2-② 的实施记录（改名映射、基线与断言）
- [../log/2026-12-10-context-shared.md](../log/2026-12-10-context-shared.md) — 白名单的边界、分组数字与剩余 200 的下一步
