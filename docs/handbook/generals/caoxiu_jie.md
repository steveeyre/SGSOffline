---
schema: 3
id: caoxiu_jie
name: 界曹休
status: auto-draft
sourceHash: 819fb9991d22572fd3a655e1e2b670b0a15981a426293578e7c8f953669b0bfa
---

# 界曹休（caoxiu_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界曹休（caoxiu_jie）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：10（变体（界）；无检查引用：千驹）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`819fb9991d22`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 倾袭**：「倾袭」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界曹休（caoxiu_jie） | 4 / male / wei | `brawl` | 菜刀 / 加伤 | 千驹、倾袭 | auto-draft |

## 技能组与差异

### 千驹（caoxiu_qianju）

- 界曹休（caoxiu_jie） · `caoxiu_qianju`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你每损失1点体力，你计算与其他角色的距离便-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 倾袭（caoxiu_qingxi）

- 界曹休（caoxiu_jie） · `caoxiu_jie_qingxi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】时，你可以令所有目标分别选择一项：1.弃置你攻击范围张牌；2.此【杀】伤害+1。若你的装备区有武器牌，则改为其依次执行这两项，然后弃置此牌。
  - 引用：实现 13 处（`src/engine/game-actions/options.ts`×4、`src/engine/game-actions/caoxiu-skills.ts`×3、`src/engine/game-actions/respond-target-pick.ts`×3 等 6 个文件）；AI 5 处（`src/engine/ai-skill-option.ts`×2、`src/engine/local-ai.ts`×2、`src/engine/ai-respond-skill-pick.ts`×1）；检查 7 处（`checks/engine/_checks-core.ts`×5、`checks/engine/_checks-spec-optional-8.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹休）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 千驹**（界曹休）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 千驹**（界曹休）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 倾袭**（界曹休）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 倾袭**（界曹休）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 倾袭**（界曹休）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界曹休（caoxiu_jie）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：千驹（`caoxiu_qianju`）、倾袭（`caoxiu_jie_qingxi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caoxiu_jie
```
