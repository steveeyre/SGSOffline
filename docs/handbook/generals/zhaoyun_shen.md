---
schema: 3
id: zhaoyun_shen
name: 神赵云
status: auto-draft
sourceHash: e1c2ee42860a8561cd58f8e8334a8f50ea6c490ceab3778447eb20dff705ebe3
---

# 神赵云（zhaoyun_shen）

## 形态详情

- 技能组：神赵云（zhaoyun_shen）
- 定位：回复
- 合并形态数：1
- 审校优先级：16（变体（神）；无检查引用：绝境；长文本技能：龙魂）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`e1c2ee42860a`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神赵云（zhaoyun_shen） | 2 / male / shu | `brawl` | 回复 | 绝境、龙魂 | auto-draft |

### 神赵云（zhaoyun_shen）

- 定位：回复
- 体力/性别/势力：2 / male / shu
- 将池：`brawl`
- 变体关系：神（基武将：赵云（zhaoyun））
- 技能：绝境（`zhaoyun_shen_juejing`）、龙魂（`zhaoyun_shen_longhun`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhaoyun_shen.json`。

## 技能组与差异

### 绝境（zhaoyun_shen_juejing）

- 神赵云（zhaoyun_shen） · `zhaoyun_shen_juejing`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，①你的手牌上限+2；②当你进入或脱离濒死状态时，你摸一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 龙魂（zhaoyun_shen_longhun）

- 神赵云（zhaoyun_shen） · `zhaoyun_shen_longhun`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一至两张花色相同的牌当对应牌使用或打出：♥当【桃】；♦当火【杀】；♣当【闪】；♠当【无懈可击】。若你以此法转化了两张：红色牌，此牌使用时回复值或伤害值+1；黑色牌，你弃置当前回合角色的一张牌。
  - 引用：实现 11 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/dodge-response.ts`×2、`src/engine/card-utils.ts`×1 等 9 个文件）；AI 12 处（`src/engine/ai-forecast.ts`×4、`src/engine/ai-respond-helpers.ts`×3、`src/engine/ai-damage.ts`×1 等 7 个文件）；检查 3 处（`checks/repo/_selectors-check.ts`×2、`checks/engine/_checks-zhugeliang-sp.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [在死亡边缘试探 《三国杀》神赵云分析（站点：搜狐）](https://www.sohu.com/a/275345729_119742)
- [2] [三国杀神赵云 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-145.html)
- [3] [三国杀神赵云怎么用（站点：游侠网）](https://3g.ali213.net/gl/html/1262139.html)

### 绝境（锁定技）

- 你的手牌上限+2；当你进入或脱离濒死状态时，你摸一张牌。（来源：[1]）

### 补牌分配

- 绝境在进入濒死和被救回脱离濒死时各摸一张牌，与受到伤害或体力流失的方式无关，只看结果；一般2体力可存4牌、1体力存3牌，做主公3体力可存5牌。（来源：[1]）

### 代价取舍

- 以此法转化两张红色牌，此牌回复值或伤害值+1；转化两张黑色牌，你弃置当前回合角色一张牌；单张转化不触发额外加成。（来源：[1]）

### 绝境

- 绝境是锁定技，被屏蔽非锁定技时仍会执行摸牌；若直接阵亡不经过濒死求桃过程，则不执行绝境摸牌。（来源：[1]）
- 绝境保证手牌上限，可适当主动进入濒死状态触发摸牌；龙魂打出需要的牌时，额外用牌转化可增加自己的伤害与回复能力，或对当前回合行动的敌人反击。（来源：[2]）

### 龙魂

- 龙魂按花色转化基本牌与无懈，红桃桃、方块火杀、梅花闪、黑桃无懈可击；两张同色转化的额外加成按红/黑分别结算。（来源：[2]）

### 其他要点

- 红桃牌最好不要主动吃桃，用红桃牌捞人或救自己；方块牌类似武圣，使出的是最有效率的红色火杀，仁王盾和藤甲皆不可挡。（来源：[3]）
- 黑桃牌半个看破，用法同卧龙，不要随便使用，否则会极大增加嘲讽；无懈留到关键锦囊上用。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神赵云）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **机制 · 绝境**（神赵云）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 绝境**（神赵云）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 龙魂**（神赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 龙魂**（神赵云）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 龙魂**（神赵云）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 龙魂**（神赵云）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_shen
```
