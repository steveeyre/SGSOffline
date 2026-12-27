---
schema: 3
id: pangde
name: 庞德 / 界庞德
status: auto-draft
sourceHash: 7c6fcf1804fa9367f55add834a77065ad9a9bf62b343f0ea0d4c04c994e17cc3
---

# 庞德 / 界庞德（pangde）

## 形态详情

- 技能组：庞德（pangde）、界庞德（pangde_jie）
- 定位：菜刀 / 强中
- 合并形态数：2
- 审校优先级：10（无检查引用：马术；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`7c6fcf1804fa`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 庞德（pangde） | 4 / male / qun | `classic2013`、`balance`、`balance_ext` | 菜刀 / 强中 | 马术、鞬出 | auto-draft |
| 界庞德（pangde_jie） | 4 / male / qun | `brawl` | 菜刀 / 强中 | 马术、鞬出 | auto-draft |

### 庞德（pangde）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：马术（`pangde_mashu`）、鞬出（`pangde_jianchu`）

### 界庞德（pangde_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：庞德（pangde））
- 技能：马术（`pangde_mashu`）、鞬出（`pangde_jie_jianchu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/pangde.json`。

## 技能组与差异

### 马术（pangde_mashu）

- 庞德（pangde）、界庞德（pangde_jie） · `pangde_mashu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与其他角色的距离-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 鞬出（pangde_jianchu）

- 庞德（pangde） · `pangde_jianchu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定其他角色为目标后，你可以弃置该角色的一张牌，若此牌不为基本牌，则其不能使用【闪】响应此【杀】，否则其获得此【杀】。
  - 引用：实现 7 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 6 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 10 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-spec-optional-7.ts`×2、`checks/engine/_checks-ai.ts`×1 等 7 个文件）；登记：否
- 界庞德（pangde_jie） · `pangde_jie_jianchu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定其他角色为目标后，你可以弃置该角色的一张牌，若此牌不为基本牌，则其不能使用【闪】响应此【杀】、你本回合使用【杀】的次数上限+1，否则其获得此【杀】。
  - 引用：实现 8 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 7 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 11 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-spec-optional-7.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 7 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀界·庞德 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-267.html)
- [2] [三国杀界庞德 武将详情（站点：三国杀OL官网）](https://www.sanguosha.com/hero/462)
- [3] [欢乐三国杀武将资料集(35)界庞德（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/765086872813699126)
- [4] [【那些年，被我们忽视的武将】重制版：庞德（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=443592&extra=&ordertype=1&page=3)

### 形态差异

- 标准版庞德鞬出为——用杀指定目标后弃置其一张牌，非基本牌则其不能使用【闪】响应，基本牌则其获得此【杀】；界庞德额外追加：弃置的牌不为基本牌时，你本回合使用【杀】的次数上限+1。（来源：[1]）

### 鞬出

- **代价取舍**：优先弃敌方手牌中的闪、桃等基本牌以外的牌，压其不能用闪；弃到基本牌则该角色获得此杀，等于把杀递过去，出手前先判断对方手牌结构。（来源：[1]）
- 多杀在手时连续拆迁强命收益最高；断杀是庞德通病，鞬出拆牌前确认自己本回合还有杀可续打。（来源：[2]）

### 鞬出拆装备与拆手牌按场面取舍

- 卸防具助队友集火，卸武器防队友被集火；对面明桃、明闪时，换牌强命比留装备更有助队友集火。（来源：[1]）

### 界庞德鞬出

- 弃置牌为基本牌，其获得此杀；不为基本牌，其不能抵消此杀且你本回合杀次数上限+1。（来源：[2]）

### 其他要点

- 拆到装备或手牌非基本牌时这张杀强中；拆到基本牌则对方拿到杀，理论上追杀时手牌消耗较大，摸牌时机正是不能追杀的时候。（来源：[3]）
- 对面装备不重要而换牌也能强命时，建议换牌；明桃、明闪在手的敌方优先换牌，方便后续队友集火。（来源：[4]）

### 马术

- 马术距离加成有限，不能杀全场；需要包养保杀，出牌阶段先集火同一目标，不要分散杀压。（来源：[3]）

### 鞬出是继黄忠、界盖之后的小强命流

- 强命之余附带卸装备，可拆防具加一助集火，拆武器减一防队友被集火。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（庞德、界庞德）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 马术**（庞德、界庞德）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 马术**（庞德、界庞德）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 马术**（庞德）：与 界庞德 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 鞬出**（庞德、界庞德）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 鞬出**（庞德、界庞德）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **复用 · 马术**（界庞德）：与 庞德 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangde
```
