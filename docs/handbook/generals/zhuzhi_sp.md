---
schema: 3
id: zhuzhi_sp
name: SP朱治
status: auto-draft
sourceHash: 32029807f9983fbfd2d6f3c07efa618f444a3a595218aa1a3fe3f2f5c1c42692
---

# SP朱治（zhuzhi_sp）

## 形态详情

- 技能组：SP朱治（zhuzhi_sp）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`32029807f998`
- 同族其他技能组（技能组不同，不合并）：[界朱治（zhuzhi_jie）](../generals/zhuzhi_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP朱治（zhuzhi_sp） | 4 / male / wu | `brawl` | 控制 / 减少手牌 | 安国、奉贽 | auto-draft |

### SP朱治（zhuzhi_sp）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：安国（`zhuzhi_sp_anguo`）、奉贽（`zhuzhi_sp_fengzhi`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 奉贽**：「奉贽」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **代价取舍 · 奉贽**：「奉贽」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 安国（zhuzhi_sp_anguo）

- SP朱治（zhuzhi_sp） · `zhuzhi_sp_anguo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名角色，令其获得其装备区的所有牌，然后若其攻击范围内的角色数小于获取之前的，你摸一张牌
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-active.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 奉贽（zhuzhi_sp_fengzhi）

- SP朱治（zhuzhi_sp） · `zhuzhi_sp_fengzhi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：你的回合内每名角色限一次，当一名其他角色手牌数增加时，你选择一项：1.令其交给你一张牌；2.令其弃置两张牌
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-brawl-hand.ts`×8、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [10月24日界司马 孙资刘放 朱治 司马朗特惠（站点：三国杀OL官网）](https://www.sanguosha.com/news/20171020_9612_5318)
- [2] [《三国杀移动版》武将解析之朱治（站点：九游）](https://www.9game.cn/sgs/10330718.html)

### 发动时机

- 安国为出牌阶段主动技，两种用法：一是对敌人使用，令其防具、+1马回手，削弱回合外防御，帮助队友集火；二是对队友使用，武器牌和-1马回手不影响其回合外防御，相当于自己额外摸一张牌。（来源：[1]）

### 补牌分配

- 仅当回手装备后攻击范围内角色数减少才摸一张牌；针对攻击范围相关武将（如大乔）回手武器和-1马可阻止其对应技能并争取过牌，与孙尚香、凌统等装备流队友有良好配合。（来源：[1]）

### 安国

- 安国让一名其他角色将装备收回手牌，若攻击范围因此变化则自己摸一张牌；既不消耗自己手牌，也不需要距离，可对任何角色生效。（来源：[2]）

### 其他要点

- 破防优先针对嘲讽较高核心的防具与+1马；摸牌用法一般在兵器、-1马被收回后触发；对队友使用时注意站位，防止队友溢出牌后被乐不思蜀压顺。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP朱治）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 安国**（SP朱治）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 安国**（SP朱治）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 安国**（SP朱治）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 奉贽**（SP朱治）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 奉贽**（SP朱治）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 奉贽**（SP朱治）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhuzhi_sp
```
