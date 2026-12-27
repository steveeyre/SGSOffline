---
schema: 3
id: sunluyu
name: 孙鲁育
status: auto-draft
sourceHash: 4d0f01b676c9b3bc30083735b90d3abba77d1782435871f887f979f5690f8edc
---

# 孙鲁育（sunluyu）

## 形态详情

- 技能组：孙鲁育（sunluyu）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：11（无检查引用：☆止息）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`4d0f01b676c9`
- 同族其他技能组（技能组不同，不合并）：[SP孙鲁育（sunluyu_sp）](../generals/sunluyu_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙鲁育（sunluyu） | 3 / female / wu | `brawl` | 控制 / 限制出牌 | 魅步、穆穆、☆止息 | auto-draft |

### 孙鲁育（sunluyu）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：魅步（`sunluyu_meibu`）、穆穆（`sunluyu_mumu`）、☆止息（`sunluyu_zhixi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunluyu.json`。

## 技能组与差异

### 魅步（sunluyu_meibu）

- 孙鲁育（sunluyu） · `sunluyu_meibu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的出牌阶段开始时，若你在其攻击范围内，你可以弃置一张牌，令该角色本阶段视为拥有技能“止息”。若你以此法弃置的牌不为【杀】或黑色锦囊牌，其本阶段计算与你的距离视为1。
  - 引用：实现 7 处（`src/engine/game-actions/responses/control.ts`×3、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zero-assert.ts`×3）；登记：否
- 文本一致性：一致

### 穆穆（sunluyu_mumu）

- 孙鲁育（sunluyu） · `sunluyu_mumu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以选择一项：1.弃置场上的一张装备牌；2.获得场上的一张防具牌且你本阶段不能使用或打出【杀】。
  - 引用：实现 10 处（`src/engine/game-actions/responses/control.ts`×4、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/sunluyu-skills.ts`×2 等 5 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-zero-assert.ts`×6、`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-ai-legality.ts`×1）；登记：否
- 文本一致性：一致

### ☆止息（sunluyu_zhixi）

- 孙鲁育（sunluyu） · `sunluyu_zhixi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你的出牌阶段内使用第X张牌后，或使用锦囊牌结算结束后，你本阶段不能再使用牌（X为你的体力值）。
  - 引用：实现 2 处（`src/engine/game-actions/expansion-cards.ts`×1、`src/engine/game-actions/skill-side-effects.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [止战止息——新版孙鲁育攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/guide-info-78.html)
- [2] [三国杀:孙鲁育 武将词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%AD%99%E9%B2%81%E8%82%B2)
- [3] [三国杀:游戏里控制欲最强的女人！小虎现状究竟如何？（站点：网易订阅）](https://www.163.com/dy/article/KRC9F8T20546I6UX.html)

### 魅步转化优先级

- 其他角色出牌阶段开始时，若你在其攻击范围内，可弃一张牌令其本阶段视为拥有止息；弃非杀、非黑色锦囊牌时，其本阶段与你距离视为1。优先用冗余牌触发，想保住距离联动就别弃杀和黑色锦囊。（来源：[1]）

### 魅步代价取舍

- 回合外防御靠弃牌止息，注意手里留一张可弃的冗余牌；别把闪、桃等防御关键牌弃掉，止息只限制其本阶段用牌次数，不消耗自己手上的牌。（来源：[1]）

### 穆穆代价取舍

- 出牌阶段开始二选一：弃置场上一张装备牌，或获得场上一张防具牌（本阶段不能使用或打出杀）；拆敌方关键装备（+1马、武器）优先；拿防具则本阶段放弃输出，需要补刀的回合不要选获防具。（来源：[1]）

### 魅步

- 魅步是回合外防御技，让过牌一般的对手头疼；对+1马的获取要谨慎，因为魅步发动前提是你在其攻击范围内，装备位置与距离关系要先算清。（来源：[2]）
- 魅步在对方能打得到你时才发动；弃牌不为杀或黑锦囊时双方距离视为1，可借此拉近与下家队友的配合距离，出牌前先确认自己的攻击位置。（来源：[3]）

### 穆穆

- 穆穆是博弈技能，按场上局面和手牌决定拆装备还是拿防具；拆敌方进攻装备保护队友，抢防具自保，但拿防具的回合不再出杀，别把防守和输出混在同一回合。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙鲁育）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 魅步**（孙鲁育）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 魅步**（孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 魅步**（孙鲁育）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 魅步**（孙鲁育）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 魅步**（孙鲁育）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 穆穆**（孙鲁育）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 穆穆**（孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · ☆止息**（孙鲁育）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunluyu
```
