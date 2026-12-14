# 塔防界面视觉改造：矢量图标 + 暖墨描金 + 页面信息密度

## 起因

塔防页此前只有 AI 生成的背景大图与 5 张插画，其余全靠默认 `slate-800/900` 冷灰变量撑版式，
和暖色古战场背景互相打架；地图页只有两张分支卡片、下面是整屏空白；战场页卡面是纯色块。
结论是"简陋"的主因不在缺素材，而在配色体系与页面骨架，所以两条一起改。

## 图标素材

- 来源：**game-icons.net**，许可 **CC BY 3.0**，作者 Lorc / Delapouite / Skoll。
- 落盘：`client/public/td/icons/`，共 15 个 SVG，统一染成金色 `#e6c483`。
- 处理：删掉作者模板自带的背景块 `<path d="M0 0h512v512H0z"/>`，去掉 `fill="#fff"` / `fill="#000"`，
  在根 `<svg>` 注入 `fill`，以 UTF-8 无 BOM 保存。
- 取图路径：`raw.githubusercontent.com` 直连会被重置，`WebClient` 走 SSL 会失败；
  可用的是 GitHub Contents API（返回 base64 `content`）再本地解码。

| 文件 | 用途 |
|---|---|
| `keep` / `gate` / `rampart` / `hillfort` / `ruin` | 帅旗层 / 下层 / 中层 / 上层 / 失败 |
| `camp` / `chest` / `shop` / `campfire` | 分支预览里的四类站点 |
| `coin` / `scroll` / `trophy` / `target` / `swords` | 金币 / 卡池 / 通关 / 难度 / 轮次 |
| `banner` | 已下载，暂未引用 |

署名要求：分发时需保留 "Icons made by Lorc, Delapouite, Skoll — game-icons.net (CC BY 3.0)"。

## 视觉体系

`TowerDefensePage.css` 全量重写，页内定义局部变量，不再依赖 `tokens.css` 的冷灰阶：

- 底色：`--td-paper` / `--td-paper-2`（宣纸卡面）、`--td-ink*`（墨色阶）、`--td-gold*`（描金三档）、
  `--td-vermilion`（朱红，帅旗与失败态）。
- 背景：radial 金雾 + 三层线性暗罩 + `/td/td-bg.jpg`；`::before` 叠 3px 周期横纹模拟绢面。
- 面板：暗金渐变 + 内高光 + 双层阴影，`::before/::after` 做对角角花。
- 楼层分色：上层青灰 `#56707a`、中层褐 `#8a6a3e`、下层绿 `#4f6b52`、帅旗朱红，用左侧竖条区分。
- 卡面：宣纸浅底 + 墨字，`::before` 是卡种色条（武将绿 / 术法蓝 / 战法金 / 技能紫 / 装备赭 / 顺手靛），
  费用做成右上角铜钱圆章。
- 按钮：深墨金边 + 内高光，hover 发光、active 缩放、disabled 灰化；主按钮赤金实心。

## 页面结构改动

- **地图页**：顶栏改"图标 + 标签 + 数值"；新增 10 环进度条（`done` / `now` / `lost` / `todo` 四态，
  当前环放大发光）；分支与站点收进左栏，右栏新增「本局战况」——难度、本环类型、清空奖励、
  环内层数、帅旗耐久条（≤3 时给提示）、卡池缩略图（武将有立绘，非武将按卡种色块 + 首字）。
- **站点**：原本横排小卡改竖向"行军路线"，每站一条横卡：序号圆章 + 插画 + 标题 + 一句说明
  （`STATION_DESC`），已过的站淡化、当前站描金。
- **战场页**：楼层指标 `S/C` 改成「敌 ★n · 牵制 n」并在 `title` 里写明压制规则；空层给占位文案；
  手牌加卡种小标（`CARD_KIND_LABEL`）与效果文字，非武将卡不再是大片空纸；卡片改为顶部对齐，
  高度随内容。
- **结果页**：`h2` 改朱印（内描边 + 轻微旋转），通关转绿印。

## 截图链路

内置浏览器 `viewport=0x0`，`screenshot()` 取不到画面，所以另起 **Edge headless + CDP**：

1. `msedge.exe --headless=new --disable-gpu --hide-scrollbars --remote-debugging-port=9223 --user-data-dir=<tmp> about:blank`
2. Node 原生 `WebSocket` 连 `http://127.0.0.1:9223/json/list` 拿 `webSocketDebuggerUrl`
3. `Emulation.setDeviceMetricsOverride(1500x1000, dsf 1)` → `Page.navigate` → 轮询选择器 → `Runtime.evaluate` 点按钮 → `Page.captureScreenshot`

脚本在 `client/.batch/ui/shot.mjs`（`.batch` 已忽略），参数 `port out url [battle]`，
`battle` 会自己把分支、站点、商店走完并进环，用来验收战场页。

## 验证

- `npm run check -- TowerDefense`：11 片全过，122.1 秒。
- `npx vite build`：通过，42.0 秒。
- `npm run build`（`tsc -b && vite build`）当前被 3 处**既有**类型错误挡住，与本次改动无关：
  `_checks-shan18.ts` 的 `BasicCardName.SLASH`、`_probe-play.ts` 的 `withPrior`、
  `_probe-stuck.ts` 的 `generalInfo.skills`。这三处需单独一轮清理。
- 人眼验收截图：`client/.batch/ui/battle6.png`（地图页）、`field4.png`（战场页）。

## 12-12 修正：帅旗层移到最上方

反馈是"帅旗应当位于最上方（上层的上方）"。原来战场页的 DOM 顺序是 `upper / middle / lower / flag`，
帅旗画在最底，读起来像"底线"而不是"最终防线"。

改法：新增 `FLOOR_VIEW_ORDER = ['flag', 'upper', 'middle', 'lower']`，只改渲染顺序；
`TdFloor`、`TD_FLOORS`、`TD_DEPLOY_FLOORS` 与行军判定（自下往上推）全部不动，
部署按钮仍按下 / 中 / 上排列，符合"先守下层的布防直觉"。
开局页说明文字同步改成"四层战场自上而下为帅旗 / 上 / 中 / 下"。

验证：`npm run check -- TowerDefense` 11 片通过（121.4 秒），`npx vite build` 通过（22.6 秒），
截图 `client/.batch/ui/field5.png`。

## 剩余项

- 地图页在 1500×1000 下仍有中段留白（站点只有两三条时内容天然少）；若要继续填，
  候选是把 10 环横条改成竖版路线图，与站点合成一张地图。
- 站点大头图仍是旧 PNG、小图标是 SVG，两套并存；如观感不统一，可把站点头图也换 SVG。
- `banner.svg` 未引用，删除或挪去"军令 / 战旗"位置待定。
