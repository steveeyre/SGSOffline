# AI 决策链路走读（2026-12-05 快照，已归档）

> 状态：**已归档**，只作历史追溯，不再维护。
> 基线：HEAD `bc1eeba` + 当时的未提交改动（2026-12-05）。当时 `local-ai.ts` 还是单文件 5000+ 行。

## 为什么放在 log/

这四篇是按"逐行读代码、给出 `文件名:行号`"写的走读报告，共 2,778 行、1,028 个行号引用。
此后 `local-ai.ts` 被拆成 `local-ai.ts` / `local-ai-play.ts` / `local-ai-play-candidates.ts` /
`local-ai-play-tail.ts` / `local-ai-state.ts`，`aiPlayOne` 迁到 `local-ai-play.ts`，`aiAct` 从 3939 行漂到 1501 行。
**这些行号已整体失效**，继续放在 `design/` 会让人误以为可以按行定位。

当前口径见 `docs/design/ai-decision-chain.md`（按模块与函数名描述，不写行号）。

## 各篇内容

| 文件 | 原范围 | 仍可用的部分 |
|---|---|---|
| `01-pick-general-and-strategy.md` | 选将、部署、开局战略 | 判据顺序与缺陷清单（"为什么这么选"），行号与 `docs/武将定位校验/` 路径失效 |
| `02-focus-target-and-play-order.md` | 打谁、先出什么 | 候选生成与目标层的逻辑次序、宏动作/搜索开关的说明 |
| `03-skill-activation-and-hand-management.md` | 技能是否发动、牌怎么选与留 | 技能发动判据、保留价值的构成 |
| `04-ai-decision-chain-and-defects.md` | 上述三篇的汇总 + §11 冲突清单 | §11「与前序文档冲突处以代码为准」的结论，可作为改 AI 前的背景阅读 |

## 引用约定

引用这些文件时请注明「2026-12-05 快照」，并且**不要**照抄里面的行号或路径；
要定位当前实现，用 `docs/design/ai-decision-chain.md` 的函数名 + 在 `client/src/engine/` 里搜函数名。
