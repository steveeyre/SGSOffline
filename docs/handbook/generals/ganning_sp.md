---
schema: 3
id: ganning_sp
name: SP甘宁
status: auto-draft
sourceHash: 16f00141d03c68f6b8a52b22209d791f2225dcdb2a10048fb461379b8924e622
---

# SP甘宁（ganning_sp）

## 形态详情

- 技能组：SP甘宁（ganning_sp）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`16f00141d03c`
- 同族其他技能组（技能组不同，不合并）：[甘宁（ganning）](../generals/ganning.md)、[界甘宁（ganning_jie）](../generals/ganning_jie.md)、[神甘宁（ganning_shen）](../generals/ganning_shen.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP甘宁（ganning_sp） | 4 / male / wu | `brawl` | 控制 / 减少手牌 | 奇袭、奋威 | auto-draft |

### SP甘宁（ganning_sp）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（基武将：甘宁（ganning））
- 技能：奇袭（`ganning_sp_qixi`）、奋威（`ganning_sp_fenwei`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/ganning_sp.json`。

## 技能组与差异

### 奇袭（ganning_sp_qixi）

- SP甘宁（ganning_sp） · `ganning_sp_qixi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，你可以将一张牌当【过河拆桥】使用。结算期间，每有一张黑色牌置入弃牌堆，此技能本回合可发动次数+1。
  - 引用：实现 2 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×1、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zhugeliang-sp.ts`×2、`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

### 奋威（ganning_sp_fenwei）

- SP甘宁（ganning_sp） · `ganning_sp_fenwei`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以使用X张本回合置入弃牌堆的【杀】（X为“奇袭”的可发动次数）。
  - 引用：实现 6 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×5、`src/engine/activation-preselect.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-21.ts`×2、`checks/engine/_checks-zhugeliang-sp.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [锦帆游侠甘宁拆迁思路（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1441545)

### 奇袭

- 奇袭每回合初始限一次，结算期间每有一张黑色牌置入弃牌堆，本回合可发动次数+1；先多用黑牌过牌、弃置攒够次数，再集中拆迁。（来源：[1]）
- 奋威在结束阶段回收本回合置入弃牌堆的杀，数量等于奇袭可发动次数；回合内注意保留本回合用过的杀，不要提前打光。（来源：[1]）
- 奇袭可用装备区黑牌发动；自身兼顾拆牌与进攻时，先留杀闪再拆，避免拆完空手挨集火。（来源：[1]）

### 奇袭拆迁目标优先级

- 先破集火目标的防具、防御马与关键手牌；手牌多的人拆一张影响小，手牌少的人优先破防。（来源：[1]）

### 发动时机

- 出牌阶段先拆关键防御再出杀；敌方握有桃、无懈时优先拆掉，避免关键救援被打断。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP甘宁）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 奇袭**（SP甘宁）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 奇袭**（SP甘宁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 奇袭**（SP甘宁）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 奋威**（SP甘宁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ganning_sp
```
