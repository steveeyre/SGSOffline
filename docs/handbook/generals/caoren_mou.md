---
schema: 3
id: caoren_mou
name: 谋曹仁
status: auto-draft
sourceHash: 286c96f16945a735f4fa1e8251c249161c3e0a1b346c3f5cf44c83125732b437
---

# 谋曹仁（caoren_mou）

## 形态详情

- 技能组：谋曹仁（caoren_mou）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：11（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`286c96f16945`
- 同族其他技能组（技能组不同，不合并）：[曹仁（caoren）](../generals/caoren.md)、[SP曹仁（caoren_sp）](../generals/caoren_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋曹仁（caoren_mou） | 4 / male / wei | `brawl` | 防御 / 团队保护 | 据守、解围 | auto-draft |

### 谋曹仁（caoren_mou）

- 定位：防御 / 团队保护
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：曹仁（caoren））
- 技能：据守（`caoren_mou_jushou`）、解围（`caoren_mou_jiewei`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/caoren_mou.json`。

## 技能组与差异

### 据守（caoren_mou_jushou）

- 谋曹仁（caoren_mou） · `caoren_mou_jushou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段限一次，若你的武将牌正面朝上，你可以翻面，然后你弃置至多两张牌并获得等量的“护甲”，若弃置的牌为装备牌，你可以改为使用之；②你可以将装备区里的一张牌当【无懈可击】使用。
  - 引用：实现 11 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/game-actions/skill-asks.ts`×2 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_selectors-check.ts`×2）；登记：是
- 文本一致性：一致

### 解围（caoren_mou_jiewei）

- 谋曹仁（caoren_mou） · `caoren_mou_jiewei`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你受到伤害后，若你的武将牌背面朝上，你可以选择一项：1.翻面；2.获得1点“护甲”；②当你的武将牌从背面翻至正面时，你摸等同于你“护甲”值的牌，并可以弃置一张牌，然后移动场上的一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/caoren-skills.ts`×5、`src/engine/game-actions/respond-tail.ts`×1、`src/engine/general-meta.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-spec-optional-7.ts`×2）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀：这个武将翻面也有收益！谋曹仁（站点：旅法师营地）](https://www.iyingdi.com/tz/post/5454681)
- [2] [三国杀谋曹仁技能介绍（站点：九游）](https://www.9game.cn/sgs/11046518.html)

### 据守

- 据守①出牌阶段限一次，正面朝上时可翻面，弃至多两张牌并获得等量护甲；弃置的牌为装备牌时可以改为直接使用之，优先弃废牌、冗余装备，留闪桃做防御。（来源：[1]）
- 据守靠翻面弃牌换护甲，相当于用废牌换生存；解围在背面状态受伤后选择翻回或继续叠甲，翻回时按护甲值摸牌，护甲越厚翻回过牌越多。（来源：[2]）

### 据守②

- 装备区里的一张牌可当【无懈可击】使用，关键时刻留一张装备防住关键锦囊。（来源：[1]）

### 解围①

- 背面朝上受到伤害后二选一——翻面回正面，或叠1点护甲；需要翻回过牌、血线吃紧时选翻面，护甲充足时继续叠甲。（来源：[1]）

### 解围②

- 从背面翻至正面时摸等同于护甲值的牌，并可弃一张牌然后移动场上一张牌；翻回摸到的牌尽量及时转化，避免被【乐不思蜀】清空。（来源：[1]）

### 卖血安全线

- 护甲可抵消常规伤害，背面朝上时不惧普通输出，但怕稳定拆牌、【乐不思蜀】和多刀强压；不要主动把自己打到残血再翻面，被压血线后屯甲和过牌都会变弱。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋曹仁）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 据守**（谋曹仁）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 据守**（谋曹仁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 据守**（谋曹仁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 据守**（谋曹仁）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 解围**（谋曹仁）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 解围**（谋曹仁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 解围**（谋曹仁）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caoren_mou
```
