# 动效素材候选（外部游戏 / 卡牌与国风方向）

本轮已确认可获取、风格适配的候选包；尚未下载或接入，优先推荐前两项。

| 优先级 | 素材包 | 风格 / 内容 | 授权 | 获取 |
|---|---|---|---|---|
| 高 | **Flintspark FX Vol.2 Lite** | 5 个卡牌战斗特效：稀有卡光效（起始/循环/结束）、出牌、伤害数字；256/128/64 PNG 序列 + JSON | 免费可商用、可改色，不可转售/再分发，不可用于训练 AI | [spareminute.itch.io/flintspark-fx-vol2-lite](https://spareminute.itch.io/flintspark-fx-vol2-lite)（来源页 `http://www.shturl.cc/cb6451c09db468e04723730bd671ea1d`） |
| 高 | **Roguelike UI FX Sampler** | 6 个卡牌/UI 效果：溶解、余烬箔光、全息、稀有度光、冷却擦除、液体球；附 6 组 UI 音效；透明 4×4 序列帧 | CC0（图片/序列帧/音效）；着色器 MIT | 来源页 `http://www.shturl.cc/c34749aca820ab561e3ba1ed1842373f` |
| 中 | **ParticleFX Studio – Ink brush slash** | 水墨笔触 + 红日 + 白色切线 + 墨点，39 帧 / 30fps / 320×320 透明 | 免费账号每日可导出 3 个 | `https://particlefx.studio/effects/ink-brush-slash` |
| 中 | **ParticleFX Studio – Ink in Water** | 水墨在水里晕染循环，120 帧 / 30fps / 448×448 | 同上 | `https://particlefx.studio/effects/ink-in-water` |
| 中 | **Ink Wuxia VFX Vol.1（免费样本）** | 剑挥、聚气、朱砂印章；黑白两套 PNG 序列 + JSON，30fps；完整包含全屏笔刷转场、终结技立绘框、死亡化墨 | 免费样本 4.7 MB；完整包 $6.99，商用免署名、不可再分发文件 | 来源页 `http://www.shturl.cc/cf2bcba9573cfacc9b03cdb99354b6e0` |
| 備选 | **Taproot Ink Brush UI Kit – Sumi Seal** | 241 个 SVG+PNG 水墨印章 UI 部件（边框、按钮、印章） | $4.99 | 来源页 `http://www.shturl.cc/51c2770a1a2ab250395bd768b91db18b` |
| 備选 | **BOOTH 一拍の攻防** | 2 个免费日式斩击 APNG/WebM，适合击杀/命中提示 | 免费 | `https://booth.pm/ja/items/9423282` |

## 接入建议

- 先取 **Flintspark FX Vol.2 Lite** 做“可用牌 / 不可用牌 / 可转化牌”的卡框光效与伤害数字，PNG 序列可直接用现有 `fx/timeline` 播放。
- **Roguelike UI FX Sampler** 的 dissolve/rarity glow/cooldown 更适合做技能按钮冷却、禁用置灰与稀有牌光效；CC0 风险最低。
- 国风击杀/觉醒特写优先用 **Ink Wuxia VFX Vol.1** 的免费剑挥/聚气/朱砂印章样本验证观感，再决定是否买完整包。
- APK 自身也带有大量原版战斗特效帧（如 `seat.atlas` 的 `FX_LS_Hong_*`、`FX_Hong_x`），若只求“原汁原味”，可继续用同一套解包脚本按 Spine `.atlas.txt` 提取。

> 说明：搜索工具返回的 `shturl.cc` 短链在本机 DNS 解析失败，优先使用表中可直接访问的 itch.io / 官网地址。
