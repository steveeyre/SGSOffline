---
schema: 3
id: zhaoyun_jie
name: 界赵云
status: auto-draft
sourceHash: e6681733e35882c208ad1503f5a054bc437d0ffd369ab3a9c71743df7ccac204
---

# 界赵云（zhaoyun_jie）

## 形态详情

- 技能组：界赵云（zhaoyun_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e6681733e358`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界赵云（zhaoyun_jie） | 4 / male / shu | `brawl` | 防御 / 肉盾 | 竭战、龙烬 | auto-draft |

### 界赵云（zhaoyun_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：赵云（zhaoyun））
- 副标签：菜刀/加伤
- 技能：竭战（`zhaoyun_jie_jiezhan`）、龙烬（`zhaoyun_jie_longjin`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 竭战**：「竭战」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 竭战**：「竭战」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 龙烬**：「龙烬」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 竭战（zhaoyun_jiezhan）

- 界赵云（zhaoyun_jie） · `zhaoyun_jie_jiezhan`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的出牌阶段开始时，若其在你攻击范围内，你可以摸一张牌，然后其视为对你使用一张无距离限制的普通【杀】（计入【杀】的使用次数）。
  - 引用：实现 5 处（`src/engine/game-actions/zhaoyun-jie-skills.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-23.ts`×2、`checks/engine/_checks-zhaoyun-jie.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 龙烬（zhaoyun_longjin）

- 界赵云（zhaoyun_jie） · `zhaoyun_jie_longjin`（awakened；濒死时（on_dying））
  - 权威描述：觉醒技，当你进入濒死状态时，你将体力回复至2点，此后的五个回合，你视为拥有技能“龙胆”和“冲阵”，且你计算与其他角色的距离视为1。
  - 引用：实现 2 处（`src/engine/game-actions/zhaoyun-jie-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界赵云）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 竭战**（界赵云）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 竭战**（界赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 竭战**（界赵云）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 龙烬**（界赵云）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 龙烬**（界赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 龙烬**（界赵云）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **回复 · 龙烬**（界赵云）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_jie
```
