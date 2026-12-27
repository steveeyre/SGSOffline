---
schema: 3
id: xunyou
name: 荀攸 / 界荀攸
status: auto-draft
sourceHash: 4e82583bd1540d0e547ec1c7b90d30efa424951cd0753315b9aba6dfaa6ef875
---

# 荀攸 / 界荀攸（xunyou）

## 形态详情

- 技能组：荀攸（xunyou）、界荀攸（xunyou_jie）
- 定位：防御 / 团队保护
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`4e82583bd154`
- 同族其他技能组（技能组不同，不合并）：[族荀攸（xunyou_zu）](../generals/xunyou_zu.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 荀攸（xunyou） | 3 / male / wei | `balance`、`balance_ext` | 防御 / 团队保护 | 奇策、智愚 | auto-draft |
| 界荀攸（xunyou_jie） | 3 / male / wei | `brawl` | 防御 / 团队保护 | 奇策、智愚 | auto-draft |

### 荀攸（xunyou）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / wei
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：奇策（`xunyou_qice`）、智愚（`xunyou_zhiyu`）

### 界荀攸（xunyou_jie）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：荀攸（xunyou））
- 技能：奇策（`xunyou_qice`）、智愚（`xunyou_jie_zhiyu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xunyou.json`。

## 技能组与差异

### 奇策（xunyou_qice）

- 荀攸（xunyou）、界荀攸（xunyou_jie） · `xunyou_qice`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将所有手牌当任意一张普通锦囊牌使用。
  - 引用：实现 11 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/general-meta.ts`×3、`src/engine/game-actions/huanjie-skills.ts`×2 等 4 个文件）；AI 6 处（`src/engine/ai-play-skill-offers.ts`×3、`src/engine/local-ai.ts`×2、`src/engine/ai-synergy.ts`×1）；检查 7 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-zero-assert.ts`×2、`checks/engine/_checks-guojia-mou.ts`×1 等 5 个文件）；登记：否
- 文本一致性：一致

### 智愚（xunyou_zhiyu）

- 界荀攸（xunyou_jie） · `xunyou_jie_zhiyu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以摸一张牌并展示所有手牌，然后令伤害来源弃置一张手牌。若你的手牌颜色均相同，你获得弃置的牌且“奇策”的发动次数上限+1直到你的回合结束。
  - 引用：实现 18 处（`src/engine/game-actions/xunyou-skills.ts`×4、`src/engine/game-actions/respond-confirm-cases.ts`×3、`src/engine/game-actions/respond-target-pick.ts`×3 等 7 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_checks-skills-4.ts`×3、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 荀攸（xunyou） · `xunyou_zhiyu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以摸一张牌，然后展示所有手牌，若颜色均相同，伤害来源弃置一张手牌。
  - 引用：实现 8 处（`src/engine/game-actions/xunyou-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1 等 7 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [十二奇策之荀攸攻略（三国杀官方社区）](https://club.sanguosha.com/thread-179720-1-1.html)
- [2] [荀攸技能分析与使用技巧（三国杀十周年）](http://sanguosha.game.360.cn/211282862/211290418/211370526.html)

### 奇策时机

- 先把能直接用的牌（装备、锦囊、多余杀等）打出去，再用剩余1~2张低价值牌奇策；手里有桃/酒/无懈等高质量牌时不要无脑奇策，避免为奇策而奇策。（来源：[1]）

### 奇策选什么

- 集火补刀用决斗；敌方残血多且己方状态好时用南蛮入侵/万箭齐发；解队友乐/兵或拆关键装备用顺手牵羊/过河拆桥；己方伤者多于对方用桃园结义；无中生有仅手牌≤2时考虑；不能奇策无懈与延时锦囊。（来源：[1]）

### 智愚

- 受伤后摸1并展示手牌，尽量保持手牌同色让伤害来源弃牌；空手牌时必触发；若手牌保密比摸1更重要可放弃发动；怕酒杀等多点伤害。（来源：[1]）

### 卖血安全线

- 3血脆皮，智愚只是防守不是卖血收益，不要主动吃伤害；奇策打空手牌后要留防御，避免回合外被集火。（来源：[1]）

### 奇策

- 奇策前先使用装备、锦囊、桃酒之外能用的牌，通常以仅剩的1~2张牌发动收益最高。（来源：[2]）
- 手里高质量牌越多，奇策频率应越低；手牌差或被卡手时才是奇策的最佳时机。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（荀攸、界荀攸）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 奇策**（荀攸、界荀攸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 奇策**（荀攸、界荀攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **复用 · 奇策**（荀攸）：与 界荀攸 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 智愚**（荀攸、界荀攸）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 智愚**（荀攸、界荀攸）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **复用 · 奇策**（界荀攸）：与 荀攸 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunyou
```
