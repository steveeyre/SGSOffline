---
schema: 3
id: guanyu_mou
name: 谋关羽
status: auto-draft
sourceHash: ed954952b0e7b7c46d41ec4d53e2c99f0a3a12a44cf45d212303bd689a8c5e0b
guideCovers: ["代价取舍·威势","补牌分配·威势","转化优先级·倨傲","发动时机·倨傲"]
---

# 谋关羽（guanyu_mou）

## 形态详情

- 技能组：谋关羽（guanyu_mou）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：13（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`ed954952b0e7`
- 同族其他技能组（技能组不同，不合并）：[关羽 / 界关羽（guanyu）](../generals/guanyu&guanyu_jie.md)、[SP关羽（guanyu_sp）](../generals/guanyu_sp.md)

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：关羽（guanyu））
- 技能：冠武（`guanyu_mou_guanwu`）、威势（`guanyu_mou_weishi`）、倨傲（`guanyu_mou_juao`）
- 审校状态：auto-draft

## 技能组与差异

### 冠武（guanyu_mou_guanwu）

- 谋关羽（guanyu_mou） · `guanyu_mou_guanwu`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，回合开始时，你从场上，弃牌堆，牌堆中获得【青龙偃月刀】。本轮你每使用两张【杀】后，你本轮通过【杀】造成的伤害+1。
  - 引用：实现 2 处（`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 威势（guanyu_mou_weishi）

- 谋关羽（guanyu_mou） · `guanyu_mou_weishi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合每项限一次，1.你成为其他角色非伤害牌目标后，可弃置半数手牌（向上取整），令此牌对你无效；2.其他角色使用目标包括你的伤害牌结算后，你可摸两张牌，并可对其使用一张【杀】。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-brawl-offense-16.ts`×5、`checks/engine/_checks-five-new-generals.ts`×3）；登记：否
- 文本一致性：一致

### 倨傲（guanyu_mou_juao）

- 谋关羽（guanyu_mou） · `guanyu_mou_juao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置一张牌然后视为对攻击范围内任意名其他角色使用一张无次数限制的【杀】或普通锦囊牌，若如此做，此牌目标下次使用的【杀】或普通锦囊牌无次数限制且须额外指定你为目标。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1 等 4 个文件）；检查 9 处（`checks/engine/_checks-brawl-offense-16.ts`×4、`checks/engine/_checks-five-new-generals.ts`×3、`checks/engine/_checks-ai-legality.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [端阳庆典新将谋关羽技能说明（站点：三国杀一将成名官网）](https://x.sanguosha.com/news/20260616_2004_3116.html)
- [2] [端阳庆典谋关羽首发公告（站点：荣耀俱乐部）](https://club-api.c.hihonor.com/cn/thread-30258972-1-1.html)

### 冠武

- 冠武为锁定技：回合开始自动从场上/弃牌堆/牌堆获得【青龙偃月刀】，本轮每使用两张【杀】本轮杀伤害+1；回合内优先把【杀】打在高价值目标上，叠好两张杀的增伤节奏。（来源：[1]）

### 威势

- 威势代价取舍：被非伤害牌指定后才可弃半数手牌（向上取整）令此牌无效；弃置时先丢废牌、冗余锦囊和装备，手里留闪、桃、无懈等关键响应牌，别把要防御的牌弃掉。（来源：[1]）
- 威势补牌分配：被伤害牌打中后摸两张牌并可反打一张【杀】；补到的牌先留足自己回合外防御，再把杀、酒、决斗等输出牌交给当前回合能立即行动的队友。（来源：[1]）
- 威势两项每回合各限一次：非伤害牌被指定时弃牌抵消，伤害牌结算后摸二并可反打；不要为抵消一张无关轻锦囊把手牌弃空。（来源：[2]）

### 倨傲

- 倨傲转化优先级：优先把废牌、冗余牌转化成【杀】或顺手牵羊、过河拆桥、决斗这类即时收益锦囊；无中生有、桃等自保牌必须留在手里。（来源：[1]）
- 倨傲发动时机：出牌阶段先打常规牌再开倨傲；指定敌人后其下次使用【杀】或普通锦囊必须以你为目标且无距离次数限制，注意别把己方脆皮卷入，也可用来逼敌方核心先出手。（来源：[1]）
- 倨傲目标多选攻击范围内可被集火的敌人，威胁大的后排优先；一次可指定任意名攻击范围内其他角色。（来源：[1]）
- 倨傲出牌阶段限一次：弃一张牌视为对攻击范围内任意名其他角色使用一张【杀】或普通锦囊，被指定目标下次出杀/锦囊须额外指定你为目标且无距离次数限制，选目标前先判断己方站位。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋关羽）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 冠武**（谋关羽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 威势**（谋关羽）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 威势**（谋关羽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 威势**（谋关羽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 威势**（谋关羽）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 倨傲**（谋关羽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 倨傲**（谋关羽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 倨傲**（谋关羽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 倨傲**（谋关羽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 倨傲**（谋关羽）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanyu_mou
```
