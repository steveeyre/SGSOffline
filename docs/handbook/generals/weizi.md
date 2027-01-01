---
schema: 3
id: weizi
name: 卫兹
status: auto-draft
sourceHash: c710d9cf8560f4234b8010e3956e5edf104ce0dc78ebea1a10f5daad59c2f46a
guideCovers: ["给牌目标·援资","发动时机·援资","卖血安全线·烈节","代价取舍·烈节"]
---

# 卫兹（weizi）

## 形态详情

- 技能组：卫兹（weizi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`c710d9cf8560`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：给牌
- 技能：援资（`weizi_yuanzi`）、烈节（`weizi_liejie`）
- 审校状态：auto-draft

## 技能组与差异

### 援资（weizi_yuanzi）

- 卫兹（weizi） · `weizi_yuanzi`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：每轮限一次，其他角色的准备阶段，你可以交给其所有手牌。然后当其本回合造成伤害后，若你手牌数不大于其，你可以摸两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/weizi-skills.ts`×5）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-weizi.ts`×2、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 烈节（weizi_liejie）

- 卫兹（weizi） · `weizi_liejie`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以弃置至多三张牌并摸等量的牌，然后你可以弃置伤害来源至多X张牌（X为你以此法弃置的红色牌数）。
  - 引用：实现 9 处（`src/engine/game-actions/weizi-skills.ts`×7、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-state.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-spec-optional-17.ts`×2、`checks/engine/_checks-weizi.ts`×2、`checks/engine/_checks-preselect-five.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [那个抽雪茄的男人——卫兹（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=2114897&mod=viewthread&tid=2315105)
- [2] [OL卫兹武将攻略：回合外明鉴的借血狂骨（站点：哔哩哔哩）](https://www.bilibili.com/read/cv18319478/?opus_fallback=1)

### 援资

- **发动时机**：准备阶段发动，乐不思蜀、兵粮寸断拦不住；每轮只一次，挑最能打伤害的爆发队友交牌。（来源：[1]）
- **给牌目标**：只交手牌不交装备；队友打不出伤害你就空城裸奔，回合外无防御易暴毙，辅助位别把牌交给打不动人的目标。（来源：[1]）
- 援资摸牌条件：交完牌你是0牌，只要队友手里有牌且打出伤害即满足；体力流失不算伤害，不会触发援资摸牌。（来源：[1]）
- 援资一轮限一次，先判断主C队友再交牌；被给对象打完关键拆顺、武器后直接输出，援资回收收益最大。（来源：[2]）

### 烈节

- **卖血安全线**：受到伤害后可弃至多三张牌摸等量牌，再按弃置红色牌数拆伤害来源手牌；挨打算作小制衡，红牌越多拆得越多，残血时靠烈节换防御牌兜底。（来源：[1]）
- **代价取舍**：弃牌优先弃冗余小牌，保留红桃方块用来拆来源；拆牌数=弃红牌数，黑牌只换摸牌不拆人，想压敌人就多弃红牌。（来源：[1]）
- 烈节只在受到伤害后触发，体力流失不触发；自己火攻自己、被刚烈等伤害也能发动，回合内外挨打都可制衡换牌。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（卫兹）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 援资**（卫兹）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 援资**（卫兹）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 烈节**（卫兹）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 烈节**（卫兹）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 烈节**（卫兹）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=weizi
```
