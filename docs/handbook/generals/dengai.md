---
schema: 3
id: dengai
name: 界邓艾
status: auto-draft
sourceHash: aa0d6060be4f081ee075e088eb44390902cff3de049e00ce6a0682208eaded36
---

# 界邓艾（dengai）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界邓艾（dengai）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：12（变体（界）；无检查引用：凿险）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`aa0d6060be4f`
- 同族其他技能组（技能组不同，不合并）：[闪邓艾（dengai_shan）](../generals/dengai_shan.md)、[SP邓艾（dengai_sp）](../generals/dengai_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 屯田**：「屯田」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界邓艾（dengai） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 防御 / 肉盾 | 屯田、凿险 | auto-draft |

## 技能组与差异

### 屯田（dengai_tuntian）

- 界邓艾（dengai） · `dengai_tuntian`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你于回合外失去牌后，或于回合内弃置【杀】后，你可以进行一次判定，若结果不为♥，你将此判定牌置于你的武将牌上，称为“田”（你计算与其他角色的距离-X，X为“田”的数量）。
  - 引用：实现 12 处（`src/engine/game-actions/base.ts`×3、`src/engine/general-meta.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 8 个文件）；AI 2 处（`src/engine/ai-synergy.ts`×1、`src/engine/local-ai.ts`×1）；检查 14 处（`checks/engine/_checks-skills-1b.ts`×3、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-skills-4b.ts`×2 等 7 个文件）；登记：否
- 文本一致性：一致

### 凿险（dengai_zaoxian）

- 界邓艾（dengai） · `dengai_zaoxian`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若“田”数不小于3，你减1点体力上限，然后获得技能“急袭”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界邓艾）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 屯田**（界邓艾）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 屯田**（界邓艾）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 屯田**（界邓艾）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **目标 · 屯田**（界邓艾）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 凿险**（界邓艾）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界邓艾（dengai）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：屯田（`dengai_tuntian`）、凿险（`dengai_zaoxian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dengai
```
