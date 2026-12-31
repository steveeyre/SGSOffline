---
schema: 3
id: yanjun
name: 严峻
status: auto-draft
sourceHash: 7cb36a34e2c4faeb506b94f125bc2eaae8af851f4a78440d74d299ff535f9efa
---

# 严峻（yanjun）

## 形态详情

- 技能组：严峻（yanjun）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7cb36a34e2c4`

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：潮汐（`yanjun_chaoxi`）、观潮（`yanjun_guanchao`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 潮汐**：「潮汐」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 潮汐（yanjun_chaoxi）

- 严峻（yanjun） · `yanjun_chaoxi`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：转换技，锁定技，准备阶段，阳：你摸两张牌。阴：你弃两张牌。
  - 引用：实现 2 处（`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/yanjun-luxun-zhouyu-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-yanjun-luxun-zhouyu.ts`×2）；登记：否
- 文本一致性：一致

### 观潮（yanjun_guanchao）

- 严峻（yanjun） · `yanjun_guanchao`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用锦囊牌后，令一名角色获得或转换“潮汐”。
  - 引用：实现 1 处（`src/engine/game-actions/yanjun-luxun-zhouyu-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-yanjun-luxun-zhouyu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（严峻）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 潮汐**（严峻）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 观潮**（严峻）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanjun
```
