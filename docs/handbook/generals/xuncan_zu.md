---
schema: 3
id: xuncan_zu
name: 族荀粲
status: auto-draft
sourceHash: 4b109260ed1b271c15db76e2ef92c99b6de52835bfcec4ae6b0b74e6035687fc
guideCovers: ["转化优先级·熨身","发动时机·熨身","卖血安全线·伤神","补牌分配·伤神","使用时机·分钗","转化优先级·分钗"]
---

# 族荀粲（xuncan_zu）

## 形态详情

- 技能组：族荀粲（xuncan_zu）
- 定位：回复
- 合并形态数：1
- 审校优先级：19（变体（族））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`4b109260ed1b`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：熨身（`xuncan_zu_fushen`）、伤神（`xuncan_zu_shangshen`）、分钗（`xuncan_zu_fenchai`）、蹈节（`xuncan_zu_daojie`）
- 审校状态：auto-draft

## 技能组与差异

### 熨身（xuncan_zu_fushen）

- 族荀粲（xuncan_zu） · `xuncan_zu_fushen`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色回复 1 点体力，然后选择一项：1.其视为对你使用一张冰【杀】；2.视为对其使用一张冰【杀】。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/zu-xun-lu-skills.ts`×1）；AI 5 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 伤神（xuncan_zu_shangshen）

- 族荀粲（xuncan_zu） · `xuncan_zu_shangshen`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当每回合第一次有角色受到属性伤害后，你可以执行一次【闪电】判定，令其将手牌摸至四张。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zu-xun-lu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-damage.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 分钗（xuncan_zu_fenchai）

- 族荀粲（xuncan_zu） · `xuncan_zu_fenchai`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，若首次成为你技能目标的异性角色存活，你的判定牌视为♥️，否则视为♠️。
  - 引用：实现 4 处（`src/engine/game-actions/judge-extra-hooks.ts`×1、`src/engine/game-actions/skill-side-effects.ts`×1、`src/engine/game-actions/zu-xun-lu-skills.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-skill-option.ts`×2、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-xun-zu-audit.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 蹈节（xuncan_zu_daojie）

- 族荀粲（xuncan_zu） · `xuncan_zu_daojie`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去 1 点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 引用：实现 1 处（`src/engine/game-actions/options.ts`×1）；AI 3 处（`src/engine/ai-skill-option.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-xun-zu-audit.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀族荀粲武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/525)
- [2] [族荀粲武将攻略：熨身回血与伤神补牌心得（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1738668-1-1.html)

### 熨身

- **发动时机**：出牌阶段限一次，令一名其他角色回复1点体力，然后二选一：其视为对你使用一张冰【杀】，或视为对其使用一张冰【杀】。（来源：[1]）
- **转化优先级**：让残血核心队友回血、自己吃雷/冰杀触发伤神补牌是常用打法；也可直接对敌人出冰杀压血线。（来源：[1]）

### 伤神

- **卖血安全线**：每回合第一次有角色受到属性伤害后，可进行一次【闪电】判定并令其手牌摸至四张；3血辅助，别为补牌主动卖血；配合卖血女武将收益最大化。（来源：[1]）
- **补牌分配**：补到4牌类似节命，优先给团队核心；判定结果受分钗影响，先保异性队友存活。（来源：[1]）
- 伤神在张华、火攻等属性伤害较多的局面补牌能力明显；分钗尽量挂到女性队友身上，否则所有判定都变黑桃，荀粲收益大幅下降。（来源：[2]）

### 分钗

- **使用时机**：首次成为你技能目标的异性角色存活，你的判定牌视为红桃；已死亡则视为黑桃；优先挂女性队友保住红桃判定，八卦判闪、不怕乐；场上无女武将时可通过蹈节丢弃分钗。（来源：[1]）
- **转化优先级**：红桃判定让伤神闪电判定与八卦更稳；分钗失效后判定回归随机，注意留桃兜底。（来源：[1]）

### 其他要点

- 常用打法是自己手牌不多时让残血核心队友回1点体力，自己吃一刀雷杀再摸牌，辅助队友并自己卖血补牌。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族荀粲）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 熨身**（族荀粲）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 熨身**（族荀粲）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 熨身**（族荀粲）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **回复 · 熨身**（族荀粲）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 伤神**（族荀粲）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 伤神**（族荀粲）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 伤神**（族荀粲）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **机制 · 分钗**（族荀粲）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 分钗**（族荀粲）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 分钗**（族荀粲）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 分钗**（族荀粲）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **机制 · 蹈节**（族荀粲）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 蹈节**（族荀粲）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuncan_zu
```
