# AI 强度 P5a/P5b：轻量成对竞技场与信念校准整局复核

日期：2026-12-16

## 结论

**先把评测补齐这一步已完成：建立了绕开审计录制开销的轻量成对竞技场，并跑出 99 种子基线（50.0%，对称性正常）。** 用它复核 `belief_calibrate`：99 种子 198 局仅 51.0%，p=0.776，95%CI 44.1%～57.9%，没有整局胜率收益证据，生产 AI 仍不接入。

## P5a：轻量成对竞技场

- 单进程：`client/checks/engine/_tactical-p5-arena.ts`
- 并行封装：`client/checks/engine/_tactical-p5-arena-parallel.ts`
- 与既有 `_audit.ts --arena` 共用 `arena-stats.ts` / `arena-verdict.ts` 的同一统计口径（胜率、Wilson 95%CI、p、Elo、分叉率、命中数），但不再启动审计录制，且默认关闭重推演；支持 `--games`、`--start-seed`、`--skip-seeds`、`--patch`、`--jobs`、`--out`。
- 单进程 10 种子基线：20 局 38.6s（1.93s/局），10胜10负，分叉 0/10，判定基线对称性正常；并行 2 路同种子结果与单进程一致（10胜10负）。
- 发现的坑：
  - 种子 1011 在 20000 步上限处循环（`keep_duplicate_decay` 触发 19986 次），基线统计会因失败局判 inconclusive；已加 `--skip-seeds`，并在基线/后续评测统一跳过 1011。
  - 并行子进程不能只收 stderr 而忽略 stdout 管道，否则大量 `local-ai` 警告会填满管道死锁；已改为忽略 stdout、只保留 stderr。
- 99 种子基线（seeds 1000–1100 剔除 1011，4 路并行）：**198 局 99胜99负0平，胜率 50.0%，95%CI 43.1%～56.9%，分叉 0/99=0.0%，失败 0**；判定 `baseline — 基线对称性正常`。产物 `docs/reports/tactical-p5-arena-baseline100.json`，日志 `docs/log/2026-12-16-ai-strength-p5a-baseline100.log`。
- 分辨率说明：99 种子（198 有效局）的 95%CI 约 ±6.9pp；若要稳定检出 5pp 差异约需 400 种子（800 局），检出 3pp 约需 1000 种子（4 路并行约 20 分钟量级）。

## P5b：用竞技场复核 `belief_calibrate`

- 补丁：`docs/reports/tactical-p5b-belief-calibrate-patch.json`（仅 `belief_calibrate:true`，其余走 FAST_OFF 快速配置）
- 设置：同 P5a 基线 99 种子（跳过 1011），4 路并行，198 局
- 结果：**101胜97负0平，胜率 51.0%，95%CI 44.1%～57.9%，z=0.28，p=0.776，Elo +7**；分叉 4/99=4.0%；开关命中 186449；失败 0；独立进程分片合计耗时约 128s。
- 判定：`candidate — 无显著差异（样本不足以区分，加大 --games 再试）`。结合 P4c 规则层 35% 对局分叉但整局胜率仅 51.0%，不能证明对局收益；按门禁保持 `belief_calibrate` 默认关，不改生产 AI。
- 产物：`docs/reports/tactical-p5b-belief-calibrate-arena.json`；日志 `docs/log/2026-12-16-ai-strength-p5b.log`。

## 下一步（P5c）

按已定顺序，下一步是**重做叶子评估函数**：先用成对竞技场固定基线和样本量要求，新的价值/叶评估必须在固定留出种子上达到显著正收益（建议门禁：配对竞技场 p<0.05、胜率>50%、分叉率足够量出差异、无失败局，并在独立留出种子复验），否则不进入生产。当前生产默认状态不变。

## P5c：叶节点评估离线校准对比

- 脚本：`client/checks/engine/_tactical-p5c.ts`
- 产物：`docs/reports/tactical-p5c-leaf-calibration.json`
- 日志：`docs/log/2026-12-16-ai-strength-p5c.log`
- 设置：seeds 1000–1030 剔除 1011（29 局），快速自对弈，在 10 个步点抽 211 个真实局面；每个局面分别计算旧 `leafScore`、`leafScore + endgame/tempo`、`valueLogit` 默认权重对 WARM 最终胜负的预测，比较 Brier / log-loss / 准确率 / AUC。
- 结果：
  - 旧结构叶分：Brier 0.2002，log-loss 0.5876，准确率 71.6%，AUC 0.791
  - 旧叶分+endgame/tempo：Brier 0.1992，log-loss 0.5849，准确率 72.0%，AUC 0.787
  - 价值模型：Brier 0.1658，log-loss 0.4883，准确率 73.5%，AUC 0.825
- 结论：**价值模型的离线胜率预测明显优于旧结构叶分**（Brier 降 0.0344、log-loss 降 0.0993、AUC +0.034）；这是重做叶子评估的第一个正面信号，但只证明“状态估值更准”，还没证明进入推演后能提高决策/整局胜率。
- 实现：`ai-variant.ts` 新增实验名 `leaf_value_model`；`ai-sim.ts` 的 `evaluateRollout` 在开关打开时改用 `winProbToScore(logistic(valueLogit(state, faction)))`，默认关；旧路径逐位不变。
- 冒烟：`_tactical-p5d-smoke.ts` 在同一快照、同一世界、同一随机游标下，旧叶分 103.003 vs 新叶分 283.243，确认开关生效，日志 `docs/log/2026-12-16-ai-strength-p5d-smoke.log`。
- 下一步：P5e 做决策级/带推演的对局复核（把 `leaf_value_model` 放进关键出牌候选或中搜索预算竞技场，先看决策翻转率与独立高采样复核，再看整局胜率），未过门前保持默认关。

## P5e：`leaf_value_model` 带推演成对竞技场复核

- 补丁：`docs/reports/tactical-p5e-leaf-value-model-patch.json`（仅 `leaf_value_model:true`）
- 关键控制：竞技场新增 `--base-experiments=play_rollout`，让**对照与处理双方都开着同一条 `play_rollout` 推演路径**，唯一差别是处理方叶评估由旧 `leafScore` 换成 `valueLogit`；否则测到的会是“开不开推演”而不是叶评估本身。
- 设置：基线同款 99 种子（1000–1100 剔除 1011），4 路并行，198 局，跳过 1011；`play_rollout` 两侧开启；`leaf_value_model` 仅处理方开启；`macro_pimc`/`value_prior`/响应搜索等仍走 FAST_OFF。
- 结果：**98胜100负0平，胜率 49.5%，95%CI 42.6%～56.4%，z=-0.14，p=0.887，Elo -4**；分叉 5/99=5.1%；`leaf_value_model` 命中 235 次；失败 0。
- 判定：`candidate — 无显著差异（样本不足以区分，加大 --games 再试）`。离线校准更准（P5c Brier/log-loss/AUC 均更好）没有转化为可观测的整局收益，甚至点估计略低于 50%；按门禁不接入生产。
- 产物：`docs/reports/tactical-p5e-leaf-value-model-arena.json`；日志 `docs/log/2026-12-16-ai-strength-p5e.log`。
- 结论：旧结构叶分在 `play_rollout` 这条浅推演路径上并不比校准更好的 `valueLogit` 差；问题可能不在“状态估值准不准”，而在当前搜索深度/触发窗口太浅，叶分差异无法决定棋局。`leaf_value_model` 继续保持默认关，生产 AI 不改。

## P5f：加深 `play_rollout` 后再验叶评估

- 新增默认关实验 `play_rollout_deep`：仅在 `play_rollout` 已开启时把推演从 2 步/6 采样/分差窗口 6 加深到 6 步/12 采样/窗口 10；`local-ai-play-tail.ts` 透传 `plies`，并在写入前记录命中。
- 对照设计：竞技场用 `--base-experiments=play_rollout,play_rollout_deep`，**双方都走加深后的推演**，处理方只多开 `leaf_value_model`。
- 设置：同 P5a 基线 99 种子（跳过 1011），4 路并行，198 局。
- 结果：**93胜105负0平，胜率 47.0%，95%CI 40.1%～53.9%，z=-0.85，p=0.394，Elo -21**；分叉 6/99=6.1%；命中 479；失败 0。
- 判定：`candidate — 无显著差异`，点估计低于 50%。加深推演后 `valueLogit` 仍没有带来整局收益，继续默认关。
- 产物：`docs/reports/tactical-p5f-leaf-value-deep-arena.json`；日志 `docs/log/2026-12-16-ai-strength-p5f.log`。
- 说明：单种子完整 `macro_pimc` 试点曾测到 86.2 秒/局且 0 命中，成本过高不适合作为常用门禁；因此改用轻量的 `play_rollout` 加深路径验证。