---
schema: 3
id: gaolan
name: 高览
status: auto-draft
sourceHash: bae527abe9ceac337894defd7cd4f2f832f3150b56e410bc1b40072f964149f4
---

# 高览（gaolan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：高览（gaolan）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`bae527abe9ce`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 峻攻**：「峻攻」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 峻攻**：「峻攻」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 等力**：「等力」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 高览（gaolan） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 峻攻、等力 | auto-draft |

## 技能组与差异

### 峻攻（gaolan_jungong）

- 高览（gaolan） · `gaolan_jungong`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置X张牌或者失去X点体力，视为使用一张无距离次数限制的【杀】（X为你本阶段此前发动过此技能的次数+1），然后当此【杀】造成伤害后，此技能失效直至本回合结束。
  - 引用：实现 8 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/general-meta.ts`×2、`src/engine/game-actions/responses/slash.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-2b.ts`×6、`checks/engine/_checks-spec-optional-50.ts`×1、`checks/engine/_legal-check.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 等力（gaolan_dengli）

- 高览（gaolan） · `gaolan_dengli`（被动技（passive）；on_used_as_target）
  - 权威描述：当你使用【杀】指定一名角色为目标时，或当你成为其他角色使用【杀】的目标时，若你与其体力值相等，你可以摸一张牌。
  - 引用：实现 7 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/slash.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-2b.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（高览）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 峻攻**（高览）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 峻攻**（高览）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 峻攻**（高览）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 峻攻**（高览）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 等力**（高览）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 高览（gaolan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：峻攻（`gaolan_jungong`）、等力（`gaolan_dengli`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gaolan
```
