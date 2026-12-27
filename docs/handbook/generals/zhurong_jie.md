---
schema: 3
id: zhurong_jie
name: 界祝融
status: auto-draft
sourceHash: bf31905414f6c9b6cf61057cdebd13346dfcd61b1b97693218bcd70738e1f9aa
---

# 界祝融（zhurong_jie）

## 形态详情

- 技能组：界祝融（zhurong_jie）
- 定位：直伤 / 群体锦囊
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`bf31905414f6`
- 同族其他技能组（技能组不同，不合并）：[SP祝融（zhurong_sp）](../generals/zhurong_sp.md)、[谋祝融（zhurong_mou）](../generals/zhurong_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界祝融（zhurong_jie） | 4 / female / shu | `brawl` | 直伤 / 群体锦囊 | 巨象、烈刃、长标 | auto-draft |

### 界祝融（zhurong_jie）

- 定位：直伤 / 群体锦囊
- 体力/性别/势力：4 / female / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：巨象（`zhurong_juxiang`）、烈刃（`zhurong_lierend`）、长标（`zhurong_changbiao`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhurong_jie.json`。

## 技能组与差异

### 巨象（zhurong_juxiang）

- 界祝融（zhurong_jie） · `zhurong_juxiang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①【南蛮入侵】对你无效；②当其他角色使用的【南蛮入侵】结算结束后置入弃牌堆时，你获得之。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tricks.ts`×2、`src/modes/Roguelike/roguelike-campaigns.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×4）；登记：否
- 文本一致性：一致

### 烈刃（zhurong_lierend）

- 界祝融（zhurong_jie） · `zhurong_lierend`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定目标后，你可以与目标角色拼点，若你赢，你获得其一张牌；若你没赢，你与其交换拼点的牌
  - 引用：实现 12 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond-tail.ts`×2 等 9 个文件）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-4b.ts`×3、`checks/engine/_checks-spec-optional-30.ts`×2、`checks/engine/_checks-preselect-four.ts`×1）；登记：否
- 文本一致性：一致

### 长标（zhurong_changbiao）

- 界祝融（zhurong_jie） · `zhurong_changbiao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将若干张手牌当一张无距离限制的【杀】使用。若此【杀】对目标角色造成过伤害，你于本阶段结束时摸等量的牌。
  - 引用：实现 7 处（`src/engine/game-actions/card-play-tail.ts`×4、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 13 处（`src/engine/local-ai-play-candidates.ts`×10、`src/engine/ai-forecast.ts`×1、`src/engine/ai-memory.ts`×1 等 4 个文件）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀界祝融 武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/479)
- [2] [三国杀武将技能评析(祝融)（站点：哔哩哔哩）](https://m.bilibili.com/opus/555500998376046620)
- [3] [刺美人界祝融武将攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/guide-info-137.html)

### 发动时机

- 长标在出牌阶段内的空闲时间点发动；青龙偃月刀追刀的时机不能发动长标；摸牌结算在出牌阶段结束时，以本阶段长标杀是否造成过伤害为条件。（来源：[1]）

### 长标属于转化使用牌

- 时机为需要使用【杀】时，条件为处于自己出牌阶段内的空闲时间点；可将任意张手牌当做一张【杀】使用。（来源：[2]）

### 长标

- 后续效果时机为出牌阶段结束时，条件为此阶段发动长标使用的【杀】对目标角色造成过伤害，命中后摸等量牌；未命中则不补牌。（来源：[2]）
- 长标提供无距离转化杀与命中后的过牌，出牌阶段优先找能命中的目标把废牌打出去，命中后阶段结束时再按等量补牌。（来源：[3]）

### 巨象锁定技

- 【南蛮入侵】对你无效，其他角色使用的【南蛮入侵】结算结束后你获得之。（来源：[3]）

### 烈刃

- 当你使用【杀】指定目标后，你可以与其拼点，若你赢获得其一张牌；若没赢，你与其交换拼点的牌。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界祝融）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 巨象**（界祝融）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **边界 · 巨象**（界祝融）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 烈刃**（界祝融）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 长标**（界祝融）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 长标**（界祝融）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 长标**（界祝融）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhurong_jie
```
