---
schema: 3
id: wangyuanji
name: 王元姬
status: auto-draft
sourceHash: 6a61f3da1ad510c6df670005ab9cf1dd42fd002f2b8092b572287e235e1ce8b3
---

# 王元姬（wangyuanji）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：王元姬（wangyuanji）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：8（长文本技能：识预）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6a61f3da1ad5`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 率俭**：「率俭」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 率俭**：「率俭」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王元姬（wangyuanji） | 3 / female / wei | `brawl` | 控制 / 影响手牌 | 识预、率俭 | auto-draft |

## 技能组与差异

### 识预（wangyuanji_shiyu）

- 王元姬（wangyuanji） · `wangyuanji_shiyu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮限一次，其他角色的回合开始时，你可以猜测其本回合使用的牌的类别，然后本回合结束时，你获得其X张牌并防止其本轮下一次对你造成的伤害（X为你猜对的类别数），然后你与其各对对方造成猜错数次1点伤害。若你均猜对，本轮此技能发动次数上限+1。
  - 引用：实现 2 处（`src/engine/game-actions/wangyuanji-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 率俭（wangyuanji_shuaijian）

- 王元姬（wangyuanji） · `wangyuanji_shuaijian`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：回合开始时或结束时，你可以令一名手牌区/装备区里牌数为全场最多的角色将此区域内的牌数弃置至不为全场最多，然后令一名角色摸弃牌数张牌/回复弃牌数点体力。
  - 引用：实现 4 处（`src/engine/game-actions/wangyuanji-skills.ts`×3、`src/engine/activation-preselect.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_checks-spec-optional-18.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王元姬）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 识预**（王元姬）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 识预**（王元姬）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **边界 · 识预**（王元姬）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 率俭**（王元姬）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 率俭**（王元姬）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 率俭**（王元姬）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 王元姬（wangyuanji）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：识预（`wangyuanji_shiyu`）、率俭（`wangyuanji_shuaijian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangyuanji
```
