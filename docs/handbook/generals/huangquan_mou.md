---
schema: 3
id: huangquan_mou
name: 谋黄权
status: auto-draft
sourceHash: ff26bb3064db0ea53bee2a8279fc5986f6ec7963144df412eaeabd4bb441a1cb
guideCovers: ["给牌目标·巧对","使用时机·巧对","给牌目标·推诚"]
---

# 谋黄权（huangquan_mou）

## 形态详情

- 技能组：谋黄权（huangquan_mou）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`ff26bb3064db`
- 同族其他技能组（技能组不同，不合并）：[黄权（huangquan）](../generals/huangquan.md)

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：黄权（huangquan））
- 技能：巧对（`huangquan_mou_qiaodui`）、推诚（`huangquan_mou_tuicheng`）
- 审校状态：auto-draft

## 技能组与差异

### 巧对（huangquan_mou_qiaodui）

- 谋黄权（huangquan_mou） · `huangquan_mou_qiaodui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，当你使用牌指定其他角色为目标/成为其他角色使用牌的目标后，你可以交给一名其他角色至多两张牌，令此牌额外结算一次/无效。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wutugu-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-wutugu.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 推诚（huangquan_mou_tuicheng）

- 谋黄权（huangquan_mou） · `huangquan_mou_tuicheng`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，当你交给其他角色牌后，该角色选择一项：1.交给你等量张牌（不能为你本回合交给其的牌）；2.令你摸等量张牌。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wutugu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-locked-ai.ts`×2、`checks/engine/_checks-wutugu.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀：黄权 谋形态 巧对、推诚规则描述（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E9%BB%84%E6%9D%83)
- [2] [爆料：谋黄权 巧对、推诚技能原画（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2144938)
- [3] [双11狂欢：新武将谋黄权上线（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/173427280_1762431787720_100)

### 巧对

- 每回合限一次，你使用牌指定其他角色为目标，或成为其他角色使用牌的目标后，交给一名其他角色至多两张牌，令此牌额外结算一次或无效。（来源：[1]）
- **给牌目标**：交牌对象选队友以触发推诚回流；进攻牌想追加结算时交牌，保命想让对方牌无效时交牌；至多两张，别把关键防御牌交光。（来源：[1]）
- **使用时机**：两个触发窗口——自己出牌指定目标后（追加结算）、自己成为目标后（令无效）；每回合限一次，回合外保命无效优先于进攻追加。（来源：[1]）
- 巧对的无效选项让谋黄权回合外有一定防御，怕被拆光打死时留牌应对；追加结算选项用于进攻牌放大收益。（来源：[2]）
- 巧对每回合限一次，出牌阶段和回合外响应各算同一回合额度；回合外被逼牌时先判断是否值得用掉本次巧对。（来源：[3]）

### 推诚

- **给牌目标**：交牌后必有等量回流（还牌或摸牌），牌差不亏；优先交给手牌结构不同、还得出异牌的队友；本回合交出去的牌不能被还回，留意回流牌种。（来源：[1]）
- 推诚还牌不能选择你本回合交过去的牌，交牌前先想好回流牌可能是什么，避免关键牌被原样还回。（来源：[2]）
- 推诚为锁定技，交牌即触发回流；给队友牌时等量回流兜底，不会出现纯亏牌的单方向输送。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋黄权）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 巧对**（谋黄权）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 巧对**（谋黄权）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **边界 · 巧对**（谋黄权）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **机制 · 推诚**（谋黄权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangquan_mou
```
