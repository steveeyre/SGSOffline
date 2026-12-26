---
schema: 3
id: zhanghua
name: 张华
status: auto-draft
sourceHash: 18f775f36a75de96c6862928f6b02cc02d39a3eed23f9484c018053c0217165f
---

# 张华（zhanghua）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张华（zhanghua）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：13（无检查引用：弼昏）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`18f775f36a75`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 剑合**：「剑合」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 穿屋**：「穿屋」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张华（zhanghua） | 3 / male / wei | `brawl` | 直伤 / 技能直伤 | 弼昏、剑合、穿屋 | auto-draft |

## 技能组与差异

### 弼昏（zhanghua_bihun）

- 张华（zhanghua） · `zhanghua_bihun`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用牌指定其他角色为目标时，若你的手牌数大于手牌上限，你取消之，然后若其为此牌的唯一目标，其获得之。
  - 引用：实现 1 处（`src/engine/game-actions/card-use.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 剑合（zhanghua_jianhe）

- 张华（zhanghua） · `zhanghua_jianhe`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段每名角色限一次，你可以重铸至少两张同名牌或装备牌，令一名角色选择一项：1.重铸等量张此类别的牌；2.受到你造成的1点雷电伤害。
  - 引用：实现 3 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

### 穿屋（zhanghua_chuanwu）

- 张华（zhanghua） · `zhanghua_chuanwu`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你造成或受到伤害后，你失去武将牌上前X个技能直到回合结束（X为你的攻击范围）并摸本次失去的技能数张牌。
  - 引用：实现 2 处（`src/engine/game-actions/zhanghua-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张华）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 弼昏**（张华）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 弼昏**（张华）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 剑合**（张华）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 剑合**（张华）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 穿屋**（张华）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 穿屋**（张华）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张华（zhanghua）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：弼昏（`zhanghua_bihun`）、剑合（`zhanghua_jianhe`）、穿屋（`zhanghua_chuanwu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghua
```
