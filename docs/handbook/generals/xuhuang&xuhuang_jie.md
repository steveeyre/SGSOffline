---
schema: 3
id: xuhuang
name: 徐晃 / 界徐晃
status: auto-draft
sourceHash: 11123367a7804b5e5d8f17fbc3df74dcab71a578bdbd6eb9d3177c21d3e4f5c5
---

# 徐晃 / 界徐晃（xuhuang）

## 形态详情

- 技能组：徐晃（xuhuang）、界徐晃（xuhuang_jie）
- 定位：控制 / 限制摸牌
- 合并形态数：2
- 审校优先级：10（变体（界）；无检查引用：截輜）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`11123367a780`
- 同族其他技能组（技能组不同，不合并）：[SP徐晃（xuhuang_sp）](../generals/xuhuang_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 徐晃（xuhuang） | 4 / male / wei | `classic2013`、`balance`、`balance_ext` | 控制 / 限制摸牌 | 断粮 | auto-draft |
| 界徐晃（xuhuang_jie） | 4 / male / wei | `brawl` | 控制 / 限制摸牌 | 断粮、截輜 | auto-draft |

### 徐晃（xuhuang）

- 定位：控制 / 限制摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：断粮（`xuhuang_duanliang`）

### 界徐晃（xuhuang_jie）

- 定位：控制 / 限制摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：徐晃（xuhuang））
- 技能：断粮（`xuhuang_jie_duanliang`）、截輜（`xuhuang_jiezi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xuhuang.json`。

## 技能组与差异

### 断粮（xuhuang_duanliang）

- 徐晃（xuhuang） · `xuhuang_duanliang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①你可以将一张黑色非锦囊牌当【兵粮寸断】使用；②你对距离为2的其他角色使用【兵粮寸断】无距离限制。
  - 引用：实现 4 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/general-playbook.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/repo/_selectors-check.ts`×2、`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 界徐晃（xuhuang_jie） · `xuhuang_jie_duanliang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①你可以将一张黑色非锦囊牌当【兵粮寸断】使用；②你对手牌数不小于你的其他角色使用【兵粮寸断】无距离限制。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-playbook.ts`×2、`src/engine/hand-tendency.ts`×2）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×3）；检查 10 处（`checks/engine/_checks-skills-1.ts`×3、`checks/repo/_selectors-check.ts`×3、`checks/engine/_checks-skills-2.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 截輜（xuhuang_jiezi）

- 界徐晃（xuhuang_jie） · `xuhuang_jiezi`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，当一名其他角色跳过摸牌阶段后，你摸一张牌。
  - 引用：实现 1 处（`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀徐晃/界徐晃玩法攻略（三国杀移动版 / 小米游戏中心 / 官方社区）](https://www.sanguosha.cn/pc/hero-detail-275.html)

### 形态差异

- 断粮两形态都可把黑色非锦囊牌当【兵粮寸断】使用；标徐晃对距离为2的其他角色使用兵粮无距离限制，界徐晃对手牌数不小于自己的其他角色使用兵粮无距离限制；【截輜】（其他角色跳过摸牌阶段后你摸1）为界徐晃独有，标徐晃没有。（来源：[1]）

### 断粮

- 黑色基本牌或装备牌可当兵粮，优先兵敌方核心/依赖过牌者；同一角色判定区已有兵粮时不能重复兵；黑杀、黑装备是转化材料，别为了兵粮把输出/防御打空；兵粮收益有延迟，先算收益再决定兵谁。（来源：[1]）

### 界徐晃断粮距离

- 对手牌数不小于你的角色使用兵粮无距离限制，可兵远位高牌量/核心；先比较双方手牌数，若目标手牌少于你可能仍受距离限制；标徐晃只能无距离兵距离为2的角色，按当前形态选目标。（来源：[1]）

### 截輜

- 锁定技，一名其他角色跳过摸牌阶段后你摸一张牌（兵粮判定成功或其他角色技能跳摸牌都算）；摸到的牌直接归自己，不需要分配；尽量让更多敌人中兵粮，或配合界许褚、张郃、夏侯渊等会跳过摸牌阶段的队友滚动摸牌。（来源：[1]）

### 定位节奏

- 4血控制，不要只兵粮不输出；先兵核心再集火，牌差拉开后转输出；回合外红牌多为闪/桃，注意留防御；界徐晃靠截輜补牌可更积极地使用兵粮，标徐晃用兵粮更需算牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐晃、界徐晃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 断粮**（徐晃、界徐晃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 断粮**（徐晃、界徐晃）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 断粮**（徐晃、界徐晃）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 截輜**（界徐晃）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuhuang
```
