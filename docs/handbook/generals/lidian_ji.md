---
schema: 3
id: lidian_ji
name: 骥李典
status: auto-draft
sourceHash: 6edaf56919824531aede08c71f96a6781324ab6a2ff24017f9b434cf7f0cc020
---

# 骥李典（lidian_ji）

## 形态详情

- 技能组：骥李典（lidian_ji）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：8（长文本技能：慨公）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`6edaf5691982`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 骥李典（lidian_ji） | 3 / male / wei | `brawl` | 控制 / 减少手牌 | 断津、慨公 | auto-draft |

### 骥李典（lidian_ji）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：断津（`lidian_ji_duanjin`）、慨公（`lidian_ji_kaigong`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lidian_ji.json`。

## 技能组与差异

### 断津（lidian_ji_duanjin）

- 骥李典（lidian_ji） · `lidian_ji_duanjin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张基本牌结算完毕后，你可以弃置一名本回合使用过牌的其他角色的一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/responses/control.ts`×5、`src/engine/game-actions/card-play.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-spec-optional-12.ts`×2）；登记：否
- 文本一致性：一致

### 慨公（lidian_ji_kaigong）

- 骥李典（lidian_ji） · `lidian_ji_kaigong`（被动技（passive）；on_damage_dealt）
  - 权威描述：每回合限一次，当你对其他角色造成伤害后或者受到其他角色造成的伤害后，你可以选择并展示你或者该角色的至多两张手牌并与牌堆底的等量张牌交换；若此过程中交换的牌至少包含三种花色，你可以使用其中一张牌（不计入次数限制）。
  - 引用：实现 6 处（`src/engine/game-actions/lidian-skills.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/responses/control.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-skills-16.ts`×2、`checks/engine/_checks-spec-optional-14.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [骥·李典技能介绍与玩法（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-648.html)
- [2] [骥李典强度评析：断津与慨公实战（站点：网易订阅）](https://www.163.com/dy/article/KOB2JDQN0546I6UX.html)

### 断津

- 断津在一张基本牌结算完毕后发动，可弃置一名本回合使用过牌的其他角色一张牌；牌序上先出锦囊骗无懈，再喝酒、吃桃、出杀触发拆牌，杀被闪抵消后仍可弃牌。（来源：[1]）
- 断津时机较晚，所有目标响应、掉血结算完才触发；先骗出敌方无懈与闪，后续基本牌的拆牌才更稳。（来源：[2]）

### 断津代价取舍

- 优先弃敌方本回合用过牌的关键装备与手牌；自己的桃、无懈、防具不要留在明面被拆，回合外喝酒、吃桃同样能触发拆牌。（来源：[1]）

### 慨公

- 慨公每回合限一次，造成或受到伤害后选择展示自己或对方至多两张手牌，与牌堆底等量张牌交换；己方手牌质量好时换自己的牌，敌方手牌差时换对方的牌。（来源：[1]）
- 慨公可换自己也可换对方手牌，按场面手牌质量灵活选择；凑齐三花色后额外用的那张牌优先选能集火的杀或关键锦囊。（来源：[2]）

### 慨公使用时机

- 交换过程中牌至少含三种花色，才能额外使用其中一张且不计入次数限制；手牌花色单一（两种以内）时交换也难凑齐三花色，可放弃不发动，关键牌不要拿去与牌堆底交换。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（骥李典）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 断津**（骥李典）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 断津**（骥李典）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 慨公**（骥李典）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 慨公**（骥李典）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 慨公**（骥李典）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lidian_ji
```
