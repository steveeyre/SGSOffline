---
schema: 3
id: huangzu
name: 黄祖
status: auto-draft
sourceHash: a238ac4c30a22fa40faed6eb1ba86fdc3e98db6785d8b3e67179aa88ef88c758
---

# 黄祖（huangzu）

## 形态详情

- 技能组：黄祖（huangzu）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a238ac4c30a2`
- 同族其他技能组（技能组不同，不合并）：[势黄祖（huangzu_shi）](../generals/huangzu_shi.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：精弓（`huangzu_jinggong`）、骁隽（`huangzu_xiaojun`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 精弓**：「精弓」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 骁隽**：「骁隽」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 精弓（huangzu_jinggong）

- 黄祖（huangzu） · `huangzu_jinggong`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将装备牌当无距离限制的【杀】使用。此【杀】造成的伤害改为X（X为你计算与该角色的距离且至多为3）。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/huangzu-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-preselect-five.ts`×3、`checks/repo/_selectors-check.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 骁隽（huangzu_xiaojun）

- 黄祖（huangzu） · `huangzu_xiaojun`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用牌指定唯一目标后，你可以弃置其一半数量的手牌（向下取整）。若其中有与你指定其为目标的牌花色相同的牌，你弃置一半数量的手牌（向下取整）。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/huangzu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-huangzu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（黄祖）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 精弓**（黄祖）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **目标 · 精弓**（黄祖）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 骁隽**（黄祖）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 骁隽**（黄祖）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 骁隽**（黄祖）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangzu
```
