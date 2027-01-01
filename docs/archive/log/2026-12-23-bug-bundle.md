# 2026-12-23 报 bug 现场包

## 背景

每次人工对局都能发现若干结算顺序 / 技能未发动的问题，但「文字描述 → 助手找代码猜局面」往返成本高。本次加一条单向通道：游戏里一键导出「出问题那一步」的现场包，Node 侧一条命令读包并重放该步。

## 落地内容

- `client/src/engine/bug-report.ts`（新）：`captureBugStep` / `buildBugBundle` / `downloadBugBundle`；快照 = 裁剪日志的 `GameState` 克隆 + `exportSessionContext`，内存环形缓冲，不落 localStorage。
- `client/src/engine/local-dispatch.ts`：三个 `recordMatchAction` 调用点（玩家动作、Worker AI 步、内联 AI 步）之后补 `captureBugStep`；新增 `exportLocalBugBundle(anchor)`。
- `client/src/pages/GamePage.tsx`：日志点击顺带把该步设为焦点；侧栏新增「报bug」按钮（显示当前焦点步号），导出 JSON 到浏览器下载目录。
- `client/checks/engine/_bug-report.ts`（新）+ `npm run bug`：读包打印现场；`--apply` 恢复步前局面并用引擎同一入口重放，比对结算日志。
- `client/checks/engine/_bug-report-check.ts`（新，已登记 `checks-manifest.json`）：玩家步骤与 AI 步骤的打包 → 恢复 → 重放往返断言。
- 文档：`docs/design/test-bug-bundle.md`、`docs/README.md` 索引、根 `AGENTS.md` 报 bug 入口说明。

## 验证

- `node scripts/run-engine-checks.mjs checks/engine/_bug-report-check.ts`：全部通过。
- `npm run check -- bug-report _review-check _resume-check`：通过。
- `npx tsc -b`：通过。
- 用夹具造包后 `npm run bug -- <包> --apply`：玩家出牌步与 AI 步重放日志均与当时逐条一致；`--list` 与省略路径取最新包（client 与仓库根目录两种调用）正常。