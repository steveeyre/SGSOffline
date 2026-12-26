---
schema: 3
id: pangtong_shen
name: 神庞统
status: auto-draft
sourceHash: 9eb2ae4b83178d6556d87254286870b8b689bc2ccc45f400c303634751a801c7
---

# 神庞统（pangtong_shen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：神庞统（pangtong_shen）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：11（变体（神））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9eb2ae4b8317`
- 同族其他技能组（技能组不同，不合并）：[SP庞统（pangtong_sp）](../generals/pangtong_sp.md)、[界庞统（pangtong_jie）](../generals/pangtong_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 鸾锁**：「鸾锁」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 鸾锁**：「鸾锁」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 凤燎**：「凤燎」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神庞统（pangtong_shen） | 1 / male / shu | `brawl` | 直伤 / 技能直伤 | 鸾锁、凤燎、鹍浴 | auto-draft |

## 技能组与差异

### 鸾锁（pangtong_shen_luansuo）

- 神庞统（pangtong_shen） · `pangtong_shen_luansuo`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，回合开始时，本回合所有角色：1.不能弃置手牌；2.手牌视为【铁索连环】直到与之花色相同的牌进入弃牌堆。
  - 引用：实现 4 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

### 凤燎（pangtong_shen_fengliao）

- 神庞统（pangtong_shen） · `pangtong_shen_fengliao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，转换技，当你使用牌指定一名角色为唯一目标后，阳：你令其摸一张牌；阴：你对其造成1点火焰伤害。
  - 引用：实现 4 处（`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

### 鹍浴（pangtong_shen_kunyu）

- 神庞统（pangtong_shen） · `pangtong_shen_kunyu`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，①你的体力上限始终为1；②当你濒死求桃结束后，若你未脱离濒死状态，你随机将牌堆或弃牌堆中一张火属性伤害牌永久移出游戏，将体力值调整至1点。
  - 引用：实现 4 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神庞统）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 鸾锁**（神庞统）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 鸾锁**（神庞统）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **联动 · 鸾锁**（神庞统）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **结算 · 鸾锁**（神庞统）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 鸾锁**（神庞统）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 凤燎**（神庞统）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 鹍浴**（神庞统）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 鹍浴**（神庞统）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 神庞统（pangtong_shen）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：1 / male / shu
- 将池：`brawl`
- 变体关系：神（未找到同名基武将，按独立卡处理）
- 技能：鸾锁（`pangtong_shen_luansuo`）、凤燎（`pangtong_shen_fengliao`）、鹍浴（`pangtong_shen_kunyu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangtong_shen
```
