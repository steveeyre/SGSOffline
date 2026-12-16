# AI 强度 P4：信念层校准诊断（P4a/P4b）

日期：2026-12-16
范围：只读离线实验，未修改生产 AI，未提交新默认开关。

## 结论

**信念后验本身有显著信号，且在留出集上可被 Platt 校准明显改善；但目前只证明到“概率预测层”，尚未做实际对局决策 A/B，因此按规矩不接入默认 AI。**

- 后验 Brier 0.1988，显著优于均匀先验 0.2078（配对差 +0.0089，95%CI 0.0046～0.0133）。
- 后验也显著优于“只看留牌倾向、不看公开证据”的中间层 0.2137（配对差 +0.0142，95%CI 0.0095～0.0189）；早盘 +0.0139、中后盘 +0.0153，两部分置信区间都不含 0。说明公开弃置/超量弃置证据确实在起作用，不是单纯倾向。
- 校准诊断：原始后验 ECE 0.0826，低概率段欠预测、高概率段过预测；用训练种子拟合 2 参数 Platt 缩放（a=0.6074，b=0.0506）后，留出集：
  - Brier 0.1919 → 0.1869
  - 对数损失 0.5605 → 0.5469
  - ECE 0.0702 → 0.0202
  - 0.5 判定准确率 70.30% → 71.30%，27 次翻转中 21 次正确
- 判定：`CALIBRATION_IMPROVES_HOLDOUT`。

## P4a 细节

- 脚本：`client/checks/engine/_tactical-p4a.ts`
- 产物：`docs/reports/tactical-p4a-belief-calibration.json`、`docs/reports/tactical-p4a-belief-raw.json`
- 日志：`docs/log/2026-12-16-ai-strength-p4a.log`
- 设置：seeds 1000-1039（40 局），11 个快照点（20..220 步），牌型 dodge/peach/slash/negate；3064 条二元判断 / 286 个快照。
- 三层对比：
  - 均匀：0.2078
  - 倾向：0.2137
  - 后验：0.1988
- 按牌型（后验 vs 均匀 Brier）：dodge 0.23 vs 0.24；peach 0.26 vs 0.28；slash 0.22 vs 0.22；negate 0.09 vs 0.09。主要增益来自闪/桃。
- 分步 Brier 后验在多数步点低于均匀，200 步后样本较少（104/84 条），不作为强结论。

## P4b 细节

- 脚本：`client/checks/engine/_tactical-p4b.ts`
- 产物：`docs/reports/tactical-p4b-calibration-check.json`
- 日志：`docs/log/2026-12-16-ai-strength-p4b.log`
- 训练：seeds 1000-1019（1576 条）；留出：seeds 1020-1039（1488 条）。
- 拟合：`logit(q) = 0.6074 * logit(p) + 0.0506`，训练集 Brier 0.2052→0.1953，ECE 0.094→0.028。
- 留出门禁三项（Brier、log-loss、ECE）全部通过。

## 风险与边界

- 校准只验证“猜牌概率更准”，没有验证“按校准后的概率做决策更能赢”；概率整体向 0.5 收缩可能改变技能/防守阈值行为，不能直接上生产。
- 未做跨将池/跨模式复验；当前样本只覆盖乱斗快照（自对弈 WARM/COOL）。
- 代码现状另外发现：`local-ai.ts` 的 `rolloutRespond`/`rolloutNegate` 以及 `local-ai-play-tail.ts` 的 `play_rollout` 当前未传 `belief:true`，而 `macro_pimc` 已传；这属于采样口径不一致，但是否有净收益同样未证明。

## 下一步候选（未执行）

1. P4c 校准接入实验：加 `belief_calibrate` 默认关开关，仅给 `guessHand.atLeastOneKey` 等概率读数做缩放，跑留出种子与决策翻转审计；若实际决策改善再谈对局 A/B。
2. P4d 采样路径统一：把响应/无懈搜索透传 `belief:true` 做同种子对照，测决策翻转与耗时不劣化。

当前生产 AI 保持 P0 后的状态，P4a/P4b 未改动任何默认行为。

## P4c：`belief_calibrate` 默认关开关与决策翻转审计

- 代码：`client/src/engine/ai-variant.ts` 新增实验名 `belief_calibrate`；`client/src/engine/ai-memory.ts` 仅对 `guessHand.atLeastOne` / `atLeastOneKey` 的 (0,1) 内概率做 Platt 校准，明牌 0/1 保持不变，默认关；新增 `calibrateBeliefProbability` 供探针复用。
- 脚本：`client/checks/engine/_tactical-p4c.ts`
- 产物：`docs/reports/tactical-p4c-decision-flip.json`
- 日志：`docs/log/2026-12-16-ai-strength-p4c.log`
- 设置：seeds 1000-1019，每局跑对照/处理两盘（WARM 开校准、COOL 始终关），关闭推演搜索以只审规则层决策；共 40 局。
- 结果：`belief_calibrate` 命中 0 次（对照） vs 34544 次（处理）；7/20 局（35.0%）出现首次决策分叉（如 seed 1002 第 155 步 control `play:wine` vs treatment `play:slash`，seed 1003 control `play:slash` vs treatment `play:harvest`）。判定 `DECISION_CHANGES_OBSERVED`。
- 默认回归：未挂补丁时重跑 `measure:belief`（seeds 1000-1019），Brier 均匀 0.2067 / 后验 0.2027、准确率 68.3%，与改动前完全一致；日志 `docs/log/2026-12-16-ai-strength-p4c-default.txt`。

### P4c 结论

开关确实生效且触发面很大，但规则层 35% 对局出现分叉，说明直接全局校准会动到大量既有决策，不能凭离线 Brier 改善就默认开启。P4c 收口：开关保留为默认关实验项，生产默认未改；下一步若继续，应做受限接入（只在校准改善明显的低概率/高概率段或特定防御询问上开）并逐决策 A/B，而不是全局打开。

## P4d：响应/无懈推演统一后验采样（`belief_respond`，默认关）

- 代码：`client/src/engine/ai-variant.ts` 新增实验名 `belief_respond`；`ai-sim.ts` 的 `rolloutRespond`/`rolloutNegate` 选项补 `belief?: boolean`；`local-ai.ts` 的响应、无懈、濒死求桃推演在开关打开时向 `withSampledWorld` 透传 `belief:true`。默认关，默认路径仍用旧采样。
- 测试钩子：`selfplay-step.ts` / `selfplay.ts` 新增可选的 `onBeforeRespond` 快照回调（不传时零开销），只供离线探针抓关键响应局面。
- 脚本：`client/checks/engine/_tactical-p4d.ts`
- 产物：`docs/reports/tactical-p4d-belief-respond.json`
- 日志：`docs/log/2026-12-16-ai-strength-p4d.log`
- 设置：从 seeds 1000-1039 的快速自对弈中每局抽 1 个满足关键响应条件的 WARM 目标局面，共 40 个点；在同一局面上分别关闭/打开 `belief_respond` 调 `aiRespond` 并比较响应轨迹选择。
- 结果：开关命中 对照 0 / 处理 9；**2/40 点（5.0%）发生改写**，方向一正一反：
  - seed 1015 step 23 `dodge`：`dodge:card → dodge:decline`
  - seed 1018 step 23 `dodge`：`dodge:decline → dodge:card`
- 方法修正：首轮对照/处理没有重置全局随机游标，改写混入了采样种子漂移；已在对照与处理前都固定同一随机游标后重跑，结果以上述 2 个点为准（首轮误报的 1003/1028 在固定游标后均不再改写）。
- 判定：`DECISION_CHANGES_OBSERVED`。
- 风险备注：这是同局面的决策点审计，不是整局成对胜率 A/B；直调 `aiRespond` 在某些 `aoe_attack` 克隆局面打印了「等待无懈可击结算」警告（2 个实际改写均在 dodge，不在 aoe）。尚无证据说明改判方向更优。
- 默认回归：未挂补丁重跑 `measure:belief`（seeds 1000-1019），Brier 均匀 0.2067 / 后验 0.2027、准确率 68.3% 与之前一致；日志 `docs/log/2026-12-16-ai-strength-p4d-default.txt`。

### P4d 结论

`belief_respond` 开关已验证能真实触发并只改变少量关键响应决策（5.0%），影响面远小于 P4c 的全局校准；但收益未经对局 A/B 证明，故保持默认关。

## P4e：对 P4d 改判点的独立高采样复核

- 脚本：`client/checks/engine/_tactical-p4e.ts`
- 产物：`docs/reports/tactical-p4e-belief-respond-confirm.json`
- 日志：`docs/log/2026-12-16-ai-strength-p4e.log`
- 方法：复现 seeds 1015/1018 的关键响应局面，用一批全新 fixed seeds、完整后验采样跑 32 个世界，成对比较「出牌 vs 放弃」的推演值，检查处理组改判是否被独立世界确认。
- 结果：有效点 2/2，处理组选择被确认 **1/2**，判定 `TREATMENT_CONFIRMED_PARTIAL`。
  - seed 1015：对照 `dodge:card` → 处理 `dodge:decline`；独立复核 card 中位 30.3 / decline 中位 48.6，均值差（card−decline）−20.43，24/32 世界放弃更优 → 改判成立。
  - seed 1018：对照 `dodge:decline` → 处理 `dodge:card`；独立复核 card 中位 58.3 / decline 中位 67.2，均值差 −5.23，28/32 世界放弃更优 → 改判不成立。
- 结论：`belief_respond` 的改判一正一反，没有一致性收益；保持默认关，生产 AI 不改。若继续，应转其他 P4 方向（例如只对 `dodge:card` 的放弃门槛做局部复核或候选生成覆盖），不要全局打开该开关。