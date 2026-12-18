# 图像素材说明（来源：QSanguosha2026-11、无名杀）

本目录为 QSanguosha / 无名杀 图像素材的**按需摘录**，不是全量拷贝。
QS 源路径：`C:\softwares\games\QSanguosha2026-11\image`（`noname/` 除外，见 §7）。
运行时 URL：`/image/<子目录>/<文件名>`（Vite public 根目录）。

与现有素材的分工：

- 武将原画仍在 `public/generals/*.webp`，映射见 `src/data/generalImages.ts`，**不要用本目录替换**。
- 牌框仍在 `public/cards/frame-*.svg`（`src/fx/FxLayer.tsx` 使用），本目录只提供牌面插画。
- 本目录用于 UI 图像、牌面插画、特效贴图。

## 1. 构建约束（重要）

`npm run build:standalone` 目前只内联三类 public 资源：`/generals/*`、`/cards/*.svg`、`/fonts/*`
（见 `scripts/build-standalone.mjs`）。**`/image/*` 不会被内联**，单文件 HTML 里引用会 404。

如果要在 UI 中使用本目录素材：

1. 常规 `npm run dev` / `npm run build` 可直接用 `/image/...`；
2. 单文件版需要同步扩展 `scripts/build-standalone.mjs`（按文件逐个转 data URI），
   或把这些素材改放到会被内联的目录；
3. 本目录约 74MB，不要整目录内联进单文件 HTML。

## 2. 目录与用途

| 目录 | 文件数 | 用途 |
|------|--------|------|
| `card/` | 226 | 牌面插画（jpg，约 200x280，无牌框） |
| `system/` | 35（根） | UI 主图：`card-back` 牌背、`card-container`、`border` 弹窗边框、`bubble` 气泡、`handcard`、`photo-back` 头像底、`owner`、`state`、`tip`、`unknown`、`ready`、`pindian` 拼点、`guanxing-box*` 观星、`heroskin-container`、`shencc`、`wait-frame`、`faceturned` 翻面、`no-general-icon`、`about`、`acknowledgement`、`close`、`enabled/disabled`、`dashboard-*` 手牌/装备/头像栏 |
| `system/backdrop/` | 19 | 桌面背景：`default`、势力 `wei/shu/wu/qun/jin/god`、`tableBg1-5`、`background-1..5`、`历秋` |
| `system/button/` | 嵌套 | 按钮与操作区：`platter/confirm`、`discard`、`cancel`、`trust`，`handcard/sort`、`nullification`、`shefu`，`promptbox/*`，`replay/*`，`player_container/change-heroskin` 等 |
| `system/controls/` | 17 | Qt 控件贴图（复选框、单选框、下拉箭头、进度条、Tab 箭头等） |
| `system/cardsuit/` | 9 | 花色图标：`spade/heart/club/diamond`、`no_suit*`、`nos`、`black` |
| `system/log/` | 5 | 战斗日志用的小花色图标 |
| `system/number/` | 10 | 数字 1–9 |
| `system/black/`、`system/red/` | 各 15–16 | 0–14 数字贴图（黑/红两套），用于计数 |
| `system/magatamas/` | 12 | 体力勾玉 `0–5`、背景 `bg1–5`、`shenganning` |
| `system/phase/` | 8 | 阶段指示：`round_start/start/judge/draw/play/discard/finish/mask` |
| `system/roles/` | 43 | 身份图标：`lord/loyalist/rebel/renegade/careerist`，含 `@2x` 与 `mask` |
| `system/death/` | 13 | 阵亡/势力标记：`lord/loyalist/rebel/renegade/marshal/guard`、势力名、`save-me`、`unknown` |
| `system/frame/` | 6 | 状态框：`playing`、`responding`、`sos`、`photoSelected`、`dashboardSelected`、`heroskin-select` |
| `system/emotion/` | 14（根） | 牌名/判定/伤害的中央大字与小块特效；子目录按牌 id 命名的帧序列 |
| `system/animation/` | 6 | 命中特效贴图：`slash`、`fire`、`ice`、`lightning`、`nullification`、`typhoon` |
| `system/chatface/` | 65 | 聊天表情 `1.png … 65.png` |
| `system/1v1/`、`system/3v3/`、`system/XMode/` | 7/8/2 | 对应模式的选将/座位 UI |
| `system/frog/` | 3 | 小游戏贴图（`good/bad/playing`） |
| `animate/util/` | 4 | 通用特效：`bluemask`、`ji`、`po`、`speedline.gif` |
| `animate/mobile_effects/` | 6 组 | 连击/治疗/MVP 等帧序列：`combo`(91)、`heal`(13)、`mvp`(30)、`rampage`(24)、`rescue`(25)、`violence`(37) |
| `icon/` | 26 | 杂项图标（`Judgelose`、`YanxiaoCard`、`__kehexumou*` 等） |
| `compact/` | 6 | 紧凑界面：`photo-back`、`frame/*` 选中/出牌/响应框（`generals/` 为空） |
| `fullskin/` | 13 | 全皮肤模板：`generals/` 的 `blank/bluemask/broadcast/circle-photo/dashboard-blank/faceturned/photo-blank`，`system/` 的头像/手牌/装备栏，`compact/` 两张 |
| `kingdom/corner/` | 4 | 势力角标（49×44 左上圆角方印，书法字）：`wei/shu/wu/qun.png`，由 `src/components/KingdomSeal.tsx` 贴在选将 / 点将 / 斗地主选将 / 爬塔 / 主视角卡左上角，贴图缺失退回首字方印 |
| `noname/background/` | 1 | 无名杀的大厅卷底 `lanting_bg.jpg`（1366×768，兰亭集序书法 + 山水），`LobbyPage.css` 的 `.lobby-bg::before` 铺在页脚一带（opacity 0.36，向上渐隐进纸面） |

## 3. 命名规则

- 文件 id 即 QS 的 id（拼音），与音频同一套：
  - 牌面 `card/<QS牌id>.jpg`，如 `slash.jpg`、`ex_nihilo.jpg`、`axe.jpg`；
    对照表见 `../audio/README.md` §3.2（音频用的是同一批 id）。
  - 全彩版牌面另放子目录 `card/colorful_version/<牌名拼音>.jpg`（如 `sha.jpg`、`zhugeliannu.jpg`），
    名字与 QS id 不是一套，映射在 `src/data/cardImages.ts`；语音仍按 QS id 取（`CARD_MEDIA_ID`）。
    目前刺杀与爬塔 7 张锦囊还没有全彩版，仍走上一层的旧素材。
  - 武将相关素材用 `<武将id>`，如 `death/caocao.png` 一类。
- 牌面插画的变体前缀：
  - `_`：变体牌（如 `_crossbow`、`_eight_diagram`、`_god_slash`）
  - `jl_`：军令/扩展牌（如 `jl_bajun`）
  - `yj_`：一将成名系（如 `yj_shushangkaihua`、`yj_stabs_slash`）
  - `zd_`：扩展牌（如 `zd_fulei`、`zd_jinjchantuoqiao`）
  - `__`：特殊（`__poker`）
  默认优先无前缀版本；只有确认牌面版本后再用变体。
- 帧序列：
  - `system/emotion/<牌id>/0.png … N.png`，按数字升序播放；
  - `animate/mobile_effects/<效果>/<名称><n>.png`（如 `blade_flash0.png`、`ginseng0.png`、`light0.png`）；
  - `@2x` 为高清版本，优先用于高 DPI。
- 文件名区分大小写，不要重命名。

## 4. 映射建议

| 当前 UI 元素 | 候选素材 |
|--------------|----------|
| 牌背 | `system/card-back.png` |
| 牌面插画 | `card/<QS牌id>.jpg` + 现有 `cards/frame-*.svg` |
| 武将头像底/框 | `system/photo-back.png`、`system/dashboard-avatar.png`、`fullskin/generals/*` 模板 |
| 体力显示 | `system/magatamas/`（勾玉、背景） |
| 花色/点数 | `system/cardsuit/`、`system/log/`、`system/number/`、`system/black|red/` |
| 身份 | `system/roles/`（含 `@2x`） |
| 阶段指示 | `system/phase/` |
| 出牌/响应/选中状态 | `system/frame/`、`compact/frame/` |
| 弹窗/面板边框 | `system/border.png`、`system/bubble*.png` |
| 拼点/观星等小工具 | `system/pindian.png`、`system/guanxing-box*.png` |
| 伤害/判定/牌名大字 | `system/emotion/<id>/`（帧序列） |
| 命中特效贴图 | `system/animation/` |
| 连击/治疗/MVP 特效 | `animate/mobile_effects/<效果>/` |
| 桌面背景 | `system/backdrop/` |
| 聊天表情 | `system/chatface/` |
| 模式 UI（1v1/3v3/X） | `system/1v1/`、`system/3v3/`、`system/XMode/` |

牌面 id 与 SGSOffline 枚举的差异（如 `attack→slash`、`dodge→jink`、`draw_two→ex_nihilo`）
同样适用 `../audio/README.md` 的对照表。

## 5. 缺失与回源清单

以下内容**没有**复制进来，需要时回源仓库取：

- `image/animate/` 根目录的 15 张全屏技能特效 png：
  `dashendenuhuo`、`kechengsunce`、`keqicaocao`、`keqiliuhong`、`mengxindekunhuo1/2`、
  `mobile_caomao_death`、`wl_epiaozaidao`、`wl_hengdaoyuema`、`wl_hengshaoqianjun`、
  `wl_luanwu`、`wl_pofuchenzhou`、`wl_yananzhendu`、`wl_zhizaibide`、`wl_zhongshang`
  （源路径 `C:\softwares\games\QSanguosha2026-11\image\animate\`）。
- `image/generals/`、`image/fullskin/generals/full/`（武将原画，本项目已有 `public/generals`）。
- `image/kingdom/` 只摘录了 `corner/{wei,shu,wu,qun}.png`；`image/kingdom/icon/`（28×28 小图标）、
  `image/mark/`、`image/gender/`、`image/logo/` 按需再取。
- `system/skill-dock.png`、`system/button/uniform.png`：`qss` 里引用，但源仓库同样没有，
  属于失效引用，不要按 qss 去找。

## 6. 注意

- 目录中的 `Thumbs.db`、`desktop.ini` 是 Windows 缓存文件，不是素材，映射时忽略。
- `card/` 是纯插画，没有牌框、花色、点数，需要与 `public/cards/frame-*.svg` 组合渲染。
- `system/backdrop/` 是 Qt 客户端尺寸的背景图，Web 端通常要裁切或缩放。
- 素材版权归原游戏与画师；代码遵循项目 GPL-3.0-or-later 结论，引用时保留来源说明。

## 7. 上游仓库与镜像地址

本机没有 QS 源目录时，从上游 GitHub 仓库按单文件下载（两条镜像任选，前者优先）：

| 仓库 | 路径 | 落到本目录 |
|------|------|-----------|
| `Mogara/QSanguosha`（`master`） | `image/kingdom/corner/wei.png`（`shu` / `wu` / `qun` 同路径） | `kingdom/corner/` |
| `libccy/noname`（`master`） | `image/background/lanting_bg.jpg` | `noname/background/lanting_bg.jpg` |

```text
https://gcore.jsdelivr.net/gh/Mogara/QSanguosha@master/image/kingdom/corner/wei.png
https://gcore.jsdelivr.net/gh/libccy/noname@master/image/background/lanting_bg.jpg
https://gh-proxy.com/https://raw.githubusercontent.com/Mogara/QSanguosha/master/image/kingdom/corner/wei.png
https://gh-proxy.com/https://raw.githubusercontent.com/libccy/noname/master/image/background/lanting_bg.jpg
```

单文件版不内联 `/image/*`（见 §1）：`KingdomSeal` 的 `onError` 会退回首字方印，
`lanting_bg.jpg` 缺图时只是少一层卷底，页面不受影响。
