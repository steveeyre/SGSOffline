---
schema: 3
id: sunchen
name: 孙綝
status: auto-draft
sourceHash: 54eec354985e932556da22855a1de0c49e4b2ea89a843408fc5b91021151424b
---

# 孙綝（sunchen）

## 形态详情

- 技能组：孙綝（sunchen）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`54eec354985e`
- 同族其他技能组（技能组不同，不合并）：[势孙綝（sunchen_shi）](../generals/sunchen_shi.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙綝（sunchen） | 4 / male / wu | `brawl` | 直伤 / 技能直伤 | 自固、作威 | auto-draft |

### 孙綝（sunchen）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：自固（`sunchen_zigu`）、作威（`sunchen_zuowei`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunchen.json`。

## 技能组与差异

### 自固（sunchen_zigu）

- 孙綝（sunchen） · `sunchen_zigu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，选择自己或一名装备区里有牌的其他角色，你获得其装备区里的一张牌。若你手牌中没有此次以此法获得的其他角色的装备牌，你摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/hand-tendency.ts`×1、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-1b.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

### 作威（sunchen_zuowei）

- 孙綝（sunchen） · `sunchen_zuowei`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用牌时，若你的手牌数：大于X，你可以令此牌不能被响应；等于X，你可以对一名其他角色造成1点伤害；小于X，你可以摸两张牌且本回合不能再发动此项效果（X为你装备区里的牌数，至少为1）。
  - 引用：实现 5 处（`src/engine/game-actions/card-use.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/direct-damage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [绕庭之鸦：孙綝自固作威攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mobile=no&mod=viewthread&ordertype=1&tid=1558181)
- [2] [孙綝武将资料与技能说明（站点：千岛卡牌库）](https://qiandao.com/spu?id=734974560541183391)

### 自固

- 出牌阶段限一次，弃置一张牌，选择自己或一名装备区里有牌的其他角色，获得其装备区里的一张牌；若手牌中没有此次以此法获得的其他角色装备牌，摸一张牌。（来源：[1]）
- 自固是回合内唯一的装备调度手段，拿到装备牌后堆高装备区牌数，才能让作威的强中、直伤条件更容易凑出。（来源：[2]）
- 自固没拿到其他角色装备牌时会补一张牌，牌差偏保守；不要为拿牌把自己的防御垫出去。（来源：[2]）

### 发动时机

- 回合内先开自固调整装备区牌数与手牌数，再接杀和锦囊触发作威；优先拆敌方关键武器、防具、坐骑。（来源：[1]）

### 代价取舍

- 自固弃的一张牌优先用卡手的废基本牌或废锦囊；闪、桃、无懈等防御牌保留。（来源：[1]）

### 作威

- 回合内使用牌时，手牌数大于 X 可令此牌不能被响应；等于 X 可对一名其他角色造成 1 点伤害；小于 X 可摸两张牌且本回合此项效果失效（X 为装备区牌数，至少为 1）。（来源：[1]）

### 补牌分配

- 小于 X 摸到的两张牌用于把手牌数抬到等于或大于 X，循环触发直伤和强中；手牌厚度不足时留防御，不要为叠条件把闪桃打空。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙綝）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 自固**（孙綝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 自固**（孙綝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 自固**（孙綝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 作威**（孙綝）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunchen
```
