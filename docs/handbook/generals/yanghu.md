---
schema: 3
id: yanghu
name: 羊祜
status: auto-draft
sourceHash: 900e0862733ca92e2032d686f0945aafdc4ccc1bfa89de1b602001479e9b8e12
---

# 羊祜（yanghu）

## 形态详情

- 技能组：羊祜（yanghu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：16（无检查引用：怀远；无检查引用：德彰）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`900e0862733c`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 羊祜（yanghu） | 4 / male / wei | `brawl` | 牌差 / 多摸牌 | 怀远、崇信、德彰 | auto-draft |

### 羊祜（yanghu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌、死亡威慑、牌差/拆牌
- 技能：怀远（`yanghu_huaiyuan`）、崇信（`yanghu_chongxin`）、德彰（`yanghu_dezhang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/yanghu.json`。

## 技能组与差异

### 怀远（yanghu_huaiyuan）

- 羊祜（yanghu） · `yanghu_huaiyuan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：①当你失去一张“绥”时（“绥”为你的初始手牌），你令一名角色执行一项：1.手牌上限+1；2.攻击范围+1；3.摸一张牌。②当你死亡时，你可以令一名其他角色获得你以此法增加的手牌上限和攻击范围的加值。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/game-start.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 崇信（yanghu_chongxin）

- 羊祜（yanghu） · `yanghu_chongxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名有手牌的其他角色与你各重铸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/skill-state.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai-play-tail.ts`×2、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 德彰（yanghu_dezhang）

- 羊祜（yanghu） · `yanghu_dezhang`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你没有“绥”，你减1点体力上限，并获得技能“卫戍”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [武将排位全析——羊祜:稳到极致的老牌运营典范（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=1352263&mobile=no&mod=viewthread&tid=1413728)
- [2] [三国杀:羊祜 武将词条（怀远/崇信/德彰）（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E7%BE%8A%E7%A5%9C)
- [3] [三国杀羊祜 - 武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/497)

### 怀远补牌分配

- 初始手牌称为“绥”；失去一张绥后为一名角色选择一项：手牌上限+1、攻击范围+1、摸一张牌；可包括自己在内，同一名角色可重复选项。摸牌项优先补给缺牌队友，上限与范围加成按团队站位分配，阵亡时可把已累加的上限和范围加值转给一名其他角色。（来源：[1]）

### 崇信发动时机

- 出牌阶段限一次，令一名有手牌的其他角色与你各重铸一张牌；回合内先出牌再重铸，目标必须有手牌，重铸出的牌用于过牌找关键装备与防御牌。（来源：[1]）

### 其他要点

- 绥牌离开手牌区即结算，一次性失去多张绥每张单独结算；除通过使用外，被获得、弃置也计入失去绥。（来源：[1]）

### 德彰为觉醒技

- 准备阶段若你没有绥，减1点体力上限并获得卫戍；尽快把初始手牌用出去或交出去以完成觉醒，觉醒前不要刻意留着绥牌拖延节奏。（来源：[2]）

### 羊祜定位运营辅助

- 用初始手牌提供多功能收益，清空初始手牌后觉醒；崇信每回合只重铸一次，重铸后配合卫戍的过牌与弃牌共振控场。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（羊祜）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 怀远**（羊祜）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 怀远**（羊祜）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 怀远**（羊祜）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 崇信**（羊祜）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 崇信**（羊祜）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 德彰**（羊祜）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanghu
```
