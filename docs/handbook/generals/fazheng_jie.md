---
schema: 3
id: fazheng_jie
name: 界法正
status: auto-draft
sourceHash: 81460a6db3f172fc08a3f0a6b4caf0f6181ac675867a8791f1d553128005dfee
---

# 界法正（fazheng_jie）

## 形态详情

- 技能组：界法正（fazheng_jie）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`81460a6db3f1`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界法正（fazheng_jie） | 3 / male / shu | `brawl` | 辅助 / 条件补牌 | 恩怨、眩惑 | auto-draft |

### 界法正（fazheng_jie）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：恩怨（`fazheng_jie_enyuan`）、眩惑（`fazheng_jie_xuanhuo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/fazheng_jie.json`。

## 技能组与差异

### 恩怨（fazheng_enyuan）

- 界法正（fazheng_jie） · `fazheng_jie_enyuan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你一次性获得一名其他角色的至少两张牌后，你可以令其摸一张牌；②当你受到1点伤害后，你可以令伤害来源选择一项：1.交给你一张手牌，然后若此牌的花色不为♥，你摸一张牌；2.失去1点体力。
  - 引用：实现 7 处（`src/engine/game-actions/fazheng-skills.ts`×2、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond.ts`×2 等 4 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-4b.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 眩惑（fazheng_jie_xuanhuo）

- 界法正（fazheng_jie） · `fazheng_jie_xuanhuo`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段结束时，你可以将两张手牌交给一名其他角色，并选择另一名其他角色，然后令该角色选择一项：1.视为对你选择的角色使用一张任意类型的【杀】或【决斗】；2.将所有手牌交给你。
  - 引用：实现 10 处（`src/engine/game-actions/skill-asks.ts`×2、`src/engine/game-actions/skill-response.ts`×2、`src/engine/turn-phase-flow.ts`×2 等 7 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-4b.ts`×4、`checks/engine/_checks-spec-optional-13.ts`×2、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界法正武将攻略（站点：九游）](https://www.9game.cn/sgs/11223280.html)
- [2] [法正技能规则解析（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E6%B3%95%E6%AD%A3)

### 眩惑在摸牌阶段结束时发动

- 先把两张手牌交给一名角色A，再另选一名角色B；队友有杀/决斗时，引导A对B出杀或决斗打配合集火。（来源：[1]）

### 眩惑

- A选“将所有手牌交给你”时，优先眩惑无杀、手牌差的敌方角色，直接拿其全部手牌；别把队友残血的闪、菜刀的杀拿走。（来源：[1]）
- 眩惑交出的两张优先用废牌、多余装备；自己至少留一张红桃防御牌，关键锦囊不交出。（来源：[1]）
- A、B必须为不同角色；眩惑前确认A能否对B出杀，避免A被迫交全部手牌而B不是你想压的目标。（来源：[2]）

### 恩怨①

- 一次性从一名其他角色获得至少两张牌后，可令其摸一张牌，维持与该角色之间的牌差循环。（来源：[1]）

### 恩怨②

- 受到1点伤害后，令伤害来源选择——交一张手牌给你（此牌花色不为♥你再摸一张），或失去1点体力；三血身板不要主动卖血换牌，残血时留桃/闪保命。（来源：[2]）

### 恩怨

- 对方交出红桃牌时你不摸牌，交非红桃你赚一牌差；被集火时恩怨只是威慑，不能当正式防御技。（来源：[2]）

### 眩惑转化优先级

- 手里红桃桃、闪、无懈优先保留；黑色废杀、多余装备、用不上的锦囊作为交出的两张素材。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界法正）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 恩怨**（界法正）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 恩怨**（界法正）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **留牌 · 恩怨**（界法正）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 眩惑**（界法正）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **结算 · 眩惑**（界法正）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=fazheng_jie
```
