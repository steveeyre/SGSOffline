# SGSOffline — Claude 入口

开始任何开发任务前，请先读：

1. [AGENTS.md](AGENTS.md) — 协作约定、自对弈触发词与硬规则；
2. [docs/design/arch-ai-operations.md](docs/design/arch-ai-operations.md) — 新增武将、改技能、修 bug、改 AI/UI 的操作剧本与检查地图。

快速定位：`npm run where -- <武将名/武将id/技能名/skill_id/关键词>`；检查规划：`npm run check:plan`（只打印不执行）；类型检查：`npm run typecheck`。

提交约定：每次提交按语义化版本更新版本号与 `CHANGELOG.md`（`npm run version:bump -- patch|minor|major`，口径见 `docs/design/arch-versioning.md`）。
