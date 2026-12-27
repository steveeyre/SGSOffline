---
schema: 3
id: sunshao
name: 孙邵
status: auto-draft
sourceHash: 36310d7c189b872651705a09419bddbd29cfd7980ac4ab7ebd72a970b67a38a2
---

# 孙邵（sunshao）

## 形态详情

- 技能组：孙邵（sunshao）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：3 条操作逻辑
- 本文件源哈希：`36310d7c189b`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙邵（sunshao） | 3 / male / wu | `brawl` | 辅助 / 主动补牌 | 弼政、佚典 | auto-draft |

### 孙邵（sunshao）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：辅助/进攻辅助、辅助/条件补牌
- 技能：弼政（`sunshao_bizheng`）、佚典（`sunshao_yidian`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunshao.json`。

## 技能组与差异

### 弼政（sunshao_bizheng）

- 孙邵（sunshao） · `sunshao_bizheng`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段结束时，你可以令一名其他角色摸两张牌，然后你与其之中手牌数大于体力上限的角色弃置两张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-asks.ts`×2、`src/engine/turn-phase-flow.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3.ts`×5）；登记：否
- 文本一致性：一致

### 佚典（sunshao_yidian）

- 孙邵（sunshao） · `sunshao_yidian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用基本牌或普通锦囊牌指定目标后，若弃牌堆中没有与之牌名相同的牌，你可以额外选择一个目标。
  - 引用：实现 3 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/skill-response.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-3.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [4399三国杀OL 四弼系列武将:孙邵攻略（站点：4399游戏吧）](https://my.4399.com/yxcqsj/ziliao/36837/)

### 弼政代价取舍

- 摸牌阶段结束时令一名其他角色摸两张牌，然后你与其之中手牌数大于体力上限的角色弃两张牌；手牌数等于或小于体力上限不弃，弃牌可弃装备牌；先看双方手牌量再发动，别让自己或队友被迫弃关键牌。（来源：[1]）

### 弼政补牌分配

- 目标不能是自己；优先把摸牌补给水手缺口大的队友；弃牌可弃装备，配合能触发落英、甚贤等技能的队友时留意弃牌去向。（来源：[1]）

### 佚典

- 使用基本牌或普通锦囊指定目标后，若弃牌堆无同名牌，可额外选一个目标（无视距离）；先记弃牌堆牌名，冷门牌第一次使用最容易触发双目标。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙邵）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 弼政**（孙邵）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **代价 · 弼政**（孙邵）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 佚典**（孙邵）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunshao
```
