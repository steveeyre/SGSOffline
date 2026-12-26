---
schema: 3
id: sunshangxiang_sp
name: SP孙尚香
status: auto-draft
sourceHash: 9aadc2fc3ba2c8bd971eabe54f8abfef312e37f501731670a476aa7491362602
---

# SP孙尚香（sunshangxiang_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP孙尚香（sunshangxiang_sp）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（变体（SP）；无检查引用：返乡）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9aadc2fc3ba2`
- 同族其他技能组（技能组不同，不合并）：[孙尚香 / 界孙尚香（sunshangxiang）](../generals/sunshangxiang&sunshangxiang_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 良助**：「良助」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP孙尚香（sunshangxiang_sp） | 3 / female / shu | `balance_ext`、`brawl` | 辅助 / 条件补牌 | 良助、返乡 | auto-draft |

## 技能组与差异

### 良助（sp_sunshangxiang_liangzhu）

- SP孙尚香（sunshangxiang_sp） · `sp_sunshangxiang_liangzhu`（被动技（passive）；on_hp_changed）
  - 权威描述：当一名角色于其出牌阶段内回复体力后，你可以选择一项：1.摸一张牌；2.令其摸两张牌。
  - 引用：实现 8 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 7 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-1b.ts`×5、`checks/engine/_checks-spec-optional-23.ts`×2）；登记：否
- 文本一致性：一致

### 返乡（sp_sunshangxiang_fanxiang）

- SP孙尚香（sunshangxiang_sp） · `sp_sunshangxiang_fanxiang`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若场上有已受伤且你发动过“良助”令其摸牌的角色，你加1点体力上限并回复1点体力，然后失去“良助”并获得“枭姬”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP孙尚香）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 良助**（SP孙尚香）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 良助**（SP孙尚香）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 返乡**（SP孙尚香）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 返乡**（SP孙尚香）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP孙尚香（sunshangxiang_sp）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / shu
- 将池：`balance_ext`、`brawl`
- 变体关系：SP（基武将：孙尚香（sunshangxiang））
- 技能：良助（`sp_sunshangxiang_liangzhu`）、返乡（`sp_sunshangxiang_fanxiang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunshangxiang_sp
```
