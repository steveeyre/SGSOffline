---
schema: 3
id: zhouyu_mou
name: 谋周瑜
status: auto-draft
sourceHash: 4e072bfea90a56ebef2a36a4606071b5e79d17b092deadf2527bccabc6a95c30
guideCovers: ["发动时机·醉锋","代价取舍·醉锋","补牌分配·顾曲"]
---

# 谋周瑜（zhouyu_mou）

## 形态详情

- 技能组：谋周瑜（zhouyu_mou）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`4e072bfea90a`
- 同族其他技能组（技能组不同，不合并）：[周瑜 / 界周瑜（zhouyu）](../generals/zhouyu&zhouyu_jie.md)、[闪周瑜（zhouyu_shan）](../generals/zhouyu_shan.md)

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：谋（基武将：周瑜（zhouyu））
- 技能：醉锋（`zhouyu_mou_zuifeng`）、顾曲（`zhouyu_mou_guqu`）
- 审校状态：auto-draft

## 技能组与差异

### 醉锋（zhouyu_mou_zuifeng）

- 谋周瑜（zhouyu_mou） · `zhouyu_mou_zuifeng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限X次（X为你的体力上限），你可以弃置一个花色的唯一手牌并选择一名角色，你观看其手牌并展示其中一张。若弃置牌与展示牌花色相同，你对其造成1点火焰伤害。其可以将此牌当【酒】对你使用。
  - 引用：实现 4 处（`src/engine/skill-state.ts`×2、`src/engine/game-actions/skill-x-builtins.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×5、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zhugeliang-sp.ts`×4）；登记：否
- 文本一致性：一致

### 顾曲（zhouyu_mou_guqu）

- 谋周瑜（zhouyu_mou） · `zhouyu_mou_guqu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的回合内：被展示过的手牌称为“阙”；手牌中有“阙”的其他角色只能使用“阙”；当有“阙”被使用后，你摸两张牌。
  - 引用：实现 3 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhugeliang-sp.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋周瑜武将专精详解：醉锋/顾曲（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=2418160)
- [2] [消除武将信息差之谋周瑜（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2394139-1-1.html)
- [3] [流觞曲水拾杯品醉：谋周瑜五维图解析（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2416956-1-1.html)

### 醉锋

- **发动时机**：出牌阶段发动，次数等于体力上限（地主5次、排位农民4次）；优先封敌人手牌找同花色打火伤，再用顾曲摸牌循环；可对自己发动制衡手牌。（来源：[1]）
- **代价取舍**：弃置的是一个花色的唯一手牌，同花色有两张就不满足条件；冗余牌优先弃不影响防御的花色，别把桃、关键闪当素材。（来源：[1]）
- 醉锋可选自己；若有两张同花色闪用不出去，不通过醉锋喝酒效果用掉一张，该花色基本不满足唯一手牌条件；弃牌前先确认该花色只剩一张。（来源：[2]）
- 第一花色封住对手手牌后，接下来优先梅花、方片单花色醉锋，这两花色容易出重复牌，先用掉避免卡唯一手牌；通常喝2-3口酒打3-4点伤害，顾曲摸牌维持循环。（来源：[3]）

### 顾曲

- **补牌分配**：阙被使用后摸两张；对敌人展示形成封牌效果，对队友展示则队友只能喂酒、你摸牌；摸牌优先留火伤素材与防御牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋周瑜）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 醉锋**（谋周瑜）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 醉锋**（谋周瑜）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 醉锋**（谋周瑜）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 顾曲**（谋周瑜）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhouyu_mou
```
