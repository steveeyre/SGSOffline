---
schema: 3
id: lingtong
name: 凌统 / 界凌统
status: auto-draft
sourceHash: 2470c28af2a9bfff7d456389831e6684d022483646fd356fd340c51ab751b806
---

# 凌统 / 界凌统（lingtong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：凌统（lingtong）、界凌统（lingtong_jie）
- 定位：控制 / 减少手牌；牌差 / 利用废牌
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`2470c28af2a9`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lingtong.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 凌统（lingtong） | 4 / male / wu | `balance`、`balance_ext` | 控制 / 减少手牌 | 旋风 | auto-draft |
| 界凌统（lingtong_jie） | 4 / male / wu | `brawl` | 牌差 / 利用废牌 | 旋风 | auto-draft |

## 技能组与差异

### 旋风（lingtong_xuanfeng）

- 界凌统（lingtong_jie） · `lingtong_jie_xuanfeng`（被动技（passive）；on_lose_equip）
  - 权威描述：当你失去装备区里的牌后，或一次性失去至少两张牌后，你可以依次弃置至多两名其他角色共计至多两张牌。
  - 引用：实现 20 处（`src/engine/game-actions/skill-core.ts`×5、`src/engine/general-meta.ts`×4、`src/engine/game-actions/respond-confirm.ts`×2 等 11 个文件）；AI 3 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-spec-optional-26.ts`×3、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 凌统（lingtong） · `lingtong_xuanfeng`（被动技（passive）；on_lose_equip）
  - 权威描述：当你于弃牌阶段弃置至少两张牌，或当你失去装备区里的牌后，你可以依次弃置任意名其他角色的共计至多两张牌。
  - 引用：实现 19 处（`src/engine/game-actions/skill-core.ts`×4、`src/engine/general-meta.ts`×4、`src/engine/game-actions/respond-confirm.ts`×2 等 11 个文件）；AI 3 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-spec-optional-26.ts`×3、`checks/engine/_variant-text-data.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 旋风触发条件按形态区分：标凌统在弃牌阶段弃置至少两张牌，或失去装备区里的牌后可发动；界凌统在失去装备区里的牌后，或一次性失去至少两张牌后可发动。
- 旋风可弃置一名有牌角色两张，或两名有牌角色各一张；优先拆敌人关键武器、防具与手牌，只选择有牌的目标。
- 失去装备区多张牌只发动一次旋风；装备被顺拆、借刀、拿走同样触发，不要把装备主动交出去换多余的拆迁。
- 代价取舍：为触发旋风主动弃牌时，先留杀、闪保证防御；装备被拿走后的旋风顺势拆牌即可，别为了多拆一张把自己的防御牌裸掉。
- 凌统是摸牌白，靠装备流失与弃牌阶段触发旋风；适当控制体力在较低状态、保留多余手牌，能提高弃牌阶段触发旋风的概率。
- 发动旋风时要在「最大化拆迁」与「维持自身输出/防御」之间取舍：手里杀闪不足时，优先保住自己的基本防御牌，再用多余手牌触发旋风。
- 旋风无视距离、不可被无懈响应，残局可针对敌方核心手牌与装备持续压血线。

来源：[豪情旋风男：凌统旋风发动条件与拆迁（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1749607341211_13)、[超强拆迁凌统：旋风破防能力解析（站点：网易订阅）](https://www.163.com/dy/article/GD228FOP0546I6UX.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（凌统）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 旋风**（凌统、界凌统）：触发时机 on_lose_equip：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 旋风**（凌统、界凌统）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **定位**（界凌统）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。

## 通用逻辑

- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 凌统（lingtong）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：旋风（`lingtong_xuanfeng`）

### 界凌统（lingtong_jie）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：凌统（lingtong））
- 技能：旋风（`lingtong_jie_xuanfeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lingtong
```
