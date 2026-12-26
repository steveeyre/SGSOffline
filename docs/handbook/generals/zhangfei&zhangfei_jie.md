---
schema: 3
id: zhangfei
name: 张飞 / 界张飞
status: auto-draft
sourceHash: ce400dc9ce86d013e6dfdf5aa9b5b2884563169a18e865a0aa598427411be85e
---

# 张飞 / 界张飞（zhangfei）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张飞（zhangfei）、界张飞（zhangfei_jie）
- 定位：菜刀 / 多刀
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`ce400dc9ce86`
- 同族其他技能组（技能组不同，不合并）：[SP张飞（zhangfei_sp）](../generals/zhangfei_sp.md)、[谋张飞（zhangfei_mou）](../generals/zhangfei_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangfei.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张飞（zhangfei） | 4 / male / shu | `classic2013`、`balance`、`balance_ext` | 菜刀 / 多刀 | 咆哮 | auto-draft |
| 界张飞（zhangfei_jie） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 咆哮、替身 | auto-draft |

## 技能组与差异

### 咆哮（zhangfei_paoxiao）

- 界张飞（zhangfei_jie） · `zhangfei_jie_paoxiao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你使用【杀】不计入次数限制；②当你使用的【杀】被其他角色使用【闪】抵消后，你本回合下一次使用【杀】造成伤害时，此伤害+1。
  - 引用：实现 12 处（`src/engine/general-meta.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1 等 8 个文件）；AI 13 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×3、`src/engine/ai-forecast.ts`×2 等 7 个文件）；检查 12 处（`checks/modes/_checks-oddity.ts`×4、`checks/engine/_checks-skills-1.ts`×3、`checks/engine/_variant-text-data.ts`×2 等 6 个文件）；登记：否
- 张飞（zhangfei） · `zhangfei_paoxiao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你使用【杀】不计入次数限制。
  - 引用：实现 11 处（`src/engine/general-meta.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1 等 7 个文件）；AI 13 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×3、`src/engine/ai-forecast.ts`×2 等 7 个文件）；检查 10 处（`checks/engine/_checks-skills-1.ts`×3、`checks/modes/_checks-oddity.ts`×3、`checks/engine/_checks-engine-rules.ts`×1 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 替身（zhangfei_tishen）

- 界张飞（zhangfei_jie） · `zhangfei_tishen`（限定技（limited）；回合开始时（on_turn_start））
  - 权威描述：限定技，准备阶段，你可以将体力回复至体力上限，摸以此法回复的体力值数张牌。
  - 引用：实现 7 处（`src/engine/turn-start-phase.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 5 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 7 处（`checks/engine/_checks-spec-optional-23.ts`×3、`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-skills-3b.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 咆哮：使用杀无次数限制，但出杀不是锁定的；没有杀/距离/补牌时不要把所有杀一次打光，蓄爆等包养或收人头更赚。
- 界张飞咆哮：杀被闪抵消后，本回合下一次杀伤害+1；第一刀被闪可继续追击，也可先杀有闪的队友/防具队友触发加伤，再用加伤杀打敌方核心；注意加伤只在本回合。
- 替身（限定技）：准备阶段回复体力至上限并摸回复值数张牌；尽量掉2~3血后发动，别满血空开；1血濒危或急需手牌击杀时也必须开；上回合结束后的体力影响替身收益。
- 武器与距离：张飞摸牌白且怕断距离，丈八蛇矛、诸葛连弩、方天画戟很重要；没有杀/蓄爆时别随便挂武器，防被拆顺借刀。
- 配合与安全：和刘备/曹叡/郭嘉等给牌/卖血将配合；4血无防御，替身没交前有威慑，但别真把自己卖进对方斩杀线，留桃/闪。
- 标张飞没有替身，纯靠蓄杀+包养打一波；一波打不下来或手牌被限制就很难再起。
- 有酒时先酒杀再连续出杀；方天画戟可在最后一张手牌为杀时多目标。

来源：[当阳怒吼——张飞/界张飞（三国杀十周年）](http://sanguosha.game.360.cn/211282862/211290422/211374732.html)、[张飞标准版与界限突破攻略（3DM手游）](https://shouyou.3dmgame.com/gl/50810.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张飞、界张飞）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 咆哮**（张飞、界张飞）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 替身**（界张飞）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 替身**（界张飞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 替身**（界张飞）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 替身**（界张飞）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张飞（zhangfei）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：咆哮（`zhangfei_paoxiao`）

### 界张飞（zhangfei_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：张飞（zhangfei））
- 技能：咆哮（`zhangfei_jie_paoxiao`）、替身（`zhangfei_tishen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangfei
```
