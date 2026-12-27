---
schema: 3
id: guojia_sp
name: SP郭嘉
status: auto-draft
sourceHash: b2c26ba6e8311ce6d635f4fe75e8ea257a6030a6f18a19f694147805526b61a9
---

# SP郭嘉（guojia_sp）

## 形态详情

- 技能组：SP郭嘉（guojia_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：11（变体（SP）；长文本技能：先谋）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`b2c26ba6e831`
- 同族其他技能组（技能组不同，不合并）：[郭嘉 / 界郭嘉（guojia）](../generals/guojia&guojia_jie.md)、[谋郭嘉（guojia_mou）](../generals/guojia_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP郭嘉（guojia_sp） | 3 / male / wei | `brawl` | 控制 / 影响手牌 | 先谋、论世 | auto-draft |

### SP郭嘉（guojia_sp）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：郭嘉（guojia））
- 技能：先谋（`guojia_sp_xianmou`）、论世（`guojia_sp_lunshi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/guojia_sp.json`。

## 技能组与差异

### 先谋（guojia_sp_xianmou）

- SP郭嘉（guojia_sp） · `guojia_sp_xianmou`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：转换技，一名角色的回合结束时，若你本回合失去过牌，阳：你可以观看牌堆顶的五张牌并获得其中任意张（至多X张），若获得的牌数小于X，你获得技能“遗计”直到你下一次发动此状态效果；阴：你可以观看一名角色的手牌并弃置其中任意张（至多X张），若弃置的牌数等于X，你执行一次【闪电】判定（X为你本回合失去的牌数）。
  - 引用：实现 4 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/guojia-sp-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-guojia-sp.ts`×4）；登记：否
- 文本一致性：一致

### 论世（guojia_sp_lunshi）

- SP郭嘉（guojia_sp） · `guojia_sp_lunshi`（被动技（passive）；on_used_as_target）
  - 权威描述：当一名角色使用的普通锦囊牌即将对除其以外的目标角色生效时，若你的黑色手牌数等于红色手牌数，你可以将一张手牌当不能被响应的【无懈可击】使用。
  - 引用：实现 4 处（`src/engine/game-actions/respond-batch.ts`×2、`src/engine/card-utils.ts`×1、`src/engine/game-actions/guojia-sp-skills.ts`×1）；AI 3 处（`src/engine/local-ai.ts`×3）；检查 1 处（`checks/engine/_checks-guojia-sp.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋郭嘉攻略（三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2712994)
- [2] [谋郭嘉调整与打法分析（哔哩哔哩）](https://www.bilibili.com/video/BV1cDWMeLEqt/)

### 先谋状态

- 开局通常选阳，阳状态观看牌堆顶五张并获得至多X张，未拿满X张可保留遗计；阴状态观看一名角色手牌并弃置至多X张，弃牌数达到X会触发闪电判定，尽量少于X避免自伤。（来源：[1]）

### 先谋的X为本回合失去的牌数

- 本回合可适度多用牌/卖牌提高X，但不要把防御牌打空；回合结束时才结算，需提前规划。（来源：[1]）

### 论世

- 保持黑红手牌数量相等，把多余颜色的牌用掉或转化，以便把一张手牌当不可响应的无懈可击保护队友或打断关键锦囊。（来源：[1]）

### 遗计

- 通过阳状态获得后，受伤摸2并分配至多2张，优先给核心队友补防御/关键牌。（来源：[1]）

### 22排位常见循环

- 自己回合用牌后发动先谋阳过牌并拿遗计，队友回合靠遗计递牌，再用先谋阴拆对手，注意手牌颜色结构维持论世。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP郭嘉）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 先谋**（SP郭嘉）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 先谋**（SP郭嘉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 先谋**（SP郭嘉）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 论世**（SP郭嘉）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 论世**（SP郭嘉）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guojia_sp
```
