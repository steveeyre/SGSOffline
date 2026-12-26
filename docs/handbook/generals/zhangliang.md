---
schema: 3
id: zhangliang
name: 张梁
status: auto-draft
sourceHash: 93c7641f7800de836d13bbc6d88e81ada3743e4cbda83cdcc089349fd5ff7342
---

# 张梁（zhangliang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张梁（zhangliang）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`93c7641f7800`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangliang.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张梁（zhangliang） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 集军、方统 | auto-draft |

## 技能组与差异

### 集军（zhangliang_jijun）

- 张梁（zhangliang） · `zhangliang_jijun`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌指定自己为目标后，你可以进行一次判定，然后你获得判定牌或将判定牌置于你的武将牌上，称为“方”。
  - 引用：实现 4 处（`src/engine/game-actions/zhangliang-skills.ts`×2、`src/engine/game-actions/judge.ts`×1、`src/engine/pending-context.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhangfei-sp.ts`×2）；登记：否
- 文本一致性：一致

### 方统（zhangliang_fangtong）

- 张梁（zhangliang） · `zhangliang_fangtong`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以将一张手牌置入“方”中，然后你可以移去任意张“方”，对一名其他角色造成1点雷电伤害（若移去的“方”的点数之和等于36，改为造成3点雷电伤害）。
  - 引用：实现 1 处（`src/engine/game-actions/zhangliang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhangfei-sp.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张梁）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 集军**（张梁）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 集军**（张梁）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 方统**（张梁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 方统**（张梁）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 张梁（zhangliang）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：集军（`zhangliang_jijun`）、方统（`zhangliang_fangtong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliang
```
