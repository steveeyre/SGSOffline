---
schema: 3
id: simazhao
name: 司马昭
status: auto-draft
sourceHash: a189c1550c1264a6b2a338d26332ec479ed858a1372281015ff23bb15c83a730
guideCovers: ["发动时机·谦吞","卖血安全线·挟征","转化优先级·挟征","使用时机·昭凶","转化优先级·威肆","发动时机·威肆"]
---

# 司马昭（simazhao）

## 形态详情

- 技能组：司马昭（simazhao）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：22（主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`a189c1550c12`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：谦吞（`simazhao_qiantun`）、挟征（`simazhao_xiezheng`）、昭凶（`simazhao_zhaoxiong`）、威肆（`simazhao_weisi`）、荡异（`simazhao_dangyi`）
- 审校状态：auto-draft

## 技能组与差异

### 谦吞（simazhao_qiantun）

- 司马昭（simazhao） · `simazhao_qiantun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色展示至少一张手牌，并与其拼点，其本次拼点牌只能从展示牌中选择。若你赢，你获得其展示的手牌；若你没赢，你获得其未展示的手牌。然后你展示手牌。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/simazhao-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-80.ts`×2、`checks/engine/_checks-zhangfei-sp.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 挟征（simazhao_xiezheng）

- 司马昭（simazhao） · `simazhao_xiezheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：结束阶段，你可以令至多三名角色依次将一张手牌置于牌堆顶，然后视为你使用一张【兵临城下】，结算后若未造成过伤害，你失去1点体力。
  - 引用：实现 1 处（`src/engine/game-actions/simazhao-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

### 昭凶（simazhao_zhaoxiong）

- 司马昭（simazhao） · `simazhao_zhaoxiong`（限定技（limited）；回合开始时（on_turn_start））
  - 权威描述：限定技，准备阶段，若你已受伤且发动过“挟征”，你可以变更势力至晋，失去“谦吞”，然后获得“威肆”“荡异”。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/simazhao-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-offense-80.ts`×1、`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

### 威肆（simazhao_weisi）

- 司马昭（simazhao） · `simazhao_weisi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名其他角色，令其选择其任意张手牌移出游戏直到回合结束，然后视为对其使用一张【决斗】，此牌对其造成伤害后，你获得其所有手牌。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/simazhao-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-offense-80.ts`×2、`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_checks-zhangfei-sp.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 荡异（simazhao_dangyi）

- 司马昭（simazhao） · `simazhao_dangyi`（被动技（passive）；on_damage_dealt；主公技）
  - 权威描述：主公技，当你造成伤害时，你可以令此伤害值+1，本局游戏限X次（X为你获得此技能时已损失体力值+1）。
  - 引用：实现 1 处（`src/engine/game-actions/simazhao-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-1221.ts`×3、`checks/engine/_checks-brawl-offense-86.ts`×3、`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [司马昭攻略（荣耀俱乐部）](https://club-api.c.hihonor.com/thread-29467432-1-1.html)
- [2] [司马昭玩法解析（三国杀咸话）](https://www.163.com/dy/article/KSOBNJRG0546I6UX.html)

### 谦吞

- 出牌阶段限一次，目标展示至少1张手牌后用展示牌拼点；你赢拿展示的全部牌，没赢拿未展示的全部牌。看到对方只亮1张小牌/亮出K时，用自己小牌或大牌对应选择拼赢/拼没赢来拿牌；自己手里保留A/K应对拼点，拼点会展示自己手牌，注意别暴露关键防御。（来源：[1]）
- 谦吞是心理博弈但主动权在司马昭：对方全亮用K则用小牌拿未展示，对方只亮小牌则用大牌拿展示。（来源：[2]）

### 挟征

- 结束阶段令至多三名角色依次将随机1张手牌置于牌堆顶，然后视为使用兵临城下（亮顶4张依次对目标出杀）；若未造成伤害自己失去1点体力。既能拆敌方手牌，也能控顶（把杀/废牌放顶，控下家摸牌/判定）；发动前确认有杀可造成伤害，残血时别白掉血。（来源：[1]）
- **卖血安全线**：3血无防御，不要主动卖血；挟征未造成伤害掉1血要算好，残血时优先确保伤害或放弃挟征。（来源：[1]）
- 挟征可当控顶+输出：把队友/自己的杀控到牌堆顶再兵临城下，或把杀拿走降低下家摸牌质量。（来源：[2]）

### 昭凶

- 限定技，准备阶段若已受伤且发动过挟征，可变势力至晋，失去谦吞、获得威肆/荡异并升级挟征。转型前先用谦吞偷牌，满足条件后尽快发动；变身后不能再靠谦吞控手牌。（来源：[1]）

### 威肆

- 出牌阶段限一次，令目标将任意张手牌扣置到回合结束，然后视为对其使用决斗；决斗造成伤害后获得其所有手牌。目标全扣牌会缺杀易受伤但拿不到牌，留杀则可能拼赢；优先对低血核心/缺杀目标使用，并确保自己有杀接决斗。（来源：[1]）

### 荡异

- 主公技，造成伤害时可令伤害+1，每局限X次（获得技能时已损失体力+1）；留给关键伤害/击杀，不要浪费在1点小伤害；无主公位模式不生效。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（司马昭）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 谦吞**（司马昭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 谦吞**（司马昭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 挟征**（司马昭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 挟征**（司马昭）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **结算 · 挟征**（司马昭）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 昭凶**（司马昭）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 昭凶**（司马昭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 昭凶**（司马昭）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **时机 · 威肆**（司马昭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 威肆**（司马昭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 威肆**（司马昭）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 荡异**（司马昭）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **模式 · 荡异**（司马昭）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=simazhao
```
