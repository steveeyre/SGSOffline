---
created: 2026-1222-1343-55
modified: 2026-1226-1157-55
---
# 文档索引
`docs/` 按用途分区：`design/`（设计口径）、`log/`（实施记录）、`reports/`（生成快照）、`handbook/`（自动生成手册）、`ui-assets/`（UI 素材调研）、`general-voices/`（语音台词对照），另有手工数据目录 `general-tags/`；新增文档按内容归位，不要混放。

## design/ — 设计口径
描述当前实现与规则口径，不写日期流水；数字、行号以 HEAD 为准。

**计数不写死**：武将数、技能数、检查片数、将池规模、标签表行数这类会随数据变化的数字，正文只写口径与产出命令（「随 `BRAWL_POOL_IDS` 变化」「以 `node scripts/audit/skills-inventory.mjs` 输出为准」），实际数字只看 `reports/` 下的快照。历史数字允许留在 `log/` 的日期章节里。

**命名规则**（2026-12-07 起，既有文件已按此改名）：

| 目录 | 规则 | 例子 |
|---|---|---|
| `design/` | `<领域>-<主题>.md`，全小写 ASCII、连字符分隔；领域取 `arch-`（工程与总览）/ `ai-`（AI 判断）/ `data-`（数据与评分）/ `mode-`（玩法模式）/ `test-`（验证） | `ai-play-scoring.md`、`mode-roguelike-spire.md` |
| `log/` | `YYYY-MM-DD-<主题>.md`，日期在前、按文件名即按时间排序；同一天的批次记录合成一份 | `2026-12-05-engine-review.md` |
| `reports/` | 由命令产出，文件名跟生成命令一致 | `position-scores.md` |
| 其他目录 | 目录与文件名统一使用小写 ASCII 与连字符，避免中文和空格 | `ui-assets/sgsol-ui-inventory.md`、`general-voices/general-skill-voice-lines.md` |

- 所有目录、文档与预览图**不使用中文文件名或空格**；已全部改为小写 ASCII。
- 改名 = 结构改动：必须同步 `README.md`、`AGENTS.md`、代码注释里的路径，改完用 `grep -rn "旧文件名" client/ docs/ AGENTS.md README.md` 确认为 0（历史 log、`CHANGELOG.md` 与归档快照里的旧路径按当时记录保留）。
- 每篇 design 末尾有「相关文档」块，写清上游/下游；新增文档照此补上，不要让引用只落在 README。

以上规则由 `client/checks/repo/_doc-links-check.ts` 机器守护，随 `npm run check` 进 CI（单跑 `npm run check -- doc-links`）：文档相对链接必须能解析、`design/` 文件名守上表规则、每篇 design 有「相关文档」块、本文件索引覆盖全部 design、`log/` 文件名以日期开头。`reports/` 是生成快照，校验时整目录跳过。

| 分组 | 文档 | 内容 |
|---|---|---|
| 工程 | [arch-overview.md](design/arch-overview.md) | 目录结构、模块划分、构建与检查命令 |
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
| 验证 | [test-selfplay.md](design/test-selfplay.md) | 自对弈验证口径（三层验证、失误分类、回归节奏）；实验流水见 log |
| 验证 | [test-decision-ab.md](design/test-decision-ab.md) | 决策 A/B：单决策配对比较（同一局面只换根动作，秒级产错手清单）与它的局限 |
| 验证 | [test-skill-rule-baseline.md](design/test-skill-rule-baseline.md) | 技能规则口径库与变更联动：权威文本→条款表→断言三层、各份棘轮基线、改文本/改代码的固定动作 |
| 验证 | [test-draft-audit.md](design/test-draft-audit.md) | 抓将决策审计：区分度 / 单项翻转率 / 标签口径后悔值，量「选将差在哪」 |
| 验证 | [test-bug-bundle.md](design/test-bug-bundle.md) | 报 bug 现场包：对局内一键导出出问题那一步的完整局面，`npm run bug` 读包并在 Node 里重放 |
| 验证 | [test-skill-audit.md](design/test-skill-audit.md) | 技能规则审计：不开对局的自主盘查（检测器 A/B/C/D 的判据、命令与修复流水线） |

## log/ — 变更记录与实施日志
按时间追加，允许记录当时的片数、行号与结论。下表按文件名（即时间）排序；每个 `log/*.md` 都必须在此登记（`_doc-links-check.ts` 守护）。

| 文档 | 内容 |
|---|---|
| [2026-11-selfplay-experiments.md](log/2026-11-selfplay-experiments.md) | 自对弈实验流水（阶段 A/B/C、策略/模型验证、搜索调参） |
| [2026-12-03-ui-polish.md](log/2026-12-03-ui-polish.md) | UI 打磨方案与实施流水（按钮 / 动画 / 特效 / 拖拽出牌） |
| [2026-12-05-engine-review.md](log/2026-12-05-engine-review.md) | 引擎体检结论（必须更新项、结构性问题、处理顺序） |
| [2026-12-05-engine-batches.md](log/2026-12-05-engine-batches.md) | 体检后的实施批次记录（16 个「已落地」批次，继续往后追加） |
| [2026-12-06-doc-review.md](log/2026-12-06-doc-review.md) | 文档体检：过时判定、引用关系与更新方案 |
| [2026-12-06-ai-keep-tendency-pools.md](log/2026-12-06-ai-keep-tendency-pools.md) | 留牌倾向分池记录与实现改动（从 design 迁出的逐将判据表与批次流水） |
| [2026-12-07-engine-structure-review.md](log/2026-12-07-engine-structure-review.md) | 引擎文件关系与结构债：依赖图、环、三条靶向优化建议 |
| [2026-12-07-tower-defense-plan.md](log/2026-12-07-tower-defense-plan.md) | 塔防模式开发计划 |
| [2026-12-07-tower-defense-handoff.md](log/2026-12-07-tower-defense-handoff.md) | 塔防模式剩余需求交接（P4c 之后） |
| [2026-12-07-tower-defense-p6-calibration.md](log/2026-12-07-tower-defense-p6-calibration.md) | 塔防 P6：权重与经济校准 |
| [2026-12-08-git-history-audit.md](log/2026-12-08-git-history-audit.md) | Git 历史与架构考古（2026-08-12 → 2026-12-08） |
| [2026-12-08-onboarding-review.md](log/2026-12-08-onboarding-review.md) | 接手认知成本体检：命名 / 抽象 / 职责 / 上下文档位与简化方案 |
| [2026-12-08-tower-defense-polish.md](log/2026-12-08-tower-defense-polish.md) | 塔防 P6 打磨：存档迁移 / 日志与战斗记录 / 音效动画 |
| [2026-12-08-tower-defense-ui-art.md](log/2026-12-08-tower-defense-ui-art.md) | 塔防界面素材接入 + 大厅难度弹窗 |
| [2026-12-09-index-wiring.md](log/2026-12-09-index-wiring.md) | index.ts 拆分第一步：238 处登记分 192/46，纯登记搬进 skill-wiring.ts |
| [2026-12-09-ui-visual-overhaul.md](log/2026-12-09-ui-visual-overhaul.md) | UI 视觉重构方案：token 化、照三国杀 OL 统率三军的做旧案面与深色承托、五个批次与验收口径 |
| [2026-12-10-ai-respond-registry-plan.md](log/2026-12-10-ai-respond-registry-plan.md) | AI 响应块注册表（B2）拆块清单 |
| [2026-12-10-context-shared.md](log/2026-12-10-context-shared.md) | 上下文键收尾：白名单与剩余 200 |
| [2026-12-10-onboarding-review-2.md](log/2026-12-10-onboarding-review-2.md) | 接手成本复评（第二轮）：P0–P2 之后还剩什么贵 |
| [2026-12-11-ai-strength-plan.md](log/2026-12-11-ai-strength-plan.md) | 电脑水平提升方案（每次出牌 5 秒预算） |
| [2026-12-11-onboarding-cost-fixes.md](log/2026-12-11-onboarding-cost-fixes.md) | 接手成本：第二轮「四类硬成本」逐条落地 |
| [2026-12-11-smoothness-plan.md](log/2026-12-11-smoothness-plan.md) | 游玩流畅度改造方案（目标：卡顿≈100× 下降，棋力不降） |
| [2026-12-11-tower-defense-visual-overhaul.md](log/2026-12-11-tower-defense-visual-overhaul.md) | 塔防界面视觉改造：矢量图标 + 暖墨描金 + 页面信息密度 |
| [2026-12-14-ai-strength-100x.md](log/2026-12-14-ai-strength-100x.md) | 电脑水平提升方案（「一百倍」的可行拆解） |
| [2026-12-14-ai-strength-s0.md](log/2026-12-14-ai-strength-s0.md) | AI 强度方案 S0：尺子校准、标签表补齐、放弃路径隐患 |
| [2026-12-14-ai-strength-s1.md](log/2026-12-14-ai-strength-s1.md) | S1：回合级反事实探针（`_turn-dp.ts`） |
| [2026-12-14-ai-strength-s3.md](log/2026-12-14-ai-strength-s3.md) | S3 第一批：覆盖率收口 · 裴秀【爵制】 |
| [2026-12-14-ai-strength-s4.md](log/2026-12-14-ai-strength-s4.md) | S4 第一批：先修尺子，不忙着换打分 |
| [2026-12-14-ai-strength-s5.md](log/2026-12-14-ai-strength-s5.md) | S5 第一批：热点分解 + 一处缓存修复 |
| [2026-12-15-ai-load-rejected-and-frozen-opponent.md](log/2026-12-15-ai-load-rejected-and-frozen-opponent.md) | 负载被拒（悲歌梅花）与冻结旧版本当陪练 |
| [2026-12-15-ai-strength-p0.md](log/2026-12-15-ai-strength-p0.md) | P0 全模式、全将池战术基准 |
| [2026-12-15-ai-strength-p1.md](log/2026-12-15-ai-strength-p1.md) | AI 强度提升 P1 首批：真实对局排序审计 |
| [2026-12-15-ai-strength-session-todo.md](log/2026-12-15-ai-strength-session-todo.md) | 规则电脑棋力本会话待办清单（原 `docs/提升游戏水平待办清单.md`） |
| [2026-12-15-p9-target-layer-and-skill-decline.md](log/2026-12-15-p9-target-layer-and-skill-decline.md) | 清单 1.1 / 1.4：伤害牌目标拆两层的分歧率与三个技能桶的放弃率 |
| [2026-12-16-ai-strength-experiments.md](log/2026-12-16-ai-strength-experiments.md) | AI 强度路线图实验流水（从 design 迁出的 P1–P9 实测与牌价补记） |
| [2026-12-16-ai-strength-final-summary.md](log/2026-12-16-ai-strength-final-summary.md) | AI 强度提升批次总结（P0–P4）与生产接入结论 |
| [2026-12-16-ai-strength-p1c.md](log/2026-12-16-ai-strength-p1c.md) | P1c：动作级数据集与离线重排校验 |
| [2026-12-16-ai-strength-p1d.md](log/2026-12-16-ai-strength-p1d.md) | P1d：扩充真实样本 + 公开信息动作条件特征 |
| [2026-12-16-ai-strength-p1e.md](log/2026-12-16-ai-strength-p1e.md) | P1e：窄口径触发规则离线评估 |
| [2026-12-16-ai-strength-p1f.md](log/2026-12-16-ai-strength-p1f.md) | P1f：扩样复验窄口径规则 |
| [2026-12-16-ai-strength-p1g.md](log/2026-12-16-ai-strength-p1g.md) | P1g：收尾：编译恢复与种子 9801 卡死复核 |
| [2026-12-16-ai-strength-p1h.md](log/2026-12-16-ai-strength-p1h.md) | P1h：P1 离线规则线收口 |
| [2026-12-16-ai-strength-p1i.md](log/2026-12-16-ai-strength-p1i.md) | P1i：整局胜负标签复核「可击杀 vs 装备」 |
| [2026-12-16-ai-strength-p1j.md](log/2026-12-16-ai-strength-p1j.md) | P1j：整局胜负标签扫描「实选 vs 最高分替代候选」 |
| [2026-12-16-ai-strength-p1k.md](log/2026-12-16-ai-strength-p1k.md) | P1k：扩大样本复验【强易】线索 |
| [2026-12-16-ai-strength-p2a.md](log/2026-12-16-ai-strength-p2a.md) | P2a：评估层现状核查与决策信号检验 |
| [2026-12-16-ai-strength-p2b.md](log/2026-12-16-ai-strength-p2b.md) | P2b：整局配对动作偏好模型（换范式后的第一轮） |
| [2026-12-16-ai-strength-p3.md](log/2026-12-16-ai-strength-p3.md) | P3：整回合宏线搜索的改写上限与真实推演信号 |
| [2026-12-16-ai-strength-p4.md](log/2026-12-16-ai-strength-p4.md) | P4：信念层校准诊断（P4a/P4b） |
| [2026-12-16-ai-strength-p5.md](log/2026-12-16-ai-strength-p5.md) | P5a/P5b：轻量成对竞技场与信念校准整局复核 |
| [2026-12-16-ai-strength-p6.md](log/2026-12-16-ai-strength-p6.md) | P6 残局精确搜索机会审计（P6a） |
| [2026-12-16-ai-strength-p7-systematic-audit.md](log/2026-12-16-ai-strength-p7-systematic-audit.md) | P7 生产 AI 规则一致性系统审计 |
| [2026-12-22-onboarding-simplification.md](log/2026-12-22-onboarding-simplification.md) | 接手成本第一阶段（共享摸牌/装备辅助、命名归一、技能地图补检查引用）与第二阶段起步（`skillPendingCtx` 窄读取） |
| [2026-12-23-bug-bundle.md](log/2026-12-23-bug-bundle.md) | 报 bug 现场包：界面一键导出焦点步现场，`npm run bug` 读包与 `--apply` 重放 |
| [2026-12-23-skill-audit.md](log/2026-12-23-skill-audit.md) | 技能规则审计（检测器 A 首批：限次 / 限定技）：观察者计数口径与 400 局试跑误报收敛 |
| [2026-12-25-general-handbook-pilot.md](log/2026-12-25-general-handbook-pilot.md) | 武将操作手册试点：生成脚本、20 将模板验证与全量审校队列 |
| [2026-12-26-design-docs-trim.md](log/2026-12-26-design-docs-trim.md) | 设计文档整理：待响应上下文三合一、选将附加规则二合一、留牌倾向并回、迁出的改名清单与抓将审计首轮读数 |
| [2026-12-26-handbook-maintenance.md](log/2026-12-26-handbook-maintenance.md) | 武将操作手册：重生成（577 将）、manifest 去掉重复 catalog、删旧逐技能死代码、`handbook:check` 接入 `npm run check`；基础口径内化、只保留进阶操作待作者确认 |
| [2026-12-27-handbook-runtime-integration.md](log/2026-12-27-handbook-runtime-integration.md) | 攻略操作技巧运行期内化第一批：族荀氏 9 组的时机、目标、选项与留牌结论接入 AI |
| [2026-12-30-noname-ai-suit-density-judge.md](log/2026-12-30-noname-ai-suit-density-judge.md) | 移植 noname-ai 判定口径：延时锦囊解除率按未知牌池花色密度折算（乐♥ / 兵♣），开关 `suit_density_judge` 默认关 |
| [2026-12-31-ai-unadopted-strategy-audit.md](log/2026-12-31-ai-unadopted-strategy-audit.md) | 未采纳策略开关清查：14 个 fast 规则开关全开对冻结旧规则电脑及同引擎 A/B 均无净胜率提升 |
| `2026-12-05-ai-chain/`（目录） | （已归档）AI 链路四篇逐行走读，1,028 个行号按当时的单文件布局写，现整体失效 |

命名约定：`log/` 新增文档用 `YYYY-MM-DD-<主题>.md`，日期在前、按文件名即按时间排序；同一天的批次记录合成一份，不再出现 `doc-engine-review` 这种“看不出是设计稿还是日志”的名字。人工体检报告统一叫 `*-review.md`；`audit` 一词只留给 `reports/audit/` 的脚本盘点，避免“四份 audit 各指一物”。

问题修复台账在仓库根目录 [CHANGELOG.md](../CHANGELOG.md)，不另起一份；`generals.ts` 的逐将调整记录（原 `log/generals-changelog.md`）已于 2026-12-06 并入同一文件末尾的「generals.ts 调整记录」一节。

## reports/ — 命令生成的快照
本地产出，不入库（`.gitignore` 已忽略整个目录），仓库里只保留生成命令。`reports/audit/` 的 “audit” 专指脚本盘点（`client/scripts/audit/*.mjs`），与 `log/` 里人工写的 `*-review.md` 是两回事。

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
