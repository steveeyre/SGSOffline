---
schema: 3
id: liubei
name: 刘备 / 界刘备
status: auto-draft
sourceHash: cc6c20bd48fc6429560ca1ccbf6446a4ba6234c564b536cae1c7ac3d0a2cf883
---

# 刘备 / 界刘备（liubei）

## 形态详情

- 技能组：刘备（liubei）、界刘备（liubei_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：2
- 审校优先级：13（无 AI 引用：激将；主公技模式差异；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`cc6c20bd48fc`
- 同族其他技能组（技能组不同，不合并）：[神刘备（liubei_shen）](../generals/liubei_shen.md)、[SP刘备（liubei_sp）](../generals/liubei_sp.md)、[闪刘备（liubei_shan）](../generals/liubei_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘备（liubei） | 4 / male / shu | `classic2013` | 辅助 / 主动补牌 | 仁德、激将 | auto-draft |
| 界刘备（liubei_jie） | 4 / male / shu | `balance`、`balance_ext`、`brawl` | 辅助 / 主动补牌 | 仁德、激将 | auto-draft |

### 刘备（liubei）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`
- 变体关系：无
- 技能：仁德（`liubei_rende`）、激将（`liubei_jijiang`）

### 界刘备（liubei_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：4 / male / shu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：刘备（liubei））
- 技能：仁德（`liubei_jie_rende`）、激将（`liubei_jie_jijiang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liubei.json`。

## 技能组与差异

### 仁德（liubei_rende）

- 界刘备（liubei_jie） · `liubei_jie_rende`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以交给一名其他角色若干张手牌，然后若你此次给出了本阶段的第二张“仁德”牌，你可以视为使用一张基本牌
  - 引用：实现 13 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/game-actions/skill-use.ts`×2 等 7 个文件）；AI 8 处（`src/engine/local-ai-play.ts`×4、`src/engine/ai-damage.ts`×2、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 15 处（`checks/engine/_checks-skills-2.ts`×7、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-brawl-state.ts`×1 等 8 个文件）；登记：否
- 刘备（liubei） · `liubei_rende`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可将若干张手牌给予其他角色。每通过此技能给出第二张牌时，回复1点体力。
  - 引用：实现 7 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/respond-batch.ts`×1、`src/engine/game-actions/skill-use.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×2、`src/engine/ai-damage.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 7 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-zero-assert.ts`×1 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 激将（liubei_jijiang）

- 界刘备（liubei_jie） · `liubei_jie_jijiang`（被动技（passive）；回合结束时（on_turn_end）；主公技）
  - 权威描述：主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。
  - 引用：实现 9 处（`src/engine/game-actions/lord-skills.ts`×3、`src/engine/game-actions/zhugeguo-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-brawl-state.ts`×6、`checks/engine/_skill-confirm-policy.ts`×3、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 刘备（liubei） · `liubei_jijiang`（被动技（passive）；回合结束时（on_turn_end）；主公技）
  - 权威描述：主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。
  - 引用：实现 6 处（`src/engine/game-actions/lord-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/lord-more-skills.ts`×1 等 5 个文件）；AI 0 处（无）；检查 7 处（`checks/engine/_checks-brawl-state.ts`×4、`checks/engine/_skill-confirm-policy.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀刘备使用攻略（3DM手游）](https://shouyou.3dmgame.com/gl/50751.html)
- [2] [三国杀刘备标准版与界限突破攻略（3DM手游）](https://shouyou.3dmgame.com/gl/50751.html)

### 仁德给牌

- 把牌集中给最能把牌转化成收益的核心（张飞、黄月英、孙尚香、华佗等），不要平均撒牌；给完后自己至少保留闪/桃/无懈等防御牌。（来源：[1]）

### 界刘备

- 每名角色每阶段只能给一次，出手前一次想清楚给谁哪些牌，避免先给一张再想补牌时已不能给同一人；把第二张仁德牌留给关键时点（回复体力或视为使用杀/酒等基本牌）。（来源：[1]）

### 标刘备

- 凑满2张触发回复体力，血线不安全时优先凑2张给核心并回血；满血且无回复需求时再考虑牌效最大化。（来源：[1]）

### 激将

- 有蜀势力队友时，需要用杀或响应南蛮入侵/决斗时优先发动激将，省下自己的杀；可先把杀给蜀将再激将形成联动；无主公位模式按无此技能处理。（来源：[1]）

### 激将倾向进攻与防守两端

- 回合外可用蜀将的杀响应南蛮/决斗，回合内缺杀时也能让蜀将代出。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘备、界刘备）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 仁德**（刘备、界刘备）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 仁德**（刘备）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 激将**（刘备、界刘备）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **模式 · 激将**（刘备、界刘备）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **结算 · 仁德**（界刘备）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liubei
```
