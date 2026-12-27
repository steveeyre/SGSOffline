---
schema: 3
id: simayi_shen
name: 神司马懿
status: auto-draft
sourceHash: 90335159c7a75d2e45d2fff35ec530d0c0d19775ae1a83a14db85eeea0b05814
---

# 神司马懿（simayi_shen）

## 形态详情

- 技能组：神司马懿（simayi_shen）
- 定位：牌差 / 需牌
- 合并形态数：1
- 审校优先级：15（变体（神）；无检查引用：忍戒；无检查引用：拜印）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`90335159c7a7`
- 同族其他技能组（技能组不同，不合并）：[司马懿 / 司马懿-竞（simayi）](../generals/simayi&simayi_jing.md)、[闪司马懿（simayi_shan）](../generals/simayi_shan.md)、[SP司马懿（simayi_sp）](../generals/simayi_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神司马懿（simayi_shen） | 4 / male / wei | `brawl` | 牌差 / 需牌 | 忍戒、拜印、连破 | auto-draft |

### 神司马懿（simayi_shen）

- 定位：牌差 / 需牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：神（基武将：司马懿（simayi））
- 副标签：控制/限制出牌、额外摸牌、收割残血
- 技能：忍戒（`simayi_shen_renjie`）、拜印（`simayi_shen_baiyin`）、连破（`simayi_shen_lianpo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/simayi_shen.json`。

## 技能组与差异

### 忍戒（simayi_shen_renjie）

- 神司马懿（simayi_shen） · `simayi_shen_renjie`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你受到伤害后，或于弃牌阶段弃置手牌后，你获得X个“忍”（X为伤害值或弃置的手牌数）。
  - 引用：实现 2 处（`src/engine/game-actions/simayi-shen-skills.ts`×1、`src/engine/turn-discard-phase.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 拜印（simayi_shen_baiyin）

- 神司马懿（simayi_shen） · `simayi_shen_baiyin`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若“忍”的数量不小于4，你减1点体力上限，然后获得技能“极略”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 连破（simayi_shen_lianpo）

- 神司马懿（simayi_shen） · `simayi_shen_lianpo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的回合结束时，若你本回合杀死过角色，你可以执行一个额外的回合。
  - 引用：实现 5 处（`src/engine/turn-advance.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/special.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-2b.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [神司马懿技能介绍与玩法（站点：三国杀移动版官网）](https://wwwtest.sanguosha.cn/hero-detail-146.html)
- [2] [神司马懿觉醒后极略组合与运营评析（站点：网易订阅）](https://www.163.com/dy/article/KQGKG94H0546I6UX.html)
- [3] [神司马懿内奸视角攻略（原贴吧精品）（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/330108429002995289)

### 忍戒（锁定技）

- 受到伤害后，或于弃牌阶段弃置手牌后，获得 X 个“忍”标记（X 为伤害值或弃置的手牌数）；标记是拜印觉醒和极略的资源。（来源：[1]）

### 卖血安全线

- 可适当主动放弃防御吃 AOE 或单体伤害攒标记，加快觉醒速度；但本身是摸牌白，血线不能压得太低，关键回合留好闪、桃。（来源：[1]）

### 代价取舍

- 弃牌阶段弃置的手牌也能转化为忍标记；弃牌先丢无关废牌和小点牌，闪、桃、无懈等防御牌不能动；觉醒前标记珍贵，不要为小事乱用极略。（来源：[1]）

### 拜印

- 准备阶段若忍标记不少于 4，减 1 点体力上限并获得极略；连破：本回合杀死过角色后，该角色回合结束时可执行一个额外回合，先压血线逐个击破，不必一口气消灭所有敌人。（来源：[1]）

### 忍戒

- 忍戒是标记唯一来源，卖血和弃牌两条路都要规划；觉醒前靠弃牌阶段多弃废牌攒标记，不要把防御牌垫进去。（来源：[2]）

### 其他要点

- 极略每个动作都消耗标记，鬼才只在判闪电、兵乐等关键时刻打；标记过多时也可移去标记摸牌制衡，避免资源浪费。（来源：[2]）
- 标记同时限制了技能使用，神司马不能乱管闲事；回合外没有反馈和补牌，卖血要留有余地。（来源：[3]）
- 发动鬼才这类技能要消耗手牌，会连带减少下次弃牌获得的忍标记，因此非关键时刻不要交牌改判。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神司马懿）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 忍戒**（神司马懿）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 忍戒**（神司马懿）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 拜印**（神司马懿）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 连破**（神司马懿）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=simayi_shen
```
