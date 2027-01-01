# AI 强度 P1i：整局胜负标签复核「可击杀 vs 装备」

日期：2026-12-16
范围：按 P1h 建议更换标签来源，先不采信深推教师，改为直接比较同一采样世界下的整局胜负；不改任何生产 AI。

## 为什么要换口径

P1h 发现 P1f 的 39 条错手中有 12 条教师首选装备牌，其中 3 条还是规则已公开估算可击杀（`kill_est=1`）的局面。用这些代理标签继续挖规则不可靠。

另外，回放 P1f 旧步号时确认了工作区代码已漂移：`p1b-classic:9303:123` 等旧决策步在当前回放里已不是出牌决策（当前第 123 步附近是 `supply_shortage` / `equip_armor`），因此不再使用旧步号，也不覆盖 P1f 数据集。

## P1i 探针

新增只读探针 `client/checks/engine/_tactical-p1i.ts`：

- 从 P1f 数据集读取前 20 个不重复对局的建局规格（覆盖统率、欢乐、斗地主地主/农民，乱斗池 `brawl`）；
- 用 `--fast` 同一规则档回放当前代码，只克隆「敌方存在 1 血目标 + 手牌有伤害牌和装备牌」的少量快照；
- 捕获「规则实选为可击杀动作，同时存在装备候选」的决策点；
- 每个点在同一批 4 个定牌世界里，分别执行实选动作与装备候选动作，然后 `runSelfPlayLoop` 续跑到局终，按配对胜负差判断哪个更好。

命令（`client/` 下）：

```powershell
node scripts/run-engine-checks.mjs checks/engine/_tactical-p1i.ts \
  --data=../docs/reports/tactical-p1f-dataset.json \
  --out=../docs/reports/tactical-p1i-whole-game-check.json \
  --worlds=4 --max-games=20 --max-points=6
```

## 结果

报告：`docs/reports/tactical-p1i-whole-game-check.json`（4 世界/点，耗时 63 秒）。

| 项目 | 数值 |
| --- | ---: |
| 捕获决策点 | 23 |
| 整局胜率打平（两臂同为胜或同为负） | 17 |
| 实选「击杀/伤害动作」更好 | 4 |
| 装备候选更好 | 2 |
| 判定 | `MIXED` |

6 个非平局点的分布高度集中：

- 实选更好 4 个：`p1a-classic:9000:224`、`p1b-pair:9402:161`、`p1b-pair:9402:167`、`p1b-ddz-landlord:9504:9`；
- 装备更好 2 个：`p1b-pair:9401:97`、`p1b-pair:9401:129`，**都来自同一局 9401**；
- 其余 17 个点两臂胜负相同，说明在 4 个定牌世界下「先杀 vs 先装备」多数时候不改整局结果。

## 结论

`TEACHER_EQUIP_RULE_NOT_SUPPORTED_BY_WHOLE_GAME`：整局胜负标签没有支持「教师偏好装备」的普遍结论；非平局里反而是实选的可击杀动作 4:2 占优，且仅有的 2 个装备优势点集中在同一局。按现有证据，**不应把任何装备优先规则接入默认 AI**。

整局 rollout 标签这条链路本身跑通且成本可控（23 点 × 4 世界 × 2 臂约 1 分钟），可以作为后续离线评估的新标签源；但当前每点 4 世界平局较多，若继续找可泛化的错手，需要把目标点扩到更多决策类别并把世界数提高，而不是回到旧深推标签。

本批未修改生产 AI，`docs/reports/tactical-p1f-dataset.json` 未被改写。