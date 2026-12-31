---
schema: 3
id: zhangliao_shan
name: 闪张辽
status: auto-draft
sourceHash: 42bef1f2fd327b6c61ab307b970c8df2807c0a16e831013b7955cb550947c018
guideCovers: ["转化优先级·整兵","发动时机·整兵","卖血安全线·突围","转化优先级·突围"]
---

# 闪张辽（zhangliao_shan）

## 形态详情

- 技能组：闪张辽（zhangliao_shan）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：13（变体（闪）；长文本技能：突围）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`42bef1f2fd32`
- 同族其他技能组（技能组不同，不合并）：[张辽 / 界张辽（zhangliao）](../generals/zhangliao&zhangliao_jie.md)、[谋张辽（zhangliao_mou）](../generals/zhangliao_mou.md)、[神张辽（zhangliao_shen）](../generals/zhangliao_shen.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：闪（基武将：张辽（zhangliao））
- 副标签：牌差/偷牌
- 技能：整兵（`zhangliao_shan_zhengbing`）、突围（`zhangliao_shan_tuwei`）
- 审校状态：auto-draft

## 技能组与差异

### 整兵（zhangliao_shan_zhengbing）

- 闪张辽（zhangliao_shan） · `zhangliao_shan_zhengbing`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：群势力技，出牌阶段限三次，你可以重铸一张牌：若此牌为【杀】，本回合你的手牌上限+2；【闪】，你摸一张牌；【桃】或【酒】，你视为使用此牌。若以上效果你均触发过，你变更势力至魏。
  - 引用：实现 5 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/game-state.ts`×1、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-3b.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 突围（zhangliao_shan_tuwei）

- 闪张辽（zhangliao_shan） · `zhangliao_shan_tuwei`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：魏势力技，出牌阶段每名角色限一次，你可以获得攻击范围内任意名角色各一张牌，然后你使用的下一张牌无次数限制。此阶段内你对其造成伤害后，你视为未对其发动过此技能。本回合结束时，这些角色中本回合未受到过伤害的角色各获得你一张牌。
  - 引用：实现 4 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/control.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-3b.ts`×4、`checks/engine/_checks-skills-1.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [闪张辽整兵突围武将分析（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1801199-1-22.html)
- [2] [闪张辽群势力运营与魏势力爆发实战分析（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1799525-1-1.html)
- [3] [闪张辽初体验：势力转换时机把握（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1798813-1-213.html)

### 整兵

- **转化优先级**：整兵是重铸一张牌换对应效果；杀叠手牌上限、闪过牌、桃酒直接当桃/酒使用，三种效果都触发后才转魏，不要求同一回合刷齐。（来源：[1]）
- **发动时机**：群势力阶段先重铸闪过牌过滤手牌，蓄爆后期再重铸杀叠上限；关键回合再重铸桃/酒转魏，进入魏势力拿突围爆发。（来源：[1]）
- 整兵三种效果刷齐后势力单向转为魏，不可逆；可以在重铸过杀、闪之后，需要爆发的那一刻再重铸桃/酒转魏并开打。（来源：[3]）

### 突围

- **卖血安全线**：突围抢牌后若打不出伤害，回合结束要归还一张牌给未受伤角色；集火目标必须在回合内打出伤害，否则抢来的牌要还回去，配合贯石斧、南蛮、万箭压血线。（来源：[1]）
- **转化优先级**：突围抢来的牌可直接使用，下一张牌无次数限制；装备 -1 马/武器扩大攻击范围，先拿关键装备、闪桃，再拿普通牌。（来源：[1]）
- 突围在魏势力出牌阶段发动，提前装备武器扩大抢牌范围；抢牌后无法对目标造成伤害时，归还牌由对方选择，最好配合强命 AOE 打伤害。（来源：[2]）
- 突围配合长距离武器可以一波拿光对面手牌；手牌上限叠起来后蓄爆能力增强，群势力阶段别急着交关键牌。（来源：[3]）

### 其他要点

- 群势力阶段优先重铸闪过牌，需要爆发时再重铸桃/酒；非击杀轮次不要为了凑齐三种效果硬转魏，保持群势力过牌更稳。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪张辽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 整兵**（闪张辽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 整兵**（闪张辽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 整兵**（闪张辽）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **回复 · 整兵**（闪张辽）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 突围**（闪张辽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 突围**（闪张辽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 突围**（闪张辽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 突围**（闪张辽）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao_shan
```
