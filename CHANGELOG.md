# 更新日志

版本号遵循[语义化版本 2.0.0](https://semver.org/lang/zh-CN/)（`MAJOR.MINOR.PATCH`）。每次提交都更新版本号并在此登记；口径见 [docs/design/arch-versioning.md](docs/design/arch-versioning.md)。1.0 之前的开发记录已归档至 [docs/archive/](docs/archive/README.md)。

## [1.0.0] — 2027-01-01

首个正式版本。

### 游戏内容

- 六个单机玩法：统率三军（3v3）、欢乐成双（2v2）、斗地主、王者之战（4v4）、肉鸽爬塔、塔防
- 多规格武将池与牌堆配置；标准 + 军争常驻牌堆，可开启牌堆优化追加宝物、毒与 EX 锦囊
- 本地对战（同一设备分屏操作）、随机种子复现、对局日志导出与离线复盘
- 离线单文件构建（`npm run build:standalone`），全部逻辑在浏览器内运行，无需注册与联网

### 规则与 AI

- 前端规则引擎覆盖卡牌、装备、延时锦囊、判定、拼点、觉醒 / 限定技、响应链与濒死结算
- 武将技能文本以 `client/src/engine/generals.ts` 为唯一权威，条款、断言与文本锁共同校验
- 规则 AI 仅使用公开信息：出牌评分、公开信息记忆、结果预测与集火分析；不读取对手暗牌
- 武将操作手册与定位评分数据：`docs/handbook/`、`docs/general-tags/generals-tags.xlsx`

### 工程

- TypeScript + React 18 + Vite 6 + Zustand，npm workspaces（`client/`、`shared/`）
- 全量检查、快速自对弈、回归对局、性能与体积预算接入 CI
- 版本号统一为 1.0.0，建立语义化版本发布与校验流程
