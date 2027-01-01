# 移植 noname-ai「判定概率读未知牌池花色密度」到延时锦囊（suit_density_judge）

日期：2026-12-30
状态：已移植，开关 `suit_density_judge` 默认关；A/B（400 种子，fast 档）读不出差异（见下），不转正。

## 来源与取舍

noname-ai（无名杀扩展，AI 打分 + 纯 JS 小网络自训练，GPL-3.0）通读后的结论：打分内核整体浅于本仓库
（无搜索/无定牌，信念是 `1-(1-p)^n` 的独立近似，UCB1、20 局 A/B 晋升、按 3 局胜率改权重等调参没有随机化与显著性），
**不照搬**。逐项过下来只有一条「本仓库还拿常数顶着、它能拿实际牌池算」的规则值得移植：

- noname-ai `score/deckPredict.js`：延时锦囊解除率、八卦阵生效概率都按**未知牌堆的剩余花色密度**算
  （`suitRemaining(suit) / totalRemaining()`，配合 `deckMemory` 记的整副牌计数），而不是取 1/4、1/2。
- 本仓库 `ai-forecast.delayedSuccessChance` 此前对乐不思蜀、兵粮寸断一律用「四色均分、基础解除率 1/4」，
  改判将每张手牌按 `0.75^n` 算摸不到解除花色；且乐（判♥）与兵（判♣）**不区分花色**。
- 本仓库 `ai-memory.poolView` 已经按同一思路维护了黑牌剩余（`blackLeft` / `blackRatio`），但没有花色维。

评估过、**不移植**的其他项：

| noname-ai 模块 | 不采纳的原因 |
|---|---|
| `weights.js` / `features.js` / `localTrainer.js` | 130→128→64→6 的纯 JS MLP + AdamW；本仓库没有神经网络这一层，价值先验是线性权重（`ai-value.ts`），老师/学生口径更强 |
| `handInference.js` | `1-(1-p)^n` 独立近似，弱于本仓库 Fisher 非中心超几何 + 出牌倾向 + 过牌证据的联合估计 |
| `bandit.js`（UCB1 逐决策点 trust） | 整局 reward 噪声大，UCB1 没做基线校正；本仓库实验转正走 `check:swing` / 200 局 A/B |
| `modelState.js` / `modelHotSwap.js` | 20 局 A/B + 5% 晋升的运行时热替换；本仓库无运行时模型，实验走 `ExperimentName` + 证据账本 |
| `championStrategy.js` / `softMetrics.js` | 逐动作历史均值 + gap 限制 / 误差×lr 微调软指标，统计上弱于本仓库示教补分（贝叶斯收缩 + 复合门槛）与 `general-tables.ts` |
| `multiProfile.js` / `evolution.js` / `sharedKnowledge.js` | 多档案、遗传进化、跨局局面指纹共享会破坏自弈的确定性与 `hashAgg` 可复现性 |
| `deckPredict` 的 `cardRarity` / `equipScarcity` | 把「牌堆里同类牌剩多少」折进手里这张牌的保留价值，口径重复；本仓库留牌/资源口径已用 `poolView.left/rate` |

## 改动

- `client/src/engine/deck-meta.ts`：新增 `DECK_SUIT_RATIO = 1/4`（160 张各 40、172 张各 43，`_deck-check.ts` 守护）。
- `client/src/engine/ai-config.ts`：登记 `deck.suit_ratio`。
- `client/src/engine/ai-memory.ts`：`PoolView` 增加 `suitLeft(suit)` / `suitRate(suit)`——`round(牌堆大小 × DECK_SUIT_RATIO) − 已公开的同花色牌 − 扣置牌 × DECK_SUIT_RATIO`，
  再除以未知牌池张数（与 `blackLeft` 同一套折法，不依赖 `deckMeta` 扩字段）。
- `client/src/engine/ai-forecast.ts`：`delayedSuccessChance(state, target, { kind, playerId })`
  - `kind`：`'overindulgence'`（看♥，缺省）/ `'supply_shortage'`（看♣）；
  - `playerId` + 开关打开：`escapeRate = clamp(poolView(state, playerId).suitRate(解除花色), 0.05, 0.95)`，改判将的未命中率同步改成 `(1 − escapeRate)^手牌数`；
  - 开关关闭或不给 `playerId`：与原口径逐位一致（`0.25` / `0.75^n`）。
- `client/src/engine/ai-variant.ts`：`ExperimentName` 增加 `'suit_density_judge'`。
- `client/src/engine/local-ai-play-candidates.ts`：乐、兵两处报价调用改为传 `{ kind, playerId }`。
- `client/checks/engine/_checks-ai.ts`：新增 8 条 `[判定概率按未知牌池花色密度……]` 断言
  （`suitRate` 锚点、已见 26 张♥后♥密度 < ♣、四色之和≈未知牌池、开关默认关闭/打开两种口径、乐看♥兵看♣、鬼才改判随♥密度走、旧调用不受开关影响）。
- `client/checks/repo/_deck-check.ts`：新增 2 条 `四花色各占 1/4（DECK_SUIT_RATIO）` 基线断言。

## 验证

- `node scripts/run-checks.mjs _checks-ai _deck-check _ai-experiments-check _doc-links-check`：35/35 全过（含 8 条新断言与 `deck.suit_ratio` 配置登记检查）。
- `node scripts/run-engine-checks.mjs checks/engine/_selfplay.ts 20 --fast`：20 局 0 失败、`hashAgg=08c6f6e64ae38e8b`（与移植前一致，开关默认关、默认口径逐位不变）。

## A/B 结果（2026-12-31）

- 命令：`node scripts/run-engine-checks.mjs checks/engine/_arena-parallel.ts --games=400 --start-seed=5000 --jobs=8 --patch=.batch/suit-density-judge-patch.json --out=.batch/arena-sdj --label=suit-density-judge --record=.batch/arena-history.jsonl`
  （fast 档，8 片并行，总耗时 907.8s；合并结果 `.batch/arena-sdj/swing.json`）。
- 结果：补丁 396 胜 396 负 0 平，胜率 50.0%（配对 95%CI 45.1%–54.9%），z=0.00，p=1.000，Elo +0（−34～+34），
  分叉率 0/400（400 个种子里没有一局因本开关翻盘）。
- 命中：`exp:suit_density_judge` = 1296 次（开关确实在核里生效）；其余命中来自工作区既有实验
  （`keep_duplicate_decay` 272391、`keep_skill_model` 73774、`gift_need_model` 456）。
- 判定：`无法判定（有对局未正常结束）` —— 种子 5036、5089、5372、5380 的两臂都打满 60000 步（`ok:false`，如 5089 的
  `keep_duplicate_decay` 命中 59941 次、5380 两臂 `keep_duplicate_decay`/`keep_skill_model` 各约 30000 次），
  是工作区既有的死循环种子，两臂同样出现，非本开关导致（`_audit.ts` 的 `failures>0` 一律判「无法判定」）。
  剔除后 396 个有效种子全部一胜一负（396 整对平，0 整对赢 0 整对输）。
- 结论：命中 1296 次但 0 分叉、净胜 0，本样本下测不出收益；开关保持默认关，不转正。

## 后续

- 同一份 `suitRate` 还能接八卦阵的判定概率（`ai-forecast.predictSlash` / `aoeAnswerChance` 目前写死 0.5，即红牌密度
  `suitRate(♥) + suitRate(♦)`）；等这条 A/B 出结论再推广，八卦阵这两处要改签名把 `state` 传进来，所以不在本批。
