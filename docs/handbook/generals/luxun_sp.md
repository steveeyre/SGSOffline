---
schema: 3
id: luxun_sp
name: SP陆逊
status: auto-draft
sourceHash: 8f5e037d4c0b1e64f3b9781787d080f4ef451def7a0a0c5572aa77e4e1711d78
guideCovers: ["发动时机·谄谀","补牌分配·谄谀","代价取舍·从风","补牌分配·从风"]
---

# SP陆逊（luxun_sp）

## 形态详情

- 技能组：SP陆逊（luxun_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`8f5e037d4c0b`
- 同族其他技能组（技能组不同，不合并）：[陆逊 / 界陆逊（luxun）](../generals/luxun&luxun_jie.md)、[谋陆逊（luxun_mou）](../generals/luxun_mou.md)、[闪陆逊（luxun_shan）](../generals/luxun_shan.md)

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：SP（基武将：陆逊（luxun））
- 技能：谄谀（`luxun_sp_chanju`）、从风（`luxun_sp_congfeng`）
- 审校状态：auto-draft

## 技能组与差异

### 谄谀（luxun_sp_chanju）

- SP陆逊（luxun_sp） · `luxun_sp_chanju`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色摸其体力值张牌并用各自点数最小的手牌拼点，然后双方展示手牌：赢的角色可交换双方一种颜色或类别的所有手牌。
  - 引用：实现 7 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×7）；AI 7 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-spec-optional-50.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 从风（luxun_sp_congfeng）

- SP陆逊（luxun_sp） · `luxun_sp_congfeng`（被动技（passive）；on_used_as_target）
  - 权威描述：转换技，当你使用牌指定或成为牌的目标后，你可以①与使用者各摸一张牌；②弃置使用者两张牌。
  - 引用：实现 8 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×5、`checks/engine/_checks-spec-optional-20.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [蚀心入魔慢简评：SP陆逊 谄谀/从风（站点：哔哩哔哩）](https://www.bilibili.com/opus/1124209626768736256)

### 谄谀

- 谄谀发动时机：出牌阶段主动开；目标可挑四五血队友摸牌配合，也可挑敌人拼点换牌。（来源：[1]）
- 谄谀补牌分配：自身手牌尽量压到点数最小或只剩一张，拼点博弈占优；赢后优先换掉对方手里的闪、桃、关键锦囊，自己手里冗余牌交给对方。（来源：[1]）

### 从风

- 从风为转换技：使用牌指定目标后或成为牌的目标后，①与使用者各摸一张牌；②弃置使用者两张牌。（来源：[1]）
- 从风代价取舍：弃牌项优先对敌人发动，削其手牌；摸牌项用于队友联动补牌；回合内可主动用从风弃自己两张牌压点数，服务谄谀博弈。（来源：[1]）
- 从风补牌分配：摸到的牌优先补闪桃防御；弃牌项不足两张时全弃，别为凑弃牌把保命牌交出去。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP陆逊）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 谄谀**（SP陆逊）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 谄谀**（SP陆逊）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 谄谀**（SP陆逊）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 从风**（SP陆逊）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 从风**（SP陆逊）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luxun_sp
```
