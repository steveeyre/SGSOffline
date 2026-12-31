---
schema: 3
id: xiahourong
name: 夏侯荣
status: auto-draft
sourceHash: b38da74ec949998dc16e0daa549e4c252abce1317f46ae00ddc7b03fded46f8a
guideCovers: ["卖血安全线·奋剑","转化优先级·奋剑"]
---

# 夏侯荣（xiahourong）

## 形态详情

- 技能组：夏侯荣（xiahourong）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：2 条操作逻辑
- 本文件源哈希：`b38da74ec949`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：奋剑（`xiahourong_fenjian`）
- 审校状态：auto-draft

## 技能组与差异

### 奋剑（xiahourong_fenjian）

- 夏侯荣（xiahourong） · `xiahourong_fenjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合各限一次，当你需要对其他角色使用【决斗】或【桃】时，你可以令你受到的伤害+1直到本回合结束，然后你视为使用之。
  - 引用：实现 10 处（`src/engine/game-actions/xiahourong-skills.ts`×8、`src/engine/hand-tendency.ts`×1、`src/engine/skill-state.ts`×1）；AI 6 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 21 处（`checks/engine/_checks-xiahourong.ts`×16、`checks/engine/_checks-ai-legality.ts`×2、`checks/engine/_checks-simayi-shen.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【江山如故—转】转夏侯荣：进可攻，退可辅（站点：哔哩哔哩）](https://www.bilibili.com/read/cv28438898/?opus_fallback=1)

### 奋剑

- 奋剑卖血安全线：每回合限一次，需要对其他角色使用决斗或桃时，可令自己受到的伤害+1直到本回合结束，然后视为使用之；同一回合多次发动叠加受伤增伤，血线低时慎开，装备白银狮子可抵消该负面影响。（来源：[1]）
- 奋剑转化优先级：用决斗时，手牌杀数量充足可不考虑负面效果，杀不多则优先挑手牌数较少的角色；用桃多在回合外救濒死队友，受伤增加的同时会承担一定嘲讽，先确认自己血线能承受。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯荣）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 奋剑**（夏侯荣）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 奋剑**（夏侯荣）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 奋剑**（夏侯荣）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **回复 · 奋剑**（夏侯荣）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahourong
```
