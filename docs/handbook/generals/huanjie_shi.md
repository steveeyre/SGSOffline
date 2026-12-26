---
schema: 3
id: huanjie_shi
name: 势桓阶
status: auto-draft
sourceHash: 6dca8f459984e03bf71e664c409ebaa170837599de1ffaf37dd3600bf194f622
---

# 势桓阶（huanjie_shi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：势桓阶（huanjie_shi）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：9（变体（势））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`6dca8f459984`
- 同族其他技能组（技能组不同，不合并）：[桓阶（huanjie）](../generals/huanjie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：势桓阶 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **使用时机 · 正朔**：「正朔」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 正朔**：「正朔」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势桓阶（huanjie_shi） | 3 / male / wei | `brawl` | 辅助 / 特殊辅助 | 共谋、正朔 | auto-draft |

## 技能组与差异

### 共谋（huanjie_shi_gongmou）

- 势桓阶（huanjie_shi） · `huanjie_shi_gongmou`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以与一名其他角色交换手牌，然后你获得技能“奇策”且其获得技能“看破”直至本回合结束。
  - 引用：实现 4 处（`src/engine/game-actions/huanjie-skills.ts`×4）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zero-assert.ts`×1、`checks/modes/FightTheLandlord/_checks-ddz.ts`×1）；登记：否
- 文本一致性：一致

### 正朔（huanjie_shi_zhengshuo）

- 势桓阶（huanjie_shi） · `huanjie_shi_zhengshuo`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以令所有角色弃置所有手牌并洗牌，然后所有角色各摸四张牌。
  - 引用：实现 4 处（`src/engine/game-actions/huanjie-skills.ts`×4）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_limited-offer-check.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势桓阶）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 共谋**（势桓阶）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 正朔**（势桓阶）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 正朔**（势桓阶）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 正朔**（势桓阶）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 正朔**（势桓阶）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 势桓阶（huanjie_shi）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：势（基武将：桓阶（huanjie））
- 技能：共谋（`huanjie_shi_gongmou`）、正朔（`huanjie_shi_zhengshuo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huanjie_shi
```
