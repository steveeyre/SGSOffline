# SGSOffline 协作入口

## 0. 新会话 / 任意智能体先读（30 秒上手）

本仓库是纯前端三国杀单机版（TypeScript + React + Vite，无后端）。第一次接手先做：

```bash
npm install
npm run where -- <武将名/武将id/技能名/skill_id/关键词>   # 输出定义、条款、实现、断言、手册与下一步命令
npm run typecheck                                         # 秒级类型检查；对应 cd client && npx tsc --noEmit
```

**完整操作剧本**见 [docs/design/arch-ai-operations.md](docs/design/arch-ai-operations.md)：目录/权威源速查、常见改动步骤、检查地图、失败对照与回报模板。遇到本文件没写到的具体做法，先去那里找；不要凭猜测改生成物或基线。

| 任务 | 入口 / 剧本 | 最小验证 |
|---|---|---|
| 新增武将 | playbook §1.1：`generals.ts` 定义与将池 → `general-archetypes.ts` → `generals-tags.xlsx` + `tags:gen` → 原画 → 技能包 → AI 接线 → 条款/断言 → 手册 | `npm run typecheck`；`npm run check -- archetypes position-check images skill-spec skill-smoke`；`npm run handbook:check` |
| 改技能描述 | playbook §1.2：先改 `generals.ts` 权威文本，再同步 `skill-spec.tsv` 与断言标签，最后 `--accept=<skill_id>` | `npm run check -- skill-spec skill-text-lock`；再 `npm run handbook:check` |
| 改技能实现 / 新挂载 | playbook §1.3：先 `where` 找全部使用点，按 `arch-trigger-model.md` 选挂法，写一个会先失败的断言 | `npm run typecheck`；`npm run check:affected`；`npm run check:selfplay:fast` |
| 修 bug（检查 / 自对弈 / 玩家现场包） | playbook §1.4：现场包 `npm run bug -- <文件>` 或 `selfplay:bug` + `repro`；先留断言再修；按 SemVer 更新版本号与 `CHANGELOG.md` | 单跑断言片 → `check:affected` → `check:selfplay:fast` → 引擎核心补 `check:regression` → `npm run check` |
| 改 AI 策略 | playbook §1.6 + `ai-decision-chain.md` / `ai-strength-roadmap.md` | `check:swing` / 成对 A/B，不凭单次胜率转正 |
| 改 UI | playbook §1.7 + `arch-overview.md`；人工选择窗口不得由引擎代选 | `npm run typecheck`；`npm run build`；`npm run check -- selectors dock-registry design-token` |
| 改文档 / 手册 / 标签表 | playbook §1.8；design 文档需索引与「相关文档」块；生成物只从源重生成 | `npm run check -- doc-links`；`npm run handbook:check` |
| 任意改动先规划检查 | `npm run check:plan`（只打印不执行）或 `npm run check:plan -- --files=<文件列表>` | 按输出顺序跑定向检查，再跑收口验证 |

**硬规则（先记住，细节见下方与 playbook §4）**：

- 技能文本以 `client/src/engine/generals.ts` 为唯一权威；改文本必须同步 `skill-spec.tsv` 条款与含技能名的断言，再用 `_skill-text-lock-check.ts --accept=<id>`。
- **版本与更新日志**：版本号遵循语义化版本（`MAJOR.MINOR.PATCH`），当前为 1.0.0；**每次提交都递增版本号**（`npm run version:bump -- patch|minor|major`）并更新 `CHANGELOG.md`，口径见 `docs/design/arch-versioning.md`，`npm run check` 会校验一致性。
- **先探路再读全文**：优先 `npm run where -- <武将/技能/关键词>`，再用 Grep/Read 的 `offset/limit` 定向读取；**不要整读** `generals.ts`、`skill-spec.tsv`、`docs/handbook/`。大输出只看 `FAIL`、错误签名与结尾摘要。引用写「文件 + 符号/技能名」，不写易漂移行号。
- **权威优先级**：用户本轮明确指令 > 用户会话中已确认口径 > `generals.ts` 技能文本（语义）/ 当前代码与检查（实现） > `docs/design/` > `docs/archive/` 历史归档 / 素材评审表。冲突时以最新要求为准；设计文档与代码/检查不一致时先核实，不要盲从旧文档。
- **直接做 vs 先确认**：需求明确、范围在本任务内的实现/文档/断言/局部重构/生成物重建/定向验证可直接做并回报；只有规则口径存在多种合理解释、删除或重命名他人文件、修改全局基线数值、`git commit/push` 才先问。用户说「继续」即按当前批次自主推进，不逐步确认。`generals.ts` 的既有技能文本仍须按权威处理，不能未经要求改口径。
- **并行工作区协议**：开工先 `git status --short` 并查看相关文件最近修改时间；只碰任务相关路径，不覆盖/回退外部未提交改动（含并行会话改动）。禁止 `git add -A`、`git add -u`、`git commit -a`；提交前显式列路径并检查 `git diff --cached --stat`。检查失败的文件若在开工后被他人改过，只重跑该片并核实，不要顺手「修好」无关失败。临时脚本/日志只放 `client/.batch/`，不在根目录建 `.batch/`。
- **防假绿**：检查失败先定位根因。不要直接改 `*-baseline.json`、`EXPECTED`、`PRIMARY_FINGERPRINT` 等基线数值凑绿；文本锁只在条款与断言就绪后用 `--accept=<id>`，不用 `--write-baseline` 代替；不手改生成物（`general-tags.ts`、手册自动生成段、锚点表）；不要关闭搜索或改夹具绕过断言；未实际运行的验证必须写「未验证」，不得声称通过。
- **验证入口**：改动后先 `npm run check:plan`（只打印受影响检查，不执行）再按建议跑；`npm run check:affected` 只覆盖 `client/src/engine/*.ts` 的技能改动，不替代 docs/手册/标签/UI 检查。全量 `npm run check` 很长，长命令后台跑、超时设 ≥600000ms。
- 不自动 git commit；用户明确要求提交时，先在当前工作区让 `npm run check` 通过（引擎改动再 `check:regression`）再提交。
- Windows 环境默认 PowerShell：多条语句用 `;`（需要失败短路用 pwsh 7 的 `&&`），路径含空格用引号/`-LiteralPath`。

### 0.1 新会话 / 并行工作区自检清单

1. `git status --short`：确认已有未提交改动，区分自己的与并行会话的，不覆盖。
2. `npm run where -- <目标>`：先拿定义、条款、实现、断言与下一步命令。
3. 完成任务后 `npm run check:plan -- --files=<改动文件>`（或省略 `--files` 读 `git status`）：按输出的定向检查顺序执行，再按「收口验证」跑 `typecheck` / `selfplay:fast` / `regression` / 全量 `check`。
4. 回报按下方「完成时的回报格式」，明确哪些命令真正跑过、哪些未跑。

## 自对弈触发词（优先按此执行）

命中下列任一句（语义相同即可）就直接执行对应入口，不要重新设计流程。

| 用户说 | 入口 | 命令（在 `client/` 下执行） |
|--------|------|------------------------------|
| **“跑轻量自对弈，重点发现 bug”**（含“…尤其是引起对局崩溃或卡死的 bug”） | 轻量自对弈 | `npm run selfplay:bug -- --from=2000 --count=200` |
| **“跑自对弈，重点复盘分析发现错手，提升规则电脑水平”** | 自对弈复盘 | `npm run selfplay:review -- --from=3000 --count=4`（默认写 traces） |
| **“跑武将校准自对弈 / 用自对弈校准 generals-tags”** | 标签校准 | `npm run selfplay:pair:calib -- --cycles=8 --fast` |
| **“跑爬塔批量自对弈 / 看通关率和翻车层”** | 爬塔批量 | `npm run selfplay:roguelike -- --from=1000 --count=8` |

- 两条入口都由 `client/scripts/batch-selfplay.mjs` 驱动：`selfplay:bug` = `--profile=bug`（关闭搜索、重吞吐），
  `selfplay:review` = `--profile=strength`（完整搜索、重质量）。
- 标签校准走 `client/scripts/pair-selfplay-calib.mjs`（欢乐成双 4 席、无选将、全池均衡轮转），产物同时给出
  `calibration.csv` 与 `tags-diff.md`；口径见 `docs/design/data-general-calibration.md`，不会自动改 xlsx。
- 默认武将池统一为 **brawl（乱斗池）**；`--pool` 省略时不再跑 2013 池。
- 涉及“改动是否更强”的结论一律做成对 A/B：`check:swing` 默认乱斗池、3 个种子（6 局），每种子把补丁分别套在暖/冷方两局，对调座位抵消先手偏差。
- 仓库根目录有同名转发脚本，在根目录直接 `npm run selfplay:bug` / `npm run selfplay:review` 也可以，产物同样落在 `client/.batch/`。
- 命中后按下方对应小节执行，只读 `summary.txt` 与单个复现文件。

以下命令均在 `client/` 下执行；如果当前在仓库根目录，先 `cd client`。

---

## 轻量自对弈（找 bug：搜索关闭，重吞吐）

```bash
npm run selfplay:bug -- --from=2000 --count=200
```

- 默认关闭 PIMC/推演，单局超时 30 秒；每局独立子进程，崩溃或卡死不会中断整批。
- 200 局约 2–3 分钟；执行工具时把超时设为 ≥300000ms，避免被默认 2 分钟截断。
- 加 `--jobs=6` 可并发（每局仍是独立进程、独立超时，`games.jsonl` 行序与 `hash` 不变）：
  本机 16 核实测 6 局 `--jobs=3` 10 秒 vs `--jobs=1` 31 秒；单局内存约 1 GB，别超过 `--jobs=10`。
- 每轮用新种子段（如 2000–2199，下一轮 2200–2399）；不要反复只跑旧种子。
- 完成后**只读**：
  - `.batch/bug-*/summary.txt`
  - `failing.jsonl` 的前 20 条（按错误签名去重）
- 复现一个失败：

```bash
npm run repro -- --seed=2007 --pool=brawl --fast --dump=.batch/repro-2007.json
```

- 只读 dump 里的 `final.logTail`、`recent`、`rejected`、`error`、`final.pending`；不要读完整 `games.jsonl` 或整局日志。
- 复现卡死时退出码 1 是预期，dump 仍会写出；如果是崩溃且没有 dump，读 `failing.jsonl` 对应 seed 的 `stderrTail`。
- 每轮只修一个根因；修复后重跑同一批种子，并至少运行：

```bash
npm run check:selfplay:fast
```

- 引擎改动再补 `npm run check:regression` 和 `npm run check`。
- 判定：0 卡死、0 异常、0 超时、0 崩溃、0 协议错误，拒绝动作不超过 `--allow-rejected`（默认 0）。

---

## 自对弈复盘（找错手：完整搜索，重质量）

```bash
npm run selfplay:review -- --from=3000 --count=4
```

- 默认开启完整搜索，单局可能数十秒到数分钟，默认超时 900 秒；**不要用它跑数百局**。4 局通常需要数分钟；需要更多样本时再显式加 `--count=8`。
  （完整搜索档**别开高并发**：`--jobs=6` 实测 6/8 局在 900 秒被杀；这一档用 `--jobs=1..2`，并把 `--timeout` 提到 1200 秒以上。）
- strength 档**默认写逐动作轨迹**（`traces/`），`--no-trace` 才关：同一批对局可以直接喂
  `node scripts/run-engine-checks.mjs checks/engine/_value-train.ts --traces=.batch/<批次>/traces` 训练价值先验。
- 执行工具时把超时设为 ≥600000ms；超过 10 分钟请后台运行，不要用默认 2 分钟超时。
- 完成后**只读** `summary.txt` 中的：
  - `失误：...` 分类计数
  - `失误样本`（每条带 seed/step）
  - `搜索：...` 评估次数与耗时
  - `traces/seed-<seed>.jsonl`：逐动作轨迹，每条决策含候选与分数、`objective.reason`、选中键，
    以及动作前的手牌/装备/体力；复盘以它为准，不只看失误计数
- 单步复盘：

```bash
npm run repro -- --seed=3002 --pool=brawl --focus-step=88 --dump=.batch/repro-3002.json
```

- 一次只提出一个假设、只做一个补丁；先用少量种子做成对初筛：

```bash
npm run check:swing -- --patch=patch.json --games 3 --out=.batch/swing
```

- 3 个种子只做方向初筛（约 5–10 分钟），不作为最终结论；方向不对就丢弃补丁。
- 方向正确再后台扩大样本；只有“胜率提升且 `npm run check:regression` 不漂移”才保留补丁。

---

## 武将标签校准（欢乐成双均衡自对弈）

```bash
npm run selfplay:pair:calib -- --dry-run              # 只排阵容，看均衡性
npm run selfplay:pair:calib -- --cycles=4 --games=323 # 冒烟/小样本，约 8 分钟
npm run selfplay:pair:calib                          # 默认每将 8 次 = 646 局，约 15~20 分钟
```

- **没有选将环节**。driver 按“欠场次优先 + 随机抖动 + 重复搭档惩罚”逐局排 4 席：整批每名武将出场次数相同，
  每个座位的次数也相同，同一对武将基本只碰一次——不是“ABCD 打一批再 EFGH”。
- 指标口径（`docs/design/data-general-calibration.md`）：
  - **A / R**：自己回合内 / 回合外的手牌+装备净增（技能摸牌、收回、夺取 − 被夺 − 弃牌阶段被迫弃牌）；
  - **G**：给队友的牌 + 令队友摸的牌（归因给发起者，不重复计入 A/R）；
  - **C**：从敌方获得牌 + 日志里“弃置【敌方】的牌”；
  - **O**：对敌方造成的实际伤害；摸牌阶段保底 2 张与牌本身效果不计。
- 完成后**只读**：
  - `.batch/pair-calib-*/summary.txt`
  - `.batch/pair-calib-*/tags-diff.md`（只列样本 ≥ `--min-games` 且 |差值| ≥ 2 的项）
  - `calibration.xlsx`（另存的三页参考表）/ `calibration.csv` 仅按需抽查个别武将，不要整表粘进上下文
- 单局复跑：

```bash
node scripts/run-engine-checks.mjs checks/modes/HappyPair/_pair-calib-game.ts \
  --seed=7000 --lineup=xiahoushi,zhoutai,guohuai_jie,manchong_jie --fast --format=text
```

- 已有批次重新汇总（不跑对局）：`--reuse=.batch/pair-calib-xxx`。
- **不自动改 `generals-tags.xlsx`**：只在 CSV 里给“现有 / 建议 / 差值”，改表由人工确认。

---

## 爬塔批量自对弈（看通关率与翻车层）

```bash
npm run selfplay:roguelike -- --from=1000 --count=8
```

- 逐种子 spawn 一局完整爬塔，默认难度 1、走满 3 幕；`--per-act=6` 冒烟、`--difficulty=3` 提难度、
  `--search` 打开重搜索（很慢，默认关闭）。
- 完成后**只读** `.batch/roguelike-*/summary.txt`：通关率、翻车层、失败原因、节点胜率、战法 / 主将选取、
  战法分类分布、首领分布；单局细节看同目录 `runs.jsonl`，崩溃 / 超时看 `crashes.jsonl`；
  需要图表时直接打开同目录 `dashboard.html`，不要为可视化另起脚本。
- 玩家方也由 AI 接管，口径是「这套规则与数值能否被合理利用」，不是人类操作水平；出现崩溃 / 超时退出码为 1。

---

## 玩家报 bug（界面「报bug」导出的现场包）

对局里发现结算顺序不对、技能没按描述发动时，玩家在游戏内操作：

- 点一下出问题那条日志（把它所在的操作步设为焦点；不点则取最近一步）→ 点日志侧栏的「报bug」
  → 浏览器下载 `sgsoffline-bug-<对局ID>-a<步>.json`（默认在 `Downloads/`）。

助手侧（仓库内执行，`client/` 或根目录均可）：

```bash
npm run bug -- <文件>            # 省略路径 = 取 Downloads / .batch 里最新的 sgsoffline-bug-*.json
npm run bug -- <文件> --apply    # 在「该步执行前」的局面上重放该步，比对结算日志并打印重放后盘面
npm run bug -- <文件> --list     # 列包内全部操作步
npm run bug -- <文件> --step=23  # 换焦点步
npm run bug -- <文件> --skills=all
```

- 输出已含：对局与阵容、焦点步日志与前几步、步前盘面（待响应队列 / 无懈窗口 / 各座位手牌 / 装备 / 判定 / 标记）、
  行动者与日志提及武将的技能文本、本包日志范围内的技能「提及 / 发动」计数。先读它，再决定改哪。
- 玩家只需一句话说「应该先 X 后 Y」或「XX 应该发动」；局面细节从包里拿，不要让玩家复述。
- 修复后把复现场景写成 `checks/` 断言：照 `checks/engine/_bug-report-check.ts` 的写法，用
  `bundle.before.state` 做 JSON 往返 + `importSessionContext(state, bundle.before.context)`，再调与当时相同的入口。
- 现场包只读；快照只留最近 80 步，第 1 步没有步前局面，对局结束后不能导出（口径见 `docs/design/test-bug-bundle.md`）。

---

## 技能规则审计（不开对局，自主盘查）

```bash
npm run audit:rules -- --from=2400 --count=200   # 快档自对弈，按技能文本硬条款对账（检测器 A）
npm run audit:rules -- --seeds=2474 --verbose     # 单批复跑，逐条打印违例（带 seed/step/座位/技能 id）
npm run audit:skills                              # 检测器 D：静态盘点条款/挂载/断言/自对弈零出现缺口
npm run audit:skills -- --skill=张裕             # 单技能详情卡（文本、条款、实现片段、断言、覆盖）
npm run audit:mutate -- --kind=order              # 检测器 C：列出同时机锚点与可对调 order 序对（静态）
npm run audit:mutate -- --kind=order --run --pick=0   # 对调一对 order 跑关联检查片，判断是否被断言锁住
npm run audit:mutate -- --kind=value              # 检测器 B：列出可生成的数值 / 次数变异（静态）
npm run audit:mutate -- --kind=value --run --skill=<id> --limit=3   # 应用数值变异跑检查片
```

- 已落地检测器 A 的「限次 / 限定技」：`src/engine/rule-reconciler.ts` + `checks/engine/_rule-audit.ts`，
  产物 `.batch/rule-audit-<时间戳>/summary.txt` 与 `violations.jsonl`，有违例退出码 1。
- 检测器 D（逐将条款）：`checks/engine/_skill-audit.ts`，缺口分类 pending / unlisted / unmounted /
  unchecked / zero；`zero` 读最近一份带 `--coverage` 的 rule-audit 产物（没有就先跑一次）。
- 检测器 B / C（变异审计）：`scripts/audit/mutation-audit.mjs`；`--run` 会临时改写源码并在退出前还原，
  **不要与其他会话同时改同一批源码**；`GAP` 表示变异后断言仍全绿（该数值 / 顺序没有被断言锁住）。
- 计数来自 `noteSkillUsed` 真正发动钩子（`combat-stats.ts`，**不数日志行**）；作用域取实时状态
  （`turnSerial` / `roundSerial` / `turnPhase` + `actionPhaseSerial`）。
- **新增「视为未发动过 / 复原技能 / 重置」的代码时，在清掉已发动标记的同一位置调用
  `noteSkillUsesReset(state, general, skillId | 技能名 | '*')`**，否则该技能会被误报成超发。
- 覆盖面边界见 `docs/design/test-skill-audit.md`。

---

## 修复纪律（每轮都适用）

来源是历史返工统计：同类问题在两周内以不同武将、
不同文件重复出现，成本都花在重新定位上。

- **一个根因一条断言。** 修完要让 `checks/` 里某个检查在「修复前会失败」。
  只改实现、不留会失败的断言，等于这次修复下次要再做一遍。
  确实无法断言时，把复现条件写进 `CHANGELOG.md` 对应版本条目，并在回报里说明。
- **先判归属再动手。** 动手前先回答属于哪一类：字符串契约、AI 与引擎合法性不一致、
  变体继承、响应链重复入队。四类各有对应检查与修法，混在一起改会引入第二种不一致。
- **同一技能一次查完。** 改某个技能的判定时，搜出它的全部使用点一起确认，
  否则会出现改完一个使用点、另一个使用点才暴露的情况。
- **夹具不许把同一武将放进双方。** 镜像阵容（双方同名武将）会引出互激死循环——
  双 SP鲁肃【盟谟】互顶、双刘禅互放权——并把它伪装成「技能 bug」。真实对局由
  `localPickGeneral` 的「武将已被选走」和 `applyPointGenerals` 的 `taken` 拦住，夹具必须守同一条：
  点将阵容统一用 `checks/harness.ts` 的 `forcedLineup()`，不要手写 `warmPicked = coolPicked`。
- 每次提交按语义化版本递增版本号（`npm run version:bump -- patch|minor|major`），并在根目录
  `CHANGELOG.md` 的新版本条目登记改动（口径见 `docs/design/arch-versioning.md`）。
- 技能实现改动按 §0「直接做 vs 先确认」执行；`generals.ts` 的技能文本是权威。

## 字符串契约与变体 id

`skillId`、`pending.context` 键、技能子阶段后缀都是裸字符串，`tsc` 不会报错，
症状只会是「永远不触发」。改这些地方时按对应检查来：

| 契约 | 检查 |
|------|------|
| 源码里写出的技能 id 是否存在 | `checks/engine/_skill-id-check.ts` |
| 技能 id 的形状、归属、归一是否自洽 | `checks/engine/_variant-check.ts` |
| `context` 键的读写是否配对 | `checks/engine/_context-keys-check.ts` |
| `legal-actions` 与结算是否一致 | `checks/engine/_legal-check.ts` |
| `game-actions` 依赖方向 | `checks/engine/_import-guard-check.ts` |

变体技能（`<武将>_jie_<技能>` / `<武将>_jing_<技能>`）遵循：

- 变体形态只写在**中缀**。写成后缀 `..._jing` 不会被 `skillBaseId` 归一，
  会串到别的技能上。
- 基武将有同名技能 ⇒ 复用基 id 共享实现；没有 ⇒ 登记进
  `_variant-check.ts` 的 `VARIANT_ONLY_SKILL_IDS`。
- 文本与基实现不同、机制也不同 ⇒ 用独立基 id 并登记 `SEPARATE_BASE_SKILL_IDS`。
- 新增变体后必须回答「基武将的同名技能文本是否一致」，不一致就按上一条处理，
  不要靠归一蒙过去。

## 文档分流

`docs/` 按用途分四类，新增文档按内容归位；索引见 `docs/README.md`：

| 目录 | 放什么 | 写法 |
|---|---|---|
| `docs/design/` | 口径与设计 | 描述当前实现，不写日期流水；数字与行号以 HEAD 为准；**不写死计数**（武将数 / 技能数 / 检查片数 / 将池规模 / 表行数随数据变化，正文只写口径与产出命令，实际数字看 `reports/`） |
| `docs/archive/` | 1.0 之前的历史归档 | 旧更新日志与实施日志，只作追溯，不再维护，不参与索引与链接校验 |
| `docs/reports/` | 命令生成的快照 | 不入库（`.gitignore` 已忽略），只留生成命令 |
| `docs/handbook/` | 自动生成的武将操作手册草稿 + 作者维护攻略 | 机器生成（`client/scripts/gen-general-handbook.mjs`）；攻略内容直接维护在 `generals/*.md` 的「攻略整理（多来源整合）」小节与 frontmatter 的 `guideCovers`（生成时原样保留、不覆盖），不再有单独的攻略源目录；其余生成内容不要直接改 |

`CHANGELOG.md` 只记录各版本的变更；`docs/archive/` 保存 1.0 之前的历史记录；`docs/general-tags/generals-tags.xlsx` 是手工维护的数据文件，不属于以上三类。

命名：`design/` 用 `<领域>-<主题>.md`（`arch-` / `ai-` / `data-` / `mode-` / `test-`，全小写 ASCII）。
改名属于结构改动，必须同步 `README.md`、`AGENTS.md` 与代码注释里的路径，
改完 `grep -rn "<旧文件名>" client/ docs/ AGENTS.md README.md` 应为 0（`docs/archive/` 里的历史归档按当时记录保留旧路径）。
每篇 design 末尾有「相关文档」块写上下游，新增文档照此补齐。

这五条由 `checks/repo/_doc-links-check.ts` 守护（随 `npm run check` 进 CI，单跑
`npm run check -- doc-links`）：相对链接必须能解析、design 文件名守规则、每篇有「相关文档」块、
`docs/README.md` 索引覆盖全部 design。`docs/archive/` 历史归档与 `docs/reports/` 生成快照整目录跳过。

## 提交与工作区

- 结构改动（移动、拆分、改名、批量替换）与行为改动**分开提交**；混在一起就无法二分定位回归。
- 移动文件用一次提交完成并保持 `npm run check` 通过，不要边移边改逻辑。
- 临时脚本只放 `client/checks/`（共用 `harness.ts`）或 `client/.batch/`；`src/` 下不新增 `_` 前缀脚本。
  验证日志同样进 `client/.batch/`，不要落仓库根目录，也不要在仓库根目录再建 `.batch/`（历史遗留已归档到 `client/.batch/legacy-root/`）。
- 基础设施检查各写一片、各跑一个进程：`_checks-core`（原语与状态位）、`_checks-engine-rules`（引擎机制与模式规则）、
  `_checks-ai`（AI 决策）、`_checks-skills-1..5`（武将技能）。新增断言按主题放进已有分片：
  与具体武将无关的结算 / 日志 / 统计 / 询问流程 / 模式规则进 `_checks-engine-rules`，AI 决策进 `_checks-ai`，
  某武将的技能与它的 AI 行为进同一片技能分片。单文件超过约 3000 行就再开一片。
  拆分时原片保留前半段、新增 `<原片名>b.ts` 收后半段（在 `console.log('[段落]')` 边界处切），并在清单里紧跟原片登记；
  两片各自按实际使用裁剪 import、各自以 `finishChecks(...)` 收尾。
- 检查清单在 `client/checks-manifest.json`：新增/调整一片只改清单，不要再去拼 `package.json` 里的 check 长命令。
  单跑某几片用 `npm run check -- variant position`（按路径子串过滤）。
- 断言与夹具都在 `client/checks/harness.ts`：`check`/`finishChecks` 之外，`card()`、`buildMatch()`
  （3v3 空牌堆对局）、`buildBench()`（AI 基准固定阵容）、`findPending()`、`queue()` 也只此一份。
  检查文件按需导入（如 `import { buildMatch as build, card, check } from '../harness'`），不要在分片里再抄。
- 提交前 `npm run check` 必须通过；引擎改动再跑 `npm run check:regression`。
- **每次提交更新版本号**：按 SemVer 递增（修复 / 打磨 `patch`，新增 `minor`，不兼容 `major`），用
  `npm run version:bump -- <level>` 同步 `package.json`×3、`package-lock.json`、`README.md` 与 `CHANGELOG.md`，
  补全 `CHANGELOG.md` 新版本条目后再提交；提交信息用 `feat:` / `fix:` / `docs:` / `chore:` 等前缀。

---

## 通用约束

- 小模型只做三件事：跑固定命令、读 summary/单个 repro、提出单点修复。
- 不读完整对局日志；不一次改多个文件；不自动提交。
- 技能实现改动按 §0「直接做 vs 先确认」执行；`generals.ts` 的技能文本是权威。
- 搜索预算用固定节点数，不用墙钟裁剪；`--fast` 只用于找 bug 和性能基线。
- 批量产物在 `.batch/`（已忽略）；保留 `summary.txt` 与需要的 `repro-<seed>.json`，其余可清理。

---

## 完成时的回报格式

```text
改动：<一句话目标与范围>
修改文件：<路径 + 各一句话改动；不写易漂移行号>
定位：<npm run where 找到的关键文件 / 技能 id；可选>
验证：<命令 → exit code / 结果；未运行写“未验证”>
风险/待确认：<口径二义、基线变化、待作者拍板；没有写“无”>
下一步：<可选后续建议；没有写“无”>
```

批量自对弈任务额外带：种子段、搜索档位、完成/卡死/超时/拒绝计数、首个问题与复现命令。