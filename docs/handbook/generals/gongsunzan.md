---
schema: 3
id: gongsunzan
name: 公孙瓒
status: auto-draft
sourceHash: 19043c3e7e96a2874661566e87dd4fedff08b2ef60bf22f677d7734efb92d53b
---

# 公孙瓒（gongsunzan）

## 形态详情

- 技能组：公孙瓒（gongsunzan）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：5（无检查引用：义从）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`19043c3e7e96`
- 同族其他技能组（技能组不同，不合并）：[谋公孙瓒（gongsunzan_mou）](../generals/gongsunzan_mou.md)、[SP公孙瓒（gongsunzan_sp）](../generals/gongsunzan_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 公孙瓒（gongsunzan） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 义从 | auto-draft |

### 公孙瓒（gongsunzan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：义从（`gongsunzan_yicong`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 义从**：「义从」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 义从（gongsunzan_yicong）

- 公孙瓒（gongsunzan） · `gongsunzan_yicong`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你使用牌时执行首个可执行项：重铸0张明置基本牌；明置1张牌；摸牌至2张；以上数值+1。
  - 引用：实现 2 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（公孙瓒）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 义从**（公孙瓒）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gongsunzan
```
