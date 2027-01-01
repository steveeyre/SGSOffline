# 智能体操作手册（AI Onboarding）

> 面向第一次接手 SGSOffline 的智能体：先在这里找到入口，再去读对应长文。
> 本文只写当前有效的路径、命令与验收闭环；不写死武将数、技能数、检查片数等会变化的数据（以 `client/checks-manifest.json` 与脚本输出为准）。

## 0. 30 秒定位

SGSOffline 是纯前端三国杀单机版：TypeScript + React 18 + Vite 6 + Zustand，`client/` 是前端与规则引擎，`shared/` 是共享类型，没有后端与联网依赖。

第一次进仓先做三件事：

```bash
npm install
npm run where -- <武将名/武将id/技能名/skill_id/关键词>
npm run typecheck
```

- `npm run where -- 仁德` / `npm run where -- liubei_rende` / `npm run where -- 刘备`：输出权威定义、条款、实现文件、断言检查文件、手册与下一步命令。
- `npm run where -- <关键词>`：不是精确 id/名称时，按源码、检查、文档分组扫描。
- 不知道该读哪篇长文时：先看 [AGENTS.md](../../AGENTS.md) 顶部的规则与触发词，再看本文对应剧本，最后按需展开 [arch-overview.md](arch-overview.md)。

命令与目录约定：

| 位置 | 说明 |
|---|---|
| 仓库根目录 | `npm run dev:client`、`npm run build`、`npm run typecheck`、`npm run where -- …`、`npm run check:plan`、`npm run check`、`npm run check:affected` |
| `client/` | 执行器 `scripts/run-engine-checks.mjs`、`npm run check -- <子串>`、`npm run tags:gen`、`npm run handbook:gen -- --all`、`npm run check:selfplay:fast` |
| `client/.batch/` | 自对弈/检查日志产物，已忽略，不入库；临时脚本也放这里 |
| Windows PowerShell | 用 `;` 分隔命令；用 `& "路径"` 调可执行文件；脚本/日志统一 UTF-8 |

### 0.1 权威源速查

改东西前先确认“谁是权威”，不要反向从生成物改源：

| 你关心的东西 | 权威源 / 入口 | 生成或联动 |
|---|---|---|
| 武将定义、技能名与描述文本、将池名单 | `client/src/engine/generals.ts` | 改描述后同步条款/断言/文本锁并重生成手册 |
| 技能条款与断言标签 | `client/checks/data/skill-spec.tsv` | 由 `checks/repo/_skill-spec-check.ts`、`_skill-text-lock-check.ts` 守护 |
| 技能实现 | `client/src/engine/game-actions/`（技能包，按武将拆文件）与 `client/src/engine/` 的 AI/状态模块 | 技能包须列入 `game-actions/skill-packs-load.ts`；登记规则见 [arch-trigger-model.md](arch-trigger-model.md) |
| 检查清单 | `client/checks-manifest.json` 与 `client/checks/harness.ts` | 新增/调整检查片只改清单，不改拼在 `package.json` 的长命令 |
| 武将流派分类 | `client/src/engine/general-archetypes.ts` | 校验在 `checks/engine/_archetypes-check.ts`（类型人数、顺序指纹、副标签口径） |
| 位置评分十维表 | `docs/general-tags/generals-tags.xlsx` 的「武将标签」/「维度权重」 | `cd client && npm run tags:gen` 生成 `client/src/engine/general-tags.ts` |
| 武将原画 | `client/public/generals/<武将id>.webp` + `client/src/data/generalImages.ts` | 复用他人原画必须在 `client/src/data/generalArtFallbacks.ts` 显式登记 |
| 武将操作手册 | `client/scripts/gen-general-handbook.mjs` 生成的 `docs/handbook/` | 攻略内容维护在 `docs/handbook/generals/*.md` 的「攻略整理（多来源整合）」小节；改源后 `npm run handbook:gen -- --all` |
| AI 决策口径 | `client/src/engine/ai-*.ts`；总览见 [ai-decision-chain.md](ai-decision-chain.md) 与 [ai-strength-roadmap.md](ai-strength-roadmap.md) | 改动默认策略须做成对 A/B，见 §1.6 |
| 版本与更新日志 | 根目录 `CHANGELOG.md`，口径见 [arch-versioning.md](arch-versioning.md) | 每次提交用 `npm run version:bump -- patch|minor|major` 递增版本号，并在 `CHANGELOG.md` 顶部补全新版本条目 |
| 报 bug 现场包 | 对局界面「报bug」导出的 `sgsoffline-bug-*.json`，由 `npm run bug -- <文件>` 读取 | 回归断言范式见 `checks/engine/_bug-report-check.ts` |

**权威优先级**：用户本轮明确指令 > 用户会话中已确认口径 > `generals.ts` 技能文本（语义）/ 当前代码与检查（实现） > `docs/design/` > `docs/archive/` 历史归档 / 素材评审表。旧评审表或归档日志与用户最新要求冲突时，以最新要求为准；设计文档与代码/检查不一致时先核实再改，不要盲从旧文档。

**先探路再读全文**：优先 `npm run where -- <武将/技能/关键词>`，再用 Grep 与 `Read offset/limit` 定位；不要整读 `generals.ts`、`skill-spec.tsv`、`docs/handbook/`。大输出只看 `FAIL`、错误签名与结尾摘要；引用写「文件 + 符号/技能名」，不写易漂移行号。

### 0.2 最小验证闭环

按成本从低到高，别一上来跑全量：

```bash
npm run typecheck                              # 类型检查，秒级
npm run where -- <关键词>                      # 定位源码/条款/断言
npm run check -- <分片子串>                    # 只跑路径匹配的检查，例如 skill-spec skill-text-lock
cd client && node scripts/run-engine-checks.mjs checks/engine/_checks-xxx.ts   # 单跑一片（最直接）
npm run check:plan                             # 只打印不执行：按 git status 规划定向检查与收口顺序
npm run check:plan -- --files=a.ts,b.ts --json # 指定文件 / 机器可读输出
npm run check:affected                         # 仅覆盖 client/src/engine/*.ts 技能改动，会直接执行对应断言
npm run check                                  # 全量清单；很慢，用后台运行，工具超时设 ≥600000ms
```

`check:plan` 覆盖常见路径映射（契约/手册/标签/原画/UI/条款/数据文件反查/技能守卫受影响技能），不替代全量 `npm run check`；它只读文件与 `git status`，不会执行检查或改文件。引擎规则改动再补 `npm run check:selfplay:fast`（20 局快速自对弈，要求 0 卡死/0 拒绝动作）；核心结算改动最终补 `npm run check:regression`（完整搜索，约十分钟，整段跑完才出结论，不要因为无输出杀掉）。

## 1. 常见任务剧本

### 1.1 新增武将

先确定：武将 id（与既有 id 不冲突、变体用 `_jie`/`_jing` 中缀）、所属将池、每个技能的名字/完整描述、技能实现与 AI 策略、原画来源。然后按下面顺序做，每步都有检查兜底：

1. **定义与将池**：在 `client/src/engine/generals.ts` 武将定义分区补 `id/name/maxHp/gender/kingdom/skills`，技能对象写 `id/name/description/type/trigger`；把武将 id 加入目标 `*_POOL_IDS`（`CLASSIC_POOL_IDS` / `BALANCE_POOL_IDS` / `BALANCE_EXT_POOL_IDS` / `BRAWL_POOL_IDS`）。保持所在池分区的既有排序风格。
2. **流派分类**：在 `client/src/engine/general-archetypes.ts` 对应大类/子流派下加一行（一人多值时按文件头示例写副标签）；跑 `npm run check -- archetypes`，按输出同步 `checks/engine/_archetypes-check.ts` 的分档人数 `EXPECTED`、副标签计数 `EXPECTED_TAGS` 与主分类指纹 `PRIMARY_FINGERPRINT`（指纹值看检查输出）。点将界面分栏与 AI 定位都直接读流派大类（`archetypeOf(id).category`）；布阵默认由流派投影，只有确实偏离投影时才在 `position-roles.ts` 的 `POSITION_ROLE_BY_ID` 加覆盖条目。
3. **位置评分表**：在 `docs/general-tags/generals-tags.xlsx` 的「武将标签」页为新人补一行十维（R/A/O/C/S/K/Q/G/D/X，口径见 [data-position-score.md](data-position-score.md)），然后 `cd client && npm run tags:gen`。`checks/engine/_position-check.ts` 会核对行数等于四池并集、生成物与 xlsx 哈希一致。
4. **原画**：把 `client/public/generals/<武将id>.webp` 放好，在 `client/src/data/generalImages.ts` 加 `id: '/generals/<武将id>.webp'`；如果暂时复用别人的图，改指向复用文件并在 `client/src/data/generalArtFallbacks.ts` 登记 `id: '被复用图key'`。跑 `npm run check -- images`。
5. **技能实现**：新建或追加 `client/src/engine/game-actions/<主题>-skills.ts`。按 [arch-trigger-model.md](arch-trigger-model.md) 选挂法：主动技 `registerSkillHandler`、二次选择 `registerSkillOption`、响应窗口 `registerSkillResponse`、结算中间被动生效用锚点钩子、回合固定时点优先复用已有锚点；**新技能不要新增第 5 类静态 `maybeXxx` 出口**。把新包加进 `game-actions/skill-packs-load.ts` 唯一清单；需要回调注入的包再按 `skill-packages.ts` 分发。合法的手动选择窗口/多牌选择不能由引擎自动代选。
6. **技能 id 契约**：新增子阶段询问后缀登记进 `checks/engine/_skill-id-data.ts` 的 `PHASE_SUFFIXES`；新增机制 id 登记 `MECHANIC_IDS`；变体独有技能登记 `checks/engine/_variant-check.ts` 的 `VARIANT_ONLY_SKILL_IDS`（先回答“基武将有没有同名技能”）。跑 `npm run check -- skill-id variant skill-packages skill-map context-keys`。
7. **AI 接线**：先 `npm run where -- <相近技能>` 找同类策略；出牌/选目标/响应分支分别落在 `ai-play-skill-offers.ts`、`ai-respond-targets.ts`、`ai-skill-option.ts` 等既有入口，锁定技也要通过行动/选项体现（见 `ai-locked-play.ts`）。若新武将进入乱斗池，`_wiring-gate-check.ts` 要求其进入 `checks/engine/ai-wiring-baseline.ts`：按该文件头部命令跑 `probe:general` 并用 `scripts/gen-wiring-baseline.mjs` 合并（先 2 局初筛、零触发项按 4 局复核），再跑 `npm run check -- wiring-gate`。
8. **条款与断言**：在 `checks/data/skill-spec.tsv` 给每个技能按描述逐字片段拆条款（列形状见 [test-skill-rule-baseline.md](test-skill-rule-baseline.md)），并在 `checks/engine/_checks-*.ts` 补至少一条 `check('技能名：...')` 真实触发断言。先跑 `npm run check -- skill-spec skill-assert-coverage skill-smoke`，再执行 `cd client && node scripts/run-engine-checks.mjs checks/repo/_skill-text-lock-check.ts --accept=<新技能id列表>` 接受文本基线（不使用 `--write-baseline` 代替）。
9. **手册与收口**：`npm run handbook:gen -- --all` 生成 `docs/handbook`，跑 `npm run check -- handbook-check`；再跑 `npm run typecheck`、相关单测、`npm run check:selfplay:fast`（若改了引擎/池）与最终 `npm run check`。

### 1.2 修改技能描述（`generals.ts` 文本）

技能描述是唯一语义权威；只改行为不改文本、或只改文本不改行为，都会在学习/断言侧暴露。固定顺序：

1. 改 `client/src/engine/generals.ts` 的 `name` / `description`。
2. 在 `checks/data/skill-spec.tsv` 同步该技能的条款：`clause` 必须是新描述的逐字片段（不是概括），必要时增删行并更新 `expect` / `state`。
3. 修改对应检查中的 `check('技能名：…')` 断言标签，保证 `asserted` 条款的标签在 checks 中真实存在且含技能名。
4. 跑 `npm run check -- skill-spec skill-text-lock`，确认条款侧通过后：
   `cd client && node scripts/run-engine-checks.mjs checks/repo/_skill-text-lock-check.ts --accept=<skill_id>`
5. 重生成手册：`npm run handbook:gen -- --all`，再跑 `npm run check -- handbook-check`。
6. 如果描述变化伴随机制变化，继续按 §1.3 改实现并补断言，再一起收口。

注意：`--accept` 只接受本次改动的技能，别用 `--write-baseline` 全量覆盖；如果条款表仍写旧 clause，先过 `_skill-spec-check.ts` 再接受文本锁。

### 1.3 修改技能实现或新增技能挂载

1. `npm run where -- <skill_id>` 找出实现文件、现有断言、条款与调用点；同一技能的全部使用点一次查完（尤其是 `hasSkill` / `registerSkillResponse` / AI 分支 / UI 按钮表）。
2. 先判断归属：字符串契约（id / context 键 / 子阶段）、AI 与引擎合法性不一致、变体继承、响应链重复入队。四类各有对应检查，见 §3。
3. 只做一个根因的补丁；新增/调整断言放在已有分片对应位置（通用结算进 `_checks-engine-rules`，AI 进 `_checks-ai*`，武将技能进对应技能/批次的 `_checks-skills-*` / `_checks-brawl-*`），断言标签保留技能名。
4. 运行 `npm run typecheck`、`npm run check:affected`（会从 git diff 识别受影响技能并直接跑对应检查），再跑涉及分片的单跑命令。
5. 若改公共引擎机制或 hook 顺序，再跑 `npm run check:selfplay:fast`、`npm run check:regression`；最终 `npm run check`。
6. 按 [arch-versioning.md](arch-versioning.md) 递增版本号（`npm run version:bump -- patch|minor|major`），并在 `CHANGELOG.md` 顶部补全新版本条目。

AI 侧补充：改技能 AI 分支时先 `npm run where` 看是否已有同类通用策略（如集火目标、拆顺选牌），优先抽到通用 helper 而不是按武将堆分支；涉及默认开启的实验开关必须做成对 A/B（见 §1.6）。

### 1.4 修复 bug（检查失败 / 自对弈失败 / 玩家报 bug）

**先拿现场，再改代码**：

- 玩家报 bug：把 `Downloads/` 里的 `sgsoffline-bug-*.json` 交给 `npm run bug -- <文件>`；需要重放时加 `--apply`，换焦点步用 `--step=<n>`，列出所有步骤用 `--list`。先读它打印的焦点步日志与步前盘面，不要让玩家复述。
- 自对弈/批量失败：按根 `AGENTS.md` 的自对弈触发词跑 `selfplay:bug`，看 `.batch/bug-*/summary.txt` 与 `failing.jsonl` 前 20 条；单局复现用 `npm run repro -- --seed=<seed> --pool=brawl --fast --dump=.batch/repro-<seed>.json`。
- 检查失败：按报错里的检查路径单跑该片，不要把整局日志一次读进上下文。

**修复闭环**：

1. 写/定位一个“修复前会失败”的最小断言：优先用现有检查分片；玩家现场包照 `checks/engine/_bug-report-check.ts` 的做法做 `bundle.before.state` 的 JSON 往返 + `importSessionContext(state, bundle.before.context)`，再调当时相同入口。
2. 判断根因类别（字符串契约 / AI 与引擎合法性不一致 / 变体继承 / 响应链重复入队），只改一个根因；修完重跑同一断言与相关分片。
3. 按影响面验证：`npm run typecheck` → 单跑检查 → `npm run check:affected`（改实现时）→ `npm run check:selfplay:fast` → `npm run check:regression`（引擎核心）→ 全量 `npm run check`。
4. 按 [arch-versioning.md](arch-versioning.md) 递增版本号并补全 `CHANGELOG.md` 新版本条目（标题含技能名或标明涉及的模块；正文写清现象、根因、改动与验证命令）。

其他背景：现场包只读且快照只留最近一段操作步，对局结束后不能导出；自对弈判定必须是 0 卡死 / 0 异常 / 0 超时 / 0 崩溃 / 0 协议错误 / 拒绝动作不超过 `--allow-rejected`（默认 0）。

### 1.5 改牌堆 / 规则 / 模式

- 牌堆构成与牌表：`client/src/engine/cards.ts` / `deck.ts` / `deck-meta.ts`；检查 `_deck-check.ts`、`_deck-dist-check.ts`。
- 模式入口：`client/src/modes/<Mode>/` 与 `client/src/engine/` 对应模式状态机；模式口径在 `docs/design/mode-*.md`；自对弈入口在 `checks/modes/<Mode>/` 或 `scripts/batch-*.mjs`。
- 新规则先判断是引擎通用机制还是某个武将技能：通用规则放 `game-actions/` 公共层并补 `_checks-engine-rules.ts`；武将专属放技能包。
- 改动会影响 AI 时同步改 AI 评分/响应（“引擎校验 + 规则 AI 评分”两条路径一起走）。

### 1.6 改 AI 策略（要证据，不凭感觉）

1. 定位：`npm run where -- <skill_id/关键词>`，再读 [ai-decision-chain.md](ai-decision-chain.md) 找到对应链路；实验开关看 `client/src/engine/ai-variant.ts` 与 `ai-experiment-graduation.ts`。
2. 小范围先跑 `npm run check:swing -- --patch=<patch.json> --games 3 --out=.batch/swing` 做方向初筛；方向对再扩大样本；只有“胜率提升且 `npm run check:regression` 不漂移”才保留为默认。
3. 也可以用 `cd client && npm run duel` / `npm run decision-bench` / `npm run ab:decision` 等成对工具；口径见 [test-decision-ab.md](test-decision-ab.md) 与 [ai-strength-roadmap.md](ai-strength-roadmap.md)。
4. 默认关闭的实验开关不要为了过考试/断言强行关闭搜索或改夹具；检查口径见既有经验与根 `AGENTS.md`。新增实验要有对应断言（`_ai-experiments-check.ts` 会检查空开关清单）。

### 1.7 改界面（UI）

- 页面：`client/src/pages/`；对局派生值一律走 `pages/game/selectors.ts`；操作坞响应块放 `pages/game/dock/respond/` 并在 `respond/index.ts` 登记，同时补 `handled-types.ts`（`_dock-registry-check.ts` 会抓漏登记）。
- 样式 token 与字号/色阶规则由 `_design-token-check.ts` 守护；组件沿用现有 token，不写裸 hex。
- 交互约定：涉及选牌、选目标、多选项必须保留人工选择窗口，禁止引擎自动简化；可直接发起的技能支持 preselected target；多牌选择支持一次多选；数量选择用 `+`/`-` 步进器后确认。
- 验证：`npm run typecheck`、`npm run build`、`npm run check -- selectors dock-registry design-token`，必要时跑对应 repo 检查。UI 改动不要顺手修改生成物（手册/标签表/`docs/design` 契约以源为准）。

### 1.8 文档、手册与生成物

- 新增长文：设计口径进 `docs/design/<领域>-<主题>.md`（全小写 ASCII，领域取 `arch-`/`ai-`/`data-`/`mode-`/`test-`），末尾写「相关文档」块，并在 `docs/README.md` 登记；版本变更写进根目录 `CHANGELOG.md`（1.0 之前的实施日志已归档到 `docs/archive/log/`）。`npm run check -- doc-links` 会检查链接、命名与索引覆盖。
- 不要手改生成物：`client/src/engine/general-tags.ts` 由 xlsx + `tags:gen` 生成；`docs/handbook/` 的自动内容由 `handbook:gen -- --all` 生成（攻略小节与 frontmatter `guideCovers` 除外，可按手册口径维护）；`docs/design/arch-trigger-model.md` 的锚点表由 `npm run map:anchors` 刷新。
- 改技能描述、技能名或武将定义后，记得重生成手册并跑 `handbook-check`。

## 2. 检查地图与耗时策略

检查分片全部登记在 `client/checks-manifest.json`，运行器是 `client/scripts/run-checks.mjs`；单跑某片用 `client/scripts/run-engine-checks.mjs <entry>`。

| 目标 | 常用命令 / 分片 |
|---|---|
| 类型错误 | `npm run typecheck` |
| 字符串契约 | `npm run check -- skill-id variant context-keys import-guard skill-packages skill-map` |
| 技能文本/条款/断言 | `npm run check -- skill-spec skill-text-lock skill-assert-coverage skill-smoke` |
| 版本一致性 | `npm run version:check`、`npm run check -- version` |
| 文档与索引 | `npm run check -- doc-links` |
| 手册与标签 | `npm run handbook:check`、`npm run check -- position-check` |
| UI 静态契约 | `npm run check -- selectors dock-registry design-token images media` |
| 技能改动守卫 | `npm run check:affected`（在 `client/` 或用根转发脚本；基于 `git diff` 找受影响技能与 checks，仅覆盖引擎技能文件） |
| 检查规划 | `npm run check:plan` / `npm run check:plan -- --files=… [--json]`（只打印受影响检查与收口顺序，不执行） |
| 引擎回归 | `npm run check:selfplay:fast`、`npm run check:regression` |
| 全量 | `npm run check`（后台执行，超时设 ≥600000ms；不要只看前几行就判断卡住） |

注意：

- 全量清单很长，单次 `npm run check` 可能跑很久；日常先跑 `typecheck` + 受影响分片，提交前再全量。
- `run-checks.mjs` 支持按入口路径子串筛选：`npm run check -- skill-spec`；多个子串以空格分隔表示“或”。
- **防假绿**：不要直接改 `*-baseline.json`、`EXPECTED`、`PRIMARY_FINGERPRINT` 等基线数值凑绿；文本锁只在条款与断言就绪后用 `--accept=<id>`，不用 `--write-baseline` 代替；不手改生成物；不关闭搜索或改夹具绕过断言；未执行的验证写「未验证」。
- 并行会话可能同时在改仓库：动手前 `git status --short` 并看相关文件最近修改时间；只碰任务相关路径，不回退、覆盖外部改动；检查失败的文件若在开工后被他人改过，只重跑该片并核实；临时脚本/日志只放 `client/.batch/`，不在根目录建 `.batch/`。

## 3. 常见失败与修复对照

| 现象 / 失败检查 | 原因与修法 |
|---|---|
| `_skill-text-lock-check` 报技能文本变化 | 改描述后先同步 `skill-spec.tsv` 条款与断言，再 `--accept=<skill_id>`；`--write-baseline` 只用于首次/批量重建 |
| `_skill-spec-check` 报 assert 标签找不到 | `skill-spec.tsv` 的 `assert` 必须精确等于 checks 里某个 `check('技能名：…')` 标签；补断言或改标签，不要改 `clause` 使它与描述不逐字一致 |
| `_skill-id-check` 报未知 id | 要么是拼写错，要么新子阶段后缀要登记 `checks/engine/_skill-id-data.ts` 的 `PHASE_SUFFIXES`；新增机制 id 登记 `MECHANIC_IDS` |
| `_variant-check` 报幽灵基 id / 文本不一致 | 变体形态只写中缀 `<武将>_jie_<技能>` / `<武将>_jing_<技能>`；基武将有同名技能则复用基 id，否则登记 `VARIANT_ONLY_SKILL_IDS`；文本与机制都不同则用独立基 id 并登记 `SEPARATE_BASE_SKILL_IDS` |
| `_context-keys-check` 报读写不配对 | 只在 `pendingCtx` 里写不读或读不写的键要删；跨技能共享键登记 `checks/data/ctx-shared.txt`，读取方用 `skillPendingCtx` 窄读取 |
| `_handbook-check` 报源已变化/手册不一致 | `npm run handbook:gen -- --all` 后重跑 `npm run check -- handbook-check`；不要只改生成的手册 md 掩盖源改动 |
| `_position-check` 报标签行数/哈希不一致 | 在 `docs/general-tags/generals-tags.xlsx` 补/改行后 `cd client && npm run tags:gen`；生成物与 xlsx 哈希必须同步 |
| `_archetypes-check` 报人数/指纹/副标签不符 | 改 `general-archetypes.ts` 后同步 `_archetypes-check.ts` 的 `EXPECTED` / `EXPECTED_TAGS` / `PRIMARY_FINGERPRINT`；副标签按 `ARCHETYPE_CATEGORIES`/`ARCHETYPE_EXTRA_TAGS` 合法取值，不写裸大类 |
| `_wiring-gate-check` 报新武将未登记 / 池内主动技数变化 | 按 `checks/engine/ai-wiring-baseline.ts` 头部命令重跑 `probe:general` 并用 `scripts/gen-wiring-baseline.mjs` 更新；零触发项按 4 局复核 |
| `_doc-links-check` 报链接/命名/索引问题 | 相对链接必须可解析；`docs/design` 用 kebab-case 领域前缀且有「相关文档」块；每个 design 都要在 `docs/README.md` 登记（`archive/` 与 `reports/` 不参与校验） |
| `_version-check` 报版本不一致 | 用 `npm run version:bump -- <level>` 同步版本号并补全 `CHANGELOG.md` 顶部新版本条目，再跑 `npm run version:check` |
| `_images-check` / `_media-check` | 原画统一 `.webp` 且文件名等于 id；复用原画必须登记 `generalArtFallbacks.ts`；语音牌 id 在 `client/src/data/cardImages.ts` 的 `CARD_MEDIA_ID` 覆盖 |
| `_dock-registry-check` / `_selectors-check` | 新操作坞块在 `respond/index.ts` 与 `handled-types.ts` 登记；选择器/牌桌派生值放 `pages/game/selectors.ts`，组件路径以当前迁移后的 `dock/` 为准 |
| `tsc` 报 `.batch/opponents/...` 旧快照错误 | `.batch/` 是本地忽略产物，不参与正式检查；不要让快照目录进入 tsconfig/提交 |

## 4. 协作纪律（必须遵守）

- **直接做 vs 先确认**：需求明确、范围在本任务内的实现/文档/断言/局部重构/生成物重建/定向验证可直接做并回报；只有规则口径存在多种合理解释、删除或重命名他人文件、修改全局基线数值、`git commit/push` 才先问。用户说「继续」即按当前批次自主推进，不逐步确认。`generals.ts` 的既有技能文本仍是语义权威，不能未经要求改口径。
- **不自动 git commit / 不覆盖、不回退外部未提交改动**；禁止 `git add -A`、`git add -u`、`git commit -a`；提交前显式列路径并查 `git diff --cached --stat`。用户明确要求提交时再按工程验证后流程推送。
- **检查规划**：改完先跑 `npm run check:plan`（只打印）；`check:affected` 仅覆盖引擎技能文件，不能替代 docs/手册/标签/UI 检查；提交前仍以 `npm run check` 收口。
- **启动自检**：查看 `git status --short` → `npm run where -- <目标>` → 实施 → `npm run check:plan -- --files=<改动文件>` 按顺序验证。
- 一个根因一条断言，修完要留“修复前会失败”的检查；确实无法断言时把复现条件写进 `CHANGELOG.md` 对应版本条目并在回报中说明。
- 临时脚本只放 `client/checks/`（复用 `harness.ts`）或 `client/.batch/`；验证日志放 `client/.batch/`，不在仓库根目录建 `.batch/`。
- 新增/修改检查片只改 `client/checks-manifest.json`；断言/夹具统一用 `checks/harness.ts` 的 `check` / `finishChecks` / `buildMatch` / `forcedLineup` 等。
- 修复/改动记录写进根目录 `CHANGELOG.md` 对应版本条目，并在同一提交递增版本号；不再另建问题台账或实施日志。
- 每次提交按 [arch-versioning.md](arch-versioning.md) 更新版本号与 `CHANGELOG.md`。
- 语言与命令：Windows PowerShell 语法（`;`、引号、`&`），文档链接用相对路径，不在 design 文档写死会变化的计数。

## 5. 给下一个智能体的回报模板

```text
改动：<一句话目标与范围>
修改文件：<路径 + 各一句话改动；不写易漂移行号>
定位：<npm run where 找到的关键文件 / 技能 id；可选>
验证：<命令 → exit code / 结果；未运行写“未验证”>
风险/待确认：<口径二义、基线变化、待作者拍板；没有写“无”>
下一步：<可选后续建议；没有写“无”>
```

批量自对弈任务额外带：种子段、搜索档位、完成/卡死/超时/拒绝计数、首个问题与复现命令。

---

## 相关文档

- 协作约定与自对弈触发词：[AGENTS.md](../../AGENTS.md)
- 版本口径与发布流程：[arch-versioning.md](arch-versioning.md)
- 工程总览与模块职责：[arch-overview.md](arch-overview.md)
- 技能挂载模型（五种挂法与锚点）：[arch-trigger-model.md](arch-trigger-model.md)
- 技能规则口径库与文本锁流程：[test-skill-rule-baseline.md](test-skill-rule-baseline.md)
- 报 bug 现场包与重放：[test-bug-bundle.md](test-bug-bundle.md)
- 自对弈与回归节奏：[test-selfplay.md](test-selfplay.md)、[test-decision-ab.md](test-decision-ab.md)
- AI 决策链路与强度路线：[ai-decision-chain.md](ai-decision-chain.md)、[ai-strength-roadmap.md](ai-strength-roadmap.md)
- 位置评分与武将标签：[data-position-score.md](data-position-score.md)、[data-general-calibration.md](data-general-calibration.md)
- 文档索引：[docs/README.md](../README.md)
