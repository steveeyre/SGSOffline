---
schema: 3
id: chengong_sp
name: SP陈宫
status: auto-draft
sourceHash: a0ef276908d707d90b0ce04fb748deeb27741c517032a02734002b6ca9528b90
---

# SP陈宫（chengong_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP陈宫（chengong_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`a0ef276908d7`
- 同族其他技能组（技能组不同，不合并）：[陈宫 / 界陈宫（chengong）](../generals/chengong&chengong_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/chengong_sp.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP陈宫（chengong_sp） | 3 / male / qun | `brawl` | 控制 / 影响手牌 | 狭策、莽伏、设伏 | auto-draft |

## 技能组与差异

### 狭策（chengong_sp_xiace）

- SP陈宫（chengong_sp） · `chengong_sp_xiace`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以令一名角色于其下个出牌阶段仅能使用一张手牌，且此牌额外结算两次。
  - 引用：实现 6 处（`src/engine/game-actions/chengong-sp-skills.ts`×6）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-11.ts`×2）；登记：否
- 文本一致性：一致

### 莽伏（chengong_sp_mangfu）

- SP陈宫（chengong_sp） · `chengong_sp_mangfu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色准备阶段，你可以获得其至多两张手牌并发动等量次“设伏”，此回合结束时，你移去你的剩余“伏兵”并失去等量体力。
  - 引用：实现 6 处（`src/engine/game-actions/chengong-sp-skills.ts`×6）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-ai-b.ts`×3、`checks/engine/_checks-skills-11.ts`×3）；登记：否
- 文本一致性：一致

### 设伏（chengong_sp_shefu）

- SP陈宫（chengong_sp） · `chengong_sp_shefu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。
  - 引用：实现 12 处（`src/engine/game-actions/shefu.ts`×8、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-11.ts`×2）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 莽伏在其他角色准备阶段发动：获得其至多两张手牌，并将等量的牌扣置为“伏兵”；此回合结束时移去剩余伏兵，按剩余伏兵数量失去等量体力。
- 三血将的安全线：残血回合不要一次性拿满两张手牌；优先在伏兵能在回合内被设伏消耗掉的目标和局面下发动，避免回合结束净失血。
- 莽伏扣置的伏兵与设伏共用：伏兵按颜色和类别双重匹配，结束阶段扣置伏兵时优先选本回合敌方最可能打出的牌色与类别，让伏兵尽量在回合内被消耗，压到回合结束的失血量。
- 狭策作为辅助控场：令一名角色于其下个出牌阶段仅能使用一张手牌且该牌额外结算两次；限制敌方核心多刀多锦囊时优先对其使用，己方菜刀关键牌需要加成时再给队友。

来源：[三国杀:陈宫（狭策/莽伏/设伏版本）技能规则词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E9%99%88%E5%AE%AB)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP陈宫）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 狭策**（SP陈宫）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 莽伏**（SP陈宫）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 设伏**（SP陈宫）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **边界 · 设伏**（SP陈宫）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP陈宫（chengong_sp）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：陈宫（chengong））
- 技能：狭策（`chengong_sp_xiace`）、莽伏（`chengong_sp_mangfu`）、设伏（`chengong_sp_shefu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengong_sp
```
