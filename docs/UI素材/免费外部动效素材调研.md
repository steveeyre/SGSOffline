# 免费外部动效素材调研（第二轮）

调研日期：2026-12-23。只收录**免费可下载**或**免费样本**，并注明授权边界；付费完整包只作为升级备选。

## 结论：先下这 5 个

| 顺序 | 包 | 免费内容 | 为什么推荐 | 体量 |
|---|---|---|---|---:|
| 1 | **Flintspark FX Vol.2 Lite**（spareminute） | 稀有卡光效（起始/循环/结束）、出牌、伤害数字；256/128/64 PNG + JSON | 卡牌 UI 最贴合，直接覆盖“可用牌/不可用牌/可转化牌光效 + 出牌 + 伤害数字” | 3.9 MB |
| 2 | **Flintspark FX Vol.4 Lite**（spareminute） | 交叉斩、冰刺、火焰命中、单体治疗、连锁闪电；PNG 序列 + 单帧 + JSON，30fps | 直接对应【杀】【火攻】【闪电】【桃】等战斗反馈，高清赛璐璐风格不突兀 | 6.2 MB |
| 3 | **Ink Wuxia VFX Vol.1 免费样本**（sllbailuo） | 剑挥、聚气（前后层）、朱砂印章；PNG 序列 + JSON，30fps | 国风/水墨最正，适合觉醒立绘、击杀特写、封印/限定技标记 | 4.1 MB |
| 4 | **ParticleFX Studio – Ink brush slash** | 39 帧 / 30fps / 320×320，水墨笔触+红日+白切线+墨点，1.3s 循环 | 单特效免费下载，商用免署名；可直接做击杀/拼点/判定命中 | 数 MB |
| 5 | **Xianxia Pixel Pack 2.1**（willYEE） | 24 个仙侠法术，332 帧，256×256，白→灰可染色；分条带+单帧+pack.json | **CC0**；一个特效可乘法染色成火/冰/毒/雷；另有玉/绸 UI、武器、背景 | 45 MB |

> 前 4 项合计约 15 MB，建议先下这批跑通播放与叠加效果，再决定是否引入大包。

## 一、高清卡牌 / 战斗 VFX（推荐优先级高）

| 素材包 | 内容与格式 | 适合我们的场景 | 授权 | 来源 |
|---|---|---|---|---|
| **Flintspark FX Vol.2 Lite** | 5 条卡牌战斗序列：`rare_card_glow`（start/loop/end）、`card_play`、`damage_pop`；256/128/64 px 透明 PNG 序列帧 + JSON；Godot/Unity 导入文件 | 技能按钮高亮、可用牌光效、出牌入牌桌、伤害数字 | 免费商用、可改色/合并、免署名；不可转售/再分发素材、不可用于训练 AI | [来源页](http://www.shturl.cc/cb6451c09db468e04723730bd671ea1d) · 直接页 `https://spareminute.itch.io/flintspark-fx-vol2-lite` |
| **Flintspark FX Vol.4 Lite** | 5 个高清赛璐璐战斗特效：Cross Slash（16 帧）、Ice Spike（24 帧）、Fire Impact（12 帧）、Heal Single（24 帧）、Lightning Chain（30 帧，512 px）；PNG 序列 + 单帧（256/128/64，连锁闪电 512/256/128）+ JSON + Godot/Unity/RPG Maker 文件；30fps | 【杀】交叉斩、属性伤害、治疗、闪电传伤；带 `hit_frame` 可对齐伤害数字 | 同上（免费商用、免署名；不可转售/再分发/训练 AI） | [来源页](http://www.shturl.cc/6af306cd67adb9049f111fe5e61d8752) |
| **SEAMPROOF Free VFX Sampler** | 8 个完整特效，60fps，2048 px 图集 + 512/256 散帧 + JSON + viewer：Landing Puff、Water Splash、Ember Puff、Slash Arc、Fireball、Coin Spin、Stunned、Flame Aura；straight alpha 不带黑边 | 沙尘落地、水花、火星、斩击、火球、金币/结算、眩晕状态、觉醒火焰气场 | 免费商用、署名可选；不可把文件当素材包转售/再分发 | [来源页](http://www.shturl.cc/26008ef9309fb75671517b2d65ab35ea) |
| **Arcane Card VFX Lite（Vol.1 / Vol.2 Free Edition）** | 免费卡牌 VFX：火焰、冰、无缝选中光；Vol.2 含 3 个幻想特效、2 个无缝循环、透明 PNG + sprite atlas | 选牌/目标高亮、稀有度光、火/冰属性牌 | 免费（页面标注 free）；使用前以包内 LICENSE 为准 | [来源页](http://www.shturl.cc/a1f65a9af68e6a89c37b5e2aeb0c7bf8) |
| **Arcane Aura & Power-Up VFX Lite** | 2 个完整光环特效（HD + Retro 两套、起始/保持/结束三阶段）+ 交互式 2D demo；48 个 WebM 是付费版 | 觉醒、濒死、限定技、突破/升级气场 | 免费商用，包内许可；素材制作有 AI 辅助 | [来源页](http://www.shturl.cc/1bbc3174cf44c504d298439de85043a6) · 直接页 `https://mstfgncr.itch.io/arcane-aura-vfx-lite` |
| **Roguelike UI FX Sampler**（Miacat Studios，上一轮已列） | 6 个卡牌/UI shader 预设 + 6 组音效（24 个 WAV）；透明 4×4 序列帧：溶解、余烬箔光、全息、稀有度光、冷却擦除、液体球 | 技能冷却擦除、禁用置灰、溶解、稀有度/觉醒光 | **CC0**（图片/序列帧/音效）；shader MIT | [来源页](http://www.shturl.cc/c34749aca820ab561e3ba1ed1842373f) |
| **HoaKit Pixel VFX Pack（Standard）** | 78 个像素特效（免费标准包），815 KB；爆炸、斩击、火焰、烟雾等 | 像素风/小图标特效，或做低分辨率原型 | **CC0** | [来源页](http://www.shturl.cc/93a284bf1839d82858e3b4bc0e63b632) |
| **Free 160 Pixel Art Effects**（IceMaan） | 160 个像素动画，20 类各 8 个（Arcane/Blood/Buff/Dark/UI/Melee/Lightning/Poison…） | 状态、UI、近战、元素的批量补充 | 免费商用、免署名、可改可重染；不可转售/再分发/训练 | [来源页](http://www.shturl.cc/2d9644c09e44092daa3060bab0c6d097) |

## 二、国风 / 水墨 / 仙侠（风格最贴近）

| 素材包 | 内容与格式 | 适合我们的场景 | 授权 | 来源 |
|---|---|---|---|---|
| **Ink Wuxia VFX Vol.1 免费样本**（sllbailuo） | 3 个效果：剑挥、聚气（前后层）、朱砂印章；PNG 序列 + JSON + viewer；30fps | 觉醒立绘、击杀特写、限定技/封印标记、技能前摇 | 免费样本 4.1 MB；个人/商用均可、免署名；不可转售/分享文件本身 | [来源页](http://www.shturl.cc/cf2bcba9573cfacc9b03cdb99354b6e0) |
| **Ink Wuxia VFX Vol.2 免费样本**（sllbailuo） | 3 个效果：枪刺、冰、武器碰撞；PNG 序列 + JSON + viewer；30fps | 武器碰撞、冰/属性技能、近战命中 | 免费样本 924 KB；同上 | [来源页](http://www.shturl.cc/a00f81e5c9d5ff59511b37613da01bbd) |
| **ParticleFX Studio – Ink brush slash** | 39 帧 / 30fps / 320×320，1.3s 无缝循环；水墨笔触 + 红日 + 白切线 + 墨点，8 个粒子发射器 | 击杀/判定/拼点命中；红黑金配色和三国杀很搭 | 免费下载透明 PNG；商用免署名 | [直接页](https://particlefx.studio/effects/ink-brush-slash) |
| **ParticleFX Studio – Ink in Water** | 120 帧 / 30fps / 448×448，4s 无缝循环；蓝/青墨在水里晕染 | 菜单/加载背景、判定、水属性、锦囊氛围 | 免费下载透明 PNG；商用免署名 | [直接页](https://particlefx.studio/effects/ink-in-water) |
| **ParticleFX Studio – Toon & Anime 分类（68 个）** | 免费下载 GIF/APNG/PNG 图集（部分需免费账号）：Anime One Cut Slash（45 帧，1280×720，1.5s）、Anime Triple Slash、Anime Sword Clash、Guard Break Shatter、Ink Splash、Manga Focus Lines、Anime Power-Up Aura、Cartoon Level Up 等 | 击杀立绘/觉醒演出、刀光、破防、墨点飞溅、集中线、升级/突破 | 每个效果页标注 free download、商用免署名；部分高级导出需计划 | [分类页](https://particlefx.studio/cartoon-fx) · [Anime One Cut Slash](https://particlefx.studio/effects/anime-one-cut-slash) |
| **Xianxia Pixel Pack 2.1**（willYEE） | 24 个仙侠法术效果、332 帧、256×256，白→灰单色可运行时染色；横向条带 + 散帧 + `pack.json`（锚点）；另含 9 个角色、20 个怪物/Boss、4 套地形、玉/绸 UI、36 个武器图标；45 MB | 国风技能特效（火/雷/毒/冰/太极/剑阵），武器/UI 备用 | **CC0**，可商用/修改/免署名 | [来源页](http://www.shturl.cc/c1c943b9053b6d4a7f0b3f623f9406a1) |
| **Jade & Ink – Xianxia Ren'Py GUI Kit + 8 Ink Brush Transitions**（Pixel Dreamer Studio） | 免费 demo：对话框、姓名牌、选项按钮 + 2 个转场（CC BY 4.0）；付费版 8 个墨迹转场遮罩：ink bleed、brush sweep、cloud curl、bamboo blind、ink drops、mountain mist、scroll unroll、seal circle（纯 PNG 遮罩，可用于其他引擎） | 主菜单/章节转场、弹窗、读条/换屏、国风 UI 氛围 | 免费 demo 为 **CC BY 4.0**（需署名）；完整包付费、不可转售/再分发 | [来源页](http://www.shturl.cc/3662d2a680182e6fa5de1499ff4e78ea) |
| **Xianxia RPG UI Kit v2.4**（hoantdz） | 免费 48 个 PNG；付费完整包 5 套主题 1358 PNG + 72 个动画 VFX（墨擦除、笔触、选中环、7 级稀有度光、法阵、气焰、粒子、奖励、冷却遮罩；6×4 图集+1728 单帧）+ 18 屏 HTML 展示 | 国风 UI/动效整套参考；可先下免费 48 PNG 看风格 | 免费样本 + 付费主体；以包内许可为准 | [来源页](http://www.shturl.cc/7ccb9f12a9a78937126dceddaa2b3367) |

## 三、免费大包 / 原始 FX 素材（量大，适合裁剪和二次合成）

| 素材包 | 内容与格式 | 适合我们的场景 | 授权 | 来源 |
|---|---|---|---|---|
| **PARLOUR – 1,500 Free Board Game Assets**（najjar320） | 1500 个桌游资产，427 MB ZIP：257 个动画（GIF + alpha 图集 + 静态 PNG）；110 个玩法动画（发牌、洗牌、翻牌、扇形展开、甩牌/收牌）；45 个特效（金币爆、彩带、烟花、火焰、光环、引导箭头、冲击、闪电、勾/叉/警示、选中环、烟雾、星光、星爆、花色爆）；141 个 UI 文件（按钮三态、计时条、头像框、段位徽章、回合箭头、当前玩家框） | 手牌发牌/理牌/弃牌、回合切换、选中环、结算彩带、牌桌 UI 状态；西式配色需要重新调成三国杀红金/墨色 | 免费个人/商用、署名可选；不可转售/再分发素材包 | [来源页](http://www.shturl.cc/3483c293f7d766a4775c248ed22872f4) |
| **Brackeys' VFX Bundle** | 26 MB；粒子贴图、flipbook、预绘制序列帧（来自 Kenney、Picster、Thomas Iché、CodeManu）：圆环、烟、火、爆炸、魔法、光斑、冲击白闪等 | 自己用粒子系统合成国风特效的原始素材；白闪/圆环/烟/星点可直接染色 | **CC0**，可商用/改写/免署名 | [来源页](http://www.shturl.cc/8bbef5330ffc9ba435238b220f0b2c2b) |
| **Kenney Particle Pack** | 80 张 512×512 透明 PNG（火花、光晕、软团、圆环、十字、烟雾、飞溅等），ZIP 约 9.31 MiB | 与 Brackeys / ParticleFX 同源的基础粒子；做自定义技能、觉醒粒子、牌面流光 | **CC0**，免署名 | [条目页](https://tmhsdigital.github.io/Free-Game-Dev-Assets/entry/kenney-particle-pack/) · `https://kenney.nl/assets/particle-pack` |
| **Slash FX 101（FREE）**（GareBearProductionz） | 101 个“斩击已落下”的静态斩痕，11×10 网格 96px 单元格 + JSON + 预览，622 KB；6 种形态（单斩/交叉/爆发/螺旋等）、10 种光束色、5 种裂度 | 击杀后残留刀痕、受击桌面装饰、结算/回放标记；不是动画，需自己做淡出 | 免费、免版税；完整 1001 个需付费包 | [来源页](http://www.shturl.cc/1e3e78a42a2b1c6041886040df6faafc) |
| **Colorosse Free Hit Effects** | 每种风格 12 个命中/效果图标（burst、ring、pulse、slash、impact、star、heal、lightning 等）；SVG + 透明 PNG 1x/2x/4x；如 Inkwell（赛璐璐红）、Charcoal（炭灰橙）、Carbon（暗色琥珀） | 目标命中标记、状态/属性图标、按钮反馈；矢量可改色 | 多数 **CC-BY 4.0**（需署名），个别 CC0（如 Mallwave）；逐项确认 | [直接页](https://www.colorosse.com/assets/2d/vfx) |

## 四、非动效但强烈建议顺手拿的国风 UI 免费包

| 素材包 | 内容 | 授权 | 来源 |
|---|---|---|---|
| **Eastern Fantasy & Martial Arts — Free Starter Pack**（ParkEusung） | 12 个手绘国风图标（剑气、飞剑、虎拳、火符、八卦镜、阴阳、青龙、白虎、九尾狐、金丹、莲花、灵晶；256/128 PNG）+ 4 个 9-slice UI（卷轴对话框、暗漆木/铜框背包面板、按钮三态、血条）；附 manifest.json | **CC0**，可商用免署名 | [来源页](http://www.shturl.cc/a38ae139ecaa6b1120aa7a4d782c7bf2) |
| **Sumi-e Ink & Liquid Gold Kintsugi Anime Card Frames** | 3 张墨绘 + 金缮卡框 + 对应卡背 | 页面标注 Free/CC0 | 在 itch.io 搜标题 `[FREE] Sumi-e Ink & Liquid Gold Kintsugi Anime Card Frames` |

## 与 SGSOffline 改进点的落位建议

| 需求 | 首选 | 备选 |
|---|---|---|
| 觉醒立绘淡入淡出 / 觉醒演出 | Arcane Aura VFX Lite；Ink Wuxia 聚气 + 朱砂印章样本 | ParticleFX Anime Power-Up Aura / Anime Transformation Burst；SEAMPROOF Flame Aura |
| 击杀立绘 / 击杀反馈 | ParticleFX Ink brush slash / Anime One Cut Slash；Flintspark Vol4 Lite Cross Slash | Ink Wuxia 剑挥样本；Slash FX 101 残留斩痕 |
| 主动技能按钮高亮闪烁 / 选目标 | Flintspark Vol2 Lite 稀有卡光效（start/loop/end） + Arcane Card VFX Lite 选中光 | Roguelike UI FX Sampler rarity glow；ParticleFX 选中环 |
| 可用牌 / 不可用牌 / 可转化牌 | Flintspark Vol2 Lite 卡框光效；Arcane Card VFX Lite | PARLOUR selection ring；Roguelike UI FX 冷却/溶解 |
| 出牌 / 摸牌 / 弃牌 / 判定 | Flintspark Vol2 Lite card play；PARLOUR 发牌/翻牌/扇形动画 | Ink brush slash 用作判定命中；ParticleFX Anime Sword Clash |
| 受伤 / 回复 / 属性技能 | Flintspark Vol4 Lite 交叉斩/冰刺/火焰命中/治疗/连锁闪电 | Xianxia Pixel Pack 染色法术；SEAMPROOF Slash Arc/Ember Puff/Water Splash |
| 状态 / 标记 / 转换技进度 | SEAMPROOF Stunned / Flame Aura；IceMaan 160 像素特效的 Status/UI 类 | ParticleFX Cartoon Dizzy Stars / Anger Vein / Guard Break Shatter |
| 国风转场 / 菜单 / 弹窗 | Jade & Ink 免费 demo 的 2 个墨迹转场 | Xianxia RPG UI Kit 免费 48 PNG；Eastern Fantasy 卷轴 9-slice |

## 下载与授权注意事项

- itch.io 免费包通常需要点 **Download Now → No thanks, just take it for free**（或 pay-what-you-want 填 0）才能拿到压缩包；不是所有页面都有直链。当前本机访问 itch.io 页面超时，本文档只做来源与授权核对，尚未代下。
- 免费商用不等于可以随意分发源文件：Flintspark / SEAMPROOF / Ink Wuxia / PARLOUR 等都禁止**把素材本身作为素材包转售或再分发**；可以随游戏成品发布。
- CC0 包（Xianxia Pixel Pack、Brackeys、Kenney、Roguelike UI FX Sampler、HoaKit、Eastern Fantasy Starter）最安全，可修改、可商用、免署名。
- CC BY 4.0 包（Jade & Ink 免费 demo、Colorosse 多数风格）需要在游戏制作人员/说明里署名。
- 爱给网等国内素材站有大量“国风修仙技能特效 Spine/PNG 序列”，但页面未给出清晰可商用授权，且多为会员/积分下载；**不要直接入库**，如要用需逐个确认授权来源。

## 建议的下一步

1. 先把前 5 个小包（约 15 MB）下到 `.batch/fx-research/`，用现有 `fx/timeline` 做 3 个验证 Demo：出牌光效、技能按钮高亮、水墨击杀。
2. 如果观感 OK，再下 **SEAMPROOF（279 MB）** 和 **PARLOUR（427 MB）** 作为素材池，用脚本筛出卡牌/选中/命中相关帧。
3. Xianxia Pixel Pack 先只取 `fx/` 目录（24 个法术，256×256），不要整包引入 3600+ 角色/地形。
