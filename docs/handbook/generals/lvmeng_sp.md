---
schema: 3
id: lvmeng_sp
name: SP吕蒙
status: auto-draft
sourceHash: 83d9560b7af63c9a4402e68c7b4026759da648090cb96b0b38d31c6c91d33f98
guideCovers: ["发动时机·克己","代价取舍·克己","发动时机·博图","使用时机·揭江","发动时机·揭江"]
---

# SP吕蒙（lvmeng_sp）

## 形态详情

- 技能组：SP吕蒙（lvmeng_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：16（变体（SP）；无检查引用：克己）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`83d9560b7af6`
- 同族其他技能组（技能组不同，不合并）：[谋吕蒙（lvmeng_mou）](../generals/lvmeng_mou.md)、[界吕蒙（lvmeng_jie）](../generals/lvmeng_jie.md)

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：克己（`lvmeng_sp_keji`）、博图（`lvmeng_sp_botu`）、揭江（`lvmeng_sp_jiejiang`）
- 审校状态：auto-draft

## 技能组与差异

### 克己（lvmeng_sp_keji）

- SP吕蒙（lvmeng_sp） · `lvmeng_sp_keji`（主动技（active）；弃牌阶段（on_discard））
  - 权威描述：弃牌阶段，若你本回合未使用过【杀】，你可以弃置1张牌，将此阶段改为摸牌阶段。
  - 引用：实现 1 处（`src/engine/game-actions/sunquan-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 博图（lvmeng_sp_botu）

- SP吕蒙（lvmeng_sp） · `lvmeng_sp_botu`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：每轮限1次，回合结束时，若本回合有四种花色的牌进入弃牌堆，你可以执行一个额外回合。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/sunquan-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-offense-86.ts`×4、`checks/engine/_checks-skills-23.ts`×1、`checks/engine/_rule-reconcile-check.ts`×1）；登记：否
- 文本一致性：一致

### 揭江（lvmeng_sp_jiejiang）

- SP吕蒙（lvmeng_sp） · `lvmeng_sp_jiejiang`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以减1点体力上限，然后将“克己”“博图”中的“1”改为“2”。
  - 引用：实现 1 处（`src/engine/game-actions/sunquan-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_limited-offer-check.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [多版本吕蒙博图与克己机制评析（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/825458518028976179)
- [2] [吕蒙各版本技能条目（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%90%95%E8%92%99)

### 克己

- 弃牌阶段，若本回合未使用过杀，可弃置一张牌，将弃牌阶段改为摸牌阶段；想触发克己，本回合就不要出杀。（来源：[1]）
- 克己代价取舍：弃掉的牌优先用无用小点牌、废装备；闪、桃、无懈等防御牌保留，不要为改摸牌阶段把防御打空。（来源：[1]）
- 揭江是限定技，出牌阶段减 1 点体力上限，然后把克己、博图里的数值 1 改为 2；整局只交一次，前期血线健康、需要连打爆发时再开，残局不轻易交。（来源：[1]）
- 揭江发动后克己与博图的放宽效果配合额外回合节奏使用，先攒够四花色和克己条件，再靠揭江放大连续行动的收益。（来源：[1]）

### 博图

- 每轮限一次，回合结束时若本回合有四种花色的牌进入弃牌堆，可执行一个额外回合；出牌过程中留意花色分布，凑齐四花色再收尾。（来源：[1]）
- 博图触发条件是出牌阶段内使用过四种花色的牌；额外回合前先确认牌堆与手牌，避免额外回合断杀断防御。（来源：[2]）
- 博图每轮限次，凑不齐四花色的回合不要强求，正常结束阶段即可。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP吕蒙）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 克己**（SP吕蒙）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 克己**（SP吕蒙）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 博图**（SP吕蒙）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 博图**（SP吕蒙）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 揭江**（SP吕蒙）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 揭江**（SP吕蒙）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 揭江**（SP吕蒙）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvmeng_sp
```
