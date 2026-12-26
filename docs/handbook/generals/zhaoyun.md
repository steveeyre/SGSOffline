---
schema: 3
id: zhaoyun
name: 赵云
status: auto-draft
sourceHash: c99c9ecc147891cf8daf2f4ebbb5f69d04c8a2d552e589d0c53aef32b57a7a3a
---

# 赵云（zhaoyun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：赵云（zhaoyun）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`c99c9ecc1478`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhaoyun.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 赵云（zhaoyun） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 诈夺 | auto-draft |

## 技能组与差异

### 诈夺（zhaoyun_zhaduo）

- 赵云（zhaoyun） · `zhaoyun_zhaduo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以获得两名其他角色各一张牌，视为对其中一名角色使用一张【杀】，然后另一名角色视为对你使用一张【决斗】；在和其中一名角色的结算过程中，你视为拥有另一名角色的所有技能。
  - 引用：实现 7 处（`src/engine/turn-end-phase.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-7.ts`×7、`checks/engine/_checks-spec-optional-9.ts`×2）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 诈夺发动时机：结束阶段，可选两名其他角色各获得其一张牌，视为对其中一名使用杀，然后另一名视为对你使用决斗；在和其中一名角色结算过程中，视为拥有另一名角色的所有技能。
- 选择两名角色：优先都选敌人，各拿一张关键牌（桃/闪/装备/距离）；再决定谁吃你的杀、谁和你决斗——把更脆/缺闪者作为杀目标，把缺杀/技能对你有利者作为决斗对象。
- 借用技能：结算与杀目标时拥有另一名角色的技能，因此可刻意把有强命/卖血/防御/过牌技能的角色放在“另一名”位置，借其技能赢下当前结算；注意借来的技能只在该段结算中有效。
- 风险控制：决斗可能反伤自己，避开无双、高杀、卖血反伤（夏侯惇/曹操/法正等）敌人作为决斗方；若无牌可拿或组合会伤自己，可放弃发动；结束阶段发动不占出牌阶段，拿到的牌留到下回合。

来源：[整经·赵云〖诈夺〗技能说明（哔哩哔哩）](https://www.bilibili.com/opus/1202862280564277273)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（赵云）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 诈夺**（赵云）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 诈夺**（赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 赵云（zhaoyun）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：诈夺（`zhaoyun_zhaduo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun
```
