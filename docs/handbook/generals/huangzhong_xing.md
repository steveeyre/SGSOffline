---
schema: 3
id: huangzhong_xing
name: 星黄忠
status: auto-draft
sourceHash: f1053f4e1ea968dde22ddaa7eb888fce52a3fe458f9876092a58c7920cc2eb45
---

# 星黄忠（huangzhong_xing）

## 形态详情

- 技能组：星黄忠（huangzhong_xing）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：8
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f1053f4e1ea9`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：势敌（`huangzhong_xing_shidi`）、义释（`huangzhong_xing_yishi`）、骑射（`huangzhong_xing_qishe`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 骑射**：「骑射」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 骑射**：「骑射」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 势敌（huangzhong_xing_shidi）

- 星黄忠（huangzhong_xing） · `huangzhong_xing_shidi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你的回合内，你计算与其他角色的距离-1且你使用的黑色【杀】不能被响应；②你的回合外，其他角色计算与你的距离+1且你不能响应对你使用的红色【杀】。
  - 引用：实现 3 处（`src/engine/game-state.ts`×2、`src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts`×1）；AI 3 处（`src/engine/ai-locked-play.ts`×1、`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-xing-dongyun-huangzhong-zhangrang.ts`×1）；登记：否
- 文本一致性：一致

### 义释（huangzhong_xing_yishi）

- 星黄忠（huangzhong_xing） · `huangzhong_xing_yishi`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你对其他角色造成伤害时，若其装备区里有牌，你可以令此伤害-1，然后获得该角色装备区里的一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-reference-96.ts`×1、`checks/engine/_checks-xing-dongyun-huangzhong-zhangrang.ts`×1）；登记：否
- 文本一致性：一致

### 骑射（huangzhong_xing_qishe）

- 星黄忠（huangzhong_xing） · `huangzhong_xing_qishe`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①你可以将一张装备牌当作【酒】使用；②你的手牌上限和攻击范围+X（X为你装备区内的牌数）。
  - 引用：实现 6 处（`src/engine/game-state.ts`×4、`src/engine/game-actions/skill-x-builtins.ts`×1、`src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-sunluban-sp.ts`×2、`checks/engine/ai-wiring-baseline.ts`×2、`checks/engine/_checks-xing-dongyun-huangzhong-zhangrang.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星黄忠）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 势敌**（星黄忠）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 势敌**（星黄忠）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 势敌**（星黄忠）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 义释**（星黄忠）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 骑射**（星黄忠）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 骑射**（星黄忠）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 骑射**（星黄忠）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 骑射**（星黄忠）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangzhong_xing
```
