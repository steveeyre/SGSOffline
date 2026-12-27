---
schema: 3
id: lvmeng_jie
name: 界吕蒙
status: auto-draft
sourceHash: d09f30177be47013c219d6a0c51a62363bf797a7fedbd2c0a787389ee5d7aac4
---

# 界吕蒙（lvmeng_jie）

## 形态详情

- 技能组：界吕蒙（lvmeng_jie）
- 定位：牌差 / 少弃牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`d09f30177be4`
- 同族其他技能组（技能组不同，不合并）：[SP吕蒙（lvmeng_sp）](../generals/lvmeng_sp.md)、[谋吕蒙（lvmeng_mou）](../generals/lvmeng_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界吕蒙（lvmeng_jie） | 4 / male / wu | `brawl` | 牌差 / 少弃牌 | 克己、勤学、博图 | auto-draft |

### 界吕蒙（lvmeng_jie）

- 定位：牌差 / 少弃牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：牌差/破坏手牌
- 技能：克己（`lvmeng_jie_keji`）、勤学（`lvmeng_jie_qinxue`）、博图（`lvmeng_jie_botu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvmeng_jie.json`。

## 技能组与差异

### 克己（lvmeng_keji）

- 界吕蒙（lvmeng_jie） · `lvmeng_jie_keji`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，若你未于本回合的出牌阶段内使用或打出过【杀】，你跳过弃牌阶段。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×6、`src/engine/hand-tendency.ts`×1、`src/engine/turn-discard-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 勤学（lvmeng_qinxue）

- 界吕蒙（lvmeng_jie） · `lvmeng_jie_qinxue`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段或结束阶段，若你的手牌数减体力值至少为2，你减1点体力上限并选择一项：1.摸两张牌；2.回复1点体力。若如此做，你获得技能“攻心”。
  - 引用：实现 3 处（`src/engine/turn-judge-phase.ts`×2、`src/engine/game-actions/options.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 博图（lvmeng_botu）

- 界吕蒙（lvmeng_jie） · `lvmeng_jie_botu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮限X次（X为存活角色数且至多为3），回合结束时，若本回合置入弃牌堆的牌中包含四种花色，你可以执行一个额外的回合。
  - 引用：实现 9 处（`src/engine/game-actions/skill-asks.ts`×3、`src/engine/turn-finish.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-core.ts`×4、`checks/engine/_checks-spec-optional-12.ts`×2、`checks/engine/_checks-sunquan-sp.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【OL】界吕蒙武将攻略（三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&tid=1118822)
- [2] [界吕蒙技能介绍（三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-159.html)

### 克己

- 锁定技，若本回合出牌阶段未使用或打出杀，跳过弃牌阶段；为觉醒/蓄爆尽量不出杀，用锦囊/装备/桃，但团队需要集火时可牺牲克己出杀，别无脑蹲坑。（来源：[1]）
- 以克己保持高手牌数，为脆弱队友准备桃/无懈，同时蓄爆连弩/杀；觉醒后用攻心干扰敌方留牌。（来源：[2]）

### 勤学

- 准备或结束阶段手牌数-体力值≥2时觉醒，减1体力上限，选择摸2或回1并获攻心；可适当卖血/克己尽快凑够差值（如4牌2血准备阶段觉醒，或6牌4血结束阶段觉醒）；摸2还是回1看血线和手牌。（来源：[1]）

### 攻心

- 出牌阶段看一名其他角色手牌，展示其中一张红桃选择弃置或置顶；优先拆敌方桃/无中/关键红桃，或把废红桃置顶控下家判定/摸牌；看到的信息用于集火。（来源：[1]）

### 博图

- 回合结束时若本回合置入弃牌堆的牌含四种花色，可执行额外回合（每轮限X次，X=存活且最多3）；手里多留不同花色，红桃可顺手用攻心弃置凑花色；梅花/黑桃用锦囊/杀，方块用火杀/贯石斧/闪。（来源：[1]）

### 凑花色细节

- 可用过河拆桥拆装备凑花色，丈八/贯石斧/寒冰剑是凑花色神器；不要贸然出杀导致无法克己而弃一大堆牌；实在凑不齐可放弃克己弃牌凑花色，争取额外回合。（来源：[1]）

### 其他要点

- 4血慢节奏将，怕强拆/速攻，前期低调藏身份。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界吕蒙）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 克己**（界吕蒙）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 勤学**（界吕蒙）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 勤学**（界吕蒙）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 博图**（界吕蒙）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 博图**（界吕蒙）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvmeng_jie
```
