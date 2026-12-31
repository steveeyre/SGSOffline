---
schema: 3
id: wangrong
name: 王荣
status: auto-draft
sourceHash: 6345379cf12ad26c4270658f645ad6d1b00b09cb02a00c482e873b54e6929745
guideCovers: ["代价取舍·丰姿"]
---

# 王荣（wangrong）

## 形态详情

- 技能组：王荣（wangrong）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：12（长文本技能：吉占）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`6345379cf12a`

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：吉占（`wangrong_jizhan`）、丰姿（`wangrong_fengzi`）、赋颂（`wangrong_fusong`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 吉占**：「吉占」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 技能组与差异

### 吉占（wangrong_jizhan）

- 王荣（wangrong） · `wangrong_jizhan`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以改为展示牌堆顶的一张牌，若点数和不大于 21，你可以重复此流程。你获得你以此法展示的所有牌。摸牌阶段结束时，若此阶段你获得的牌点数和：等于 21，你可以对一名其他角色造成 1 点伤害；大于 21，你失去 1 点体力
  - 引用：实现 5 处（`src/engine/game-actions/wangrong-skills.ts`×5）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-1221.ts`×2）；登记：否
- 文本一致性：一致

### 丰姿（wangrong_fengzi）

- 王荣（wangrong） · `wangrong_fengzi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段限一次，当你使用基本牌或普通锦囊牌时，你可弃置一张同类型的手牌，令此牌额外结算一次。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangrong-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-1221.ts`×2、`checks/engine/_checks-brawl-offense-36.ts`×2）；登记：否
- 文本一致性：一致

### 赋颂（wangrong_fusong）

- 王荣（wangrong） · `wangrong_fusong`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当你死亡时，你可以令一名体力上限大于你的角色选择一项：1.获得技能“丰姿”；2.获得技能“吉占”。
  - 引用：实现 7 处（`src/engine/game-actions/wangrong-skills.ts`×5、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-1221.ts`×1、`checks/engine/_checks-brawl-offense-36.ts`×1、`checks/engine/_checks-preselect-five.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将攻略】寻找记忆中的荣光——王荣（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1759111139803_13)
- [2] [【OL】王荣武将攻略——时间精灵的恶作剧（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=57991&mobile=no&mod=viewthread&page=2&tid=1095743)

### 丰姿

- 出牌阶段限一次，使用基本牌或普通锦囊牌时，可弃置一张同类型手牌，令此牌额外结算一次；弃一张同类型牌换一次二次结算，是王荣核心爆发手段。（来源：[1]）
- 丰姿酒杀：一般武将走喝酒出杀、丰姿再结算一次杀；打卖血将走酒、丰姿酒、再出杀，争取一击打穿卖血过牌。（来源：[1]）
- 丰姿锦囊：有击杀点优先分叉杀，没击杀点用双顺双拆打控制；丰姿基本牌与锦囊牌共用一次次数，不要在冗余牌上浪费。（来源：[1]）
- 丰姿弃的同类型手牌要提前留好，结算两次的牌优先选收益最高的杀、AOE、顺手、无中。（来源：[1]）
- 丰姿出牌阶段限一次，基本牌与普通锦囊牌共用这一次；闪、无懈不可作为丰姿二次结算对象，发动前确认本阶段还没用过丰姿。（来源：[2]）

### 赋颂

- 赋颂死亡传承：可选体力上限大于你的角色获得丰姿或吉占；残局交技能时优先给有爆发能力的队友。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王荣）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 吉占**（王荣）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **留牌 · 吉占**（王荣）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 丰姿**（王荣）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 丰姿**（王荣）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 丰姿**（王荣）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 赋颂**（王荣）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangrong
```
