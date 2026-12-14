# 接手成本：第二轮的「四类硬成本」逐条落地

针对 `2026-12-10-onboarding-review-2.md` 之后那份回复里的第二节（四类硬成本）逐条处理。
本轮只做**低成本、可断言**的部分：把「静默漂移」变成「检查会红」，把「出处式命名」清掉，
把「技能归属」收敛到一个入口。三类巨型函数的拆分单列在后面，理由写在 §5。

## 1. 复算（改动前，2026-12-11 00:10）

| 项 | 数 |
|---|---|
| `ResponseType` 成员 | 59 |
| AI 分块覆盖 / 引擎 `case` / UI 登记 | 47 / 53 / 47（`local-ai.ts` 外层另 8 个） |
| 文件头写「由 X 拆出」或「只做搬运」 | 84 行 / 30 文件 |
| 注释里「原 3830–3856 行」这类行号引用 | 60 处（全在 `pages/game/dock/respond/`） |
| `-tail` 文件名 | 3 |
| 手写 `x.skills.some(s => s.id === …)` | 18 处 / 7 文件 |
| `pendingCtx(` / `getGeneralById(` / `handleRespond(` | 722 / 172 / 132 |

## 2. 第一类：`ResponseType` 五张表 → 改成「账目 + 理由」

不重写这五张表，而是新增 `checks/repo/_response-tables-check.ts`：

- 每个成员**至少有一个处理者**（AI 块 / AI 外层 / 引擎 `case` / `registerSkillResponse` / 牌型映射 / UI 登记）。
  完全没人处理的成员直接红——这正是「加了询问类型但忘了接线，AI 静默不动」的那一类。
- 某张表**故意不处理**的成员，必须在检查里逐条写理由；理由短于 6 个字也算红（防止写「不需要」糊过去）。

写这张账的时候把现状核了一遍，四条「没人处理」都有确切解释，不是遗漏：

| 成员 | 谁不处理 | 真相 |
|---|---|---|
| `PEACH_GARDEN_HEAL` | AI、UI 都不处理 | 引擎不回话：无懈窗口结算后由 `respond-batch` 直接回血（`respond.ts:1424`），没有要选的项 |
| `PEACH_SAVE` / `NEGATE` / `NEGATE_CHANCE` | 三张表都不处理 | 语义标签，引擎从不发这个 pending；决策分别在 `ai-peach-keep`、`negateScore` + `maybeRolloutNegate`、`negateRisk` |
| `BARBARIANS_RESPONSE` / `ARROWS_RESPONSE` | 不在 `respond.ts` 的 `case` 里 | 按「要出什么牌」走 `respond-tail.ts` 的牌型映射表 |
| `SKILL_QIANLONG_JUE` | 不在 `respond.ts` 的 `case` 里 | 走 `registerSkillResponse` 注册表 |

## 3. 第三类：出处式命名 → 清干净，并加棘轮

- 删掉 30 个文件头里的「由 X 拆出（…）」「只做搬运：逻辑、导出名与调用点都没改」「语义未改动」，
  以及 60 处「（原 3830–3856 行）」。10 个只剩出处说明的文件换成了**职责描述**，例如
  `ai-respond/peach-save.ts` → 「濒死求桃的 AI 取值：先问队友还是自己吃、出哪张桃，以及酒/技能当桃时的替代顺序。」
- 新增 `checks/repo/_naming-origin-check.ts`：文件头不许再出现「拆出 / 搬出 / 只做搬运 / 语义未改动」，
  注释不许留行号引用；`-tail` 文件名设上限 3，只减不增。

`-tail` 三个文件本轮**不改名**：`card-play-tail.ts`、`respond-tail.ts`、`local-ai-play.ts` 正被并行会话改写，
改名与内容改动混在一批里没法二分定位。棘轮把它们钉在 3，等那边落定后再改名（改名只动文件名与 import）。

## 4. 第四类：隐式契约 → 技能归属收敛到一个入口

`skill-state.ts` 原来只有「局中状态」这一层（`generalHasSkill`，看 `lostSkills` / `acquiredSkills` /
`tempSkills` 并把界/竞形态归一）。18 处写的是**卡面层**判断，各自内联成
`def.skills.some(s => s.id === '…')`，于是同一句话有两种答案：蹈节丢掉技能后界面照旧出按钮、
界武将的转化技在按钮侧认不出来。

- 新增两个定义层入口：`hasDefinedSkill(def, id)` 与 `generalIdHasSkill(generalId, id)`，
  **故意不做变体归一**（`sunce_hunzi` 与 `sunce_jie_hunzi` 必须能分开问，见 `ai-taunt` 的觉醒条件）。
- 18 处全部改道（引擎 7：`local-match` 开局发标记、`game-state` 的红颜判色；界面 11：活墨/帷幕/竭勇按钮、
  桃询问面板、无懈面板、弃牌与铁索的目标数）。无懈面板与 `GamePage` 的两处复合判断
  （`def.skills` 或 `acquiredSkills`）改成了状态层 `generalHasSkill`，界面与引擎从此同一判据。
- 新增 `checks/repo/_skill-access-check.ts`：`src/` 里除 `skill-state.ts` 外不许再出现
  `def.skills.some(` / `getGeneralById(...)?.skills.some(`，也不许用字面 id 比较代替技能判定。
  四个「看起来像、其实不是」的用法逐条登记了理由（`legal-actions` 要的是归一后的卡面判断、
  `log-meta` 按技能名匹配、`hand-tendency` 的 `rule.skills` 是规则自己的清单、`ai-taunt` 的觉醒条件必须按字面区分）。

## 5. 没做的：三个巨型函数（第二类）

`createOptionHandlers()` ≈2,050 行、`respondChooseTarget()` 2,193 行、`respondSkillActivateConfirm()` 1,599 行。
这三个不是一个文件里的一堆小函数，而是一整段**共享闭包**（`offer` / `use` / `terms` / 各种 `pay…`）里的
上百个 `if (skillId === …)` 分支，拆任何一段都要先决定这个闭包怎么传。

本轮没有硬拆，原因是拆法需要按技能族分组（`ai-respond-targets.ts` 一个 `// ──` 分段都没有，只有 193 处
`if (skillId ===` / `return`），分组判断属于「改技能实现」，按仓库纪律要先跟作者对。
`check:selfplay:fast` 的 `hashAgg` 是现成的验收手段：每拆一片跑一次，hash 不变才算纯搬迁。

## 6. 验证

| 项 | 结果 |
|---|---|
| `npx tsc -b --force` | 只剩并行会话的 `_checks-shan18.ts`（`BasicCardName.SLASH`） |
| 三条新检查 | `response-tables` / `skill-access` / `naming-origin` 全绿，已登记进 `checks-manifest.json` |
| `npm run check:selfplay:fast` | 20 局 0 失败 0 拒绝；`hashAgg=d064a6c241f3808c`（**与本轮无关的漂移**：并行会话正在改 `general-tags.ts` 369→380 并将 `guanping` 改名 `guanping_jie`，AI 打分依赖这份标签） |
| `npm run check -- doc-links` | 通过 |

## 相关文档

- [接手成本复评（第二轮）](./2026-12-10-onboarding-review-2.md)：本文处理的四类成本出自其 §2
- [AI 响应注册表方案](./2026-12-10-ai-respond-registry-plan.md)：五张表与 B2 拆块的完整清单
- [触发器模型](../../docs/design/arch-trigger-model.md)
- [架构总览](../../docs/design/arch-overview.md)
