---
schema: 3
id: machao_sp
name: SP马超
status: auto-draft
sourceHash: cd42d56ada7019f8780f69dcd4a24b8428ef35ffe3e6b7d034232f1963184cb8
---

# SP马超（machao_sp）

## 形态详情

- 技能组：SP马超（machao_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：15（变体（SP）；无检查引用：追击；无检查引用：誓仇）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`cd42d56ada70`
- 同族其他技能组（技能组不同，不合并）：[马超 / 界马超 / 谋马超（machao）](../generals/machao&machao_jie&machao_mou.md)、[闪马超（machao_shan）](../generals/machao_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP马超（machao_sp） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 追击、誓仇 | auto-draft |

### SP马超（machao_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：马超（machao））
- 技能：追击（`machao_sp_zhuiji`）、誓仇（`machao_sp_shicou`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/machao_sp.json`。

## 技能组与差异

### 追击（machao_sp_zhuiji）

- SP马超（machao_sp） · `machao_sp_zhuiji`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与体力值小于等于你的其他角色的距离视为1；你使用【杀】指定目标后，弃置目标角色所有与之花色相同的牌。
  - 引用：实现 4 处（`src/engine/game-actions/responses/slash.ts`×1、`src/engine/game-actions/zhanghe-xing-skills.ts`×1、`src/engine/game-state.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 誓仇（machao_sp_shicou）

- SP马超（machao_sp） · `machao_sp_shicou`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用【杀】可多选择X名角色为目标（X为你已损失的体力值）。你使用【杀】结算后，若其造成了至少X点伤害，你摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×2、`src/engine/game-actions/card-play.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [SP西凉三雄：SP马超追击誓仇FAQ（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&page=6&tid=151671)
- [2] [马超各版本技能条目（站点：抖音百科）](https://m.baike.com/wiki/%E9%A9%AC%E8%B6%85/21802811)

### 追击

- 你计算与体力值不大于你的其他角色的距离视为 1（单向，对方到你的距离不变）；优先攻击血线相当或更低的敌人。（来源：[1]）
- 追击弃的是目标的牌，不消耗自己手牌；注意不要把敌人身上可能转给队友的关键装备误拆。（来源：[1]）
- 追击距离 1 只对你朝向目标生效，敌方 +1 马对你贴脸目标无效；贴脸集火时优先选体力不大于自己的角色。（来源：[2]）

### 其他要点

- 使用杀指定目标后，弃置目标所有与这张杀花色相同的牌；优先拆掉其同花色的闪、防具，压制防御。（来源：[1]）

### 誓仇

- 你的杀可多选择 X 名角色为目标（X 为已损失的体力值）；结算后若造成至少 X 点伤害，你摸一张牌。（来源：[1]）
- 誓仇额外目标数随已损血量增长；残局残血时可一波多目标压场，但摸牌收益取决于实际伤害，先确认能打够伤害再铺开目标。（来源：[2]）

### 补牌分配

- 血线越低多目标能力越强，多目标杀优先打脆皮、残血目标凑足伤害拿摸牌；摸到的牌优先留杀闪续爆，同时注意自己低血线被集火。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP马超）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 追击**（SP马超）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 追击**（SP马超）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 追击**（SP马超）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 追击**（SP马超）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 追击**（SP马超）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 誓仇**（SP马超）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=machao_sp
```
