---
schema: 3
id: lukang_zu
name: 族陆康
status: auto-draft
sourceHash: b59287a1009fdbcde9f6715a47dedae0f901049acd8def832721e92c3c56f9f6
---

# 族陆康（lukang_zu）

## 形态详情

- 技能组：族陆康（lukang_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（族））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`b59287a1009f`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族陆康（lukang_zu） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 修备、孤城、泽烈 | auto-draft |

### 族陆康（lukang_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：菜刀/多刀
- 技能：修备（`lukang_zu_xiubei`）、孤城（`lukang_zu_gucheng`）、泽烈（`lu_zu_zelie`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lukang_zu.json`。

## 技能组与差异

### 修备（lukang_zu_xiubei）

- 族陆康（lukang_zu） · `lukang_zu_xiubei`（锁定技（locked）；出牌阶段（主动）（active））
  - 权威描述：锁定技，你参与的拼点中，拼点双方若装备区有牌，须用其装备区里的牌拼点。然后若你没赢，你从牌堆中获得与你拼点牌颜色相同的基本牌与装备牌各一张。
  - 引用：实现 12 处（`src/engine/game-actions/pindian.ts`×6、`src/engine/game-actions/guanhai-skills.ts`×2、`src/engine/game-state.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/repo/_media-check.ts`×2）；登记：否
- 文本一致性：一致

### 孤城（lukang_zu_gucheng）

- 族陆康（lukang_zu） · `lukang_zu_gucheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色依次拼点，直到你没赢，然后你摸X张牌（X为本阶段你拼点的次数）。若X为1，你弃置其一张牌，然后本回合你使用【杀】不计入次数限制。
  - 引用：实现 7 处（`src/engine/game-actions/pindian.ts`×2、`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 6 处（`src/engine/local-ai-play.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-skills-4b.ts`×5、`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2 等 5 个文件）；登记：是
- 文本一致性：一致

### 泽烈（lu_zu_zelie）

- 族陆康（lukang_zu） · `lu_zu_zelie`（被动技（passive）；on_lose_equip）
  - 权威描述：当同族角色失去其场上最后一张牌后，你可以令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌/弃一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/responses/card-advantage.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-28.ts`×2、`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [新版族陆康武将介绍：修备/孤城/泽烈机制拆解（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=1046513&mobile=no&mod=viewthread&tid=2439480)
- [2] [族陆康武将技能调整和介绍：孤城改版前后对比（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2349357-1-1.html)
- [3] [【10.16每日话题】新武将体验——族陆康（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=2&tid=2438435)

### 修备

- 参与拼点时，拼点双方装备区有牌就必须用装备区的牌拼点（多张装备自选一张）；若你没赢，从牌堆获得与拼点牌颜色相同的基本牌、装备牌各一张。（来源：[1]）
- 修备按颜色检索而不是花色，定向检索能力有限；拿到的基本牌和装备牌可继续留在手里或上装备区，喂给后续孤城拼点。（来源：[1]）
- 孤城在出牌阶段内发动，可先上装备再发动；修备是被动条件，被其他角色拼点时同样生效。（来源：[1]）

### 孤城

- 出牌阶段限一次，与一名其他角色依次拼点直到你没赢，然后摸X张牌（X为本阶段拼点次数）；若只拼了一次就输（X为1），改为弃置其一张牌，然后本回合使用杀不计入次数限制。（来源：[1]）
- 选孤城拼点目标优先选手牌、装备点数小的角色，保住赢面以多摸牌；遇到点数大的对手，拼一次输了拿拆牌收益即可。（来源：[1]）

### 代价取舍

- 拼赢几次摸几张，实战一般拼三四次；第一次直接输属于正面收益（拆一牌+杀不限次），不要为多摸牌强行跟高点数对手拼到底。（来源：[1]）

### 泽烈

- 同族角色失去其场上最后一张牌后，可令一名角色本回合下一次摸牌/弃牌后再摸一张/弃一张；补牌优先给缺牌队友，自己留防御牌。（来源：[1]）

### 现行孤城为出牌阶段拼点

- 连续与一名角色拼点直到你没赢，摸拼点次数张牌；只拼一次则弃其一张牌并本回合杀无次数限制。（来源：[2]）

### 其他要点

- 拼点次数越多摸牌越多，但节奏风险也越大；手牌点数占优时再连拼，点数劣势时见好就收，用X=1的拆牌+双刀收益收尾。（来源：[2]）

### 修备服务于孤城

- 双方装备区有牌时强制用装备拼点，装备区多牌时自选拼点牌；平时保留几张点数可控的装备，避免拼点时被迫打出高价值装备。（来源：[3]）

### 泽烈是同族过牌辅助

- 同族角色失去场上最后一张牌后触发，给队友补一次摸牌或逼对手多弃一张，优先配合缺牌的族内队友。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族陆康）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 修备**（族陆康）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 孤城**（族陆康）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 孤城**（族陆康）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 孤城**（族陆康）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 泽烈**（族陆康）：触发时机 on_lose_equip：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 泽烈**（族陆康）：与 族陆郁生、族陆景 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lukang_zu
```
