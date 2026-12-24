# 技能规则审计（不开对局的自主盘查）

目标：不打开对局，也能在离线上批量找出「①结算顺序不对 / ②技能没按描述发动」两类 bug，并走一条固定的修复流水线。首批落地的是检测器 A 的「限次 / 限定技」一层，其余条目按本文第五节迭代。

## 1. 为什么现有检查抓不到这些 bug

| 现有手段 | 它验证什么 | 漏在哪 |
|---|---|---|
| `checks/data/skill-spec.tsv` + `asserted` 断言 | 安排好的局面下最终状态对不对 | 只验证最终状态、不验证**结算先后**；断言与实现同源，缺反例 |
| `_wiring-gate-check.ts` 等接线门禁 | 技能「有没有发动过」 | 不查发动次数、时机、结算结果 |
| `selfplay:bug` 的 `invariant-monitor` | 状态本身是否合法（牌区重复、体力越界……） | 不读技能文本 |
| 自对弈 `selfplay:review` | 错手（AI 强弱） | 不判规则对错 |

因此新增一层**规则对账**：把技能文本里能机械判定的硬条款（限次、数值、时机）拿出来，在自对弈每一步后拿「真实发生的事件」对账。

## 2. 检测器划分与进度

| 检测器 | 干什么 | 状态 |
|---|---|---|
| **A 自弈规则对账器** | 自对弈每步后按文本硬条款对账（限次 / 数值 / 阶段时机） | 限次 + 限定技 + 阶段时机 + 摸牌数值 **已落地**；弃置 / 伤害 / 回复数与公式待做 |
| **B 变异审计** | 机械变异实现并跑对应断言，断言仍全绿 ⇒ 断言抓不住这类错 | **已落地（数值 / 次数层）**：`npm run audit:mutate -- --kind=value [--run --skill=<id>]`，见 §3.7 |
| **C 顺序专项** | 依 `map:anchors` 的锚点 / order 应序表做同时机组合触发矩阵与 order 对调反测 | **已落地（order 对调反测）**：`npm run audit:mutate -- --kind=order [--run --pick=N]`，见 §3.8 |
| **D 逐将条款审计** | `audit:skills` 输出文本、条款、挂载点、实现片段、现有断言、自对弈发动率，逐条核差异 | **已落地（静态盘点 + 单技能详情卡）**：`npm run audit:skills [-- --skill=张裕]`，见 §3.9 |

## 3. 检测器 A：限次 / 限定技 / 阶段时机 / 摸牌数值

### 3.1 判据（`src/engine/rule-reconciler.ts` 的 `parseSkillUseLimit` / `parseSkillPhaseOpening` / `parseSkillStaticDrawCount`）

- `限定技`（`SkillType.LIMITED`）→ `game` 作用域，上限 1；描述里写「重置 / 视为未发动 / 再次发动 / 重新发动」的跳过。
- 描述第一句里 `每回合限N次` → `turn`；`每轮限N次` → `round`；`每阶段限N次` / `出牌阶段限N次` → `phase`。
- 读不准就跳过（宁漏勿误报）：有动态上限（`hasDynamicSkillLimit`，与 `skill-max-uses.ts` 同口径）、按牌名 / 目标 / 类别 / **选项**计数的（`每名角色|每种牌名|每种类别|每个目标|每项|每个选项|各限|每种花色`）、第一句带 ①② 的多段技能。
- 阶段时机（语义解析）：技能描述里的阶段约束与 `noteSkillUsed` 时的 `state.turnPhase` 对账，不符报 `skill-phase-mismatch`。覆盖三类文本：
  - **A 类阶段开头**：阶段名开头后可接 `限N次 / 限X次（…） / 每项限一次 / 每项各限一次 / 各限一次 / 每种花色限一次 / 每名角色限一次`，以及 `出牌阶段开始时 / 结束时 / 开始前`、`准备阶段和结束阶段`（多阶段取并集）、`摸牌阶段，若…你可以…`（条件句）、`出牌阶段，当你使用牌时…`（阶段内触发）；`限定技，出牌阶段…` / `锁定技，…` 前缀先剥掉再判；
  - **B 类 ①② 多段**：逐段解析，每一段都必须有阶段约束、取各段并集（如雅俊 ①摸牌阶段 ②出牌阶段开始时 → 两阶段都允许；渐营 ①出牌阶段内 ②出牌阶段限一次 → 仅 action）；`①②` 只是阶段技能内部选项（整备）、或 ① 前是无阶段前缀（`锁定技，` / `每轮各限一次，` / `可选一至两项：`）时按对应规则拆段；
  - **句中限定**：`于/在你的出牌阶段内`（如渐营①、龙临主触发）。
  - **阶段边界**：`阶段开始时 / 开始前` 允许紧邻的前一阶段（引擎 `beginActionPhase` 在 `turnPhase` 仍为 DRAW 时询问「出牌阶段开始时」技能，如辖命），`阶段结束时` 允许紧邻的下一阶段；同 `turnSerial + 阶段` 重复发动只报一条；缺 `turnPhase` 的夹局不猜。
  - **读不准就跳过**（宁漏勿误报）：「或当你受到伤害后 / 或你造成伤害后 / 或每回合 / 或其他角色使用牌后」等非阶段替代项（任意阶段都能发动）、B 类里任一段无阶段约束（`你的手牌上限+X` / `当你使用牌时` / 回合外触发）、描述后半段另起「然后当你… / 。当你… / ；当你…」新触发。
  - 实测：`client/.batch/explore-phase-semantic.ts` 对去重后 1118 个技能解析出 401 个受约束技能（A 类非固定句式 85/103，B 类 9/40，其余按上述规则判为无阶段约束）；100 局快档自对弈（9000–9099）触发 132 个受约束技能 / 804 次发动，0 失配；`audit:rules --from=9300 --count=60` 0 违例。
- 摸牌数值：文本写死「摸N张牌」且 N≥1、文本无 `补至 / 至多 / 最多 / 至少 / 半数 / 一半 / 各摸 / 每种 / 额外 / 翻倍 / 改为 / 随机 / X / 或 / 斜杠 / 分号 / ① / 编号选项`，且全文该句式的数字唯一时，`checkRuleReconcile` 增量扫 `state.log` 里带该技能「【名】」且含「摸了 M 张牌」的行（跳过含 `补至 / 至多 / 最多 / 至少 / 各摸 / 每种 / 新出现 / 额外 / 翻倍 / 改为 / 种花色` 的行），M≠N 报 `skill-value-mismatch`。150 局实测检查 281 行，0 失配。弃置 / 伤害 / 回复数受手牌不足、人数、加成 / 减伤等动态修正，宽口径实测 60 局出 11 条候选全部误报，暂不纳入。

### 3.2 计数口径：订阅 `noteSkillUsed`，不数日志行

一次发动可能写多条「发动【X】」文案（伪溃 / 奇策 / 奇谋 / 博图 / 保族都出现过），按日志行计数会把 1 次读成 2 次。

- `combat-stats.ts` 的 `noteSkillUsed(state, actor, skillName, origin)` 是「真正发动」的唯一钩子；新增 `addSkillUseListener` 让观察者同步收到通知，并在 `undo`（主动技实现校验失败退回）时收到撤销。
- `origin` 区分入口：`active`（`handleUseSkill`）、`confirm`（`SKILL_ACTIVATE_CONFIRM` 确认，含主动技发出的同 id 二次确认）、`pick`（后续选牌步骤补记）。主动技 `active` 打点后，同 `(座位, skillId)` 的第一次 `confirm` 视为同一次发动的第二步，只计一次（谄谀 / 摧锋的处理器把真技能 id 推进确认队列）。
- 技能定义按 id 去重（原生 + `acquiredSkills` 多份定义不重复计数）。

### 3.3 作用域键取实时状态

| 作用域 | 键 | 说明 |
|---|---|---|
| 每回合 | `state.turnSerial` | 每次换人行动 +1 |
| 每轮 | `state.roundSerial` | 「每名存活角色各行动一次记为一轮」；不能用行动单元大回合的 `roundNumber`（博图自己的每轮计数就用 `roundSerial`） |
| 每阶段 | `turnSerial:turnPhase:actionPhaseSerial` | 同回合第二个出牌阶段重新计数 |
| 整局 | `game` | 限定技 |

缺 `turnSerial` / `roundSerial` 的夹局直接跳过，不猜。

### 3.4 复原必须显式告知：`noteSkillUsesReset`

很多限次 / 限定技会被**别的**技能复原（被复原技能自己的文本看不出来）：再砺→击虚、惶汗→保族、献馘→摧锋 / 登难、解烦回合结束复原、中流→武将牌上全部技能、探乱→蛮后、啸咏→观骨、狩虎→自身。

实现一处复核 / 重置代码时，在清掉该技能「已发动」标记的同步位置调用：

```ts
noteSkillUsesReset(state, general, skillIdOrName)   // 只清该技能
noteSkillUsesReset(state, general, '*')             // 清该角色全部技能（「武将牌上的技能视为未发动过」）
```

不清零就会被对账器误判为超发；新增此类复原逻辑时忘记调用，`audit:rules` 会以 `skill-*-limit` 报出来。

### 3.5 入口与产物

```bash
npm run audit:rules -- --from=2400 --count=200          # 快档自对弈 200 局，给各技能计「发动次数」并跑完整局
npm run audit:rules -- --seeds=2474 --verbose           # 单批复跑，逐条打印违例（违例里带 seed/step/座位/技能 id/作用域键）
```

- 选项：`--pool`（默认 brawl）、`--full`（开搜索，慢）、`--max-steps`（默认 8000）、`--out`、`--no-write`。
- --coverage：追加「技能覆盖」统计（
oteSkillUsed 发动 + 日志提及双口径，只看本次自对弈里出场过的武将），列出自对弈中一次都没出现的技能作为检测器 D 的候选清单（120 局规模下约有 500+ 个零出现，其中出场武将的技能约 100 个，需逐条人工核对是「AI 没用」还是「根本没触发」）。
- 产物在 `.batch/rule-audit-<时间戳>/`：`summary.txt`（通过 / 卡死 / 报错局数 + 按技能聚类的违例）与 `violations.jsonl`。
- 退出码：0 = 无违例；1 = 有违例或有对局异常；2 = 参数错误。
- 同一个对账器也挂在 `assertStateInvariants`（`SGS_INVARIANT_MONITOR=1` 时生效），违例以 `InvariantViolation` 抛出，`selfplay:bug` 的 `failing.jsonl` 与 `scripts/invariant-to-check.mjs` 可直接接住。

### 3.6 当前覆盖面的已知边界

- 只统计经过 `noteSkillUsed` 钩子的发动（主动技入口、确认型技能确认、`pick` 补记）；纯响应型技能（如「打出【闪】时」转换）没有打点，对账器看不到，属漏报不属误报。
- 文本是第一句的固定句式匹配，改版文本换了表述会变成「跳过」，需要补 `parseSkillUseLimit` / `parseSkillPhaseOpening` / `parseSkillStaticDrawCount` 的判据与 `_rule-reconcile-check.ts` 的断言。
- 阶段时机按语义解析，不是字符串死匹配：阶段开头 / 阶段内触发 / ①② 多段逐段取并集 / 阶段边界紧邻阶段；但「或当你受伤后」「回合外」「每回合」等非阶段替代项与 B 类中无阶段约束的段会让整条跳过（任意阶段合法）；「回合开始时 / 每轮开始时」等未映射到 `TurnPhase` 的时机也跳过。
- 摸牌数值只查日志里带技能名且字面「摸了 M 张牌」的行：技能名靠 `【名】` 匹配，同名技能（如闭月与界闭月）都查，公式化摸牌（「摸X张牌」「摸至多两张牌」「补至…」）一律跳过；弃置 / 伤害 / 回复数尚未纳入。

### 3.7 检测器 B：数值 / 次数变异（`scripts/audit/mutation-audit.mjs --kind=value`）

- 输入：`checks/data/skill-spec.tsv` 中 `state=asserted` 的「数值 / 次数 / 效果」条款里出现的数字 N；在技能实现所在文件（优先非 `ai-*` 文件，`generals.ts` 除外）的 id 命中点上下窗口里找同值的数字字面量。
- 变异：`N → N-1` / `N+1`；只改那一行的第一个独立数字。跑完立刻还原源码（`finally` + `SIGINT/SIGTERM/SIGHUP` 兜底）。
- 判定：跑该技能关联的 `_checks-*.ts` 检查片（按技能 id 或中文技能名在 checks 源码里的命中自动定位，也可 `--check=<切片子串>` 覆盖）；全绿 ⇒ `GAP`（该数值没有被断言锁住）；任一红 ⇒ `ok`（已锁住）。
- 退出码：`--run` 存在 GAP 时 1。**只做静态清单时不会改动源码**（默认 `--kind=value` 不带 `--run`）。

### 3.8 检测器 C：同时机锚点 order 对调反测（`scripts/audit/mutation-audit.mjs --kind=order`）

- 输入：扫描 `src/engine/**` 全部 `register*(...)` 挂载点，按「注册函数 + 首参（阶段 / 键）」分组，只保留带数字 order 的挂载点；同组 ≥2 个即「同时机锚点」，相邻 order 两两成对（当前约 29 组 / 123 对）。
- 变异：把一对挂载点的 order 数字互换（同文件则从后往前替换，避免偏移错位）。
- 判定：跑两个文件各自推导出的关联 `_checks-*.ts`；仍全绿 ⇒ `GAP`（结算先后没有断言锁住）；任一红 ⇒ `ok`。
- `--pick=N` 只跑静态清单里编号 N 的那一对。

### 3.9 检测器 D：逐将条款审计（`checks/engine/_skill-audit.ts`，`npm run audit:skills`）

- 输入：池内技能（`GENERALS` + `BRAWL_POOL_IDS`，按 id 去重）、`checks/data/skill-spec.tsv`、`checks/data/skill-spec-unlisted.json`、`src/engine/**`（generals.ts 除外）与 `checks/**` 的文本索引、最近一份带 `--coverage` 的 `.batch/rule-audit-*` 产物。
- 输出五类缺口：
  - `pending`：skill-spec 里 `pending` / `partial` 的未断言条款；
  - `unlisted`：文本有限次但不在条款表的待收敛队列；
  - `unmounted`：`generals.ts` 之外 `src/engine` 零引用（锁定技除外；变体 id `_jie_` / `_jing_` / `_sp_` 若基 id 有实现则不算）；
  - `unchecked`：`checks/**` 里没有任何一行提到技能名或 id；
  - `zero`：最近一次 coverage 里出场武将的零出现技能（既未 `noteSkillUsed` 也未在日志出现「【技能名】」）。
- `--skill=<id|中文名|武将>` 输出单技能详情卡：文本、条款逐条（state/kind/clause/expect/assert）、实现命中行、断言命中行、覆盖状态。
- 产物 `.batch/skill-audit-<时间戳>/summary.txt` 与 `gaps.json`；只读盘点，退出码 0。

## 4. 断言

`checks/engine/_rule-reconcile-check.ts`（登记在 `client/checks-manifest.json`，紧跟 `_checks-invariants.ts`）：

- 文本判据：该认的认（turn / round / phase / game、每回合限两次）、该跳的跳（按牌名 / 目标 / 选项计数、①②多段、动态上限）；阶段语义判据（A 类阶段开头多种句式、条件句、阶段内触发、多阶段并集、阶段边界紧邻；B 类 ①② 逐段并集、任一段无约束跳过、①② 是选项不拆段、无阶段前缀不挡拆段、后半段另起触发跳过）；摸牌静态值判据（含「否则可以摸一张或两张」「至多」「X」「各摸」跳过）。
- 计数与作用域：用真实技能定义 + `noteSkillUsed` 真实钩子验证超发能报、换回合 / 换阶段 / 换轮不误报、同 id 双份定义不重复计数、`undo` 回滚、主动技 `active` + 同 id `confirm` 合账、限定技被 `noteSkillUsesReset` 复原后重新计数、按 id 与 `'*'` 复位。
- 阶段时机与摸牌数值：闭月在结束阶段发动不报、在出牌阶段发动报 `skill-phase-mismatch`、同回合同阶段热只报一条、缺 `turnPhase` 不报；闭月日志摸 1 张不报、摸 2 张报 `skill-value-mismatch`、「补至」类日志跳过。

## 5. 修复流水线与后续

每条违例的处理顺序：`audit:rules` 的 `summary.txt` 取 seed/step → `npm run repro -- --seed=... --focus-step=...` 或 `audit:rules -- --seeds=... --verbose` 复核 → 判「误报（口径不全）」还是「真 bug」→ 误报补口径 + 一条断言；真 bug 按仓库修复纪律（一个根因一条断言、记 `CHANGELOG.md`、技能实现改动先等作者确认）走。

后续迭代：A 的弃置 / 伤害 / 回复数与文本公式（受人数、手牌不足、加成 / 减伤影响，需逐类先按自对弈实测收窄口径再落地）；B 的边界比较符变异（`<` / `<=`）与 C 的「同时机组合触发矩阵」（多技能同时满足条件时的先后断言）。D 的 pending 条款已清零（`skill-spec.tsv` 全部 `asserted`，`_skill-spec-check.ts` 的 `SPEC_UNASSERTED_BUDGET` 收紧到 0），新条款不再允许以 `pending` 入库。

## 相关文档

- 技能文本 / 条款 / 断言的权威口径：`client/checks/data/skill-spec.tsv`、[test-skill-rule-baseline.md](test-skill-rule-baseline.md)
- 技能挂载点与 order（检测器 C 的输入）：[arch-trigger-model.md](arch-trigger-model.md)
- `noteSkillUsed` 与战绩统计：`client/src/engine/combat-stats.ts`
- 不变量监控（同一出口）：`client/src/engine/invariant-monitor.ts`、`client/checks/engine/_checks-invariants.ts`
- 对局内报 bug 现场包（人工发现单条问题的入口）：[test-bug-bundle.md](test-bug-bundle.md)