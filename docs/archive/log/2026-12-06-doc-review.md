# docs 文档体检与更新方案（2026-12-06）

> 基线：HEAD `bc1eeba` + 工作区 345 处未提交改动（其中 docs 内 30 处，含一次已暂存未提交的 `docs/* → docs/design/` 搬迁）。
> 口径：`docs/` 三类归位规则以 `AGENTS.md` 为准；数字以当前代码实测为准（385 名武将 / 乱斗池 331 / 四池并集表 382 行 / 检查清单 83 条）。
> 本次只读核对，未改动任何文档正文；更新方案见第五节。

---

## 一、结论摘要

1. **真正"过时"的只有一类：手写进正文的计数**（377 名武将、746 个技能、75 片检查、323 名乱斗池、248 将）。正文结构与判定逻辑基本都还对得上代码，改数字即可，不需要重写。
2. **最严重的问题不是过时，是原 `docs/design/AI决策链路/`（已归档到 `docs/log/2026-12-05-ai-chain/`）的 1028 个 `文件:行号` 引用**。这些文档写作时 `local-ai.ts` 有 5000+ 行，现在被拆成 `local-ai.ts`(1712 行) + `local-ai-play.ts`（`aiPlayOne` 在 147 行），`aiAct` 从 3939 行漂到 1501 行。**这不是行号漂移，是文件布局换了**，1028 个指针无一可用。
3. **第二严重的是体裁混装**：`test-selfplay.md`（1021 行）里第 152–1021 行是 2026-11-15～11-19 的实验流水，却放在 `design/`（该目录按规则"不写日期流水"）；`doc-engine-review-2026-12-05.md`（767 行）前半是体检结论、后半是 16 个"已落地"批次记录，一份文档同时扮演两种角色。**两篇已于 2026-12-07 拆分**（见第五节 P1）。
4. **引用关系是纯星型**：只有 `README.md` 指向各文档，设计文档之间零互链（AI 链路 4 篇在正文点名但不用链接），代码反向引用 docs 20 处路径。任何一次改名都会静默打断这些引用，因为没有任何检查。
5. **建议的最小手术**：改数字与死链（30 分钟）→ 拆两篇混装文档（1–2 小时）→ AI 链路归档并重写一篇无行号总纲（2–3 小时）。**不建议**大规模改目录与文件名：现有 design 文件名被代码引用 30+ 次，改名收益远小于成本。

---

## 二、体量与构成

| 位置 | 文件数 | 体积 | Markdown 行数 |
|---|---|---|---|
| `docs/README.md` | 1 | 2.8 KB | 50 |
| `docs/design/`（含 AI 链路 4 篇） | 15 | 552 KB | 5,880 |
| `docs/log/` | 2 | 136 KB | 1,290 |
| `docs/武将标签/` | 6（5 xlsx + 1 md） | 2,443 KB | 111 |
| `docs/reports/`（不入库） | 5 | 1,639 KB | — |

20 篇 Markdown 共 8,362 行。其中 AI 链路 4 篇占 2,778 行（33%），自对弈验证 1,021 行（12%），体检报告 767 行（9%）——**三处合计超过一半的篇幅，也正是需要动手术的地方**。

---

## 三、过时判定

判定分三档：**过期（结论/指针已错）**、**半过期（数字或状态错，方法仍有效）**、**有效**。

| 文档 | 判定 | 硬证据 | 处置 |
|---|---|---|---|
| `design/arch-overview.md` | 半过期 | 头注"377 名武将 / 746 个技能 / 75 片"；表内"乱斗版 323 名" | 改 385 / 83 条，技能数改为"以 `skills-inventory` 输出为准"，不写死 |
| `design/data-position-score.md` | 半过期（轻微） | L177/179/240/447 写"乱斗 330 / 表 382"；当前 331 / 385（`lvbu_shen` 已入池未入表） | 数字改为脚本输出口径；补一句"表与代码的差集可能是待补行，不是永久缺口" |
| `design/data-general-calibration.md` | 半过期 | L20/L35/L49 写"323 将 × 4 次 → 323 局"；当前 331 将（默认 8 次 = 662 局） | 数字改为池规模符号或"当前 331"，公式说明不写死局数 |
| `design/test-selfplay.md` | **过期 + 体裁违规** | 头注"248 将（当前 323）"；L888"75 片"；L152–1021 为 19 个带日期实验节 | 拆两份，见第五节 P1 |
| `design/ai-keep-tendency.md` | 半过期 | L7/L27/L205 等 3 处"377 名"（实际 385）；另夹批次 1/2/5.6 历史段 | 数字改 385；历史段迁 log |
| `design/ai-opponent-model.md` | 半过期 | L205/L368"全池 377 名" | 数字改 385 |
| `design/ai-play-scoring.md` | 半过期（轻微） | L5"`local-ai.ts`：`aiPlayOne`"——现已迁至 `local-ai-play.ts:147` | 改模块名；其余 440 行有效 |
| `design/ai-taunt-vector.md` | 有效 | 110 行，实现 `ai-taunt.ts` 存在 | 不动 |
| `design/mode-oddity.md` / `design/mode-point-pick.md` | 有效 | 81 / 40 行，12-03 新写，与代码一致 | 不动 |
| `design/mode-roguelike.md` | 有效 | 763 行，零日期标题，术语与 `Roguelike/*` 代码注释一致 | 不动（可补一节"当前实现边界"） |
| `design/AI决策链路/01–03 + 全链路分析` | **过期（结构性）** | 共 2,778 行、1,028 个 `文件:行号`；`aiAct` 3939→1501、`aiPlayOne` 已移入 `local-ai-play.ts`；自述"按函数名定位"实为 100% 失效 | 归档原样 + 重写一篇无行号总纲，见第五节 P2 |
| `log/doc-engine-review-2026-12-05.md` | 半过期 + 体裁混装 | 基线"159 处未提交改动"，当前 345；§6–§26 共 27 节里 16 节是"已落地"批次流水 | 已拆：`2026-12-05-engine-review.md`（结论）+ `2026-12-05-engine-batches.md`（批次） |
| `log/2026-12-03-ui-polish.md` | 半过期（头部） | L3"期 3–4 待开始"，但 §11/§12 已是期 3、期 4 实施记录；另写"75 片" | 只改状态头与片数，正文实施记录保留 |
| `docs/README.md` | 过期（索引） | 自称"分三类"，实为四类（另有 `武将标签/`）；AI 链路只链目录不链文件；无 `武将标签` 派生文件说明 | 重写索引，加"状态"列 |
| `reports/position-scores.md` | 过期（快照） | 2026-12-05 生成，乱斗池 330 口径 | 重跑生成命令，不入库 |
| `reports/general-selfplay-report.md` | 过期（快照） | 2026-12-05，100 局 `--fast` | 同上 |
| `reports/audit/inventory.json` | 过期（快照） | `generatedAt` 2026-12-05，`generals` 377 条 | 同上 |
| `reports/audit/upstream-ai-*.md` | 有效（快照） | 2026-12-03，依赖本机上游目录，未变 | 需要时重跑 |
| `武将标签/generals-tags-3v3-suggest.*` | 待决（派生） | 653 KB xlsx **未被 `.gitignore` 覆盖**，会被提交 | 决策后删，或移入 `reports/` |
| `武将标签/generals-tags backup-2026-12-03-18.xlsx`<br>`generals-tags backup-2026-1204-1549-30.xlsx` | 命名不规范 | 带空格；第二个日期写成 `2026-1204-1549-30` | 已忽略，但重命名成 `generals-tags.bak-2026-12-03.xlsx` 更稳 |

### 失效引用（改完计数也仍然断的三处）

| 位置 | 指向 | 现状 |
|---|---|---|
| `client/scripts/audit/skills-inventory.mjs:182` | `docs/log/generals-changelog.md` | 该文件 2026-12-06 已并入根 `CHANGELOG.md` 并删除；`existsSync` 兜底不会崩，但"已确认未实现"登记表读不到内容，静默降级 |
| `client/src/engine/game-actions/skill-hooks.ts:1029` | 同上（代码注释） | 注释指向已不存在的文件，读者会空找 |
| `client/scripts/audit/skills-inventory.mjs:7–8` | `docs/reports/audit/inventory.md`、`findings.md` | 头注释仍写会生成这两份人读清单，实际只产出 `inventory.json`；README 也已说明"不再生成 md 视图" |

另有 `docs/武将定位校验/` 在 AI 链路三篇里被引用——这三篇已在头注里自行声明"目录已不存在"，属于可接受的历史注记。

---

## 四、引用与协同关系

### 现状：纯星型，且只有一层

```
docs/README.md ──► 13 篇（逐条链接）
   │
   └─（AI决策链路 只链到目录，4 篇子文档无任何入链、无互链）

代码 ──► docs（20 处路径）：
   docs/武将标签/generals-tags.xlsx        40 次（脚本/检查/生成器）
   docs/design/data-position-score.md         17 次（其中 6 次带 :206 行号）
   docs/design/data-general-calibration.md       4 次
   docs/design/test-selfplay.md       4 次
   docs/design/mode-roguelike.md            5 次
   docs/design/AI决策链路/01-…              2 次（仅文档与 CHANGELOG 历史条目，代码无引用）
```

问题有三：

1. **设计文档之间零互链**。`ai-play-scoring.md` 与 AI 链路 02 讲同一套出牌顺序，`ai-opponent-model.md` 与 `ai-keep-tendency.md` 是"总模型 / 子模型"关系，`data-position-score.md` 与 `data-general-calibration.md` 是"评分消费 / 数据生产"关系——四组关系全靠读者自己推断，没有任何一侧写出"上游是谁、下游在哪"。
2. **代码引用是单向静默的**。没有检查校验 `docs/设计` 里的路径是否存在，所以合并 `generals-changelog.md` 后两处引用至今无人发现。
3. **README 只做目录，不做状态**。读者无法从索引看出哪篇是当前口径、哪篇是历史快照——这正是 `test-selfplay.md` 里"248 将"混在设计稿里误导人的原因。

### 目标形态：三链，每篇头部三行

按"数据 → 口径 → 实现 → 验证"四条链显式写上下游：

| 链 | 上游（生产） | 中游（口径） | 下游（实现 / 消费） |
|---|---|---|---|
| 武将数据 | `武将标签/generals-tags.xlsx` | `data-position-score.md`、`data-general-calibration.md` | `gen-general-tags.mjs` → `general-tags.ts` → `position-score.ts` → `reports/position-scores.md` |
| 出牌与判断 | 引擎代码 | `ai-play-scoring.md`、`ai-opponent-model.md`、`ai-keep-tendency.md`、`ai-taunt-vector.md` | `local-ai-play.ts`、`ai-policy.ts`、`ai-taunt.ts`、`hand-tendency.ts` |
| 验证 | 引擎 + AI | `test-selfplay.md`（只留口径） | `selfplay-*` 命令 → `.batch/` → `CHANGELOG.md` 的 F 编号 |

统一文档头（三行，写死格式，不写正文历史）：

```markdown
> 状态：有效 ｜ 基线：HEAD <hash> ｜ 核对：2026-12-06
> 上游：文档名（相对路径）｜ 下游：`client/src/engine/xxx.ts`（函数名，不写行号）
> 生成/校验：<命令，若有>
```

`状态` 只允许三值：**有效**（描述当前实现）、**部分过期**（方法有效、数字待更）、**已归档**（只作历史，不再维护）。这一列比任何目录层级都更能防止误读。

---

## 五、更新方案（按性价比排序，四步）

### P0 · 事实纠偏（已执行，2026-12-06）

> 执行结果：不再改数字，而是按作者要求**把计数从正文里拿掉**。
> - `arch-overview.md`、`data-position-score.md`、`data-general-calibration.md`、`ai-keep-tendency.md`、`ai-opponent-model.md`、`test-selfplay.md` 六篇的当前态计数（377 / 385 / 323 / 330 / 331 / 382 / 248 / 746 / 75 片）全部改为「随 `BRAWL_POOL_IDS` / 生成脚本输出变化」或「由 `_archetypes-check` / `checks-manifest` 守护」。
> - 批次历史里的数字保留，但 `ai-keep-tendency.md` 第二至第八节前加了一句「这些是当时的快照，现状看 `BRAWL_POOL_IDS`」。
> - 规则写入 `docs/README.md`（design 小节）与根 `AGENTS.md`「文档分流」表：design 不写死计数，实际数字只看 `reports/`。
> - 余项同日清完：`2026-12-03-ui-polish.md` 状态头改为「四期全部实施」；`skills-inventory.mjs` 头注释去掉两份不再生成的 md、`changelogPath` 改读根 `CHANGELOG.md`（`includes` 匹配，实测通过）；`skill-hooks.ts` 的注释改指 `CHANGELOG.md`；三份快照重跑（`position-scores.md` 512 行、`general-selfplay-report.md` 42 行、`inventory.json` 为 385 将 / 765 技能）。

1. `arch-overview.md`：385 名 / 83 条检查 / 乱斗 331；技能数改为"以 `node scripts/audit/skills-inventory.mjs` 输出为准"（当前 746 已不可信）。
2. `data-position-score.md`、`data-general-calibration.md`、`ai-keep-tendency.md`、`ai-opponent-model.md`、`ai-play-scoring.md`：按第三节表格逐处改数（共 11 处）与模块名（1 处）。
3. `2026-12-03-ui-polish.md`：状态头改为"期 1–4 均已实施（未提交）"，片数 75 → 83。
4. 两处死链：`skill-hooks.ts:1029` 注释改指 `CHANGELOG.md`「generals.ts 调整记录」；`skills-inventory.mjs` 头注释删掉 `inventory.md` / `findings.md` 两行，`changelogPath` 改指 `CHANGELOG.md`（并确认它确实解析新文件的章节标题）。
5. 重跑三份快照（不入库，只是别让旧快照被当现状）：
   ```powershell
   cd client
   npm run report:position > ..\docs\reports\position-scores.md
   node scripts/audit/skills-inventory.mjs
   ```
   `report:generals` 100 局耗时较长，按需再跑。

验证：`npm run check` 无新增失败；`git diff docs` 只出现数字与注释行。

### P1 · 拆掉两篇混装文档（已执行，2026-12-07）

**① `test-selfplay.md`（1021 行）→ 拆两份**

| 保留在 `design/`（口径与方法） | 迁到 `log/`（实验流水） |
|---|---|
| L1–121（三层验证总述、固定种子回归、胜率、失误分类、按将报表） | L122–403（阶段 A、逐将策略、团队伤害、给牌需求、留牌模型、宏动作 PIMC、价值先验、上游移植、深搜预算） |
| L404–481（批量自对弈入口、回归节奏、搜索观测口径） | L482–1021（11-18 至 11-19 的 A/B 初筛、量纲校准、ISMCTS 原型、预算与 CI、20 秒预算） |

产出：`design/test-selfplay.md` **206 行**（只留口径、命令与回归节奏，末尾指向历史记录）＋ `log/2026-11-selfplay-experiments.md` **831 行**。

**② `doc-engine-review-2026-12-05.md`（767 行）→ 拆两份，原文件删除**

- `log/2026-12-05-engine-review.md`：**82 行**，§0–§5（结论、必须更新、结构性问题、不完善处、已核对正常、处理顺序），末尾指向批次记录。
- `log/2026-12-05-engine-batches.md`：**694 行**，§6–§26 共 16 个「已落地」批次，标题改为「体检后实施记录（2026-12-05 起）」，后续批次继续往这份追加。

**③ `ai-keep-tendency.md` 的批次历史段**：本批未动。它的第二至第八节（约 510 行）全是逐将批次判据表，整段迁走会让文档只剩 30 行规则表；已在节前保留了「数字是当时快照」的注记，等作者确认要不要按同样方式拆。

### P2 · AI 链路：归档 + 重写（已执行，2026-12-06）

1028 个 `文件:行号` 的维护成本已经超过文档本身的价值，且无法批量修复（原文所指的旧行号在拆分后的文件里不存在对应行）。执行了推荐方案：

- 4 篇用 `git mv` 原样移入 `docs/log/2026-12-05-ai-chain/`，新增 `README.md` 写明「2026-12-05 快照、1,028 个行号按当时的单文件布局、勿按行号定位」；空的 `docs/design/AI决策链路/` 目录已删除。
- `docs/design/ai-decision-chain.md` 新建（86 行）：总入口 `aiAct` 的六步顺序、选将 / 集火 / 出牌 / 响应与技能四条链、手牌与弃牌、信息边界、以及「想改什么 → 改哪里 → 先读哪篇口径」速查表；**全部按文件 + 函数名定位，零行号**。
- `docs/README.md` 的设计表换成新文件，log 表补上归档目录与命名约定。
- 代码侧无引用需要改（`design/AI决策链路/01-…` 的 2 处引用只存在于文档与 `CHANGELOG.md` 的历史记录里）。

残留在归档文档头部的旧路径（`docs/design/AI决策链路/…`）按历史原样保留，由归档 README 统一说明。

### P3 · 命名与整合（已执行，2026-12-07）

按作者要求执行了改名（此前判断"收益低"是站在方便维护的角度，作者明确要统一规则，成本可接受）。

**命名规则**（已写进 `docs/README.md` 与 `AGENTS.md`）：`design/` 用 `<领域>-<主题>.md`，领域取 `arch-` / `ai-` / `data-` / `mode-` / `test-`，全小写 ASCII；`log/` 用 `YYYY-MM-DD-<主题>.md`。

**改名映射（12 个，全部 `git mv` 保留历史）**

| 旧 | 新 |
|---|---|
| `DEVELOPMENT.md` | `arch-overview.md` |
| `ai-决策链路.md` | `ai-decision-chain.md` |
| `play-scoring.md` | `ai-play-scoring.md` |
| `taunt-vector.md` | `ai-taunt-vector.md` |
| `opponent-hand-model.md` | `ai-opponent-model.md` |
| `keep-tendency.md` | `ai-keep-tendency.md` |
| `position-scoring.md` | `data-position-score.md` |
| `general-calibration.md` | `data-general-calibration.md` |
| `roguelike-mode.md` | `mode-roguelike.md` |
| `oddity-mode.md` | `mode-oddity.md` |
| `point-pick.md` | `mode-point-pick.md` |
| `selfplay-validation.md` | `test-selfplay.md` |

**引用修复**：`README.md`、`AGENTS.md`、`docs/README.md`、各 design 文档、`client/` 下 8 处代码注释（`gen-general-tags.mjs` ×2、`tag-score.ts`、`general-tags.ts`、`general-metrics.ts`、`search-stats.ts`、`_general-report.ts`、`_pair-calib-game.ts`、`roguelike-cards.ts`）全部换成新名；同时删掉 6 处已失效的行号后缀（`…md:206` 之类）。历史 `CHANGELOG.md`、归档快照与 `reports/` 保留旧路径（快照下次生成即自动更新）。

**互链**：12 篇 design 文末各加「相关文档」块，写清上游 / 下游（此前只有 README 单向指，设计文档之间零互链）。

**整合判断：不合并任何两篇**，理由：

- `ai-keep-tendency.md`（561 行）与 `ai-opponent-model.md`（372 行）是"子模型 / 总模型"，但前者的主体是逐将批次判据表，合并成 900+ 行只会更难读；已在两边互链并注明从属关系。
- `ai-play-scoring.md` 与 `ai-decision-chain.md` 一个讲评分公式、一个讲链路顺序，合并会失去"查公式"和"查流程"两种入口。
- `data-position-score.md` 与 `data-general-calibration.md` 是"消费口径 / 生产方式"，读者与运行方式都不同（一个读表、一个跑对局）。
- `mode-oddity.md` / `mode-point-pick.md` 各 40–80 行，同属选将阶段但机制独立；合并后只能叫"选将附加规则"，名字反而模糊。
- **真正的重复在 `README.md`（根）与 `arch-overview.md`**：项目结构树、`npm run check` 说明两处内容重叠。处理方式是保留 README 的"一眼看懂"版并在两处加指向 `arch-overview.md` 的链接，不删段（根 README 面向使用者，删掉反而降低可读性）。

**残留的 1 处失败点**：`client/checks/modes/Roguelike/_checks-roguelike.ts` 的 `tsc` 报错（`Property 'includes' does not exist on type 'LogEntry'`）不是本批引入的——该文件是并行改动的新文件（未跟踪），本批只改过其中的文档路径字符串，未改逻辑。

### P2 后的引用核实

全仓扫过 `design/AI决策链路` 与 `AI决策链路/`：`client/` 下**没有**引用；命中的只有归档文档自身头部、`CHANGELOG.md` 的历史条目与旧体检报告——按历史原样保留。

---

## 六、不建议做的事

1. **不要在没有 grep 校验的情况下改名**：`data-position-score.md` 一项被代码引用 23 次、`data-general-calibration.md` 4 次、`test-selfplay.md` 4 次，改名必须同步改注释与 README，并用 `grep -rn "<旧名>"` 确认为 0（本次已按此执行）。
2. **不要给 AI 链路 4 篇续写行号**：拆分后的 `local-ai.ts` 还会继续变，行号注定二次失效；要么只写函数名，要么不写位置。
3. **不要把手写计数写进 design**：377→385 这类偏差已经发生三次（377、330、323）。凡是能由脚本产出的数字（武将数、技能数、检查片数、池规模、表行数），design 里只写"由 `<命令>` 产出，见 `reports/`"，把数字留给快照。
4. **不要把 `reports/` 的内容评审进结论**：`position-scores.md`、`general-selfplay-report.md`、`inventory.json` 都是 2026-12-05 的旧快照，重跑即可，不必逐条比对差异。

---

## 七、执行顺序与验收

| 步骤 | 动作 | 验收 |
|---|---|---|
| 1 | P0 全部 5 项（已执行） | `git diff --stat docs` 只有数字/注释改动；`npm run check` 不新增失败 |
| 2 | P1 拆分（已执行，两篇） | `design/` 下不再有带日期的章节标题（`^## .*2026-` 命中 0）；两份新 log 能被 README 链到 |
| 3 | README 改成四类 + 分组表（已执行） | 索引里的路径全部 `Test-Path` 通过 |
| 4 | P2 归档 + 新总纲（已执行） | `design/` 下不再出现 `文件:行号`（`grep -c '\.ts:\d+'` 为 0） |
| 5 | P3 改名 + 互链（已执行，2026-12-07） | 12 个文件改名后 `grep -rn` 旧名在 `client/ docs/ AGENTS.md README.md` 为 0（历史 log 除外）；每篇 design 末尾有「相关文档」 |

第 3 步之后建议加一条低成本检查（放 `client/checks/repo/`）：解析 README 与 design 文档里的相对链接，校验目标存在；这能把"改名/拆分后忘改引用"从人工发现变成 CI 拦截。是否加，等作者定。

### 已落地：链接校验进 CI（2026-12-07，F-163）

作者点了这一条，已实现为 `client/checks/repo/_doc-links-check.ts`，登记进 `client/checks-manifest.json`，因此 CI 的「引擎规则自检」（`npm run check`）直接覆盖，`ci.yml` 未改。

- 校验范围：`docs/` 全部 Markdown（`reports/` 为生成快照，整目录跳过）+ 根 `README.md`；只校验相对链接，跳过 `http(s)`、`mailto`、页内锚点。
- 四条断言：相对链接目标存在；`design/` 文件名符合 `<领域>-<主题>.md`；每篇 design 有「相关文档」块；`docs/README.md` 索引覆盖全部 design。
- 反向验证：临时往 `README.md` 追加一条 `design/__nope__.md` 链接 → FAIL 且退出码 1；还原后全绿。
- 单跑：`npm run check -- doc-links`。

### 追加：log / audit / reports 的职责边界（2026-12-07，F-164）

作者追问「log、audit、reports 是否重复」「武将标签是否归入 design」，结论如下，改动同日落地。

**不重复，是三层职责**：`log/` 是人写的一次动作经过（体检、批次、方案），入库；`reports/` 是脚本可重跑的数字快照，不入库；`design/` 是当前口径。三者内容不互相替代，也没有该合并的正文。

**真重复只有一处，且是"删除没记进索引"**：`docs/audit/confirmed-findings.md`（HEAD 里 1,817 行）已整体并入根 `CHANGELOG.md` 的 F 台账（169 条 `F-*` 标题全覆盖），但工作区删掉后索引仍留着，提交会把旧文件复活。已 `git rm --cached`。

**麻烦在词**：`audit` 曾同时指四样东西——旧目录 `docs/audit/`、脚本产物 `docs/reports/audit/`、人工报告 `2026-12-05-engine-audit.md` 与 `doc-audit-2026-12-06.md`。收口为：`audit` 只给脚本盘点，人工报告一律 `*-review.md`；三篇 log 顺带补齐日期前缀（`2026-12-03-ui-polish.md`、`2026-12-05-engine-review.md`、`2026-12-06-doc-review.md`），并把「log 文件名以日期开头」加成第五条断言。

**武将标签不迁 design**：它是 `gen-general-tags.mjs` 直接读取的 xlsx 数据源（32 处代码引用、4 条 `.gitignore` 模式指向该路径），design 放的是口径散文；迁过去等于把数据源伪装成文档。README 里改称「手工数据源」即可；真正该清理的是 `generals-tags-3v3-suggest.*` 这类一次性建议值产物，核入主表后删掉。

**另发现（未处理）**：`CHANGELOG.md` 的 F 编号有两套序列，`F-016`～`F-021` 各出现两次（台账顶部与后续批次段各一人为），编号唯一性规则实际已被打破，需要作者定是否重编。


