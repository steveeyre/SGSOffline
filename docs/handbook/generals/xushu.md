---
schema: 3
id: xushu
name: 界徐庶
status: auto-draft
sourceHash: cb44e9285c99686424f0f3ece2bfd3fa45fe1a46f747990c0d567dd1698de17c
---

# 界徐庶（xushu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界徐庶（xushu）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（变体（界）；无检查引用：潜心）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`cb44e9285c99`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xushu.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界徐庶（xushu） | 4 / male / shu | `brawl` | 辅助 / 条件补牌 | 诛害、潜心 | auto-draft |

## 技能组与差异

### 诛害（xushu_zhuhai）

- 界徐庶（xushu） · `xushu_zhuhai`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，若该角色本回合造成过伤害，你可以将一张手牌当【杀】或【过河拆桥】对其使用。
  - 引用：实现 5 处（`src/engine/turn-finish.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-18.ts`×2、`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

### 潜心（xushu_qianxin）

- 界徐庶（xushu） · `xushu_qianxin`（awakened；on_damage_dealt）
  - 权威描述：觉醒技，当你造成伤害后，若你已受伤，你减1点体力上限，然后获得技能“荐言”。
  - 引用：实现 1 处（`src/engine/game-actions/damage-triggers.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界徐庶）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 诛害**（界徐庶）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 潜心**（界徐庶）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界徐庶（xushu）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：诛害（`xushu_zhuhai`）、潜心（`xushu_qianxin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xushu
```
