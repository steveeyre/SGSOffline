# 文档索引

`docs/` 按用途分三类（`design/` / `log/` / `reports/`），另有一个手工数据目录 `武将标签/`；新增文档按内容归位，不要混放。

## design/ — 设计口径

描述当前实现与规则口径，不写日期流水；数字、行号以 HEAD 为准。

**计数不写死**：武将数、技能数、检查片数、将池规模、标签表行数这类会随数据变化的数字，正文只写口径与产出命令（「随 `BRAWL_POOL_IDS` 变化」「以 `node scripts/audit/skills-inventory.mjs` 输出为准」），实际数字只看 `reports/` 下的快照。历史数字允许留在 `log/` 的日期章节里。

**命名规则**（2026-12-07 起，既有文件已按此改名）：

| 目录 | 规则 | 例子 |
|---|---|---|
| `design/` | `<领域>-<主题>.md`，全小写 ASCII、连字符分隔；领域取 `arch-`（工程与总览）/ `ai-`（AI 判断）/ `data-`（数据与评分）/ `mode-`（玩法模式）/ `test-`（验证） | `ai-play-scoring.md`、`mode-roguelike-spire.md` |
| `log/` | `YYYY-MM-DD-<主题>.md`，日期在前、按文件名即按时间排序；同一天的批次记录合成一份 | `2026-12-05-engine-review.md` |
| `reports/` | 由命令产出，文件名跟生成命令一致 | `position-scores.md` |

- 不用中文文件名（`docs/武将标签/` 例外：40 处代码引用与 `.gitignore` 模式都指向它，保持现状）。
- 改名 = 结构改动：必须同步 `README.md`、`AGENTS.md`、代码注释里的路径，改完用 `grep -rn "旧文件名" client/ docs/ AGENTS.md README.md` 确认为 0（历史 log、`CHANGELOG.md` 与归档快照里的旧路径按当时记录保留）。
- 每篇 design 末尾有「相关文档」块，写清上游/下游；新增文档照此补上，不要让引用只落在 README。

以上规则由 `client/checks/repo/_doc-links-check.ts` 机器守护，随 `npm run check` 进 CI（单跑 `npm run check -- doc-links`）：文档相对链接必须能解析、`design/` 文件名守上表规则、每篇 design 有「相关文档」块、本文件索引覆盖全部 design、`log/` 文件名以日期开头。`reports/` 是生成快照，校验时整目录跳过。

| 分组 | 文档 | 内容 |
|---|---|---|
| 工程 | [arch-overview.md](design/arch-overview.md) | 目录结构、模块划分、构建与检查命令 |
| 工程 | [arch-trigger-model.md](design/arch-trigger-model.md) | 技能挂载模型：五种挂法、锚点与 order、锚点总表（生成） |
| AI | [ai-decision-chain.md](design/ai-decision-chain.md) | AI 总入口与四条链路（选将 / 集火 / 出牌 / 技能与手牌）的模块与判据，按函数名定位，不写行号 |
| AI | [ai-play-scoring.md](design/ai-play-scoring.md) | 出牌阶段评分体系 |
| AI | [ai-taunt-vector.md](design/ai-taunt-vector.md) | 角色嘲讽向量（主动 / 被动 / 健康 / 身份）的计算口径 |
| AI | [ai-opponent-model.md](design/ai-opponent-model.md) | 对手手牌与牌池推断模型 |
| AI | [ai-keep-tendency.md](design/ai-keep-tendency.md) | 留牌倾向（`ai-opponent-model.md` 的子模型） |
| AI | [ai-strength-roadmap.md](design/ai-strength-roadmap.md) | AI 强度阶梯：Elo 尺子、P0–P6 阶段、跨领域方案取舍与验收口径 |
| 数据 | [data-position-score.md](design/data-position-score.md) | 位置评分体系（十维标签 → 13 个座位权重） |
| 数据 | [data-general-calibration.md](design/data-general-calibration.md) | 武将标签校准口径（自对弈观测值，不自动改表） |
| 数据 | [data-pending-context.md](design/data-pending-context.md) | 待响应上下文的归属命名规则、存量基线与前缀断言 |
| 数据 | [data-context-taxonomy.md](design/data-context-taxonomy.md) | 待还字段的语义分类（角色/素材/数量/进度/候选/快照/标记/开关）与命名模板 |
| 数据 | [data-context-stages.md](design/data-context-stages.md) | 待响应字段的三个出现位置（询问/结算/续跑）与改名注意事项 |
| 模式 | [mode-roguelike-spire.md](design/mode-roguelike-spire.md) | 爬塔模式设计稿 |
| 模式 | [mode-roguelike-tower-defense.md](design/mode-roguelike-tower-defense.md) | 塔防模式设计稿（波次表 + 星级 + 牵制值，已接线到 TowerDefense 页面） |
| 模式 | [mode-oddity.md](design/mode-oddity.md) | 奇技模式（斗地主 / 欢乐成双） |
| 模式 | [mode-point-pick.md](design/mode-point-pick.md) | 点将（斗地主 / 欢乐成双） |
| 模式 | [mode-four-v-four.md](design/mode-four-v-four.md) | 4v4 模式（阵型、禁选布阵、主公奖惩与胜负） |
| 验证 | [test-selfplay.md](design/test-selfplay.md) | 自对弈验证口径（三层验证、失误分类、回归节奏）；实验流水见 log |
| 验证 | [test-decision-ab.md](design/test-decision-ab.md) | 决策 A/B：单决策配对比较（同一局面只换根动作，秒级产错手清单）与它的局限 |
| 验证 | [test-skill-rule-baseline.md](design/test-skill-rule-baseline.md) | 技能规则口径库与变更联动：权威文本→条款表→断言三层、各份棘轮基线、改文本/改代码的固定动作 |
| 验证 | [test-draft-audit.md](design/test-draft-audit.md) | 抓将决策审计：区分度 / 单项翻转率 / 标签口径后悔值，量「选将差在哪」 |

## log/ — 变更记录与实施日志

按时间追加，允许记录当时的片数、行号与结论。

| 文档 | 内容 |
|---|---|
| [2026-12-03-ui-polish.md](log/2026-12-03-ui-polish.md) | UI 打磨方案与实施流水 |
| [2026-12-09-ui-visual-overhaul.md](log/2026-12-09-ui-visual-overhaul.md) | UI 视觉重构方案：token 化、照三国杀OL 统率三军的做旧案面与深色承托、五个批次与验收口径 |
| [2026-11-selfplay-experiments.md](log/2026-11-selfplay-experiments.md) | 自对弈实验流水（阶段 A/B/C、策略/模型验证、搜索调参） |
| [2026-12-05-engine-review.md](log/2026-12-05-engine-review.md) | 引擎体检结论（必须更新项、结构性问题、处理顺序）；文档部分已被 12-06 的文档体检取代 |
| [2026-12-05-engine-batches.md](log/2026-12-05-engine-batches.md) | 体检后的实施批次记录（16 个「已落地」批次，继续往后追加） |
| [2026-12-06-doc-review.md](log/2026-12-06-doc-review.md) | 文档体检：过时判定、引用关系与更新方案 |
| [2026-12-07-engine-structure-review.md](log/2026-12-07-engine-structure-review.md) | 引擎文件关系与结构债：依赖图、环、三条靶向优化建议 |
| [2026-12-08-onboarding-review.md](log/2026-12-08-onboarding-review.md) | 接手认知成本体检：命名 / 抽象 / 职责 / 上下文档位与简化方案 |
| [2026-12-09-index-wiring.md](log/2026-12-09-index-wiring.md) | index.ts 拆分第一步：238 处登记分 192/46，纯登记搬进 skill-wiring.ts |
| [2026-12-05-ai-chain/](log/2026-12-05-ai-chain/) | （已归档）AI 链路四篇逐行走读，1,028 个行号按当时的单文件布局写，现整体失效 |

命名约定：`log/` 新增文档用 `YYYY-MM-DD-<主题>.md`，日期在前、按文件名即按时间排序；同一天的批次记录合成一份，不再出现 `doc-engine-review` 这种"看不出是设计稿还是日志"的名字。人工体检报告统一叫 `*-review.md`；`audit` 一词只留给 `reports/audit/` 的脚本盘点，避免"四份 audit 各指一物"。

问题修复台账在仓库根目录 [CHANGELOG.md](../CHANGELOG.md)，不另起一份；`generals.ts` 的逐将调整记录（原 `log/generals-changelog.md`）已于 2026-12-06 并入同一文件末尾的「generals.ts 调整记录」一节。

## reports/ — 命令生成的快照

本地产出，不入库（`.gitignore` 已忽略整个目录），仓库里只保留生成命令。`reports/audit/` 的 "audit" 专指脚本盘点（`client/scripts/audit/*.mjs`），与 `log/` 里人工写的 `*-review.md` 是两回事。

| 文件 | 生成方式 |
|---|---|
| `position-scores.md` | `npm run report:position > ../docs/reports/position-scores.md` |
| `general-selfplay-report.md` | `npm run report:generals -- <局数> --fast > ../docs/reports/general-selfplay-report.md` |
| `audit/inventory.json` | `node client/scripts/audit/skills-inventory.mjs`（唯一产物：`findings` 与逐将清单都在这个 JSON 里，不再生成 md 视图） |
| `audit/upstream-ai-coverage.md` | `node client/scripts/audit/upstream-ai-inventory.mjs` |
| `audit/upstream-ai-tables.md` | `node client/scripts/audit/upstream-ai-tables.mjs` |

## 武将标签/ — 手工数据源（不是 design，也不是快照）

`武将标签/generals-tags.xlsx` 是手工维护的数据文件，既不是设计稿也不是快照；`gen-general-tags.mjs` 读它生成 `client/src/engine/general-tags.ts`，口径写在 [data-position-score.md](design/data-position-score.md)。
同目录的 `backup-*.xlsx`、`generals-calibration-*.xlsx` 与 `~$*.xlsx` 是本地备份与 Excel 锁文件，已忽略；`generals-tags-3v3-suggest.*` 是一次性的建议值产物，核入主表后应删掉，不要当常设文档。
