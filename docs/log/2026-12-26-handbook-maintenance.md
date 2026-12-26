# 2026-12-26 武将操作手册：重生成、去重与接入检查

## 背景

12-25 试点后 `generals.ts` / `general-archetypes.ts` 在 12-26 11:57 又有改动（`GENERALS` 575 → 577、郭嘉 / 华佗技能文本调整），`handbook:check` 报 5 项过期；同时 `manifest.json` 内嵌的 `catalog` 与 `catalog.json` 逐字节重复、生成器残留旧逐技能卡模型的死代码、`handbook:check` 未进 CI。

## 改动

- `client/scripts/gen-general-handbook.mjs`：
  - `manifest.json` schema 3 → 4，去掉内嵌的 `catalog`（约 162 KB，此前与 `catalog.json` 完全相同）；`catalog.json` 保留为唯一全量目录，README 的审校队列改从 `catalog` 数组生成；`handbook:check` 改读 `catalog.json` 校验条目数与当前 `GENERALS` 一致，校验通过提示里的将数也读它。
  - 删除旧逐技能卡模型的死代码 `buildSkillFacts` / `renderSkillMarkdown` / `renderMarkdown`（原 586–860 行）；`--check` 发现 `annotations/skills/` 目录直接报错，注解口径统一为 `annotations/<id>.json` / `annotations/groups/<groupId>.json` / `annotations/common/<topic>.json`。
  - README 的「文件结构」同步写明 `manifest.json` 只放索引与源哈希、`catalog.json` 是全量目录。
- 新增检查片 `client/checks/repo/_handbook-check.ts`（只读调用 `gen-general-handbook.mjs --check`），在 `client/checks-manifest.json` 紧跟 `_doc-links-check.ts` 登记；此后 `generals.ts` 一改而手册未重生成，`npm run check` 会直接报红。
- `cd client && npm run handbook:gen` 重生成：577 将 / 523 乱斗 / 522 技能组、20 张技能组武将卡（覆盖 30 名武将/形态）+ 23 张通用逻辑卡；`README.md` 头部残留的非生成器 front-matter（`created: 2026-1225-1534-14` 等）随重生成消失。`manifest.json` 从 233.5 KB 降到 55 KB。
- 文档：`docs/design/ai-general-handbook.md` 更新 manifest/catalog 分工与 §五「已并入 `npm run check`」；`docs/README.md` 的 `handbook/` 一节补检查接线说明。

## 验证

- `cd client && npm run handbook:gen`：退出 0，577 将。
- `cd client && npm run handbook:check`：手册校验通过（20 张技能组武将卡、23 张通用逻辑卡，catalog 577 将，源哈希全部最新）。
- `cd client && node scripts/run-checks.mjs handbook`：1/1 通过（1.6 秒）。
- 文档链接校验（`doc-links` 六条判据）：通过。
- 本次未改 AI / 引擎行为，未提交。

## 同日追加：基础口径内化，只让作者确认进阶操作

### 改动

- `client/scripts/gen-general-handbook.mjs`：
  - 模板推导的定位/时机/结算/留牌/代价等基础条目改为 `status: 'internalized'`、`internalized: true`，从「待作者确认」改为「已内化通用口径（无需逐条确认）」，不再用复选框要求逐条确认；`common/` 通用逻辑卡同样直接展示为已内化口径，断言建议降为开发项。
  - 新增 `buildAdvancedItems(memberFacts, skills)`，只生成高价值确认项：特殊/未分类定位与运行逻辑疑点、零实现引用技能、同组形态文本/数值差异，以及按技能文本有限抽取的进阶提示（限定/限次时机、转化优先级、改判/控顶、卖血安全线、给牌/分配目标、补牌分配、弃牌代价、主动发动时机）。每个技能最多取优先级最高的两项、每卡最多六项；移除了把「判定牌生效后获得」误判为控顶、「获得牌」误判为补牌分配等宽泛关键词触发。
  - 组卡新增「需作者确认：进阶操作 / 定位疑点」分区，快速卡片显示待确认项数量；旧「共用操作候选（自动草稿，待作者确认）」与「待审校问题」分区移除；去掉子流派模板里“先用一局复盘确认”的元话语。
  - 通用逻辑与 README 文案同步：基础口径已内化，作者只确认进阶操作与定位/运行逻辑疑点。
- 文档：`docs/design/ai-general-handbook.md` §三改为「内化边界与作者确认项」；`docs/README.md` 的同日条目补记本次调整。

### 验证

- `cd client && node --check scripts/gen-general-handbook.mjs`：通过。
- `cd client && npm run handbook:gen` + `handbook:check`：退出 0，20 张技能组卡 / 23 张通用逻辑卡，catalog 577 将，源哈希最新。
- 抽查：`guojia&guojia_jie.md` 待确认 3 项（形态差异、给牌目标·遗计、卖血安全线·遗计）；`multi-slash.md` 已改为无复选框的已内化口径。
- 按作者要求把同样口径铺到全部手册：执行 `node scripts/gen-general-handbook.mjs --all`，生成 522 张技能组武将卡（覆盖 577 名武将/形态）+ 23 张通用逻辑卡；`handbook:check` 通过，`doc-links` 通过。
- 本次未改 AI / 引擎行为，未提交。