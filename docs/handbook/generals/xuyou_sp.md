---
schema: 3
id: xuyou_sp
name: SP许攸
status: auto-draft
sourceHash: 260a8e7ffb4637561c2314a7f00c5d637d00e4b9ee7c4ca8dfd5253edc7cc2b4
---

# SP许攸（xuyou_sp）

## 形态详情

- 技能组：SP许攸（xuyou_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：13（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`260a8e7ffb46`
- 同族其他技能组（技能组不同，不合并）：[许攸（xuyou）](../generals/xuyou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP许攸（xuyou_sp） | 3 / male / wei | `brawl` | 菜刀 / 多刀 | 离叛、轻袭、烬灭 | auto-draft |

### SP许攸（xuyou_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：许攸（xuyou））
- 技能：离叛（`xuyou_sp_lipan`）、轻袭（`xuyou_sp_qingxi`）、烬灭（`xuyou_sp_jinmie`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xuyou_sp.json`。

## 技能组与差异

### 离叛（xuyou_sp_lipan）

- SP许攸（xuyou_sp） · `xuyou_sp_lipan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束时，你可以变更势力，然后摸X张牌并执行一个额外的出牌阶段，此阶段结束时，所有势力与你相同的角色依次可以将一张牌当【决斗】对你使用（X为势力与你相同的其他角色数）。
  - 引用：实现 3 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/skill-response.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-spec-optional-26.ts`×2、`checks/engine/_checks-ai-legality.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 轻袭（xuyou_sp_qingxi）

- SP许攸（xuyou_sp） · `xuyou_sp_qingxi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：群势力技，出牌阶段对每名角色限一次，你可以选择一名手牌数小于你的角色，你将手牌数弃至与其相同，然后视为对其使用一张无次数距离限制的刺【杀】。
  - 引用：实现 6 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 8 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai-play.ts`×3、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 5 处（`checks/engine/_legal-check.ts`×3、`checks/engine/_checks-ai-legality.ts`×1、`checks/engine/_checks-ai.ts`×1）；登记：是
- 文本一致性：一致

### 烬灭（xuyou_sp_jinmie）

- SP许攸（xuyou_sp） · `xuyou_sp_jinmie`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：魏势力技，出牌阶段限一次，你可以选择一名手牌数大于你的角色，视为你对其使用一张无次数距离限制的火【杀】，此牌造成伤害后，你将其手牌弃至与你相同。
  - 引用：实现 7 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/game-actions/skill-asks-branches.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_legal-check.ts`×2）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [江山如故承许攸离叛轻袭烬灭技能评析（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/833328100469112856)
- [2] [江山如故承新将许攸技能中英对照（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/829269781556232231)

### 离叛

- 回合结束时可以变更势力，然后摸 X 张牌并执行一个额外的出牌阶段；此阶段结束时，所有势力与你相同的角色依次可以将一张牌当【决斗】对你使用（X 为势力与你相同的其他角色数）。（来源：[1]）
- 离叛在回合结束时结算，额外出牌阶段可再发动一次势力技能；摸牌发生在回合结束，别把它当作回合内过牌。（来源：[2]）
- 轻袭目标必须手牌数小于你；手牌数高于你的角色优先，弃牌后双方牌面持平，残局可借离叛补牌再发动。（来源：[2]）

### 补牌分配

- 离叛摸牌数等于同势力其他角色数；回合结束切换势力相当于闭月补牌，可与轻袭、烬灭联动补回弃牌代价。（来源：[1]）

### 离叛后半段是负面效果

- 同势力角色可把一张牌当决斗对你用；仅为多摸几张牌就切到敌人扎堆的势力，容易被决斗集火，选势力前先清点敌我势力分布。（来源：[1]）

### 轻袭

- 群势力技，出牌阶段对每名角色限一次，选择一名手牌数小于你的角色，将手牌数弃至与其相同，然后视为对其使用一张无次数距离限制的刺【杀】。（来源：[1]）
- **发动时机**：每名角色限一次，通常先压手牌数较多的角色，再打手牌少的目标；刺杀命中后对方用闪需再弃一张手牌，强命效果可观。（来源：[1]）
- **转化优先级**：轻袭不耗实体杀；弃牌代价是把手牌弃到与目标持平，低手牌状态发动收益更高。（来源：[1]）

### 烬灭

- 魏势力技，出牌阶段限一次，选择一名手牌数大于你的角色，视为对其使用一张无次数距离限制的火【杀】；此牌造成伤害后，将其手牌弃至与你相同。（来源：[1]）
- **发动时机**：烬灭要放大弃牌收益需自己处于低手牌状态；目标手牌中的闪较多时，贯石斧这类弃牌强命装备能强化烬灭。（来源：[1]）
- **转化优先级**：烬灭转化出的是火杀，无次数距离限制；实体火杀优先留作其他用途，烬灭留给牌差最大的敌方核心。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP许攸）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 离叛**（SP许攸）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 轻袭**（SP许攸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 轻袭**（SP许攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 轻袭**（SP许攸）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 轻袭**（SP许攸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 烬灭**（SP许攸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 烬灭**（SP许攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 烬灭**（SP许攸）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 烬灭**（SP许攸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuyou_sp
```
