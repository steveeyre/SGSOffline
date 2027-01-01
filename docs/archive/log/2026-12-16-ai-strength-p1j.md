# AI 强度 P1j：整局胜负标签扫描「实选 vs 最高分替代候选」

日期：2026-12-16
范围：按 P1i 建议扩大整局胜负标签的决策覆盖面；不采信深推教师，不改生产 AI。

## 探针设计

新增只读探针 `client/checks/engine/_tactical-p1j.ts`：

- 从 P1f 数据集取前 12 个不重复对局，按 four 类建局轮流取样：统率、欢乐、斗地主地主、斗地主农民；
- 每局两遍回放：第一遍只记录目标决策；第二遍仅在目标局面快照签名处克隆状态，避免每步克隆整局状态；
- 目标决策：规则实选动作 + 另一条最高分且 key 不同的可执行替代候选；每局均匀取样 2 个点，覆盖前中后段；
- 同一批 6 个定牌世界里分别执行实选/替代并续跑到局终，按配对胜负差判断，统计类别对。

过滤规则：`onSnapshot` 是「本步开始前」的快照；若实选/替代的实体牌不在该快照手牌里（如摸牌阶段后才打出），无法在该快照上重放，直接跳过该点，不掺入未知世界。

命令（`client/` 下）：

```powershell
node scripts/run-engine-checks.mjs checks/engine/_tactical-p1j.ts \
  --data=../docs/reports/tactical-p1f-dataset.json \
  --out=../docs/reports/tactical-p1j-top2-whole-game.json \
  --worlds=6 --max-games=12 --max-points=2
```

## 结果

报告：`docs/reports/tactical-p1j-top2-whole-game.json`（24 点 × 6 世界，总耗时 177 秒，跳过 0 点）。

- 实选更好：**6**
- 替代更好：**9**
- 打平（两臂同胜同负）：**9**
- 判定：`MIXED/NON_CONSISTENT`

非平局点里多数只有 ±1/6 世界差（0.167），属于噪声量级；只有以下 4 个点差值较大：

| 决策点 | 实选 | 替代 | 实选/替代胜场（6 世界） | 配对差 |
| --- | --- | --- | --- | ---: |
| `p1b-pair:9401:104` | `equip_weapon` | `skill:rende` | 1 vs 4 | +0.500 |
| `p1a-classic:9000:90` | `lukang_shan_zhuwei` | `lukang_shan_kuangjian` | 0 vs 2 | +0.333 |
| `p1b-ddz-landlord:9501:13` | `skill:doudizhu_qiangyi` | `equip_weapon` | 4 vs 6 | +0.333 |
| `p1b-ddz-farmers:9502:7` | `dismantle` | `skill:doudizhu_qiangyi` | 4 vs 6 | +0.333 |

各类别对没有形成稳定重复的规律。

## 唯一值得继续跟的集中信号：强易（`doudizhu_qiangyi`）

在 5 个涉及强易的非平局/平局点中：

- 替代为强易且强易更好 **3 个**（`ddz-landlord:9500:31`、`ddz-farmers:9501:10`、`ddz-farmers:9502:7`），都只赢 1–2 个世界（配对差 +0.167/+0.167/+0.333）；
- 另有 `ddz-farmers:9502:60` 打平；
- 1 个实选强易但不如装备武器的点（`ddz-landlord:9501:13`，−0.333）。

也就是强易在不同对局里方向并不一致，但「农民侧未优先用强易」的 3 个点方向相同，全部来自不同种子（9501/9502 农民）。当前 6 世界下证据不足，**不能直接改 AI 评分**；下一步若继续，应专门扩大强易相关决策点的世界数（例如 12 世界）与种子数做复验，不要凭这 3 个 ±0.33 的点直接接入规则。

## 结论

P1j 的整局标签扫描给出了若干候选线索，但没有达到可改生产 AI 的阈值；本批未修改任何生产代码，也未覆盖旧数据集。`tsc` 复查通过。