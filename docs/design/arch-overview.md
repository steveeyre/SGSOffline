# 三国杀单机版 — 开发文档

> 对应版本 1.0（描述当前实现，数字与行号以 HEAD 为准）
> 计数不写死：武将 / 技能数由 `node scripts/audit/skills-inventory.mjs` 产出，检查片数以 `client/checks-manifest.json` 为准

本项目是纯前端的三国杀单机版：规则引擎、规则 AI 与界面全部运行在浏览器里，没有后端服务、没有联机模式，也不依赖任何本地大模型。

## 一、技术栈与启动

- TypeScript + React 18 + Vite 6 + Zustand
- npm workspaces：`client/`（前端与引擎）、`shared/`（共享类型）
- 启动：双击仓库根目录的 `SGSOffline.html`（无需 Node.js，不起服务、不留终端窗口）；开发时用根目录 `npm run dev:client` 启动开发服务器（http://localhost:5174）

```bash
npm install
npm run dev:client        # 开发服务器
npm run build             # 构建 shared + client
npm run build:standalone  # 生成根目录的离线单文件 SGSOffline.html
npm run check             # 引擎规则自检
```

## 二、目录结构

```
SGSOffline/
├── client/
│   ├── public/generals/      武将原画
│   ├── checks/               检查/自对弈/基准脚本（engine/ 与 modes/ 分目录，共用 harness.ts）
│   ├── scripts/              执行器、离线打包、复盘与审计流水线
│   └── src/
│       ├── engine/           规则引擎、规则 AI、本地对局调度
│       ├── modes/            统率三军（引擎内建 3v3）、欢乐成双（HappyPair）、斗地主（FightTheLandlord）、4v4（FourVFour）、肉鸽（Roguelike）、塔防（TowerDefense）
│       ├── pages/            大厅、选将、对战（pages/game）、本地对战、结算
│       ├── fx/               出牌/受击/技能特效与音画同步模块
│       ├── store/            Zustand 状态
│       ├── actions.ts        页面操作 → 本地引擎的派发层
│       └── main.tsx / App.tsx
├── shared/src/index.ts       引擎与页面共用的类型定义
├── docs/                     开发文档与 AI 设计说明
├── SGSOffline.html           离线单文件（构建生成，不入库）
└── package.json              workspaces 根配置
```

## 三、引擎（client/src/engine）

| 模块 | 职责 |
|------|------|
| `game-actions/` | 使用牌/技能、响应链、判定、伤害与濒死结算。`index.ts` 是入口调度与对外导出（2026-12-09 起只剩再导出、`SKILL_PACKAGE_DEPS` 注入表与逐技能收尾函数；拆分过程与事故见 [2026-12-09-index-wiring.md](../log/2026-12-09-index-wiring.md) §15、§34）——翦灭暂存色收在 `jianmie-colors.ts`（WeakMap 挂在对局对象上，既不是 `GameState` 字段也不是待响应上下文），响应表合并与重复登记检查收在 `response-assembly.ts`（`registerResponseTables` / `buildResponseTables` 必须运行时调用，模块体拼表会在 `responses/*` 环里读到 `undefined`），少数没有独立武将包的收尾函数收在 `skill-side-effects.ts`（新增技能请优先放进对应 `<武将>-skills.ts`），"处理器在别的模块"的登记集中在 `skill-wiring.ts`（2026-12-09 起，index 模块体里只引用外部实现的 `register*` / `init*` 调用也并入这里），只被注入使用的响应链小工具集中在 `respond-helpers.ts`；按主题分成八层：`skill-asks.ts`（确认/选目标/取牌询问，按体量切出的后半在 `skill-asks-branches.ts`）、`skill-hooks.ts`（回合与结算时点的 `maybe*`/`trigger*`）、`skill-response.ts`（技能自己的响应）、`skill-resolve.ts`（技能结算细则与虚拟牌使用）、`skill-use.ts`（发动入口与 `useCase`）、`respond.ts`（闪响应链、无懈窗口、选目标/选牌受理）、`card-play.ts`（使用卡牌入口与基本/锦囊/装备结算）、`skill-core.ts`（武将通用工具与通用判定）；依赖单向下行，只在同层内互相调用。技能包（`*-skills.ts`）在模块求值时往 `skill-registry` 登记；加载清单**只有一处**——`skill-packs-load.ts`（目录里每个包都在这里列一行，其他包文件只写一句 `import './skill-packs-load'`），需要回调注入的包再由 `skill-packages.ts` 统一 `init*Skills(deps)`；目录、清单、注入三者的关系由 `checks/repo/_skill-packages-check.ts` 守：目录里每个包都必须在唯一清单里、除清单外无人侧载、`init` 都被分发（收敛历史见 [2026-12-08-git-history-audit.md](../log/2026-12-08-git-history-audit.md) §9）。`damage.ts` 收 `dealDamage` 与伤害类钩子；`base.ts` 是公共底座（失去牌/回复体力等结算 + 牌查找、区域判定、势力座次等通用工具；`equipCountOf` / `reduceMaxHp` / `gainArmorPoints` / `AOE_VIRTUAL_TRICKS` 也收在这里；`skill-candidates.ts` 是它之上的小模块，只回答「虚拟锦囊 / 借刀杀人现在能指到谁」，不算单独一层；`skill-primitives.ts` 收「塞一次选牌询问、取走区域里的一张牌」这类原子动作与共享选项表，位于 base 与 skill-asks 之间，技能包可以直接 import 而不成环；`stage-impls.ts` 收响应链各阶段被 Deps 注入的实现（修备/平鉴/旋丘/摄伏/灵枢/东虚/佐军）；`response-impls.ts` 收响应表要用、但实现上不属于表的结算小件（`CHENGQI_SELF_NAMES`、击力/先主/闪道/军功/惠民/割治的判定），从 index 搬出来是为了让 `responses/*` 不再回指 index）；`options.ts` 放**大部分**选项类技能第二阶段处理器（其余仍在 `index.ts`；依赖由 `index.ts` 注入，保持单向依赖）；`pindian.ts` 收**全部**拼点流程（发起、选牌提示、急辩/天辩/酣战前置、结算与各技能结果分支、AI 自动拼点），结算依赖由 `index.ts` 用 `initPindian` 注入，保持 index → pindian 单向；`responses/` 存放**全部**响应表，按武将流派分文件（特殊/辅助/牌差/菜刀/直伤/控制/防御），`shared.ts` 放跨流派共用的辅助。响应表的结算依赖直接指向真源模块（`skill-resolve` / `card-play` / `response-impls` 等），不再回指 `index`；装配是两段式——`index` 模块体只登记 `onGameActionsInit` 回调，`initGameActions()` 在 `createLocalMatch` / `checks/harness.ts` / 自对弈入口运行时执行，见 [2026-12-09-index-wiring.md](../log/2026-12-09-index-wiring.md) §13 |
| `turn-manager.ts` | 回合阶段、弃牌、行动单元与响应队列推进 |
| `game-state.ts` | 状态工具、距离、客户端视图（`toClientView`）与胜负判定 |
| `generals.ts` / `general-meta.ts` / `general-playbook.ts` | 武将定义、定位与角色标签、技能专用决策手册 |
| `cards.ts` / `deck.ts` / `card-utils.ts` / `deck-meta.ts` | 牌堆构造、摸牌、牌面工具与牌池统计 |
| `rng.ts` | 可复现的随机数与种子 |
| `local-match.ts` | 统率三军建局、选将/部署入口 |
| `local-dispatch.ts` | 单机对局调度：人类操作、AI 推进节奏、日志记录 |
| `local-ai.ts` | 规则 AI 主入口 `aiAct`（推进顺序、无懈窗口、响应与弃牌）。出牌阶段拆到 `local-ai-play.ts`（`aiPlayOne`）、`local-ai-play-candidates.ts`（候选）、`local-ai-play-tail.ts`（收尾）；选将评分在 `ai-draft.ts`，手牌保留价值在 `ai-keep-context.ts`，前瞻推演在 `ai-sim.ts` |
| `match-log.ts` / `review.ts` | 对局日志、决策快照与复盘 ID |
| `position-roles.ts` / `position-score.ts` | 位置职责与部署评分（能力向量 = 定位基础值 + 体力 + 技能关键词 + `GENERAL_TRAIT_ADJUST` 武将级修正表）；出杀次数限制只对「当前回合角色自己的出牌阶段」生效 |
| `general-archetypes.ts` | 武将流派（乱斗池全覆盖，8 大类 / 29 子流派 + 一人多值的副标签）：引擎、AI 与界面共用的分类口径 |
| `ai-teach.ts` / `teach-store.ts` | 教学提示与对局内教学状态（AI 讲解「这一步为什么这么打」） |
| `general-tags.ts` / `tag-score.ts` / `general-metrics.ts` | 武将标签源（`generals-tags.xlsx` 生成物）、标签评分与对局指标汇总 |

规则 AI 的分层模块：

- `ai-policy.ts`：出牌基础分与动态修正分
- `ai-sim.ts`：前瞻推演（采样世界、对手响应节点、ISMCTS 根搜索）。推演要对真实 AI 做「假装打一步」，所以 `isEnemy` / `pickDodge` / `aiAct` / `aiRespond` / `aiPlayOne` / 引擎响应入口以及 trace 快照与推演计数器，全部由 `local-ai` 用 `initAiMcts()` 注入，模块不反向持有 `local-ai` 的模块级可变状态
- `ai-draft.ts`：选将评分（`draftScore` / `predictRivalPick` / `coreScoreOf` / `decidePickYield` / `aiDraft`）
- `ai-keep-context.ts`：手牌保留价值（`KeepContext` / `buildKeepContext` / `keepValue` 及其上下文修正）
- `ai-memory.ts`：只基于公开信息的对手手牌推断（`hand-tendency.ts` 提供出牌倾向）
- `ai-forecast.ts`：对手能打出什么、伤害与桃/闪概率预测
- `ai-strategy.ts` / `ai-taunt.ts` / `ai-synergy.ts`：集火目标、威胁度、技能与牌的配合
- `ai-audit.ts` / `ai-variant.ts`：决策审计（特征词表、决策记录）与规则补丁/实验层

AI 只读取公开信息与自己的手牌，不读取对手暗牌。

## 四、玩法模式（client/src/modes）

- **FightTheLandlord**：`landlord-match.ts` 建局与落座，`landlord-draft.ts` 三方选将，`landlord-turn.ts` 地主专技与回合差异
- **HappyPair**：`pair-match.ts` 四方落座，`pair-draft.ts` 四池选将与固定座次（1/4 冷、2/3 暖）
- **FourVFour**（4v4）：`four-formations.ts` 阵型、`four-draft.ts` 禁选布阵与 AI 代选、`four-match.ts` 建局落座、`four-start.ts` 开局置换、`four-turn.ts` 座次推进；规则说明见 `docs/design/mode-four-v-four.md`
- **Roguelike**（肉鸽）：`roguelike-run.ts` 爬塔进度与战利品、`roguelike-battle.ts` 战斗接入（战斗结算拆在 `roguelike-battle-settle.ts`，战役表在 `roguelike-campaigns.ts`）、其余文件负责事件/敌人/遗物与存档；规则说明见 `docs/design/mode-roguelike-spire.md`，自对弈入口 `checks/engine/_selfplay-roguelike.ts`
- **TowerDefense**（塔防）：`td-turn.ts` 接管座次与回合、波次与商店经济、战斗接入 `roguelike-battle`；规则说明见 `docs/design/mode-roguelike-tower-defense.md`，自对弈入口 `scripts/batch-tower-defense.mjs` → `checks/modes/TowerDefense/_selfplay-td.ts`

自对弈入口按模式放在 `client/checks/modes/<模式>/`，模式目录下的 `selfplay-*.ts` 只提供纯函数驱动，不再内嵌命令行入口。

## 五、界面与状态

- `pages/LobbyPage.tsx`：选择模式、武将池、牌堆、阵营与随机种子后开本地对局
- `pages/GeneralPickPage.tsx`：统率三军选将与部署；`pages/FourDraftPage.tsx`：4v4 禁选与布阵
- `modes/ModePickPage.tsx`：斗地主 / 欢乐成双共用的选将页；`modes/*/LandlordPickPage.tsx`、`PairPickPage.tsx` 只保留席位配置与派发映射
- `pages/GamePage.tsx`：主对局界面（含 AI 出牌节奏切换、日志与复盘入口）。**派生值一律走 `pages/game/selectors.ts`**
  （手牌排序、手牌压缩度量、弃牌缺口、可选张数上限），别在组件体里再写一份 IIFE；
  自成一体、带自己状态的浮层放 `pages/game/panels/`（如 `arrange-panel.tsx` 的观星/罪论排列），
  由页面只传上下文与回调。判断标准：一段 UI 的 state 只被它自己读写 → 就该是独立组件。
- `pages/game/`：牌桌的零件层——`display-parts.tsx`（武将面板、牌面、日志高亮）、`skill-buttons.ts`（可点技能）、
  `selectors.ts`（纯派生值）、`panels/`（浮层）、`use-*.ts`（动效/语音等副作用）、`dock/`（操作坞）
- `pages/game/dock/`：**操作坞的响应块注册表**。一个 `ResponseType` 对应一个块文件
  （`respond/respond-skill-tianxiang-choose.tsx` 这类），每块自己判「当前是否适用」，不适用返回 `null`；
  页面只写一次 `<ActionDock ctx={dockCtx} />`，顺序由 `respond/index.ts` 的 `RESPOND_BLOCKS` 决定。
  约定：块**只读** `DockCtx`（一屏的只读快照 + 回调），写操作走 `handle*` / `set*`；
  兜底块（出牌/放弃）不维护手写排除清单，改为查 `handled-types.ts` 的 `HANDLED_RESPONSE_TYPES`——
  **新增块时只补一行**，漏补会被 `checks/repo/_dock-registry-check.ts` 抓住。
- `pages/HotseatGamePage.tsx`：本地对战；`pages/HotseatSplit.tsx` 把窗口分成两块分屏（跨两块屏时按屏幕边缘压到物理接缝，可拖动中间手柄微调，偏移存在 `localStorage`），两块分屏共用一份 store，选牌归属方记在 `selectionOwner` 上
- `store/gameStore.ts`：对局状态、选牌/选目标、错误提示等

页面通过 `actions.ts` 派发操作，所有调用直接进入浏览器内引擎，不经过网络。

## 六、自检、复盘与审计

```bash
npm run check               # 全量检查（engine / modes / repo 清单）
npm run selfplay:bug        # 轻量自对弈：关搜索跑批量种子，找崩溃/卡死/拒绝动作
npm run selfplay:review     # 自对弈复盘：全搜索跑少量种子，出失误分类与样本
npm run check:selfplay:fast # 统率三军快速自对弈
npm run check:selfplay      # 统率三军自对弈
npm run check:selfplay-pair # 欢乐成双自对弈
npm run check:selfplay-ddz  # 斗地主自对弈（地主/农民分开统计）
npm run selfplay:pair:calib # 欢乐成双武将标签校准自对弈
npm run selfplay:roguelike  # 爬塔批量自对弈
npm run check:regression    # 固定种子回归，对比 scripts/baselines/selfplay.json
npm run check:audit         # 决策审计
npm run tags:gen            # 由 generals-tags.xlsx 生成 general-tags.ts
npm run report:position     # 位置评分报表
npm run review              # 复盘本机导出的对局日志
npm run audit               # 规则审计流水线
```

两条批量入口在仓库根目录也可直接调用（转发到 `client`），触发词与只读约束见根目录 `AGENTS.md`；
产物写在 `client/.batch/`，默认 `--from` 分别为 2000 与 3000。

自对弈的三层验证（固定种子回归、分模式胜率、失误分类）见 `docs/design/test-selfplay.md`。

### 体积与性能预算

```bash
npm run build:standalone   # 先产出 dist 与根目录单文件
npm run budget             # 产物体积：JS/CSS gzip、武将原画、单文件
npm run budget:perf        # 20 局自对弈墙钟耗时
npm run bench:budget       # 四条搜索路径的单次决策 p50 / p95 / max
```

阈值写在 `client/scripts/check-budget.mjs`：JS gzip 520KB、CSS gzip 40KB、武将原画 40MB、单文件 34MB；性能默认 20 局 20s（当前约 3.7s，`--fast` 关闭宏动作 PIMC/响应深搜，只量规则计算）。常规决策搜索约 200ms/步，关键节点 2–5s，单局全 AI 对局约十余秒至数十秒，不计入性能基线。超出预算需要显式调整并说明理由，避免离线包悄悄膨胀或 AI 决策变慢。

`.github/workflows/ci.yml` 在每次 push / PR 时依次执行 `npm run check`、`npm run check:selfplay:fast`、
`npm run check:regression`、同种子重放指纹（`_audit.ts --fingerprint --games 6`）、`npm run budget:perf`、
构建与 `npm run budget`；本地可一次跑完前四项：

```bash
npm run check:ci
```

检查脚本统一放在 `client/checks/`（`engine/` 与 `modes/` 分目录），断言与退出码交由 `checks/harness.ts` 的 `check` / `assert` / `finishChecks`，由 `scripts/run-engine-checks.mjs` 执行；改动规则后应先跑通再提交。

对局日志保存在浏览器 localStorage（大厅可导出），包含每一步操作、决策快照、候选动作与得分，`review` / `audit` 脚本据此做离线分析。`client/scripts/audit/` 只剩统计筛选（`screen`）、成对成座位 A/B（`ab`）与知识库三件套；原先「反事实重放 → 本地 Ollama 出假设 → 生成补丁」的 `review` / `apply` 已在 2026-12-09 删除（口径见 `docs/log/2026-12-08-git-history-audit.md` §5.2），假设生成改由 `selfplay:review` 的确定性失误分类承担。

## 七、约定

- 新规则一律走「引擎校验 + 规则 AI 评分」两条路径，避免只改界面不改进引擎
- 修改技能时同步更新对应的 `_checks` 用例（清单登记在 `client/checks-manifest.json`，不要再改 `package.json` 里的 check 长命令）
- 新增武将时在 `general-archetypes.ts` 对应流派下补一行（`checks/engine/_archetypes-check.ts` 会核对人数、id、副标签合法性（含「有子流派的大类不许只写裸大类」）与主分类指纹；副标签写法见文件头注释，口径变更需同步 `EXPECTED` / `EXPECTED_EXTRA` / `PRIMARY_FINGERPRINT`。技能形态与标签口径不符的个例走 `position-score.ts` 的 `GENERAL_TRAIT_ADJUST`（武将级能力向量）；武将评分 `scoreGeneral` 以 `generals-tags.xlsx` 的统率三军六位置最高位置分为准（`tagGeneralScore`），表内暂无标签的武将才回退 `local-ai.ts` 的 `SKILL_SCORE` 加权启发式（未登记的技能一律按 6 分算），改完重跑 `npm run report:strength`）
- 新武将 / 分类改判时，`general-archetypes.ts` 的主分类与 `general-meta.ts` 的 `GENERAL_ROLES` 要同步（两处口径不该分叉）。`position-roles.ts` 的 `POSITION_ROLE_BY_ID` 是**覆盖表**：布阵职责默认由 `GENERAL_ROLES` 主定位经 `LEGACY_ROLE_MAP` 派生，只有「坐位职责确实偏离派生」或「`GENERAL_ROLES` 缺主定位」时才加条目，并在行尾注明主定位 / 派生值 / 此处取值。
- 新增「视为使用【无懈可击】」的替代响应，接入 `card-utils.ts` 的 `canRespondNegate` + `respond-batch.ts` 的 `handleNegateRespondImpl`，否则无懈窗口不会为它留着（穷途是现成范式）。
- 不引入后端或联网依赖；单机可离线运行是 1.0 的硬性目标

---

## 相关文档

- 智能体操作手册（权威源速查、常见改动剧本、检查地图与失败对照）：[arch-ai-operations.md](arch-ai-operations.md)
- 技能挂载点（五种挂法、锚点与 `order`、锚点总表）：[arch-trigger-model.md](arch-trigger-model.md)
- 验证命令与自对弈口径：[test-selfplay.md](test-selfplay.md)
- 模式实现：[mode-roguelike-spire.md](mode-roguelike-spire.md)（爬塔）、[mode-four-v-four.md](mode-four-v-four.md)（4v4）、[mode-pick-extras.md](mode-pick-extras.md)（选将附加规则：奇技 / 点将）
- 模式设计稿：[mode-roguelike-tower-defense.md](mode-roguelike-tower-defense.md)（塔防）
- 位置评分链路：[data-position-score.md](data-position-score.md) → [data-general-calibration.md](data-general-calibration.md)
