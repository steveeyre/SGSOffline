# 03 技能发动与手牌管理

> 口径（2026-12-05 核对）：本文的 `文件名:行号` 是 HEAD `1f268aa` 时期的快照，当前工作区已整体漂移（`aiPlayOne` 895→990、`aiAct` 3939→5042，其余差值 90–840 行不等）。**定位请按函数名 / 小节标题**，行号只作方向参考。文中引用的 `docs/武将定位校验/` 目录已不存在，等价材料见 `docs/design/position-scoring.md` 与 `docs/武将标签/generals-tags.xlsx`。

> 范围：梅理（规则 AI）在「技能是否发动 / 目标怎么选 / 牌怎么选」与「手牌保留 / 弃牌 / 使用」两条链路上的**真实判定**。实现全部在 `client/src/engine/**`（本仓库不存在 `client/src/ai/**`）。
> 只读分析：本文所有结论来自读代码 + 只读扫描脚本（附录 B），未改任何源码与数据，未跑长时自对弈。
> 行号口径：`client/src/engine/` 下的行号，对应 git `1f268aa` 之后的工作区状态；引用格式为 `文件:行`。

---

## 0 一页结论

1. **技能发动的总闸门是「精确 skillId 分支」，没有分支就等于永不发动。** 响应层入口先把 `payload.action` 设成 `'decline'`（`ai-respond-branches.ts:164`），只有命中 `if (skillId === '…')` 链、`switch (skillId)` 或 `aiAutoConfirm` 白名单（`ai-respond-branches.ts:269-308`）才会改成 `confirm`。对 347 个「引擎会带 skillId 发问」的技能询问，AI 侧只覆盖到 104 个确认、65 个选目标、31 个选牌；**102 个询问在任何处理器里都找不到**（`ai-respond-branches.ts` 五个 handler + `ai-skill-option.ts` + `aiPlayOne` 全无该字面量）。
2. **出牌阶段的技能不是「判定」而是「报价」。** 每个技能在 `aiPlayOne` 里内联算出 `offer(key, score, ...)`（`local-ai.ts:990-1013`），统一走 `PASS_SCORE=20` 门槛、计划加成 `PLAN_BONUS=4`、斩杀窗口 `+120`（`local-ai.ts:1003`、`ai-policy.ts:18-22`）。分值全是硬编码字面量（42/44/46/…/66），没有一张配置表；`ai-config.ts` 只登记了 `policy/value/macro/search/deck/tendency` 六类，**技能报价分、留牌底价、拼点权重、改判上限全部未登记**。
3. **`ai-skill.ts` 设计的「技能四维决策」已死。** `SKILL_RULES` 里只登记了强袭、势斩两条规则（`ai-skill.ts:165-188`），而 `decideSkill()`（`ai-skill.ts:193-197`）全仓无调用点；`rankSkillTargets` / `skillTarget` 也只有死代码内部引用。实际生效的是 `local-ai.ts` 的内联报价与 `decideUnregisteredSkill` 的语义打分。
4. **通用语义回退是负收益的主要来源。** 未登记选项的兜底按 `OPTION_HINTS` 正则打分（`ai-skill.ts:47-58`），200 条真实选项里有 **106 条被判 ≤0 分（=不发动）**，其中包含「获得其一张手牌」「发动」这种纯收益项；反过来 `heal`/`回复` 命中 +10，会让满宠【御策】的攻击者 AI 选择「让满宠回复 1 点体力」——给敌方回血。
5. **手牌价值与武将定位/标签脱节。** 自己的留牌修正只有 `skillKeepDelta` 的 10 个技能白名单（`ai-keep.ts:35-56`）；`hand-tendency.ts` 的「卖血留桃闪 / 菜刀留杀」权重**只喂给对手手牌推断**（`ai-memory.ts:283-294`、`ai-determinize.ts:88`），不进自己的 `keepValue`。带 `卖血`、`给牌` 副标签的武将，其留牌行为与普通武将无差别。

---

## 1 执行路径：三个入口，五层分派

```
aiAct(state, playerId)                       local-ai.ts:3939
├─ aiDraft                                   选将/部署（本文不展开）
├─ buildKeepContext → keepCtx                local-ai.ts:3949-3954
│    └─ 全局保留价值上下文（弃牌/代价/响应共用）
├─ state.negateWindow  → 无懈窗口             local-ai.ts:3963-4063
│    └─ negateScore + NEGATE_THRESHOLD
├─ aiPlayOne(state, playerId)                local-ai.ts:895
│    ├─ 收集候选（约 120 个技能内联 offer）     local-ai.ts:1188 起
│    ├─ 门槛/计划/排序                        local-ai.ts:3156-3206
│    ├─ 宏动作 PIMC / 搜索（改写排序）          local-ai.ts:3219-3491
│    └─ 逐个 run() 直到成功或低于门槛           local-ai.ts:3492-3525
└─ aiRespond(state, playerId)                local-ai.ts:594
     ├─ 响应期也要重建 keepCtx                 local-ai.ts:599
     ├─ switch(pending.type)                 local-ai.ts:607-631
     │   ├─ DODGE / AOE_DODGE → respondDodgeOrAoe            ai-respond-branches.ts:2896
     │   ├─ 杀/决斗/AOE 响应 → respondSlashOrAoe              ai-respond-branches.ts:3130
     │   ├─ PEACH_SAVE_ASK → respondPeachSave                 ai-respond-branches.ts:3205
     │   ├─ SKILL_ACTIVATE_CONFIRM → respondSkillActivateConfirm  ai-respond-branches.ts:154
     │   └─ 其余（含 SKILL_CHOOSE_TARGET / SKILL_PICK_CARD /
     │        JUDGE_INTERVENE / 40+ 专属 ResponseType）→ respondSkillInteractions
     │                                                        ai-respond-branches.ts:3284
     ├─ 推演改写（闪/杀/无懈/求桃）                            local-ai.ts:636-640
     ├─ 补丁层 applyRespondPatches                            local-ai.ts:643
     └─ finishRespond（被拒不推进 → 改发 decline → 强跳）      ai-mcts.ts:194-220
```

技能询问的**生产侧**在 `game-actions/`：`SKILL_ACTIVATE_CONFIRM` 有 558 处写入点（含多行构造与注释），`SKILL_CHOOSE_TARGET` / `SKILL_PICK_CARD` 另有若干；询问体统一是 `{ type, targetGeneralIndex, context: { skillId, skillName, description, ... } }`（示例 `game-actions/base.ts:36-46`）。**AI 侧按 `context.skillId` 的字符串精确匹配**，没有任何模糊或按 `skillName` 的兜底。

### 1.1 三层分别负责什么

| 层 | 入口 | 决策对象 | 失败时的默认行为 |
| --- | --- | --- | --- |
| 主动报价 | `aiPlayOne`（`local-ai.ts:895`） | 出牌阶段用哪张牌/发哪个主动技 | 低于 `PASS_SCORE` 就 PASS，不发动 |
| 触发确认 | `respondSkillActivateConfirm`（`ai-respond-branches.ts:154`） | 引擎问「是否发动」的时机技 | **`decline`**（:164） |
| 选项/子提示 | `pickSkillOption`（`ai-skill-option.ts:74`）→ `respondChooseTarget`（:1280）/ `respondSkillPickCard`（:2367）/ `respondSkillInteractions`（:3284） | 「发动」之后的选项、目标、弃哪张 | 无 decline 时取第一个选项（`ai-skill-option.ts:98-104`）；无分支时 `payload` 为空，由引擎按放弃处理 |

`respondSkillActivateConfirm` 内部还有一层**提前返回**：只要询问体带 `options`，就直接交给 `pickSkillOption` 并 `return`（`ai-respond-branches.ts:167-171`）。这意味着函数后面那些**读取 `ctx.options` 的分支永远不可达**（见缺陷 D-04）。

---

## 2 技能发动判定链

### 2.1 主动技：从「能不能用」到「值不值得用」

一次主动技报价要过五道闸门，全部在 `aiPlayOne` 内：

1. **合法性**：`useSkill()` 先查 `skillUseInfo(state, active, skillId).usable`（`local-ai.ts:940-945`），引擎会拒的技能不报价（避免「一次被拒整条候选作废」）。
2. **可用性前置条件**：分支自己判（`onceUsed`/`limitedUsed`/`knowsSkill`/`kingdomOf`/`skillKingdomAllowed`/`skillBlockedReason`，`local-ai.ts:970-972`）。
3. **基础分**：字面量，多数落在 30–66（如苦肉 58/42、制衡 `52+张数×8`、乱武 62、明策 `54+匹配×4+6`）。
4. **目标/代价修正**：`terms(target, {...})` 走 `targetScore`（`ai-policy.ts:185-199`，`raw×0.15` 后钳到 `[-10,28]`），代价常按 `keepValue` 扣，卖血反噬按 `damageBackfire×0.5` 扣（`local-ai.ts:1199`、`ai-synergy.ts:79-89`）。
5. **统一后处理**（`local-ai.ts:990-1013`）：`offer` 里再叠加目标层序列加权、斩杀 `+120`、斩杀窗口压装备 `-120`；随后 `PASS_SCORE` 门槛 → `choosePlan` 选计划（`ai-policy.ts:369-386`）→ `turnValueOf` 折算同计划后续（`ai-policy.ts:439-457`）→ 宏动作 PIMC 可改写排序（`local-ai.ts:3219`，默认开启）。

**门槛是动态的**（`local-ai.ts:3159-3180`）：

```
handOverflow = max(0, 手牌 - 手牌上限)
basePass = handOverflow > 0 ? max(0, 20 - handOverflow*6)
                           : 20 + slackBias - kongchengPressure
```

`slackBias` 只在实验开关 `hand_pressure_slack` 开启时非 0，而该开关**默认关闭**且有 400 局 A/B 证据（胜率 49.8%，p=0.92，`local-ai.ts:3162-3168`）。空城压力 `kongchengPressure = 手牌数×4`（≤2 张时）挂在 `keep_skill_model` 下，默认开。

### 2.2 代表性技能族：判定链逐条

#### 卖血 / 失去体力换收益

| 技能 | 发动条件（原文位置） | 数值 | 备注 |
| --- | --- | --- | --- |
| 苦肉（黄盖） | `hp>2 && 手牌≤2 && 无桃`（`local-ai.ts:1218`） | 60（空手 +8） | 主帅/前锋的两套放宽（`huanggai_kurou_safety` / `_more`）默认关闭 |
| 苦肉（界黄盖） | `!onceUsed && hp≥2`（:1205） | 58（`hp>2 或有桃`）否则 42 | 弃 1 张最不值钱的非桃牌（:1206-1207） |
| 强袭（界典韦） | `qiangxiUsesPhase<2 && hp>1`（:1612-1613） | 有废武器 62；无武器时目标 `hp≤1`→58 否则 42 | 无武器时仍报价 42 → 用 1 点体力换 1 伤 |
| 势斩（界华雄） | `已用<2 && hp≥2` 且目标 `手牌≤1`（:1675-1680） | 44 | 目标手牌少才算「敌手缺杀」 |
| 椎锋（文鸯） | 同上结构，目标「杀≤1」（:1687-1693） | 40 | 掉 1 点体力换决斗 |
| 奇谋（魏延） | `hp≥3`（:1701-1703） | 52 | 限定技 |
| 克己（谋吕蒙）等 | 见 :1749-1761（`hp≥3` 用失血项换护甲） | 38/32 | — |

卖血将的**受击侧**由 `damageAppetite` + `bestHp` 决定（`ai-damage.ts:13-55`）：`bestHp` 对 14 个受伤收益技给 `maxHp-1` 的目标线，对龙魂给 1、对英魂给「主帅 3 / 前锋 2」；`damageSeverity = max(0, 14×count×(1-0.45×appetite) - trigger)`（`ai-damage.ts:158-169`）。AOE 时若 `hp>2` 且 `severity<9`，AI 直接放弃响应吃伤害（`ai-respond-helpers.ts:626-632`，调用点 `ai-respond-branches.ts:2913-2917`）。

#### 拼点

- **发起**：`天义/陷阵/驱虎` 只在 `enemies` 里挑「有手牌」的第一个/最残血的（`local-ai.ts:2808-2823`）；`巧说` 挑手牌最少的敌人（:2834-2840）；`过论` 只要求敌方有手牌（:2843-2848）。
- **出牌**：统一走 `pindian_pick` 分支（`ai-respond-branches.ts:2436-2442`）：

  ```
  score(card) = card.value * 6 - keepValue(card) * 0.8   // 取最大
  ```

  同一公式复用于崔琰【雅俊】（:2445-2451）；`说盟` 固定出最大点数（:3359-3365）；`过论` 固定出最小点数（:2489-2495）。
- **没有「故意输」通道**：`天义` 输掉会封杀（`local-ai.ts:1029-1033` 的 `xianzhenLoseIndex` 只做目标过滤），但选牌公式里没有「已知必输时出最小牌止损」的项；`驱虎` 要求赢，公式也一视同仁。

#### 给牌

| 技能 | 选谁 | 选哪张（原文） |
| --- | --- | --- |
| 仁德 | `giftReceiver(最贵那张)` → `bestGiftTargetByNeed`（`local-ai.ts:1305-1318`） | 非桃、`keepValue` 最低的两张（:1308-1309） |
| 明策 | `giftReceiver`，再找接收者能打到的敌人（:1383-1394） | 装备 `keepValue≤60` 或【杀】（:1384-1386） |
| 安恤 | `useNeedGift` 开：手牌最多的敌 + 手牌最少的友；否则 `[敌…, 友…]` 取前二（:2883-2896） | 由引擎按「获得后交给手牌少者」结算 |
| 直谏 | **`allies.filter(index!==self)[0]`——按座次取第一个友方**（:2900-2906） | 最不值钱的装备（:2901-2902） |
| 抚蛮 | 未给过的、手牌最少的友方（:1832-1839） | 最不值钱的一张（:1833） |
| 秘计 / 追忆 / 弘援 | 目标层在 `respondChooseTarget` / `chooseTarget` 分支里按「缺牌/残血/主帅」排序 | 见 `ai-respond-branches.ts:1740-1804` |

选人打分统一来自 `cardNeedScore`（`ai-synergy.ts:108-147`）：`主帅+12`、`每缺 1 张牌 +6`、`每掉 1 血 +4`、`cardFit×3`；空手空城的诸葛亮直接 `-80`（:112），避免「给牌拆空城」。

#### 判定修改（改判）

唯一入口是 `ResponseType.JUDGE_INTERVENE`（`ai-respond-branches.ts:3935-4042`）：

1. 先算「判到什么花色对己方有利」`wantSuit()`（:3948-3974）：延时锦囊（♥解乐、♣解兵粮、闪电仅 ♠2–9 中雷）、刚烈（非♥）、铁骑/八卦（红）、洛神（黑）、雷击（按目标阵营取黑/红）。
2. **判定牌已经有利 → 放弃改判**（:3980-3984，score 85）。
3. **鬼才/缓释不为敌方改判**；鬼道可改任意角色（:3992-3997）。
4. 可付牌池：缓释用「缓释拥有者」的手牌+装备，界鬼才用自己手牌+装备，普通鬼才**只用自己手牌**（:4008-4015）；鬼道只能黑牌（:4028-4032）。
5. 代价上限 `maxKeep = 延时/濒死 ? 90 : 80`（:4007），即**保留价值 >80 的牌不拿来改判**（桃 100 恒被排除）。
6. 选代价最低且花色合适的一张（:4016-4018）。

### 2.3 响应期：`respondSkillActivateConfirm` 的三段结构

```
payload.action = 'decline'                              # 默认不发动（:164）
if (ctx.options?.length) return pickSkillOption(...)    # 带选项的走语义表（:167-171）
if (skillId === '…') …                                  # 约 60 条散装 if（:174-503）
if (aiAutoConfirm.has(skillId)) return 'confirm'        # 约 60 个白名单 id（:269-308）
switch (skillId) { … default: break }                   # 约 50 个 case（:504-1275）
```

`aiAutoConfirm` 的判据是「无额外代价、只有收益」，例如遗计、刚烈、枭姬、悲歌、称象、恢拓、四论；`switch` 里则是需要条件判断的（铁骑只打敌人、贞烈只对敌方的牌、替身损失≥2 才用、巧变按阶段判断……）。**两条都不命中 = 永远 decline。**

### 2.4 选项层：`pickSkillOption` 的两级

```
pickSkillOptionRaw
├─ 约 120 个 skillId 专用分支（ai-skill-option.ts:116-963）
└─ default → decideUnregisteredSkill(options, {hp, maxHp})   # :964-972
     └─ 逐项 scoreSkillOption → 取最高正分；全 ≤0 则 decline   # ai-skill.ts:85-105
```

`OPTION_HINTS`（`ai-skill.ts:47-58`）是**正则语义表**，按 `action + ' ' + label` 匹配，取绝对值最大的一项：

| 命中词 | 分 | 命中词 | 分 |
| --- | --- | --- | --- |
| 摸牌（`draw` 或「摸牌」） | +8 | 沉底（`bottom` 或「沉底」） | -2 |
| 回复（`heal` / `recover` /「回复」） | +10 | 交牌（`give` / `gift` /「交给」） | -4 |
| 桃（`peach` / `tao` /「桃」） | +12 | 失去体力（`losehp` / `lose_hp` /「失去体力」） | -6（`hp≤2` 再 -6） |
| 伤害（`damage` /「伤害」） | +10 | 杀（`slash` / `sha` /「杀」） | +9 |
| 穿透（`pierce` /「穿透」/「无视」） | +7 | 上限（`limit` /「上限」） | +4 |

### 2.5 目标选择的统一口径

- 敌方排序 `enemyRankScore`（`ai-policy.ts:220-231`）：主帅 +40、威胁×12、每掉 1 血 +6、`hp≤1` +35、空手 +4/张、已投入 +4、集火 +10、卖血反噬扣分。
- 出牌目标再加 `targetScore`（`ai-policy.ts:185-199`）与目标层 `OBJECTIVE_TARGET_BONUS`（`local-ai.ts:1097-1099`）。
- 技能目标层**另有一套**：`rankSkillTargets`（`ai-skill.ts:110-133`）用同一 `enemyRankScore`，己方按「缺口降序」；但它是死代码（见 D-07）。
- 可达性：`reachableFocus`（`ai-policy.ts:237-240`）——首选不在可达名单就退到首位。

---

## 3 手牌管理

### 3.1 保留价值模型（`keepValue`）

```
keepValue(card, subject?)
└─ contextualKeepValue(card, subject ?? keepCtx.self, keepCtx)      ai-keep-context.ts:188-205
     base  = staticKeepValue(card)                                   :63-71
     +     applyKeepContext(...)            情境修正                 :152-186
     +     skillKeepDelta(card, subject)    技能白名单（keep_skill_model）
     +     situationalKeepDelta(...)        延时/潜袭（仅自己）
     +     duplicateKeepDelta(card, hand)   重复衰减（keep_duplicate_decay）
     +     keepTieBreak(card)               花色/点数微扰             ai-keep.ts:85-91
```

**静态底价**（`ai-keep-context.ts:63-71`）：

| 牌 | 值 | 牌 | 值 |
| --- | --- | --- | --- |
| 桃 | 100 | 酒 | 55 |
| 闪 | 90 | 装备 | `equipCardValue`（武器 `40+8×射程`，八卦 95、仁王 90、藤甲 72、狮子 66、-1 马 70、+1 马 68） |
| 杀 | 80 | 锦囊 | `trickValue`（无懈 92、无中 90、顺手 78、拆桥 76、乐 76、兵粮 74、决斗 72、南蛮/万箭 70、火攻 64、铁索 64、借刀 58、闪电 56、默认 70） |

**情境修正**（`ai-keep-context.ts:152-186`，`hpPressure` 来自「敌方够得到我的杀次数 − 我方手牌闪数」，`local-ai.ts:113-121`）：

| 牌 | 条件 | Δ |
| --- | --- | --- |
| 桃 | 残血（`hp≤2`）且全队桃≤1 | +8 |
| 桃 | 满血且全队桃≥2 | -12 |
| 闪 | `hp≤2` | +8 |
| 闪 | `hpPressure≥0.9` | +10 |
| 闪 | `hpPressure<0.4` 且 `hp≥3` | -14 |
| 杀 | 本回合有斩杀窗口 | +23 |
| 酒 | 斩杀窗口 / `hp≤2` | +18 / +12 |
| 防具 / +1 马 / 武器 / -1 马 | 受压 / 受压 / 斩杀 / 斩杀 | +6 / +5 / +5 / +3 |

**技能修正白名单**（`ai-keep.ts:35-56`，全表只有 5 条规则）：集智类锦囊 +5；苦肉酒 +7、桃 +3；龙魂非基本牌 +4；火计红非基本 +4；看破黑牌 +4。

> 与 D-01 的交点：普通黄月英的集智是**自动摸牌**（`game-actions/index.ts:4557-4564`），界黄月英才有「弃一张基本牌换手牌上限 +1」的询问（:4565-4581，skillId 用 `huangyueying_jizhi`）。AI 没有这条确认分支，所以 +5 的锦囊溢价在普通黄月英身上是合理的（锦囊触发集智），在界黄月英身上只兑现了「摸牌」那一半，「弃基本牌」那一半永不生效。

**重复衰减**（`ai-keep.ts:72-79`）：第 2 张起每张 -9（桃 -5、酒 -6），下限 -24。

**弃牌阶段增项**（`local-ai.ts:3868-3871`）：`keepValue + suitAffinity + discardContextDelta`。`discardContextDelta`（:336-345）用下回合视角：身后有 ≥2 敌人 → 闪 +8；队友有缺口 → 桃 +6；够得到人 → 杀 +6 / 武器 +4，否则 -10 / -6。

`suitAffinity`（`ai-synergy.ts:50-64`）：急救红 +8、倾国/洛神黑 +6、鬼道/雷击黑 +6、龙魂 ♥♣♠ +4、奇袭黑 +3、武圣红 +3。

### 3.2 弃牌阶段弃什么

`aiDiscard`（`local-ai.ts:3860-3900`）：

```
excess = 手牌 - 手牌上限
ordered = hand.sort(scored)            // scored 越低越先弃
picked  = ordered.slice(0, excess)     // 有补丁则走 pickDiscardWithPatch
```

`scored` 不含「这张牌下回合是否用得上」的显式收益项，也不含「手牌结构是否已经足够」（除 `discardContextDelta` 的三条）。补丁层可以 veto 或加分（:3874-3879、`pickDiscardWithPatch` :3909-3930），veto 的牌在张数不够时仍会被弃（:3920-3928）。

实测断言只锁「溢出张数」与「会弃掉【杀】」（`checks/engine/_checks-ai.ts:1247-1268`），**不锁桃/闪的相对顺序**。

### 3.3 主动弃牌 / 制衡 / 重铸

| 行为 | 判定（原文） | 代价选牌 |
| --- | --- | --- |
| 制衡（孙权/界孙权） | `!onceUsed`（:1257） | `junkCardIds(hand,3) ∪ surplusCardIds(hand)` 截 3 张（:1258） |
| 制衡（极略） | `忍>0`（:1265-1266） | 同上（:1267） |
| 铁索重铸 | 无属性伤害可用或连不到两人时（:1162-1168） | 整张 |
| 慎行 | `手牌≥5`（:1653） | `keepValue` 最低两张（:1654） |
| 奇制（王基） | 选目标层按「敌方有装备/判定牌」与 `lossBenefit` 选人（`ai-respond-branches.ts:3393-3423`） | — |
| 各「弃一张视为…」技能 | 通用 `keepValue ≤ 60/70`（如:1352、:1363、:2985） | 最低一张 |

`junkCardIds`（`local-ai.ts:388-394`）阈值 **<60**；`surplusCardIds`（:373-385）按「桃>2、闪>3、杀>3」算超出。两套口径并存（见 D-10）。

### 3.4 桃：团队最便宜者付账

`respondPeachSave`（`ai-respond-branches.ts:3205-3281`）先试三种免费/便宜手段（领戍、镇御、嚣翻），否则交给 `planPeachSave`（`ai-respond-helpers.ts:472-495`）：

- 只救**同阵营**濒死（:482）；把「当前询问者 + 后续询问者」全算一遍，只让 cost 最小的人付（:484-493）。
- 每种救援方式的成本表（`bestSaveMethod` :375-466）：桃 `100-8×(桃数-1)`（最多两次递减）、酒（仅自救）46、龙魂 `keep+10`、醇醪 `8+8×本轮已用`、活墨 `keep+10`、救主 `74+keep×0.25+（hp≤2 时 +16）`、急救 `keep+12`、赈赡 106、义烈 `两张 keep+10`。
- 推演改写：`maybeRolloutPeachSave`（`local-ai.ts:841-892`）默认**关闭**（`experimentOn(faction,'peach_rollout')` 无默认 true）。

### 3.5 闪 / 杀存货

- 出闪前先看八卦（免费，`ai-respond-branches.ts:2939-2950`），再看「留闪」模型 `dodgeHoldValue`（`ai-forecast.ts:453-542`）：当前刀 ≥2 伤、或附带牌差 → 必闪；只是一刀且对手有连弩/咆哮/明牌酒，且己方有确定救援 → 留闪。
- 「确定救援」的判据写死为「队友手里有桃 / 自己有酒 / 急救红牌 / 救主」（:491-503），未知手牌不参与。
- 无闪时的替代资源按固定优先级：玄注 70 → 嚣翻 72 → 义烈 66 → 活墨 55 → 饰非 62 → 傲才 58 → 动虚 64 → 领戍 63 → 镇御 79 → 卫境 78 → 娴婉 76 → 赈赡 50（`ai-respond-branches.ts:2986-3125`）。
- 出杀/出闪**选哪一张**：`pickDodge`（`ai-respond-helpers.ts:218-243`）优先真闪，其次倾国黑牌、龙胆普通杀、龙魂♣，都按 `keepValue` 最低取；`pickSlash`（:265-281）同理，武圣红牌要求 `keepValue≤70`。

### 3.6 无懈可击

`aiAct` 的无懈窗口（`local-ai.ts:3963-4063`）：

1. 分级打分 `negateScore`（`ai-policy.ts:342-358`）：己方关键延时 100 → 己方将被致死 90 → 己方关键牌被拆/顺 75 → 决斗/火攻压残血或主帅 70 → 敌方空手无中 40 → 其他敌方无中 30 → 非致命 AOE 10；已被无懈 `95/0`；己方自己的锦囊 0。
2. 门槛 `NEGATE_THRESHOLD=45`（`ai-policy.ts:20`），可被补丁改写（`local-ai.ts:4019`）。
3. 付款人 `negateOptions`：**手里无懈最多的角色优先**，其次「最便宜的一张」（`ai-respond-helpers.ts:501-518`）。
4. 贴近门槛（±12）时进入 `maybeRolloutNegate` 推演（:4031-4036），默认开启 `negate_rollout`。
5. 穷途（闪张郃）可无实体牌视为无懈（:3970-3973）。

---

## 4 配置台账

### 4.1 已登记进 `ai-config.ts` 的参数（有区间校验）

| 名称 | 值 | 位置 |
| --- | --- | --- |
| `policy.pass_score` | 20 | `ai-policy.ts:18` |
| `policy.negate_threshold` | 45 | `ai-policy.ts:20` |
| `policy.plan_bonus` | 4 | `ai-policy.ts:22` |
| `value.leaf_scale` | 400 | `ai-value.ts:183` |
| `value.weight.*` | 8 个权重 | `ai-value.ts:22` |
| `macro.unit/clamp/margin/rep_spread/sequential_floor` | 见 `ai-pimc.ts` | — |
| `search.expectimax_branches`、`search.node_cap.*` | — | `ai-pimc.ts` |
| `deck.size` | `DECK_SIZE` | `deck-meta.ts` |
| `tendency.clamp.min/max` + 每条 `tendency.<技能>.<牌类>` | 0.75/1.6、各 1.1–1.35 | `hand-tendency.ts:27-94` |

登记表由 `validateAiConfig()` 校验（`ai-config.ts:101-122`），检查里确实会跑（`_checks-ai.ts:1728-1729`，断言「登记表自洽（无越界/重名/非有限数）」）。**注意它只校验已登记的项**：本节未列出的数值（技能报价、留牌底价、拼点权重……）改错也不会被打红。

### 4.2 影响技能发动/手牌、但**未登记**的硬编码

| 类别 | 值 | 位置 | 说明 |
| --- | --- | --- | --- |
| 技能报价基础分 | 30–66 字面量 | `local-ai.ts:1188-3133` 内约 120 处 | 与 `BASE_SCORE.skill=60` 仅 `presetPriority` 有关，报价分自带 |
| 斩杀窗口加分 | 120 | `local-ai.ts:160` | 覆盖 20 个 key（:151-157） |
| 保留底价 | 100/90/80/55/70 | `ai-keep-context.ts:63-71` | 所有代价/弃牌共用 |
| 重复衰减 | -5/-6/-9，下限 -24 | `ai-keep.ts:77-78` | 与 `surplusCardIds` 口径不同 |
| 废牌阈值 | `<60` / `≤70` | `local-ai.ts:390`、:1343、:1601、:1632、:2985 | 同义阈值散落 6+ 处 |
| 重复计数上限 | 桃 2 / 闪 3 / 杀 3 | `local-ai.ts:379-381` | 制衡用 |
| 拼点权重 | 点数×6 − keep×0.8 | `ai-respond-branches.ts:2439` | 两种技能共用 |
| 改判代价上限 | 90 / 80 | `ai-respond-branches.ts:4007` | — |
| 求桃成本表 | 100/46/106/74/… | `ai-respond-helpers.ts:394-462` | — |
| 卖血换血曲线 | `14×(1-0.45×appetite)`、AOE 阈值 9 | `ai-damage.ts:168`、`ai-respond-helpers.ts:631` | — |
| 响应推演余量 | 12 | `local-ai.ts:713` | `RESPOND_ROLLOUT_MARGIN` |
| 选项语义表 | 10 条正则与分值 | `ai-skill.ts:47-58` | — |
| 手牌倾向权重 | 0.75–1.35 | `hand-tendency.ts:34-94` | 只用于**对手**推断 |

### 4.3 配置与行为的三处明显不一致

1. **`SKILL_SCORE`（`local-ai.ts:397-527`）不是技能发动权重。** 它只被 `ai-draft.ts:120` 用于抓将评分；同一个技能在抓将里值 20 分，在出牌阶段发动却是另一套 30–66 的字面量，两边没有共同口径。
2. **`keep_skill_model` 为真但「技能留牌偏好」只覆盖 10 个技能。** 开关在 `ai-keep-context.ts:97` 默认开，实际生效的 `skillKeepDelta` 只有集智/苦肉/龙魂/火计/看破（`ai-keep.ts:41-54`），加上 `situationalKeepDelta` 的无懈/闪两条。
3. **`hand-tendency` 的定位权重与自己的留牌无关。** 权重表按 `卖血/菜刀/治疗` 分类，但消费点只有 `guessHand`（`ai-memory.ts:283-294`）与确定化采样（`ai-determinize.ts:88`），即「猜对手」而非「自己留」。带 `卖血` 标签的界孙坚、界曹叡、谋戏志才，自己的 `keepValue` 与白板武将一致。

---

## 5 缺 AI 分支的技能清单

### 5.1 扫描口径（可复核）

- **统计 A（询问层）**：扫 `game-actions/**` 中 `SKILL_ACTIVATE_CONFIRM / SKILL_CHOOSE_TARGET / SKILL_PICK_CARD` 三型询问，向上下各 14 行取 `skillId: '…'`，得 **347 个询问 id**；再在 AI 侧五个 handler（`respondSkillActivateConfirm` / `respondChooseTarget` / `respondSkillPickCard` / `respondSkillInteractions` / `ai-skill-option.pickSkillOptionRaw`）与 `aiPlayOne` 里找字面量。仓库自带的 `_pending-coverage-check` 用另一口径扫到 445 个 id（含非技能询问），两者不冲突。
- **统计 B（主动技报价）**：`generals.ts` 解析出 608 个技能条目，其中 `ACTIVE/LIMITED/AWAKENED` 共 182 个：**107** 个出现在 `aiPlayOne` 候选池，**33** 个只在询问层出现，**42** 个两处都没有。
- **已知误报**：窗口法会把同一 `context` 里「后续阶段」的 skillId 一起抓进来；统计 B 的「42 个未命中」里有一部分由**专属 ResponseType** 接管（如观星走 `SKILL_GUANXING_ARRANGE` + `planGuanxing`，英魂走 `SKILL_YINGHUN_CHOOSE`，均在 `ai-respond-branches.ts:3561/3678` 处理），需按类型复核。下文清单已剔除已确认由类型接管的项。
- **统计 C（102 个未覆盖 id 的去向）**：按「同一技能族是否另有 AI 字面量」分组重数，81 个列在 5.2 表内，21 个列在表外（5 个同属整链无分支、16 个只缺子提示，明细见 5.2 首段）。判定 `<技能 id>_<子阶段>` 归属可用 `checks/engine/_skill-id-data.ts` 的 `PHASE_SUFFIXES` 与 `MECHANIC_IDS`。

### 5.2 A 类：询问层没有任何 AI 字面量（引擎发问、AI 无从选择 → 默认 decline）

以下 **64 条询问（83 个询问 id，同一技能的多段询问合并成一条）** 在 AI 决策层**完全没有字面量**：`respondSkillActivateConfirm` 先写 `decline`（`ai-respond-branches.ts:164`），`respondChooseTarget` / `respondSkillPickCard` 无分支即留空 payload，于是这些询问一律按放弃处理。左列是引擎发问 id（`_target` / `_pick` 等后缀即同技能的多段询问），右列是引擎发问点。

按 §0 的 102 个未覆盖询问 id 口径（附录 B 第 3 步）重数：本节逐条列出 **81** 个；表内另有 **2** 个只有出牌池报价、询问层同样无分支的 id（`wanghun_zu_fuxun`、`xuyou_chenglue`）；其余 **21** 个未覆盖 id 不在本表——其中 **5** 个同属整链无分支（牵招·款塞 `qianzhao_kuansai`、切谏 `quhuang_qiejian` / `_choice`、界黄月英·集智 `huangyueying_jizhi`、伪溃选牌 `caoren_weikui_pick`），**16** 个是「主确认有分支、只缺某段子询问」的零散项（见 5.4 / 5.5 与 D-05）。即 81 + 21 = 102。

| 技能询问 id | 引擎发问点 | 后果 |
| --- | --- | --- |
| `manchong_yuce` | `damage.ts:1026` | 有 `options`，走语义表 → 见 D-06（给敌方回血） |
| `lukang_keshou` | `damage.ts:684` | 永不发动；攻击/防御两侧都不加不减 |
| `lingju_fenxin` | `damage-triggers.ts:190` | 永不发动 |
| `lingju_jieyuan_atk` / `_def` | `damage.ts:709/726` | 永不发动 |
| `caimao_jingzhou` | `damage-triggers.ts:432` | 永不发动 |
| `guanyinping_xuehen` | `damage-triggers.ts:705` | 选牌无分支；雪恨是触发技（PASSIVE），出牌池里的 `guanyinping_huxiao`（`local-ai.ts:2741`）是另一个技能 |
| `dengzhi_xiuhao` | `damage.ts:563` | 永不发动（团队免伤） |
| `huanggai_zhaxiang_draw` | `damage.ts:396` | 永不摸牌（诈降只留「红杀不可闪」的一半） |
| `lukang_zhuwei` / `_buff` | `index.ts:574/9246` | 永不发动 |
| `quhuang_nishou` | `damage.ts:99` | 有 `options`（闪电/换手牌）→ 两项都 0 分 → decline |
| `lidian_ji_kaigong` / `_use` / `_pick` | `damage.ts:138`、`index.ts:858`、`control.ts:288` | 永不发动（慨公整链） |
| `mengda_goude` | `index.ts:723` | 永不发动 |
| `luoxian_daili` | `index.ts:749` | 永不发动 |
| `machao_sp_zhuiji` | `index.ts:3123` | 永不发动 |
| `lu_zu_zelie` | `index.ts:21893` | 永不发动 |
| `lujing_zu_juewei` / `_target` / `_pick` | `index.ts:21928/21972`、`slash.ts:372` | 永不发动 |
| `luyusheng_zu_shixi` | `index.ts:22041` | 永不发动 |
| `yang_zu_quhuo` | `index.ts:22276` | 永不发动 |
| `yangzhong_zu_juetu_target` / `_resume` / `_discard` | `index.ts:22329/22346/24116` | 永不发动 |
| `dongyun_bingzheng` | `index.ts:6178` | 永不发动（本轮限定主动技） |
| `dongyun_sheyan_extra` | `index.ts:4060` | 永不发动 |
| `chenlin_songci_discard` | `index.ts:18763` | 选牌无分支；颂词本体是引擎注册的主动技（`index.ts:23294` `registerSkillHandler`），但 **`aiPlayOne` 没有报价**，所以整条技能永不使用 |
| `chenqun_pindi_effect` | `index.ts:5232` | 永不发动（品第的「品第」附加效果） |
| `chenqun_zu_mingdian_pick` | `support.ts:471` | 明典确认有分支（`ai-respond-branches.ts:345`），选牌无分支 |
| `chenqun_zu_gezhi_self` | `index.ts:21670` | 永不发动 |
| `chentai_zu_fenjian_choice` | `index.ts:21798` | 永不发动（奋剑整链） |
| `fuwan_jie_moukui_settle` | `index.ts:8804` | 永不结算 |
| `fuhuanghou_xuanqiu_extra` | `index.ts:18033` | 永不发动 |
| `jiangwei_mou_zhuri` / `_use` / `_lose` | `index.ts:797`、`pindian.ts:425/442` | 永不发动（逐日整链） |
| `zhaoyun_sp_chongzhen` | `index.ts:684` | 永不发动 |
| `zhanghua_jianhe_choice` | `index.ts:19535` | 永不发动（剑合选牌） |
| `wuxian_zu_yirong_choice` | `index.ts:19645` | 永不发动 |
| `lukai_xuanzhu_settle` | `index.ts:19947` | 永不结算（玄注的出牌点在 :1744 有） |
| `yujin_mou_jieyue_give` | `index.ts:13381` | 永不发动 |
| `fazheng_xuanhuo_resume` | `index.ts:17171` | 永不续接 |
| `caomao_juetao_next` | `index.ts:17918` | 永不发动 |
| `xushu_jianyan_kind` | `index.ts:5714` | 永不发动（荐言本体也无报价） |
| `kuailiang_shenshi_draw4` / `_yin` | `index.ts:5914`、`damage.ts:1332` | 只有阳面在出牌池（:2909-2921），阴面永不发动 |
| `gaolan_jungong_target` | `index.ts:19850` | 选目标无分支（峻攻本体有报价 :1725-1735） |
| `maliang_yingyuan` | `index.ts:2835` | 永不发动 |
| `menghuo_sp_manwang_item` | `index.ts:8533` | 永不发动 |
| `mazhong_fuman_use` | `index.ts:19487` | 永不发动（抚蛮发出去了，后续「令其使用杀」无分支） |
| `wanghun_zu_fuxun` / `_convert` | `index.ts:22852/22878` | 出牌池有报价（`local-ai.ts:2004-2010`），但**发动后的确认/转化无分支** → 用掉一次技能却拿不到后续收益 |
| `wanglun_zu_qiuxin_reward` / `_choice` | `index.ts:22936`、`control.ts:518` | 同上结构 |
| `wangguang_zu_lilun_use` | `index.ts:23039` | 永不发动 |
| `wuyan_lanjiang_resume` | `index.ts:24058` | 永不续接 |
| `jushou_mou_zuojun_use_next` / `_cleanup` | `index.ts:24565/24603` | 佐军报价后有后续询问无分支 |
| `xuyou_cheng_lipan_finish` | `index.ts:24770` | 永不结算 |
| `xizhicai_mou_jinjin_name` / `_pick` | `index.ts:25609/25630` | **金烬整链永不发动**（该武将主收益） |
| `xizhicai_mou_xinchuan_discard` | `index.ts:25253` | 永不发动 |
| `zhoubuyi_shiji_finish` | `index.ts:25784` | 十计只有选项层（`ai-skill-option.ts:157`），结算询问无分支 |
| `qinlang_xianying_end_finish` | `index.ts:26757` | 永不结算 |
| `pengyang_xiaofan_after` | `index.ts:27226` | 嚣翻后续永不发动 |
| `zhangjiao_jie_leiji_after` | `judge.ts:631` | 选目标无分支 |
| `zumao_juedi_give` | `options.ts:503` | 永不发动 |
| `xushao_jie_pingjian_remove_pick` | `options.ts:2090` | 永不发动 |
| `zhuzhi_anguo_after_slash` | `respond-batch.ts:790` | 永不发动 |
| `dengzhi_sujian_target` | `respond-batch.ts:894` | 永不发动 |
| `sunqian_shuomeng_wuzhong` | `respond-simple.ts:953` | 永不发动 |
| `chenlin_bifa_start` / `_give` | `card-advantage.ts:927/144` | 笔伐只走到「开始」，后续无分支 |
| `zhonghui_zu_xieshu_pick` | `card-advantage.ts:416` | 挟术选牌无分支 |
| `huban_huiyun_use` | `support.ts:311` | 永不发动 |
| `kanze_xiashu_show` | `index.ts:13314` | 选展示牌无分支 |
| `xuyou_chenglue` / `stab_discard` / `equip_zhuque_chain` / `extra_target_use` | `index.ts:7470`、`dodge-response.ts:334`、`index.ts:209/4492` | 后三个是**机制 id**（刺/朱雀/额外目标），不是技能，但同样没有 AI 侧判断 |

### 5.3 B 类（复核后为 0 条）：子提示有分支、确认 id 另算

初筛有 6 条「只有 target/pick、没有同名 confirm」，逐条复核后**全部有目标分支**，不是缺陷：

| 询问 id | 分支位置 | 引擎发问点 |
| --- | --- | --- |
| `zhongyao_zu_chengqi_target` | `ai-respond-branches.ts:1404` | `card-advantage.ts:500` |
| `zhongyao_zu_jieli_target` | :1369 | `card-advantage.ts:528` |
| `shanzhangliao_tuwei_target` | :1896 | `responses/control.ts:346` |
| `baoxin_yimou_give` | :1635 | `direct-damage.ts:181` |
| `caiwenji_sp_chenqing` | :1626 | `slash.ts:147` |
| `caochun_shanjia_slash` | :1619 | `slash.ts:195` |

它们被初筛误判的原因：引擎把「确认」与「选目标」拆成两个不同 skillId（`zhongyao_zu_chengqi` / `zhongyao_zu_chengqi_target`），窗口法把相邻两段询问算到同一条上。真正的风险不是缺分支，而是**命名不统一导致按技能排查覆盖时会漏看**（见 D-05）。

### 5.4 C 类：主确认有分支，但缺选目标/选牌子提示

| 技能 | 缺什么 | 依据 |
| --- | --- | --- |
| 旋风（凌统） | 选目标 | `index.ts:653` 发问；`respondChooseTarget` 无 `lingtong_xuanfeng` |
| 强识（张松） | 选牌 | `index.ts:17391` |
| 笔伐（陈琳） | 选牌 | `index.ts:18666` 发问，`pickCard` 无该 id |
| 木牛流马 | 选目标 | `index.ts:19385` |
| 断肠（蔡文姬） | 选目标 | `card-advantage.ts:245` |
| 雅俊（崔琰） | 选目标 | `support.ts:640` |

### 5.5 D 类：只在出牌池报价、没有后续询问分支（收益会「用掉不落地」）

`xuyou_chenglue`、`handang_gongqi`、`zhonghui_paiyi`、`zhangchunhua_jianmie`、`zhuran_danshou`、`xizheng_wenkan`、`gaolan_jungong`、`wanghun_zu_fuxun`、`xuncai_zu_lieshi`、`lvmeng_mou_keji`。

### 5.6 高优先级：按武将定位/副标签筛出的缺口

`general-archetypes.ts` 的 `卖血` 标签有 5 名（界张松、界曹叡、谋戏志才、界孙坚、公孙渊），`给牌` 6 名（族王浑、李肃、鲁肃-竞、族陆郁生、陈珪、阚泽）；公孙渊见 `:302`、陈珪见 `:176`。逐个核对 AI 分支后：

| 武将 | 核心技能 | AI 覆盖 | 结论 |
| --- | --- | --- | --- |
| 界张松 `zhangsong_jie` | 献图（卖血） | 选项层有（`ai-skill-option.ts` 内 `zhangsong_xiantu`）、结算询问无（`zhangsong_xiantu_resume` 属 5.2） | **部分**：会发动，续接无分支 |
| 界曹叡 `caorui` | 恢拓（卖血+肉盾） | 确认（`ai-respond-branches.ts:1221`）+ 选目标（:2044） | 完整 |
| 谋戏志才 `xizhicai_mou` | 金烬 / 薪传（卖血+拆牌） | **金烬整链、薪传弃牌全无** | **缺失**（主收益） |
| 界孙坚 `sunjian_jie` | 武烈 / 英魂（卖血） | 武烈选目标有（:1847）；英魂走 `SKILL_YINGHUN_CHOOSE`（:3678） | 完整（类型分派） |
| 公孙渊 `gongsunyuan` | 怀异（卖血：获得 >1 张失 1 血） | 报价（`local-ai.ts:2115-2119`）+ 选项（`ai-skill-option.ts:700`）+ 选目标（`ai-respond-branches.ts:1882`，固定只取 1 张避免失血） | 有分支；选项读 `ctx.hyRed/hyBlack` 而引擎未下发这两个字段 → 恒选「弃黑」 |
| 族王浑 `wanghun_zu` | 抚循（给牌） | 出牌池有报价（`local-ai.ts:2004-2010`）；上限选项（获得/交给，`SKILL_ACTIVATE_CONFIRM\|wanghun_zu_fuxun`，`index.ts:22852`）无专用分支 → 语义表 `fuxun_gain` 0 分 / `fuxun_give` -4 分 → 全 ≤0 放弃；选目标**有**分支（`ai-respond-branches.ts:1440` 获得/交给目标、`:1428` 转化【杀】目标）；缺的是给牌选牌 `_give`、转化确认 `_convert`、转化代价 `_convert_cost` | **缺失**（第一步就 decline，后面的目标分支走不到） |
| 李肃 `lisu` | 馈珠（给牌） | 确认（:371）+ 选项（`lisu_kuizhu_option`），结算续接无 | 部分 |
| 鲁肃-竞 `lusu_jing` | 定州（给牌） | **完全无报价**（`aiPlayOne`/询问层/选项层/`general-playbook.ts` 均无 `lushu_jing_dingzhou`） | **缺失**（主动技永不使用） |
| 族陆郁生 `luyusheng_zu` | 坚白（给牌） | 选项层有（`ai-skill-option.ts:175-190`），结算询问无 | 部分 |
| 阚泽 `kanze` | 下书（给牌） | 确认/目标有（2 处），展示牌无 | 部分 |
| 陈珪 `chengui` | 营图（给牌） | 确认走 `aiAutoConfirm`（`ai-respond-branches.ts:293`）；交给上/下家的选牌 `chengui_yingtu_give`（`index.ts:24384`）无分支 | 部分：会发动，交牌那一步不落地 |
| 陈琳 `chenlin` | 颂词（ACTIVE） | 引擎已注册（`index.ts:23294`），AI 无报价、无确认 | **缺失**（主动技永不使用） |
| 拼点族 | 天义/陷阵/驱虎/巧说/说盟 | 报价有（`local-ai.ts:2808-2841`），选牌走通用 `pindian_pick` | 有，但出牌策略一刀切（D-12） |
| 判定族 | 鬼才/鬼道/缓释 | 改判层完整（:3935-4042） | 完整；但**观星**（`zhugeliang_guanxing`）只由 `planGuanxing` 排牌，技能确认本身没有（准备阶段自动发起，见 `turn-start-phase.ts:766-790`） |

---

## 6 缺陷清单

> 编号仅为本文内部引用；`影响` 列写的是「对局中会看到的症状」，`证据` 列可直接跳到代码。

### D-01 触发技确认默认 `decline`，无分支即永不发动（P1）

- 证据：`ai-respond-branches.ts:164` 先写 `payload.action='decline'`，只有命中分支才改；`switch` 的 `default: break`（:1273-1275）不做事。
- 范围：102 个询问 id；5.2 逐条列出其中 81 个（64 条），其余 21 个见 5.4 / 5.5 与 D-05（5 个同属整链无分支、16 个只缺子提示）。代表：恪守、修好、焚心/竭缘、筑围、慨公、定州、金烬、荐言、秉正、颂词。
- 症状：这些技能在自对弈里 0 次发动，武将与白板无异；复盘只能看到 `pendingType` 一条 `{noCandidates:true}` 记录（`local-ai.ts:654-661`），**连"放弃"都没有候选分**，统计上完全不可观测。
- 关联配置：无（这正是问题——没有任何配置能让它们发动）。

### D-02 通用语义表把纯收益选项判成 0 分（P1）

- 证据：`ai-skill.ts:85-105` 只接受 `score>0`；`ai-skill.ts:47-58` 的 10 条正则覆盖不到「获得/弃置/交换/观看/发动」。
- 实测（附录 B 脚本）：引擎里 200 条 `{action,label}` 选项中，**106 条 ≤0 分**。典型：
  - `{action:'gain', label:'获得其一张手牌'}` → 0 → 放弃（纯偷牌不发动）
  - `{action:'2', label:'②获得其一张牌'}` → 0
  - `{action:'confirm', label:'发动'}` → 0 → **所有「发动/不发动」型选项一律不发动**
  - `{action:'swap', label:'与手牌数最少的角色交换手牌'}` → 0
  - `{action:'peek', label:'观看牌堆顶两张牌，其中的基本牌令其获得'}` → 0
- 症状：未登记技能的选项实际几乎不会发动，与注释「能判出正收益就发动」不符。
- 关联配置：`OPTION_HINTS`（`ai-skill.ts:47-58`）。

### D-03 语义表按英文字串匹配，产生误判（P2）

- 证据：`ai-skill.ts:68` 用 `` `${option.action} ${option.label}` `` 做正则输入；`give|gift` 会命中 `action='give_none'`（标签「不分配，置入弃牌堆」，本应是中性/更优）→ -4 分，被判为「交牌」。
- 同类风险：`tao` 会命中 `taotao`（募讨）、`sha` 会命中 `shandao`/`shangyi` 等以 `sha` 开头的 action；当前这些技能恰好有专用分支所以没暴露，一旦走 default 就会误判。
- 关联配置：同上。

### D-04 带 `options` 的询问提前返回，使「读 options 的分支」成为死代码（P2）

- 证据：`ai-respond-branches.ts:167-171` 在 `if (aiOptions?.length)` 时直接 `return pickSkillOption(...)`；而 `:496-502`（承启）与 `:786-791`（燃己）在 `switch` 里又读 `ctx.options`——**永远到不了**。
- 后果：承启的「按 `peach/draw_two/duel/...` 优先级挑牌名」逻辑失效，实际走语义表：`peach` +12、`attack` 0、`dismantle` 0、`steal` 0 → 有桃时挑桃，否则 decline（即该技能大多数时候不发动）。
- 关联配置：承启的偏好顺序 `['peach','draw_two','duel','steal','dismantle','fire_attack','attack','arrows','harvest','wine']`（:499-500）本身就是**未生效的配置**。

### D-05 多段询问只覆盖其中一段（同一技能被拆成 2–3 个 id）（P2）

- 证据（四处同构）：
  - 笔伐：`chenlin_bifa` 在 AI 侧只有确认白名单（`ai-respond-branches.ts:282`）与选目标分支（:1591），**缺选牌**；而开始确认 `chenlin_bifa_start`（`card-advantage.ts:927`）与交牌 `chenlin_bifa_start_give`（:144）也都没有分支。
  - 挟术：`zhonghui_zu_xieshu` 有确认分支（`ai-respond-branches.ts:471`），选牌 `zhonghui_zu_xieshu_pick`（`card-advantage.ts:416`）无分支。
  - 明典：`chenqun_zu_mingdian` 有确认分支（:345），选牌 `chenqun_zu_mingdian_pick`（`support.ts:471`）无分支。
  - 佐军：`jushou_mou_zuojun` 在出牌池有报价（`local-ai.ts:1785-1787`），但 `_use_next` / `_cleanup`（`index.ts:24565/24603`）无分支。
- 后果：「技能发动了」与「技能结算完」之间断链：前者让 AI 花掉一次机会，后者被引擎当作放弃，收益减半或不落地。
- 命名侧：同一功能被写成 `技能id` / `技能id_target` / `技能id_pick` 三种形式（`zhongyao_zu_chengqi` → `_target` → `_victim`），按技能名排查 AI 覆盖时必然漏项。

### D-06 【御策】通用回退必然让敌方回血（P1，可复现负收益）

- 证据：引擎在 `damage.ts:1021-1043` 让**伤害来源**选：`discard`（弃一张不同类别牌）或 `heal`（令满宠回复 1 点）。选项标签写得很清楚：「弃置一张不同类别的牌」「令【满宠】回复1点体力」。
- AI 无 `manchong_yuce` 分支 → 进 `pickSkillOption` default → `score: heal=+10（回复）、discard=0` → **总是选 heal**。
- 后果：AI 打满宠时，每次受伤都主动让满宠回 1 血；等于把伤害白送。`ai-damage.ts:133` 甚至给御策记了 `+5` 的受伤收益（说明作者知道它会触发），但响应侧选的是「回血」这条更差的分支。
- 关联配置：`OPTION_HINTS` 的「回复 +10」。
- **状态（2026-12-05 复核）**：缺陷仍在。`ai-*.ts` 里只有 `ai-damage.ts` 给 `manchong_yuce` 记了 `+5` 的受伤收益（那是「要不要打满宠」的记账），`ai-skill-option.ts` 仍没有 `manchong_yuce` 分支——响应侧照旧落到语义表选 `heal`。别把「有记账」当成「已修复」。

### D-07 `ai-skill.ts` 的技能规则层是死代码，且与内联报价阈值不一致（P2）

- 证据：`SKILL_RULES` 只含 `dianwei_jie_qiangxi`、`huaxiong_shizhan`（`ai-skill.ts:165-188`），`decideSkill`（:193-197）与 `SKILL_RULE_BY_ID`（:190）**全仓无调用**；`rankSkillTargets` / `skillTarget` 只被死代码引用。
- 不一致：强袭的规则写「`hp≤2` 且非斩杀窗口 → 不发动」（:172-174），而实际内联报价在 `local-ai.ts:1612-1623` 只要求 `hp>1`，无武器时**仍以 42 分报价**（1 点体力换 1 伤）。势斩的规则要求 `hp≥2`（:182），内联版另加了 `目标手牌≤1`（:1679），两者判据不同。
- 后果：读代码的人会误以为强袭有「体力保护」，实际没有。

### D-08 无 `decline` 选项时返回字面量 `'decline'`（P2，可致状态机护栏触发）

- 证据：`ai-skill.ts:100` `const decline = options.find(o => DECLINE_ACTIONS.has(o.action))?.action ?? 'decline'`；第 101-102 行直接返回该串。若询问本身**没有** decline 选项（必须二选一），这个 `'decline'` 不是合法 action。
- 兜底：`finishRespond`（`ai-mcts.ts:194-220`）先记 `console.warn('[local-ai] 首个负载被拒绝，改发放弃')`，再发 `{action:'decline'}`，仍被拒就**直接 `pendingResponseQueue.shift()` 强跳**（:210）或按 digest 未推进强跳（:215-218）。
- 后果：合法但必须选择的分支被跳过，且只留一条 warn；单测/自对弈的「拒绝动作数」不会计入（强跳不算 rejected）。

### D-09 手牌价值与武将定位/标签脱节（P1）

- 证据：`skillKeepDelta` 白名单只有 5 类（`ai-keep.ts:41-54`）；`hand-tendency.ts` 的 10 条定位权重只喂 `guessHand`（`ai-memory.ts:283-294`）与 `ai-determinize.ts:88`。
- 症状：
  - 卖血将（界孙坚、界曹叡）不会因为「要保持低体力/吃伤害」而多留桃闪——`applyKeepContext` 的桃/闪修正只看 `hp` 与 `hpPressure`，与技能无关。
  - 给牌将（族王浑、李肃）不会因为「要给队友牌」而降低对废牌的保留；`junkCardIds` 的 `<60` 阈值与给牌无关。
  - 治疗核心（华佗）的桃没有额外权重；`hand-tendency` 里 `huatuo_jijiu: peach×1.35` 只用于猜对手。
- 关联配置：`tendency.*` 登记在 `ai-config`，属于「已登记但用错方向」。

### D-10 重复牌两套模型阈值冲突（P2）

- 证据：`duplicateKeepDelta` 第 2 张起 -5（桃）/-6（酒）/-9（闪杀），下限 -24（`ai-keep.ts:72-79`）；`surplusCardIds` 直接按「桃>2、闪>3、杀>3」算超出（`local-ai.ts:379-381`）并交给制衡弃掉。
- 冲突：第 3 张桃在 keep 模型里是 `100-10=90`（仍高于无中 90），但 `surplusCardIds` 认为它是「多余」的，制衡会把这张 90 分的牌换掉。两张表对「第 3 张桃」的判断相反。
- 关联配置：`keep.duplicate`（未登记）、`surplus` 上限（未登记）。

### D-11 代价支付忽略花色偏好（P2）

- 证据：弃牌阶段用 `keepValue + suitAffinity + discardContextDelta`（`local-ai.ts:3871`），但 `junkCardIds`（:388-394）、`lowestValueCards`（:349-354）、`lowestValueCardsWithEquip`（:357-364）只用 `keepValue`，`suitAffinity` 仅参与排序不参与 `<60` 过滤。
- 症状：华佗（急救红牌）、关羽（武圣红）、甄姬（倾国黑）的红/黑关键牌会被制衡、救主、拼点代价、拆牌代价优先选中——这些牌在 `keepValue` 里没有加分，只在弃牌阶段才加分。
- 关联配置：`suitAffinity`（`ai-synergy.ts:50-64`，未登记）。

### D-12 拼点选牌与技能意图无关，且无「故意输」路径（P2）

- 证据：`pindian_pick` 统一 `value*6 - keepValue*0.8`（`ai-respond-branches.ts:2439`）；`雅俊` 复用（:2446）；`说盟` 固定最大（:3362）；`过论` 固定最小（:2491）。
- 问题：
  - 天义/陷阵**赢**才有收益，但公式在「大牌很贵」时会选中等牌，胜率与代价的换算系数（6 与 0.8）没有任何依据或登记。
  - 陷阵输掉会封杀（`local-ai.ts:1029-1033`），但 AI 不会在「已知对手手牌更大」时改出小牌止损；也不会在「只求赢」的驱虎里提高出牌点数。
  - 公式不看对手已知手牌（`knownHand`/`guessHand` 已有明牌能力），等于放弃信息优势。
- 关联配置：拼点权重未登记。

### D-13 `keepValue ≤ 70` 作为「可弃/可转化」的统一阈值，武器常被判为废牌（P2）

- 证据：`equipCardValue` 武器 = `40+8×射程`（`local-ai.ts:225`）：射程 1→48、2→56、3→64，**全部 ≤70**；而多处技能用 `keepValue(c)<=70` 选「废牌」（`local-ai.ts:1343`、:1352、:1601、:1632、:2985）。
- 症状：一把射程 3 的武器（64 分）在「弃一张废牌当杀」类技能里与一张借刀（58）同档，AI 会把武器当转化料；`slotAlreadyMatches`（:210-215）只防「同色已装备」，不防「唯一的武器」。
- 关联配置：`equipCardValue` 未登记；阈值 70 未登记。

### D-14 改判只覆盖三种技能，且敌方判定一律不改（P3）

- 证据：`ai-respond-branches.ts:3989-3997` 只识别鬼才/界鬼才/鬼道/界鬼道/缓释；`if (!isGuidao && judging.faction !== asker.faction) decline`。
- 缺口：`wantSuit` 的 `switch(judgeType)` 只列了 `ganglie/tieqi/eight_trigrams/luoshen/leiji`，其他判定（屯田、乐不思蜀以外的延时、装备特效判定）走 `default: return false`（:3971-3972）→ 这类判定永远不改。
- 关联配置：`maxKeep = critical ? 90 : 80`（:4007）。

### D-15 无懈的团队资源分配只看「谁牌多」（P3）

- 证据：`negateOptions` 排序键 `b.cards.length - a.cards.length || costA - costB`（`ai-respond-helpers.ts:513-517`）。
- 问题：手里 2 张无懈的人总是先付，即使他正是「被保护的主帅」；无懈的持有量与「该不该由他付」之间没有武将/位置修正（`savingNegate` 只按全队 ≤1 张扣 25 分，`ai-policy.ts:354-356`）。
- 关联配置：`NEGATE_THRESHOLD=45`（已登记）。

### D-16 「卖血吃 AOE」的判据只看伤害价值，不看手牌/后续（P3）

- 证据：`takeAoeDamageByChoice`（`ai-respond-helpers.ts:626-632`）：`hp>2 && damageSeverity<9`。`damageSeverity` 已扣掉技能收益，但没有扣「这一下会把手牌打到弃牌上限以下」「会进入对方斩杀线」。
- 症状：3 血卖血将（如界曹叡）在有桃时也可能选择硬吃，把 3 血打到 2 血，下回合正好被一刀收掉；`severity` 的分母是固定 14 分/点，与当前血量无关。
- 关联配置：14 与 0.45 两个系数（`ai-damage.ts:168`）未登记。

---

## 7 与现有检查、失败断言的关系

1. **`npm run check` 本次只跑了与本文相关的两支，均全绿**：`_checks-ai.ts`、`_pending-coverage-check.ts` 输出 `检查全部通过`；**未跑完整 23 支 check**，本文不声称全仓通过。
2. **询问覆盖检查覆盖的是「引擎有没有人接」，不覆盖「AI 会不会选」**：`_pending-coverage-check.ts` 的断言是「扫描 134 个文件的 445 个询问 id，命中 793 个处理器 id / 每个询问都能找到处理它的分支」，命中来源限定在 `src/engine/**` 的响应表、注册表、选项表与 `skillId ===` 比较——`ai-respond-branches.ts` 里的 `if (skillId === …)` 也算处理器，因此 **5.2 的 81 个缺口只要有引擎分支就会通过**。这条断言对 AI 缺口零覆盖。
3. **弃牌断言只锁「弃掉杀」，不锁优先级**：`_checks-ai.ts:1247-1268` 断言「溢出张数正确」「候选分有限」「弃掉的牌里有【杀】」。D-10（第 3 张桃）、D-11（花色偏好）都不会被这条断言发现。
4. **`_checks-ai.ts` 没有任何一条断言检查 `respondSkillActivateConfirm` 的确认率/放弃率**，也没有断言「某个技能必须能发动」。因此 102 个「永不发动」可以在全绿状态下长期存在。
5. **若要给这些缺陷补回归**，最小可行断言（不改现有代码即可写检查）：
   - 对 5.2 的 81 个 id 断言「在 AI 决策层（五个 handler + `aiPlayOne`）存在该字面量分支」——可直接用本文附录 B 的扫描逻辑；
   - 对 D-02 断言「`{action:'gain', label:'获得其一张手牌'}` 的 `scoreSkillOption > 0`」；
   - 对 D-06 断言「御策选项在目标为敌方技能拥有者时不得选 `heal`」；
   - 对 D-04 断言「`ctx.options` 存在时 `zhongyao_zu_chengqi` 的结果属于 `CHENGQI_NAMES`」（需把 `pickSkillOptionRaw` 的 default 结果也纳入断言）。
6. **与已知失败断言无关**：仓库内没有记录任何当前失败的断言（`CHANGELOG.md 的问题修复台账` 的条目均为已完成修复）。本文的缺陷全部处于「检查未覆盖」而非「检查失败」状态——这也是它们能存活的原因。

---

## 8 结论与优先修复顺序（只给建议，未改代码）

1. **P1-a：给 5.2 的 81 个询问（64 条）补最小可用分支**（哪怕统一是「有正收益就 confirm」），先让技能能发动，再谈优劣。优先：金烬、定州、恪守、修好、竭缘、慨公、逐日、奋剑、荐言、秉正、抚循后续。
2. **P1-b：修 D-06（御策）**——这是唯一一条确定会把收益送回去的分支，且改动最小（给 `manchong_yuce` 加一条选项分支：敌方拥有者 → `discard`）。
3. **P1-c：修 D-02 的「confirm/gain/swap」语义**——给语义表补 `gain|获得`、`confirm|发动`、`swap|交换`、`peek|观看` 四类正分，或改成「未知选项默认取第一个非放弃项」。
4. **P2：删掉或接线 `ai-skill.ts` 的规则层**（D-07），并统一 D-05 的 id 命名。
5. **P2：把手牌价值与标签打通**（D-09）——最小改动是把 `hand-tendency` 的同一张表用于自己的 `contextualKeepValue`，而不是只喂对手推断。
6. **P3：为 4.2 的硬编码建登记表**，至少覆盖「废牌阈值 60/70」「重复上限 2/3」「拼点 6/0.8」「改判 90/80」四组，避免下一次调参继续散落。

---

## 附录 A 关键文件索引

| 文件 | 职责 | 本文主要引用 |
| --- | --- | --- |
| `local-ai.ts` | 出牌候选池、弃牌、无懈窗口、响应分派 | :895、:990、:1202-1404、:1611-1787、:2196-2312、:2808-2906、:3156-3525、:3860-3900、:3939-4063 |
| `ai-respond-branches.ts` | 确认/选目标/选牌/交互/改判 | :154、:167、:269、:504、:1273、:2436、:2896、:3205、:3935 |
| `ai-skill-option.ts` | 选项专用分支 + 语义兜底 | :74、:98、:964 |
| `ai-skill.ts` | 语义打分、死去的规则层 | :41、:47、:66、:85、:165、:193 |
| `ai-keep-context.ts` | 保留价值主链 | :63、:94、:152、:188、:194 |
| `ai-keep.ts` | 技能/重复/情境修正 | :35、:72、:85、:101 |
| `hand-tendency.ts` | 对手留牌倾向 | :27、:34、:96 |
| `ai-policy.ts` | 门槛、基础分、目标分、无懈分、计划 | :18、:20、:27、:185、:220、:252、:342、:369、:439 |
| `ai-damage.ts` | 卖血与伤害价值 | :13、:49、:93、:158 |
| `ai-synergy.ts` | 给牌选人、花色偏好、反噬 | :20、:50、:79、:92、:108 |
| `ai-respond-helpers.ts` | 选闪/选杀、求桃、无懈付款人 | :218、:265、:375、:472、:501、:626 |
| `ai-config.ts` | 配置登记与校验 | :37、:101 |

## 附录 B 只读扫描方法（可复现）

脚本都在会话临时目录，未进仓库。方法如下，任何人可在 `client/` 下用 node 复跑：

1. **技能条目**：`generals.ts` 正则 `id: '…', name: '…', description: … type: SkillType.X`，得 608 条。
2. **询问 id**：遍历 `game-actions/**/*.ts`，命中 `SKILL_ACTIVATE_CONFIRM|SKILL_CHOOSE_TARGET|SKILL_PICK_CARD` 的行，取前后 14 行的 `skillId: '…'`，得 347 个 id。
3. **AI 覆盖**：把 `ai-respond-branches.ts` 切成四个函数体（confirm/target/pick/interact）+ `aiAutoConfirm` 名单 + `ai-skill-option.ts` 全文 + `local-ai.ts` 的 `aiPlayOne` 段，做 `'id'` 字面量匹配。
4. **选项打分复算**：抽取 `{action:'…', label:'…'}` 共 200 对，按 `ai-skill.ts:47-58` 的 10 条正则复算，得「106 条 ≤0」。
5. 抽样人工复核 4 个引擎发问点（`damage.ts:684/1026`、`damage.ts:95`、`damage.ts:563`），确认 `context.skillId` 与 AI 匹配口径一致。

**统计局限**：第 2 步的窗口法无法区分同段代码里相邻的多个 `skillId`，可能把一个询问的 id 算到另一个询问头上；第 3 步按字面量匹配，无法识别通过变量或映射表间接分派的技能。5.2 的 64 条（81 个 id）已逐条给出引擎行号，可人工复核；如需上线级结论，建议按 `_pending-coverage-check` 的方式把处理分支也做进来（增加「AI 侧处理器」第六种写法）。
