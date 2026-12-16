# AI 强度 P1e：窄口径触发规则离线评估

日期：2026-12-16
范围：沿用 P1d 真实自对局数据集（41 局、348 决策、187 条决定性样本）。
原则：只做离线评估，不修改任何生产出牌评分、搜索或默认 AI。

## 目标

P1d 的全量线性重排被否决：动作条件特征带来了一点教师信号，但误伤远大于纠错。P1e 改为只评估少量**可解释的窄触发规则**：规则实选命中特定动作条件时，替换为另一个候选，逐条统计修复错手、误伤已确认正确、跨局支持度。

事先冻结的晋级门槛：

- 纠正错手 ≥ 3 条；
- 误伤 agree（深推确认规则实选正确）== 0；
- 修复分布在 ≥ 3 个不同整局；
- 决定性样本整体准确率提升 ≥ +3pp（187 条上约需净增 6 条）。

达到门槛也只进入下一离线步骤，不自动接入默认 AI。

## 评估规则与结果

基线：规则实选 161/187 = 86.1%。

| 规则 | 触发（总 / 错手 / agree / 不确定） | 纠正错手 | 误伤 agree | 净变化 | 新准确率 | 修复分布整局数 | 剔除任一局后最少修复 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `barbarians_over_slash_by_gain` | 4 / 3 / 0 / 1 | 3 | 0 | +3 | 87.7%（+1.60pp） | 2 | 1 |
| `aoe_over_slash_by_gain` | 8 / 3 / 2 / 3 | 3 | 2 | +1 | 86.6%（+0.53pp） | 2 | 1 |
| `aoe_over_slash_by_targets` | 5 / 1 / 2 / 2 | 1 | 2 | −1 | 85.6%（−0.53pp） | 1 | 0 |
| `equip_over_slash_by_gain` | 3 / 1 / 2 / 0 | 1 | 2 | −1 | 85.6%（−0.53pp） | 1 | 0 |
| `nonkill_slash_to_pass`（负对照） | 89 / 11 / 41 / 37 | 3 | 41 | −38 | 65.8%（−20.32pp） | 3 | 2 |

规则定义：

- `barbarians_over_slash_by_gain`：规则实选为 `slash`，候选中有 `barbarians` 且其 `gain` 严格高于实选 `gain`，改选 `barbarians`。修复点：`p1b-pair:9403:134`、`p1b-pair:9403:377`、`p1d-classic:9600:443`。
- `aoe_over_slash_by_gain`：把上面范围放宽到 `barbarians/arrows`；多出的 `arrows` 触发带来 2 条误伤，净收益从 +3 掉到 +1。
- `aoe_over_slash_by_targets`：只看公开受影响敌人数更多，不看 `gain`；1 修 2 伤，为负收益。
- `equip_over_slash_by_gain`：把候选放宽到装备牌；1 修 2 伤，为负收益。
- `nonkill_slash_to_pass`：负对照，证明“不可击杀就 PASS”在真实局面里大量误伤（41 条 agree 被破坏）。

## 结论：HOLD_INSUFFICIENT_SUPPORT

`barbarians_over_slash_by_gain` 是唯一无误伤的规则，3 条修复全部命中，但未过门槛：

1. 修复只分布在 2 个整局（`p1b-pair:9403` 同局两步 + `p1d-classic:9600` 一步）；剔除 9403 后只剩 1 条修复，单局最高占 2/3，属于单局支撑。
2. 整体准确率仅 +1.60pp，低于 +3pp 门槛。
3. 唯一的 `inconclusive` 触发（`p1b-classic:9300:172`）在深推报告里首选为 `PASS`，且 `barbarians` 均值比 `slash` 低 23.1，提供了一条反向证据。

因此本批判定 **HOLD_INSUFFICIENT_SUPPORT**：不接入默认 AI，也不新增生产规则；若后续继续这条线，需要更多新种子样本验证 `slash → barbarians` 的稳定性，或把它并回更大的动作条件模型做正则化约束，而不是直接上线。

## 产物与验证

- 脚本：`client/checks/engine/_tactical-p1e.ts`（`npm run probe:tactical:p1e --workspace=client -- --data=... --out=...`）
- 报告：`docs/reports/tactical-p1e-narrow-rules.json`
- 重复运行结果一致：SHA-256 `F8012DE18C60EB1EF31B84CB6008D44D56D2C75FE69258C46F60F14C520DD6EF`
- `tsc -b client/tsconfig.json shared/tsconfig.json` exit 0
- 未改动任何生产 AI 代码。