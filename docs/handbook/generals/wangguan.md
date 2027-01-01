---
schema: 3
id: wangguan
name: 王瓘
status: auto-draft
sourceHash: 8c369609dd77472d7c40c317a00835920f813e73ac2f99c595e1dc269f2339d5
guideCovers: ["卖血安全线·失路","转化优先级·失路"]
---

# 王瓘（wangguan）

## 形态详情

- 技能组：王瓘（wangguan）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：9（无检查引用：失路）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`8c369609dd77`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：谬焰（`wangguan_miaoyan`）、失路（`wangguan_shilu`）
- 审校状态：auto-draft

## 技能组与差异

### 谬焰（wangguan_miaoyan）

- 王瓘（wangguan） · `wangguan_miaoyan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，你可以将一张黑色牌当【火攻】使用，阳：若此牌造成了伤害，你获得本阶段展示过的所有手牌；阴：若此牌没有造成伤害，本轮此技能失效。
  - 引用：实现 8 处（`src/engine/game-actions/wangyun-zu-skills.ts`×6、`src/engine/conversion-skill.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zero-assert.ts`×2、`checks/engine/_checks-ai-strategy-e.ts`×1、`checks/engine/_checks-skills-4b.ts`×1）；登记：是
- 文本一致性：一致

### 失路（wangguan_shilu）

- 王瓘（wangguan） · `wangguan_shilu`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你受到伤害后，你摸体力值数张牌，然后展示你攻击范围内的一名其他角色的一张手牌并令此牌视为【杀】。
  - 引用：实现 2 处（`src/engine/game-actions/wangguan-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [消除信息差之王瓘：谬焰阴阳火攻与失路卖血（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=1840818&mod=viewthread&tid=2351744)
- [2] [三国杀王瓘武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/553)
- [3] [0509OL爆料制图速递：吴匡、王瓘、界颜良文丑（站点：哔哩哔哩）](https://www.bilibili.com/read/cv23574572/?opus_fallback=1)

### 谬焰

- 谬焰为转换技：一张黑色牌当【火攻】使用；阳造成伤害则获得本阶段展示过的所有手牌，阴未造成伤害则本轮此技能失效。（来源：[1]）

### 失路

- 失路为锁定技：受到伤害后摸体力值数张牌，然后展示攻击范围内一名其他角色的一张手牌并令此牌视为【杀】。（来源：[1]）
- **卖血安全线**：3血身板受伤后摸牌有限，失路强制触发，不要主动找揍卖血；被集火时优先用摸到的牌补防御，展示出的对方手牌只在攻击范围内可利用。（来源：[1]）
- **转化优先级**：展示的对方手牌直接视为【杀】使用，不占用自己的杀；优先选手牌可被转化、且位于攻击范围内的目标。（来源：[1]）
- 失路展示的牌与谬焰联动：谬焰阳打中后可回收本阶段展示过的手牌，先攒展示牌再打谬焰收益更高。（来源：[1]）
- 失路展示手牌转化的【杀】为虚拟牌，先展示后转化，不额外消耗自己的杀；优先在攻击范围内选有可利用手牌的目标。（来源：[2]）
- 王瓘是3血直伤卖血将，回合外无防御，卖血节奏要谨慎：失路摸牌兜底，被集火时留闪桃自保，不主动卖血找牌。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王瓘）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 谬焰**（王瓘）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 谬焰**（王瓘）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 失路**（王瓘）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 失路**（王瓘）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 失路**（王瓘）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangguan
```
