---
schema: 3
id: dongyuan
name: 董予安
status: auto-draft
sourceHash: 97c160ceec86c9297a5902cf068e8cbace622f0ea135a924b2e6b6a7e3fda726
guideCovers: ["使用时机·泽光"]
---

# 董予安（dongyuan）

## 形态详情

- 技能组：董予安（dongyuan）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：12
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`97c160ceec86`

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：和煦（`dongyuan_hexu`）、泽光（`dongyuan_zeguang`）、承恩（`dongyuan_chengen`）
- 审校状态：auto-draft

## 技能组与差异

### 和煦（dongyuan_hexu）

- 董予安（dongyuan） · `dongyuan_hexu`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，你每有一个类别的非伤害牌，你的手牌上限便+1。
  - 引用：实现 2 处（`src/engine/game-actions/dongyuan-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-four-20261225.ts`×1）；登记：否
- 文本一致性：一致

### 泽光（dongyuan_zeguang）

- 董予安（dongyuan） · `dongyuan_zeguang`（被动技（passive）；on_used_as_target）
  - 权威描述：每回合限一次，当你成为伤害牌的目标后，可重铸三张牌（不足则全部重铸）。然后若此牌造成伤害，你可令一名角色获得重铸牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/dongyuan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-offense-78.ts`×1、`checks/engine/_checks-new-four-20261225.ts`×1）；登记：否
- 文本一致性：一致

### 承恩（dongyuan_chengen）

- 董予安（dongyuan） · `dongyuan_chengen`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每回合结束时，若当前回合角色的手牌数小于等于你，你可与一名角色进行拼点。若你赢，你可使用拼点牌（无距离限制）；若你没赢，拼点角色可对你使用一张【杀】。
  - 引用：实现 6 处（`src/engine/game-actions/pindian.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/dongyuan-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-new-four-20261225.ts`×3、`checks/engine/_checks-brawl-offense-78.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [#武将简评｜董予安：和煦、泽光、承恩技能拆解与模式表现（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=2324889)
- [2] [【清议】董予安技能解析及排位配阵思路（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=1114812&mod=viewthread&tid=2347722)

### 泽光

- 泽光在“成为伤害牌的目标后”立刻触发，不必等伤害结算；先重铸最多3张（手牌和装备不足3则全部重铸），再决定是否出闪或卖血。（来源：[1]）
- 3血无直接防御，手牌少于3张时泽光收益骤降且承恩也难发动；平时至少留2-3张手牌，不要为了重铸把自己拆空。（来源：[1]）
- 泽光重铸后若选择卖血，先确认不会直接进入濒死或吃不消敌方后续伤害；手牌优先重铸多余装备、重复牌、废锦囊，保留闪、桃、无懈。（来源：[1]）
- 与队友配合时可让队友用杀或决斗主动打你触发泽光，把重铸牌传给核心；但每回合一次，别在低收益的伤害上提前交掉。（来源：[1]）
- 泽光时机很早，不受“造成伤害后”类限制，先重铸再决定是否响应，等于免费换牌加可选卖血；给牌对象根据局势选自己或队友。（来源：[2]）
- 若本回合泽光已触发过，之后对手杀你不再有重铸收益，承恩拼点要更谨慎，尽量拼赢。（来源：[2]）

### 承恩

- 给队友等于助爆郭嘉式传牌；给自己等于卖血摸3并加厚手牌，为回合结束的承恩拼点做准备。（来源：[2]）

### 其他要点

- 每回合限一次：面对本回合第一张伤害牌通常应发动，优先重铸废牌、多余牌；若手里关键牌多且只是低价值伤害，可评估是否留给后续更高伤害，但不要白白放过每回合一次的换牌机会。（来源：[1]）
- 只有此牌最终造成伤害，才能把重铸得到的牌交给一名角色：给自己等于卖血摸3，给队友等于助爆；未受伤则只完成重铸，不能分牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（董予安）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **机制 · 和煦**（董予安）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 和煦**（董予安）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 泽光**（董予安）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 泽光**（董予安）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 承恩**（董予安）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 承恩**（董予安）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 承恩**（董予安）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongyuan
```
