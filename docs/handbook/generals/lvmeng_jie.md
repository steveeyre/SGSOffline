---
schema: 3
id: lvmeng_jie
name: 界吕蒙
status: auto-draft
sourceHash: 4d17a5a1db4c325d53717edf3c90bd2fcb5f58bf0aa907453622cfd716f66ac0
---

# 界吕蒙（lvmeng_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界吕蒙（lvmeng_jie）
- 定位：牌差 / 少弃牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`4d17a5a1db4c`
- 同族其他技能组（技能组不同，不合并）：[SP吕蒙（lvmeng_sp）](../generals/lvmeng_sp.md)、[谋吕蒙（lvmeng_mou）](../generals/lvmeng_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvmeng_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界吕蒙（lvmeng_jie） | 4 / male / wu | `brawl` | 牌差 / 少弃牌 | 克己、勤学、博图 | auto-draft |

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

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 克己：锁定技，若本回合出牌阶段未使用或打出杀，跳过弃牌阶段；为觉醒/蓄爆尽量不出杀，用锦囊/装备/桃，但团队需要集火时可牺牲克己出杀，别无脑蹲坑。
- 勤学：准备或结束阶段手牌数-体力值≥2时觉醒，减1体力上限，选择摸2或回1并获攻心；可适当卖血/克己尽快凑够差值（如4牌2血准备阶段觉醒，或6牌4血结束阶段觉醒）；摸2还是回1看血线和手牌。
- 攻心：出牌阶段看一名其他角色手牌，展示其中一张红桃选择弃置或置顶；优先拆敌方桃/无中/关键红桃，或把废红桃置顶控下家判定/摸牌；看到的信息用于集火。
- 博图：回合结束时若本回合置入弃牌堆的牌含四种花色，可执行额外回合（每轮限X次，X=存活且最多3）；手里多留不同花色，红桃可顺手用攻心弃置凑花色；梅花/黑桃用锦囊/杀，方块用火杀/贯石斧/闪。
- 凑花色细节：可用过河拆桥拆装备凑花色，丈八/贯石斧/寒冰剑是凑花色神器；不要贸然出杀导致无法克己而弃一大堆牌；实在凑不齐可放弃克己弃牌凑花色，争取额外回合。
- 以克己保持高手牌数，为脆弱队友准备桃/无懈，同时蓄爆连弩/杀；觉醒后用攻心干扰敌方留牌。
- 4血慢节奏将，怕强拆/速攻，前期低调藏身份。

来源：[【OL】界吕蒙武将攻略（三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&tid=1118822)、[界吕蒙技能介绍（三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-159.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界吕蒙）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 克己**（界吕蒙）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 勤学**（界吕蒙）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 勤学**（界吕蒙）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 博图**（界吕蒙）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 博图**（界吕蒙）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界吕蒙（lvmeng_jie）

- 定位：牌差 / 少弃牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：牌差/破坏手牌
- 技能：克己（`lvmeng_jie_keji`）、勤学（`lvmeng_jie_qinxue`）、博图（`lvmeng_jie_botu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvmeng_jie
```
