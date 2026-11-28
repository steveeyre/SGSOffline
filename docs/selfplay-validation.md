# 自对弈验证

三层验证，从“行为有没有变”到“变好还是变坏”：

1. **固定种子回归**：同一批种子跑同一批局面，比较胜负、选将、首个出牌与失误分类。
2. **自对弈胜率**：按模式统计；斗地主必须分开统计地主胜率与农民胜率。
3. **失误分类**：只统计规则上明显错误的动作，用错误率下降衡量进展。

## 固定种子回归

```bash
cd client
node scripts/run-engine-checks.mjs checks/engine/_regression.ts            # 打印当前结果
node scripts/run-engine-checks.mjs checks/engine/_regression.ts --write    # 写入基线
node scripts/run-engine-checks.mjs checks/engine/_regression.ts --check    # 与基线对比
```

基线文件：`client/scripts/baselines/selfplay.json`。

当前覆盖：

| id | 模式 | 种子 | 关注点 |
| --- | --- | --- | --- |
| `3v3-warm` | 统率三军 | 1000 | 暖方先手、选将分支 |
| `3v3-cool` | 统率三军 | 1001 | 冷方先手、冷四连 |
| `pair-warm` | 欢乐成双 | 7000 | 暖方集火 |
| `pair-cool` | 欢乐成双 | 7001 | 冷方集火 |
| `ddz-landlord` | 斗地主 | 8000 | 地主首回合压制 |
| `ddz-farmers` | 斗地主 | 8000 | 农民协同 |

对比项：胜方、选将结果、首个出牌的 `key` 与目标、三类失误计数。`steps` 不参与对比，避免长局波动误报。

更新基线的时机：

- 有意改变 AI 目标或选将逻辑，且新结果符合预期；
- 规则改动导致同一个种子必然走出不同局面，旧基线已失效。

不要为了让 `--check` 变绿而直接覆盖基线；先看差异是否在预期方向。

## 自对弈胜率

```bash
cd client
npm run check:selfplay        # 统率三军，20 局
npm run check:selfplay-pair   # 欢乐成双，20 局
npm run check:selfplay-ddz    # 斗地主，地主/农民各 20 局
```

斗地主是不对称模式：地主多 1 点体力上限、多摸牌、有飞扬/跋扈。总体胜率 50% 可能同时意味着“地主偏弱、农民偏强”，所以脚本按 `landlord` / `farmers` 两组分别输出胜率与失败局数。

### 新 AI vs 旧 AI

严格 A/B 用两个 worktree，跑同一批种子：

```bash
git worktree add .rebon/worktrees/ai-baseline <baseline-commit>
cd .rebon/worktrees/ai-baseline/client
npm ci
npm run check:selfplay
npm run check:selfplay-pair
npm run check:selfplay-ddz
```

当前工作区跑同样命令，对比三组数字。斗地主必须分别看地主/农民两行，不要只比较总数。

只改一处评分或补丁时，也可以用 `ai-variant.ts` 的 patch 做同代码 A/B，避免跨版本环境差异；但跨版本对比仍以 worktree 为准。

## 失误分类

定义在 `client/checks/engine/_mistakes.ts`：

| 类型 | 判定 | 说明 |
| --- | --- | --- |
| `missed-kill` | 目标已进入斩杀线，选择的不是伤害牌或酒/铁索前置 | 该杀不杀 |
| `focus-drift` | 集火目标明确，却去摸牌/上装备，且伤害候选的计划加权分不低于它 | 集火目标漂移 |
| `landlord-passive` | 地主首回合**整回合**都没有伤害或延时控制 | 地主首轮不压制 |
| `wasted-negate` | 无懈价值低于策略层门槛 `NEGATE_THRESHOLD`（当前 45），仍然打出 | 无懈换小节奏 |
| `missed-critical-negate` | 无懈价值 ≥ 85 且团队仍有牌，却选择放弃 | 该拦不拦 |
| `negate-backfire` | 锦囊已被抵消（打出前 `negatedBefore`）、又不是己方锦囊，仍然打出无懈 | 反制方向判反，把敌方锦囊放回队友身上 |
| `negate-counter-missed` | 己方锦囊被无懈、团队还有无懈，却选择放弃反制 | 该反制不反制 |
| `dodge-decline-lethal` | 手里有闪、未触发留闪逻辑，却硬吃致死伤害 | 该闪不闪 |

「反制方向」两个类型靠 `RespondTrace.meta` 的 `negatedBefore` / `counterDirection` 判定，
方向口径由 `ai-policy.ts` 的 `negateCounterDirection()` 统一产出，与 `negateScore` 共用：

- `none`：锦囊尚未被抵消，按威胁分级评分（不走反制分支）；
- `favorable`：己方锦囊被敌方无懈，反制回来有利；
- `backfire`：敌方锦囊已被挡下，反制会让它重新生效，等于把收益还回去。

> 这两个字段必须记录**打出前**的状态。`negateWindow.isCurrentlyNegated` 会被
> `handleNegateRespond` 翻转，`writeNegateTrace` 在其后才写 trace，所以 trace 里现成的
> `isCurrentlyNegated` 是打完后的值，不能拿来判方向（F-028 的探针曾因此虚报）。
> 同时 `negate-counter-missed` 要求 `teamNegates > 0`：团队没牌时放弃是唯一合法选择。

错误率 = 命中数 / 对应阶段决策数。比总胜率更敏感，适合验证“这处改动有没有减少某类失误”。

响应阶段的闪、桃、无懈、拼点与改判由 `RespondTrace` 记录候选与 `meta`；
自对弈的 `SelfPlayTrace` 允许只带 `respond` 而不带 `play`，两类决策分开统计。

局限：

- 只覆盖规则上明确错误的动作，不评价风格差异（例如主动留牌、提前布防）。
- `focus-drift` 依赖 `PlayTrace.objective`；目标层没有给出目标时不计。
- 求桃的“指定付款人”是团队协同策略，不把“后位队友付桃”判为失误。

## 按武将报表

```bash
cd client
npm run report:generals -- 100            # 四个将池各 100 局（完整搜索，单局较慢）
npm run report:generals -- 100 --fast     # 关闭 AI 搜索，适合批量跑样本
npm run report:generals -- 100 12 brawl   # 只跑乱斗池，出场阈值 12 局
```

同规则双 AI、随机选将，按将池分别统计每名武将的出场、胜率、存活率、平均残余体力与主帅/前锋分项。
50% 为无强弱信号基准；出场不足的武将单列。用于发现“武将偏强/偏弱”或“技能 AI 未接好”。
乱斗池 248 将，同样局数下每将样本远少于 2013 池，需要更大局数才能得到稳定排名。
最新结果见 `docs/general-selfplay-report.md`。

## 搜索式 AI 验证（阶段 A）

2026-11-15 对“规则打分 + 采样前瞻”做了一轮成对 A/B。所有开关都在 `ai-variant.ts`，
默认关闭；输赢与座位无关地成对比较，暖方天然优势约 55–57%。

| 实验 | 局数 | 翻转次数 | 合计胜率 | 结论 |
| --- | ---: | ---: | ---: | --- |
| 出牌前瞻（2 步 / 6 采样，含战术评估改动） | 800 | 132 | 50.1% | 无增益 |
| 出牌前瞻 + 信念采样 | 800 | 131 | 49.5% | 无增益 |
| 出牌前瞻（4 步 / 8 采样） | 600 | 106 | 50.2% | 加深无改善 |
| 无懈窗口前瞻（贴近门槛时） | 600 | 514 | 51.0% | 无显著差异 |
| 闪/杀响应前瞻（正面比较） | 60 | 56 | 38.3% | 明显更弱，已弃用 |

复现命令：

```bash
cd client
node scripts/run-engine-checks.mjs checks/engine/_audit.ts --swing --games 400 \
  --patch ../ai-review/patches/exp-play-rollout-only.json
```

结论：

- 浅层 determinized rollout 的证据不足以超过成熟的规则打分；闪/杀响应前瞻会为了
  省一张牌而低估跨回合的生存价值，不能默认启用。
- 在引入 MCTS / ISMCTS 之前，应先解决“评估函数与逐将策略”；否则只是把有偏的评估
  放大成更多次决策。
- 相关基础设施保留在实验开关后（`play_rollout`、`respond_rollout`、`negate_rollout`、
  `belief_determinize`），便于后续换更强评估函数时直接复用。

## 逐将策略验证（2026-11-15）

随机选将会把单个武将的技能改动稀释到 1/4 以下。`--swing` 增加了强制武将模式：
双方使用完全相同的阵容（目标武将固定在主帅或前锋），补丁每次只套在一方，
每个种子跑两局对调座位，因此胜率差可以直接归因到该武将的策略变化。

```bash
cd client
# 仍在实验开关后的改动可直接复现（此例为黄盖主帅苦肉保护）
node scripts/run-engine-checks.mjs checks/engine/_audit.ts --swing --games 1000 \
  --force-general huanggai --force-seat commander \
  --patch ../ai-review/patches/exp-huanggai-kurou.json
```

| 改动 | 局数 | 补丁方胜率 | p | 结论 |
| --- | ---: | ---: | ---: | --- |
| 孙尚香：经典版补上结姻候选 | 1200 | 65.2% | <0.001 | 显著更强，默认开启 |
| 甘宁：奇袭先解队友判定区、不拆敌方判定区 | 1200 | 52.8% | 0.057 | 方向为正 |
| 甘宁：同上，换种子复核 | 2000 | 51.9% | 0.089 | 方向一致 |
| 甘宁：两批合并 | 3200 | 52.2% | 0.012 | 默认开启 |
| 黄盖：主帅苦肉只在满血发动 | 2000 | 50.8% | 0.474 | 无显著差异，保持关闭 |
| 黄盖：前锋苦肉阈值放宽到 3 张手牌 | 1600 | 49.1% | 0.453 | 无收益，保持关闭 |

> 上表记录于开关默认关闭时。孙尚香结姻与甘宁奇袭现已默认开启；如需复现对照，
> 可在补丁里显式写 `"ssx_jieyin": false` / `"ganning_qixi_targets": false`，
> 此时带补丁的一方是对照组，其胜率低于 50% 才说明改动更强。

固定种子武将报表（300 局，同一批种子）的变化：

| 武将 | 改动前 | 改动后 | 说明 |
| --- | ---: | ---: | --- |
| 孙尚香 | 34.4% | 56.7% | 经典版此前整局不会发动结姻 |
| 甘宁 | 34.9% | 37.2% | 与定向 A/B 的 +2 个百分点一致 |
| 黄盖 | 34.4% | 41.9% | 未启用黄盖改动，变化来自环境/队友变强 |

结论：

- 三个武将里两个找到的是“技能 AI 没接好”，而不是评分参数问题：孙尚香的经典
  结姻完全没有候选，甘宁会把敌方判定区当成拆牌目标。补候选、修正目标后收益稳定。
- 黄盖的苦肉阈值不是主要瓶颈；主帅保护与前锋放宽都没有测出收益，保持实验开关关闭。
- 下一步仍优先逐将排查“技能是否进入候选池、目标是否合法且有利”，再考虑评分微调。

## 团队伤害模型验证（2026-11-15）

第 1 批吸收 `smart-ai.lua` 的通用伤害判断，落成 `ai-damage.ts` 与 `evaluateAoe`。
两项改动都放在实验开关后，默认关闭；下表为成对 A/B 结果。

| 实验 | 局数 | 补丁方胜率 | p | 结论 |
| --- | ---: | ---: | ---: | --- |
| `aoe_team_value`：逐目标响应/免疫/卖血/主帅濒死 | 600 | 51.1% | 0.595 | 方向为正，样本不足 |
| `damage_appetite`：杀/决斗/火攻按目标体力线取舍 | 600 | 51.8% | 0.369 | 方向为正，样本不足 |
| 两项合并 | 2400 | 49.1% | 0.391 | 无增益 |
| `damage_appetite`，强制郭嘉前锋 | 800 | 52.9% | 0.104 | 方向为正，座位偏差较大 |

```bash
cd client
node scripts/run-engine-checks.mjs checks/engine/_audit.ts --swing --games 1200 \
  --patch ../ai-review/patches/exp-damage-batch1.json \
  --out ../ai-review/runs/damage-batch1-confirm
```

结论：新模型的规则正确性由 `[伤害价值]` 检查覆盖（施放者不计数、技能响应、免疫、
受伤触发、主帅濒死否决），但 2400 局合并样本没有测出胜率增益，因此两项开关保持
默认关闭，等第 2/3 批（给牌优先级、留牌模型）一起复核。

## 给牌需求模型验证（2026-11-15）

第 2 批把「给谁牌」从牌型匹配改成按队友缺口与技能需求打分（`cardNeedScore`），
接入仁德、遗计分配、明鉴、献州、安恤。`gift_need_model` 默认开启，下表为成对 A/B 结果。

| 对象 | 局数 | 新模型胜率 | p | 结论 |
| --- | ---: | ---: | ---: | --- |
| 强制刘备（仁德） | 800 | 51.0% | 0.572 | 中性 |
| 强制郭嘉（遗计） | 800 | 50.9% | 0.621 | 中性 |
| 强制曹叡（明鉴） | 800 | 61.3% | <0.001 | 旧目标错误，修正后显著 |
| 随机池 | 2400 | 51.0% | 0.327 | 无副作用（暖座 54.6%，冷座 47.4%） |

结论：旧明鉴「把整手牌交给手牌最多的队友」方向相反，新模型把牌交给真正缺牌或吃牌型的人，
强制曹叡提升 11.3pp；随机池无副作用，因此默认开启。上表在开关默认关闭时测得；翻转默认后，
`ai-review/patches/exp-gift-need-model.json` 改为关闭该模型的对照组补丁。

## 留牌模型验证（2026-11-15）

第 3 批落成 `ai-keep.ts`：技能偏好（集智/苦肉/龙魂/火计看破）、重复闪杀衰减、
队友延时锦囊无懈、相邻潜袭闪、空城门槛与稳定排序。两项开关默认关闭时测得：

| 实验 | 局数 | 新模型胜率 | 95%CI | p | 结论 |
| --- | ---: | ---: | --- | ---: | --- |
| `keep_skill_model` | 1200 | 50.7% | 47.8–53.5% | 0.644 | 方向为正，样本不足 |
| `keep_duplicate_decay` | 1200 | 51.1% | 48.3–53.9% | 0.453 | 方向为正，样本不足 |
| 两项合并 | 4800 | 51.5% | 50.0–52.9% | 0.043 | 显著更强（+1.5pp） |
| 合并确认（独立种子 3400 起） | 4800 | 53.0% | 51.6–54.5% | <0.001 | 显著更强（+3.0pp） |
| 强制黄月英主帅 | 800 | 52.1% | 48.7–55.6% | 0.229 | 方向为正 |
| 强制黄盖主帅 | 800 | 50.1% | 46.7–53.6% | 0.944 | 中性 |
| 强制诸葛亮主帅 | 800 | 50.2% | 46.8–53.7% | 0.888 | 中性 |

结论：两组独立随机池样本方向一致且显著，强制武将没有测出伤害，因此
`keep_skill_model` 与 `keep_duplicate_decay` 均翻为默认开启。三个原实验补丁
（单项与合并）改为关闭模型的对照组；注意此时报告里的「补丁方」是旧模型。

## 宏动作 PIMC 验证（阶段 B，2026-11-15）

阶段 A 的结论是“评估函数不成熟时，逐张牌的 rollout 没有增益”。五批上游 AI 吸收完成后，
阶段 B 改为在**宏动作空间**上采样：先把规则层候选归入集火/蓄爆/防守/控制/过牌几条主线，
每条线只保留先验最高的具象动作，再对 top-2/3 条线做信念一致的采样推演
（`ai-pimc.ts` + `local-ai.ts` 的 `macro_pimc` 开关）。

实现约束：

- 推演只做微调：`macroScore = 先验 + clamp(中位推演值 / 10, ±20)`，且只有领先第二名
  至少 `MACRO_MARGIN = 8` 时才改写排序，避免有偏采样制造抖动。
- 预算是确定性的：按宏线数量选择固定层数/采样数，不使用墙钟；同一状态 + 同一随机游标
  必然得到同一动作（`_pimc-checks.ts` 的复现断言）。
- 单步决策当时实测在 150ms 内；2026-11-15 起改为常规/关键两档预算并默认开启（见下节）。

| 实验 | 局数 | 补丁方胜率 | 命中（翻转） | p | 结论 |
| --- | ---: | ---: | ---: | ---: | --- |
| 基础预算（2 线：3 层/5 采样；3 线：2 层/3 采样） | 1200 | 49.4% | 677 | 0.686 | 无增益 |
| 预算翻倍（2 线：5 层/8 采样） | 600 | 50.0% | 355 | 1.000 | 无增益 |

结论：

- 预算从 3 层/5 采样翻到 5 层/8 采样，胜率变化约 +0.6pp，低于“翻倍增益 <1–2% 即停”
  的门槛，按阶段 B 的停止规则不再加深。
- 宏动作抽象本身没有让采样前瞻超过成熟规则打分；与阶段 A 一致，瓶颈仍在评估与逐将策略，
  不在搜索深度。阶段 B 结束时 `macro_pimc` 默认关闭；后按可接受的等待预算默认开启，
  原复现补丁保留（`ai-review/patches/exp-macro-pimc.json`、`exp-macro-pimc-deep.json`）。

## 自对弈价值先验（阶段 C，2026-11-15）

阶段 C 不引入完整 AlphaZero，只从自对弈轨迹蒸馏一个**线性局面价值先验**，
用于规则分接近时的候选排序（`ai-value.ts`、`_value-train.ts`、`local-ai.ts` 的
`value_prior` 开关）。

特征只读公开信息：双方存活人数、总血量、主帅血量、手牌/装备/判定区张数差，
以及当前行动方（固定为 ±0.5）。标签是“该出牌决策方最终是否获胜”。

训练：

- 300 局全 AI 自对弈（交替先后手），共 31490 个出牌决策快照，0 局弃局。
- 逻辑回归 + 固定种子 SGD（30 epoch，L2 1e-3）。差分特征施加非负约束：
  未约束时训练出“主帅血越多越容易输”的伪相关权重（-0.106），会引导 AI 回避打击敌方主帅；
  投影回非负象限后该权重降到 0.004。
- 决策级准确率 56.18%，Brier 0.2461（常数 0.5 基线为 0.25）。信号很弱但方向可用。

| 权重 | bias | 存活差 | 血量差 | 主帅血差 | 手牌差 | 装备差 | 判定区差 | 行动方 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 值 | 0.1226 | 0.2901 | 0.2758 | 0.0041 | 0.1374 | 0.0073 | 0.0084 | -0.0864 |

使用方式与约束：

- 只在规则分前 3 且落在 6 分以内的候选之间比较；克隆局面执行一步（不采样、不推演），
  读取公开特征胜率差，领先 0.2pp 才把候选提到最前并登记命中。
- 价值先验本身只走一步克隆（`plies: 0`）；整次决策仍受宏动作 PIMC 预算约束，
  同一状态 + 同一种子得到同一动作（`_value-checks.ts`）。
- 首轮尝试用 1.5pp 门槛，1200 局零次改写——单步动作带来的胜率差通常只有 0.2–0.5pp，
  门槛必须按实测尺度设定，否则 A/B 会在“从未生效”的情况下报出 0 差异。

| 实验 | 局数 | 补丁方胜率 | 命中（翻转） | p | 结论 |
| --- | ---: | ---: | ---: | ---: | --- |
| 价值先验排序（门槛 0.2pp） | 1200 | 50.0% | 222 | 1.000 | 无增益 |

结论：

- 线性先验的预测力有限（56%），折算到单个动作后与成熟规则打分高度同向，
  改写 222 次也没有带来胜率变化。`value_prior` 保持默认关闭，仅保留模块、训练脚本
  与复现补丁（`ai-review/patches/exp-value-prior.json`）。
- 与阶段 A/B 一致：瓶颈不在候选排序的微调，而在逐将策略与评估函数本身。
  若继续蒸馏，应改为更长的推演标签或逐将策略模型，而不是单步局面价值。

## 上游逐将移植（第 1 批，2026-11-15）

上游源码：`C:\softwares\games\QSanguosha2026-11\lua\ai`（GPL 系，见 `NOTICE`）。

| 本地改动 | 上游依据 | 行为变化 |
| --- | --- | --- |
| 奇袭/国色的转化料选择 | `smart-ai.lua` `ai_use_revises.qixi` / `.guose` | 同栏已装备同色装备时，不再把这张装备当转化料 |
| 镇卫（文聘）选项 | `sp-ai.lua` `ai_skill_choice.spzhenwei` | 默认“转移并摸一张”；自身虚弱、无闪且来牌可能是致命杀、或接手兵粮/乐会锁死手牌时改为无效 |

镇卫的逻辑按本地选项（`transfer` / `negate` / `decline`）重写，条件表保持上游顺序。
其余逐将逻辑经比对已在本项目实现且更细（奇袭选目标、苦肉安全线、铁骑/神速分支等），不再重复移植。

验证：

- `npm run check` 全通过（含上下文键一致性、PIMC/价值先验检查）。
- 强制武将 文聘-竞（flank）对称性：240 局，120:120，50.0%，无弃局；
  改动只影响镇卫选项，不改变座位对称性。

## 关键节点深搜与预算分层（2026-11-15）

背景：150ms 的硬上限让 PIMC 只能做“象征性”采样。改为固定节点数预算，
常规决策保持 200–300ms，只在真正影响胜负的节点加深：

| 档位 | 宏线 ≤2 | 宏线 3 | 判定 |
| --- | --- | --- | --- |
| 常规 | 20 层 / 12 采样 | 14 层 / 10 采样 | 默认，目标 200–300ms |
| 关键 | 120 层 / 96 采样 | 80 层 / 64 采样 | 有斩杀线，或主帅/残血队友受威胁 |
| 深档（实验） | 240 层 / 200 采样 | 180 层 / 120 采样 | `macro_pimc_deep`，仅停止规则验证 |

响应期同样走关键节点深搜：

- 濒危、主帅、或手牌见底的【闪】/AOE 响应：32 层 / 96 采样，比较“打出”与“放弃”。
- 无懈链只在启发式分数贴近门槛时：32 层 / 96 采样，比较“打出”与“保留”。
- `respond_rollout`、`negate_rollout` 默认开启（补丁可关）；非关键响应仍走规则分，
  不为每张闪/无懈付出深搜成本。

实现约束：

- `macro_pimc` 默认开启；关键档由 `killWindow || underThreat` 判定，
  与目标层/威胁模型共用同一口径。
- 同一采样下标只洗一次牌，所有宏线共享该采样世界；最后一条线直接消耗世界本体，
  克隆次数与原先持平。三条以上宏线且预算 ≥24 采样时先粗筛 16 个世界，
  再把预算集中到前两条线（采样数 ×1.25，上限 200）；常规档不粗筛。
  `PlayTrace.search` 的 `probe` / `focus` 记录粗筛采样数与保留线数。
- 决策仍然只看固定节点数，不读墙钟；`PlayTrace.search` 里的 `elapsedMs`、`steps`
  仅作观测，不参与决策。
- 标定工具：`_budget-bench.ts`——用关闭搜索的自对弈生成真实出牌快照，再在快照上计时。
- 局面克隆改用手写递归深拷贝（普通对象/数组），非普通对象才退回 `structuredClone`；
  `_clone-bench.ts` 用自对弈快照对两种克隆做深比较。实测 192 次克隆从 187–283ms
  降到 57–76ms，克隆占关键决策耗时从 25–43% 降到 4–9%。
- 分段采样的正确性由 `_pimc-checks.ts` 覆盖：三条宏线的关键决策应报告
  `probe=16 / focus=2 / samples=80 / evaluated=176`；两条线仍跑满预算。
  固定种子回归在改动前后一致（两条线局面不受分段影响）。

### 分段采样轻量实验（2026-11-16）

`npm run bench:focus` 对同一局面分别跑“深筛前两条”和“三条跑满”，比较最终动作：

- 自然采样（classic2013/balance_ext/brawl，10 个种子）：236 个出牌局面中只有 1 个
  三线关键局面（约 0.4%）；该局面动作未变，深筛 3.0s，跑满 3.4s。
- 受控采样（保留真实座次，补足杀/拆/无中/桃四条宏线并把本方主帅压到 2 血）：
  38 个增强局面中 20 个进入三线深筛，**最终动作翻转 0/20**；
  深筛平均 2.9s / 176 次评估，跑满 3.2s / 192 次评估（约省 8–13%，随机器负载波动）。
- 翻转判定同时比较规则键与执行一步后的局面签名（手牌/装备/判定区/牌堆/待响应队列/日志），
  能识别“同一条规则、不同目标”的差异。
- 结论：三线关键局面本身稀有，分段采样主要省下第三条线的预算，未观察到决策改变；
  0/21 翻盘的 95% 置信上界约 13%。若要做近平分实验，需要额外记录粗筛分差。

实测（Windows / Node 24，真实中局快照）：

| 档位 | 实测耗时 | 实际推演步数 | 结论 |
| --- | ---: | ---: | --- |
| 常规 | 176–216ms | 约 480 | 落在 200–300ms 目标附近 |
| 关键 | 0.9–5.2s | 1.9k–14.3k | 落在 2–5s 目标内 |
| 响应深搜 | 未单独计时 | — | 单局总时长未明显膨胀 |

- 单局全 AI 自对弈（seed 1000，4 回合）约 10s；长局（28 回合、1137 步）可达数分钟。
- 10 局全搜索自对弈：0 失败、0 次被拒绝动作（warm 4 : cool 6）。
- 未跑 1200 局成对 A/B：按新预算单局十余秒，1200 局仍需数小时。需要 A/B 时用补丁
  `macro_pimc: false`（及 `respond_rollout/negate_rollout: false`）关闭搜索做对照，
  并接受“只验证正确性、不验证胜率”的结论。

## 批量自对弈入口（2026-11-16）

给小参数模型用的两条固定流水线；触发词与读文件约束写在仓库根 `AGENTS.md`。

| 目的 | 命令 | 搜索 | 默认规模 | 主要产物 |
| --- | --- | --- | --- | --- |
| 轻量自对弈（找崩溃/卡死/拒绝动作） | `npm run selfplay:bug -- --from=2000 --count=200` | 关闭 | 200 局，约 2–3 分钟 | `summary.txt`、`failing.jsonl`、`repro-*.json` |
| 自对弈复盘（找错手、评估 AI） | `npm run selfplay:review -- --from=3000 --count=4` | 完整 | 4 局，约 5–8 分钟 | `summary.txt`（失误分类+样本）、`summary.json` |

- 单局入口为 `checks/engine/_batch-game.ts`，由 `scripts/batch-selfplay.mjs` 逐局 spawn；
  每局独立超时（bug 30s / strength 900s），单局卡死不会中断整批。
- 产物在 `.batch/`（已忽略）。`games.jsonl` 保留每局终局摘要、最后 40 条日志、
  最近 8 个决策、拒绝动作、失误分类与终局哈希；模型只需读 `summary.txt` 和单个复现文件。
- 复现：`npm run repro -- --seed=2007 --pool=classic2013 --fast --dump=.batch/repro-2007.json`；
  单步复盘加 `--focus-step=N`，输出该步全部候选与搜索预算。
- `--repeat=2` 用同种子跑两遍并比较终局哈希，用于发现不确定性。
- 退出码只在 0 卡死/异常/超时/崩溃/协议错误、确定性一致且拒绝动作不超过
  `--allow-rejected`（默认 0）时为 0。

## 回归节奏

1. 改 AI 前：`--write` 存一份基线，跑三组胜率。
2. 改 AI 后：`npm run check` → `--check` → 三组胜率。
3. 看差异：预期方向内的变化才更新基线；胜率提升但某类失误上升，要单独说明。

## 搜索观测口径（分阶段 + 胜率区间）

`summary.json` 与 `games.jsonl` 里每局都带 `search.byPhase`、`search.byMacro`、
`mistakesByPhase`、`experimentFires`，批次层由 `scripts/batch-selfplay.mjs` 同名聚加，
`summary.txt` 输出 `分阶段：`、`宏线：` 两行。字段定义在 `src/engine/search-stats.ts`。

阶段归桶（`phaseOfDecision`）：

| 桶 | 来源 | 说明 |
| --- | --- | --- |
| 准备 / 判定 / 摸牌 / 出牌 | `turnPhase` 原值 | 只在出牌决策上有意义 |
| 弃牌 | `DiscardTrace`（`discard` 字段） | 只有真正溢出上限时才记录 |
| 响应 | 待响应窗口（`window='respond'`） | 与无懈共用 `RespondTrace`，必须按窗口分开 |
| 无懈 | 无懈窗口（`window='negate'`） | 同上 |

统计口径：

- **改写率 = `swaps / searches`**，分母只算真正进入搜索的决策；
  没进搜索的决策只进 `decisions`，不摊薄改写率。
- **每决策代表数 = `reps / searches`**，`marginSum` 是首选与次选分差合计。
- **出牌搜索**按 `search.details` 累加宏线：`reps`（被选为代表）、`chosen`（最终执行）、
  `priorSum`（规则先验）、`medianSum/medianCount`（推演中位数）。用来回答
  “哪条宏线真正决定结果”，而不是只看总改写率。
- **弃牌决策**（`DiscardTrace`）：`excess` 是溢出张数，`candidates` 给出每张手牌的
  保留价值与是否被弃。用来回答“弃牌有没有丢错牌”，不进 `searches`。
- **响应/无懈搜索**（`RespondTrace.search`）：窗口里只有「当前动作 / 放弃」两个候选，
  所以 `reps` 恒为 2；`baseKey` 是规则层选择，`chosenKey` 是最终执行，`swapped`
  表示推演推翻了规则层；`margin` 是两个候选的推演差。字段名与 `PlayTrace.search`
  同形，`byPhase` 的改写率因此可以跨阶段比较。
- **胜率区间**用 Wilson 95%（`scripts/lib/stats.mjs`）：`decided = warm 胜 + cool 胜`，
  平局不进分母；`summary.txt` 的 `胜率` 行同时打印区间与有效局数，
  样本量 < 20 时区间宽度会超过 20 个百分点，不能据此判定强弱。

已知缺口（写统计前先确认，别把手表当尺子）：

- `prepare`/`judge`/`draw` 没有决策轨迹：AI 只在 `ACTION` 阶段报价，
  这三个桶的 `decisions` 恒为 0，不代表没决策。
- 弃牌只在 `excess > 0` 时记一条轨迹；空弃牌阶段不计数，
  所以“弃牌决策数”是“真的弃过牌的回合数”，不是弃牌阶段总回合数。
- 响应/无懈只有两处推演（闪/杀响应、无懈窗口）带遥测；拼点、改判、
  分段选择等其它 pending 仍只有规则分，`searches` 为 0。
- 搜索只改写排序、不改写动作合法性；`swaps` 统计的是“规则首选被推翻”，
  与胜负没有必然关系，判定收益仍要看成对种子的胜率区间。

校验方式：

```bash
cd client
npm run check                                    # 含 checks/engine/_checks-ai.ts 的搜索观测断言
node scripts/batch-selfplay.mjs --profile=bug --from=2400 --count=2 --out=.batch/verify-stats
node -e "const s=require('./.batch/verify-stats/summary.json'); console.log(s.search.byPhase, s.winRate)"
```

### 实测一局（seed 2500，完整搜索）

```text
出牌 决策 57 搜索 16 改写 6.3% 代表 2.1
弃牌 决策 10 搜索 0  改写 -    代表 0
响应 决策 50 搜索 12 改写 8.3% 代表 2
无懈 决策 16 搜索 0  改写 -    代表 0
```

- 出牌搜索 16 次里只有 1 次改写；响应推演 12 次里 1 次改写；
  无懈 0 次搜索是因为本局没有「贴近门槛」的无懈询问（`nearThreshold` 不满足），
  不是统计缺失。
- 单局总耗时 260s，其中出牌搜索平均 5.4s/次、最大 14.2s。

### 实测两局（seed 2501–2502，完整搜索）

```text
出牌 决策 384 搜索 75 改写 4.0%  代表 2.2 失误 1
响应 决策 207 搜索 30 改写 16.7% 代表 2   失误 0
无懈 决策 153 搜索 3  改写 66.7% 代表 2   失误 0
弃牌 决策 131 搜索 0  改写 -     代表 0   失误 0
```

- 无懈窗口的遥测确实会触发：153 次无懈询问里有 3 次满足「贴近门槛」而进入推演，
  其中 2 次被推演推翻（66.7%），说明该窗口的改写率比出牌高一个量级，
  但绝对次数很少，单局不足以定论。
- 弃牌 131 次决策全部是「真弃过牌」的回合（`excess > 0`），不参与改写率。

## 搜索改写 A/B 初筛（2026-11-18）

用 `check:swing` 做补丁单侧 A/B：每个种子跑两局，补丁在暖/冷之间对调，
抵消先手与座位偏差。补丁文件在 `.batch/`（已忽略），内容只有一行实验开关：

| 开关 | 种子 | 局数 | 结果 | 胜率 | 95%CI | p | 耗时 |
| --- | --- | ---: | --- | ---: | --- | ---: | ---: |
| `macro_rep_topk=false` | 1000–1002 | 6 | 3 胜 3 负 | 50.0% | [10.0%, 90.0%] | 1.000 | 16.7 min |
| `decline_determinize=false` | 1000–1002 | 6 | 3 胜 3 负 | 50.0% | [10.0%, 90.0%] | 1.000 | 8.2 min |

结论（只能当方向，不能当结论）：

- 6 局样本的区间宽到 80 个百分点，两组都落在“完全无法区分”的范围；
  `p=1.000` 的含义是“这次没有证据”，不是“确认没差别”。
- 同一批种子下两个开关都是 3:3，说明这两个开关在当前规则策略下没有改变胜负走向；
  结合改写率（出牌 6.3%、响应 8.3%）看，搜索改写本身很少发生，
  任何收益的上限都很小。
- 要判定需要 ≥20 种子（每组 40 局）。按本次单局 1.4–2.8 分钟估算，每组 1–2 小时：

  ```bash
  npm run check:swing -- --patch .batch/patch-rep-topk-off.json --games 20 --out .batch/swing-rep-topk-20
  npm run check:swing -- --patch .batch/patch-decline-off.json --games 20 --out .batch/swing-decline-20
  ```

- 在拿到 ≥20 种子结果之前，`macro_rep_topk` 与 `decline_determinize` 保持默认开启，
  不调默认值；上表只用于决定“要不要继续投入样本”，不用于决定“关掉搜索”。

## 叶节点评估统一与量纲校准（2026-11-18）

推演终点（`evaluateRollout`）与价值先验（`ai-value.valueOf`）以前各用一套分数，
一个是几十到几百的结构分，一个是 0–1 的胜率，`macroScore` 又把前者除以 10 再钳到 ±20，
没人说得清「8 分差」到底值多少胜率。现在：

- **唯一入口** `ai-value.leafScore(state, faction, ctx, options)`：结构分公式从 `local-ai`
  搬到价值模块，`local-ai.evaluateRollout` 只保留终局判定（±10000）再委托。
  `LeafContext` 传入 `keepValue` / `equipValue`，避免价值模块反向依赖 `local-ai`。
- **量纲** `LEAF_SCALE = 400`：1 logit 对应 400 分，`scoreToWinProb` / `winProbToScore` 互逆。
  据此：`MACRO_MARGIN=8` 约 0.5 个百分点，`macroScore` 的 ±20 钳制约 1.3 个百分点，
  与「搜索只做微调」的定位一致；一次典型推演的结构分差（40–200）约合 2–12 个百分点。
- **新增余量特征**（残局人数 ±20、行动方 ±6）挂在 `leaf_features` 开关后，**默认关闭**，
  所以默认行为与旧实现逐位一致；打开后按补丁 A/B 验证：

  ```json
  { "id": "leaf-features-on", "rules": [], "experiments": { "leaf_features": true } }
  ```

  ```bash
  npm run check:swing -- --patch .batch/patch-leaf-features-on.json --games 3 --out .batch/swing-leaf
  ```

- **代表性核算**：`evaluateRollout` 搬到 `leafScore` 时保持运算顺序与取值不变，
  用同种子哈希对比验证（`--profile=strength --from=2501 --count=1` 与改动前
  `.batch/verify-negate` 的 `hash=b3a5f90031a04335` 必须一致）。

### 宏代表漏斗（判断 `MACRO_REP_SPREAD=12`）

`pickMacroReps` 新增可选出参 `MacroRepFunnel`：`candidates`（过门槛候选）、`buckets`
（有候选的宏线）、`perMacroDropped`（被每线 2 个的配额丢掉）、`spreadDropped`
（被 `MACRO_REP_SPREAD` 丢掉）、`limitDropped`（被总上限 4 丢掉）、
`gapSum/gapCount`（保留的次选与本线首名的分差）。

每局写进 `games.jsonl` 的 `funnel`，批次层聚加后 `summary.txt` 输出 `代表漏斗：` 行：

```text
代表漏斗：候选 1234，宏线 987，配额丢 246，分差丢 12，上限丢 8，保留次选均差 6.4
```

读法：

- `分差丢 / (配额丢 + 分差丢)` 是 spread 的实际拦截率；若长期接近 0，
  说明 `spread=12` 从未生效（候选本来就不接近），调大调小都不影响决策；
  若占比显著（>20%），才值得做 spread=4/8/12 的成对比较。
- `保留次选均差` 离 12 很近时，说明门槛正好切在常见分差上，属于敏感区，
  改动 spread 前必须先看这一行的分布，不能直接改常量。

实测（seed 2501，完整搜索一局）：

```text
代表漏斗：候选 42，宏线 36，配额丢 0，分差丢 3，上限丢 0，保留次选均差 3.7
```

39 个可保留的次选里只有 3 个（7.7%）被 `spread=12` 拦下，保留次选的平均分差只有 3.7。
也就是说 `MACRO_REP_SPREAD=12` 在当前局面分布下**几乎不生效**：候选本来就挤在一起，
调成 4 才会开始拦东西。要调这个常量，先攒几批 `代表漏斗` 行看分差丢占比，
再做成对 A/B，不要按单局判断。

### 已知牌堆顶与拒绝采样（2026-11-18）

- **已知牌序**：`ai-memory` 新增 `rememberDeckTop` / `knownDeckTop` / `exportDeckTop` / `importDeckTop`。
  观星与恂恂把牌排到堆顶后记录牌序，采样世界克隆时随记忆一起导入；`determinizeUnknown`
  在 `known_top_determinize` 打开时先把已知牌从牌池取出、洗牌后再按原顺序放回堆顶，
  避免它们被发进对手暗牌。牌一旦离开牌堆（被摸走/弃置）自动作废。
- **拒绝采样**：`rejection_determinize` 打开后，同一份洗好的牌池最多重发 3 次
  （`REJECTION_ATTEMPTS`），直到不再出现「公开证据给出概率 ≤0.3、却仍发到手里」的牌；
  次数固定，同种子仍然确定。默认关闭，两项都用补丁打开再 A/B。
- **公开事实清单**：除了「没出闪/杀/桃」的证据，采样世界还要与这些亮牌记录一致——
  火攻展示、五谷挑选、反间、裸衣、智愚、伪溃、破竹、带砺（都由 `rememberCards` 记入
  记忆，`knownHand` 按手牌成员过滤后随克隆导入）。`publicViolations` 把三类矛盾都算违规：
  `decline`（证据说几乎不可能却有）、`misplaced`（明牌被发到别人手里）、
  `duplicate`（同一张牌进两只手）。任一大于 0 就重发。
- **可观测性**：每局 `games.jsonl` 新增 `determinize: { worlds, attempts, violations, repaired }`，
  记录进入拒绝采样的世界数、发牌次数、最后一次仍存在的违规数与重发过的世界数。
  目前 `misplaced` / `duplicate` 预期恒为 0（牌池按 id 剔除明牌），它们是防回归的守卫；
  真正会触发重发的是 `decline`。
- 未列入本轮：称象/罪论的 `topCardIds` 表示「获得的牌」，不是堆顶，不记入已知牌序；
  最终仍失败的世界按最后一次发牌接受，不无限重试。

轻量 A/B（**只做方向检查**，2 个种子 × 2 局，约 5–10 分钟一组）：

```bash
npm run check:swing -- --patch .batch/patch-leaf-on.json --games 2 --out .batch/swing-leaf
npm run check:swing -- --patch .batch/patch-determinize-on.json --games 2 --out .batch/swing-determinize
```

补丁内容只有实验开关：

```json
{ "id": "leaf-features-on", "rules": [], "experiments": { "leaf_features": true } }
{ "id": "determinize-on", "rules": [], "experiments": { "known_top_determinize": true, "rejection_determinize": true } }
```

2 个种子的置信区间宽到 90 个百分点，只用于判断「有没有方向性差异」；
要判定收益仍需要 ≥20 种子，但**不要用 20 种子的长跑**做日常检查，先用轻量组筛掉没有方向的补丁。

实测（2026-11-18，种子 1000–1001，每种子 2 局）：

| 开关 | 局数 | 结果 | 胜率 | 95%CI | p | 耗时 |
| --- | ---: | --- | ---: | --- | ---: | ---: |
| `leaf_features=true` | 4 | 2 胜 2 负 | 50.0% | [1.0%, 99.0%] | 1.000 | 171s |
| `known_top+rejection=true` | 4 | 2 胜 2 负 | 50.0% | [1.0%, 99.0%] | 1.000 | 115s |

两组都是 2:2，没有方向性差异；4 局的区间接近 0–100%，只能说明「看不出差异」，
不能说明「没有收益」。三处开关继续保持默认关闭。

默认行为未变的证据：seed 2501 完整搜索改动前后终局哈希一致
（`b3a5f90031a04335`，373 步、warm 胜）。已知牌序与拒绝采样都在开关后面，
不开开关时 `determinizeUnknown` 的分支与旧实现等价。

### 确定化进汇总与序贯采样（P2，2026-11-18）

**确定化计数进 `summary.txt`**：`_batch-game` 早就在每局写 `determinize: { worlds, attempts, violations, repaired }`，
现在 `batch-selfplay.mjs` 按同名累加，只有 `worlds > 0` 时才输出一行：

```
确定化：世界 396，发牌 398 次（均 1.01），残留公开矛盾 0，重发 2（0.5%）
```

同时给 `batch-selfplay` 加了 `--patch=FILE`（平铺的 `PatchSet` 套在暖/冷两方，`PatchBank` 按方分流），
用来跑「开关类实验」的整体统计；以前只有 `check:swing` 能带补丁。

**序贯采样与方差自适应**（`macro_sequential`，默认关闭）：

- `ai-pimc.sequentialStop()` 用中位数绝对偏差估中位数标准误，把领先幅度按 `z=1.645` 打折：
  `(score₁-score₂) - z·√(se₁²+se₂²) ≥ MACRO_MARGIN` 才提前停；每条线至少采到
  `MACRO_SEQUENTIAL_FLOOR=8` 个世界才允许判定，样本不足或标准差缺值时一律继续。
- 同一个世界在多个代表之间共用，两侧噪声正相关，独立假设算出的合成标准误会偏大，
  因此判定偏保守（该停时可能不停），不会因低估方差提前收手。
- 接线点从「两段式采样」的**同一条循环**里做：粗筛跑满 `probe` 个世界后再切 `targets`，
  与旧顺序逐样本一致；只有开关打开时才多一次每 8 个世界的判定。
- 开启后写入 `searchMeta.sequential = { stoppedAt, planned }`，并命中 `exp:macro_sequential`。

单局对照（seed 2600，完整搜索，`--patch` 只打开该开关，双方都开）：

| 运行 | 搜索决策 | 评估次数 | 搜索耗时 | `exp:macro_sequential` |
| --- | ---: | ---: | ---: | ---: |
| 关闭（基线） | 12 | 792 | 10907ms | 0 |
| 打开 | 12 | 560 | 9287ms | 10 |

同一局里 12 次搜索有 10 次提前停，推演评估少 29%，该局搜索耗时少 15%；
关键档（`critical`，`samples=96`）才是真正省得上限的地方，常规档只采 12 个世界，本来就停不下来。

**关键档预算实测**：这些单局里 `critical` 单次决策最大 3.1–4.4 秒，
此前 4 局批次记录的最大值 14.2 秒也在 15 秒预算内；预算按固定节点数控制，不看墙钟，同种子可复现。

轻量成对 A/B（种子 1000–1001，每种子 2 局，4 局，215s）：

| 开关 | 局数 | 结果 | 胜率 | 95%CI | p | `exp:macro_sequential` |
| --- | ---: | --- | ---: | --- | ---: | ---: |
| `macro_sequential=true` | 4 | 2 胜 2 负 | 50.0% | [1.0%, 99.0%] | 1.000 | 14 |

这个开关的目标是**省预算**而不是提强度：4 局看不出胜率差异符合预期，
它只在需要「同样节点预算跑更多决策」时才进默认路径，目前保持默认关闭。


- 未知牌池构成已逐来源核对：弃牌堆、装备区、判定区、己方手牌、明牌都不进池；
  伏兵/粮只减少 `unseen`、不参与按牌名计数，维持现状即可。
- 在拿到 ≥20 种子结论前，`leaf_features` / `known_top_determinize` / `rejection_determinize`
  都保持默认关闭，不加进默认路径。
- `macro_sequential` 同理：它的收益是「省节点预算」，4 局 A/B 看不出胜率差异，
  要在长跑预算紧张时再决定是否设为默认。

### P2 关键档斩杀期望（`kill_expectimax`，2026-11-18）

以前「能斩杀」只看一击能不能命中：`lethalLine` 判致死、杀的目标分只按 `predictSlash` 的
`hitChance` 折一次。漏掉的两层是**桃救**与**无懈**——打死一个边锋之后整队掏桃救回来，
或锦囊伤害被一张无懈抵消，都会被当成「已经拿到人头」计分。

口径集中在 `client/src/engine/lethal.ts`，三层响应按独立近似连乘：

| 响应 | 概率来源 | 函数 |
| --- | --- | --- |
| 闪 / 防具 | 调用方给的 `block`（杀用 `1 - hitChance`，已含明牌闪与防具） | 入参 |
| 桃救 | 目标阵营每名存活者 `guessHand().atLeastOne('peach')` 的并集 | `rescueChance()` |
| 无懈 | 敌方阵营每名存活者 `atLeastOne('negate')` 的并集 | `enemyNegateChance()` |
| 兑现 | `(1-block)(1-rescue)(1-negate)`，四位小数 | `landChance()` / `responseOdds()` |

接线点只有两处，都在 `kill_expectimax` 开关后（默认关闭，命中时计 `exp:kill_expectimax`）：

- 杀：`lethalChance = responseOdds(..., { block: 1 - hitChance }).land`，随后进 `killBonus`
  与 `terms(..., { killChance })`；未开开关时仍是 `hitChance`。
- 决斗：致死时 `killChance = winChance * (1 - 无懈概率)`；未开开关时仍是 `winChance`。

断言（`checks/engine/_checks-ai.ts` 的 `[斩杀期望]`）：连乘、越界截断、空手时为 0、
明牌桃让救援确定为 1、明牌无懈让锦囊斩杀归零、明牌离手后不再计入。

轻量成对 A/B（种子 1000–1001，每种子 2 局，4 局，126s）：

| 开关 | 局数 | 结果 | 胜率 | 95%CI | p | `exp:kill_expectimax` |
| --- | ---: | --- | ---: | --- | ---: | ---: |
| `kill_expectimax=true` | 4 | 2 胜 2 负 | 50.0% | [1.0%, 99.0%] | 1.000 | 9 |

命中 9 次说明接线生效（杀/决斗的致死窗口确实被折算过），但 4 局区间仍接近 0–100%，
只能算「没有方向性差异」，开关保持默认关闭，等 ≥20 种子再判。

**为什么只做重点窗口**：全套浅层 expectimax（根动作 → 对手响应 → 机会节点）需要引擎提供
「枚举某个 pending 的合法响应负载」的接口，现在没有；而 PIMC 已经在采样世界里让规则 AI
真实响应，等于按采样边缘化了对手响应。本轮只补「公开信息已经确定、采样边缘化不掉」的两层
（桃救、无懈），成本是一次查表，不影响预算。

**团队桃/无懈与搜索复用：现状结论**（本轮核对，无需新代码）

- 桃救已经是联合决策：`planPeachSave()` 把 `[currentAsker, ...remainingAskers]` 全枚举，
  对每个候选者跑 `bestSaveMethod()`（含留牌代价），取代价最小者付款；轮到自己但不是
  最佳付款者时直接 `decline`，不会两个人抢着出桃。
- 无懈同样是联合决策：`negateOptions()` 按牌价排全队，`handleNegateRespond` 用「最便宜的那张」，
  并在 `savingNegate`（全队 ≤ 1 张或主帅残血）时压低分数；`maybeRolloutNegate` 在阈值附近
  再推演一次「花了值不值」。
- 剩下的不是结构问题而是数值校准：`bestSaveMethod` 的 `cost`、`negateScore` 的
  分级权重都靠 A/B 调，改结构没有收益。
- 搜索复用：`withSampledWorld(..., { world })` 已经在**同一决策内**让多条宏线共用同一批
  已确定化的世界（含牌序与对手手牌），差异只来自动作本身。**跨决策**不能复用：摸牌、弃牌、
  伤害都会改手牌与牌堆，旧采样世界会和这些公开事实矛盾，等价做法只能是重新确定化。
  「同一回合内复用根节点样本」因此按「同一决策内共享世界」落地，跨决策部分不做。

### 确定化 expectimax 与 ISMCTS 原型（P2 第 2 项，2026-11-18）

本项把「双方同一规则 AI 自对弈」的推演拆成两层：根动作之后的**对手响应节点**显式展开，
以及主回合出牌阶段的**信息集树**原型。两者都在实验开关后，默认关闭。

#### 决策分类与固定节点预算

| 分类 | 单次上限 | 推演步数上限 | 覆盖档位 |
| --- | ---: | ---: | --- |
| 简单决策 | 5 秒 | 1800 步 | normal（常规出牌） |
| 复杂决策 | 20 秒 | 7200 步 | critical / deep（斩杀线、主帅濒死、深档实验） |

- `decisionClassOf(tier)` 把档位映射到分类，`DECISION_CLASS_MS` 是口径本身，
  `DECISION_CLASS_LABELS` 供报告复用。
- `DECISION_NODE_CAP` 由实测换算：关键档 40 plies × 96 samples ≈ 10 秒，即单步约 2.6 毫秒；
  1800 × 2.6ms ≈ 4.7 秒、7200 × 2.6ms ≈ 18.7 秒，两类各留约一成余量给克隆与叶评估。
  复杂档从 15 秒放宽到 20 秒，是因为真实对局（seed 1000，2 局全搜索）里关键档单次搜索
  实测到过 15.7 秒：节点数固定不等于时间固定，单步成本随局面复杂度上涨。
- 预算一律按**固定步数**收口，不用墙钟裁剪：墙钟会让同一局面在同一随机游标下跑出不同结论，
  确定性回归与成对 A/B 都会失真。

#### 对手响应节点（`opponent_expectimax`）

推演结构从「执行根动作 → 双方规则 AI 继续走」变成显式的一层期望：

```text
根动作（宏线代表）
└─ 对手响应节点（紧邻的 pending）
   ├─ 分支 A：敌方按规则自行决定（有牌时出闪 / 杀 / 桃）
   └─ 分支 B：强制放弃
      └─ 机会节点：采样世界已经定死牌序与未知手牌，跨世界求期望
```

- `opponentResponseWindow()` 只认闪、杀响应、桃救三类 pending（`responseBeliefKind` 映射）；
  技能选择、无懈链、牌序交给规则层与采样世界，避免分支数随响应类型爆炸。
- 权重来自公开信念：`guessHand().atLeastOne(kind)`（明牌 → 1，刚拒绝过同类响应则被压低）。
- 对手模型（`opponentWeights` / `combineBranches`）：
  - `average`（默认）：按持牌信念加权；
  - `conservative`（`opponent_conservative`）：响应概率打六折，对手更愿意留牌；
  - `aggressive`：放弃概率减半，对手更愿意交牌；
  - `worst`（`opponent_worst`）：两支取对我方不利的一支。
- 接线：`expectimaxRollout()` 通过 `withSampledWorld` 的 `probe` 钩子，在根动作执行后、
  推进前分支；`expectimaxBudget()` 在同一节点上限内下调采样数（常规 12 不变、关键 96 → 67），
  而不是让单次决策越过口径。
- 观测：`PlayTrace.search.expectimax = { branches, model, nodes }`；命中计 `exp:opponent_expectimax`
  （推演内补丁统计被静音，由 `runSample` 按分支计数补记）。

#### ISMCTS 原型（`ismcts_root`）

`client/src/engine/ai-ismcts.ts` 只放搜索本身，采样、候选、执行、推进、评估全部由回调注入，
因此可以脱离引擎单测。落地点在主回合出牌：

- 根节点 = 当前这批宏线代表（`pickMacroReps` 的 key）；深层节点 = 同一回合里的下一次出牌，
  用**宏线**（集火 / 蓄防 / 控制 / 过牌）作为动作抽象。
- 每次迭代**重新确定化**一个世界（`sampleWorld`），统计只在同一构造上累积：
  既不会把某个世界里的具体牌当成另一个世界可用的动作（非局部性），
  也不会让不同世界共用同一个候选策略（策略融合）。
- 选择用 UCB1（未试候选按规则先验展开），回传归一化叶分（`valueScale = LEAF_SCALE = 400`）；
  预算 `ismctsBudget()`：简单档 48 次迭代 × 2 层、复杂档 160 × 3 层，仍按迭代数收口。
- 推进函数 `advanceToOwnDecision()` 只走完本回合：行动权一旦交给对手就止于叶节点，
  对手回合的展开仍交给采样推演。
- 观测：`PlayTrace.search.algorithm = 'ismcts'`、
  `search.ismcts = { iterations, simulated, nodes, maxDepth }`，命中计 `exp:ismcts_root`。

#### 断言与验证

`checks/engine/_checks-ai.ts` 新增三组：

- `[搜索预算]`：时限口径、档位映射、常规档预算不变、`nodes ≤ DECISION_NODE_CAP`、
  分支放大时下调采样、ISMCTS 复杂档更深更宽。
- `[对手响应模型]`：平均 / 保守 / 激进 / 最坏的权重方向、加权期望、全 NaN 返回 NaN、
  权重为零退回平均、响应类型映射。
- `[信息集树]`：选访问最多的根动作、同输入结论可复现、两层路径、叶分无效或采样失败时不返回结论。

`npx tsc -b` 干净，`node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts` 全部通过。

#### 成对 A/B（种子 1000–1001，每种子 2 局，共 4 局）

| 开关 | 结果 | 胜率 | 95%CI | 耗时 | 命中 |
| --- | --- | ---: | --- | ---: | --- |
| `opponent_expectimax=true` | 2 胜 2 负 | 50.0% | [1.0%, 99.0%] | 80.8s | `exp:opponent_expectimax` 329 |
| `ismcts_root=true` | 2 胜 2 负 | 50.0% | [1.0%, 99.0%] | 88.2s | `exp:ismcts_root` 13 |

4 局区间宽到 1–99 个百分点，两组都只能判定「接线生效、没有方向性差异」：
响应节点 329 次展开说明分支确实在跑；ISMCTS 命中 13 次，说明它确实接管了多宏线局面。
两个开关都保持默认关闭，等 ≥20 种子再判。

#### 结论与后续

- 本项产出的是两条可 A/B 的实验路径，默认行为不变：`macro_pimc` 仍是默认搜索，
  未开开关时 `expectimaxRollout` 与 `ismctsSearch` 都不会被调用。
- 响应节点按「一个 pending 一层分支」落地；无懈链与技能选择仍交给规则层与采样世界。
  无懈可以无懈无懈，展开会让分支数随层数增长，收益要等单层结论先出来。
- ISMCTS 命中只有 13 次：多数决策在 `pickMacroReps` 之后只剩 2 条宏线，
  且同回合的下一次决策很快把行动权交回对手，深度 2 的树实际很浅。
  要把迭代预算吃满，得先把「同回合连环出牌」的候选表做宽（`macro_rep_topk` 的
  `perMacro=2` 只作用在根），那属于候选层的工作。
- 按路线图约定，只有当 PIMC 出现明显平台期、且 A/B 证明有收益时，才把 ISMCTS
  扩到响应 / 无懈阶段；本轮不扩。
- 预算：响应节点让关键档采样从 96 降到 67；口径随后放宽到 20 秒（见上），两组 4 局都没有超时或卡死。

### 非功能：预算基准、确定性、CI 与模块拆分（第 3 项，2026-11-18）

#### 预算基准（四条路径）

`checks/engine/_budget-bench.ts` 现在按四条路径各测一次决策，报告决策耗时与搜索耗时的
p50 / p95 / max，并按简单（≤5s）/ 复杂（≤15s）分组核对口径：

| 路径 | 搜索次数 | 档位 | 决策 p50 | p95 | max | 超时 |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| normal | 3 | 简单 | 150ms | 177ms | 177ms | 0 |
| critical | 3 | 复杂 | 2200ms | 4077ms | 4077ms | 0 |
| top-k | 3 | 简单 | 275ms | 301ms | 301ms | 0 |
| deep | 1 | 复杂 | 4939ms | 4939ms | 4939ms | 0 |

- 关键档强制把敌方压到 1 血触发斩杀窗口；不这么做会整轮都落在常规档（旧脚本正是因为
  只取残局末尾快照、候选不足两条宏线，`search` 恒为 null，见 F-015）。
- 深档实测节点 5280，未越过当时的 `DECISION_NODE_CAP.complex = 5400`（该上限已随 20 秒口径放宽到 7200）。
- 命令：`node scripts/run-engine-checks.mjs checks/engine/_budget-bench.ts --runs=2 --picks=3`。

#### 测试补强

- `_pimc-checks.ts` 新增 `[top-k 代表选择与漏斗计数]`：门槛过滤、spread 丢弃与 gap 统计、
  limit 截断、perMacro 配额、代表按先验降序。
- 同文件新增 `[搜索统计 schema]`：按阶段分桶（弃牌优先于窗口、窗口优先于回合阶段）、
  改写率 / 代表数 / 分差累加、携带 `algorithm` / `expectimax` / `ismcts` 的搜索对象
  不改变聚合口径、宏线统计忽略缺失中位数、漏斗整体累加。
- `_checks-ai.ts` 补证据采样阈值边界：`≤0.3` 仍算矛盾、`0.31` 不算矛盾。
- 这三个文件都在 `npm run check` 的调用链里。

#### 全量回归（2026-11-18）

| 命令 | 结果 |
| --- | --- |
| `npm run check` | 通过（台账 F-001…F-015 编号检查也在其中） |
| `npm run check:selfplay:fast` | 20 局：暖 12 / 冷 8，失败 0，拒绝动作 0，maxSteps 726 |
| `npm run check:regression` | 通过（失误分类仅 `landlord-passive=1`，其余 0） |
| `_audit.ts --fingerprint` | 通过：`--dump` + `--against` 4 局全搜索，两次逐局一致（winner / steps / 日志全文哈希全同，270s） |

#### ESLint

仓库当前没有 ESLint 依赖、配置与 lint 脚本（`package.json` 无 devDependencies，
也没有 `eslint.config.*`），第 3 项里的「补配置或移除失效脚本」不需要动作。
如果将来重启 lint，补 `eslint.config.mjs` 并把 `lint` 串进 `check`。

#### 巨型文件维护

`local-ai.ts` 的确定化层（约 250 行）整体搬出，搬完时从 9991 行降到 9737 行（这个数字会被
同期的并行改动继续推高，行数只用于说明搬走了多少）：内容为采样世界重发、留牌倾向加权、证据折减、
拒绝采样、公开历史一致性校验）整体搬到 `client/src/engine/ai-determinize.ts`，
`publicViolations` 与 `takeDeterminizeStats` 仍在 `local-ai` 的原位置再导出，
`checks/` 与批处理脚本的引用不变。宏搜索在 `ai-pimc.ts`、叶评估在 `ai-value.ts`、
信息集树在 `ai-ismcts.ts`，`local-ai` 只留调度与规则层。

搬迁等价性用日志哈希核对：抽取前 `--fingerprint --games 6` 与抽取后的 `--dump`
在 seed 1000–1003 上逐位相同（`a10437f0` / `c7975220` / `3e239b8d` / `63bad80e`），
说明这次搬家没有改变任何决策；抽取后重跑 `npx tsc -b`、`_checks-ai`（227 条）与
`_pimc-checks`（28 条）也都通过。

### 上游 AI 吸收：覆盖矩阵、数值表与逐将 A/B（第 4 项，2026-11-18）

本轮只动 AI 决策层：`local-ai.ts`、`ai-*.ts`、`position-*.ts` 与审计脚本；
`generals.ts` 的技能文本与 `game-actions` 的结算一行未改（第 4 项的边界约定）。

#### 覆盖矩阵：从「上游有没有」升级为「本地吸没吸收」

`client/scripts/audit/upstream-ai-inventory.mjs` 现在同时扫描两处：

- 上游命中：技能 token（完整 id / 去武将前缀 / nos+技能）出现在 `lua/ai/*.lua`；
- 本地吸收：同一 token 出现在 AI 决策层（local-ai、general-playbook、ai-*.ts、position-*.ts、lethal）。
  只在 `generals.ts` 技能文本或 `game-actions` 结算里出现不算吸收。

状态口径：有上游逻辑的技能全部被 AI 层引用 = 已吸收；一部分 = 部分吸收；一个都没有 = 未吸收；
上游本身没有该技能逻辑 = 上游无逻辑（不属于待补）。

| 池 | 武将 | 已吸收 | 部分吸收 | 未吸收 | 上游无逻辑 |
| --- | ---: | ---: | ---: | ---: | ---: |
| classic2013 | 32 | 31 | 1 | 0 | 0 |
| balance | 40 | 38 | 2 | 0 | 0 |
| balance_ext | 60 | 57 | 2 | 0 | 1 |
| brawl | 248 | 150 | 34 | 11 | 53 |

明细见 `docs/audit/upstream-ai-coverage.md`（每将状态、上游文件、待补技能）。
token 命中只说明「引用过」，不保证吸收得对；正确性仍要靠逐将 A/B 与实战回归。

#### 数值表：生成的 TS 表与归属

`client/scripts/audit/upstream-ai-tables.mjs` 生成 `client/src/engine/ai-upstream-tables.ts`：
表头写明来源目录与生成脚本，只收多文件取值一致、且能映射到本项目牌名的条目
（`ai_use_priority` 33 张、`ai_use_value` 36 张，另含 keep / equip / range）。
本次抽取：键 1865、映射 37 张、冲突 5、未映射 1748。

该表**未接入决策**：上游数值与本项目 `BASE_SCORE` 不是同一尺度，直接替换会打乱分数分布；
接入必须单独做成补丁 A/B，属于后续工作。

#### 通用策略：逐项状态

| 策略 | 上游来源 | 本地实现 | 状态 |
| --- | --- | --- | --- |
| 出牌优先级 | `ai_use_priority` / `ai_use_value` | `ai-policy.ts` 的 `BASE_SCORE` / `presetPriority` / `PLAN_BONUS` / `turnValueOf` | 已吸收（自建数值） |
| 目标选择 | `ai_get_targets` / 威胁表 | `ai-objective.ts`、`ai-taunt.ts`、`rankEnemies`、`reachableFocus` | 已吸收 |
| 伤害预防 | `ai_defensive` / keep 修正 | `ai-damage.ts`（`damageAppetite` / `damageSeverity`）+ `lethal.ts` | 已吸收 |
| AOE 取舍 | 群体锦囊估算 | `ai-forecast.ts` 的 `predictAoe` / `evaluateAoe`，`aoe_team_value` | 已吸收 |
| 装备使用 | `ai_equip_value` | `equipCardValue` + 四个装备报价分支 | 已吸收（未用上游数值） |
| 延时锦囊 | `Indulgence` / `SupplyShortage` 评分 | `delayedSuccessChance` + 乐/兵分档 + 「能斩杀不贴」 | 已吸收 |
| 留牌 | `ai_keep_value` | `ai-keep.ts`（重复衰减 / 技能模型 / 情境修正）+ `keepValue` | 已吸收（自建数值） |
| 主公保护 | `isLord` / `isLordInDanger` | `ai-strategy.ts` 主帅权重、`underThreat → tempo.defense`、AOE `ownCommanderLethal` 早退 | 部分吸收：没有单独的「主帅危急」专表 |
| 团队救援 / 无懈协同 | 桃救与无懈链路 | `planPeachSave`（全队比价）、`negateOptions`（最便宜的一张）、`maybeRolloutNegate` | 已吸收 |

#### 3v3 专项

- 结算方向：上游 `special3v3-ai.lua` 的 `3v3_direction`（AOE 先结算敌方、桃园/五谷先结算己方）；
  本地 `pickDirection(state, self, false)` 用在南蛮/万箭，`true` 用在桃园/五谷，口径一致。
- 主帅保护：见上表，权重分散在集火排序、防守节奏与 AOE 早退三处，没有集中表。
- 团队资源：桃救与无懈都是全队联合决策（第 2 项已核对）。

#### 逐将 A/B（强制武将）

新增 `client/scripts/audit/general-ab.mjs` 与 `general-ab-manifest.json`：

```bash
node client/scripts/audit/general-ab.mjs --games=2 [--only=ganning,sunshangxiang]
```

- 按清单逐项生成补丁（只开该武将的实验开关），跑
  `_audit.ts --swing --force-general <id> --patch <...>`，汇总局数、胜率、95%CI 与命中数。
- 硬约束：每个武将必须先有一个能用补丁切换、且在 `local-ai` 里真正被读取的实验开关；
  没有开关时两侧行为完全一致，胜率恒为 50%，A/B 没有信息量。
- 清单目前 4 项：甘宁奇袭（`ganning_qixi_targets`）、尚香结姻（`ssx_jieyin`）、
  黄盖苦肉安全线与追加（`huanggai_kurou_safety` / `huanggai_kurou_more`）。
- 冒烟验证（`--games=1 --max-steps=120 --only=ganning`）：补丁生成、`--force-general`、结果解析与汇总
  都跑通；被截断的对局会报「2 平（对局未结束）」而不计入胜负。正式结果不要加 `--max-steps`：
  一次强制武将对局约 50–100 秒，单项 2 种子约 3–4 分钟，整份清单按批处理跑。
- 顺带清理：`ExperimentName` 里的 `tuxi_priority` / `yinghun_pressure` 已无人读取
  （补丁里写了也只会静默失效），本轮移除，避免 A/B 假阳性。

### 斩杀窗口准入、技能探针与 20 秒预算（2026-11-19）

**斩杀窗口强制准入**（`kill_search_admit`）：规则层可能把斩杀线排在非伤害动作之后——
seed 1000 step 141 是「铁索 149 vs 杀 110」，`spread=12` 会把落后 39 分的杀筛掉，
搜索就永远看不到斩杀支路。现在 `killWindow || commanderKill` 时放开门槛与 spread（限 4 条），
命中计 `exp:kill_search_admit`。实测该局准入 4 次，出牌搜索 17 → 19 次，
改写率 11.8% → 15.8%，其中 1 次改写发生在关键档。

**代价与修正**：多准入支路会让「支路数 × 采样数 × plies」成倍放大。首版没有反推采样，
单次决策实测到 **219.9 秒**（突破 20 秒口径十倍）。修正为按总步数反推每支采样：

```ts
plan.samples = min(plan.samples, DECISION_NODE_CAP[class] / (plies × reps × branches))
```

并把 `DECISION_NODE_CAP.complex` 定为 **3840**（与旧的 40×96 持平；20 秒是给「单步更贵」留的余量，
不是把总步数放大）。修正后同种子关键档最大 **3.6 秒**，整局 49 秒。

**技能探针**：`SelfPlayDecision.skill` + `search-stats.SkillPhaseStats`，按步首 `turnPhase`
归桶（准备/判定/摸牌），`skill_xxx` 形式的 pendingType 也计入。实测（2 局）：

| 阶段 | 技能发动 |
| --- | --- |
| 准备 | `skill_activate_confirm×4` |
| 判定 | — |
| 摸牌 | `skill_tuxi_choose×10`、`skill_activate_confirm×9` |
| 出牌 | `skill_activate_confirm×12`、`skill_shensu_target×4`、`skill_yiji_distribute×1` |

summary 新增「技能发动：…」一行；`_pimc-checks` 增加技能统计的计数、合并与阶段归桶断言。

**预算**：复杂档 15 秒 → **20 秒**（`DECISION_CLASS_MS.complex = 20000`），节点上限 3840 不变。

