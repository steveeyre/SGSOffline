---
schema: 3
id: daqiao
name: 大乔 / 界大乔
status: auto-draft
sourceHash: 975666920fc7781bf700006bd74824d82887d6df5fc90136b1767a8d22a6f625
---

# 大乔 / 界大乔（daqiao）

## 形态详情

- 技能组：大乔（daqiao）、界大乔（daqiao_jie）
- 定位：控制 / 限制出牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`975666920fc7`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 大乔（daqiao） | 3 / female / wu | `classic2013` | 控制 / 限制出牌 | 国色、流离 | auto-draft |
| 界大乔（daqiao_jie） | 3 / female / wu | `balance`、`balance_ext`、`brawl` | 控制 / 限制出牌 | 国色、流离 | auto-draft |

### 大乔（daqiao）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：国色（`daqiao_guose`）、流离（`daqiao_liuli`）

### 界大乔（daqiao_jie）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：大乔（daqiao））
- 技能：国色（`daqiao_jie_guose`）、流离（`daqiao_jie_liuli`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/daqiao.json`。

## 技能组与差异

### 国色（daqiao_guose）

- 大乔（daqiao） · `daqiao_guose`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可将一张♦牌当【乐不思蜀】使用。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×3、`src/engine/hand-tendency.ts`×1、`src/engine/skill-max-uses.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 3 处（`checks/repo/_selectors-check.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界大乔（daqiao_jie） · `daqiao_jie_guose`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段每项限一次，你可以：1.将一张♦牌当【乐不思蜀】使用，然后摸一张牌；2.弃置一张♦牌，并弃置场上的一张【乐不思蜀】，然后摸一张牌。
  - 引用：实现 12 处（`src/engine/game-actions/skill-use.ts`×8、`src/engine/skill-state.ts`×2、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 11 处（`src/engine/local-ai-play.ts`×8、`src/engine/local-ai.ts`×3）；检查 9 处（`checks/repo/_selectors-check.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 流离（daqiao_liuli）

- 界大乔（daqiao_jie） · `daqiao_jie_liuli`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】的目标时，你可以弃置一张牌，将此【杀】转移给你攻击范围内的另一名其他角色。
  - 引用：实现 9 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 大乔（daqiao） · `daqiao_liuli`（被动技（passive）；on_used_as_target）
  - 权威描述：你成为【杀】的目标时，可弃置一张牌，将此【杀】转移给你攻击范围内的另一名角色。
  - 引用：实现 9 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [大乔使用技巧（三国杀官方社区）](https://club.sanguosha.com/thread-14553-1-1.html)
- [2] [界大乔技能解析（91游戏）](https://www.91.com/gonglue/detail/307912.html)

### 国色

- 方块牌可当乐不思蜀，优先乐敌方核心/即将行动的输出将，不要乐已经贴了乐或即将行动但收益低的目标；关键方块闪/桃是否当乐要看能否限制对方关键回合。（来源：[1]）
- 界大乔国色摸牌后手牌更充足，可以更积极贴乐+拆乐；流离转杀优先找有仁王盾/藤甲/卖血技能的队友。（来源：[2]）
- 不要对已有乐的目标重复国色；优先乐没有无懈/解控的核心。（来源：[2]）

### 界大乔

- 出牌阶段每项限一次——方块当乐后摸1，或弃方块拆场上的一张乐后摸1；自己/队友被乐时可先用第二项拆乐再摸1，也可给敌方贴乐再摸1，尽量两项都打满。（来源：[1]）

### 流离

- 成为杀目标时弃1牌把杀转给攻击范围内另一名角色；优先转给敌方核心/卖血队友（郭嘉、曹操）或让队友接刀触发技能；不要转给残血队友/自己人被迫吃伤害。（来源：[1]）

### 流离代价

- 只能弃1张牌（手牌或装备），没有牌时不能发动；保留至少1张可弃牌防关键杀，别为了输出把牌打光。（来源：[1]）

### 3血脆弱

- 回合外留闪/桃和至少1张流离牌；国色贴乐后注意下回合收乐，不要被对手先解。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（大乔、界大乔）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 国色**（大乔）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 流离**（大乔、界大乔）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 流离**（大乔、界大乔）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 流离**（大乔、界大乔）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 国色**（界大乔）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 国色**（界大乔）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 国色**（界大乔）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=daqiao
```
