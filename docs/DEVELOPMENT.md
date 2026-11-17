# 三国杀单机版 — 开发文档

> 最后更新：2026-11-07 ｜ 对应版本 1.0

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
│       ├── modes/            斗地主（FightTheLandlord）、欢乐成双（HappyPair）
│       ├── pages/            大厅、选将、对战、本地对战、结算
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
| `game-actions/` | 使用牌/技能、响应链、判定、伤害与濒死结算。`index.ts` 是主流程；`damage.ts` 收 `dealDamage` 与伤害类钩子；`base.ts` 是公共底座（失去牌/回复体力等结算 + 牌查找、区域判定、势力座次等通用工具）；`responses/` 存放**全部**响应表，按武将流派分文件（特殊/辅助/牌差/菜刀/直伤/控制/防御），`shared.ts` 放跨流派共用的辅助。响应表要调用 `index.ts` 的结算函数，所以 `responses/* → ../index` 有一条回指；表内容只在函数体里用到这些函数，模块顶层不得读 `index` 的 `const` |
| `turn-manager.ts` | 回合阶段、弃牌、行动单元与响应队列推进 |
| `game-state.ts` | 状态工具、距离、客户端视图（`toClientView`）与胜负判定 |
| `generals.ts` / `general-meta.ts` / `general-playbook.ts` | 武将定义、定位与角色标签、技能专用决策手册 |
| `cards.ts` / `deck.ts` / `card-utils.ts` / `deck-meta.ts` | 牌堆构造、摸牌、牌面工具与牌池统计 |
| `rng.ts` | 可复现的随机数与种子 |
| `local-match.ts` | 统率三军建局、选将/部署入口 |
| `local-dispatch.ts` | 单机对局调度：人类操作、AI 推进节奏、日志记录 |
| `local-ai.ts` | 规则 AI 主入口（出牌、响应、选将、弃牌、技能选择） |
| `match-log.ts` / `review.ts` | 对局日志、决策快照与复盘 ID |
| `position-roles.ts` / `position-score.ts` | 位置职责与部署评分 |
| `general-archetypes.ts` | 武将流派（乱斗版 248 名，8 大类 / 23 子流派）：引擎、AI 与界面共用的分类口径 |

规则 AI 的分层模块：

- `ai-policy.ts`：出牌基础分与动态修正分
- `ai-memory.ts`：只基于公开信息的对手手牌推断（`hand-tendency.ts` 提供出牌倾向）
- `ai-forecast.ts`：对手能打出什么、伤害与桃/闪概率预测
- `ai-strategy.ts` / `ai-taunt.ts` / `ai-synergy.ts`：集火目标、威胁度、技能与牌的配合
- `ai-audit.ts` / `ai-variant.ts`：决策审计（特征词表、决策记录）与规则补丁/实验层

AI 只读取公开信息与自己的手牌，不读取对手暗牌。

## 四、玩法模式（client/src/modes）

- **FightTheLandlord**：`landlord-match.ts` 建局与落座，`landlord-draft.ts` 三方选将，`landlord-turn.ts` 地主专技与回合差异
- **HappyPair**：`pair-match.ts` 四方落座，`pair-draft.ts` 四池选将与固定座次（1/4 冷、2/3 暖）

自对弈入口按模式放在 `client/checks/modes/<模式>/`，模式目录下的 `selfplay-*.ts` 只提供纯函数驱动，不再内嵌命令行入口。

## 五、界面与状态

- `pages/LobbyPage.tsx`：选择模式、武将池、牌堆、阵营与随机种子后开本地对局
- `pages/GeneralPickPage.tsx`：统率三军选将与部署
- `modes/ModePickPage.tsx`：斗地主 / 欢乐成双共用的选将页；`modes/*/LandlordPickPage.tsx`、`PairPickPage.tsx` 只保留席位配置与派发映射
- `pages/GamePage.tsx`：主对局界面（含 AI 出牌节奏切换、日志与复盘入口）
- `pages/HotseatGamePage.tsx`：同屏两方轮流操作的本地对战
- `store/gameStore.ts`：对局状态、选牌/选目标、错误提示等

页面通过 `actions.ts` 派发操作，所有调用直接进入浏览器内引擎，不经过网络。

## 六、自检、复盘与审计

```bash
npm run check               # 统率三军 + 斗地主 + 欢乐成双 + 复盘/位置检查
npm run check:selfplay      # 统率三军自对弈
npm run check:selfplay-pair # 欢乐成双自对弈
npm run check:selfplay-ddz  # 斗地主自对弈（地主/农民分开统计）
npm run check:regression    # 固定种子回归，对比 scripts/baselines/selfplay.json
npm run check:audit         # 决策审计
npm run report:position     # 位置评分报表
npm run review              # 复盘本机导出的对局日志
npm run audit               # 规则审计流水线
```

自对弈的三层验证（固定种子回归、分模式胜率、失误分类）见 `docs/selfplay-validation.md`。

### 体积与性能预算

```bash
npm run build:standalone   # 先产出 dist 与根目录单文件
npm run budget             # 产物体积：JS/CSS gzip、武将原画、单文件
npm run budget:perf        # 20 局自对弈墙钟耗时
```

阈值写在 `client/scripts/check-budget.mjs`：JS gzip 520KB、CSS gzip 40KB、武将原画 40MB、单文件 34MB；性能默认 20 局 20s（当前约 3.7s，`--fast` 关闭宏动作 PIMC/响应深搜，只量规则计算）。常规决策搜索约 200ms/步，关键节点 2–5s，单局全 AI 对局约十余秒至数十秒，不计入性能基线。超出预算需要显式调整并说明理由，避免离线包悄悄膨胀或 AI 决策变慢。

`.github/workflows/ci.yml` 在每次 push / PR 时依次执行 `npm run check`、`npm run budget:perf`、构建与 `npm run budget`；本地可一次跑完同一套：

```bash
npm run check:ci
```

检查脚本统一放在 `client/checks/`（`engine/` 与 `modes/` 分目录），断言与退出码交由 `checks/harness.ts` 的 `check` / `assert` / `finishChecks`，由 `scripts/run-engine-checks.mjs` 执行；改动规则后应先跑通再提交。

对局日志保存在浏览器 localStorage（大厅可导出），包含每一步操作、决策快照、候选动作与得分，`review` / `audit` 脚本据此做离线分析。`client/scripts/audit/` 下的模型复盘脚本可选装 Ollama，只用于离线调参，不参与游戏运行。

## 七、约定

- 新规则一律走「引擎校验 + 规则 AI 评分」两条路径，避免只改界面不改进引擎
- 修改技能时同步更新对应的 `_checks` 用例与 `docs/skill-implementation-plan.md`
- 新增武将时在 `general-archetypes.ts` 对应流派下补一行（`checks/engine/_archetypes-check.ts` 会核对人数与 id）
- 不引入后端或联网依赖；单机可离线运行是 1.0 的硬性目标
