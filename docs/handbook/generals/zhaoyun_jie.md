---
schema: 3
id: zhaoyun_jie
name: 界赵云
status: auto-draft
sourceHash: e6681733e35882c208ad1503f5a054bc437d0ffd369ab3a9c71743df7ccac204
---

# 界赵云（zhaoyun_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界赵云（zhaoyun_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e6681733e358`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 竭战**：「竭战」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 竭战**：「竭战」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 龙烬**：「龙烬」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界赵云（zhaoyun_jie） | 4 / male / shu | `brawl` | 防御 / 肉盾 | 竭战、龙烬 | auto-draft |

## 技能组与差异

### 竭战（zhaoyun_jiezhan）

- 界赵云（zhaoyun_jie） · `zhaoyun_jie_jiezhan`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的出牌阶段开始时，若其在你攻击范围内，你可以摸一张牌，然后其视为对你使用一张无距离限制的普通【杀】（计入【杀】的使用次数）。
  - 引用：实现 5 处（`src/engine/game-actions/zhaoyun-jie-skills.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-23.ts`×2、`checks/engine/_checks-zhaoyun-jie.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 龙烬（zhaoyun_longjin）

- 界赵云（zhaoyun_jie） · `zhaoyun_jie_longjin`（awakened；濒死时（on_dying））
  - 权威描述：觉醒技，当你进入濒死状态时，你将体力回复至2点，此后的五个回合，你视为拥有技能“龙胆”和“冲阵”，且你计算与其他角色的距离视为1。
  - 引用：实现 2 处（`src/engine/game-actions/zhaoyun-jie-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界赵云）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 竭战**（界赵云）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 竭战**（界赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 竭战**（界赵云）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 龙烬**（界赵云）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 龙烬**（界赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 龙烬**（界赵云）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **回复 · 龙烬**（界赵云）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界赵云（zhaoyun_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：赵云（zhaoyun））
- 副标签：菜刀/加伤
- 技能：竭战（`zhaoyun_jie_jiezhan`）、龙烬（`zhaoyun_jie_longjin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_jie
```
