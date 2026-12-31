---
schema: 3
id: zhugeguo_zu
name: 族诸葛果
status: auto-draft
sourceHash: b3d707c4516525ec830f7df4ffa25e631dd7a7999daf8aaa2fec141d16c52daf
guideCovers: ["转化优先级·扶摇","发动时机·扶摇","使用时机·纷势"]
---

# 族诸葛果（zhugeguo_zu）

## 形态详情

- 技能组：族诸葛果（zhugeguo_zu）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：11（变体（族））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`b3d707c45165`
- 同族其他技能组（技能组不同，不合并）：[诸葛果（zhugeguo）](../generals/zhugeguo.md)

- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：族（基武将：诸葛果（zhugeguo））
- 技能：扶摇（`zhugeguo_zu_fuyao`）、纷势（`zhuge_zu_fenshi`）
- 审校状态：auto-draft

## 技能组与差异

### 扶摇（zhugeguo_zu_fuyao）

- 族诸葛果（zhugeguo_zu） · `zhugeguo_zu_fuyao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：转换技，出牌阶段，你可以将手牌中展示过和未展示过的牌：阳：展示至两者数量相同；阴：弃置至两者数量相同。然后视为使用一张本阶段未以此法使用过的单目标普通锦囊牌，并重铸一张牌。
  - 引用：实现 6 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/zu-zhuge-misc-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-zhuge-zu.ts`×9、`checks/engine/_checks-brawl-active.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 纷势（zhuge_zu_fenshi）

- 族诸葛果（zhugeguo_zu） · `zhuge_zu_fenshi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次。
  - 引用：实现 1 处（`src/engine/game-actions/fenshi-predicates.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-defs.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [族诸葛果武将体验分析（第二版）：扶摇/纷势（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2453334-1-1.html)
- [2] [新武将评测：族诸葛果攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&ordertype=1&tid=2315212)
- [3] [蝶系扭扭将：族诸葛果攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&ordertype=1&tid=2314122)

### 扶摇

- **发动时机**：出牌阶段发动；先展示能用的手牌，对目标角色用牌，再接着使用手牌调整已展示/未展示数量，通过阴阳转换完成印牌；每次印牌后重铸一张牌，回合内把锦囊依次用一遍收益最大。（来源：[1]）
- **转化优先级**：可印的单目标普通锦囊为无中生有、顺手牵羊、过河拆桥、决斗、火攻、借刀等；本阶段已用过的牌名不能再印，优先把关键锦囊留给高价值目标。（来源：[1]）

### 纷势

- **使用时机**：场上有同族（诸葛）角色且其手牌数等于势力数时，锦囊可结算两次；关键锦囊（顺拆、决斗、火攻）留到满足纷势条件再用，收益翻倍。（来源：[1]）
- 非必要别在阴状态出回合，否则下回合开始没有展示过牌，需要把手牌全弃才能再用阴技能；纷势满足同族手牌数=势力数时锦囊结算两次。（来源：[3]）

### 其他要点

- 展示牌包括主动展示与通过火攻等技能展示的牌；数量相同是绝对值，单数手牌永远无法触发阳效果，阴效果弃牌即可触发；全部弃掉也算数量相同，但每次用牌数量必须有变化。（来源：[2]）
- 阴技能弃牌使展示与未展示数量相当即可印牌；一般把两类牌用到相差1张再发动，丢1张就能触发；两类各1张时也可全弃发动阴技能。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族诸葛果）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 扶摇**（族诸葛果）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 扶摇**（族诸葛果）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 扶摇**（族诸葛果）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 纷势**（族诸葛果）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 纷势**（族诸葛果）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **复用 · 纷势**（族诸葛果）：与 族诸葛瞻、族诸葛诞 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeguo_zu
```
