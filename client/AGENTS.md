# client 工作区

仓库级协作约定、自对弈触发词与修复纪律统一见根 `AGENTS.md`，这里只记在 `client/` 直接执行时的入口：

- 先定位再动手：`npm run where -- <武将名/武将id/技能名/skill_id/关键词>`（根目录 `npm run where -- …` 等价），操作剧本见 `docs/design/arch-ai-operations.md`。
- 类型检查：`npm run typecheck`；先规划受影响检查：`npm run check:plan`（只打印，可用 `-- --files=a.ts,b.ts` 指定）；受影响技能检查：`npm run check:affected`；单跑一片：`node scripts/run-engine-checks.mjs checks/...ts`；按子串筛：`npm run check -- <子串>`。
- 轻量自对弈（找 bug）：`npm run selfplay:bug -- --from=2000 --count=200`，只读 `.batch/bug-*/summary.txt` 与 `failing.jsonl` 前 20 条。
- 复盘自对弈（找错手）：`npm run selfplay:review -- --from=3000 --count=4`，strength 档默认写逐动作轨迹（`--no-trace` 关闭），只读 `summary.txt` 与 `traces/seed-*.jsonl`。
- 单局复现：`npm run repro -- --seed=2007 --pool=brawl --fast --dump=.batch/repro-2007.json`。
- 批量产物统一落在 `client/.batch/`（已忽略）；小模型约束与其余命令以根 `AGENTS.md` 为准。