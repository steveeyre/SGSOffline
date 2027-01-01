---
created: 2026-1220-1812-17
modified: 2027-0101-1203-31
---
# 三国杀单机版
**版本 1.0.0** ｜ 纯前端单机对战 ｜ 无需注册、无需联网

复刻三国杀「统率三军」3v3、欢乐成双 2v2、斗地主、王者之战 4v4、肉鸽爬塔、塔防六个单机玩法。对局由基于规则算法的电脑接管对方阵营，全部逻辑在浏览器内运行；也可以在同一台电脑上分屏本地对战（统率三军 / 欢乐成双 / 斗地主 / 王者之战均支持）。

> 参与开发或让智能体接手：先读 [AGENTS.md](AGENTS.md) 与 [docs/design/arch-ai-operations.md](docs/design/arch-ai-operations.md)；用 `npm run where -- <武将/技能/关键词>` 快速定位定义、实现、断言与手册。

---

## 版本与发布
版本号遵循 [语义化版本 2.0.0](https://semver.org/lang/zh-CN/)（`MAJOR.MINOR.PATCH`），当前为 **1.0.0**。每次提交都按改动类型递增版本并更新 [CHANGELOG.md](./CHANGELOG.md)：不兼容改动升 MAJOR，新增功能升 MINOR，修复与打磨升 PATCH；版本口径与命令见 [docs/design/arch-versioning.md](docs/design/arch-versioning.md)。1.0 之前的开发记录已归档至 [docs/archive/](docs/archive/README.md)。

## 游戏模式
| 模式 | 阵营 | 说明 |
|------|------|------|
| **统率三军** | 冷 vs 暖 | 双方各 3 名武将（主帅 + 2 前锋），击败对方主帅获胜；保留大回合与行动单元机制 |
| **斗地主** | 地主 vs 农民 | 地主 1 将（暖方主帅）对两名农民（冷方前锋，共用一个玩家）；地主拥有飞扬、跋扈，全场拥有强易 |
| **欢乐成双** | 冷 vs 暖 | 4 名武将，1、4 号位属冷方，2、3 号位属暖方；玩家与 AI 各控制两个座位（本地对战时双方各控一侧）；1 号位先手但初始手牌少 1 张 |
| **王者之战** | 冷 vs 暖 | 4v4：每方 1 主公 + 3 忠臣，同势力手牌明牌；禁选布阵后开局，任意一方主公阵亡即败，细节见 `docs/design/mode-four-v-four.md` |
| **肉鸽** | 玩家 vs 电脑 | 单机爬塔：逐层选战、战利品与战法构建，细节见 `docs/design/mode-roguelike-spire.md` |
| **塔防** | 玩家 vs 电脑 | 爬塔的变体：按波次表守环、靠星级与牵制值预估防线，卡池与帅旗耐久跨环继承，细节见 `docs/design/mode-roguelike-tower-defense.md` |

### 对局配置
- **武将池**：乱斗版（全池，随 `BRAWL_POOL_IDS` 变化）、平衡扩展版、平衡版、2013 版；各池规模以 `docs/reports/` 下的快照为准，不在文档里写死
- **牌堆**：所有竞技模式统一使用「标准 + 军争」160 张常驻牌堆；开启「牌堆优化」后追加 5 张宝物、5 张【毒】与 2 张 EX 锦囊（【调虎离山】【以逸待劳】），共 172 张；肉鸽模式使用自己的牌堆
- **高级设置**：奇技模式（斗地主 / 欢乐成双）、开局技能限次、牌堆优化与静音
- **随机种子**：留空则随机；结算页会给出本局种子，填入即可复现同一局
- **本地对战**：统率三军、斗地主、欢乐成双、王者之战均可选择「本地对战」，两名玩家在同一设备上分屏操作；斗地主为地主 vs 农民，欢乐成双为暖方（2、3 号位）vs 冷方（1、4 号位），王者之战为冷方 vs 暖方
- **对局日志**：大厅右上角可导出本机保存的对局日志（含每一步的操作、决策快照与候选动作得分）

## 规则实现
- 规则引擎完全运行在浏览器内，没有后端依赖：选将、部署、行动单元、响应链与濒死结算都在前端完成
- 160 / 172 张牌堆、装备、延时锦囊、EX 锦囊、判定、拼点、觉醒/限定技、用牌拦截钩子（会盟、佐定、伏枭等）等
- 响应队列统一处理「使用杀 → 出闪 → 鬼才 → 天香 → 濒死求桃」等链式交互
- 武将技能文本以 `client/src/engine/generals.ts` 为权威，`npm run check` 会校验文本、变体 id 与 `context` 键的读写是否配对
- 规则 AI 分四层：出牌评分（ai-policy）、公开信息记忆（ai-memory）、结果预测（ai-forecast）、集火与意图分析（ai-strategy），只使用公开信息，不读取对手暗牌
- 武将位置评分与标签见 `docs/general-tags/generals-tags.xlsx`，观测口径与校准流程见 [docs/design/data-general-calibration.md](docs/design/data-general-calibration.md)

## 快速开始
### 方式一：构建离线单文件
离线包属于构建产物，不纳入版本控制，需要本地生成：

```bash
npm install
npm run build:standalone
```

构建完成后双击仓库根目录的 `SGSOffline.html` 即可开玩。武将原画已内嵌，不需要联网，也不需要启动服务。

> 离线包不包含背景音乐。需要 BGM 时，把 `bgm.flac` 放到生成的 html 同目录即可。

### 方式二：从源码运行
环境要求：Node.js >= 18，npm >= 9。

```bash
npm install
npm run dev:client      # http://localhost:5173/
```

Windows 下也可以直接双击仓库根目录的 `SGSOffline.html`：不装依赖、不起服务、不打开终端窗口，也不会启动任何本地模型服务。该文件是构建产物，不入库，需要时用 `npm run build:standalone` 重新生成。

## 构建
```bash
npm run build             # 构建 shared / client
npm run build:standalone  # 生成根目录的离线单文件 SGSOffline.html
```

根目录的 `SGSOffline.html` 属于构建产物，已加入 `.gitignore`，不会提交到仓库。

## 自检
```bash
npm run typecheck            # 类型检查
npm run where -- <关键词>     # 定位武将/技能的定义、实现、断言与手册
npm run check:plan           # 只打印：按改动文件规划受影响检查
npm run check                # 引擎规则、技能分片、仓库文档/资源契约（含版本一致性）
npm run version:check        # 版本号一致性检查
npm run check:selfplay:fast  # 20 局快速自对弈（搜索关闭）
npm run check:regression     # 6 个固定局面回归（完整搜索，约 10 分钟，逐局面打印耗时）
```

引擎检查覆盖技能结算、响应队列、濒死救援、胜负判定、武将文本与变体 id 契约等关键路径；改动规则后应先跑通再提交。完整命令清单与模块职责见 [docs/design/arch-overview.md](docs/design/arch-overview.md)。

### 批量自对弈（找 bug / 找错手）
```bash
npm run selfplay:bug -- --from=2000 --count=200      # 搜索关闭，重吞吐，专门找卡死/崩溃/拒绝动作
npm run selfplay:review -- --from=3000 --count=4     # 完整搜索，重质量，出失误分类与逐决策轨迹
npm run selfplay:pair:calib                           # 欢乐成双均衡轮转，校准武将标签（不改表）
npm run selfplay:roguelike -- --from=1000 --count=8   # 爬塔批量：通关率与翻车层
npm run repro -- --seed=<N> --pool=brawl --fast        # 复现单局，--dump 落一份可读快照
```

产物都在 `client/.batch/`（已忽略，不进版本库）：每个批次一个目录，先看 `summary.txt`，需要细节再看单个 `repro-*.json` 或 `traces/`。判定口令是「卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 拒绝动作 0」。

## 项目结构
> 这里只给一眼能看懂的层级；各模块职责、依赖方向与检查分片见 [docs/design/arch-overview.md](docs/design/arch-overview.md)。

```
SGSOffline/
├── client/                    React 前端 + 游戏引擎
│   ├── public/generals/       武将原画（webp，按武将 id 命名）
│   ├── scripts/               引擎自检、批量自对弈、离线打包、审计脚本
│   ├── checks/                检查分片（engine / modes / repo），清单见 checks-manifest.json
│   └── src/
│       ├── engine/            卡牌、武将、回合、AI、本地对局调度
│       ├── modes/             斗地主（FightTheLandlord）、欢乐成双（HappyPair）、
│       │                      王者之战（FourVFour）、肉鸽（Roguelike）、塔防（TowerDefense）
│       ├── pages/             大厅、选将、对战、本地对战、结算、复盘
│       ├── store/             Zustand 状态
│       └── actions.ts         页面操作 → 本地引擎的派发层
├── shared/                    引擎与页面共用的类型定义
├── docs/                      开发文档：design（口径）、archive（历史归档）、handbook（自动生成手册）、reports（快照，不入库）
│   ├── general-tags/          generals-tags.xlsx（手工维护的位置评分数据）
│   ├── ui-assets/             UI 素材与动效调研
│   └── general-voices/        武将语音台词对照
├── SGSOffline.html            离线单文件（构建生成，不纳入版本控制）
└── package.json               npm workspaces 根配置
```

## 资源说明
- **武将原画**：`client/public/generals/`，统一 `<武将 id>.webp`，随仓库提供（张数以目录为准，`npm run check` 会校验命名与映射）
- **牌面插画与界面音效**：`client/public/image/`、`client/public/audio/`（约 470MB）不入库，
  本地保留时牌面显示插画、界面音效使用官方素材；缺失时自动退回纯文字牌面与合成音
- **BGM**：`bgm.flac` 体积较大，未纳入仓库。可自行放置到 `client/public/` 后重新执行 `npm run build:standalone`，或直接放到离线包同目录；
  缺失时回退到 `client/public/audio/system/BGM/front-bgm.ogg`（该素材同样不入库）
- **对局日志**：保存在浏览器 localStorage，可通过大厅的导出按钮下载

## 已知限制
- 对局 AI 全部由规则引擎实现，不接入本地大模型；`client/scripts/audit/` 下的复盘流水线只做统计与成对 A/B，不含模型调用
- `npm run check:regression` 是完整搜索，单局面 0.6–2.7 分钟、六个局面合计约 10 分钟，且整份跑完才给结论——它不是卡住，别按“无输出”就杀掉
- `docs/design/` 下的文档描述当前结构（入口见 [docs/README.md](docs/README.md)），具体计数以 `docs/reports/` 的快照为准

## License
本项目采用 [GNU General Public License v3.0 or later](./LICENSE)。Copyright (c) 2026 steveeyre。

部分规则电脑逻辑移植自 QSanguosha（太阳神三国杀）的 Lua AI 脚本，来源与署名见 [NOTICE](./NOTICE)。

## 声明
本项目使用三国杀的游戏规则与概念，仅用于学习、研究与个人娱乐，不提供任何商业服务。三国杀是游卡桌游的注册商标。
