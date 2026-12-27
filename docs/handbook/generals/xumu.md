---
schema: 3
id: xumu
name: 徐母
status: auto-draft
sourceHash: 4317a5c79305c1f712eb893904f771cd54f4eae0224acd15e080de1dda7e29f6
---

# 徐母（xumu）

## 形态详情

- 技能组：徐母（xumu）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：16（长文本技能：☆严教）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`4317a5c79305`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 徐母（xumu） | 3 / female / wei | `brawl` | 控制 / 影响手牌 | 嚣獚、舌耕、☆挑衅、☆严教 | auto-draft |

### 徐母（xumu）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：嚣獚（`xumu_xiaohuang`）、舌耕（`xumu_shegeng`）、☆挑衅（`tiaoxin`）、☆严教（`xumu_yanjiao`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xumu.json`。

## 技能组与差异

### 嚣獚（xumu_xiaohuang）

- 徐母（xumu） · `xumu_xiaohuang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次或你造成伤害后，你可以对一名手牌数大于体力值的其他角色发动“挑衅”，若其因此使用【杀】，你下一次发动“严教”时额外亮出一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xumu-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 5 个文件）；登记：否
- 文本一致性：一致

### 舌耕（xumu_shegeng）

- 徐母（xumu） · `xumu_shegeng`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：你受到伤害后，你可以对一名除伤害来源外的其他角色发动“严教”。若你因此获得的牌更多，你下一次发动“挑衅”时额外弃置一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xumu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-xumu.ts`×1）；登记：否
- 文本一致性：一致

### ☆挑衅（tiaoxin）

- 徐母（xumu） · `tiaoxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名攻击范围内含有你的角色，然后除非该角色对你使用一张【杀】，否则你弃置其一张牌。
  - 引用：实现 18 处（`src/engine/game-actions/skill-use.ts`×9、`src/engine/game-actions/respond.ts`×3、`src/engine/skill-state.ts`×3 等 5 个文件）；AI 19 处（`src/engine/local-ai-play.ts`×9、`src/engine/local-ai-play-candidates.ts`×6、`src/engine/ai-respond-branches.ts`×3 等 4 个文件）；检查 11 处（`checks/engine/_checks-ai.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-engine-rules.ts`×1 等 5 个文件）；登记：否
- 文本一致性：一致

### ☆严教（xumu_yanjiao）

- 徐母（xumu） · `xumu_yanjiao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名其他角色并亮出牌堆顶的四张牌，令该角色将这些牌分成点数之和相等的两组并将这两组牌分配给你与其，然后将剩余未分组的牌置入弃牌堆。若未分组的牌数大于1，你本回合的手牌上限-1。
  - 引用：实现 1 处（`src/engine/game-actions/xumu-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-xumu.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [徐母武将技能：嚣獚与舌耕（站点：三国杀咸话）](https://xhgame.sanguosha.cn/detail.html?id=11839821)
- [2] [张昌蒲严教分组解析：亮牌堆顶四张分组分配与手牌上限（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=2114897&mod=viewthread&tid=2354477)

### 嚣獚

- **发动时机**：出牌阶段限一次，或造成伤害后，可对一名手牌数大于体力值的其他角色发动挑衅；若其因此使用【杀】，你下一次发动严教时额外亮出一张牌。（来源：[1]）

### 舌耕

- **卖血安全线**：受到伤害后可对一名除伤害来源外的其他角色发动严教；3血身板，卖血拿分牌要留防御牌兜底。（来源：[1]）
- **代价取舍**：若舌耕因此获得的牌更多，你下一次发动挑衅时额外弃置一张牌；额外弃牌是挑衅的代价，挑手牌富余的回合再发动挑衅。（来源：[1]）

### ☆挑衅

- **发动时机**：出牌阶段限一次，选择一名攻击范围内含有你的角色，除非其对你使用一张【杀】，否则你弃置其一张牌。（来源：[2]）
- **代价取舍**：挑衅可能逼出对方的杀，回合外留意血线；攻击范围不足时打不到，先凑装备再挑衅。（来源：[2]）

### ☆严教

- **给牌目标**：选择一名其他角色亮出牌堆顶四张牌，令其分成点数之和相等的两组并分配给你与其；剩余未分组牌置入弃牌堆，未分组牌数大于1时本回合手牌上限-1；选会算牌的队友配合，尽量避免剩牌超1张。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐母）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 嚣獚**（徐母）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 嚣獚**（徐母）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 舌耕**（徐母）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 舌耕**（徐母）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · ☆挑衅**（徐母）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · ☆挑衅**（徐母）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · ☆挑衅**（徐母）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · ☆挑衅**（徐母）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · ☆严教**（徐母）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · ☆严教**（徐母）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · ☆严教**（徐母）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **留牌 · ☆严教**（徐母）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xumu
```
