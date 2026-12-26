---
schema: 3
id: xiahourong
name: 夏侯荣
status: auto-draft
sourceHash: 8b5d5cef6809eb0fb45fc08b79822f1d683134e59fbded15efe825cced520399
---

# 夏侯荣（xiahourong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：夏侯荣（xiahourong）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8b5d5cef6809`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 奋剑**：「奋剑」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 奋剑**：「奋剑」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 夏侯荣（xiahourong） | 4 / male / wei | `brawl` | 直伤 / 决斗 | 奋剑 | auto-draft |

## 技能组与差异

### 奋剑（xiahourong_fenjian）

- 夏侯荣（xiahourong） · `xiahourong_fenjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合各限一次，当你需要对其他角色使用【决斗】或【桃】时，你可以令你受到的伤害+1直到本回合结束，然后你视为使用之。
  - 引用：实现 10 处（`src/engine/game-actions/xiahourong-skills.ts`×8、`src/engine/hand-tendency.ts`×1、`src/engine/skill-state.ts`×1）；AI 6 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 21 处（`checks/engine/_checks-xiahourong.ts`×16、`checks/engine/_checks-ai-legality.ts`×2、`checks/engine/_checks-simayi-shen.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯荣）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 奋剑**（夏侯荣）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 奋剑**（夏侯荣）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 奋剑**（夏侯荣）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **回复 · 奋剑**（夏侯荣）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 夏侯荣（xiahourong）

- 定位：直伤 / 决斗
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：奋剑（`xiahourong_fenjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahourong
```
