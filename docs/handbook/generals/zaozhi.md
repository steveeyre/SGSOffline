---
schema: 3
id: zaozhi
name: 枣祗
status: auto-draft
sourceHash: a33cc4f88d04bfb0d073c9c14c2d6a37d7abfba3c195affe683d97f5ff5b405d
---

# 枣祗（zaozhi）

## 形态详情

- 技能组：枣祗（zaozhi）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a33cc4f88d04`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：积粟（`zaozhi_jisu`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：枣祗 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **补牌分配 · 积粟**：「积粟」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 积粟（zaozhi_jisu）

- 枣祗（zaozhi） · `zaozhi_jisu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，若如下做后X未增加，你以将牌置于武将牌上的方式使用牌并摸牌至X张。（X为点数大于手牌数的武将牌上牌数）
  - 引用：实现 1 处（`src/engine/game-actions/zaozhi-skills.ts`×1）；AI 2 处（`src/engine/ai-locked-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（枣祗）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 积粟**（枣祗）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 积粟**（枣祗）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zaozhi
```
