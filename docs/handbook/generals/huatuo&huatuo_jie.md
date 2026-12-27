---
schema: 3
id: huatuo
name: 华佗 / 界华佗
status: auto-draft
sourceHash: 3fb123af6820c0aed946201d89af46424d4da02c7aa307c9d2df15572205b9b1
---

# 华佗 / 界华佗（huatuo）

## 形态详情

- 技能组：华佗（huatuo）、界华佗（huatuo_jie）
- 定位：回复
- 合并形态数：2
- 审校优先级：14（无检查引用：急救；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`3fb123af6820`
- 同族其他技能组（技能组不同，不合并）：[SP华佗（huatuo_sp）](../generals/huatuo_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 华佗（huatuo） | 3 / male / qun | `classic2013`、`balance`、`balance_ext` | 回复 | 急救、青囊 | auto-draft |
| 界华佗（huatuo_jie） | 3 / male / qun | `brawl` | 回复 | 急救、青囊、普济 | auto-draft |

### 华佗（huatuo）

- 定位：回复
- 体力/性别/势力：3 / male / qun
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：急救（`huatuo_jijiu`）、青囊（`huatuo_qingnang`）

### 界华佗（huatuo_jie）

- 定位：回复
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：华佗（huatuo））
- 技能：急救（`huatuo_jijiu`）、青囊（`huatuo_jie_qingnang`）、普济（`huatuo_jie_puji`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huatuo.json`。

## 技能组与差异

### 急救（huatuo_jijiu）

- 华佗（huatuo）、界华佗（huatuo_jie） · `huatuo_jijiu`（被动技（passive）；濒死时（on_dying））
  - 权威描述：你的回合外，你可以将一张红色牌当【桃】使用。
  - 引用：实现 3 处（`src/engine/hand-tendency.ts`×2、`src/engine/game-actions/respond-confirm.ts`×1）；AI 6 处（`src/engine/ai-synergy.ts`×3、`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-helpers.ts`×1 等 4 个文件）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 青囊（huatuo_qingnang）

- 界华佗（huatuo_jie） · `huatuo_jie_qingnang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张手牌，令一名角色回复1点体力。若你弃置的牌为红色，你本阶段可以再次发动此技能（每名角色每阶段限一次）。
  - 引用：实现 11 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-playbook.ts`×2、`src/engine/skill-state.ts`×2 等 6 个文件）；AI 4 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×2）；检查 14 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×4、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2 等 6 个文件）；登记：否
- 华佗（huatuo） · `huatuo_qingnang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张手牌，令一名已受伤的角色回复1点体力。
  - 引用：实现 9 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-playbook.ts`×2、`src/engine/general-meta.ts`×1 等 5 个文件）；AI 4 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×2）；检查 8 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 普济（huatuo_puji）

- 界华佗（huatuo_jie） · `huatuo_jie_puji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你对一名角色使用【桃】后，你令目标角色选择是否重铸一张黑色牌，然后其可以展示所有手牌，若均为红色，你摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/huatuo-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_checks-zhouyu-jie.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界华佗青囊与急救使用技巧（小米游戏中心）](https://test-game.xiaomi.com/viewpoint/1195705742_1797484333486_100)
- [2] [三国杀界华佗使用攻略（3DM手游）](https://shouyou.3dmgame.com/gl/52926.html)

### 急救

- 回合外把红色牌当桃使用，优先救自己或核心队友；装备区的红色装备也能急救，手牌溢出时可把红装备先装上当隐形桃。（来源：[1]）

### 急救限制

- 自己回合内不能发动急救，火攻自己或卖血队友前先确认有桃/酒，不要制造无法自救的濒死。（来源：[1]）

### 青囊

- 优先给受伤的核心或自己回血；界华佗弃红牌触发再次发动，每名角色每阶段限一次，先给最危险/最核心者；能用黑牌青囊时优先用黑牌，把红牌留给急救。（来源：[1]）

### 留牌

- 手牌上限低，回合外尽量留红牌+闪，不要为输出把红牌用光；给牌类队友（刘备、曹叡等）可给华佗补红牌。（来源：[1]）

### 卖血/回复

- 给郭嘉、荀彧等卖血队友回血前，确认其还能继续触发受伤技能；不要给满血角色浪费青囊。（来源：[1]）

### 先保命再救人

- 多存防御牌避免被压血线，再存红牌（尤其红装备）用于急救。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（华佗、界华佗）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 急救**（华佗、界华佗）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 急救**（华佗、界华佗）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 急救**（华佗、界华佗）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **复用 · 急救**（华佗）：与 界华佗 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 青囊**（华佗、界华佗）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 青囊**（华佗、界华佗）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 青囊**（华佗、界华佗）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 青囊**（华佗、界华佗）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **复用 · 急救**（界华佗）：与 华佗 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **留牌 · 青囊**（界华佗）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 普济**（界华佗）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 普济**（界华佗）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 普济**（界华佗）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huatuo
```
