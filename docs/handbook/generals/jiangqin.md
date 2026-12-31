---
schema: 3
id: jiangqin
name: 蒋钦
status: auto-draft
sourceHash: 1e3945cad1ce4cf0d76a5bef874476956c52031fb4cf5fb5ca037b66cdcda408
guideCovers: ["发动时机·尚义","代价取舍·尚义","代价取舍·俭衣"]
---

# 蒋钦（jiangqin）

## 形态详情

- 技能组：蒋钦（jiangqin）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`1e3945cad1ce`

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/偷牌
- 技能：尚义（`jiangqin_shangyi`）、俭衣（`jiangqin_jianyi`）
- 审校状态：auto-draft

## 技能组与差异

### 尚义（jiangqin_shangyi）

- 蒋钦（jiangqin） · `jiangqin_shangyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，令一名有手牌的其他角色观看你的手牌，然后你观看其手牌，并获得其中的一张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-offense-31.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-2.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 俭衣（jiangqin_jianyi）

- 蒋钦（jiangqin） · `jiangqin_jianyi`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，其他角色的回合结束时，若弃牌堆中有本回合因弃置而置入的防具牌，你选择一张获得之。
  - 引用：实现 4 处（`src/engine/turn-end-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-locked-ai.ts`×1、`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀蒋钦技能介绍与玩法介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-430.html)
- [2] [三国杀：蒋钦其实真不烂的技能解析（站点：网易订阅）](https://www.163.com/dy/article/LB2KQKQM0546I6UX.html)
- [3] [『攻略创作者』蒋钦教学（站点：4399手机游戏网）](https://a.4399.cn/gl/32132783_83975.html)

### 尚义

- 出牌阶段限一次，弃置一张牌，令一名有手牌的其他角色观看你的手牌，然后你观看其手牌并获得其中一张；牌差一进一出持平，收益主要在信息和定向拿关键牌。（来源：[1]）
- **发动时机**：尚义放在出牌阶段前期、出杀和拆锦囊之前，先看光敌方手牌再决定骗闪、集火顺序；优先选手牌握有桃、连弩、防具或关键锦囊的敌人。（来源：[1]）
- 尚义弃牌代价：弃低价值冗余牌（小点数装备、用剩锦囊），保留闪、桃；被目标反看手牌时，手里有防御牌更稳。（来源：[1]）
- 尚义先看光对方手牌，就知道其有没有闪、桃、无懈，本轮先打谁、要不要骗闪都有答案；拿牌由自己挑，定向拿走最关键的一张。（来源：[2]）
- 尚义相当于把任意一张手牌当明着拿对方一张手牌的顺手牵羊；负面是对方也能看你的手牌，有一张牌的收益就不算亏，手里防御牌留足再发动。（来源：[3]）

### 俭衣

- 锁定技，其他角色回合结束时，若弃牌堆中有本回合因弃置而置入的防具牌，选择一张获得之；替换顶掉原有防具不算弃置，只有被拆或被弃牌技能扔进弃牌堆的防具才捡得到。（来源：[1]）
- 俭衣捡到防具优先穿在自己身上保命；4血吴将，防御装优先级高于进攻装。（来源：[1]）
- 俭衣存在感不强：防具被顶掉不算弃置，必须靠过河拆桥或其他弃置牌技能让防具进弃牌堆，才能白捡白银狮子、藤甲之类。（来源：[2]）

### 其他要点

- 拿牌定向：优先拿桃、防具、连弩、关键锦囊，其次拆其手里的闪。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蒋钦）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 尚义**（蒋钦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 尚义**（蒋钦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 尚义**（蒋钦）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 俭衣**（蒋钦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 俭衣**（蒋钦）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangqin
```
