# AI 强度 P2b：整局配对动作偏好模型（换范式后的第一轮）

日期：2026-12-16
状态：P2b 已按新范式完成数据集与留出验收；门禁未过，未改生产 AI。

## 做了什么

按 P2a 的建议，不再重拟合 34 维状态价值权重，而是直接以「整局配对胜负」为标签训练动作偏好模型：

- 生成脚本：`client/checks/engine/_tactical-p2b.ts`（只读探针，扩展自 P1j 的实选 vs 最高分替代扫描）。
- 数据规模：P1f 的 56 个不重复对局，每局最多 2 个目标点，每点 4 个定牌世界，两个候选分别续跑到终局。
- 特征（30 维，全部来自出牌前公开信息 + 候选动作本身）：与 P1d 同口径的 25 维一步动作特征 + 5 维规则分特征（score/final/gain/risk/strategic）。
- 标签：`pairedDelta = 替代胜率 − 实选胜率`（整局胜负，不是教师首选）。
- 验收脚本：`client/checks/engine/_tactical-p2b-eval.ts`，候选特征差 `φ(alt) − φ(chosen)`，岭回归 λ=1.0，按整局分组 5 折留出。

## 验收结果

数据集：109 个可评估点（56 局），其中整局非平局 26 个：alt 更好 10、实选更好 16、打平 83，另跳过 2 个。

| 指标 | 结果 | 门禁 | 是否通过 |
|---|---:|---:|---|
| 支持度（非平局 / alt 更好） | 26 / 10 | ≥20 / ≥5 | 是 |
| 非平局方向准确率 | **53.8%**（基线永远选实选 61.5%） | ≥70% 且高于基线 | 否 |
| 预测翻转（z>0） | 8 次：正确 3、误翻 5 | — | — |
| 翻转精度 | **37.5%** | ≥60% 且翻转≥3 | 否 |
| 翻转召回 | 30.0%（3/10） | ≥30% | 是 |
| 与规则实选一致率 | **67.0%** | ≥80% | 否 |
| 打平点误翻 | 28/83 | 仅观察 | — |

判定：`REJECT_NO_GENERALIZING_PREFERENCE`。方向准确率低于「永远选实选」，翻转精度 37.5%（8 次翻转错 5 次），在 83 个整局打平点上却误翻 28 个；没有任何理由接入决策层，更不应上竞技场。λ 敏感性（0.1/1/10）已写入报告 `lambdaGrid`。

## 产物

- 脚本：`client/checks/engine/_tactical-p2b.ts`、`client/checks/engine/_tactical-p2b-eval.ts`
- 数据集：`docs/reports/tactical-p2b-preference-dataset.json`
- 离线验收报告：`docs/reports/tactical-p2b-offline-check.json`
- 运行日志：`docs/log/2026-12-16-ai-strength-p2b-gen.log`、`docs/log/2026-12-16-ai-strength-p2b-eval.log`

## 备注与后续

- P2a（状态价值层无决策信号）+ P2b（整局配对动作偏好模型未过门禁）已把 P2「评估层」的两条路线都验证到负结果；生产 AI 仍只保留 P0 的 `cycleFirst` 与 `weaponUnlocksLethal` 距离排序改动。
- 小样本限制：非平局只有 26 个点，任何轻微改进都不足以下结论；若继续评估层，需要把整局配对数据扩到数百个非平局点再谈模型容量，否则只是换一种过拟合方式。
- 类型检查：`_tactical-p2b*` 无 TS 错误；工作区并行文件 `client/checks/engine/_checks-spec-optional-5.ts` 存在既有 `TS7006`（非本批文件，未改动）。