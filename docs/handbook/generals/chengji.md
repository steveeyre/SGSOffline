---
schema: 3
id: chengji
name: 成济
status: auto-draft
sourceHash: b0ce9f6ab4cbc7c1ba471bf736fc72427fc63e5458d9b63e24eca6644111a278
---

# 成济（chengji）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：成济（chengji）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：9（无检查引用：畜鸣）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`b0ce9f6ab4cb`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 透髓**：「透髓」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 透髓**：「透髓」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 成济（chengji） | 4 / male / wei | `brawl` | 菜刀 / 强中 | 透髓、畜鸣 | auto-draft |

## 技能组与差异

### 透髓（chengji_tousui）

- 成济（chengji） · `chengji_tousui`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将任意张牌置于牌堆底，视为使用一张需要等量张【闪】才能抵消的【杀】。
  - 引用：实现 2 处（`src/engine/game-actions/skill-resolve.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：是
- 文本一致性：一致

### 畜鸣（chengji_chuming）

- 成济（chengji） · `chengji_chuming`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你对其他角色造成伤害时，或受到其他角色造成的伤害时，若此伤害不为使用实体牌造成的伤害，则此伤害+1，否则当前回合结束时，其将造成伤害的牌当【借刀杀人】或【过河拆桥】对你使用。
  - 引用：实现 2 处（`src/engine/game-actions/chengji-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（成济）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 透髓**（成济）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 透髓**（成济）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **机制 · 畜鸣**（成济）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 成济（chengji）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：透髓（`chengji_tousui`）、畜鸣（`chengji_chuming`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengji
```
