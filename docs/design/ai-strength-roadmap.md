# AI 强度路线图（阶梯与验收口径）

> 状态：现行口径（各阶段的实测流水已迁入 log，见文末）｜上游：[ai-decision-chain.md](ai-decision-chain.md)（决策链路）、[test-selfplay.md](test-selfplay.md)（验证口径）
> 下游：`client/src/engine/ai-*.ts`、`client/checks/engine/_audit.ts --arena`

本文回答一件事：**把电脑从「规则打分 AI」抬到「搜索 + 学习 AI」，按什么顺序做、每步怎么验收**。不写论文，只写能落到这套代码里的动作与已测出的边界。

## 1. 先把「更强」定义成可测的数

强度只有一种可比较的口径：**同种子、对调座位的成对胜率** → 换算 Elo。

| 对基线胜率 | Elo 差 | 观感 |
| --- | ---: | --- |
| 55% | +35 | 偶尔赢一手 |
| 64% | +100 | 明显更强 |
| 76% | +200 | 老玩家能感觉到压迫 |
| 91% | +400 | 基本不输 |
| 97% | +600 | 只在极小概率翻车 |

`npm run arena` 是唯一的进度计（口径见 [test-selfplay.md](test-selfplay.md)）：每次改动追加一行到 `.batch/arena-history.jsonl`，把 Elo 画成阶梯。低于 60 局的样本只能做方向初筛，不能进结论；定论至少 200 局；测权重类小效应要 ≥300 种子。两臂必须只差一个变量，座位对调抵消先手优势（先手优势实测远大于旧文档假设，单侧对比会把座位优势误读成补丁效果）。**显著性只看种子级配对区间与配对 p**（同一 seed 两臂相关，不能按 2N 局独立样本算）；种子分开发段（筛选）与验收段（每个补丁只跑一次），流水带 `seedFrom/seedTo` 与 `--hypothesis` 预注册。

单决策层面的第二把尺子是 [test-decision-ab.md](test-decision-ab.md)（同一局面只换根动作，测「这一步对不对」）。

## 2. 现状诊断（已被实验证实的前提）

1. **搜索不改写决策**。`selfplay:review` 的 trace 里完整搜索首选几乎总是规则首选（改写率≈0），加深搜索只是把同一个先验算得更准；2026-11 的成对 A/B 也证明加步数/加采样无增益（默认口径；`macro_blend` 实验把候选叶分归一到先验量纲后可把改写率抬到 14%+，见第 9 节）。
2. **线性价值先验已到平台期**。参与度抬 20–35 倍、动作条件特征、换稠密标签都是负结果；`value_prior` 只在 `--fast`（搜索关）那层可达，真实对局的 `macro_pimc` 分支先命中，先验分支不可达。
3. **单点微调（阈值、分数、留牌权重）在成对 A/B 里是噪声**。`PASS_SCORE`、`NEGATE_THRESHOLD`、`keep_aggro`、单点加分全部停在 50% 附近；它们不改变「AI 是否理解局面」。
4. **测量成本决定实验形态**。`--fast` 是秒级/局，完整搜索是分钟级/局；任何百局级验证只能跑在 `--fast` 上，搜索类改动只做小样本专项并先报改写率。

结论：瓶颈不在算力，在「评估函数分辨力 + 技能覆盖」。当前主线是 **P1 技能覆盖** 与 **规则层的决策类别级改动**（伤害牌目标、弃牌结构等一次改一批决策的方向），而不是继续调常数。

## 3. 阶梯（按性价比排序，每级独立验收）

| 阶段 | 改什么 | 入口 | 预期 Elo | 验收 |
| --- | --- | --- | ---: | --- |
| P0 尺子 | 成对竞技场 + Elo 流水 + 基线对称性 | `_audit.ts --arena`（**已落地**） | — | 空补丁 50%±，`--record` 有行 |
| P1 覆盖 | 逐将审计「技能是否进候选 / 目标是否合法且有利」 | `_general-probe.ts`（**已落地**）+ `ai-respond-*`、`report:generals` | +100～200 | 强制阵容探针，零触发清单归零或分诊入账本 |
| P2 评估 | 8 维线性 → 多族特征 + 重训（含 TD 目标） | `ai-value.ts`、`_value-calibrate.ts` | +150～250 | 新权重在离线 holdout 上 logloss 改善，且竞技场为正 |
| P3 计划 | 单步贪心 → 整回合宏线搜索 | `ai-policy.ts`、`local-ai-play-tail.ts`、`ai-pimc.ts` | +50～100 | 改写率 15–30% 且胜率为正 |
| P4 信念 | 均匀采样 → 手牌后验采样 | `ai-determinize.ts`、`ai-memory.ts`、`hand-tendency.ts` | +100～200 | 定牌不违反公开信息（`publicViolations` 为 0），Brier 优于均匀先验 |
| P5 模型 | 静态乘子 → 逐轮更新的分布 | `ai-memory.ts`、`ai-forecast.ts`、`lethal.ts` | +50～100 | 斩杀判定/无懈价值的翻转点前移且胜率为正 |
| P6 蒸馏 | 搜索结果回灌规则分与价值 | `ai-teach.ts`、`ai-value.ts` | +50/轮 | 每轮竞技场为正，`hashAgg` 只在有意时变 |

顺序不能倒：P2 之前做 P3/P4 是把有偏评估放大成更多次错误决策——2026-11 的实验已经证过一次。

**各阶段当前状态**（细节与数字见 log）：P0 已落地；P1 已收口，结论固化为 `ai-wiring-baseline.ts` + `_wiring-gate-check.ts` 账本（探针不能进 CI，改由数据比对守「新缺口不混进主干」）；P2/P5/P6 的负结论与 P2 后段的权重出货、P4 的 Brier 口径、P7 最小闭环、P8/P9 的评分层探针均已完成实测。**P3 在拿到更便宜的测量手段前不开工。**

## 4. 测量预算与实验纪律

- **先算分叉率，再排实验**：命中数只证明代码被执行，分叉率才证明对局被改变。分叉率 ≥20% 用 200–400 局读方向；5%–20% 用 1200 局；<5% 不要铺样本，先让改动真的改变决策。判断口径与实测（`evidence_decay` 命中 1541 次/局但分叉 0.9%；`NEGATE_THRESHOLD`/`kill_expectimax` 不到 5%）见 log。
- **先算命中数**：每局被问到 <0.5 次的改动不铺大样本；`dodge_hold_face` 全批只命中 70 次，即使偏 3pp 也验不出来。
- **快照切分不能与胜负相关，判定要带按局配对区间**：按种子奇偶切 train/holdout 会让两侧暖方胜率差 30pp，必须按局分组 + 按胜负分层交替分配；小样本的正负号会翻转，判定阈值看 CI 是否跨 0。竞技场的判定同样按种子配对（`pairedSummary`），分段读数（`segments`）只做稳定性观察。
- **筛选与验收不共用种子段**：在同一批种子上反复挑补丁会把噪声挑成结论（winner's curse）；用开发段筛方向、验收段只跑一次，并把 `--hypothesis` 一起写进流水。
- **吞吐口径**：`--jobs=N` 只用于 `--fast` 档（完整搜索档不要高并发，单局会被拖到超时）；`handTendencyOf` 与 `generalHasSkill` 的缓存把单局成本压到秒级且逐 seed `stateHash` 不变；`_audit.ts --arena` 是单进程串行，不受进程级并发收益。并发与吞吐的实测数字保留在 log。
- **规则层改动的代理**：完整档采纳的就是规则首选，所以规则排序的改动可用 `--fast` 成对 A/B 当代理；`macro_pimc` 自身的改动只能上完整档。

## 5. 跨领域借鉴：哪些方案能用，哪些是坑

三国杀是**不完全信息 + 多阵营 + 高随机**的卡牌对局，和围棋/象棋的完全信息博弈差一个信息结构。跨领域搬运要先分族：

- **完全信息搜索（象棋 Stockfish、围棋 AlphaZero）**：只有「叶评估 + 策略先验剪枝」这一层可借，搜索框架本身不适用。P3 的宏线剪枝就来自这里：先有可信的评估，再用先验把 20+ 条候选压到 3–5 条。
- **PIMC / 定牌 MCTS**：这是本仓库现在走的路，也是公认的坑。不完全信息下它有两个已知失效模式——**策略融合**（各自定牌的世界里都按「我知道全部牌」最优，合起来互相打架）和**非局部性**（信息集内的兄弟局面被当成独立世界分别评估）。这正是「改写率 0%、加深无增益」的理论解释。**结论：不要在 PIMC 上加采样，要换信念层。**
- **CFR 族（德州扑克 Libratus/DeepStack、无限制注）**：适用于「信息集 + 反事实价值」的框架，是 P4/P5 的正解方向；但完整 CFR 在多阶段 pending 的树上跑不动，只借两件事：**按信息集聚合价值**、**用信念分布而不是单点采样**。
- **自对弈值网络（斗地主 DouZero）**：动作价值网络 + 自对弈，不做信念显式建模，靠分布鲁棒吃掉不确定性。可借的是「直接用自对弈结果拟合价值」，本仓库 `_value-train.ts` 已有雏形。
- **麻将 Suphx**：全局奖励预测 + 运行期策略自适应 + 教师引导。可借的是「**用最终胜负当标签、按局面分桶校准**」，对应 P6 的蒸馏与 `ai-teach.ts` 的分桶残差。
- **炉石 / LoR 类卡牌 AI**：主流做法是策略网络 + 宏动作抽象（把「打哪张牌、指谁」压成 macro action），这和 P3 的 `MACRO_KINDS` 同构，证明宏动作抽象是这类游戏的标准解法而不是权宜之计。

一句话：**P2 学评估、P4 换信念、P6 蒸馏循环，是三个领域的公共解；PIMC 加采样是本地已经踩过的坑。**

## 6. 仓库内其他模式的复用

各模式（统率三军 / 欢乐成双 / 斗地主 / 肉鸽 / 塔防）的 AI 目前各自一套规则，能复用的是三类东西：

- **度量设施（全模式共用）**：竞技场、Elo 流水、Wilson 区间、批量自对弈驱动。塔防已经有参数拟合产物（`reports/` 的 td-weights），说明「离线拟合 → 上线 → 成对验收」这条流水在别的模式里跑通过，可以直接搬成通用脚本。
- **长程规划能力（肉鸽 → 三军）**：`roguelike-run.ts` 的 `chooseSkill` / `chooseTactic` 是「整局视角下的节点选择」，正是三军缺的「跨回合计划」。把它抽象成通用的「局面价值 + 长程折扣」，就是 P3 的上层。
- **出牌分解（斗地主 → 三军）**：斗地主的手牌拆解（一手牌打成几手）与三军的「这回合打几张」同构，可复用其组合枚举，作为 P3 宏线的候选生成器。
- **不可复用的部分**：选将与标签体系（`tag-score` / `position-score`）是三军/成双专属；塔防的波次与商店经济不进牌局 AI。

## 7. 牌价跟着目标走（不跟着牌面走）

静态留牌值是「这张牌留在手里值多少」，它不知道怎么被花出去。同一个技能在两种目标下该交不同的牌：

- **这回合要打伤害**（能砍到残血敌人、且没人打得穿自己）：多余的桃、无懈是合理的支付料，留一张桃保命、留一张无懈挡关键锦囊就够，第 2 张起该让位给能打出去的杀与伤害锦囊。
- **这回合被压着打**（`hpPressure > 0`）：反过来，杀与武器先让路，闪和桃按满分留。

实现口径（`ai-keep-context.payCostList`）：只在 `killWindow && hpPressure === 0` 时对「第 2 张起」的桃（−24）/ 无懈（−18，且队友没有待解的延时锦囊）贬值，其余情形按静态底价。刻意只贬多余份，避免出现「为了支付把桃交光」。

这类改动是**判据变动**，对称竞技场（两边同一套 AI）测不出增益，要用旧代码 worktree 做 A/B 才给结论；在拿到 A/B 之前，只把它用在单个技能的选牌分支（爵制首发），不铺到通用支付层。铺开尝试（`pay_intent` / `junk_line_70` / `keep_ctx_play`）均因测量面不足或无效应而默认关闭，实测见 log；两层结构（`keepBaseValue` + `keepObjectiveDelta`）与开关留作底座。

## 8. 纪律（每级都适用）

- 一个根因一条断言：改完必须有一条「修复前会失败」的检查，否则等于下次重做。
- 一次一个补丁、一次一个假设；方向初筛 60 局，定论 ≥200 局。
- 只调常数不改判据时 `hashAgg` 不应变；变了就说明动到了判据。
- 搜索/评估类改动必须同时报「改写率」与「成对胜率」：改写率涨而胜率不动 = 评估有偏在放大噪声。
- **开关必须先登记证据**：新增一个默认关闭的 `ExperimentName`，要么在 30 天内出现在 `checks/` 或 `scripts/` 的某次开/关里（= 真在做 A/B），要么进 `src/engine/ai-experiment-graduation.ts` 的 `UNEXERCISED_EXPERIMENTS` 待删清单。两者都不做，`_ai-experiments-check` 会直接红——这条是用来防「开关越堆越多、一半从没被打开过」的。

## 9. 教师-学生（特权信息蒸馏）

思路：让搜索「看得到牌堆与对方手牌」的老师先出策略，再让只拿公开信息的学生逼近老师；两边都跑前瞻搜索（不是模仿规则首选）。

- **教师开关** `teacher_vision`（默认关闭，`ai-variant.ts`）：打开后 `determinizeUnknown` 直接返回，搜索的采样世界就是真实世界（牌堆顺序与敌方暗牌原样），于是 `PlayTrace.search.details` 的 `median` / `score` 就是老师对每个候选的 Q。
- **动作内隐藏不放宽**：拆/顺等「从背面手牌里挑一张」的候选仍由 `knownHand` 的公开明牌生成，教师也只能盲选；教师学不到、学生也拿不到的信息不进训练。
- **学生侧只吃公开量**：局面向量 `valueFeatures` 必须对「同一批未知牌在牌堆与敌方手牌之间怎么分」保持不变（`_teacher-checks.ts` 守护）。牌堆密度两维改读 `ai-memory.poolView` 的未知牌池，不再直接数 `state.deck` 的牌面。
- **采集**：`npm run teacher:trace -- --from=<seed> --count=<n>`（`checks/engine/_teacher-trace.ts`，完整搜索档，单局耗时与 `selfplay:review` 同量级）。每条出牌决策落一行 `TeacherDecision`（`ai-teacher.ts`）：公开 `prior` + 候选 `median/score` + 老师首选与分差。分差 < `TEACHER_MIN_MARGIN` 视为平局，不产标签。
- **价值蒸馏**：`npm run teacher:fit`（`checks/engine/_teacher-fit.ts`）。每行取老师估值 `qBest`（候选有限 `median` 的最大值，叶分），先在训练局上做 Platt 校准 `p = sigmoid(a + b·qBest/LEAF_SCALE)`，再以 `p` 为软标签训练 `ai-value.ts` 的 34 维线性模型；同一批行同初值再训一个整局胜负对照模型。`--traces=` 可逗号分隔多个批次目录，按种子去重。门禁：train ≥ 400 行、holdout ≥ 200 行，软标签模型 holdout log-loss 相对现值与胜负对照都改善 ≥ 2% 才打印候选权重（不自动改 `VALUE_WEIGHTS`）。`--min-train/--min-holdout` 只用于冒烟，覆盖阈值时结论标为不作数。
  - **已实测结论（未过门）**：老师 Q 校准后对真实胜负的 log-loss 明显好于常数基线（约 0.51 vs 0.65），但仍弱于直接用整局胜负拟合的公开特征模型与现值（约 0.41 / 0.49）；用它当软标签训出的权重在 holdout 上反而更差。原因：Q 是叶评估量纲（终局 ±10000 尖峰 + 叶分结构偏置），绝对校准差；老师的价值在**同一局面下候选的相对排序**，不在局面绝对估值。价值软标签路线到此为止，不重开这条。
  - **动作偏好蒸馏为什么没有开工（数据否定）**：34 局 918 行出牌决策里，老师首选（`score` 最大）与规则首选（`prior` 最大）**915 行一致（99.7%）**，仅 3 行分叉；`chosenKey ≠ teacherKey` 只有 7 行。原因是结构性的：`macroScore = prior + clamp(median / 10, ±20)`，而候选 `median` 与 `prior` 的排序 Spearman 均值 **−0.64**（叶评估对出牌/耗牌有偏），`argmax(median) ≠ argmax(prior)` 有 180/901 行，却被 ±20 夹紧与 `MACRO_MARGIN=8` 挡住翻不动最终选择。老师首选 ≈ 规则首选，直接学「老师选哪个动作」的监督信号近乎为零，这条路线不成立。
  - 采集建议：单局长游戏（>700 步）在完整搜索档可能卡几十分钟，批量采集加 `--max-steps=700`。
- **前提检验：老师是否真的更强（成对 A/B）**。补丁 `{"experiments":{"teacher_vision":true}}`，`_audit.ts --swing` 完整搜索档，种子 4500–4507、每种子两臂（补丁在暖 / 在冷各一局），共 16 局（`client/.batch/arena-tv/`，分片合并脚本 `.batch/merge-tv-swing.ts`）。`exp:teacher_vision` 命中 5434 次（`determinizeUnknown` 里 `noteExperiment('teacher_vision')` 补记命中，否则开关补丁会被判成「未命中 / inconclusive」）。结果：8 个种子的胜者全是暖方，两臂 8 胜 8 负、成对胜率 50%（暖方全胜时配对设计没有分辨力），**分叉率 0/8 = 0%**；仅 3/8 局步数被改写（4501 193↔163、4503 236↔239、4505 175↔191）。按第 4 节纪律分叉率 <5% 不铺大样本。结论：问题不在「学生拿不到老师的信息」，而是**老师自己也不比学生强**——特权的牌堆 / 暗牌视野改变不了搜索结果，这条路的前提不成立。
- **策略蒸馏**：`teacherTarget`（分差 ≥ `TEACHER_MIN_MARGIN`）已就绪，但学生信息集对应多个隐藏状态，单次真实隐藏状态下的老师 Q 有偏；标签应为「同一公开局面下多个隐藏状态的平均老师 Q」，信念平均尚未开工。在上面两条负结论前提下（老师不更强、老师首选≈规则首选）不建议继续投入。
- **让搜索能改写决策的 `macro_blend`**（已毕业，默认开；`ai-variant.ts`）：不是放宽 `MACRO_CLAMP`——891 行轨迹统计显示候选中位叶分首选-次选差中位数是 0（p90 仅 4.4 叶分 ≈ 0.44 规则分），而先验首选-次选差中位数 36 规则分，夹紧放到 ±200 离线改写率也只有 1.8%。改为把候选 `median` 按行内跨度归一到 [0,1] 再乘 `MACRO_BLEND_W = 60` 叠到先验上（`ai-pimc.ts` 的 `macroBlendScores`；叶分全同则退回先验，median 缺失不加分），粗筛 focus 与最终选择共用该分数；命中由 `noteExperiment('macro_blend')` 记分母，`exp:macro_pimc` 记实际改写次数。
  - **实测（100 种子 / 200 局，完整搜索档成对 A/B，种子 4600–4699，分 5 批 25 个分片，`.batch/arena-mb*`，合并脚本 `.batch/merge-mb-all.ts`）**：改写率 318 / 2312 = **13.8%**（原口径 0.1%），分叉率 20 / 100 = **20.0%**，处理组 114 胜 86 负（**57.0%**，配对 95%CI 53.0–61.0%，p = 0.003，Elo +49）；补丁在暖方 65 胜 35 负 / 在冷方 49 胜 51 负（快档空补丁探针的基线暖方胜率约 62.5%，改后暖、冷两侧都上行）。分段 4600–4624 56.0% / 4625–4649 64.0% / 4650–4674 56.0% / 4675–4699 52.0%，四段全为正。按第 1 节口径 200 局已到定论下限，已把默认口径切到开（`experimentOn(aiFaction, 'macro_blend', true)`，保留开关可回滚：补丁里写 `macro_blend: false` 即走旧 `macroScore`）。
- **`macro_blend` 默认口径下重测教师视野（`teacher_vision` 成对 A/B）**：对照组＝默认（`macro_blend` 开、`teacher_vision` 关），处理组在默认上加 `teacher_vision`，补丁仍是 `.batch/teacher-vision-patch.json`；完整搜索档，每种子两臂，种子 4700–4799 共 **100 种子 / 200 局**（与 `macro_blend` 同样到第 1 节口径的 200 局定论下限）。前 8 个种子（4700–4707）无界（`.batch/arena-tv2/`），其余 92 个种子（4708–4799，`.batch/arena-tv2b/part-0..24`）各分片加 `--max-steps=700`（无界时单局 >700 步会卡 50 分钟以上）；到步数上限判 draw 的 3 局（4708 暖、4715 冷、4798 暖，`failures=3`）计入总局数不计入已决。合并脚本 `.batch/merge-tv2-all.mjs`。
  - **实测**：处理组 **103 胜 94 负 3 平 = 51.5%**（已决 103/197 = 52.3%，精确二项双侧 p = 0.57，Elo +16，95% CI 约 45.3%–59.3%）；按座位 暖 48 胜 50 负 2 平 / 冷 55 胜 44 负 1 平——两侧不再同向，暖侧已回到 50% 附近。**分叉率 26/100 = 26.0%**（15 双胜 / 11 双负，配对符号检验 p ≈ 0.56），其余 71 个种子两臂一胜一负（split），另 3 个种子有一臂到步数上限判 draw。命中：`exp:teacher_vision` 98838 次、`exp:macro_blend` 5683 次、`exp:macro_pimc` 实际改写 622 次。阶段读数：前 16 种子 18 胜 12 负 2 平（56.25%）→ 32 种子 53 胜 41 负 2 平（55.2%）→ 48 种子 98 胜 91 负 3 平（51.0%）→ 100 种子 51.5%，扩样后回落到随机水平。
  - **结论**：`macro_blend` 确实让「全信息视野」改出动作（分叉率从 4500–4507 的 0% 升到 26%，改写 622 次），但这些改写**不带来净胜率**（51.5%，p = 0.57）——老师并不比学生强这个前提在默认口径下依然不成立，且这次是 200 局定论量级的样本。教师-学生蒸馏仍不建议继续投入。
  - 记录：默认口径下另跑了 `check:selfplay:fast`（20 局 0 失败，`hashAgg=32919b4286b585ce`；fast 档 `macro_pimc:false`，不进 `macroBlendScores` 分支，哈希不受默认翻转影响）与 `_regression.ts` 6 例（全部正常终局）。
- **`macro_evidence`（默认开，取代 `macro_blend` 的改写口径；实验名 `macro_evidence`）**：把 `macroBlendScores` 的行内 min-max 换为 `macroEvidenceScores`（`MACRO_SIG_Z=1.645` 显著性门槛 + `delta/MACRO_UNIT=10` 折回规则分、封顶 60），让默认宏动作 PIMC 在考题 6变体 / 8 / 9变体 / 26 / 27 上回到规则层首选（`_checks-ai-b.ts` 默认搜索 exit 0，详见 CHANGELOG F-1272）。**实测（26 种子 / 52 局探针，完整搜索档，种子 5000–5025，`--max-steps=700`，补丁 `.batch/macro-evidence-baseline-patch.json` 关 `macro_evidence`+`macro_blend` 作规则基线，13 分片 `.batch/arena-me/part-0..12`，合并脚本 `.batch/merge-me-ab.ts`）**：默认 `macro_evidence` 侧 25 胜 25 负 2 平 = **50.0%**（p=1.000），**分叉率 0/26 = 0.0%**，命中 `exp:macro_evidence` 820 次而 `exp:macro_pimc` 实际改写仅 3 次 = **0.4%**；按第 4 节「分叉率 <5% 不铺大样本」停在这批。结论：证据门槛把改写压到近乎为零，默认行为与规则层一致，但**尚未证明优于规则层**（旧 `macro_blend` 相对规则基线的 57.0% 未保留）；要提升强度需要降低 PIMC 评估方差 / 改进搜索，而不是放宽门槛。旧 `macro_blend` 保留作 `macro_evidence:false` 的回退口径。
- **配对证据实验 `macro_paired`（默认关）**：`ai-pimc.ts` 的 `macroPairedScores` 用同一采样世界的逐世界配对差（`d = 候选 − 先验首选`，要求共同世界 ≥ `MACRO_PAIRED_MIN=8`、变数世界 ≥2、`mean > 1.645·sem`）替代独立中位数标准误，按 `MACRO_UNIT` 折回规则分、封顶 60。**实测（26 种子 / 52 局探针，完整搜索档，种子 5100–5125，`--max-steps=700`，补丁 `.batch/macro-paired-off-patch.json` 关 `macro_paired` 作对照，13 分片 `.batch/arena-mp/part-0..12`，合并脚本 `.batch/merge-me-ab.ts`）**：默认（paired 开）侧 27 胜 25 负 = **51.9%**（p=1.000，配对 95%CI 50.0–55.8%，Elo +13），**分叉率 1/26 = 3.8%**（<5%，按纪律不铺大样本），`exp:macro_paired` 693 次、实际改写 `exp:macro_pimc` 7/1397 = **0.5%**（独立口径 0.4%）。结论：配对差抵消世界方差后改写率几乎不变，瓶颈不是方差而是「显著证据折算后仍只有零点几到几规则分，跨不过先验差 + `MACRO_MARGIN=8`」；`macro_paired` 保持默认关，下一步应提升叶评估信号强度（或重新审视量纲与 margin），而不是继续加采样。
- **叶评估 / 对手模型的两次探针（均未转正）**：`leaf_features + opponent_expectimax`（种子 5200–5209，10 种子 / 20 局，`.batch/arena-lo`）：`exp:opponent_expectimax` 命中 1652 次、`exp:macro_pimc` 改写 0/496、分叉率 0/10 → 只开对手响应节点与残局/行动方叶项没有提升信号。`leaf_value_model`（公开特征校准胜率叶评估，1 点体力约 90 叶分，对比结构叶分 12 叶分；种子 5210–5219，10 种子 / 20 局，`.batch/arena-lvm`）：`exp:leaf_value_model` 命中 306 次、改写 6/622 = 1.0%、分叉率 4/10 = 40%，但**处理组（叶模型）仅 8 胜 12 负（40%，默认侧 60%，p=0.625，Elo −70）**；扩样到种子 5220–5245（26 种子 / 52 局，`.batch/arena-lvm2`）：叶模型处理组 24 胜 28 负 = **46.2%**（默认侧 28 胜 24 负 = 53.8%，p=0.500，Elo −27），分叉率 2/26 = 7.7%，改写 14/1374 = 1.0%；两批合并 72 局处理组 32 胜 40 负 = 44.4%。信号强度确实把分叉率抬起来，但当前校准的 `leaf_value_model` 方向偏负、无正收益，保持默认关，不再扩样；若继续此线必须先校准叶评估偏差，而不是继续放大量纲。
- **把 `macro_blend` 的经验推广到响应分支：`respond_blend`（实验开关，默认关；两个口径都已判 REJECT，代码现为口径 2）**。响应分支是「当前动作 / 放弃」二选一，min-max 归一化只剩 0 与 60 两档——而规则先验分是「出闪 88 vs 放弃 12」（差 76 > 60−8），照搬会让搜索永不改写（等于关掉 `respond_rollout`）。先后试过两个口径：
  - **口径 1（按先验差缩放门槛，已判 REJECT，代码已换成口径 2）**：`respondBlendNeed(baseMargin, priorGap) = baseMargin + max(0, priorGap)`（`local-ai.ts`）；先验分取 `traceCandidates` 里 `${pendingType}:card` 与 `${pendingType}:decline` 的规则分（出闪 88 / 放弃 12 → 门槛 12+76 = 88 叶分；杀响应 82/10 → 84）；无懈分支把 `|negateValue − negateThreshold|` 当额外边际传给 `decideNegateByValue(..., extra)`。`RespondSearch.need` 记下当次门槛。
    - 探针（`.batch/diag-respond-search.ts`，种子 4700–4701 完整搜索档，双开）：响应前瞻 11 次、改写 0/11（原口径同两局 7 次、改写 1/7，该 1 次 margin 16 < 88）；叶分差 p50=16、p75=27、max=81，全部低于 need（84/88）。
    - 实测（100 种子 / 200 局，完整搜索档成对 A/B，种子 4800–4899，25 个分片 `.batch/arena-rb/part-0..24`，补丁 `.batch/respond-blend-patch.json`，合并脚本 `.batch/merge-rb-all.mjs`）：处理组 **96 胜 104 负 = 48.0%**（精确二项双侧 p = 0.62，Elo −14，Wilson 95%CI 约 41.1%–54.9%）；按座位 暖 54 胜 46 负 / 冷 42 胜 58 负；**分叉率 14/100 = 14.0%**（5 双胜 / 9 双负，配对符号检验 p ≈ 0.42），86 个种子两臂一胜一负，0 平 0 失败。命中 `exp:respond_blend` 541 次、`exp:respond_rollout` 116 次（每局 0.58，对比 `arena-mb*` 默认门槛 12 的 183 次 / 0.92）、`exp:negate_rollout` 38 次（对比 52 次）。小样本探针的「0/11」太小：口径 1 不是完全关掉，而是把响应改写压到叶分差远大于先验差的少数局面（约少四成）。
    - 结论：判 **REJECT**——把响应改写压掉之后成对胜率 48.0%，与默认 50% 无差异（p = 0.62）、点估计还略负。
  - **口径 2（响应期采样标准误做显著性门槛，现行实现）**：响应期两侧各有 `RESPOND_SEARCH_SAMPLES`（28）个采样世界，改用 `medianStandardError`（MAD 估计，`ai-pimc.ts` 导出）代替写死的 12 叶分门槛：`respondSignificanceNeed(seCurrent, seAlt) = RESPOND_SIG_Z · hypot(seCurrent, seAlt)`，`RESPOND_SIG_Z = 1.645`（单侧 95%，与 `sequentialStop` 同口径）；`sampleMedianStats` 同时返回两侧中位数与标准误；标准误不可用（样本 <4 → `Infinity`，或 `NaN`）时退回 12 叶分；标准误为 0（采样无分歧）时门槛为 0。无懈分支：规则判「打出」用 sig 门槛代替 12，规则判「保留」取 `max(PASS_OVERRIDE_MARGIN=20, sig)`；新入口 `decideNegateByThreshold(current, play, pass, margin)`，旧 `decideNegateByValue(..., extra)` 保留为 `12/20 + extra`。`RespondSearch.need` 记下当次门槛。
    - 探针（`.batch/diag-respond-search.ts 4700,4701 blend`，完整搜索档、双开）：响应前瞻 11 次、改写 0/11；当次 need 分布 17.5–73.9（中位约 21.5），比写死的 12 高——同两局原口径会翻 1 次（step 92 margin 16 > 12），口径 2 的 need=21.5 不翻。
    - 实测（100 种子 / 200 局，完整搜索档成对 A/B，种子 4900–4999，25 个分片 `.batch/arena-rb2/part-0..24`，补丁仍为 `.batch/respond-blend-patch.json`，合并脚本 `.batch/merge-rb-all.mjs .batch/arena-rb2`）：处理组 **99 胜 100 负 1 平 = 49.5%**（已决 99/199 = 49.7%，精确二项双侧 p = 1.00，Elo −2，Wilson 95%CI 42.6%–56.4%）；按座位 暖 53 胜 46 负 1 平 / 冷 46 胜 54 负；**分叉率 1/100 = 1.0%**（0 双胜 / 1 双负，种子 4933；98 个种子两臂一胜一负；种子 4912 有一臂到 700 步上限判 draw，`failures=1`，计入总局数不计入已决）。命中 `exp:respond_blend` 537 次、`exp:respond_rollout` 162 次（每局 0.81，默认门槛 12 的 `arena-mb*` 是 183 次 / 0.92）、`exp:negate_rollout` 48 次（对比默认 52 次）。分段 4900–4924 50.0% / 4925–4949 48.0% / 4950–4974 50.0% / 4975–4999 50.0%，四段全在 50% 附近。
    - 结论：判 **REJECT**——门槛换成「1.645 × 合成采样标准误」（探针中位约 21.5）后，改写 162 次只比默认门槛 12 的 183 次少一成多（被改写的响应局面叶分差多数远大于门槛），分叉率仅 1.0%，成对胜率 49.5%（p = 1.00）与默认无差异。口径 1（48.0%）与口径 2（49.5%）指向同一结论：响应分支的前瞻改写（`respond_rollout`）本身不产生净胜率，`respond_blend` 保持默认关。
- **决策级探针：知道对方手里是【桃】，全知视野也改不动这一手（`checks/engine/_teacher-probe.ts`）**。不跑整局，只摆一个一步决策——AI（张飞，出牌阶段）手牌【过河拆桥】+【杀】，敌方 1 血 1 张背面手牌（【桃】/【闪】对照），比对 `teacher_vision` 开/关的当选与候选：
  - 手牌 = 拆 + 杀：规则层直接 `dismantle:91` vs `slash:56`（分差 35 > `MACRO_REP_SPREAD=12`，候选只留下 1 条宏线代表）→ **`trace.search = null`，根本没进宏动作搜索**；开/关 `teacher_vision` 选出同一个 `dismantle`，候选分毫不变。敌方暗牌是桃还是闪，读数也一样。
  - 手牌 = 拆 + 无中 + 杀：规则层直接选 `draw_two:210`（拆 91 / 杀 56），同样分差过大未进搜索，开/关 `teacher_vision` 结果相同。
  - 结论：`teacher_vision` 唯一的生效点是 `determinizeUnknown` + 宏动作搜索，而搜索只在规则层前两名分差 ≤12 时才启动。像「知道对方有桃 → 先拆」这种规则层已经拉开断崖分差的局面，全知视野连入场机会都没有——不是被 `MACRO_MARGIN=8` 门槛挡掉，而是搜索没被调用；要让它管用，得先把这类高确定性判断做成规则层/特征层的输入（或放宽入搜索的条件），而不是指望 `teacher_vision` 自己去改。
- **信念层 `ai-belief.ts` + 「敌方可能有桃」显式输入**（衔接上一条探针结论）：把公开信息下的后验摊平成可调用的函数，不做成搜索。`seatBelief`（`guessHand` 的薄封装：pSlash / pDodge / pPeach / pNegate / pWine / expectedPeach / knownPeach / knownRatio / unknown）、`saveChance`（目标阵营存活且手牌 > 0 的成员里至少有一颗桃，`groupAtLeastOne` 无放回联合估计；`lethal.ts` 的 `rescueChance` 复用同一实现）、`enemyTeamPeachChance`、`likelyPeachHolders`（敌营按 P(桃) 降序、同分按座位、空手不入榜）。两块显式输入：
  - **规则层** `belief_peach_guard`（实验开关，默认关；`local-ai-play.ts`）：存在「`lethalOf` 判可斩杀 + `saveChance ≥ PEACH_GUARD_SAVE_CHANCE`（0.4）」的敌人时，取消【杀】的“先杀逼闪”加分，拆桥 / 顺手优先选 `likelyPeachHolders()[0]`，`strategic` 加 `round(PEACH_GUARD_BONUS × chance)`（120，与 `KILL_WINDOW_BOOST` 同量级）；触发时 `noteExperiment('belief_peach_guard')` 记命中（`check:swing` 的测量面）。拆 / 顺仍打背面手牌（赌运气拆到），不是拆明牌。门槛 0.4 与加分 120 是启发式，尚未过 A/B 校准；3 种子成对 swing（种子 1000–1002，6 局）2 胜 4 负、分叉率 1/3，不构成结论。
  - **特征层** `foe_team_peach_risk`（`ai-value-public.ts`，`PUBLIC_VALUE_FEATURES` 在 `foe_negate_risk` 之后，index 11）：`enemyTeamPeachChance` 做 `clampUnit` 后入向量；`VALUE_WEIGHTS` 末尾补 0（20 维），当前只算特征不改行为，权重留给 `teacher:fit` / 校准。
  - 断言：`checks/engine/_belief-checks.ts`（已登记）14 条——后验联合估计、开关关→开在可斩杀且后验 ≥0.4 时从 `slash` 翻成 `dismantle[桃持有者]`、不足 0.4 不翻、明牌桃抬升后验、`foe_team_peach_risk` 对敌营暗牌互换不变。决策探针 `checks/engine/_belief-peach-probe.ts`（仿 `_teacher-probe.ts`）。
- **availability-aware ISMCTS 原型（`ismcts_root` 升级，仍默认关）**：原实现每个节点只维护一套全局 `untried` 动作，别的世界里合法、本世界不合法的动作混在树里，导致某个世界永远选不到自己的动作。改为按进入节点的世界 `choices` 展开：fresh 候选按先验降序（同分 key 字典序）；无 fresh 时只在本世界合法且有子节点的候选里做 UCB1（同分先验→key）；apply 失败且是新建节点则删空节点并 break，已有子节点保留。`ai-sim.ts` 的 `ismctsSearch` 加 `pendingChoices` 缓存（`choices()` 枚举 `deepMacroChoices` 后 `apply()` 复用同一列表，`sample()` 清空）。`_checks-ai.ts` `[信息集树]` 段新增 2 条断言（两世界各有不同合法动作用 alpha / beta，旧实现 beta 永远进不了树）。
- **验收**：价值权重先过 `teacher:fit` 的 holdout 门，再过竞技场成对 A/B；看胜率，不看「与老师一致率」。

- **叶评估权重校准复核（_value-calibrate，fast 档）**：为确认 `leaf_value_model` 偏负是否来自权重偏差，用 `_value-calibrate.ts` 重采样本、按局留出集检验。80 局（train 734 / holdout 696，日志 `client/.batch/out-calib80.txt`）：现值 holdout log-loss 0.5578 / 准确率 68.25%，拟合 0.5464 / 70.55%，相对改善 0.90%（CI −9.67%～10.94%，未达 2% 门）；Platt 温度 1.32 → 重标定 0.5748（相对 −2.24%，CI −7.54%～3.65%），REJECT。扩到 300 局（train 2515 / holdout 2548，日志 `client/.batch/out-calib300.txt`）：现值 0.5531 / 69.00%，拟合 0.5529 / 70.09%，相对改善 0.03%（CI −3.11%～4.99%），判保持现值；Platt 温度 1.315 / 截距 +0.03 → 重标定 0.5656（相对 −2.18%，CI −4.40%～0.66%），REJECT。当前权重仅轻度过度自信（温度约 1.31），但重标定不改善 log-loss；两次拟合系数方向不稳（alive_diff 2.28→1.07、hand_diff 0.86→2.08、equip_diff 0.61→1.75），80 局噪声大、300 局下拟合也不显著优于现值。结论：该 35 维公开特征线性模型的权重已接近上限，`leaf_value_model` 的负收益不能靠改 `VALUE_WEIGHTS` 或 Platt 挽回，源码 `VALUE_WEIGHTS` 保持不变（CHANGELOG F-1286）。
- **价值特征建模修正（NaN + low_hp_diff）**：扫描 30 局快速自对弈的 4488 个快照发现 `hand_per_hp_gap` 有 540 次（12.1%）为 NaN（己方全员阵亡时 `ourHp = 0` → `ourHand / ourHp` 0/0），整条 `valueLogit` 失效、`_value-calibrate` 整行丢弃；同时 `low_hp_diff` 原定义 `(myLowHp - foeLowHp)/3` 正值表示我方残血多（越大越糟），却被放在 `NON_NEGATIVE_VALUE_DIMS`，系数恒被压 0。已在 `ai-value-public.ts` 给分母加 `Math.max(1, ourHp)`、在 `ai-value.ts` 翻转为 `(foeLowHp - myLowHp)/3`；`_value-checks.ts` 增 3 条断言。重跑 300 局快速校准（种子 2000–2299，`.batch/out-calib300-fix.txt`）：样本 5063 → **5643**，`low_hp_diff` 拟合系数 **+0.7004**，但留出集现值 0.5681 / 拟合 0.5688（+0.13%，CI −2.75%～4.09%）、Platt 温度 1.31 重标定 0.5792（−1.86%，CI −3.81%～0.51%），仍判保持现值。另在另采 300 局（种子 3000–3299）上试了 8 维交互/非线性特征（`alive²`、`hp²`、`hand²`、`alive×hp`、`alive/hp/hand×tempo`、人数领先二值）一起重拟合，留出集仅 +0.19%（CI −8.39%～6.45%），不新增特征；把结构叶分拆成 13 个组件重拟合（100 局种子 3700–3799）留出 AUC 0.712，也低于旧叶分 0.727 / 价值模型 0.752，结构叶分不改（CHANGELOG F-1287，编号以当次写入为准）。
- **小步探针：价值 MLP 无收益，信念层桃后验校准离线有效但未接入默认决策**：
  - `checks/engine/_value-mlp-probe.ts` 在 300 局快速自对弈快照（5062 行）上比较现线性 `VALUE_WEIGHTS`、重拟合逻辑回归与 1 隐藏层 MLP；现线性 holdout AUC 0.872，重拟合 0.840，MLP 强正则后 0.830–0.840（无正则 50 轮 logloss >1.0 过拟合），未超过现线性模型。近端不启用神经网络价值模型，需更大样本或候选级训练标签。
  - `checks/engine/_belief-mlp-probe.ts`（单座位：100 局种子 6000–6099 + 300 局种子 6100–6399）与 `_belief-team-probe.ts`（阵营：200 局种子 6500–6699）发现现有 `guessHand`/`teamResource` 的桃后验明显低估：单座位 300 局基线桶均值 0.118/实际 0.288、0.281/实际 0.468；阵营 200 局桶均值 0.500/实际 0.796。小逻辑回归重标定后留出集显著改善：单座位 16 维 logloss 0.7243→0.6316、Brier 0.2551→0.2210、acc 61.5%→63.8%（8 维端口模型在独立 100 局 logloss 0.6793→0.6189、Brier 0.2378→0.2162）；阵营 logloss 0.6786→0.6143、Brier 0.2436→0.2134、acc 58.1%→67.7%。
  - 已把 8 维逻辑回归接入 `ai-belief.ts` 的实验开关 `belief_ml_calib`（默认关；`seatBelief.pPeach` / `saveChance` / `enemyTeamPeachChance`，明牌桃与无未知牌保持 0/1），`_belief-checks.ts` 增 7 条断言。完整搜索档成对 A/B（26 种子 / 52 局，种子 5300–5325，`.batch/arena-bmc2`）：实验侧 26 胜 26 负 = 50.0%，配对 95%CI [32.1%, 67.9%]，p=1.000，分叉率 0/26 = 0.0%，命中 `exp:belief_ml_calib` 2430 次。原因是当前接线只挂在实验门控路径（`saveChance` 经 `responseOdds` 仅在 `kill_expectimax` 开时生效、`foe_team_peach_risk` 权重为 0、seat pPeach 只经 `likelyPeachHolders`/默认关的 `belief_peach_guard`），默认走子未变；`belief_ml_calib` 保持默认关，下一步需接入默认决策路径（CHANGELOG F-1297）。
  - 组合 A/B（`belief_ml_calib + belief_peach_guard`，完整搜索档，种子 5400–5425，`.batch/arena-bmg`）：27 胜 25 负 = 51.9%，CI [50.0%, 55.8%]，p=1.000，分叉 1/26，`exp:belief_peach_guard` 仅命中 14 次，仍不显著；guard 触发面太窄，无法把校准转成胜率。
  - 候选级/动作级训练信号首探（`checks/engine/_candidate-model-probe.ts`）：以冻结决策基准 `decision-bench-v2-baseline.json` 的逐候选推演均值作为动作级标签，特征取规则分 + `actionFeaturesOf` 6 维动作特征 + 动作类别 one-hot，按局 5 折交叉验证（207 个多候选决策点、555 条候选行）训练 pairwise logistic 排序模型。结果：纯规则分基线 regret=51.22、top1=137/207；各 L2 强度（0.001–10）下学习模型 regret=103.56–137.51、top1=107–112/207，均明显差于规则分，且改动 70–74 个决策点。结论：在当前 6 维动作特征与样本规模下，候选级线性模型无法替代规则先验；不接入默认决策，后续需更大规模候选级数据或把候选模型限定为搜索准入/特定宏线的先验补充。
  - 四类关键牌探针 `checks/engine/_belief-kinds-probe.ts`（种子 7000–7149 全新 150 局，24,776 行）：`dodge` 与 `peach` 后验明显失准，`slash` 轻度改善（ll 0.6328→0.6172），`negate` 16 维逻辑回归严重过拟合（ll 0.3504→0.6074，不可用）。`dodge` 基线 ll 0.7277 / Brier 0.2585 / acc 55.4%；全 16 维模型 0.6416 / 0.2257 / 62.4%；7 维公开量端口 `PORT_DODGE`（handSize、unknown、knownRatio、pDodge、enemyHands、deck、enemyHp，全部可在 `guessHand` 内取得）0.6414 / 0.2256 / 62.7%，几乎等于全特征。已把该 7 维模型接入 `guessHand` 的 `atLeastOne('dodge')` / `atLeastOneKey('dodge')`（`belief_ml_calib` 门控；未知牌=0 或确定值 0/1 不校准），并修正桃/阵营桃校准里行动者取 `generals.find(playerId)` 会落到同阵营第一名而非当前行动武将的偏差。`_belief-checks.ts` 增 2 条断言（开：pDodge 被校准且 `handDodgeChance` 同口径；关：与旧口径一致）。完整搜索档成对 A/B（26 种子 / 52 局，种子 5500–5525，`.batch/arena-bmd`）：实验侧 24 胜 28 负 = 46.2%，CI [40.4%, 50.0%]，p=0.500，分叉 2/26（整对输 2），命中 `exp:belief_ml_calib` 9705 次。离线校准指标大幅改善，但胜率未提升（方向偏负、样本内不显著），`belief_ml_calib` 保持默认关；说明单点后验校准即使接进默认决策路径，也不足以转化为整局胜率，后续应转向候选级/动作级训练信号或与搜索结合的改进。
- **未采纳策略开关清查（F-1332，2026-12-31）**：用户要求复核「单条微改进被整局噪声淹没」的假设，把立项以来未采纳的默认关开关打开后与更早规则电脑对弈。审计 45 个 `ExperimentName`（14 默认开、2 被分支遮蔽、1 仅计数、29 默认关/未生效）；其中 14 个 fast 档可生效开关（`value_prior`、`belief_calibrate`、`belief_ml_calib`、`belief_peach_guard`、`suit_density_judge`、`dodge_hold_face`、`evidence_decay`、`keep_aggro`、`keep_ctx_play`、`pay_intent`、`junk_line_70`、`focus_finish_first`、`peach_keep_team`、`negate_posterior`）单独及合并实测：同引擎成对 A/B（种子 8000–8049，100 腿，基线严格 50:50）全部打开仅 47%（改 23 腿，+10/−13），单开关仅 `value_prior` 53%（200 种子 / 400 局回落 50.4%）与 `negate_posterior` 44% 改动 ≥10 腿，其余 0–3 腿且多数命中不改变走向；对冻结旧规则电脑 `v0-2026-12-15`（种子 7000–7029，60 局，fast）默认 55.6% vs 全开 54.5%，逐腿配对 +7/−7 净 0。另 15 个只在搜索/推演/叶评估路径生效的开关在 fast 档不执行，历史完整搜索 A/B 亦全部未转正；12 个已被删除的历史策略无法仅靠开关打开，历史结论同为无显著收益。结论：未采纳微策略合计无胜率提升，不支持该假设；详细清单与命令见 `docs/log/2026-12-31-ai-unadopted-strategy-audit.md`。
---

## 相关文档

- 决策链路与入口：[ai-decision-chain.md](ai-decision-chain.md)；出牌评分：[ai-play-scoring.md](ai-play-scoring.md)
- 验证口径与竞技场命令：[test-selfplay.md](test-selfplay.md)
- 第二个尺子（单决策配对比较，测「这一步对不对」）：[test-decision-ab.md](test-decision-ab.md)
- 对手模型与留牌：[ai-opponent-model.md](ai-opponent-model.md)、[ai-keep-tendency.md](ai-keep-tendency.md)
- 实验流水（逐阶段实测记录）：[docs/log/2026-12-16-ai-strength-experiments.md](../log/2026-12-16-ai-strength-experiments.md)
- P0–P7 分阶段日志：[docs/log/2026-12-15-ai-strength-p0.md](../log/2026-12-15-ai-strength-p0.md)、[docs/log/2026-12-16-ai-strength-final-summary.md](../log/2026-12-16-ai-strength-final-summary.md)
