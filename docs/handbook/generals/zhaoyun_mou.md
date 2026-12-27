---
schema: 3
id: zhaoyun_mou
name: 谋赵云
status: auto-draft
sourceHash: 7f225ab3e805a5526b3c2021486989b76ea388f1e038fbc8e85e79f8e5c0bc20
---

# 谋赵云（zhaoyun_mou）

## 形态详情

- 技能组：谋赵云（zhaoyun_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（变体（谋）；长文本技能：积著）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`7f225ab3e805`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋赵云（zhaoyun_mou） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 龙胆、积著 | auto-draft |

### 谋赵云（zhaoyun_mou）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：赵云（zhaoyun））
- 技能：龙胆（`zhaoyun_mou_longdan`）、积著（`zhaoyun_mou_jizhu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhaoyun_mou.json`。

## 技能组与差异

### 龙胆（zhaoyun_mou_longdan）

- 谋赵云（zhaoyun_mou） · `zhaoyun_mou_longdan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，你可以将【杀】【闪】当【杀】【闪】使用或打出并摸一张牌；你参与“协力”每亮出过四张牌，可在上方一处描述中增添一种基本牌牌名。
  - 引用：实现 8 处（`src/engine/game-actions/coop-new-skills.ts`×6、`src/engine/game-actions/dodge-response.ts`×1、`src/engine/game-actions/zhaoyun-mou-skills.ts`×1）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-coop-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 积著（zhaoyun_mou_jizhu）

- 谋赵云（zhaoyun_mou） · `zhaoyun_mou_jizhu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可与一名其他角色“协力”：若“协力”牌数量大于3，你对一名角色造成1点伤害；否则你将“协力”牌中一种牌名的所有牌置为“积著”牌。你的出【杀】次数+X（X为“积著”牌名数），且“积著”牌可用于“协力”。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/coop-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-coop-new-generals.ts`×5）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [史上最强白票武将谋赵云？强度配得上两万多历练值吗？（站点：哔哩哔哩）](https://www.bilibili.com/opus/712063319668686853)
- [2] [龙胆/谋赵云（站点：三国杀移动版WIKI）](https://wiki.biligame.com/msgs/%E9%BE%99%E8%83%86/%E8%B0%8B%E8%B5%B5%E4%BA%91)
- [3] [三国杀【谋赵云】技能描述调整（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/news-detail-1505.html)

### 龙胆

- 每回合限一次，你可以将【杀】【闪】当【杀】【闪】使用或打出并摸一张牌；参与协力每亮出过四张牌，可在龙胆描述中增添一种基本牌牌名。（来源：[1]）
- 初级龙胆相当于在标赵云杀闪互转基础上加摸一张牌；协力成功后可拥有任意转化基本牌的功能和不低的过牌能力，整局思路要围绕如何让协力稳定成功展开。（来源：[1]）
- 剩余可用X次（X初始为1且最大为3，每名角色回合结束后X加1），可将【杀】当【闪】、【闪】当普通【杀】使用或打出，若以此法使用牌则摸一张牌。（来源：[3]）

### 使用时机

- 协力最容易实现的是使用或打出的牌包含四种花色，其次是摸牌数量不小于8；可借转化牌把难出的方块、红桃牌打出来凑齐花色。（来源：[1]）

### 补牌分配

- 协力对象尽量选离自己较近的下家，以延长协力有效期，回合外可以印桃救队友；注意摸牌数条件不包括特殊方式获得的牌（如检索牌、判定牌），避免选错协力目标导致协力失败。（来源：[1]）

### 龙胆为蓄力型转化技

- 一名角色回合结束后获得蓄力点，消耗一点蓄力可将【杀】当【闪】、【闪】当普通【杀】使用或打出，以此法使用牌结算完毕后摸一张牌。（来源：[2]）

### 其他要点

- 参与的协力每亮出过四张牌，可在转化描述中增添一种基本牌牌名；定位为攻防、过牌型武将。（来源：[2]）

### 积著

- 准备阶段可与一名其他角色协力；协力成功后龙胆可强化为基本牌当任意基本牌使用或打出，转化后摸牌。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋赵云）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 龙胆**（谋赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 龙胆**（谋赵云）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 积著**（谋赵云）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_mou
```
