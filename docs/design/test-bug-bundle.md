# 报 bug 现场包（bug bundle）

> 描述当前实现；快照步数等常量以 `client/src/engine/bug-report.ts` 为准。

## 要解决的问题

玩家对局里发现两类问题——结算顺序不对、武将技能没有按描述发动——时，口头描述只能给出「哪个武将、大概哪一下」，助手要自己找技能实现、猜局面、手搓复现。现场包把「出问题的那一步」的完整局面与上下文一键打包成 JSON，在 Node 里恢复后该步可以逐条重放，描述只剩一句「应该先 X 后 Y」。

## 组成

| 环节 | 位置 | 说明 |
|---|---|---|
| 界面入口 | `pages/GamePage.tsx` 侧栏「报bug」按钮 | 点击任意日志行会把它所在的操作步设为焦点（与「复盘」复制 ID 共用点击）；没点过则取最近一步。导出 `sgsoffline-bug-<对局ID>-a<步>.json` 到浏览器下载目录 |
| 快照 | `engine/bug-report.ts` 的 `captureBugStep` | `local-dispatch` 每次 `recordMatchAction` 之后调用：裁剪日志尾部后的 `GameState` 深拷贝（与断点续局同一条 JSON 往返路径）+ `exportSessionContext(state)`（种子、随机游标、AI 明牌记忆、牌堆顶记忆、翦灭暂存色、示教表等）。只留内存环形缓冲最近 `MAX_SNAPSHOTS` 步，不写 localStorage，不参与断点续局 |
| 打包 | `buildBugBundle(state, matchLog, anchor)` | 纯函数：对局信息与阵容、焦点步、焦点步**执行前**的 `before`（上一步之后的快照）与执行后的 `after`、最近的操作 / 决策记录、焦点步前后的完整日志窗口 |
| 离线读取 | `checks/engine/_bug-report.ts`（`npm run bug -- <文件>`） | 打印阵容与技能 id、焦点步日志与前几步、步前盘面（待响应队列、无懈窗口、各座位手牌 / 装备 / 判定 / 标记）、行动者与日志提及武将的技能文本、本包日志范围内的技能「提及 / 发动」计数 |
| 重放 | `npm run bug -- <文件> --apply` | 对 `before` 做 JSON 往返后 `importSessionContext`，用与浏览器相同的入口重放该步（`use_card` → `handleUseCard`，`use_skill` → `handleUseSkill`，`respond` / `negate` / `discard` / `end_turn` / `yield` / `choose_unit` 各有对应入口，`ai_step` → `advanceOnce`），结算日志与当时 `actions[k].logs` 逐条比对，并打印重放后的盘面 |

其它开关：`--list` 列出包内全部操作步；`--step=N` 换焦点步；`--skills=all` 打全部座位武将的技能文本。省略文件路径时取 `Downloads/` 或 `client/.batch/` 里最新的 `sgsoffline-bug-*.json`。

## 边界

- 快照只在内存里留最近 `MAX_SNAPSHOTS` 步：更早的步仍会导出，但没有 `before`（`focus.exactBefore = false`），工具会提示。
- 第 1 步没有更早的快照，因此没有 `before`。
- 对局结束、对局记录已落盘后不再有「当前记录」，结束页不提供导出。
- 快照在动作结算的同步点抓取，与断点续局 250ms 的节流写入无关；序列化失败只 `console.warn`，不影响对局。
- 快照里的 `state.log` 只有尾部 `SNAPSHOT_LOG_TAIL` 条；完整日志窗口在包的 `logs` / `actions[].logs` 里。

## 断言

`checks/engine/_bug-report-check.ts`：夹具两步（装备 → 出杀）→ 抓快照 → 打包 → 恢复 `before` → 重放 → 结算日志逐条一致、目标体力与日志总条数一致；再走一步 `advanceOnce` 的 AI 步骤做同样的往返；越界锚点退回最近一步；新局没有快照时不混入上一局局面。

## 相关文档

- 对局日志与复盘 ID（本机制的上游记录）：`review-match.mjs`、`engine/match-log.ts`，用法见 [arch-overview.md](arch-overview.md) 第六节
- 断点续局（同一套 JSON 往返口径）：`engine/local-dispatch.ts` 的 `ResumeSave` / `resumeLocalMatch`
- 检查编写约定：[test-selfplay.md](test-selfplay.md)、`client/checks/harness.ts`