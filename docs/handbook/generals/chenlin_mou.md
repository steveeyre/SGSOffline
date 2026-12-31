---
schema: 3
id: chenlin_mou
name: 谋陈琳
status: auto-draft
sourceHash: 8d57ec65f516fff3ad4576e63be1a86b214add3c9b2716f5ae534ae652a93a4a
guideCovers: ["给牌目标·邀作","卖血安全线·邀作"]
---

# 谋陈琳（chenlin_mou）

## 形态详情

- 技能组：谋陈琳（chenlin_mou）
- 定位：牌差 / 偷牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`8d57ec65f516`
- 同族其他技能组（技能组不同，不合并）：[陈琳（chenlin）](../generals/chenlin.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：陈琳（chenlin））
- 技能：邀作（`chenlin_mou_yaozuo`）、撰文（`chenlin_mou_zhuanwen`）
- 审校状态：auto-draft

## 技能组与差异

### 邀作（chenlin_mou_yaozuo）

- 谋陈琳（chenlin_mou） · `chenlin_mou_yaozuo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令所有其他角色选择是否交给你一张牌（你以此法获得的牌不计入手牌上限）。选择不交给你牌的角色本回合下一次受到你造成的伤害+1。然后你对一名其他角色发动一次“撰文”。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-five-new-generals.ts`×3）；登记：否
- 文本一致性：一致

### 撰文（chenlin_mou_zhuanwen）

- 谋陈琳（chenlin_mou） · `chenlin_mou_zhuanwen`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以展示牌堆顶的X张牌（X为你的手牌数，至多为5）并选择一项对一名角色执行：1.对其使用其中的伤害牌（无距离次数限制）；2.令其获得其中的非伤害牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-five-new-generals.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀十周年：谋陈琳拼手速增伤，撰文攻击辅助（站点：QQ浏览器资讯）](https://browser.qq.com/mobile/news?doc_id=49866f1915156452&s1=108&s2=10804&s3=10804018&ch=1)
- [2] [【邀作】十周年正式服新武将谋陈琳上线制图速递（站点：哔哩哔哩）](https://www.bilibili.com/read/cv39121533/)

### 邀作

- 邀作出牌阶段限一次：令所有其他角色选择是否交给你一张牌，以此法获得的牌不计入手牌上限。（来源：[1]）
- 邀作无牌耗、无血耗，属于白嫖过牌；自身3血脆皮，不要为多收牌把手牌结构暴露后强行接战。（来源：[1]）
- 邀作与撰文都无消耗：邀作收来的牌不计入手牌上限，可放心攒手牌支撑撰文的展示张数。（来源：[2]）
- 不交牌的角色吃到本回合下次伤害+1的标记；出牌阶段先发动邀作摸牌拿资源，再按标记优先级安排击杀顺序。（来源：[2]）

### 撰文

- 撰文结束阶段发动：展示牌堆顶X张牌（X为你的手牌数，至多5）；对队友选其中非伤害牌令其获得，对敌人选其中伤害牌使用。（来源：[1]）
- 撰文目标按身份选：队友缺牌时补非伤害牌，敌人残血时用伤害牌压血线；剩余牌放回牌堆顶。（来源：[1]）
- 撰文二选一：伏诛（对敌人用伤害牌）或闭月式补牌（给队友非伤害牌），按场面是进攻还是保人选择。（来源：[2]）

### 其他要点

- 未交牌的角色本回合下一次受到你造成的伤害+1：优先集火被标记的敌人，把增伤打在能收掉的残血目标上。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋陈琳）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 邀作**（谋陈琳）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 邀作**（谋陈琳）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 邀作**（谋陈琳）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 撰文**（谋陈琳）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **目标 · 撰文**（谋陈琳）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenlin_mou
```
