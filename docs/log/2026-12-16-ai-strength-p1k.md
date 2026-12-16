# AI 强度 P1k：扩大样本复验【强易】线索

日期：2026-12-16
范围：只验证 P1j 里唯一集中的线索——斗地主技能【强易】是否被低估；不改生产 AI。

## 做法

扩展 `client/checks/engine/_tactical-p1j.ts` 支持 `--focus=<key>` / `--mode=ddz`：

- `--mode=ddz` 只从 P1f 数据集的斗地主对局中取样，地主/农民轮流；
- `--focus=skill:doudizhu_qiangyi` 只在「实选或候选包含强易」的决策点取样：实选不是强易时，替代固定为强易候选；实选是强易时，替代取最高分其他候选；
- 12 个不重复斗地主对局（前 6 个地主 + 6 个农民：9500–9504、9800 两侧），每局均匀取 1 个强易相关点；
- 每个点 8 个定牌世界续跑到局终，按配对胜负差比较。

命令（`client/` 下）：

```powershell
node scripts/run-engine-checks.mjs checks/engine/_tactical-p1j.ts \
  --data=../docs/reports/tactical-p1f-dataset.json \
  --out=../docs/reports/tactical-p1k-qiangyi-whole-game.json \
  --worlds=8 --max-games=12 --max-points=1 \
  --focus=skill:doudizhu_qiangyi --mode=ddz
```

## 结果

报告：`docs/reports/tactical-p1k-qiangyi-whole-game.json`（12 点 × 8 世界，耗时 386 秒，跳过 0 点）。

- 实选更好：**4**
- 替代（强易）更好：**1**（`p1b-ddz-landlord:9502:5`，实选 slash 1/8 vs 强易 2/8，差 +0.125）
- 打平：**7**
- 配对差合计：**−0.375（偏向实选）**
- 判定：`MIXED/NON_CONSISTENT`，方向与 P1j 的“强易略好”相反

几个较大的非平局点反而显示实选更好：

- `p1b-ddz-farmers:9503:115`：实选 `overindulgence` 7/8 vs 强易 3/8（差 −0.500）；
- `p1b-ddz-farmers:9502:5`：实选 `slash` 2/8 vs 强易 0/8（差 −0.250）；
- `p1b-ddz-farmers:9500:27`、`p1b-ddz-landlord:9503:6` 也都是实选略好。

## 结论

`QIANGYI_UNDERUSE_NOT_REPLICATED`：P1j 在 2 个种子、6 世界上看到的“农民侧强易略好”没有在新种子/更多世界上复现，反而实选 4:1 占优。**维持现有强易评分，不接入任何改动**。

本批未修改生产 AI。之前一次 30 局 ×12 世界的大扫描因单点计算量过大被主动中止，未产出报告；最终采用上述 12 局 ×8 世界小批复验。

类型检查：P1j 探针自身类型错误已修正；`npx tsc -b client/tsconfig.json shared/tsconfig.json` 目前只剩并行工作区的 `client/checks/engine/_tmp-liuyao-dbg.ts(43,1)`（`TS2554`，不是本批文件），未改动该文件。