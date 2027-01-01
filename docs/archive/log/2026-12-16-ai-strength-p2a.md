# AI 强度 P2a：评估层现状核查与决策信号检验

日期：2026-12-16
状态：P2 评估层第一轮诊断完成；证据未过门禁，未改生产 AI。

## 结论

P2 继续走“重训/标定线性叶评估再接入默认”这条路的信号不足：

1. **重拟合不优**：60 局快速自对弈、按局切分 train 682 / holdout 566（共 1248 条样本），现权重 holdout log-loss **0.4701**、准确率 **0.7350**；同特征重拟合权重 log-loss **0.5474**、准确率 **0.6996**。重拟合比现值差 0.0773 log-loss、3.5pp 准确率，结论保持现值。
2. **决策层方向与整局胜负不对齐**：用 P1j 的“实选 vs 最高分替代”扫描（24 局、48 个目标点、每点 6 个定牌世界），同时计算每个动作执行前后的 `valueLogit + actionLogit` 价值增量差。删去 1 个无法重放的 skipped 点后：
   - 整局胜负非平局 **10** 个：价值排序与整局胜负同向 **5/10（50.0%）**；
   - 两者 Pearson 相关系数 **−0.056**；
   - 27 个整局打平的点上价值模型仍给出非零分叉（大多来自特征/行动带来的微小增量）；
   - 合计 47 个可评估点：替代更好 3、实选更好 7、打平 37。
   判定：`VALUE_NO_CONSISTENT_DECISION_SIGNAL`。
3. **当前默认链路**：`local-ai-play-tail.ts` 中 `macro_pimc` 在 983 行先占分支，`value_prior` 在 1231 行是 `else if`；默认完整档不走 `value_prior`。`ai-value.ts` 的 34 维权重后 22 维仍为 0，`ACTION_WEIGHTS` 仍全 0。这与路线图 F-375/F-377 的历史结论一致。

## 本轮产物

- 脚本：`client/checks/engine/_tactical-p2a.ts`（只读探针，复制扩展自 `_tactical-p1j.ts`）
- 报告：`docs/reports/tactical-p2a-value-probe.json`（schema `tactical-p2a-value-probe/v1`）
- 运行日志：`docs/log/2026-12-16-ai-strength-p2a-run.txt`
- 校准原始输出：`docs/log/2026-12-16-ai-strength-p2-calibrate.txt`

## 复现命令

```powershell
Set-Location C:\MyProjects\SGSOffline\client
node scripts/run-engine-checks.mjs checks/engine/_value-calibrate.ts --games 60 --fast
node scripts/run-engine-checks.mjs checks/engine/_tactical-p2a.ts `
  --data=../docs/reports/tactical-p1f-dataset.json `
  --out=../docs/reports/tactical-p2a-value-probe.json `
  --worlds=6 --max-games=24 --max-points=2
```

类型检查：`npx tsc -b client/tsconfig.json shared/tsconfig.json` 通过（exit 0）。

## 后续建议

线性叶评估这一支已再次被外部标签验证为“无稳定决策信号”；继续手工加特征或只做权重重拟合，历史与本轮证据都不支持改默认 AI。若继续 P2，下一步应换评估范式（例如直接学整局配对胜负的动作偏好模型，先过决策翻转准确率/与搜索选择一致性门禁，再谈胜率），而不是继续在同一组 34 维特征上调权重。