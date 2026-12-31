---
schema: 3
id: yuanshu
name: 袁术
status: auto-draft
sourceHash: a31c91087b66779b94fcd21e7c74a6a76d3a264296d71cf1d229775ed8847ec6
---

# 袁术（yuanshu）

## 形态详情

- 技能组：袁术（yuanshu）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a31c91087b66`
- 同族其他技能组（技能组不同，不合并）：[谋袁术（yuanshu_mou）](../generals/yuanshu_mou.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：倾鼎（`yuanshu_qingding`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：袁术 的子流派是「特殊控制」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **使用时机 · 倾鼎**：「倾鼎」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 技能组与差异

### 倾鼎（yuanshu_qingding）

- 袁术（yuanshu） · `yuanshu_qingding`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，每回合限一次，当你摸牌、回复体力、造成伤害时，若你本轮已执行：仅一项，多执行一次；另两项，取消之；所有项，删除本行。
  - 引用：实现 1 处（`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-locked-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（袁术）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **机制 · 倾鼎**（袁术）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 倾鼎**（袁术）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 倾鼎**（袁术）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuanshu
```
