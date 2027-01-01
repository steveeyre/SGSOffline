---
schema: 3
id: zuti
name: 祖逖
status: auto-draft
sourceHash: 845f98f3cd744b35192b4537d1c44b908fcbdaf072a4d1c120ab58b0ec316b7f
---

# 祖逖（zuti）

## 形态详情

- 技能组：祖逖（zuti）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：6
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`845f98f3cd74`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：积谷（`zuti_jigu`）、铸兵（`zuti_zhubing`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 铸兵**：「铸兵」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 积谷（zuti_jigu）

- 祖逖（zuti） · `zuti_jigu`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，若你在出牌阶段没有使用【杀】，你跳过弃牌阶段，并且你之后每个出牌阶段的出杀次数+1。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/zuti-luzhi-skills.ts`×1）；AI 2 处（`src/engine/ai-locked-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zuti-luzhi.ts`×1）；登记：否
- 文本一致性：一致

### 铸兵（zuti_zhubing）

- 祖逖（zuti） · `zuti_zhubing`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将弃牌堆中的所有【杀】洗回牌堆，然后你摸牌直至摸到的牌不是【杀】。
  - 引用：实现 1 处（`src/engine/game-actions/zuti-luzhi-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zuti-luzhi.ts`×2、`checks/engine/ai-wiring-baseline.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（祖逖）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 积谷**（祖逖）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 铸兵**（祖逖）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 铸兵**（祖逖）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zuti
```
