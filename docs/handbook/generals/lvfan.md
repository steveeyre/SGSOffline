---
schema: 3
id: lvfan
name: 吕范
status: auto-draft
sourceHash: c4cedd9863ab2753af098e76c4a0e3ba93efea80468148c64a3d61d7fe1c0d14
---

# 吕范（lvfan）

## 形态详情

- 技能组：吕范（lvfan）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`c4cedd9863ab`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吕范（lvfan） | 3 / male / wu | `brawl` | 牌差 / 多摸牌 | 调度、典财 | auto-draft |

### 吕范（lvfan）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：调度（`lvfan_diaodu`）、典财（`lvfan_diancai`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvfan.json`。

## 技能组与差异

### 调度（lvfan_diaodu）

- 吕范（lvfan） · `lvfan_diaodu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段开始时，你可以获得距离1以内的一名角色装备区里的一张牌，将此牌交给另一名角色，然后该角色可以使用此牌。若其使用，则你摸一张牌，否则其摸一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-asks.ts`×4、`src/engine/game-actions/skill-response.ts`×2、`src/engine/turn-action-phase.ts`×2 等 4 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-3.ts`×7、`checks/engine/_checks-spec-optional-12.ts`×2、`checks/engine/_checks-spec-optional-11.ts`×1）；登记：否
- 文本一致性：一致

### 典财（lvfan_diancai）

- 吕范（lvfan） · `lvfan_diancai`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的出牌阶段结束时，若你本阶段失去过至少体力值数张牌，你可以将手牌摸至体力上限（至多摸至五）。若如此做，你可以发动一次“调度”。
  - 引用：实现 5 处（`src/engine/turn-manager.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3.ts`×3、`checks/engine/_checks-spec-optional-11.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [忠笃亮直——吕范调度典财攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/guide-info-95.html)
- [2] [吕范调度移动装备与典财补牌评析（站点：网易订阅）](https://www.163.com/dy/article/KSGLG5UK0546I6UX.html)

### 调度

- 出牌阶段开始时，获得距离 1 以内一名角色装备区里的一张牌，交给另一名角色；武器优先给短手菜刀，防具、坐骑优先给己方集火点。（来源：[1]）
- 调度给牌后，被交给的角色可以使用此牌；其使用则你摸一张牌，不使用则其摸一张牌，无论如何都有一方补牌；优先抢敌方关键 +1 马、防具这类关键装备。（来源：[1]）
- 调度发动时机在出牌阶段开始时，先移装备再出牌；距离 1 以内没有合适目标时不要空发，留到有装备可移时再用。（来源：[1]）
- 调度只能移动一张牌、不能交换；拿敌方关键装备约等于给对方制衡一张牌，但关键 +1 马与防具的价值高于一张未知牌，必要时仍应拆走。（来源：[2]）

### 典财

- 其他角色出牌阶段结束时，若你本阶段失去过至少体力值数张牌，可将手牌摸至体力上限（至多五张）；触发后还可以再发动一次调度。（来源：[1]）

### 典财安全线

- 为凑失去牌数可适度用牌，但别把闪、桃等防御牌打空；本阶段没有失去足够牌时不要硬凑，回合外先保手牌防御。（来源：[1]）

### 调度与凌统、孙尚香、二张等装备流队友配合收益翻倍

- 队友上装备后移走再循环，注意给队友留可用装备。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吕范）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 调度**（吕范）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **目标 · 调度**（吕范）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 典财**（吕范）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvfan
```
