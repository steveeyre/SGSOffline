---
schema: 3
id: zhanghe_shan
name: 闪张郃
status: auto-draft
sourceHash: 7fabb310c86f4607961cbffd87df6d562c10249aaea58f471b27ba42d80b99ff
---

# 闪张郃（zhanghe_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪张郃（zhanghe_shan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：11（变体（闪））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7fabb310c86f`
- 同族其他技能组（技能组不同，不合并）：[SP张郃（zhanghe_sp）](../generals/zhanghe_sp.md)、[界张郃（zhanghe_jie）](../generals/zhanghe_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 穷途**：「穷途」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 穷途**：「穷途」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **转化优先级 · 先著**：「先著」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 先著**：「先著」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪张郃（zhanghe_shan） | 4 / male / qun | `brawl` | 防御 / 团队保护 | 穷途、先著 | auto-draft |

## 技能组与差异

### 穷途（zhanghe_shan_qiongtu）

- 闪张郃（zhanghe_shan） · `zhanghe_shan_qiongtu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：群势力技，每回合限一次，你可视为使用一张【无懈可击】并摸一张牌。若此【无懈可击】生效，你将被响应牌置于你的武将牌上，否则，你将势力变更至魏，并获得武将牌上的所有牌。
  - 引用：实现 4 处（`src/engine/card-utils.ts`×2、`src/engine/game-actions/respond-batch.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai.ts`×4）；检查 4 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 先著（zhanghe_shan_xianzhu）

- 闪张郃（zhanghe_shan） · `zhanghe_shan_xianzhu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：魏势力技，出牌阶段每个类型限一次，你可以弃置一张非伤害牌，视为使用一张不计入次数限制的【杀】。若此【杀】造成伤害，你可使用本次弃置的牌。
  - 引用：实现 3 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-3b.ts`×5、`checks/engine/_checks-core.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪张郃）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 穷途**（闪张郃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 穷途**（闪张郃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 穷途**（闪张郃）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 先著**（闪张郃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 先著**（闪张郃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 先著**（闪张郃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 先著**（闪张郃）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪张郃（zhanghe_shan）

- 定位：防御 / 团队保护
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：闪（未找到同名基武将，按独立卡处理）
- 技能：穷途（`zhanghe_shan_qiongtu`）、先著（`zhanghe_shan_xianzhu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghe_shan
```
