---
schema: 3
id: caomao_sp
name: SP曹髦
status: auto-draft
sourceHash: f4cc035f7c46a5cd638f1820130f0a24d7ed3371e621e7e5ed1ec4bf0d91328d
guideCovers: ["补牌分配·助势"]
---

# SP曹髦（caomao_sp）

## 形态详情

- 技能组：SP曹髦（caomao_sp）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：19（变体（SP）；长文本技能：潜龙；主公技模式差异）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：2 条操作逻辑
- 本文件源哈希：`f4cc035f7c46`
- 同族其他技能组（技能组不同，不合并）：[曹髦（caomao）](../generals/caomao.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：曹髦（caomao））
- 技能：潜龙（`caomao_sp_qianlong`）、决讨（`caomao_sp_juetao`）、助势（`caomao_sp_zhushi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 潜龙**：「潜龙」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 决讨**：「决讨」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 潜龙（caomao_sp_qianlong）

- SP曹髦（caomao_sp） · `caomao_sp_qianlong`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，①当你：1.获得牌后，你获得1个“决”；2.受到1点伤害后，你获得2个“决”；3.造成1点伤害后，你获得3个“决”（你至多拥有20个“决”）。②若你拥有的“决”不少于：1个，你获得技能“清正”；5个，你获得技能“酒诗”；10个，你获得技能“放逐”；15个，你获得技能“决进”。
  - 引用：实现 3 处（`src/engine/game-actions/caomao-sp-skills.ts`×3）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-caomao-sp.ts`×1）；登记：否
- 文本一致性：一致

### 决讨（caomao_sp_juetao）

- SP曹髦（caomao_sp） · `caomao_sp_juetao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以失去任意个“决”，摸失去“决”数量一半（向下取整）的牌。
  - 引用：实现 4 处（`src/engine/game-actions/caomao-sp-skills.ts`×4）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-caomao-sp.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_selectors-check.ts`×1）；登记：是
- 文本一致性：一致

### 助势（caomao_sp_zhushi）

- SP曹髦（caomao_sp） · `caomao_sp_zhushi`（被动技（passive）；on_hp_changed；主公技）
  - 权威描述：主公技，每名其他魏势力的角色的回合限一次，当该角色回复体力时，其可以令你摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/lord-more-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:曹髦 武将词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E6%9B%B9%E9%AB%A6)

### 助势

- 助势为主公技，无主公位模式不生效：每名其他魏势力角色的回合限一次，其回复体力后可以令你摸一张牌；魏势力卖血、回复将多的阵容里发动频率较高。（来源：[1]）
- 助势摸到的牌优先留【闪】【桃】保自己血线，不要回合外打空手牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP曹髦）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 潜龙**（SP曹髦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 决讨**（SP曹髦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 决讨**（SP曹髦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 助势**（SP曹髦）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 助势**（SP曹髦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 助势**（SP曹髦）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **模式 · 助势**（SP曹髦）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caomao_sp
```
