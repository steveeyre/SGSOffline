---
schema: 3
id: yuanshao_jie
name: 界袁绍
status: auto-draft
sourceHash: 2cc3c006832fc33d050f17f4a627a57096b0e71de8beb24c5cc99c28e9579893
guideCovers: ["发动时机·乱击"]
---

# 界袁绍（yuanshao_jie）

## 形态详情

- 技能组：界袁绍（yuanshao_jie）
- 定位：直伤 / 群体锦囊
- 合并形态数：1
- 审校优先级：15（变体（界）；主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`2cc3c006832f`
- 同族其他技能组（技能组不同，不合并）：[SP袁绍（yuanshao_sp）](../generals/yuanshao_sp.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：乱击（`yuanshao_jie_luanji`）、血裔（`yuanshao_jie_xueyi`）
- 审校状态：auto-draft

## 技能组与差异

### 乱击（yuanshao_luanji）

- 界袁绍（yuanshao_jie） · `yuanshao_jie_luanji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段，你可以将两张花色相同的手牌当一张【万箭齐发】使用；②你使用【万箭齐发】时，可以少选择一个目标。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/laiyinger-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 血裔（yuanshao_xueyi）

- 界袁绍（yuanshao_jie） · `yuanshao_jie_xueyi`（锁定技（locked）；摸牌阶段（on_draw_cards）；主公技）
  - 权威描述：主公技，锁定技，每有一个其他群势力角色，你的手牌上限便+2。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀：高贵的名门！袁绍解析（站点：搜狐）](https://m.sohu.com/a/393834962_120099905/)
- [2] [三国杀袁绍 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-41.html)

### 乱击

- 发动时机在出牌阶段，乱击无次数限制，只要有同花色手牌就能连放；血裔为主公技锁定技，每有一个其他群势力角色，手牌上限+2。（来源：[1]）
- 乱击可将两张花色相同的手牌当万箭齐发使用，通过乱击压制敌人血线；击杀反贼即可摸牌继续乱击。（来源：[2]）
- 需要注意场上敌人和队友的情况，不要盲目乱击；当主公时，其他群雄角色的存在会让血裔提供更高的手牌上限。（来源：[2]）

### 其他要点

- 少选一个目标可保护残血队友，也可规避司马懿、夏侯惇这类卖血反制武将；放箭前先看清场上敌我位置和卖血将，不要盲目全场乱射。（来源：[1]）
- 袁绍是高嘲讽主公，AOE压制敌方的同时也在消耗己方防御；忠臣需要有自保能力或卖血给牌，配合卖血补牌武将可以一回合结束战斗。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界袁绍）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 乱击**（界袁绍）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 乱击**（界袁绍）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 血裔**（界袁绍）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 血裔**（界袁绍）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **模式 · 血裔**（界袁绍）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuanshao_jie
```
