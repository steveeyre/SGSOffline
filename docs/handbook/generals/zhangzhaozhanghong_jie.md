---
schema: 3
id: zhangzhaozhanghong_jie
name: 界张昭张纮
status: auto-draft
sourceHash: 4392621393a3706abc9f6cb7183ebb44419fa400376832f27d78a0dc649ded1e
---

# 界张昭张纮（zhangzhaozhanghong_jie）

## 形态详情

- 技能组：界张昭张纮（zhangzhaozhanghong_jie）
- 定位：牌差 / 少弃牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`4392621393a3`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界张昭张纮（zhangzhaozhanghong_jie） | 3 / male / wu | `brawl` | 牌差 / 少弃牌 | 直谏、固政 | auto-draft |

### 界张昭张纮（zhangzhaozhanghong_jie）

- 定位：牌差 / 少弃牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：直谏（`zhangzhao_zhijian`）、固政（`zhangzhao_guzheng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangzhaozhanghong_jie.json`。

## 技能组与差异

### 直谏（zhangzhao_zhijian）

- 界张昭张纮（zhangzhaozhanghong_jie） · `zhangzhao_zhijian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以将一张装备牌置入一名其他角色的装备区（可替换原装备），然后摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

### 固政（zhangzhao_guzheng）

- 界张昭张纮（zhangzhaozhanghong_jie） · `zhangzhao_guzheng`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：每阶段限一次，当其他角色的至少两张牌因弃置而置入弃牌堆后，你可以将其中一张牌交给该角色，然后你可以获得其余的牌。
  - 引用：实现 3 处（`src/engine/turn-discard-phase.ts`×2、`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-spec-optional-24.ts`×2、`checks/engine/_checks-ai-legality.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将攻略】界二张:固政有点东西哈（站点：TapTap）](https://www.taptap.cn/moment/603910094119240896)
- [2] [三国杀界张昭张纮 - 武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/563)
- [3] [经天纬地——张昭和张纮（OL界限突破技能对照）（站点：哔哩哔哩）](https://www.bilibili.com/opus/1147123191432347656)

### 直谏发动时机

- 出牌阶段可把一张装备牌置入一名其他角色装备区（可替换原装备），然后摸一张牌；辅助徐晃给黑装备、辅助神孙权看花色，进攻型队友补距离，防御差的队友补防具和防御马。（来源：[1]）

### 直谏补牌分配

- 局势不明朗、没击杀点时防具防御马先留给自己，自己只是回合外三血脆皮；急需过牌找牌破局时再把装备全直谏出去，谋求回合内最大化收益。（来源：[1]）

### 固政给牌目标

- 每阶段限一次，其他角色至少两张牌因弃置入弃牌堆后，可把其中一张交给该角色，其余归自己；先挑关键牌还给队友，多余牌自己收下补充装备和手牌。（来源：[1]）

### 固政使用时机

- 界版不限弃牌阶段，准备、判定、摸牌、出牌、弃牌、结束六个阶段内的弃牌都可触发；留意队友被拆、被顺手、主动弃牌等节点，比标版发动频次更高。（来源：[1]）

### 直谏

- 界二张定位辅助发育，自身脆弱会成为敌方优先攻击目标；直谏把装备分给队友同时自己摸牌，固政回收他人弃牌，两个技能都围绕装备与弃牌流转，留好关键装备牌别提前用光。（来源：[2]）
- OL界版固政每阶段限一次、至少弃置两张牌才触发；直谏可从手牌装备并顶掉原装备，给队友换新装备时注意原装备被替换后的去向，别把队友已有好防具换掉。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张昭张纮）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 直谏**（界张昭张纮）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 固政**（界张昭张纮）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 固政**（界张昭张纮）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 固政**（界张昭张纮）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangzhaozhanghong_jie
```
