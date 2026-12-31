---
schema: 3
id: manchong_jie
name: 界满宠
status: auto-draft
sourceHash: c17121860dca93911d8fd70c2dff37557124b59c17140bfc7ccf7436f276f457
guideCovers: ["卖血安全线·峻刑","发动时机·峻刑","卖血安全线·御策","代价取舍·御策"]
---

# 界满宠（manchong_jie）

## 形态详情

- 技能组：界满宠（manchong_jie）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`c17121860dca`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：峻刑（`manchong_junxing`）、御策（`manchong_yuce`）
- 审校状态：auto-draft

## 技能组与差异

### 峻刑（manchong_junxing）

- 界满宠（manchong_jie） · `manchong_junxing`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置若干张手牌，令一名其他角色选择一项：1.弃置等量张牌，失去1点体力；2.翻面，摸等量的牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/responses/control.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_legal-check.ts`×5、`checks/engine/_checks-skills-2.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

### 御策（manchong_yuce）

- 界满宠（manchong_jie） · `manchong_yuce`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以展示一张手牌，令伤害来源选择一项：1.弃置一张与你展示的牌类别不同的手牌；2.令你回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/manchong-skills.ts`×2、`src/engine/game-actions/responses/control.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-brawl-offense-41.ts`×4、`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-skills-2.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将攻略】界满宠—严法尚公，岂分贵贱而异施!（站点：小米游戏中心）](https://game.wali.com/viewpoint/1195705742_1642595800733_100)
- [2] [三国杀界·满宠-技能介绍（站点：三国杀移动版官网）](https://wwwtest.sanguosha.cn/hero-detail-384.html)
- [3] [界满宠技能对比与峻刑解析（站点：斗鱼鱼吧）](https://yuba.douyu.com/postDetail/1782397967412553462)

### 峻刑

- 峻刑发动时机：出牌阶段限一次，弃若干手牌令一名其他角色选择：①弃等量牌并失去1点体力；②翻面摸等量牌。一般只弃一张逼对方抉择；需要翻面控制时再弃两张。（来源：[1]）
- 峻刑卖血安全线：峻刑目标是弃牌不是弃手牌，注意别得不偿失；对方选弃牌是失去体力，不要峻刑界黄盖这类卖血将；无手牌角色必须翻面，可先用寒冰剑拆掉其手牌再发动。（来源：[1]）
- 峻刑让对手在翻面和弃牌失去体力中选择，根据局势选择峻刑弃牌数量；御策可完全无视队友误伤，让敌人在弃牌和你回血之间被迫选择。（来源：[2]）
- 满宠是摸牌白，手牌就是防御；峻刑弃牌过多会让自己变得脆弱、容易一轮游，包养不足时谨慎弃多张；御策展示牌留在手里是主要防御来源，关键回合不要把类别好弃的牌先打出去。（来源：[3]）

### 御策

- 御策卖血安全线：受到伤害后展示一张手牌，令伤害来源选：弃一张与展示牌类别不同的手牌，或你回复1点体力；有手牌就能发动，无手牌不能发动；队友误伤也可触发御策回血。（来源：[1]）
- 御策代价取舍：展示牌优先留基本牌、装备牌这类来源较难弃的类别；回合内不要把手牌打空，至少留一张基本牌发动御策；失去体力、没有伤害来源时不能发动御策。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界满宠）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 峻刑**（界满宠）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 峻刑**（界满宠）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 峻刑**（界满宠）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 峻刑**（界满宠）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **代价 · 峻刑**（界满宠）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 御策**（界满宠）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 御策**（界满宠）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 御策**（界满宠）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=manchong_jie
```
