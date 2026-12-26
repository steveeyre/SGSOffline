---
schema: 3
id: chengpu_shi
name: 势程普
status: auto-draft
sourceHash: 4eefe7d478e1f9287bd3a80c633ec3fd5f40c9a333d6f78002b2e42db46669b8
---

# 势程普（chengpu_shi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：势程普（chengpu_shi）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：7（变体（势））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4eefe7d478e1`
- 同族其他技能组（技能组不同，不合并）：[程普 / 界程普（chengpu）](../generals/chengpu&chengpu_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 蔽扦**：「蔽扦」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势程普（chengpu_shi） | 4 / male / wu | `brawl` | 防御 / 团队保护 | 督佐、蔽扦 | auto-draft |

## 技能组与差异

### 督佐（chengpu_shi_duzuo）

- 势程普（chengpu_shi） · `chengpu_shi_duzuo`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：当你不因此技能获得牌后，你可以令一名角色从牌堆或者弃牌堆中获得一张火【杀】。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-hand-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-hand.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 蔽扦（chengpu_shi_biqian）

- 势程普（chengpu_shi） · `chengpu_shi_biqian`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名角色受到【杀】造成的伤害时，你可以令你或者其将手牌数弃置至当前体力值（手牌数大于体力值方可选择），然后令此伤害-1。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-damage.ts`×5、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势程普）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 督佐**（势程普）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 蔽扦**（势程普）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 蔽扦**（势程普）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 势程普（chengpu_shi）

- 定位：防御 / 团队保护
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：势（基武将：程普（chengpu））
- 技能：督佐（`chengpu_shi_duzuo`）、蔽扦（`chengpu_shi_biqian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengpu_shi
```
