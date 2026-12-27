---
schema: 3
id: wolong_jie
name: 界卧龙诸葛
status: auto-draft
sourceHash: 115fa90abb977f75834985f120adde7457c2581bad2dded455510d34bfa3a947
---

# 界卧龙诸葛（wolong_jie）

## 形态详情

- 技能组：界卧龙诸葛（wolong_jie）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：13（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`115fa90abb97`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界卧龙诸葛（wolong_jie） | 3 / male / shu | `brawl` | 防御 / 团队保护 | 八阵、火计、看破、藏拙 | auto-draft |

### 界卧龙诸葛（wolong_jie）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：八阵（`wolong_jie_bazhen`）、火计（`wolong_jie_huoji`）、看破（`wolong_jie_kanpo`）、藏拙（`wolong_jie_cangzhuo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/wolong_jie.json`。

## 技能组与差异

### 八阵（wolong_bazhen）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_bazhen`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，若你的装备区里没有防具牌，视为你装备着【八卦阵】。
  - 引用：实现 5 处（`src/engine/game-actions/jiangwei-sp-skills.ts`×2、`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/card-utils.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 火计（wolong_huoji）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_huoji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，你可以将一张红色手牌当【火攻】使用。
  - 引用：实现 6 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/skill-use.ts`×2、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 6 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×2、`src/engine/ai-keep.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-card.ts`×1、`checks/engine/_mistakes.ts`×1、`checks/engine/_variant-check.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 看破（wolong_kanpo）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_kanpo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张黑色手牌当【无懈可击】使用。
  - 引用：实现 5 处（`src/engine/game-actions/huanjie-skills.ts`×2、`src/engine/card-utils.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-keep.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/modes/FightTheLandlord/_checks-ddz.ts`×3、`checks/engine/_checks-zero-assert.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 藏拙（wolong_cangzhuo）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_cangzhuo`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你可以选择并记录至多X个牌名（可以同时记录多个同一种牌名；X为己方阵营人数）。每当有其他角色于本轮使用“藏拙”记录的牌名时，你可以移去一个对应牌名的记录，然后你摸一张牌并令此牌无效。
  - 引用：实现 5 处（`src/engine/game-actions/wangyun-zu-skills.ts`×5）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-49.ts`×2、`checks/engine/_checks-skills-4b.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [诸葛亮系卧龙八阵火计看破与藏拙条目（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%AF%B8%E8%91%9B%E4%BA%AE)
- [2] [界卧龙诸葛八阵火计看破技能介绍（站点：三国杀官网）](https://www.sanguosha.com/hero/454)
- [3] [卧龙诸葛八卦阵防杀与红黑牌转化玩法（站点：4399论坛）](https://my.4399.com/mforums/thread-62082631-host-1)

### 藏拙

- 游戏开始时可选择并记录至多 X 个牌名（X 为己方阵营人数，可同时记录多个同一种牌名）；每当有其他角色于本轮使用所记录牌名的牌时，你可以移去一个对应牌名的记录，摸一张牌并令此牌无效。（来源：[1]）
- 被藏拙无效的牌按牌流走，摸牌收益落在自己；反制敌方关键锦囊（顺手、过河、无懈）优先于反制一张普通杀。（来源：[1]）

### 补牌分配

- 开局记录牌名优先选场上最常见的杀、桃、无懈可击、顺手牵羊等；每个记录只能反制一次，被打空后不再有反制，不要把记录记到冷门牌上。（来源：[1]）

### 八阵

- 无防具时视为装备八卦阵；一旦装备防具，八卦阵失效。（来源：[2]）

### 火计

- 可将任意红色手牌当【火攻】使用；看破：可将任意黑色手牌当【无懈可击】使用。（来源：[2]）

### 转化优先级

- 红牌优先火攻压手牌、黑牌优先看破防锦囊；手牌颜色冲突时，保命轮先留黑牌兜底无懈，再考虑红牌火攻。（来源：[2]）

### 其他要点

- 空手牌防具位时八卦阵能持续判闪；被强命武将压制时不必依赖八卦，优先留红黑转化牌自保。（来源：[3]）

### 看破

- 火攻需要看对方手牌，残局信息不足时把红牌留给手牌优势目标；看破留给敌方关键锦囊。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界卧龙诸葛）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 八阵**（界卧龙诸葛）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 八阵**（界卧龙诸葛）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 火计**（界卧龙诸葛）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 火计**（界卧龙诸葛）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 看破**（界卧龙诸葛）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 看破**（界卧龙诸葛）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 藏拙**（界卧龙诸葛）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 藏拙**（界卧龙诸葛）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wolong_jie
```
