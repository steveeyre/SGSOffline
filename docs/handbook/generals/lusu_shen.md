---
schema: 3
id: lusu_shen
name: 神鲁肃
status: auto-draft
sourceHash: 775e7bd20431e6ba0fb8243da41a123952c2fb19a78ea41613394e2b7b00ec44
---

# 神鲁肃（lusu_shen）

## 形态详情

- 技能组：神鲁肃（lusu_shen）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：13（变体（神））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`775e7bd20431`
- 同族其他技能组（技能组不同，不合并）：[界鲁肃（lusu_jie）](../generals/lusu_jie.md)、[谋鲁肃（lusu_mou）](../generals/lusu_mou.md)、[SP鲁肃（lusu_sp）](../generals/lusu_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神鲁肃（lusu_shen） | 3 / male / wu | `brawl` | 辅助 / 进攻辅助 | 榻谟、定州、智盟 | auto-draft |

### 神鲁肃（lusu_shen）

- 定位：辅助 / 进攻辅助
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：神（未找到同名基武将，按独立卡处理）
- 副标签：给牌、拆装备
- 技能：榻谟（`lusu_jing_tamo`）、定州（`lusu_jing_dingzhou`）、智盟（`lusu_jing_zhimeng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lusu_shen.json`。

## 技能组与差异

### 榻谟（lusu_tamo）

- 神鲁肃（lusu_shen） · `lusu_jing_tamo`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你失去1点体力，然后重新排列所有角色的座次（统率三军模式中，此调整不影响行动顺序）。
  - 引用：实现 11 处（`src/engine/game-actions/responses/support.ts`×5、`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/activation-preselect.ts`×1）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_legal-check.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：是
- 文本一致性：一致

### 定州（lusu_dingzhou）

- 神鲁肃（lusu_shen） · `lusu_jing_dingzhou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给一名场上有牌的其他角色X张牌（X为其场上的牌的数量），然后你获得其场上的所有牌。
  - 引用：实现 8 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/respond.ts`×1、`src/engine/game-actions/responses/support.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_checks-ai-b.ts`×1 等 5 个文件）；登记：是
- 文本一致性：一致

### 智盟（lusu_zhimeng）

- 神鲁肃（lusu_shen） · `lusu_jing_zhimeng`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束后，你可以选择一名手牌数不大于Y的其他角色（Y为你的手牌数+1），与其交换手牌。
  - 引用：实现 9 处（`src/engine/game-actions/responses/support.ts`×3、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [神鲁肃玩法解析：定州夺牌与智盟分牌（站点：网易订阅）](https://www.163.com/dy/article/KP4TB14T0546I6UX.html)
- [2] [三国杀神鲁肃技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-581.html)

### 定州

- 出牌阶段限一次，交给一名场上有牌的其他角色X张牌（X为其场上牌的数量），然后获得其场上所有牌；可解队友的兵粮寸断、乐不思蜀，也可下掉敌方关键装备。（来源：[1]）
- 自己的装备可先给马上行动的队友，实现装备交换；无中生有、桃、无懈等高质量牌可借定州传给队友。（来源：[1]）
- 定州把牌交给目标后必然拿回其区域全部牌，交给敌人时先算清自己余量，别把保命牌拱手让人。（来源：[2]）

### 定州目标优先

- 夺敌方装备区、判定区的关键牌；队友被延时锦囊困住时，先交牌再拿回解除负面状态。（来源：[1]）

### 发动时机

- 出牌阶段先处理定州把关键牌传到位，再出杀收尾；手牌紧时不要空交定州。（来源：[1]）

### 榻谟为限定技

- 出牌阶段失去1点体力后重新排列所有角色座次；3血脆皮，血量低时不要为换位硬开。（来源：[2]）

### 榻谟时机

- 残局需要把爆发队友顶到前置位、把敌人压到后置位时再交，本局只此一次，优势局不白交。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神鲁肃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **目标**（神鲁肃）：拆装备标签：优先拆掉能改变距离/防御/爆发的关键装备。
- **时机 · 榻谟**（神鲁肃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 榻谟**（神鲁肃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 榻谟**（神鲁肃）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 榻谟**（神鲁肃）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 定州**（神鲁肃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 定州**（神鲁肃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 智盟**（神鲁肃）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lusu_shen
```
