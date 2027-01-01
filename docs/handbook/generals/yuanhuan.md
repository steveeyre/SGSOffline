---
schema: 3
id: yuanhuan
name: 袁涣
status: auto-draft
sourceHash: 624739c714d9da1b2b5376a95e7acac042c49ff645500071edf0eb3d8cc98d81
---

# 袁涣（yuanhuan）

## 形态详情

- 技能组：袁涣（yuanhuan）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`624739c714d9`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：取书（`yuanhuan_qushu`）、厉名（`yuanhuan_liming`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 取书**：「取书」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 取书（yuanhuan_qushu）

- 袁涣（yuanhuan） · `yuanhuan_qushu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以从弃牌堆中获得一张非基本牌。若如此做：你本阶段内不能使用基本牌，且本回合的弃牌阶段结束时，你可以依次使用本阶段内弃置的基本牌。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×3、`checks/engine/_checks-brawl-offense-78.ts`×2）；登记：否
- 文本一致性：一致

### 厉名（yuanhuan_liming）

- 袁涣（yuanhuan） · `yuanhuan_liming`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于回合内使用锦囊牌或装备牌后，你令自己本回合的手牌上限-1且选择一项：1.从牌堆获得一张基本牌。2.令一种牌名的基本牌于本回合内不计入手牌上限。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（袁涣）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 取书**（袁涣）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 取书**（袁涣）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 厉名**（袁涣）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 厉名**（袁涣）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuanhuan
```
