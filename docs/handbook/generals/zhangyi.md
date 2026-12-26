---
schema: 3
id: zhangyi
name: 张翼
status: auto-draft
sourceHash: f0537d988c1a59a41847b872e26e9321ab49ce4e25849c667eb824da0333bf84
---

# 张翼（zhangyi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张翼（zhangyi）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f0537d988c1a`
- 同族其他技能组（技能组不同，不合并）：[SP张翼（zhangyi_sp）](../generals/zhangyi_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 暮锐**：「暮锐」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 暮锐**：「暮锐」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张翼（zhangyi） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 暮锐、鏖刃 | auto-draft |

## 技能组与差异

### 暮锐（zhangyi_murui）

- 张翼（zhangyi） · `zhangyi_murui`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可于以下时机使用一张牌：①每轮开始时；②有角色死亡的回合结束后；③你的回合开始时。若此牌造成了伤害，则你摸2张牌并删除对应选项。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhangyi-skills.ts`×1）；AI 4 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 3 处（`checks/engine/_checks-xunshu-zu.ts`×2、`checks/modes/Roguelike/_checks-roguelike.ts`×1）；登记：否
- 文本一致性：一致

### 鏖刃（zhangyi_aoren）

- 张翼（zhangyi） · `zhangyi_aoren`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每轮限X次（X为“暮锐”中已删除选项数），你使用的基本牌结算后，可将之收回手牌。
  - 引用：实现 1 处（`src/engine/game-actions/zhangyi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-xunshu-zu.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张翼）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 暮锐**（张翼）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 鏖刃**（张翼）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张翼（zhangyi）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：暮锐（`zhangyi_murui`）、鏖刃（`zhangyi_aoren`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangyi
```
