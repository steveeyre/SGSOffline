# AI 决策链路（模块与判据）

> 状态：有效 ｜ 基线：HEAD `bc1eeba` + 2026-12-06 工作区 ｜ 核对：2026-12-06
> 上游：[ai-play-scoring.md](ai-play-scoring.md)（出牌评分）、[ai-opponent-model.md](ai-opponent-model.md)（手牌推断）、[ai-keep-tendency.md](ai-keep-tendency.md)（留牌）、[ai-taunt-vector.md](ai-taunt-vector.md)（威胁）
> 下游：`client/src/engine/local-ai*.ts`、`ai-*.ts`
> 写法约定：**只写文件与函数名，不写行号**。模块会被拆、行号必然失效；2026-12-05 那次拆分让 1,028 个行号指针一夜作废，原稿归档在 `docs/log/2026-12-05-ai-chain/`。

规则 AI（"梅理"）全部在浏览器内运行，只用公开信息与自己手牌。本文回答「一次决策从哪进、按什么顺序、改哪个函数」，不展开评分公式——公式在各篇口径文档里。

## 1. 总入口与推进顺序

唯一入口是 `aiAct(state, playerId)`（`local-ai.ts`），由 `local-dispatch.ts` 的驱动循环反复调用，返回 `true` 表示这一步执行了动作。它按下列顺序逐层尝试，命中即返回：

1. **选将 / 部署**：`aiDraft`（`ai-draft.ts`）。非选将阶段直接返回 `false`。
2. **建保留上下文**：`buildKeepContext`（`ai-keep-context.ts`）。按当前行动者建；不在己方回合时退到己方第一名存活武将，供后续弃牌与代价支付复用。
3. **让牌**：`waitingForYield` 时冷方主动让牌，暖方不动。
4. **无懈窗口**：`negateWindow` 存在时按 `negateScore` 分级决定是否打出/反制。分级顺序是「保关键控制 > 挡致死一击 > 保关键牌 > 保主帅 > 抢节奏」；己方使用的锦囊不主动无懈，只在被敌方无懈后反制。
5. **引擎询问**：`handleRespond` / `handleNegateRespond` / 技能确认与选牌，落到 `ai-respond-branches.ts`、`ai-respond-targets.ts`。
6. **出牌阶段**：`aiPlayOne(state, playerId)`（`local-ai-play.ts`）。

## 2. 选将与部署

`ai-draft.ts` 一条链：`draftScore`（单将综合分）→ `scoreGeneralForRole` / `deployRoleTerm`（座位适配与部署加成）→ `predictRivalPick`（按对手已抓信息预测竞争）→ `decidePickYield`（值不值得抢）→ `aiDraftRaw` / `aiDraft`（落成动作）。

位置分本身不在 AI 里算：`general-tags.ts`（由 `generals-tags.xlsx` 生成）给十维向量，`tag-score.ts` 按 13 个座位权重算 `tagSlotFit`，`position-score.ts` 再叠 `Synergy` / `Matchup`。AI 只消费结果，口径见 [data-position-score.md](data-position-score.md)。选将 `base`（武将评分 `scoreGeneral`）同样以标签表为准：有标签的武将取 `tagGeneralScore`（统率三军六位置最高位置分，0–100 表口径），表内暂无标签的武将才回退 `legacyScoreGeneral` 并乘换算系数对齐口径。位置分方面，表里没有的武将会走 `position-roles.ts` 的八维回退，`source` 标 `'tags'` / `'traits'`，两种来源不混算。

## 3. 集火与威胁

- `ai-taunt.ts`：`tauntVector` 把威胁拆成主动 / 被动 / 健康 / 身份四维，`overallTaunt`、`threatLevel`、`focusMargin`、`tauntBreakdown` 供排序与解释；口径见 [ai-taunt-vector.md](ai-taunt-vector.md)。
- `ai-strategy.ts`：`analyzeStrategy` 处理集火与协同的全局判断。
- `ai-objective.ts`：`detectObjective` / `objectiveFocusIndex` 把「本回合先打谁」落成计划，计划目标通过 `OBJECTIVE_TARGET_BONUS` 进入候选分；计划本身的说明写在决策 trace 的 `objective.reason` 里，复盘可直接读。

## 4. 出牌阶段：候选 → 报价 → 计划 → 执行

| 环节 | 位置 | 关键函数 |
|---|---|---|
| 候选生成 | `local-ai-play-candidates.ts` | `playCandidates`：枚举当前合法的牌 / 技能 / 装备 / 弃牌触发，输出候选与标签 |
| 单步报价 | `ai-policy.ts` | `estimateAction` 折分：预设 `BASE_SCORE`、目标 `targetScore`、敌方排序 `enemyRankScore`、节奏 `matchTempo`、保留惩罚 `holdPenalty`、装备与锦囊 `equipmentScore` / `trickValue` |
| 计划与总收益 | `ai-policy.ts` | `choosePlan`（`PLAN_BONUS`）：把单步分并成回合计划，避免"每步最优但整回合亏" |
| 选择与执行 | `local-ai-play.ts` | `aiPlayOne`：取 objective → 生成候选 → 估价 → 选最优 → 执行；`takePlayTrace` 导出候选、分数、选中键 |
| 执行后续算 | `local-ai-play-tail.ts` | `playTail`：连续动作、响应插入后重新评估，决定本回合是否收尾 |

可选搜索（默认按 `ai-config.ts` 的开关）：

- `aiChooseUnit`（`ai-sim.ts`）：用 `initAiMcts` 注入引擎依赖的根搜索，含 `sampleWorld` / `expectimaxRollout` / `finishRespond` 等；
- `ai-pimc.ts`：宏动作推演（`MACRO_KINDS` / `pickMacroReps` / `macroBudget` / `macroScore`）；
- `ai-ismcts.ts`：`ismcts` 信息集搜索入口。

`--fast` 与 `selfplay:bug` 关掉这些搜索只算规则分；`selfplay:review` 与 `check:swing` 用完整搜索。

## 5. 响应与技能

- `ai-respond-targets.ts` / `ai-respond-branches.ts`：闪、桃、无懈、AOE、技能确认、选目标等响应分支，按武将流派分文件，是 AI 体量最大的一块。
- `ai-skill.ts`：`scoreSkillOption` 决定技能是否发动；`decideUnregisteredSkill` 负责没登记的技能的兜底（`SKILL_SCORE` 未登记一律按 6 分）。
- `ai-skill-option.ts`：`pickSkillOption` 处理选选项 / 选牌类询问，`initAiSkillOption` 注入依赖。
- **合法性权威在引擎**：AI 只能从 `legal-actions` 给出的集合里选；选不出就产生一次"拒绝动作"，批量自对弈的 `rejected` 计数盯的就是这个。

## 6. 手牌与弃牌

- `ai-keep.ts`：单张牌的净值——`keepBaseOf` / `useValueOf` / `netPlayValue`，装备与锦囊另有 `equipKeepValue` / `trickKeepValue`，重复牌有 `duplicateKeepDelta` / `duplicateEquipPenalty`。
- `ai-keep-context.ts`：`buildKeepContext` 汇总局面修正（斩杀窗口、空城、队友需求等），`keepValueInContext` / `contextualKeepValue` / `discardKeepDelta` 供弃牌、代价支付与"要不要留这张"共用。
- `ai-memory.ts` + `hand-tendency.ts`：对手手牌分布与留牌乘子，口径见 [ai-opponent-model.md](ai-opponent-model.md)、[ai-keep-tendency.md](ai-keep-tendency.md)。
- `ai-forecast.ts`：`predictSlash` / `predictAoe` / `evaluateAoe` / `delayedSuccessChance` 等回合预测，供风险项使用。

## 7. 信息边界与可解释

- AI 不读暗牌、不读牌堆顺序。未知部分由 `ai-determinize.ts` 的 `determinizeUnknown` 采样成世界，`publicViolations` / `takeDeterminizeStats` 用来证明采样没有违反公开信息。
- 每次决策都留 trace：候选与分数、`objective.reason`、选中键（`takePlayTrace`）。复盘与审计以 trace 为准，不靠复述代码。
- `ai-audit.ts` 汇总决策特征；`ai-teach.ts` 把同一条判据转成对局内讲解文案。

## 8. 想改什么 → 改哪里

| 想改 | 入口 | 先读 |
|---|---|---|
| 选将偏好 | `ai-draft.ts`：`draftScore` / `scoreGeneralForRole` | [data-position-score.md](data-position-score.md) |
| 打谁 | `ai-taunt.ts` / `ai-objective.ts` | [ai-taunt-vector.md](ai-taunt-vector.md) |
| 出牌顺序 | `local-ai-play-candidates.ts` + `ai-policy.ts`：`estimateAction` / `choosePlan` | [ai-play-scoring.md](ai-play-scoring.md) |
| 留牌 / 弃牌 | `ai-keep.ts` + `ai-keep-context.ts` | [ai-keep-tendency.md](ai-keep-tendency.md) |
| 响应 / 技能 | `ai-respond-*.ts` / `ai-skill*.ts` | 对应武将的 `_checks` 断言 |
| 搜索强度 | `ai-sim.ts` / `ai-pimc.ts` + `ai-config.ts` | [test-selfplay.md](test-selfplay.md) |

改动后的验证顺序：`npm run check`（AI 断言在 `_checks-ai`）→ `check:selfplay:fast`（看 `hashAgg` 是否变化与失败数）→ 涉及强弱判断时再做 `check:swing` 成对 A/B。只调常数不改判据时，`hashAgg` 应当不变。

## 9. 历史

2026-12-05 曾按"逐行读代码"写过四篇走读（选将 / 集火与出牌 / 技能与手牌 / 全链路缺陷汇总），共 1,028 个行号引用，现已整体归档到 `docs/log/2026-12-05-ai-chain/`。那里的行号与 `docs/武将定位校验/` 路径都已失效，只在追溯当时结论时读。

---

## 相关文档

- 出牌评分：[ai-play-scoring.md](ai-play-scoring.md)；对手手牌：[ai-opponent-model.md](ai-opponent-model.md)；留牌：[ai-keep-tendency.md](ai-keep-tendency.md)；威胁：[ai-taunt-vector.md](ai-taunt-vector.md)
- 位置分来源：[data-position-score.md](data-position-score.md)（AI 选将只消费结果）
- 2026-12-05 的逐行走读快照：[log/2026-12-05-ai-chain/](../log/2026-12-05-ai-chain/)
