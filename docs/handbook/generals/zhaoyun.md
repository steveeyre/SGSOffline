---
schema: 3
id: zhaoyun
name: 赵云
status: auto-draft
sourceHash: c99c9ecc147891cf8daf2f4ebbb5f69d04c8a2d552e589d0c53aef32b57a7a3a
---

# 赵云（zhaoyun）

## 形态详情

- 技能组：赵云（zhaoyun）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`c99c9ecc1478`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 赵云（zhaoyun） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 诈夺 | auto-draft |

### 赵云（zhaoyun）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：诈夺（`zhaoyun_zhaduo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhaoyun.json`。

## 技能组与差异

### 诈夺（zhaoyun_zhaduo）

- 赵云（zhaoyun） · `zhaoyun_zhaduo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以获得两名其他角色各一张牌，视为对其中一名角色使用一张【杀】，然后另一名角色视为对你使用一张【决斗】；在和其中一名角色的结算过程中，你视为拥有另一名角色的所有技能。
  - 引用：实现 7 处（`src/engine/turn-end-phase.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-7.ts`×7、`checks/engine/_checks-spec-optional-9.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [整经·赵云〖诈夺〗技能说明（哔哩哔哩）](https://www.bilibili.com/opus/1202862280564277273)

### 诈夺发动时机

- 结束阶段，可选两名其他角色各获得其一张牌，视为对其中一名使用杀，然后另一名视为对你使用决斗；在和其中一名角色结算过程中，视为拥有另一名角色的所有技能。（来源：[1]）

### 选择两名角色

- 优先都选敌人，各拿一张关键牌（桃/闪/装备/距离）；再决定谁吃你的杀、谁和你决斗——把更脆/缺闪者作为杀目标，把缺杀/技能对你有利者作为决斗对象。（来源：[1]）

### 借用技能

- 结算与杀目标时拥有另一名角色的技能，因此可刻意把有强命/卖血/防御/过牌技能的角色放在“另一名”位置，借其技能赢下当前结算；注意借来的技能只在该段结算中有效。（来源：[1]）

### 风险控制

- 决斗可能反伤自己，避开无双、高杀、卖血反伤（夏侯惇/曹操/法正等）敌人作为决斗方；若无牌可拿或组合会伤自己，可放弃发动；结束阶段发动不占出牌阶段，拿到的牌留到下回合。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（赵云）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 诈夺**（赵云）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 诈夺**（赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun
```
