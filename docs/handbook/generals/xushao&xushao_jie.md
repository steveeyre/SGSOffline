---
schema: 3
id: xushao
name: 许劭 / 界许劭
status: auto-draft
sourceHash: 66e8e72116333d4aab6241a52ff38391f675578890a62a4528f1ed7a165e7a44
---

# 许劭 / 界许劭（xushao）

## 形态详情

- 技能组：许劭（xushao）、界许劭（xushao_jie）
- 定位：特殊
- 合并形态数：2
- 审校优先级：15（特殊/未分类流派；变体（界））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`66e8e7211633`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 许劭（xushao） | 4 / male / qun | `brawl` | 特殊 | 评荐 | auto-draft |
| 界许劭（xushao_jie） | 3 / male / qun | `brawl` | 特殊 | 盈门、评鉴 | auto-draft |

### 许劭（xushao）

- 定位：特殊
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：评荐（`xushao_pingjian`）

### 界许劭（xushao_jie）

- 定位：特殊
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：许劭（xushao））
- 技能：盈门（`xushao_jie_yingmen`）、评鉴（`xushao_jie_pingjian`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「评荐」上的文本/数值不同（涉及 界许劭、许劭）：哪些操作可共用、哪些必须按形态分开？

## 技能组与差异

### 评荐（xushao_pingjian）

- 界许劭（xushao_jie） · `xushao_jie_pingjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以于对应时机发动“访客”的一个锁定技或无类型标签技能，然后你选择一项：1.移去该“访客”并摸一张牌；2.移去另一张“访客”。
  - 引用：实现 16 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/game-actions/xushao-skills.ts`×4、`src/engine/game-actions/card-play-tail.ts`×3 等 8 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 19 处（`checks/engine/_checks-skills-2b.ts`×7、`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-3b.ts`×2 等 8 个文件）；登记：否
- 许劭（xushao） · `xushao_pingjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，或结束阶段，或当你受到伤害后，你可以从对应时机的技能池中随机抽取三个技能，然后你选择并获得其中一个技能直到时机结束或你发动完此技能或你再次发动“评荐”（每个技能限获得一次）。
  - 引用：实现 11 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/game-actions/xushao-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-20.ts`×2、`checks/engine/_checks-skills-2.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 盈门（xushao_yingmen）

- 界许劭（xushao_jie） · `xushao_jie_yingmen`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你将剩余武将牌堆中随机四张武将牌置于你的武将牌上，称为“访客”，回合开始时，你将“访客”牌补至四张。
  - 引用：实现 1 处（`src/engine/game-actions/setup.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [许劭评荐技能详解：三选一抽取技能（站点：九游）](https://www.9game.cn/news/4958220.html)
- [2] [三国杀许劭技能介绍（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%AE%B8%E5%8A%AD)

### 评荐

- 出牌阶段限一次，或结束阶段，或受到伤害后，从对应时机技能池随机抽取三个技能，选择获得其中一个直到时机结束、发动完此技能或再次发动评荐，每个技能限获得一次。（来源：[1]）
- **发动时机**：三个时机分别触发——自己出牌阶段、结束阶段、受伤后；锁定技类技能拿到即生效，主动技要在对应时机主动用。（来源：[1]）
- **卖血安全线**：受伤后抽的是受伤后技能，没有合适收益技能时可以不获得；4血将，技能池随机，不要把生存寄托在随机抽取的卖血技能上。（来源：[1]）
- 获得的技能只持续到当前时机结束或发动完该技能，下次评荐重新抽取，不要把临时技能当永久技能规划。（来源：[2]）

### 定位与运行逻辑

- 技能库分出牌阶段、结束阶段、受伤后三个时机；拿到的技能按其原始时机发动，锁定技必须发动，其他技能用完即回到技能池。（来源：[1]）

### 其他要点

- 每个技能只可获得一次，用过的技能不会再被抽到；三个技能都不想要时，可放弃获得，技能回到池中等待下次抽取。（来源：[1]）

### 评荐按时机分池

- 出牌阶段技能池、结束阶段技能池、受伤后技能池；主公技、限定技不进池，已选过的技能不再出现。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（许劭、界许劭）：机制特殊，先逐技能确认发动条件、代价与联动，再用探针/复盘固定规则。
- **时机 · 评荐**（许劭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 评荐**（许劭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 盈门**（界许劭）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 评鉴**（界许劭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xushao
```
