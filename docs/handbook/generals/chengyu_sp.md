---
schema: 3
id: chengyu_sp
name: SP程昱
status: auto-draft
sourceHash: 02462c967b40cfab74c034ba2d1c432fa43a13e52f771c31d1446d75045153ce
guideCovers: ["卖血安全线·贲育","补牌分配·贲育"]
---

# SP程昱（chengyu_sp）

## 形态详情

- 技能组：SP程昱（chengyu_sp）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：9（变体（SP）；长文本技能：贲育）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`02462c967b40`
- 同族其他技能组（技能组不同，不合并）：[程昱（chengyu）](../generals/chengyu.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：程昱（chengyu））
- 技能：设伏（`chengyu_sp_shefu`）、贲育（`chengyu_sp_benyu`）
- 审校状态：auto-draft

## 技能组与差异

### 设伏（chengyu_sp_shefu）

- SP程昱（chengyu_sp） · `chengyu_sp_shefu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。
  - 引用：实现 11 处（`src/engine/game-actions/shefu.ts`×8、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-shefu.ts`×3、`checks/engine/_checks-preselect-five.ts`×1）；登记：否
- 文本一致性：一致

### 贲育（chengyu_sp_benyu）

- SP程昱（chengyu_sp） · `chengyu_sp_benyu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，若你的手牌数：小于X，你可以将手牌摸至X张；等于X，你可以令伤害来源所有技能无效直至本回合结束；若你的手牌数大于X，你可以将手牌数调整至X，对伤害来源造成1点伤害（X为伤害来源的手牌数）。
  - 引用：实现 1 处（`src/engine/game-actions/shefu.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-shefu.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [改版程昱强度分析：伏兵取消与贲育分支（站点：网易新闻）](https://c.m.163.com/news/a/L13P8HD00546I6UX.html)
- [2] [程昱技能版本与贲育分支（站点：bilibili游戏中心WIKI）](https://wiki.biligame.com/msgs/%E7%A8%8B%E6%98%B1)

### 设伏

- SP设伏在结束阶段扣置一张牌为伏兵，回合外其他角色使用手牌时，移去一张颜色和类别均相同的伏兵令之无效；留素材时按颜色与类别覆盖敌方常用手牌。（来源：[1]）

### 贲育

- SP贲育有三分支：手牌少于X摸至X；等于X时令伤害来源所有技能无效直到本回合结束；多于X则弃到X并反打1点伤害。（来源：[1]）
- 贲育补到的牌优先留作回合外防御；技能无效分支只持续到本回合结束，封锁不掉下回合，残局再权衡反打。（来源：[1]）

### 其他要点

- 受伤前先记清自己与来源的手牌数：手牌少于对方走摸牌分支补防御；手牌与对方相等时，技能封锁分支可废掉敌方核心本回合技能，优先保留。（来源：[1]）
- 手牌多于对方才走弃牌反打；不要为了1点伤害把手里的闪、桃、无懈打空，3血武将血线优先。（来源：[1]）
- 等于X分支封锁的是伤害来源的技能，不是手牌；对敌方核心卖血、爆发将用出封锁后，本回合内其技能无法生效。（来源：[2]）
- 大于X分支需弃置至少X+1张手牌反打，手牌结构差时不要强行触发，避免回合外空手。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP程昱）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 设伏**（SP程昱）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **边界 · 设伏**（SP程昱）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 贲育**（SP程昱）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **边界 · 贲育**（SP程昱）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengyu_sp
```
