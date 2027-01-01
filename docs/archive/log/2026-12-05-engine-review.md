# docs 与 engine 体检（2026-12-05）

> 基线：`HEAD bc1eeba` + 工作区 **159 处未提交改动**（engine 59 / checks 37 / docs 17 / scripts 5）。
> 核对过程中工作区仍在变动：8:50–8:56 有另一路在落地 F-107（求桃逆时针方向），本报告结论取该时点之后的状态。
> 本次只读核对，未改动任何源码、文档与数据。
>
> **范围收窄**：本文 §1–§2 的文档问题清单已被 [2026-12-06 文档体检](./2026-12-06-doc-review.md) 全量覆盖并执行完毕，
> 阅读时只需看 §3 起的引擎部分；文档部分保留为当时发现的证据。

## 0. 一句话结论

文档**内容强、元信息弱**：`data-position-score.md`、`ai-play-scoring.md`、`ai-opponent-model.md`、`ai-keep-tendency.md`、`data-general-calibration.md` 的口径与代码基本对得上；真正被工作区甩开的是 **4 篇 AI 链路文档 + 2 份生成报表 + arch-overview.md**。
引擎没有大面积缺失，缺口集中在两处：**AI 对技能的白板覆盖**（27 个可主动决定的技能零 AI 引用、642 个技能吃默认 6 分）和**检查/盘点工具的盲区**（盘点脚本的"测试引用"维度恒为 0、Roguelike 无规则检查）。

## 1. 必须更新（有硬证据）

> 状态（2026-12-05）：下表 13 条**已全部处理**——能核对的直接改写（`arch-overview.md`、`README.md`、`data-general-calibration.md` 参数表、`position-scores.md` 头部 banner），历史快照类加「口径提示」头（`2026-12-03-ui-polish.md`、`test-selfplay.md`、`AI决策链路/01..03` 与总纲），盘点产物重跑生成（`audit/*`）。逐条明细见 §15。

| 文档 | 现在写的 | 实际情况 | 依据 |
| --- | --- | --- | --- |
| `arch-overview.md` | 最后更新 2026-11-18；"乱斗版 252 名"；目录里只有 3 个模式 | 377 名武将 / 乱斗池 323；已落地 Roguelike（7 个文件）；缺 `fx/`、`pages/game/`、`ReviewPage`、`ai-teach`/`teach-store`/`general-tags`/`tag-score`/`general-metrics` | `_archetypes-check.ts:190` 377 条；`inventory.md` 汇总；`src/modes/Roguelike/` |
| 同上 | 改技能时同步更新 `docs/skill-implementation-plan.md` | **该文件不存在** | `Test-Path` 为 False |
| 同上 | "`options.ts` 放全部选项类技能处理器（68 条）" | `createOptionHandlers` 实际 59 条，其余仍在 `index.ts` | `options.ts:81` 起 |
| `AI决策链路/01..03` + `AI决策全链路与缺陷分析.md` | 基线 `HEAD 1f268aa`；行号精确到函数区间 | 当前历史里没有 `1f268aa`；行号整体漂移 90–840 行：`aiAct` 3939→**4779**、`aiPlayOne` 895→**989**，`ai-respond-branches.ts` 的 164/2896/3130/3284 全部错位 | 逐条比对 |
| 同上 | 引用 `docs/武将定位校验/武将定位校验报告.md` | 该目录不存在 | 文档路径扫描 |
| 同上 | H1：满宠【御策】没有 AI 分支，会主动让敌方回血 | **仍未修**：`ai-damage.ts:135` 只给御策记了 +5 的受伤收益（要不要打的记账），`ai-skill-option.ts` 没有 `manchong_yuce` 分支，响应侧照旧落到语义表选 `heal`。已在该文档 D-06 补「2026-12-05 复核」状态 | `ai-damage.ts:135` + `ai-skill-option.ts` 无分支 |
| `general-selfplay-report.md` | 平衡版 40 将、乱斗 248 将、每池 100 局 `--fast` | 平衡版 48、乱斗 323；数据是旧快照 | 头部生成命令与总览表 |
| `test-selfplay.md` | "乱斗池 248 将"，口径停在 2026-11-15 | 323 将；现有 `selfplay:pair:calib`、`check:swing` 流程没写进去 | 第 117 行 |
| `2026-12-03-ui-polish.md` | "`npm run check` 全部 73 项通过" | 清单现在 **76** 片 | `checks-manifest.json` |
| `audit/findings.md`、`audit/inventory.md`、`audit/inventory.json` | 生成于 `2026-12-04T16:10Z` | 之后 engine 有 59 个文件改动、generals.ts 变更 | 生成时间戳 |
| `position-scores.md` | 生成物 | 头部混进 3 行 npm banner（`> client@1.0.0 report:position`），52KB 表格直接入库 | 文件前 5 行 |
| `data-general-calibration.md` | "常用参数"表 | 缺 `--max-steps`、`--out`、`--patch`、`--tags`、`--reuse`；`--lineup-seed` 没写默认值 | `pair-selfplay-calib.mjs:58-73` |
| `README.md` | "三种模式"、"268 张 webp" | 已四种模式（缺 Roguelike）；实际 347 张 webp | `public/generals/` 计数 |

## 2. 结构性问题（不影响正确性，影响维护）

- **生成物入库**（已处理）：`position-scores.md`、`general-selfplay-report.md`、`audit/inventory.md`+`inventory.json`、`audit/findings.md`、`audit/upstream-ai-*.md` 都是脚本产物，手工改会被下一次生成覆盖。这几份已从索引移出并加入 `.gitignore`，仓库只保留生成命令，报告在本地产出。
- **计划与记录混写**：`2026-12-03-ui-polish.md` 已经从方案长成实施日志（十五节）；`generals-changelog.md` 178KB、`CHANGELOG.md` 里的问题修复台账 402KB 47 批，都在一个文件里线性增长。
- **没有版本头**：21 份 md 里只有 3 份写了生成/更新时间。建议统一加一行 `> 对应 HEAD / 最后核对 YYYY-MM-DD / 生成命令`，否则下次还是只能靠 mtime 猜。
- **二进制垃圾进 docs**：`generals-tags backup-2026-12-03-18.xlsx`、`generals-tags backup-2026-1204-1549-30.xlsx`、`generals-calibration-2026-12-04.xlsx`（681KB）、Excel 锁文件 `~$generals-tags.xlsx`；`.gitignore` 只忽略 `.batch/`。备份命名也不统一（`2026-12-03-18` vs `2026-1204-1549-30`）。
- **重复表述**：`data-position-score.md` §3.1 的 13 座位权重表与 `position-scores.md` 的分数表同源不同物；`findings.md` 与 `inventory.md` 都是 `inventory.json` 的派生视图。

## 3. 引擎：还不完善的地方

### P1（影响对局质量或可信度）

1. **27 个"可主动决定"的技能 AI 侧零引用**（active 172 里 18 个、limited 32 里 3 个、awakened 18 里 6 个）。这些武将自对弈里等于少一个技能：
   陈登周旋、陈琳颂词、裴秀爵制、鲁芝清忠、势桓阶正朔、族王允铭戒、阳球扫奸、SP曹仁伪溃、牵招威抚、族陆康孤城、神鲁肃定州、蔡瑁佐练、桓阶谏立、势孙綝逆固、界关羽义绝、族陈泰奋剑、族陆景探锋、鲍信募讨、谋大乔国色、董允秉正、蒋琬-竞尽瘁、羊祜德彰、界徐庶潜心、谋吕蒙渡江、界吕蒙勤学、杜预昭讨、界赵云龙烬。
2. **技能评分覆盖面太窄**：`SKILL_SCORE` 只有 119 条，746 个技能里 642 个按默认 6 分算（盘点表标 `registered` 的 104/746）。
3. ~~**变体对账没做完**~~（2026-12-06 已补逐条对账，见 §22）：13 个变体只有基 id 命中（`lvbu_jing_wushuang`、`jiangwei_jie_tiaoxin`、`sunqian_jie_qianya`…），70 组变体文本不同。变体特有效果是否真被基实现覆盖，没有逐条断言兜住——这正是 AGENTS.md 写的"修 `skillBaseId` 会让变体命中基实现"的高风险区。

### P2（结构性债）

4. ~~**两个"零实现"技能**~~（2026-12-05 已处理，见 §18）：`xunyu_zu_daojie`（蹈节，locked）与 `diaochan_sp_sizhi`（死志，passive）。查下来两者情况不同：族荀彧的【蹈节】**结算函数在、触发也在**，只是选项表漏登记了它的 id——触发后 pending 无人结算（会卡住）；死志才是真的整段没有实现，曾登记进 `scripts/audit/unimplemented-skills.json`。**死志已于 2026-12-06 实现（见 §22 / F-152），登记表清空。**
5. **死代码/死模块**（2026-12-05 已处理，见 §18）：`ai-skill.ts` 的 `decideSkill` / `SKILL_RULES` / `rankSkillTargets` / `skillTarget` 只有检查在调用，删掉；`ai-upstream-tables.ts` 保留（生成器还在），改为由 `_checks-upstream-tables.ts` 校验形状，不再算"零引用"。
6. **Roguelike 没有规则检查**（2026-12-05 已补，见 §18）：原来只有 `_selfplay-roguelike.ts` 一个入口，`checks/modes/Roguelike/` 下没有规则检查、也不在 `checks-manifest.json`。现在补了 `_checks-roguelike.ts`（地图结构 / 共用牌堆 / 难度与战法 / 旧档迁移，33 条）并登记进清单。战斗内结算仍靠自对弈兜。
7. **单文件过大**（2026-12-06 已落地，见 §19、§20 与 §23）：`game-actions/index.ts` 由 **30037 行** 拆到 **2343 行**，目录里按主题分成 70 多个文件；第二梯队的 `respond.ts` 又从 **9510 行** 拆到 **7012 行**（123 个 `confirmCase*` 移到 `respond-confirm-cases.ts`，2733 行）。第五批（F-156）再把五个 5000+ 行文件压到 3000 行以内：`card-play 2880`、`skill-asks 2983`、`respond 2948`、`ai-respond-branches 2836`、`local-ai 1699`+`local-ai-play 2133`。**`aiPlayOne` 已从 3728 行拆成 1846 行**：候选中段 → `local-ai-play-candidates.ts`（948 行，`playCandidates` 44 项入参）、尾段 → `local-ai-play-tail.ts`（1210 行，`playTail` 30 项入参）。

### P3（小口子，逐条可清）

8. ~~`damage.ts:2279` 有一段误导注释~~（2026-12-06 已删，见 §19）：那段 "濒死处理：简化实现 / TODO: 完整实现需要异步响应链" 挂在 `confirmLingshuDamageGain` 后面，其下没有任何声明，而真正的濒死链在 `dying.ts`（`enterDyingState`）。注释块整段删除。
9. ~~`TAG_SOURCE` 没有源 xlsx 哈希~~（2026-12-06 已补，见 §19）：现在多一个 `xlsxSha256`，由 `gen-general-tags.mjs` 生成时算好写入；`_position-check.ts` 新增断言「标签表哈希 = 源 xlsx 当前哈希」，表改了不重跑 `tags:gen` 会立刻红。
10. ~~**63 名武将没有专属原画**~~（2026-12-06 已补图并接线，见 §21、§24、§25）：实际 64 名（含变体与 SP）指向别人的图。现在 `GENERAL_IMAGE` 378 条映射、目录 **378 张 webp**，一一对应；复用关系登记在 `src/data/generalArtFallbacks.ts`（6 行），检查要求"要么文件名等于自己的 id，要么在共用表里"，新增武将忘配图会红。**缺图武将已清零**，剩下的 6 行都是按口径借用：5 名闪将（`*_shan`）+ 神赵云（`zhaoyun_shen`）。
11. ~~5 个孤立脚本~~（2026-12-06 已清，见 §19）：`_probe-pairdet2/4/5/6-tmp.ts` 在并发重构里已删；`checks/_probe-claims.ts` 本轮删除（一次性探针，结论已在台账）；`checks/engine/_value-calibrate.ts` 保留为离线校准工具，并加了 `npm run calibrate:value` 入口，不再是"无调用方"。
12. **盘点脚本的"测试引用"维度从未生效**（2026-12-05 已修）：`scripts/audit/skills-inventory.mjs` 只扫 `engine/` 与 `modes/`，而 `isTestFile` 按文件名 `_` 前缀判定——engine 里没有 `_` 开头文件，于是 746 个技能的 `testRefs` 全是 0，`实现/测试/AI` 三元组少一维。现在把 `client/checks/` 整棵树纳入扫描、按路径判定测试文件，`testRefs > 0` 的技能从 0 变成 516/746。

## 4. 已核对为"正常"，不要误改

- **76 片检查逐片跑完全绿（0 FAIL）**。我第一轮 `npm run check` 在第 2 片撞到"欢乐成双求桃顺序"失败（order `[0,3,2,1]`），随即 8:50–8:56 有另一路在改 `game-state.ts`/`dying.ts` 并写入 F-107，复跑 4 次与逐片 76/76 均通过——不是偶发 bug，是撞上并发编辑。
- `index.ts:5125` 的 `尚未实现该锦囊` 是防御分支：`TrickCardName` 里的延时锦囊（乐不思蜀/兵粮寸断/闪电）走判定区另一条路径，不可达，不算缺口。
- `data-position-score.md` §3–§4 的 13 座位权重、`10×Σ(w·d)/40`、`TAG_POSITION_SCALE=0.5` 与 `tag-score.ts`/`general-tags.ts` 一致；文档已登记的"暖色先动边锋缓存列低 10%"是 xlsx 缓存列的已知偏差，不是代码错。
- 377 名武将全部有原画映射（无映射 0），`_images-check.ts` 通过。

## 5. 建议的处理顺序（按性价比）

1. **重跑生成物**：`npm run audit:inventory` → `npm run report:generals -- 100` → `report:position`（改成 `node scripts/run-engine-checks.mjs checks/engine/_position-report.ts > docs/reports/position-scores.md`，别让 npm banner 进正文）。
2. **改 arch-overview.md**：池规模 377/323、补 Roguelike 与 `fx/`、`pages/game/`、新引擎模块表、删掉 `skill-implementation-plan.md` 引用、检查清单改指 `checks-manifest.json`。
3. **AI 链路 4 篇**：要么按当前 `local-ai.ts`/`ai-respond-branches.ts` 重算行号，要么把"文件:行"降级为"函数名 + 段落"（行号一定会漂，函数名不会），并复核 H1/H4 是否已被修复。
4. **补工具盲区**：盘点脚本把 `client/checks/` 纳入扫描；Roguelike 补 `_checks-roguelike.ts` 进 manifest；把 5 个孤立脚本清掉。
5. **补内容缺口**：按 P1 清单给 27 个白板技能加 AI 分支（一次一个，各配一条断言）；13 个变体逐条对账后写进台账。
6. **收拾 docs 目录**：备份 xlsx 移到仓库外或 gitignore，删 `~$generals-tags.xlsx`，统一给每份文档加"最后核对/生成命令"头。


> 后续 16 个实施批次（原 §6–§26）已迁到 [2026-12-05-engine-batches.md](./2026-12-05-engine-batches.md)。
> 本文只保留体检结论：必须更新项、结构性问题、引擎不完善处、已核对正常项与处理顺序。
