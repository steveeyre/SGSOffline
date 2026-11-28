# client 工作区

批量自对弈的完整约定见仓库根 `AGENTS.md`。以下触发词语义相同即可，命中后直接执行，不要重新设计流程。在本目录可直接执行：

- 触发词 **“跑轻量自对弈，重点发现 bug”（含“尤其是崩溃/卡死”）**
  → `npm run selfplay:bug -- --from=2000 --count=200`，只读 `.batch/bug-*/summary.txt` 与 `failing.jsonl` 前 20 条。
- 触发词 **“跑自对弈，重点复盘分析发现错手，提升规则电脑水平”**
  → `npm run selfplay:review -- --from=3000 --count=4 --trace`，只读 `summary.txt` 的失误计数、样本与 `traces/seed-*.jsonl` 逐动作轨迹。

复现单个种子：

```bash
npm run repro -- --seed=2007 --pool=brawl --fast --dump=.batch/repro-2007.json
```

小模型约束：只跑固定命令、只读 summary/单个 repro、每轮只修一个根因、不读完整日志、不自动提交；技能实现改动先等确认。