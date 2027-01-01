# AI 强度收尾：编译恢复与种子 9801 卡死复核

日期：2026-12-16
范围：工作区稳定性与斗地主农民种子 9801 的复核；不修改任何生产 AI 策略。

## 编译恢复

- 复查时 `PendingContext` 的 `kongshengHolderIndex`、`kongshengResume`、`kongshengCardId`、`maybeAskZhoufeiKongshengEnd` 相关错误已随工作区并行改动消失。
- 剩余 7 个错误位于 `client/checks/engine/_checks-zero-assert.ts`：`zf.generalPile` / `cc.generalPile` 为可选字段，测试直接调用 `.some()` / `.map()`。已改为 `(generalPile ?? [])`，不改变测试语义。
- 验证：`npx tsc -b client/tsconfig.json shared/tsconfig.json` exit 0；`node scripts/run-engine-checks.mjs checks/engine/_checks-zero-assert.ts` 全部通过（含箜声①～⑤）。

## 斗地主农民种子 9801 复核

- 带步数日志的临时探针 `_p1g-9801-probe.ts` 以 `poolVersion=brawl` 重放 `side=farmers, seed=9801`：正常结束，`ok=true`、`winner=cool`、180 步、206 个决策，无卡死。
- 秩审计复跑：浅层 6 世界/12 步审计 8 个、翻盘 4 个；深推 16 世界/24 步审计 8 个、翻盘 4 个，均在秒级完成。
- 结论：P1d 记录的 9801 浅层卡死在当前工作区已无法复现；此前记录保留作为历史异常，不再阻塞扩样。未定位到具体因何改动消失。

## 回归检查

- `npm run probe:tactical:p1e --workspace=client -- --data=../docs/reports/tactical-p1d-dataset.json --out=.batch/tmp-p1e-check.json` 可正常运行。
- `npm run check:ab --workspace=client` 全部通过。
- 结论：当前工作区已恢复可编译、可复跑状态；下一步再选真实胜率口径的结构性改动。本批未改动生产 AI。