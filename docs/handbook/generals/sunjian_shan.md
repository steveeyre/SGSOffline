---
schema: 3
id: sunjian_shan
name: 闪孙坚
status: auto-draft
sourceHash: 20626f378e56b7514e8c996155eccff1b9f6885701a5194639a8108712f99ece
---

# 闪孙坚（sunjian_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪孙坚（sunjian_shan）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：11（变体（闪）；长文本技能：绝烈）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`20626f378e56`
- 同族其他技能组（技能组不同，不合并）：[孙坚 / 界孙坚（sunjian）](../generals/sunjian&sunjian_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 平讨**：「平讨」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **转化优先级 · 平讨**：「平讨」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 绝烈**：「绝烈」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 绝烈**：「绝烈」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪孙坚（sunjian_shan） | 4 / male / wu | `brawl` | 菜刀 / 强中 | 平讨、绝烈 | auto-draft |

## 技能组与差异

### 平讨（sunjian_shan_pingtao）

- 闪孙坚（sunjian_shan） · `sunjian_shan_pingtao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色选择一项：1.其交给你一张牌，然后你本回合使用的下一张【杀】可以多指定一个目标；2.你视为对其使用一张【杀】。
  - 引用：实现 5 处（`src/engine/game-actions/wangyun-zu-skills.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 11 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_checks-ai.ts`×1）；登记：是
- 文本一致性：一致

### 绝烈（sunjian_shan_juelie）

- 闪孙坚（sunjian_shan） · `sunjian_shan_juelie`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定目标后，你可以弃置一至五张牌，令目标角色弃置等量的牌，比较两组牌的牌型：同花顺＞四条＞葫芦＞同花＞顺子＞三条＞两对＞一对＞高牌。若你的牌型较大，此【杀】伤害 +1；相同，你摸一张牌。若你因此【杀】杀死一名角色，你将手牌摸至体力上限。
  - 引用：实现 7 处（`src/engine/game-actions/wangyun-zu-skills.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/sunjian-shan-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-1221.ts`×2、`checks/engine/_checks-skills-4b.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪孙坚）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 平讨**（闪孙坚）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 平讨**（闪孙坚）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 平讨**（闪孙坚）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 绝烈**（闪孙坚）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 绝烈**（闪孙坚）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪孙坚（sunjian_shan）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：闪（基武将：孙坚（sunjian））
- 技能：平讨（`sunjian_shan_pingtao`）、绝烈（`sunjian_shan_juelie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunjian_shan
```
