---
schema: 3
id: caoshuang
name: 曹爽
status: auto-draft
sourceHash: f3afabc3e830d273630fdcba289c8fad2a8f7c49e80faf65027c8ee01ca93d38
---

# 曹爽（caoshuang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：曹爽（caoshuang）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：10（长文本技能：擅专）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`f3afabc3e830`
- 同族其他技能组（技能组不同，不合并）：[谋曹爽（caoshuang_mou）](../generals/caoshuang_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 托孤**：「托孤」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 擅专**：「擅专」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 擅专**：「擅专」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 曹爽（caoshuang） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 托孤、擅专 | auto-draft |

## 技能组与差异

### 托孤（caoshuang_tuogu）

- 曹爽（caoshuang） · `caoshuang_tuogu`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当其他角色死亡时，你可以令其选择其武将牌上的一个技能（限定技、觉醒技、主公技除外），然后你依次执行以下所有项：1.失去上次以此法获得的技能；2.获得此技能。
  - 引用：实现 3 处（`src/engine/game-actions/caoshuang-skills.ts`×2、`src/engine/game-actions/dying.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-9.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

### 擅专（caoshuang_shanzhuan）

- 曹爽（caoshuang） · `caoshuang_shanzhuan`（被动技（passive）；on_damage_dealt）
  - 权威描述：①当你对其他角色造成伤害后，若其判定区没有牌，你可以将其一张牌置于其判定区，若此牌不是延时锦囊牌，则红色牌视为【乐不思蜀】，黑色牌视为【兵粮寸断】；②结束阶段，若你本回合未造成过伤害，你可以摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/caoshuang-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangyun-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-spec-optional-30.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹爽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 托孤**（曹爽）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 托孤**（曹爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 托孤**（曹爽）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **模式 · 托孤**（曹爽）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **时机 · 擅专**（曹爽）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 擅专**（曹爽）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 擅专**（曹爽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 擅专**（曹爽）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 曹爽（caoshuang）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：托孤（`caoshuang_tuogu`）、擅专（`caoshuang_shanzhuan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caoshuang
```
