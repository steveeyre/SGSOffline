---
schema: 3
id: zhouyu_shan
name: 闪周瑜
status: auto-draft
sourceHash: 058d1b5a1112e017df2ac149071b11e2b528fb2d69f2f0e138ba40212d36806b
---

# 闪周瑜（zhouyu_shan）

## 形态详情

- 技能组：闪周瑜（zhouyu_shan）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：11（变体（闪））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`058d1b5a1112`
- 同族其他技能组（技能组不同，不合并）：[周瑜 / 界周瑜（zhouyu）](../generals/zhouyu&zhouyu_jie.md)、[谋周瑜（zhouyu_mou）](../generals/zhouyu_mou.md)

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：闪（基武将：周瑜（zhouyu））
- 技能：劫火（`zhouyu_shan_jiehuo`）、香饵（`zhouyu_shan_xianger`）、灭虢（`zhouyu_shan_mieguo`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 香饵**：「香饵」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 香饵**：「香饵」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 劫火（zhouyu_shan_jiehuo）

- 闪周瑜（zhouyu_shan） · `zhouyu_shan_jiehuo`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：使命技，回合开始时，你可以令场上下次出现的伤害改为3点火焰伤害。失败：若造成此伤害的角色不为你；你减1点体力上限。
  - 引用：实现 1 处（`src/engine/game-actions/yanjun-luxun-zhouyu-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-reference-96.ts`×1、`checks/engine/_checks-yanjun-luxun-zhouyu.ts`×1）；登记：否
- 文本一致性：一致

### 香饵（zhouyu_shan_xianger）

- 闪周瑜（zhouyu_shan） · `zhouyu_shan_xianger`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：使命技，出牌阶段限一次，你可以令一名角色于其下个结束阶段回复2点体力，期间其不能使用点数大于6的牌。失败：期间其受到的伤害值小于2；你减1点体力上限。
  - 引用：实现 5 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/yanjun-luxun-zhouyu-skills.ts`×2、`src/engine/game-actions/legal-gates.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-yanjun-luxun-zhouyu.ts`×3、`checks/engine/ai-wiring-baseline.ts`×2、`checks/engine/_checks-brawl-reference-96.ts`×1）；登记：否
- 文本一致性：一致

### 灭虢（zhouyu_shan_mieguo）

- 闪周瑜（zhouyu_shan） · `zhouyu_shan_mieguo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：使命技，额定回合结束后，你可以获得一名其他角色至多三张牌并令其指定等量角色，然后你执行一个不能对其指定角色使用牌的额外回合：失败：此回合你未使用过牌；你减1点体力上限。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/yanjun-luxun-zhouyu-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-reference-96.ts`×1、`checks/engine/_checks-preselect-five.ts`×1、`checks/engine/_checks-yanjun-luxun-zhouyu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪周瑜）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 劫火**（闪周瑜）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 香饵**（闪周瑜）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 香饵**（闪周瑜）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 香饵**（闪周瑜）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **回复 · 香饵**（闪周瑜）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 灭虢**（闪周瑜）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhouyu_shan
```
