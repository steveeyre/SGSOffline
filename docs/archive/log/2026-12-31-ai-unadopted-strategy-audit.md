# 未采纳策略开关清查与旧规则电脑对弈（2026-12-31）

## 背景

用户提出：多数策略理论上有益却未带来整局胜率提升，可能因为单条改动太小、被宏观噪声淹没；要求清查立项以来因「胜率不显著」未采纳的策略，打开这些开关，与更早的规则电脑对弈复核。

当前 `ExperimentName` 共 45 个：14 个默认开启（`respond_rollout`、`negate_rollout`、`decline_determinize`、`macro_pimc`、`macro_focus`、`macro_rep_topk`、`ssx_jieyin`、`ganning_qixi_targets`、`gift_need_model`、`keep_skill_model`、`keep_duplicate_decay`、`teach_values`、`shenxing_combo`、`macro_evidence`），2 个有默认值但被上游分支遮蔽（`macro_blend` 被 `macro_evidence` 遮蔽；`value_prior` 被 `macro_pimc` 遮蔽，fast 档由 `FAST_OFF` 关闭），1 个仅计数（`kill_search_admit`），其余 29 个为默认关闭/未生效候选。

## 一、清查分类

### 1. fast 档可实际生效的规则 / 信念 / 留牌开关（14 个，本轮全部打开实测）

`value_prior`、`belief_calibrate`、`belief_ml_calib`、`belief_peach_guard`、`suit_density_judge`、`dodge_hold_face`、`evidence_decay`、`keep_aggro`、`keep_ctx_play`、`pay_intent`、`junk_line_70`、`focus_finish_first`、`peach_keep_team`、`negate_posterior`。

### 2. 只在搜索 / 推演 / 叶评估路径生效的开关（15 个，fast 规则电脑测不到）

`play_rollout`、`play_rollout_deep`、`peach_rollout`、`macro_pimc_deep`、`macro_sequential`、`kill_expectimax`、`opponent_expectimax`、`ismcts_root`、`leaf_features`、`leaf_value_model`、`value_guard`、`belief_respond`、`macro_paired`、`respond_blend`、`teacher_vision`。

这些开关历史 A/B 均已判无收益或样本不足，保持默认关：

| 开关 | 历史证据 |
|---|---|
| `macro_paired` | 26 种子 / 52 局 51.9%，p=1.000，改写 0.5% |
| `leaf_value_model` | 两批合并 72 局处理组 44.4%（26 种子批 46.2%） |
| `leaf_features + opponent_expectimax` | 10 种子 / 20 局改写 0/496、分叉 0/10 |
| `value_guard` | 完整档 111 局 51.35%，p=0.78 |
| `respond_blend` | 两口径各 100 种子 / 200 局：48.0%（p=0.62）、49.5%（p=1.00） |
| `belief_respond` | P4d 观测 7/20 局分叉，面过大，未做默认接入 |
| `teacher_vision` | 200 局 51.5%，p=0.57；老师首选与规则首选 915/918 一致 |
| `play_rollout` | 早期 800 局 50.1%、4 步加深 800 局 50.2%，无增益 |
| `macro_sequential` | 4 局 50%，目标是省节点预算而非提胜率 |

### 3. 已被删除、无法仅靠开关打开的历史策略

2026-12-08 审计时作为空开关删除：`steal_slot_by_value`、`hand_pressure_slack`、`belief_determinize`、`known_top_determinize`、`rejection_determinize`、`opponent_worst`、`opponent_conservative`、`damage_appetite`、`aoe_team_value`、`huanggai_kurou_safety`、`huanggai_kurou_more`、`value_net`。其中可查到的对局结论：

- `hand_pressure_slack`：成对 400 局无收益后删除；
- `aoe_team_value`：600 局 51.1%（p=0.595）；
- `damage_appetite`：600 局 51.8%（p=0.369）；合并 2400 局 49.1%（p=0.391）；
- 黄盖苦肉阈值调整：2000 局 50.8%（p=0.474）、1600 局 49.1%（p=0.453），保持关闭。

## 二、对弈工具调整

`client/checks/opponent/_duel.ts` 增加两个环境变量（默认行为不变）：

- `SGS_DUEL_EXPERIMENTS=rule-all` 或逗号分隔实验名：只在当前侧打开对应实验，冻结快照 `v0-2026-12-15` 始终 `FAST_OFF`；
- `SGS_DUEL_AB=1`：同引擎成对 A/B，冻结位改当对照侧、另一侧为处理侧，每个种子两盘交替处理侧座位；逐局累计 `exp:*` 命中数写入 `summary.experimentHits`。

## 三、实测结果

### A. 同引擎成对 A/B（fast 档，种子 8000–8049，50 种子 = 100 局，处理侧换座位）

基线（不打开任何实验）为严格 50 胜 50 负；下表列出每个开关单独打开的结果，`changedLegs` 为相对基线的走向改变局数（同一批种子）：

| 开关 | 胜率 | 胜/负 | 改变局数 | 翻转净胜 | 命中 |
|---|---:|---:|---:|---:|---:|
| `value_prior` | 53.0% | 53/47 | 21 | +3 | 538 |
| `belief_calibrate` | 51.0% | 51/49 | 3 | +1 | 25,210 |
| `belief_ml_calib` | 50.0% | 50/50 | 2 | 0 | 4,009 |
| `belief_peach_guard` | 50.0% | 50/50 | 0 | 0 | 27 |
| `suit_density_judge` | 50.0% | 50/50 | 0 | 0 | 179 |
| `dodge_hold_face` | 50.0% | 50/50 | 0 | 0 | 0 |
| `evidence_decay` | 50.0% | 50/50 | 0 | 0 | 52,904 |
| `keep_aggro` | 48.0% | 48/52 | 2 | −2 | 68 |
| `keep_ctx_play` | 50.0% | 50/50 | 0 | 0 | 701 |
| `pay_intent` | 50.0% | 50/50 | 0 | 0 | 0 |
| `junk_line_70` | 49.0% | 49/51 | 1 | −1 | 45 |
| `focus_finish_first` | 50.0% | 50/50 | 0 | 0 | 525 |
| `peach_keep_team` | 51.0% | 51/49 | 1 | +1 | 0（未计数） |
| `negate_posterior` | 44.0% | 44/56 | 10 | −6 | 0（未计数） |
| **`rule-all` 全部打开** | **47.0%** | **47/53** | **23** | **−3** | 见下 |

`rule-all` 命中分布：`keep_duplicate_decay` 12,631、`belief_calibrate` 44,336、`belief_ml_calib` 11,690、`value_prior` 535、`evidence_decay` 80,380、`keep_ctx_play` 715、`focus_finish_first` 632、`keep_aggro` 78、`suit_density_judge` 195、`belief_peach_guard` 30、`dodge_hold_face` 6、`junk_line_70` 62、`keep_skill_model` 2,224、`gift_need_model` 91；`pay_intent`、`peach_keep_team`、`negate_posterior` 未调用 `noteExperiment` 或未触发。

其中只有 `value_prior` 的首批 53% 值得扩样，扩到 200 种子（种子 9000–9199，400 局，同引擎换座位）后回落到 **200 胜 / 197 负 / 3 平 = 50.4%**（已决 397 局，平均 267 步，0 失败，命中 4,254），与 50% 无差异。单个开关其余变化均落在 100 局噪声内（多数仅改变 0–3 局；`negate_posterior` 44% 点估计偏负，但 p≈0.23，不构成定论，因此仍不转正）。

### B. 冻结旧规则电脑对弈（`v0-2026-12-15`，种子 7000–7029，30 种子 = 60 局，fast）

| 当前侧配置 | 当前胜 | 冻结胜 | 平 | 当前胜率（已决） | 平均步数 |
|---|---:|---:|---:|---:|---:|
| 默认 | 30 | 24 | 6 | 55.6% | 649 |
| `rule-all` 全开 | 30 | 25 | 5 | 54.5% | 566 |

逐腿配对：默认赢 → 全开输 7 局，默认输 → 全开赢 7 局，两版同胜 23 局、同负 17 局，净变化 0。

## 四、结论

1. 当前默认版已比 2026-12-15 冻结旧规则电脑强约 5.6pp；把 14 个 fast 档可生效的默认关开关全部打开后，对旧规则电脑和对当前默认版均无净胜率提升（47.0% / 54.5%，配对净变化分别为 −3 腿与 0 腿）。
2. 大多数未采纳开关在 100 局内改变不了任何一局走向，或只改变 1–3 局；命中数高不等于决策落点有效（`belief_calibrate` 命中 2.5 万次仅改 3 局，`focus_finish_first` 命中 525 次改 0 局，`evidence_decay` 命中 5.3 万次改 0 局）。
3. 唯一值得扩样的 `value_prior` 在 200 种子 / 400 局回到 50.4%，证实首批 53% 是 100 局噪声；没有证据支持「个别小改进被宏观噪声淹没、合起来本应有效」的假设。
4. 搜索 / 推演 / 叶评估类 15 个开关在 fast 档不会执行，本轮未混入；它们此前的完整搜索 A/B 也全部未转正，仍保持默认关。已删除的历史策略无法在本轮重新打开验证，历史结论同样均为无显著收益。
5. 后续若继续提升 AI，应把预算放在能改变大量决策并产生可测胜率差的方向（例如重做评估信号或搜索结构），而不是继续累积默认关闭的微开关。

## 复现命令（`client/` 目录）

```powershell
# 冻结旧规则电脑 baseline / rule-all（30 种子 = 60 局）
$env:SGS_DUEL_SEEDS='30'; $env:SGS_DUEL_SEED='7000'; $env:SGS_DUEL_AB=''
$env:SGS_DUEL_EXPERIMENTS=''; node scripts/run-engine-checks.mjs checks/opponent/_duel.ts
$env:SGS_DUEL_EXPERIMENTS='rule-all'; node scripts/run-engine-checks.mjs checks/opponent/_duel.ts

# 同引擎成对 A/B（50 种子基线 / 单开关；200 种子 value_prior）
$env:SGS_DUEL_AB='1'; $env:SGS_DUEL_SEEDS='50'; $env:SGS_DUEL_SEED='8000'
$env:SGS_DUEL_EXPERIMENTS='value_prior'; node scripts/run-engine-checks.mjs checks/opponent/_duel.ts
$env:SGS_DUEL_EXPERIMENTS='rule-all'; node scripts/run-engine-checks.mjs checks/opponent/_duel.ts
$env:SGS_DUEL_SEEDS='200'; $env:SGS_DUEL_SEED='9000'; $env:SGS_DUEL_EXPERIMENTS='value_prior'
node scripts/run-engine-checks.mjs checks/opponent/_duel.ts
```

产物在 `client/.batch/duel-unadopted-*.json`、`client/.batch/duel-ab-*-50.json`、`client/.batch/duel-ab-value_prior-200.json`。

## 相关文档

- AI 强度路线图与 §9 实验记录：[ai-strength-roadmap.md](../../design/ai-strength-roadmap.md)
- 既有实验流水：[2026-12-16-ai-strength-experiments.md](./2026-12-16-ai-strength-experiments.md)
- 冻结旧版本陪练：[2026-12-15-ai-load-rejected-and-frozen-opponent.md](./2026-12-15-ai-load-rejected-and-frozen-opponent.md)
