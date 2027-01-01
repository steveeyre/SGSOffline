---
schema: 3
id: xunyu_sp
name: SP荀彧
status: auto-draft
sourceHash: df4b495de6c936195cdd10003641cce8d21eefa097f96e436114a8339c94b93f
guideCovers: ["发动时机·迴策","卖血安全线·异合","补牌分配·异合","使用时机·赍志"]
---

# SP荀彧（xunyu_sp）

## 形态详情

- 技能组：SP荀彧（xunyu_sp）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：15（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`df4b495de6c9`
- 同族其他技能组（技能组不同，不合并）：[界荀彧（xunyu）](../generals/xunyu.md)、[族荀彧（xunyu_zu）](../generals/xunyu_zu.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：迴策（`xunyu_sp_huice`）、异合（`xunyu_sp_yihe`）、赍志（`xunyu_sp_jizhi`）
- 审校状态：auto-draft

## 技能组与差异

### 迴策（xunyu_sp_huice）

- SP荀彧（xunyu_sp） · `xunyu_sp_huice`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以依次与两名不同的角色拼点，然后每次赢的角色各对另一次拼点中没赢的角色造成1点伤害。
  - 引用：实现 7 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×5、`src/engine/game-actions/pindian.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×5、`checks/engine/_checks-brawl-offense-69.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：是
- 文本一致性：一致

### 异合（xunyu_sp_yihe）

- SP荀彧（xunyu_sp） · `xunyu_sp_yihe`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，回合内各限一次，当一名角色受到伤害时，若其与来源的体力值和手牌数大小关系：不同，此伤害+1；相同，双方各摸两张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xunyu-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 赍志（xunyu_sp_jizhi）

- SP荀彧（xunyu_sp） · `xunyu_sp_jizhi`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，其他角色不能对你使用【桃】；当你每回合首次进入濒死状态时，你回复1点体力。
  - 引用：实现 3 处（`src/engine/game-actions/xunyu-sp-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [蚀心入魔疑——荀彧攻略：迴策拼点与异合摸牌（站点：哔哩哔哩）](https://www.bilibili.com/opus/1074068138471981074)
- [2] [蚀心入魔疑简评：SP荀彧 迴策/异合/赍志（站点：哔哩哔哩）](https://www.bilibili.com/opus/1071168477214015495)

### 迴策

- **发动时机**：出牌阶段发动；先看第一次拼点情况——倾向找敌人拼，赢了保底收益高，第二次视场上体力手牌数补队友或敌人；输了第二次倾向找队友。（来源：[1]）
- 迴策交叉直伤：场上不足三人时后半段不执行；两赢可对两个敌人各打1点，一赢一输收益最稳定，双输自己各吃1点。（来源：[2]）

### 异合

- **卖血安全线**：故意让双方大小关系不同可触发加伤，但自己也可能被反加伤；3血将，双输时自己会吃两位角色各1点伤害，场上无队友时保证自己两血配合赍志生存。（来源：[1]）
- **补牌分配**：大小关系相同触发双方各摸两张，类似大忘隙；给队友制造同血同牌条件时摸牌收益最大，摸到的牌优先留防御。（来源：[1]）

### 赍志

- 其他角色不能对你使用桃；每回合首次进入濒死状态时回复1点体力。使用时机：没有桃救兜底，濒死只能靠赍志回1血，血量压到1后不要硬挨第二刀。（来源：[1]）
- 赍志拒桃：敌方桃不能救你，队友也不能用桃抬你；每回合一次濒死回1血，回合外保留闪桃之外的防御手段。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP荀彧）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 迴策**（SP荀彧）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 迴策**（SP荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 异合**（SP荀彧）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 异合**（SP荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 赍志**（SP荀彧）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 赍志**（SP荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 赍志**（SP荀彧）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunyu_sp
```
