# AI 强度 P1f：扩样复验窄口径规则

日期：2026-12-16
范围：沿用乱斗池四建局（统率、欢乐、斗地主地主/农民），新增 20 局，合并 P1d 样本共 61 局。
原则：只读回放与离线评估，不修改任何生产出牌策略。

## 目标

P1e 中唯一无误伤的候选规则 `barbarians_over_slash_by_gain` 只来自 2 个整局、3 条修复。本批用新种子独立扩样，预先冻结规则定义，并分别报告旧样本与新增整局上的表现，检验它能否复现。

## 新增样本

深推审计：16 世界 / 24 步，`--rank-sample=6`，不跑浅层。

| 建局 | 种子 | 深推审计 / 翻盘 | 捕获（misplay / agree / inconclusive） |
| --- | --- | --- | --- |
| 统率 | 9900–9904 | 42 / 8 | 42（8 / 19 / 15） |
| 欢乐 | 9910–9914 | 32 / 5 | 32（5 / 12 / 15） |
| 斗地主地主 | 9920–9924 | 28 / 0 | 28（0 / 9 / 19） |
| 斗地主农民 | 9930–9934 | 20 / 0 | 20（0 / 10 / 10） |

新增 20 局、122 决策点；合并 P1d 后数据集为 **61 局、470 决策点、1354 候选**：39 misplay、211 agree、220 inconclusive，决定性样本 **250 条**。新样本与深推报告对齐 `mismatches=0`、`missing=0`。

产物：

- 构建脚本：`client/checks/engine/_tactical-p1f.ts`（`npm run probe:tactical:p1f --workspace=client -- --base=../docs/reports/tactical-p1d-dataset.json --out=../docs/reports/tactical-p1f-dataset.json`）
- 合并数据集：`docs/reports/tactical-p1f-dataset.json`
- 评估脚本沿用 `_tactical-p1e.ts`（已加新/旧样本分组统计）
- 报告：`docs/reports/tactical-p1f-narrow-rules.json`

## 复验结果

基线（全 250 条决定性样本）：规则实选 211/250 = 84.4%。新增整局单独基线：50/63 = 79.4%。

| 规则 | 全量触发 | 全量修复/误伤 | 全量净变化 | 全量准确率变化 | 新增整局触发 | 新增整局修复/误伤 |
| --- | --- | --- | --- | --- | --- | --- |
| `barbarians_over_slash_by_gain` | 5（3 错手 / 0 agree / 2 不确定） | 3 / 0 | +3 | +1.20pp | 1（1 不确定） | 0 / 0 |
| `aoe_over_slash_by_gain` | 9 | 3 / 2 | +1 | +0.40pp | 1（1 不确定） | 0 / 0 |
| `aoe_over_slash_by_targets` | 6 | 1 / 2 | −1 | −0.40pp | 1（1 不确定） | 0 / 0 |
| `equip_over_slash_by_gain` | 5 | 2 / 2 | 0 | 0.00pp | 2 | 1 / 0 |
| `nonkill_slash_to_pass`（负对照） | 119 | 5 / 54 | −49 | −19.60pp | 30 | 2 / 13 |

`barbarians_over_slash_by_gain` 在新增 20 局中只触发 1 次：`p1f-pair:9914:50`（实选 `slash`，`barbarians` 的 `gain` 5 > 3）。该点标签为 inconclusive；深推首选 `barbarians`，均值比 `slash` 高 21.4，但未达到 misplay 门槛（需胜率 ≥0.7 且有效世界 ≥6），因此不计为已确认修复。新增整局确认修复数为 0，规则未能在新样本上复现出决定性收益。

唯一新增的确认收益来自放宽规则 `equip_over_slash_by_gain`（新增整局 1 修 0 伤，`p1d` 上 1 修 2 伤），全量净变化为 0，同样不通过门槛。

## 结论：NOT_REPLICATED_IN_NEW_COHORT

- `barbarians_over_slash_by_gain` 在旧样本 3 修 0 伤，但新增 20 局没有新增确认修复，只出现 1 个方向一致但未达显著性门槛的 inconclusive 触发；总体仍只有 3 条修复、+1.20pp，低于 +3pp，跨局支持仍停留在 2 个整局（`p1b-pair:9403`、`p1d-classic:9600`）。
- 其余规则在新增样本上没有形成反转；负对照在新增整局上误伤 13 条 agree，再次确认“不可击杀就 PASS”不成立。
- 因此该规则继续搁置，不接入默认 AI；新增样本也不足以支持把 `slash → barbarians` 上线，只保留了“方向可能正确、需要更多样本或更精确触发条件”的线索。

## 校验与边界

- 首轮 P1f 数据集构建 `mismatches=0`、`missing=0`，写盘 SHA-256 `E601E462E8AAF14097EAA9A87A34B03BC3ADFBDBADF0AB70D44536FE3F32D628`；评估报告重复运行一致：`9EDDF512DB4F7750409A1873BC9C019915E65442888F6F681E0DF26CF5B7E72D`。
- 回到工作目录复跑构建时，工作区出现并行改动（`client/src/engine/game-actions/zhoufei-kongsheng.ts`、`pending-context.ts` 等未提交变更），导致规则层回放与早先深推报告出现 5 处 trace 差异；本批报告基于改动前生成且已对齐的深推报告，未重新生成深推标签。
- `tsc -b client/tsconfig.json shared/tsconfig.json` 在 P1f 末因上述并行改动的 9 个 `PendingContext` 字段/函数错误失败（`kongshengHolderIndex`、`kongshengResume`、`kongshengCardId`、`maybeAskZhoufeiKongshengEnd`），均不在 P1f 新增脚本内；未处理这些非本批改动。
- 未改动任何生产 AI 代码。

## 补充：编译修复（用户确认后执行）

- 复查时 `PendingContext` 的 `kongshengHolderIndex` / `kongshengResume` / `kongshengCardId` 与 `maybeAskZhoufeiKongshengEnd` 相关错误已随工作区并行改动消失；剩余的 7 个 `tsc` 错误在测试脚本 `client/checks/engine/_checks-zero-assert.ts`：`zf.generalPile` / `cc.generalPile` 为可选字段，直接 `.some()` / `.map()` 被严格空值检查拒绝。
- 对该测试的 7 处访问改为 `(generalPile ?? [])`，不改变运行语义，也不触碰生产代码。
- 验证：`npx tsc -b client/tsconfig.json shared/tsconfig.json` exit 0；`node scripts/run-engine-checks.mjs checks/engine/_checks-zero-assert.ts` 全部通过（含箜声①～⑤）。