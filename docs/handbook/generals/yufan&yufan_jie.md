---
schema: 3
id: yufan
name: 虞翻 / 界虞翻
status: auto-draft
sourceHash: 9dbcd3d97cb7a6c3a72544af134814b9fde5698926c131ee915cf0ddfebce808
---

# 虞翻 / 界虞翻（yufan）

## 形态详情

- 技能组：虞翻（yufan）、界虞翻（yufan_jie）
- 定位：牌差 / 利用废牌；直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`9dbcd3d97cb7`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 虞翻（yufan） | 3 / male / wu | `balance`、`balance_ext` | 牌差 / 利用废牌 | 纵玄、直言 | auto-draft |
| 界虞翻（yufan_jie） | 3 / male / wu | `brawl` | 直伤 / 技能直伤 | 纵玄、直言 | auto-draft |

### 虞翻（yufan）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：纵玄（`yufan_zongxuan`）、直言（`yufan_zhiyan`）

### 界虞翻（yufan_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：虞翻（yufan））
- 技能：纵玄（`yufan_jie_zongxuan`）、直言（`yufan_jie_zhiyan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/yufan.json`。

## 技能组与差异

### 纵玄（yufan_zongxuan）

- 界虞翻（yufan_jie） · `yufan_jie_zongxuan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你距离1以内角色的牌每回合第一次因弃置而置入弃牌堆时，你可以将其中若干张牌置于牌堆顶。
  - 引用：实现 7 处（`src/engine/game-actions/damage-triggers.ts`×5、`src/engine/game-actions/respond-target-pick.ts`×2）；AI 4 处（`src/engine/ai-respond-skill-pick.ts`×2、`src/engine/local-ai.ts`×2）；检查 17 处（`checks/engine/_checks-skills-1b.ts`×11、`checks/engine/_checks-skills-2.ts`×4、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 虞翻（yufan） · `yufan_zongxuan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你的牌因弃置而置入弃牌堆时，你可以将其中若干张牌置于牌堆顶。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1b.ts`×5、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 直言（yufan_zhiyan）

- 界虞翻（yufan_jie） · `yufan_jie_zhiyan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你距离1以内角色的结束阶段，你可以令一名角色摸一张牌并展示之，若此牌为装备牌，则其使用此牌并回复1点体力，否则若其体力值不等于你，其失去1点体力。
  - 引用：实现 12 处（`src/engine/game-actions/respond-target-pick.ts`×5、`src/engine/turn-end-phase.ts`×5、`src/engine/game-actions/respond-confirm.ts`×2）；AI 4 处（`src/engine/ai-respond-targets.ts`×2、`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-otherwise.ts`×1 等 4 个文件）；登记：否
- 虞翻（yufan） · `yufan_zhiyan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以令一名角色摸一张牌并展示之，若此牌为装备牌，其使用此牌并回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/respond-confirm.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-core.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [武将排位全析——界虞翻（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=1443011)
- [2] [三国杀一将成名：虞翻纵玄与直言技能解析（站点：一将成名资料站）](https://sanguosha.youxi.com/211282862/211290418/211372795.html)
- [3] [【界虞翻前瞻】不要的手牌请不要乱扔（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1372109-1-1.html)
- [4] [【微妙玄通】狂直之士——武将虞翻使用心得攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=160158)

### 形态差异

- 原版纵玄只处理自己弃置入堆的牌；界版额外能在距离1以内角色的牌每回合第一次弃置入堆时置牌堆顶；直言原版为结束阶段摸牌展示，装备使用回血，界版在距离1以内角色结束阶段也能发动，且非装备牌且体力不等于你时对方失1体力。（来源：[1]）

### 纵玄

- **判定与控顶**：从弃牌堆把牌放回牌堆顶而非从手牌区；可任意顺序放置，可直接取消不放；判定区牌不可纵玄；回合内外均可触发，邻位首次弃置机会错过后本轮不再触发。（来源：[1]）
- **代价取舍**：主动弃牌或被弃置装备手牌都能触发；优势局可放弃直言保留控顶，压制下家摸牌与判定。（来源：[1]）
- 纵玄是控牌技能，可与直言在弃牌阶段配合，同时控制判定、压制下家手牌；手牌溢出时可把下家牌控制得很死。（来源：[2]）
- 优势局防崩盘时可以放弃直言，专注用纵玄控制下家手牌；两个技能相互配合，弃牌阶段是主要联动时点。（来源：[4]）

### 直言

- **卖血安全线**：直言可对包括自己在内任意角色发动；3血身板，非装备牌且双方血量不等时对方失1血，注意别把自己残血队友打到掉血。（来源：[1]）
- **补牌分配**：装备牌目标使用并回复1点体力，会强制替换原有装备；选缺装备、需要回血的队友发动；非装备牌比较体力值，血量不等则目标流失1体力。（来源：[1]）
- 邻位弃置的牌放回牌堆顶可干扰对手牌堆顶结构（制衡、重铸等），也可作为自己的判定牌；弃入牌堆顶的基本牌配合直言砸血。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（虞翻）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 纵玄**（虞翻、界虞翻）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 纵玄**（虞翻、界虞翻）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 直言**（虞翻、界虞翻）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **回复 · 直言**（虞翻、界虞翻）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **定位**（界虞翻）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **次数 · 纵玄**（界虞翻）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 纵玄**（界虞翻）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **代价 · 直言**（界虞翻）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **目标 · 直言**（界虞翻）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yufan
```
