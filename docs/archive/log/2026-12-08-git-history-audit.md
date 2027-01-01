# Git 历史与架构考古（2026-08-12 → 2026-12-08）

> 范围：`SGSOffline`（origin `steveeyre/SGSOffline`）。main 有 20 个提交；两条 `rebon/bg-*` 旁支另有 9 个 main 上没有的提交，其中 5 个与 main 等价（cherry）、4 个独有 → 去重后约 24 种改动
> 方法：`git log/show/cherry` + 全库符号交叉引用（静态检索）。**未运行 `npm run check`**，每条结论都附可复跑的命令，判定不依赖一次性运行。
> 结论分级：`[确认]` 命令可复现；`[推断]` 由代码形态 + 文档推出的判断。

## 0. 结论摘要

1. **历史不完整**：根提交就是「1.0.0 快照」，真正的 genesis 不在库里；HEAD 停在 `bc1eeba`（12-03），工作区已是 12-08，**314 个未跟踪 + 242 个已改动文件**（含塔防模式、标签体系）。
2. **架构的主线只有一件事**：把单体文件切开。`game-actions.ts` 从 **17,604 行 → 24,391 行 → 201 个文件**；`turn-manager.ts` 4,533 → 965 行 + 六个 `turn-*` 阶段文件。
3. **最大的一次性能收益来自删代码**：11-08 的「单机化」删掉 `server/` 与 socket 层（-12,077 行），而根提交时服务端引擎只剩 3,753 行（客户端已 17,604 行）——**服务端在 1.0.0 就已经是陈旧副本，不是新决策的结果**。
4. 现存包袱分两类：**命名层遗留**（`roomId`、`C2S_*`、`local-*`、`ai-mcts.ts`）风险低但覆盖面大；**为已消失场景建的设施**（双技能包 loader、Ollama 复盘闭环、搜索层、三张武将表）有真实维护成本，动之前要先定新口径。
5. 真正**零风险可删**的只有 7 项，合计约 600 行脚本 + 6 条失效 `.gitignore` 规则 + 1 个只写不读的状态字段；其余都需要先提交、再改口径。

## 1. 历史本身的可信度

### 1.1 起点是快照，不是 genesis `[确认]`

```bash
git rev-list --max-parents=0 HEAD          # 76081c4
git show --stat 76081c4 | head -3           # release: 三国杀单机版 1.0.0，+63477 行 / 264 文件
```

根提交已经是完整 1.0.0（含 `server/`、三模式、规则 AI、原画）。这意味着：**任何「为什么引入」的追溯都到 11-02 就断了**，早于它的设计只能从代码形态与 `CHANGELOG.md`（5,899 行台账）反推。

### 1.2 六个万行级提交承担了大部分演变 `[确认]`

| 提交 | 日期 | 增/删 | 文件 | 性质 |
|---|---|---:|---:|---|
| `76081c4` | 11-02 | +63,477 | 264 | 快照 |
| `3a9a45f` | 11-08 | +5,659 / −12,077 | 81 | 删 server + socket |
| `8b3b64a` | 11-12 | +20,317 / −2,848 | 74 | 奇技 / 点将 / 复盘 / 音画 |
| `d1e257d` | 11-17 | +72,189 / −34,327 | 129 | `game-actions` 目录化 + checks 出 src |
| `358f31d` | 11-28 | +94,353 / −43,265 | 273 | 阶段化拆分 + 乱斗池扩容 + 肉鸽 |
| `bc1eeba` | 12-03 | +37,830 / −15,816 | 287 | 技能分片 + 检查分片 |

后果：`git log -S` 基本失去定位能力（同一个函数的引入和搬迁常落在同一提交里），**改动意图只能靠提交正文**（这六条正文写得像 PR 描述，质量可用）。

### 1.3 HEAD 落后工作区五天 `[确认]`

```bash
git status --porcelain | Measure-Object -Line          # 554 条
git diff HEAD --shortstat                              # 242 文件，+30,671 / −89,088
git status --porcelain docs | Measure-Object -Line     # 22 份文档未入库
```

- 未入库的新模块：`general-tags.ts`（`npm run tags:gen` 生成物）、`tag-score.ts`、`general-metrics.ts`、`modes/TowerDefense/`（14 文件 / 3,816 行）。
- 未入库的文档：`docs/` 下 23 份（design 7 篇、log 13 篇、其余 3 份），覆盖全部 12-05～12-08 的复盘；`mode-roguelike.md` 已被改名成 `mode-roguelike-spire.md`，**改名本身也没提交**（旧文件在工作区已不存在）。
- **影响**：文档（12-06/07 更新过）描述的系统比 `git` 记录的系统新五天。任何「按历史判断现状」的结论必须先看工作区。

### 1.4 没有 PR，但有两条带独有提交的旁支 `[确认]`

```bash
git log --oneline main..rebon/bg-1a237fea0870762fd41     # 4 个独有提交
git cherry main rebon/bg-1a237fea0870762fd41            # 5 个补丁在 main 上等价（+ 4 个不重复）
```

- `.github/workflows/ci.yml` 声明了 `pull_request` 触发，但**从来没有走 PR 流程**：CI 实际只在 push main 时运行。
- 旁支 `rebon/bg-1a237e3c660b122b654` 与 `rebon/bg-1a237fea0870762fd41` 是同一段工作复制到两个 worktree：`7cfb310` 与 `ba6d2ae` 是同一件事的两次提交（「乱斗池按定位表排列」）。
- 旁支独有的 `13d4374`「武将类型与标签接入选将、布阵」已被**以另一种形式重做在工作区**（`tag-score.ts` / `position-score.ts` 已接入 `ai-draft`、`pair-draft`），所以这两条分支不能直接 merge，只能作废或 cherry-pick 单点。
- 旁支新增的 `checks/engine/_archetype-strategy-check.ts` 在工作区不存在 → 那份断言没被带走，**属净损失**。

### 1.5 迁移方式是「复制」而不是「移动」`[推断]`

`7304bc5 → d7c0a92 → 2572e68 …` 与 `0571727 → … → 345e10d` 是两条内容相同的线（cherry 判定等价）。说明历史上有段时间同时在主库与 worktree 里做同一次搬迁，第二次落库时已是重复补丁。这类历史不影响运行，但让 `git log --follow` 的追踪全部断开。

## 2. 架构演变：四次搬迁

### 2.1 第一次（11-08）：双引擎合一

根提交里引擎存在**两份**：`server/src/core/game-actions.ts`（3,753 行）与 `client/src/engine/game-actions.ts`（17,604 行）。两份已经分叉，服务端那份落后一个数量级——即「联机版」在当时就不成立，服务端只是没删。`3a9a45f` 把它整段删除，同时删掉 `client/src/socket/client.ts`（201 行）、`room-manager.ts`（496 行）、`socket/handlers.ts`（427 行）、`start-local-ai.bat`。

**意图**：单机可离线（`arch-overview.md` 第 6 行把这条写成 1.0 的硬约束）。
**留下**：见 §4 —— 命名层整体还活在联机版的世界观里。

### 2.2 第二次（11-17）：`game-actions` 目录化

`24,391 行单文件` → 13 个文件（`index / damage / base / setup / responses/*`）；同一提交把 10 个 `_*.ts` 检查脚本从 `src/engine` 与 `src/modes` 迁到 `client/checks/`，检查入口拆成 `_checks-core / _checks-ai / _checks-skills-1..4`。

**意图**：让「规则」与「检查」两种生命周期分离（检查可以重、可以慢，引擎不行）。
**结果**：今天 `game-actions/` 是 **201 文件 / 71,942 行**，占 `client/src`（144,239 行）的一半；检查 `141 文件 / 48,372 行`。拆分完成度上，单体文件确实消失了，但层级是靠目录与注释维持的（`arch-overview.md` 第 48 行写了「八层、依赖单向下行」的约定）。

### 2.3 第三次（11-28）：阶段化 + 搜索层 + 肉鸽

`turn-manager.ts` 4,533 → 965 行 + `turn-start-phase / turn-action-phase / turn-judge-phase / turn-discard-phase / turn-end-phase / turn-finish / turn-advance / turn-phase-flow`。同时引入 `ai-mcts / ai-ismcts / ai-pimc / ai-determinize / ai-draft / ai-config` 与 Roguelike（8,344 行）。

**意图**：把回合流程按阶段切开，让技能钩子有明确落点；AI 从「规则打分」抬到「规则 + 搜索」。
**代价**：`ai-*` 现在是 `client/src/engine` 里最大的一簇（`ai-respond-branches` 2,879、`ai-respond-targets` 2,606、`local-ai-play` 2,296……），而 `ai-strength-roadmap.md` 自己写着搜索改写率 0%。

### 2.4 第四次（12-03 及之后，未入库）：技能分包 + 塔防 + 标签

`bc1eeba` 把武将技能按「批次」切成 `brawl11–26` 等分片并登记 `checks-manifest.json`；工作区再往前做了 `TowerDefense`（14 文件）与标签体系（`generals-tags.xlsx` → `general-tags.ts` → `tag-score.ts` → 选将/布阵评分）。

**意图**：一个武将一个文件，便于并行接入与单独断言。
**代价**：命名绑死了批次（见 §4.2），且加载清单被复制成三份（见 §5.1）。

## 3. 有意为之，不要动

| # | 设计 | 为什么不是包袱 | 证据 |
|---|---|---|---|
| 1 | 单机、无后端、无联机 | 1.0 的硬约束，且已落成 | `arch-overview.md` §7「不引入后端或联网依赖」 |
| 2 | `toClientView` 视图投影 | 联机时是网络序列化，现在是**信息边界**（AI 只读公开信息） | `local-dispatch.ts` 6 处调用；`ai-memory.ts` 只读公开信息 |
| 3 | 技能靠模块求值注册 + `skill-packages.ts` 注入 | 有意选择「一个武将一个文件」的代价，换来并行接入 | `skill-packages.ts` 文件头；`_import-guard-check.ts` |
| 4 | 四个将池并存（2013 / 平衡 / 平衡扩展 / 乱斗） | 大厅三按钮 + 肉鸽招募池都在用，**UI 可达** | `LobbyPage.tsx:362–375`；`roguelike-run.ts:446` |
| 5 | `checks/` 出 src、`checks-manifest.json` 显式登记 111 片 | 检查要能单独跑、单独失败 | `run-checks.mjs` / `checks-manifest.json` |
| 6 | `ai-variant` 补丁银行 + 成对 A/B + Elo 竞技场 | 是「改完有没有更强」的唯一可测口径 | `ai-strength-roadmap.md` §1、§6 |
| 7 | jpg → webp 全量替换 | 干净：416 个 webp / 24.8 MB，**零 jpg 残留、零同名重复** | `Get-ChildItem client/public/generals \| Group-Object Extension` |
| 8 | MIT → GPL-3.0（`983180c` 之前为 MIT） | 移植了 QSanguosha Lua AI，许可必须跟着变 | `NOTICE`；`ai-upstream-tables.ts` 头注 |

## 4. 历史遗留：可以清（按风险分档）

### 4.1 A 档：零风险，删了不影响任何行为 `[确认]`

| 项 | 证据 | 处置 |
|---|---|---|
| `Player.connected` | 13 处**只写** `connected: true`，全库**零读取** | 从 `state.ts` 删字段 + 删 13 处赋值（断线重连的遗物） |
| `.gitignore` 死项 | `server/dist/`（`server/` 已删）、`selfplay-build/`、`poolcheck-build/`、`scratch/`、`/image/`、`client/public/bgm.flac` 均 `Test-Path=False` | 删规则；保留 `/audio/`、`client/public/lang`、`qss` |
| `client/scripts/analyze-synergy.mjs` | 518 行，全库 0 引用（含 docs、package.json、脚本互引） | 删除；若要留结论，结论已在 `docs/design/ai-*` |
| `client/scripts/audit/general-ab.mjs` | 85 行，只在 `docs/log/2026-11-selfplay-experiments.md` 里出现过一次 | 删除，或声明为「历史实验留档」并移进 docs |
| `shared` 的 tsc 构建 | `shared/dist` **无任何消费者**：vite alias 与 tsconfig paths 都解析到 `../shared/src/index.ts`，`main/types` 也指向 src | 根 `build` 去掉 `--workspace=shared`；`shared/tsconfig.json` 的 `outDir/declaration` 保留已无意义 |
| `docs/design/arch-overview.md` 里「塔防：未实现」 | 工作区已有 `modes/TowerDefense/`（3,816 行） | 改文档（不是删代码） |
| `CHANGELOG.md` 撞号 | `F-020` 出现两次（第 361 行「乱斗池第八批接入」、第 566 行「貂蝉离间」） | 按自己的规则「编号唯一递增」重新编号 |

合计可删约 603 行脚本（`analyze-synergy` 518 + `general-ab` 85）+ 6 条 ignore 规则 + 1 个状态字段。**没有任何一项被 `client/checks` 或 `package.json` 引用**，验证方式就是删完跑 `npm run check`。

### 4.2 B 档：命名遗留，风险低但面广（建议一次一个提交）

| 项 | 现状 | 建议 |
|---|---|---|
| `GameState.roomId` | 房间号字段退化成「模式 2」：`local-match` / `landlord-match` / `pair-match` 全写 `'local'`，而 `roomId === 'roguelike'` 在 **15 处**被当模式标志用；`mode: GameMode` 只有三个值，从没扩过 | 新增显式 `variant`（或扩 `GameMode`）承载 `roguelike / tower_defense`，逐步替换 30 处 `roomId`；这 15 处特判是同一处根因的副本 |
| `C2S_*` 协议类型 | 230 处引用，全部是「界面 → 引擎」的**本地**调用参数（`C2S_UseCard` 等），不再有 C/S | 改名 `Action*` / `UseCardAction*`；纯机械替换，`tsc` 即可兜底 |
| `local-*` 前缀（7 文件 / 7,734 行） | `local-match / local-dispatch / local-ai / local-ai-play(-candidates/-tail) / local-ai-state`，前缀原意是「区别于远端」 | 重命名为 `match / dispatch / ai`；`local-match.ts:184` 注释「不校验 socket」一并删 |
| `ai-mcts.ts` | 名字是 MCTS，内容已是**推演基座**（类型、`initAiMcts` 注入、`cloneGameState`、`sampleWorld`、`rollout*`、`expectimaxRollout`），真正的搜索在 `ai-ismcts.ts` | 改名 `ai-sim.ts` / `ai-rollout.ts`；否则每次找「搜索在哪」都要先读 776 行 |
| 批次编号 | `brawl2..brawl46`，**缺口 1 / 14 / 25 / 27**；检查片 `_checks-brawl13/15/17/18/20/27` 与武将无关，只与批次有关；`exp*` 前缀函数 31 个（`expDrawTo`、`expEquipCount`、`expChenqingSave`…） | 编号是历史事实，不建议现在批量改名；但**新增包不要再编号**，且 `exp*` 新代码不要再用（它只表示「扩展批次时期写的」） |

### 4.3 C 档：结构性收敛（要先定口径，见 §5）

## 5. 为「已经不存在的问题」而建

### 5.1 技能包加载：P2 收敛已被后续提交抵消 `[确认]`

`skill-packs-load.ts` 的注释写着「十五个文件合计 601 行纯副作用 import 已收敛到这一处」，`_skill-packages-check.ts` 也守着「只允许两个 loader」。**但收敛只覆盖旧包**：

```bash
# 两个加载点各自的副作用导入
skill-packs-load.ts: 43 个   index.ts: 105 个   交集: 10 个   只在 index: 95 个
```

- 12-03 之后新增的 `brawl28–46` 全走 `index.ts`，loader 完全没覆盖。
- 校验脚本自己也放宽了：`loadable = loader ∪ index ∪ skill-packages`——**「唯一清单」这个不变式已经在检查里被取消**。
- 同时 `arch-overview.md` 说「清单在 `skill-packages.ts`」，`skill-packs-load.ts` 说自己才是清单，两处口径打架。

**结论**：这不是「可以删」，而是「一次做了一半的重构」。要么把 95 条迁回 loader 并让检查只认 loader，要么接受「两 loader + registry」并把注释与文档改成这个口径。现状是两者都不成立，最贵的是**新增武将时要知道该往哪儿加**（漏加的症状是「武将永远白板」且不报错）。

### 5.2 Ollama 复盘闭环 `[确认]`

`client/scripts/audit/{llm,kb,patch,screen}.mjs`（合计 902 行）只为 `pipeline.mjs` 的 LLM 分支服务，产物目录 `ai-review/` **已被 `.gitignore` 忽略**。

```bash
grep -n "ollama" client/scripts/audit/pipeline.mjs   # 4 处，含「Ollama 不可用」的报错
```

`README.md` 与 `arch-overview.md` 都写了「可选装 Ollama，只用于离线调参」。也就是说：在干净 clone 上这条流水是**默认不可用**的，而它的判断已经被 `ai-variant` 的成对 A/B 取代（同样给补丁、同样给人看结论，但可复现、不需要模型）。这一档 900 行属于「为解决『让大模型帮我读对局日志』而建」，那个需求现在由 `selfplay:review` + `_mistakes.ts` 承担。

**注意**：删之前要确认 `audit:inventory`（`skills-inventory.mjs`）这条链路不依赖它——它是独立脚本，可保留。

### 5.3 搜索层：默认开着，实测不改写决策 `[确认，证据在文档内]`

`ai-strength-roadmap.md` §2 给出的四条实测：

1. `play` 搜索改写率 **0%**（20 个出牌决策），`respond` 93 个决策只有 4 个进搜索，单次 1.8–13 秒；
2. `_mistakes.ts` 八类饱和为 0；
3. 2026-11 成对 A/B：2 步 6 采样 50.1%、4 步 8 采样 50.2%（600–800 局）——**加深无效**；
4. 单局成本相差两个量级（`--fast` 1–2 秒 vs 完整搜索 800+ 秒）。

也就是说，`ai-pimc` / `ai-mcts` 的 rollout / `ai-value` 这套推演设施，**在生产路径上花时间但不改决策**。它不是「问题消失了」，而是「问题被测量证明不成立」。处置不是删，而是：默认关掉推演（保留 `--search` 级开关给专项验证），把 `valueOf` 按 roadmap 计划真正接到叶评估，或明确接受「推演只用于复盘」。

**风险提示**：这条动的是观感与耗时之间的取舍，必须先跑 `npm run check:swing`（成对、3 种子起）确认胜率不掉，再谈默认值。

### 5.4 三张武将分类表 `[确认]`

| 表 | 规模 | 用途 |
|---|---|---|
| `general-meta.ts › GENERAL_ROLES` | 287 条 | 选将评分 / 「谁是对手核心」 |
| `position-roles.ts › POSITION_ROLE_BY_ID` | 同量级 | 布阵评分 |
| `general-archetypes.ts` | 580 行，8 大类 / 29 子流派 | 引擎/AI/界面共用分类 |

第三张由 `_archetypes-check.ts` 用指纹锁住；前两张靠 `general-tables.ts`（40 行）**只为计算两表之间的缺口**，且它的注释写着「只做审计，不改任何决策」「检查守的是不恶化」。

**这是自造问题**：知识本该只有一份，拆成两份后需要第三个模块来度量漂移，再加一条断言防止恶化。真正的解法是让 `POSITION_ROLE_BY_ID` 由 `GENERAL_ROLES` 派生（或合并为一表多字段），`general-tables.ts` 随之消失。`arch-overview.md` §7 也已要求「两处口径不该分叉」。

### 5.5 35 个实验开关，没有毕业机制 `[确认]`

`ai-variant.ts` 里 `ExperimentName` 有 35 个名字，其中 **14 个 `defaultOn=true`**：

```
decline_determinize / keep_skill_model / keep_duplicate_decay / gift_need_model / teach_values /
macro_pimc / macro_rep_topk / macro_focus / ganning_qixi_targets / ssx_jieyin / respond_rollout / negate_rollout …
```

这些是「A/B 已经通过、结论已经进默认值」的实验，但**永远留在开关后面**，每次决策都要走 `patchFor(faction) → experiments[name] ?? defaultOn`。其中 `ssx_jieyin`、`ganning_qixi_targets`、`huanggai_kurou_*` 是**单个武将**的实验——说明这个补丁层在后期被当成了「逐将微调开关」，而不是「临时实验」。

**建议**：分两批处置——已毕业的 14 个把判据写死、删掉开关（`_checks-*` 里对应的 `experiments` 断言同步删）；单将开关并入该武将的常规评分，不再用全局实验表。

## 6. 清理顺序（每档都能独立回滚）

**档 0 · 先止血（必须做）**

```bash
git add -A && git commit -m "wip: 塔防与标签体系入库（HEAD 12-03 之后的工作区）"
```

没有这一步，后面任何删除都不可回滚，而且 §4 的「可删」判断都建立在「工作区≠HEAD」这个前提下。建议拆成 3–4 个提交（塔防 / 标签体系 / 文档 / 其余），避免再产生一个万行提交。

**档 1 · 零风险删除**（§4.1，一次提交）

```bash
npm run check && npm run check:selfplay:fast      # 删前基线
```

**档 2 · 命名替换**（§4.2，一项一个提交，`roomId` 单独做）

```bash
npx tsc -p client --noEmit && npm run check
```

**档 3 · 结构收敛**（§5.1 / §5.4，需要先定新口径并写断言）

```bash
npm run check && npm run check:selfplay:fast && npm run check:regression
```

**档 4 · 默认值决策**（§5.3 / §5.5，只做成对 A/B 结论）

```bash
npm run check:swing -- --patch=patch.json --games 3 --out=.batch/swing
```

## 7. 不宜做的事

- **不要按「看起来没人用」删注册表**：`ai-config.ts`（189 行）只在检查里被引用，但它是**数值 schema 的唯一登记点**，删了等于放弃量级校验。
- **不要删任何将池**：`classic2013 / balance / balance_ext / brawl` 都有 UI 入口或肉鸽招募池引用，「工具链不再跑 2013」不等于「用户不能用」。
- **不要为了「历史干净」去 rewrite**（rebase / filter-repo）：这个库的价值在 `CHANGELOG.md` 台账与检查断言，不在提交粒度；改写只会让文档里的 `bc1eeba` 之类引用失效。
- **不要直接 merge 两条 `rebon/bg-*` 分支**：它们与 main 是同一段工作的复制，且已完成部分在工作区以另一形式重做（§1.4）。
- **不要在未提交工作区上做批量删除**：`git diff HEAD` 有 −89,088 行，其中包含未入库的搬迁；批量 `git clean -fd` 会直接毁掉塔防模式。

## 8. 执行记录（2026-12-08 当晚）

**档 0 / 档 1 已落地，四笔提交：**

| 提交 | 内容 |
|---|---|
| `7b2bed7` docs | 12-05～12-08 复盘与设计稿入库（50 文件，−46,400 行旧稿） |
| `4a16f90` assets | 96 张新原画 + 塔防素材 + 19 张已撤武将图删除 |
| `30b3719` feat | 12-03 之后约五天工作（塔防 / 标签体系 / 结构收敛，412 文件） |
| `4bd410c` chore | A 档清理：`Player.connected`、两个孤儿脚本、6 条 `.gitignore`、shared 去 emit |

**验证**：`tsc -p client --noEmit` 通过；`npm run check` 前后失败数一致（10 项，全部为
谋马超【谋弈】的断言，属当时正在进行的在途改动，与清理无关）。基线日志：
`client/.batch/check-baseline-20261208.txt`、`client/.batch/check-after-a-tier.txt`。

**未执行的部分与原因**：

- 档 2（`roomId` / `C2S_*` 重命名）在 12-09 于隔离分支完成，见 §9；`local-*` 经复核**不做**，理由同样见 §9。
- 档 3（双 loader、三张武将表）**暂缓**：属于口径变更，要先定新口径再动。
- `CHANGELOG.md` 的 `F-020` 撞号**未改**：重新编号会打断现有交叉引用，留待人工确认新编号后一次性处理。
- `shared/dist/` 目录仍在本地（已无任何消费者），属生成物，未在本机删除。

## 9. 执行记录（2026-12-09，档 2 命名替换）

**为什么在隔离分支做**：12-08 夜间之外的另一进程仍在以 15～20 秒间隔改写本仓库（12-09 凌晨
`_design-token-check.ts` 等文件持续被写、`tsc` 因该文件报 TS2554 为红）。跨 30+ 文件的机械替换
与在途改动同库并行，会互相覆盖且无法验证，因此改用独立工作树：

```bash
git worktree add .wt/tier2 -b refactor/tier2 291e437   # .wt/ 已进 .git/info/exclude
# node_modules / client/node_modules 用目录联接共享，避免重新安装
```

基线 `291e437` 上 `tsc -p client --noEmit` 干净通过。

| 提交 | 内容 |
|---|---|
| `0cb6bc3` | `GameState.roomId` → `GameVariant` + `isSpireVariant()`，20 文件 |
| `7e00318` | `C2S_*` → `Intent*`（9 类型 / 31 文件 / 239 处） |

**`roomId` 的处理口径**：不扩 `GameMode`（它是有 UI 语义的三值枚举），而新增与之正交的
`variant: 'standard' | 'roguelike' | 'tower_defense'`；15 处 `roomId === 'roguelike'` 全部换成
`isSpireVariant(state.variant)`，塔防沿用爬塔语义，行为不变。顺带两处结构性收益：

- 塔防原来另开 `WeakSet` 侧信道标记「这是塔防」（`td-turn.ts`），现在直接写 `state.variant`，
  `isTdBattle(state)` 读它——读档恢复的塔防战斗也能正确识别。
- 断点续局把整局 `GameState` 存进 localStorage（`local-dispatch.ts` 的 `RESUME_KEY`），
  旧存档里是 `roomId`，读档时就地迁移成 `variant`，老存档不失效。

**两条被复核推翻的判断**（写在 §4.1 / §4.2 的原判有误，以此处为准）：

- `ai-mcts.ts` **不是名不副实**：它确实导出 `ismctsSearch`、`expectimaxRollout`、`sampleWorld`
  等推演与根搜索实现；207 行的 `ai-ismcts.ts` 才是「ISMCTS 原型」的通用驱动。改名无收益，不做。
- `local-*`（7 文件 7,734 行）**不做去前缀**：`roomId`、`C2S_*` 的问题是「描述了不存在的东西」
  （房间号、服务端通道），而 `local-` 只是说明「这是本地对局实现」，在纯单机仓库里没有虚假陈述。
  改动会把 7 千行代码的 import 面全部重排，与在途改动冲突成本极高，语义收益为零。

**验证**：`tsc -p client --noEmit` 通过；`npm run check` 失败 **10 项**，与基线逐条一致，全部是
谋马超【谋弈】的在途断言（日志 `.check-tier2-roomid.txt`、`.check-tier2-final.txt`）。

**未合并**：`refactor/tier2` 仍停在工作树里，等主工作区那批在途改动落地后再 merge 或 cherry-pick。

## 10. 执行记录（2026-12-09，档 3 技能包清单收敛）

分支 `refactor/tier3`（接在 `refactor/tier2` 之上，隔离理由同 §9）。

**收敛前后**：原来有两份副作用清单——`skill-packs-load.ts`（43 个包，由 16 个文件 import）
与 `game-actions/index.ts`（107 行侧载，含 103 个包 + 4 个非包模块），交集只有 **10** 个。
现在 `skill-packs-load.ts` 是唯一清单（目录里 **136** 个包全部在内，保留 index 的既有顺序，
loader 独有的 33 个接在其后），`index.ts` 只写一行 `import './skill-packs-load'`。

**顺带删掉第二份清单**：`skill-packages.ts` 里的 `SKILL_PACKAGES: readonly string[]`（135 项）
**没有任何消费者**，只负责与 loader 平行维护。它不是抽象装饰，而是已经漏过一次：
`brawl43-skills` 不在数组里，档 2 基线上 `npm run check -- skill-packages` 一直是红的
（`FAIL 目录里的技能包都登记在清单里: brawl43-skills`），而功能上它一直正常（靠 import + init 分发）。
数组删掉后这类「漏登而静默」不再可能。

**检查口径收紧**（`client/checks/repo/_skill-packages-check.ts`）：

| 原来 | 现在 |
|---|---|
| 目录包 ∈ `SKILL_PACKAGES` 数组 | 目录包 ∈ `skill-packs-load.ts`（唯一清单） |
| 允许 `index.ts` 与 loader 两处侧载 | 只允许 loader 一处；`index.ts` 直接侧载即红 |
| 可达性 = loader ∪ index ∪ 数组（并集兜底） | 可达性 = loader（无兜底） |

**`index.ts` 的取舍**：`dying` / `target-registry` / `responses/control` / `responses/slash` /
`skill-wiring` / `diaochan-sp-sizhi` 这 6 个非包模块仍留在 `index.ts` 原位（它们不是技能包，
混进 loader 会让「唯一清单」名不副实）。

**三张武将表：不合并，理由记档**。`GENERAL_ROLES` 是 `GeneralRole[]`（多维定位、首位即主定位），
`POSITION_ROLE_BY_ID` 是单值 `PositionRole`，两套枚举语义不同；「合并成一张表」必须先决定
`blade → damage` 之类的映射，那是**改抓将与布阵口径**，不属于安全清理。因此 `general-tables.ts`
（43 行）保留——它是这两张表与将池之间唯一的漂移守卫，`_checks-ai-b` 已在用它。
`ai-upstream-tables.ts` 同样保留：12-05 的批次已把它定为「校准对照底表 + 形状检查」，删了会丢
不可复现的上游抽取数据（见 `docs/log/2026-12-05-engine-batches.md`）。

**验证**：`tsc -p client --noEmit` 通过；`npm run check` 仍是那 10 项谋弈（与基线逐条一致，
`client/.batch/check-tier3-final.txt`）；`check:selfplay:fast` 20 局的 `hashAgg` 与档 2 完全相同
（`8b2ef92c5dc717ef`，暖 12 / 冷 8），说明求值顺序调整没有改变任何一局的走向。

## 11. 执行记录（2026-12-09，档 4 实验开关毕业机制）

分支 `refactor/tier3`（沿用，档 4 不再单开分支）。

**清点结果**（34 个 `ExperimentName`，逐一核对读取点与 `checks/`、`scripts/` 的引用）：

| 类别 | 数量 | 说明 |
|---|---|---|
| 默认开启（进产品行为） | 12 | `decline_determinize`、`keep_skill_model`、`keep_duplicate_decay`、`gift_need_model`、`teach_values`、`ganning_qixi_targets`、`ssx_jieyin`、`macro_pimc`、`macro_rep_topk`、`macro_focus`、`respond_rollout`、`negate_rollout` |
| 默认关闭、但检查/批跑会打开（真在做 A/B） | 9 | `play_rollout`、`value_prior`、`peach_rollout`、`macro_pimc_deep`、`opponent_expectimax`、`ismcts_root`、`kill_expectimax`、`leaf_features`、`macro_sequential` |
| **默认关闭、且从未被任何检查打开（空开关）** | **12** | `steal_slot_by_value`、`hand_pressure_slack`、`belief_determinize`、`known_top_determinize`、`rejection_determinize`、`opponent_worst`、`opponent_conservative`、`damage_appetite`、`aoe_team_value`、`huanggai_kurou_safety`、`huanggai_kurou_more`、`value_net` |
| 只记计数、不是开关 | 1 | `kill_search_admit`（`noteExperiment` 命中计数；一度被我判成死名字，`tsc` 当场拦下，已还原） |

**落地的机制**（这是审计说的「无毕业机制」的补丁）：

- `src/engine/ai-experiment-graduation.ts`：`UNEXERCISED_EXPERIMENTS` 待删清单，12 项都带读取点位置。
- `checks/engine/_ai-experiments-check.ts`（新增切片，已进 `checks-manifest.json`）三条断言：
  ① 每个 `ExperimentName` 必须有读取点（开关或计数）；② 空开关集合必须**恰好等于**待删清单
  （新开一个没人测的开关会红）；③ 待删清单里的项必须仍然成立（删完要划掉，防止表与代码脱节）。
- `ai-strength-roadmap.md` §6 补一条纪律：开关必须登记证据，否则进待删清单。

**为什么今晚不改默认值**：`--fast` 与竞技场本来就关掉 5 个搜索开关（`macro_pimc` / `play_rollout` /
`value_prior` / `respond_rollout` / `negate_rollout`，见 `_audit.ts` 的 `FAST_OFF`）。把默认值改掉属于
强度决策，必须成对 A/B；而 roadmap §2 的「改写率 0%」是在 fast 关闭态下测的 trace，不能直接当成
「关掉更优」的证据。所以这一步只把「没人测」变成会红的检查，不碰强弱。

**下一步（可执行）**：按待删清单逐项删——删掉 `experimentOn(...)` 守卫与它守护的分支、从
`ExperimentName` 与清单里去掉名字；每删一项，`check:selfplay:fast` 的 `hashAgg` 必须不变
（默认关闭的分支删掉，行为本来就不该变）。12 项一次做完比分 12 次提交更好核对。

**验证**：`tsc -p client --noEmit` 通过；`_ai-experiments-check` 四条断言全绿；
`npm run check` 仍只有那 10 项谋弈。

## 12. 执行记录（2026-12-09，档 4 收尾：删掉 12 个空开关）

分支 `refactor/tier3`（档 4 第二笔）。按上节清单逐项删除，**不碰任何默认开启的开关**。

**删了什么**（每个开关都是「默认关闭 + `checks/`/`scripts/` 0 引用」，删掉的分支本来就不执行）：

| 开关 | 删除的守卫与分支 | 位置 |
|---|---|---|
| `steal_slot_by_value` | `stealSlotOf` 按装备价值挑槽位，回到「取第一件可偷装备」 | `ai-mcts.ts` |
| `value_net` | 叶评估接学出来的胜率模型，回到 `ai-value.leafScore` | `ai-mcts.ts` |
| `known_top_determinize` | 已知顶牌先从牌池取出、再放回堆顶 | `ai-determinize.ts` |
| `belief_determinize` | 无条件走信念重发（`forceBelief` 保留） | `ai-determinize.ts` |
| `rejection_determinize` | 同一牌池重发 ≤3 次的拒绝采样 | `ai-determinize.ts` |
| `hand_pressure_slack` | 手牌离上限还有余量时抬高出牌门槛 | `local-ai-play-tail.ts` |
| `huanggai_kurou_safety` / `huanggai_kurou_more` | 苦肉的两档放宽（主帅满血才算安全 / 前锋放宽到 3 张） | `local-ai-play.ts` |
| `damage_appetite` | 伤害胃口：决斗排序权重、决斗反噬扣分、火攻严重度、酒杀否决、目标估值 | `local-ai-play.ts`、`local-ai-play-candidates.ts`、`ai-respond-helpers.ts` |
| `aoe_team_value` | 逐目标判响应/免疫/卖血的群体锦囊估值，回到 `predictAoe` 净收益口径 | `local-ai-play-candidates.ts` |
| `opponent_worst` / `opponent_conservative` | 对手模型只保留 `'average'` | `local-ai-play.ts` |

**同时清掉的连带死物**：`ExperimentName` 从 34 项降到 22 项；`UNEXERCISED_EXPERIMENTS` 清空
（清单的三条断言仍在跑，再出现空开关会红）；`slashTargetValue` 去掉永远为 `false` 的 `appetite` 形参；
候选文件里失去用途的 `damageAppetite`/`damageSeverity`/`evaluateAoe` 导入。

**一个必须记下来的坑**：`damage_appetite` 有一处是 `useDamageAppetite && damageAppetite(g) >= 0.5`
——开关是**守卫**，不是分支。把它删成 `damageAppetite(g) >= 0.5` 会让「满血卖血将不打酒杀」的否决
从「关闭」变成「永远生效」，`hashAgg` 当场从 `8b2ef92c5dc717ef` 变成 `4b76e9f522492b3e`（胜负与步数
一模一样，只有终局牌面不同）。正确做法是**删掉整条否决**，而不是把守卫当成分支来展开。

**验证**：`tsc -p client --noEmit` 通过；`npm run check` 仍只有那 10 项谋弈（`client/.batch/tier4b-check2.txt`）；
`check:selfplay:fast` 20 局 `hashAgg = 8b2ef92c5dc717ef`（暖 12 / 冷 8 / maxSteps 534 / rejected 0，
`client/.batch/tier4b-selfplay.txt`），与档 2 / 档 3 / 档 4 第一笔逐位相同 —— 12 个默认关闭的分支删干净了。

**连带清掉的第二件死物（同一笔提交）**：`determinizeStats` / `takeDeterminizeStats` —— 拒绝采样删掉后
这份「世界数 / 重发次数 / 残留矛盾」统计永远是 0，`_batch-game.ts` 的单局字段与 `batch-selfplay.mjs`
的聚合/打印还在维护它。一并删除，批跑报表少一行「确定化」（本来也只在 `worlds > 0` 时打印，从没出现过）。

## 13. 执行记录（2026-12-09，档 5 Ollama 复盘闭环）

分支 `refactor/tier3`，一笔提交 `32d2265`。对应 §5.2 的处置结论。

**删了什么**（合计 −971 行）：

| 文件 | 变化 | 内容 |
|---|---|---|
| `client/scripts/audit/llm.mjs` | −371 | 提示词拼装、`chatJson`、`pingOllama`、假设解析与校验 |
| `client/scripts/audit/patch.mjs` | −150 | 假设 → 补丁对象、补丁片段渲染与落盘 |
| `client/scripts/audit/pipeline.mjs` | −420 / +9 | `review` / `apply` 子命令，以及只服务它们的 `collectEvidence`（反事实批量归因）、`summarizeEvidence`、`rankedAlternatives`、`interventionIdOf`、`latestDirWithFile`；`COMMANDS`、帮助文本、命令分发同步 |
| `client/scripts/audit/engine.mjs` | −28 / +1 | `promptsRoot`、`hypothesesRoot`（连同 `ensureDirs` 的建目录）、`fetchDescribe`（describe 模式只被 review 用） |
| `README.md` / `arch-overview.md` | 各 −1 / +1 | 「可选装 Ollama」改为「不含模型调用」，并指向本节 |

**保留了什么**：`run` / `screen` / `ab` / `adopt` / `observe` / `reject` / `report` / `status` 八个子命令、
`kb.mjs`（知识库与预算）、`stats.mjs`（成对比较与显著性）、`screen.mjs`（高嫌疑决策点筛选）、
`skills-inventory.mjs` / `upstream-ai-*`（清单与上游抽取，独立链路）。

**为什么删而不改**：这条链的价值在「让模型帮读对局日志、提规则假设」，而 §2 的实测说明
假设的方向性判断已经由确定性复盘（`selfplay:review` 的失误分类 + `_mistakes.ts`）覆盖；
留着它意味着每次新增规则都要维护一份提示词与补丁模板，且在干净 clone 上永远跑不通。
`ab` 读取的 JSON 补丁是手写的，与 `apply` 生成的 `.ts` 片段是两条路，所以 A/B 不受影响。

**验证**：`node --check` 与 `tsc -p client --noEmit` 通过；`pipeline help` / `status` 正常输出，
`pipeline review` 按预期报「未知命令 review」；`npm run check` 仍只有那 10 项谋弈
（`client/.batch/tier5-check.txt`）；`check:selfplay:fast` 的 `hashAgg` 仍是 `8b2ef92c5dc717ef`
（`client/.batch/tier5-selfplay.txt`，与档 2/3/4 逐位相同）；`npm run audit:inventory` 正常
（416 武将 / 829 技能，`zeroImpl=0`）。

**§5 剩余未处置**：5.3 搜索层默认值（要成对 A/B，属强度决策，`check:swing` 起）与
5.4 三张武将表的派生化（§10 已判「合并=改抓将/布阵口径」，`general-tables.ts` 作为漂移守卫保留）。

## 14. 执行记录（2026-12-09，档 6 `ai-mcts.ts` → `ai-sim.ts`）

分支 `refactor/tier3`，一笔提交 `275111e`。对应 §4.2 表格里最后一项命名遗留。

**为什么改**：文件名只剩历史意义。内容是推演基座（`PlayAction` / `CollectedPlayOption` / `AiTraceSnapshot`
三类、`initAiMcts` 注入、`cloneGameState`、`sampleWorld`、`rollout*`、`expectimaxRollout`、`aiChooseUnit`），
真正的 ISMCTS 树在 `ai-ismcts.ts`（207 行）。不熟的人要找搜索，得先读 776 行才发现「搜索不在这个名字里」。

**改了什么**（`git mv` 保住历史）：

| 类别 | 位置 | 数量 |
|---|---|---|
| 文件改名 | `client/src/engine/ai-mcts.ts` → `ai-sim.ts` | 1 |
| 导入路径 | `ai-respond-branches` / `ai-respond-targets` / `local-ai-play(-candidates/-tail)` / `local-ai-state` / `local-ai`（含 `export { cloneGameState }` 与两个 `export type`） | 10 行 |
| 导入路径（检查侧） | `checks/modes/Roguelike/_selfplay-roguelike.ts` 的 `aiChooseUnit` | 1 行 |
| 设计文档 | `ai-decision-chain.md`（两处）、`ai-opponent-model.md`、`arch-overview.md`（两处） | 5 处 |
| 顺带修正 | `ai-strength-roadmap.md` 的 `value_net` 段落：开关已在档 4 删除，改成「曾就位、已删、要重启必须先给训练集与 A/B」 | 1 段 |

**刻意不改**：`CHANGELOG.md` 与 `docs/log/2026-12-05-*` 里的 `ai-mcts.ts` 是当时的文件名，
按仓库约定（结构改动同步「当前实现」，历史记录留原文）保留；`ai-sim.ts` 文件头写明了这段沿革。

**验证**：`tsc -p client --noEmit` 通过；`npm run check` 仍只有那 10 项谋弈
（`client/.batch/tier6-check.txt`）；`check:selfplay:fast` 的 `hashAgg` 仍是 `8b2ef92c5dc717ef`
（`client/.batch/tier6-selfplay.txt`）——纯改名，行为本就不该变，哈希逐位相同即证。

**至此 §4.2 的命名遗留只剩两项明确「不做」**：`local-*` 七个文件的前缀（§9 判定为「本地对局实现」的
说明性命名，不是虚假命名）与批次编号 `brawl2..brawl46`（§4.2 已判「编号是历史事实，不建议现在批量改名」）。

## 十五、档 7：三张武将表的「半程方案」与搜索层默认值（2026-12-09）

**用户裁决**：搜索层默认值**不做**（「我对耗时不敏感，更关注电脑的打牌水平」）；三张表按半程方案执行。
所以本节只记录定位表这一项。

### 15.1 三张表到底是什么关系

| 表 | 位置 | 规模 | 值域 | 用途 |
| --- | --- | ---: | --- | --- |
| `GENERAL_ROLES` | `general-meta.ts` | 287 条 | `core/damage/tank/support/control`（多值数组） | **源**：抓将时判断「谁当核心 / 输出 / 支援」，`rolesOf` 缺省 `['core']` |
| `POSITION_ROLE_BY_ID` | `position-roles.ts` | 原 416 条 | `support/card/blade/burst/control/tank/heal` | **布阵**：坐哪个位置 |
| `LEGACY_ROLE_MAP` | `position-roles.ts` | 5 项 | 主定位 → 布阵职责 | 桥：`core→card`、`damage→blade`、其余同名 |

`roleOfGeneral(id)` = `POSITION_ROLE_BY_ID[id] ?? LEGACY_ROLE_MAP[GENERAL_ROLES[id]?.[0]] ?? 'card'`。
也就是说：**布阵职责早就能从主定位派生**，416 条覆盖表里绝大多数条目是把派生结果抄了一遍。
这才是这处「历史包袱」的实质——不是表本身多余，而是**同一事实存在两个写入点**，新增武将时容易只补一处。

### 15.2 分类与处理

按「表值是否等于派生值」逐条分类（脚本 `.batch/classify-tables.mjs`，全量结果 `.batch/table-class.json`）：

| 类别 | 条数 | 处理 |
| --- | ---: | --- |
| 等于派生（含界/竞别名各抄一遍） | 179 | 删 |
| 偏离派生（有主定位，但表值更细） | 108 | 保留，行尾加机械注释 `// 主定位 X（派生 Y）→ 此处按 Z` |
| `GENERAL_ROLES` 缺主定位、表值非 `card` | 98 | 保留（表是唯一来源） |
| `GENERAL_ROLES` 缺主定位、表值 `card` | 31 | **保留**（见 15.3） |

偏离条目的角色分布：`{burst:36, card:34, control:13, support:10, tank:8, heal:6, blade:1}`——最多的
「主定位 `damage` 但坐位更适合 `burst`」说明两个值域本来就不是压缩关系，这也是不做合表的原因。

结果：**416 → 237 条**（删 179 条，连带删 58 条只解释被删武将的单行注释，避免留下悬空说明）。

### 15.3 为什么这 31 条没删（原计划的改动）

原计划把这 31 条也当等价删掉。实际一算就发现不行：它们**在主定位表里也没有条目**，删掉之后这 31 名
武将会变成「零来源」，`roleOfGeneral` 只能落 `'card'` 兜底。而 `card` 兜底 ≠ 已登记——`auditGeneralTables`
的「布阵表缺口 === 0」会立刻红，乱斗池里 `jushou_jie`、`sunquan_jing` 这些正在用的武将也会被判成「无定位」。

所以判据改成：**等价且另有来源才删**。这 31 条是缺数据的补偿记录，行尾加 `// GENERAL_ROLES 无主定位 → 显式按 card`。

### 15.4 配套的代码口径（一起改，否则表与断言会分叉）

- `position-roles.ts`：表头改写为「覆盖表」，写明三类条目与不再新增全量登记；新增
  `hasPositionRoleSource(id)`（显式条目 ∪ 主定位），供检查/报表判断「有没有定位来源」。
- `general-tables.ts`：布阵缺口从「表里有没有这个键」改为「既无显式条目、也无 `GENERAL_ROLES` 主定位」；
  定位表缺口与错键口径不变。
- 检查（4 处）：`_checks-core.ts` 的「池内武将均有定位来源」与三个将池的同类断言、`_position-check.ts`
  的「量化分修正表只含有定位来源的武将」改用 `hasPositionRoleSource`；`_checks-skills-4b.ts` 的王元姬断言
  从 `POSITION_ROLE_BY_ID['wangyuanji']` 改读 `roleOfGeneral`（该条目属被删的 179 条之一，不改就会红）。
- 报表（2 处）：`_position-report.ts` 先按 `roleOfGeneral` 取职责，派生来的标「（派生）」，两者皆无才写
  「未登记」；`_strength-report.ts` 的名单改为「有定位来源」者（仍是 416 名），口径行同步改写。
- 文档：`arch-overview.md` 第 145 行的登记规则改成「新增武将只登记 `GENERAL_ROLES`；确需偏离派生或
  缺主定位时才加覆盖条目」。

### 15.5 验证

- `npx tsc -p client --noEmit` 通过。
- `npm run check`：仍只有那 10 项谋弈失败（`client/.batch/tier7-check.txt`），与基线逐条一致。
- `check:selfplay:fast`：`games=20 warmWins=12 coolWins=8 maxSteps=534 rejected=0
  hashAgg=8b2ef92c5dc717ef`（`client/.batch/tier7-selfplay.txt`）——与档 2/3/4/5/6 **逐位相同**，
  证明这是纯数据裁剪，没有碰到任何决策输入。
- 逐 id 静态等价：`.batch/verify-tables.mjs` 用裁剪前的 416 条全量对拍，**0 条不一致**。
- 报表冒烟：`report:position` 出现「（派生）」标注、未登记 0 条；`report:strength` 名单 416 名。

### 15.6 明确不做的

- **合表**：`PositionRole`（7 值）到 `GeneralRole`（5 值）是有损压缩，合表要重做 `ROLE_WEIGHTS`、
  `ROLE_SLOT_BIAS`、`GENERAL_TRAIT_ADJUST` 与全部座位权重，收益只是少一个文件——不做。
- **搜索层默认值**：用户裁决不做（不敏感耗时，优先 AI 牌力）。现状留档：默认开 5 个
  （`macro_pimc` / `macro_rep_topk` / `macro_focus` / `respond_rollout` / `negate_rollout`），
  默认关 8 个（`play_rollout` / `value_prior` / `macro_pimc_deep` / `macro_sequential` /
  `opponent_expectimax` / `ismcts_root` / `kill_expectimax` / `leaf_features`）。

## 相关文档

- 当前结构与分层口径：[arch-overview.md](../../design/arch-overview.md)
- 已有的结构体检（结算/响应/阶段三块边界）：[2026-12-07-engine-structure-review.md](./2026-12-07-engine-structure-review.md)
- AI 强度的实测基线（改写率 / 成对 A/B / PIMC 失效）：[ai-strength-roadmap.md](../../design/ai-strength-roadmap.md)
- 自对弈与竞技场口径：[test-selfplay.md](../../design/test-selfplay.md)
- 问题修复台账（F 编号）：[CHANGELOG.md](../changelog-pre-1.0.md)
