---
schema: 3
id: masu_mou
name: 谋马谡
status: auto-draft
sourceHash: 8285fd4ef33198cd90de4c8dd78c24fe7cd84afe10f3cf30c359cc68d56aaa54
guideCovers: ["转化优先级·呈策","补牌分配·呈策","使用时机·心战","转化优先级·心战"]
---

# 谋马谡（masu_mou）

## 形态详情

- 技能组：谋马谡（masu_mou）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：13（变体（谋）；长文本技能：呈策）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`8285fd4ef331`
- 同族其他技能组（技能组不同，不合并）：[界马谡（masu_jie）](../generals/masu_jie.md)

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：呈策（`masu_mou_chengce`）、心战（`masu_mou_xinzhan`）
- 审校状态：auto-draft

## 技能组与差异

### 呈策（masu_mou_chengce）

- 谋马谡（masu_mou） · `masu_mou_chengce`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮开始时，你可以观看牌堆顶的两张牌并可以用手牌替换其中的牌，然后你令一名其他角色选择其中一张牌获得。若其本次获得非伤害牌，你获得三张非伤害牌，并令其获得“心战”直到本轮结束；若其本次获得伤害牌，你获得三张伤害牌，并令其随机三张非伤害手牌视为【杀】直到本轮结束。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/mashu-mou-round.ts`×1、`src/engine/game-actions/mashu-mou-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 10 处（`checks/modes/BloodyBattle/_checks-bloody.ts`×2、`checks/modes/FightTheLandlord/_checks-ddz.ts`×2、`checks/modes/FourVFour/_checks-four.ts`×2 等 6 个文件）；登记：否
- 文本一致性：一致

### 心战（masu_mou_xinzhan）

- 谋马谡（masu_mou） · `masu_mou_xinzhan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你每回合首次使用【杀】或首次使用普通锦囊牌指定其他角色为唯一目标时，你可以猜测此牌是否会被响应，此牌结算完毕后，若你猜对，你观看此牌目标的手牌并获得其一张手牌；若你猜错，其视为对你使用一张【决斗】。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/mashu-mou-round.ts`×1、`src/engine/game-actions/mashu-mou-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-mou-mashu-huangyueying-20261226.ts`×6、`checks/engine/_checks-brawl-offense-79.ts`×3、`checks/modes/Roguelike/_checks-roguelike.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [全民体验｜谋马谡测评报告（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&ordertype=1&tid=2323751)
- [2] [体验武将：谋马谡（呈策/心战）（站点：哔哩哔哩）](https://www.bilibili.com/opus/1220801920864616464)

### 呈策

- 呈策转化优先级：每轮开始观看牌堆顶两张牌，可用手牌替换其中等量牌，再令一名其他角色选一张获得；替换时优先把非伤害牌留给队友、伤害牌导向敌人。（来源：[1]）
- 呈策补牌分配：目标获得非伤害牌时，你获得三张非伤害牌并令其获得心战至本轮结束；目标获得伤害牌时，你获得三张伤害牌并令其随机三张非伤害手牌视为杀；辅助局优先把非伤害牌递给队友，保住团队防御牌。（来源：[1]）
- 呈策先控牌堆顶两张再分牌：队友需要防御牌时替换出桃、酒、无懈，敌人手上非伤害手牌被视为杀后也会限制其出闪防御，分牌前先判断本轮是保队友还是压敌人。（来源：[2]）

### 心战

- 心战使用时机：每回合首次使用杀或普通锦囊指定唯一目标时可猜是否被响应；关键输出牌先观察目标手牌再猜，猜错其视为对你使用一张决斗，自己残血时不要盲猜。（来源：[1]）
- 心战转化优先级：猜对观看目标手牌并获得一张；猜错承受决斗风险；无把握时优先对手牌少、结构透明的目标使用心战。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋马谡）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 呈策**（谋马谡）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 呈策**（谋马谡）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 心战**（谋马谡）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 心战**（谋马谡）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 心战**（谋马谡）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=masu_mou
```
