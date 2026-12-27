---
schema: 3
id: zhonghui_jie
name: 界钟会
status: auto-draft
sourceHash: 2d2f0a83bcbd7c4af77b6eb2139bb2f1aa25890d1832278787dd0d5cf31e0399
---

# 界钟会（zhonghui_jie）

## 形态详情

- 技能组：界钟会（zhonghui_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`2d2f0a83bcbd`
- 同族其他技能组（技能组不同，不合并）：[族钟会（zhonghui_zu）](../generals/zhonghui_zu.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界钟会（zhonghui_jie） | 4 / male / wei | `brawl` | 防御 / 肉盾 | 权计、自立 | auto-draft |

### 界钟会（zhonghui_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：权计（`zhonghui_quanji`）、自立（`zhonghui_zili`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhonghui_jie.json`。

## 技能组与差异

### 权计（zhonghui_quanji）

- 界钟会（zhonghui_jie） · `zhonghui_quanji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你造成或受到1点伤害后，你可以摸一张牌并令当前回合角色将一张手牌置于你的武将牌上，称为“权”（你的手牌上限增加“权”的数量）。
  - 引用：实现 10 处（`src/engine/game-actions/zhonghui-skills.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 9 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-17.ts`×2）；登记：否
- 文本一致性：一致

### 自立（zhonghui_zili）

- 界钟会（zhonghui_jie） · `zhonghui_zili`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，一名角色的准备阶段，若“权”的数量不小于3，你选择一项：1.回复1点体力；2.摸两张牌。若如此做，你减1点体力上限，获得技能“排异”。
  - 引用：实现 6 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/options.ts`×1、`src/engine/game-actions/respond-common.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/ai-taunt.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [武将测评｜界钟会（三国杀OL）（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=2345884)
- [2] [三国杀界·钟会技能介绍（站点：三国杀移动版官网）](https://wwwtest.sanguosha.cn/hero-detail-368.html)

### 权计

- 当你造成或受到1点伤害后，可以摸一张牌并令当前回合角色将一张手牌置于你的武将牌上，称为“权”；每有一张“权”，你的手牌上限+1。（来源：[1]）
- 权计是慢热发育技，可适当主动输出或放防御触发权计攒权，但不要为攒权把自己卖进濒死；4血身板前期容错尚可，觉醒后扣体力上限血线会变薄。（来源：[1]）
- 适当主动放弃防御或减少用牌以触发权计，在调整手牌的同时加速觉醒；权攒到3张即可在准备阶段觉醒。（来源：[2]）

### 权计造成伤害与受到伤害都能触发

- 自己回合打伤害攒权时拿的是自己的手牌做权，会亏手牌；别人回合打你受伤则拿对手一张手牌做权。（来源：[1]）

### 自立

- 觉醒技，一名角色的准备阶段，若“权”的数量不小于3，选回复1点体力或摸两张牌，然后减1点体力上限并获得技能“排异”。（来源：[1]）
- 自立觉醒后通过排异为队友和自己补充手牌，注意不要误伤队友；也可尝试用排异造成伤害终结脆弱敌人。（来源：[2]）

### 其他要点

- 觉醒前攒下的权牌留给觉醒后排异调用；当前血线低选回血，手牌空虚选摸两牌；觉醒后优先对比双方手牌再决定排异打伤害还是给队友补牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界钟会）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 权计**（界钟会）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **留牌 · 权计**（界钟会）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 自立**（界钟会）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 自立**（界钟会）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhonghui_jie
```
