# 塔防界面素材接入 + 大厅难度弹窗（2026-12-08）

两项都是表现层：不改规则、不改数值。素材与常量已入库，界面照旧由 `TowerDefensePage` 单文件驱动。

## 1. 素材清单（`client/public/td/`）

用 image_gen（seedream 5.5）生成，风格与 `public/generals/` 的写实厚涂立绘对齐：暗调、低饱和、暖金边缘，
无文字。原图 1536 方图与 2047×1152 背景图已缩到落地尺寸并删除原图，仓库只留压缩版。

| 文件 | 尺寸 | 用途 |
| --- | --- | --- |
| `td-bg.jpg` | 1600×900 / 128 KB | 塔防页整页背景（战场城防夜景），压 84%–93% 黑罩后当底 |
| `td-flag-sm.png` | 256×256 / 60 KB | 帅旗：顶栏、帅旗层、结果页、开局页、世界地图信息条 |
| `td-chest-sm.png` | 256×256 / 76 KB | 宝箱站点 |
| `td-camp-sm.png` | 256×256 / 71 KB | 营地站点 |
| `td-shop-sm.png` | 256×256 / 101 KB | 商店站点 |
| `td-event-sm.png` | 256×256 / 63 KB | 事件站点 |

武将立绘不新做：单位头像 / 手牌卡面 / 开局三选一都直接取 `GENERAL_IMAGE[generalId]`（`src/data/generalImages.ts`），
没有立绘的武将退回首字圆形底。

## 2. 接入点

- **整页背景**：`.td-page` 用 `linear-gradient(暗罩) + url('/td/td-bg.jpg') center top / cover no-repeat fixed`；
  顶栏、楼层、卡牌、站点容器全部改半透明底（`rgba(...)`），保证暗背景上仍有文字对比度。
- **战场楼层**：帅旗层加旗标并单独压色（`.td-floor-flag`），其余三层保持中性底。
- **单位**：`td-unit` 从纯文字胶囊改成"26px 圆形头像 + 文字"，我方绿底、敌方红底不变。
- **手牌**：武将卡顶部是 150×84 立绘；六种卡各给一道顶边色（武将 / 术法 / 战法 / 技能 / 装备 / 额外手牌），
  用色带替代纯文字分类。
- **地图**：分支按钮里的两站预览改成"28px 小图 + 标签"；当前站点的站点卡片头部是 44px 站点图。
- **结果页**：通关 / 帅旗失守都带旗标，边框绿 / 红区分。

## 3. 大厅「进入塔防模式」难度弹窗

- 点击不再直接跳转：先开 `lobby-modal`，选难度 0–5（六个按钮，选中描金）、可填种子（留空随机），
  「开始第 1 环」先 `startTdSession(seed, difficulty)` 再 `navigate('/tower-defense')`，直接进开局三选一。
- 难度名与累积说明不再在两处各写一份：`TD_DIFFICULTY_LABEL` / `TD_DIFFICULTY_STACK` 收进
  `td-tables.ts`，塔防开局页与大厅弹窗共用；口径仍由 `tdDifficultyModifiers` 兜底。
- 直接打开 `/tower-defense` 时，页面内的开局页（种子 + 难度下拉）仍是兜底入口。
- 遮罩点一下即关闭；弹窗样式在 `LobbyPage.css` 末尾，沿用大厅的 surface / 墨线变量，不引入深色主题。

## 4. 验证

- `npx tsc --noEmit` 无错；`npm run build` 通过（24.8 秒，CSS 128.6 KB / JS 3.11 MB）。
- `npm run check -- TowerDefense` 11 片全过（160.8 秒）。
- 素材路径与页面引用逐一对过（`STATION_ART` 四个 key 覆盖 event / camp / chest / shop，旗标五处引用同一文件）。

## 5. 仍未完成

- 界面手工验收（交接文档 §2.4）：这次新增的背景、头像、站点图、卡面立绘与大厅弹窗要一起人眼过；
  重点看暗背景上的对比度、150px 卡宽下立绘是否压字、弹窗在窄屏（≤ 720px）是否仍能滚。
