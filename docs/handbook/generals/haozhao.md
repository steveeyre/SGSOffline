---
schema: 3
id: haozhao
name: 界郝昭
status: auto-draft
sourceHash: 014b951ec7999d918a6c9e94a84b1d8b5e34315447f5de53fff182b41733f3b5
guideCovers: ["代价取舍·镇骨","补牌分配·镇骨","卖血安全线·整备","代价取舍·整备"]
---

# 界郝昭（haozhao）

## 形态详情

- 技能组：界郝昭（haozhao）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`014b951ec799`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：补牌
- 技能：镇骨（`haozhao_zhengu`）、整备（`haozhao_zhengbei`）
- 审校状态：auto-draft

## 技能组与差异

### 镇骨（haozhao_zhengu）

- 界郝昭（haozhao） · `haozhao_zhengu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一名其他角色，你的回合结束时和该角色的下个回合结束时，其将手牌摸至（至多摸至五张）或弃置至与你手牌数相同。
  - 引用：实现 8 处（`src/engine/game-actions/respond-target-pick.ts`×3、`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/options.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-brawl-offense-33.ts`×5、`checks/engine/_checks-spec-optional-45.ts`×2、`checks/engine/_checks-lvbu-shen.ts`×1）；登记：否
- 文本一致性：一致

### 整备（haozhao_zhengbei）

- 界郝昭（haozhao） · `haozhao_zhengbei`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段开始时，你可以选择一项：①失去1点体力，然后摸两张牌；②弃置两张牌，若你已受伤，则回复1点体力。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-offense-33.ts`×4、`checks/engine/_checks-lvbu-shen.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [郝昭玩法：镇骨补牌流与压制流（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2452138-1-1.html)
- [2] [【郝昭攻略】单技能也能把你安排得明明白白（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=2&mod=viewthread&ordertype=1&page=7&tid=437165)

### 镇骨

- 镇骨补牌分配：自己多留牌，选缺牌、能把牌转化成收益的队友（包养将、输出核心）；镇骨两段生效——自己回合结束先补一次，队友下回合结束再补一次，摸牌上限五张。（来源：[1]）
- 镇骨压制：想压敌方屯牌将就回合内尽量打空手牌再镇骨敌人，强制其弃牌；空城自己很危险，走压人路线要确认队友能保你。（来源：[1]）
- 镇骨代价取舍：镇骨把目标手牌数调整到与你相同，发动前先留好回合外防御，别为压人把自己打成空城；镇骨一死技能即断，自身站位要避开集火。（来源：[1]）
- 镇骨结束阶段选人，之后在自己回合结束、目标下个回合结束两个时点分别结算手牌数调整；时点之间其他结束阶段技能会影响手牌数，选目标前先看场面。（来源：[2]）

### 整备

- 整备为结束阶段开始时的二选一：①失去1点体力摸两张；②弃两张牌，若已受伤则回复1点。满血/未受伤时选项②不能回血，不要为回血空选②；失去体力摸牌不触发受伤类收益，且会进入对手斩杀线，3血以下慎选①。（来源：[2]）
- 整备代价取舍：②弃两张回血只在已受伤时生效，宁可弃冗余牌；别弃桃、闪、无懈等防御牌；血量接近体力上限时避免回复溢出。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界郝昭）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 镇骨**（界郝昭）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 镇骨**（界郝昭）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 整备**（界郝昭）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 整备**（界郝昭）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 整备**（界郝昭）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 整备**（界郝昭）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=haozhao
```
