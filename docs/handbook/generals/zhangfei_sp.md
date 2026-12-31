---
schema: 3
id: zhangfei_sp
name: SP张飞
status: auto-draft
sourceHash: b4b070c77e3f437960ef604be4155c54b4261fcffd6888ffa30123d5ec363c2c
guideCovers: ["转化优先级·暴喝","发动时机·暴喝","给牌目标·虚势","发动时机·虚势"]
---

# SP张飞（zhangfei_sp）

## 形态详情

- 技能组：SP张飞（zhangfei_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`b4b070c77e3f`
- 同族其他技能组（技能组不同，不合并）：[张飞 / 界张飞（zhangfei）](../generals/zhangfei&zhangfei_jie.md)、[谋张飞（zhangfei_mou）](../generals/zhangfei_mou.md)

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：张飞（zhangfei））
- 技能：暴喝（`zhangfei_sp_baohe`）、虚势（`zhangfei_sp_xushi`）
- 审校状态：auto-draft

## 技能组与差异

### 暴喝（zhangfei_sp_baohe）

- SP张飞（zhangfei_sp） · `zhangfei_sp_baohe`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：一名角色的出牌阶段结束时，你可以弃置两张牌，然后视为你对攻击范围内包含其的所有角色使用一张无距离限制的【杀】，当其中一名目标响应此【杀】后，此【杀】对剩余目标造成的伤害+1。
  - 引用：实现 1 处（`src/engine/game-actions/zhangfei-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhangfei-sp.ts`×2）；登记：否
- 文本一致性：一致

### 虚势（zhangfei_sp_xushi）

- SP张飞（zhangfei_sp） · `zhangfei_sp_xushi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给任意名角色各一张牌，然后你获得两倍数量的【影】。
  - 引用：实现 1 处（`src/engine/game-actions/zhangfei-sp-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zhangfei-sp.ts`×2、`checks/engine/_checks-brawl-offense-12.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀张飞各版本技能一览（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%BC%A0%E9%A3%9E)
- [2] [轻辎1031江山如故转包新武将制图速递：张飞暴喝/虚势（站点：哔哩哔哩）](https://www.bilibili.com/opus/858636886726410249)

### 暴喝

- **发动时机**：在其他角色出牌阶段结束时触发；优先在多名敌人处在自己攻击范围、且对方闪储量有限时发动，靠首个目标闪掉后的后续增伤打多目标压血线。（来源：[1]）
- **转化优先级**：暴喝本身弃置两张牌，素材优先留冗余牌和虚势获得的“影”，不要把杀、桃、关键锦囊当弃牌素材。（来源：[1]）
- 暴喝是两牌换定向万箭：有人闪掉后续目标增伤；虚势类仁德给牌后获得两倍白板“影”，“影”可在自己回合内配合暴喝弃掉，作为输出素材循环。（来源：[2]）

### 虚势

- **发动时机**：出牌阶段先交牌攒“影”，再用“影”配合暴喝弃置输出；给牌优先给队友补牌，自己至少留足防御再交多余手牌。（来源：[1]）
- **给牌目标**：可交给任意名角色各一张；交得越多获得的“影”越多，但残局血线紧张时不要为攒“影”把防御牌交光。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP张飞）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 暴喝**（SP张飞）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 暴喝**（SP张飞）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 暴喝**（SP张飞）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 暴喝**（SP张飞）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 虚势**（SP张飞）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 虚势**（SP张飞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangfei_sp
```
