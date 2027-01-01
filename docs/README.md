---
created: 2026-1222-1343-55
modified: 2027-0101-2000-00
---
# 文档索引
`docs/` 按用途分区：`design/`（当前设计与口径）、`archive/`（1.0 之前的历史归档，仅供追溯）、`handbook/`（自动生成手册）、`ui-assets/`（UI 素材调研）、`general-voices/`（语音台词对照），另有手工数据目录 `general-tags/`；`reports/` 由命令生成、不入库。新增文档按内容归位，不要混放。

## design/ — 设计口径
描述当前实现与规则口径，不写日期流水；数字、行号以 HEAD 为准。

**计数不写死**：武将数、技能数、检查片数、将池规模、标签表行数这类会随数据变化的数字，正文只写口径与产出命令（「随 `BRAWL_POOL_IDS` 变化」「以 `node scripts/audit/skills-inventory.mjs` 输出为准」），实际数字只看 `reports/` 下的快照。

**命名规则**：

| 目录 | 规则 | 例子 |
|---|---|---|
| `design/` | `<领域>-<主题>.md`，全小写 ASCII、连字符分隔；领域取 `arch-`（工程与总览）/ `ai-`（AI 判断）/ `data-`（数据与评分）/ `mode-`（玩法模式）/ `test-`（验证） | `ai-play-scoring.md`、`mode-roguelike-spire.md` |
| `reports/` | 由命令产出，文件名跟生成命令一致 | `position-scores.md` |
| 其他目录 | 目录与文件名统一使用小写 ASCII 与连字符，避免中文和空格 | `ui-assets/sgsol-ui-inventory.md`、`general-voices/general-skill-voice-lines.md` |

- 所有目录、文档与预览图**不使用中文文件名或空格**。
- 改名 = 结构改动：必须同步 `README.md`、`AGENTS.md`、代码注释里的路径，改完用 `grep -rn "旧文件名" client/ docs/ AGENTS.md README.md` 确认为 0（`docs/archive/` 里的历史归档按当时记录保留旧路径）。
- 每篇 design 末尾有「相关文档」块，写清上游/下游；新增文档照此补上，不要让引用只落在 README。

以上规则由 `client/checks/repo/_doc-links-check.ts` 机器守护，随 `npm run check` 进 CI（单跑 `npm run check -- doc-links`）：文档相对链接必须能解析、`design/` 文件名守上表规则、每篇 design 有「相关文档」块、本文件索引覆盖全部 design。`archive/` 历史归档与 `reports/` 生成快照不参与校验。

| 分组 | 文档 | 内容 |
|---|---|---|
| 工程 | [arch-overview.md](design/arch-overview.md) | 目录结构、模块划分、构建与检查命令 |
| 工程 | [arch-versioning.md](design/arch-versioning.md) | 语义化版本口径、每次提交的版本更新与一致性校验 |
| 工程 | [arch-ai-operations.md](design/arch-ai-operations.md) | 智能体操作手册：权威源速查、新增武将/改技能/修 bug/改 AI/UI 剧本、检查地图与常见失败对照 |
| 工程 | [arch-trigger-model.md](design/arch-trigger-model.md) | 技能挂载模型：五种挂法、锚点与 order、锚点总表（生成） |
| AI | [ai-decision-chain.md](design/ai-decision-chain.md) | AI 总入口与四条链路（选将 / 集火 / 出牌 / 技能与手牌）的模块与判据，按函数名定位，不写行号 |
| AI | [ai-play-scoring.md](design/ai-play-scoring.md) | 出牌阶段评分体系 |
| AI | [ai-taunt-vector.md](design/ai-taunt-vector.md) | 角色嘲讽向量（主动 / 被动 / 健康 / 身份）的计算口径 |
| AI | [ai-opponent-model.md](design/ai-opponent-model.md) | 对手手牌与牌池推断模型 |
| AI | [ai-keep-tendency.md](design/ai-keep-tendency.md) | 留牌倾向（`ai-opponent-model.md` 的子模型） |
| AI | [ai-strength-roadmap.md](design/ai-strength-roadmap.md) | AI 强度阶梯：Elo 尺子、P0–P6 阶段、跨领域方案取舍与验收口径 |
| AI | [ai-general-handbook.md](design/ai-general-handbook.md) | 武将操作手册：技能卡 + 武将组合卡 + 可执行断言的生成/审校/过期检测口径 |
| 数据 | [data-position-score.md](design/data-position-score.md) | 位置评分体系（十维标签 → 13 个座位权重） |
| 数据 | [data-general-calibration.md](design/data-general-calibration.md) | 武将标签校准口径（自对弈观测值，不自动改表） |
| 数据 | [data-pending-context.md](design/data-pending-context.md) | 待响应上下文的归属命名规则、语义分类与命名模板、响应阶段分布、存量基线与前缀断言 |
| 模式 | [mode-roguelike-spire.md](design/mode-roguelike-spire.md) | 爬塔模式设计稿 |
| 模式 | [mode-roguelike-tower-defense.md](design/mode-roguelike-tower-defense.md) | 塔防模式设计稿（波次表 + 星级 + 牵制值，已接线到 TowerDefense 页面） |
| 模式 | [mode-pick-extras.md](design/mode-pick-extras.md) | 选将附加规则：奇技模式与点将（斗地主 / 欢乐成双） |
| 模式 | [mode-four-v-four.md](design/mode-four-v-four.md) | 4v4 模式（阵型、禁选布阵、主公奖惩与胜负） |
| 模式 | [mode-bloody-battle.md](design/mode-bloody-battle.md) | 血战到底（8 席双阵营、禁选布阵、选角行动、阵亡替补）设计稿与开发拆分 |
| 验证 | [test-selfplay.md](design/test-selfplay.md) | 自对弈验证口径（三层验证、失误分类、回归节奏） |
| 验证 | [test-decision-ab.md](design/test-decision-ab.md) | 决策 A/B：单决策配对比较（同一局面只换根动作，秒级产错手清单）与它的局限 |
| 验证 | [test-skill-rule-baseline.md](design/test-skill-rule-baseline.md) | 技能规则口径库与变更联动：权威文本→条款表→断言三层、各份棘轮基线、改文本/改代码的固定动作 |
| 验证 | [test-draft-audit.md](design/test-draft-audit.md) | 抓将决策审计：区分度 / 单项翻转率 / 标签口径后悔值，量「选将差在哪」 |
| 验证 | [test-bug-bundle.md](design/test-bug-bundle.md) | 报 bug 现场包：对局内一键导出出问题那一步的完整局面，`npm run bug` 读包并在 Node 里重放 |
| 验证 | [test-skill-audit.md](design/test-skill-audit.md) | 技能规则审计：不开对局的自主盘查（检测器 A/B/C/D 的判据、命令与修复流水线） |

## archive/ — 历史归档
1.0 之前的更新日志（含旧问题修复台账与 `generals.ts` 逐将调整记录）与实施日志统一归档在 `archive/`，入口见 [archive/README.md](archive/README.md)。归档只作追溯，不代表当前实现口径，不再维护，也不参与 `docs/README.md` 索引与链接校验。

## reports/ — 命令生成的快照
本地产出，不入库（`.gitignore` 已忽略整个目录），仓库里只保留生成命令。`reports/audit/` 的 “audit” 专指脚本盘点（`client/scripts/audit/*.mjs`）。

| 文件 | 生成方式 |
|---|---|
| `position-scores.md` | `npm run report:position > ../docs/reports/position-scores.md` |
| `general-selfplay-report.md` | `npm run report:generals -- <局数> --fast > ../docs/reports/general-selfplay-report.md` |
| `audit/inventory.json` | `node client/scripts/audit/skills-inventory.mjs`（唯一产物：`findings` 与逐将清单都在这个 JSON 里，不再生成 md 视图） |
| `audit/upstream-ai-coverage.md` | `node client/scripts/audit/upstream-ai-inventory.mjs` |
| `audit/upstream-ai-tables.md` | `node client/scripts/audit/upstream-ai-tables.mjs` |

## handbook/ — 自动生成的武将操作手册
机器生成、随源码变更做源哈希校验的武将操作手册草稿（不是设计稿，也不是一次性快照），同时是作者维护攻略的存放处。生成方式与审校口径见 [ai-general-handbook.md](design/ai-general-handbook.md)；入口为 [handbook/README.md](handbook/README.md)。攻略直接维护在 `handbook/generals/*.md` 的「攻略整理（多来源整合）」小节（叠加 frontmatter `guideCovers`），生成时原样保留、不再另存攻略源；其他生成内容不要直接改。源漂移由 `npm run check` 里的 `checks/repo/_handbook-check.ts`（调用 `handbook:check`）拦截，修复方式是 `cd client && npm run handbook:gen`。

## general-tags/ — 手工数据源（不是 design，也不是快照）
`general-tags/generals-tags.xlsx` 是手工维护的数据文件，既不是设计稿也不是快照；`gen-general-tags.mjs` 读它生成 `client/src/engine/general-tags.ts`，口径写在 [data-position-score.md](design/data-position-score.md)。

同目录的 `backup-*.xlsx`、`generals-calibration-*.xlsx` 与 `~$*.xlsx` 是本地备份与 Excel 锁文件，已忽略。

## ui-assets/ — UI 素材调研
三国杀 OL 互通版 UI 素材清单、处理后可用候选、动效素材调研与 PC 适配评审方案，配 `ui-assets/previews/` 对比图。入口：[ui-assets/sgsol-ui-inventory.md](ui-assets/sgsol-ui-inventory.md)、[ui-assets/processed-assets-candidates.md](ui-assets/processed-assets-candidates.md)、[ui-assets/pc-adaptation-and-review.md](ui-assets/pc-adaptation-and-review.md)。

## general-voices/ — 武将语音台词对照
[general-voices/general-skill-voice-lines.md](general-voices/general-skill-voice-lines.md)：武将、技能与官方语音/阵亡/胜利台词对照，供 `client/public/audio/` 素材核对。
