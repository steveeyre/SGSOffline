---
schema: 3
id: yangwan
name: 杨婉
status: auto-draft
sourceHash: 84416057f24137d31fbf4a93ac8b3aedf151196fab8bfdd6cd8a43644322f362
guideCovers: ["代价取舍·追还"]
---

# 杨婉（yangwan）

## 形态详情

- 技能组：杨婉（yangwan）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`84416057f241`
- 同族其他技能组（技能组不同，不合并）：[谋杨婉（yangwan_mou）](../generals/yangwan_mou.md)

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：诱言（`yangwan_youyan`）、追还（`yangwan_zhuihuan`）
- 审校状态：auto-draft

## 技能组与差异

### 诱言（yangwan_youyan）

- 杨婉（yangwan） · `yangwan_youyan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：你的回合内限一次（弃牌阶段开始前复原此技能），当你的牌不因使用或打出而置入弃牌堆时，你可以从牌堆中获得本次置入弃牌堆的牌之外每种花色的牌各一张。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/coop-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-coop-new-generals.ts`×3、`checks/engine/_checks-brawl-offense-82.ts`×1）；登记：否
- 文本一致性：一致

### 追还（yangwan_zhuihuan）

- 杨婉（yangwan） · `yangwan_zhuihuan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一名角色。然后该角色的下个准备阶段，若此期间内对其造成过伤害的角色体力值大于其，则受到其造成的2点伤害，否则随机弃置两张手牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/coop-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-offense-82.ts`×1、`checks/engine/_checks-coop-new-generals.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:杨婉 武将词条（诱言/追还）（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E6%9D%A8%E5%A9%89)
- [2] [三国杀杨婉 - 武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/499)
- [3] [杨婉技能解析（诱言/追还）（站点：斗鱼鱼吧）](https://yuba.douyu.com/postDetail/2129635217361709887)

### 诱言

- 诱言配合：回合内牌因弃置入弃牌堆时，可从牌堆获得本次弃牌花色之外每种花色各一张；回合内算计弃牌时优先留红色泛用牌，弃黑色牌换不同花色补牌，配合追还的回合外节奏。（来源：[1]）

### 追还

- 追还代价取舍：结束阶段选择一名角色；其下个准备阶段，此期间内对其造成过伤害的角色，体力值大于其则受到其造成的2点伤害，否则随机弃置两张手牌。给被集火的队友挂追还可反伤压血线，给自己挂则靠体力优势反打，选目标前先比较双方体力与伤害来源。（来源：[1]）
- 杨婉可稳可险，在稳定牌差致胜和反伤获益之间抉择；追还反伤2点只在伤害来源体力大于目标时成立，体力不占优时触发的是随机弃两张牌，别把追还当成稳定反伤。（来源：[2]）
- 追还结算看准备阶段体力差：期间打过目标的角色血量比目标高才吃2点反伤，否则被随机弃两牌；挂队友时确认其能活到下个准备阶段，挂自己则保证血线不低于伤害来源。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（杨婉）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 诱言**（杨婉）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 诱言**（杨婉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 诱言**（杨婉）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 追还**（杨婉）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 追还**（杨婉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangwan
```
