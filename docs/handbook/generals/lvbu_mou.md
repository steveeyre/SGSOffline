---
schema: 3
id: lvbu_mou
name: 谋吕布
status: auto-draft
sourceHash: 874243524522153c683f23621e709a78f9cfdeee434bdbe00caafaa72b8b440d
guideCovers: ["使用时机·无双","转化优先级·利驭","补牌分配·利驭"]
---

# 谋吕布（lvbu_mou）

## 形态详情

- 技能组：谋吕布（lvbu_mou）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：14（变体（谋）；无检查引用：无双）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`874243524522`
- 同族其他技能组（技能组不同，不合并）：[吕布 / 界吕布 / 吕布-竞（lvbu）](../generals/lvbu&lvbu_jie&lvbu_jing.md)、[神吕布（lvbu_shen）](../generals/lvbu_shen.md)

- 体力/性别/势力：5 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：吕布（lvbu））
- 技能：无双（`lvbu_mou_wushuang`）、利驭（`lvbu_mou_liyu`）
- 审校状态：auto-draft

## 技能组与差异

### 无双（lvbu_mou_wushuang）

- 谋吕布（lvbu_mou） · `lvbu_mou_wushuang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你使用的【杀】需两张【闪】才能抵消；与你进行【决斗】的角色每次需要打出两张【杀】。②每回合限一次，若对方没有使用或者打出【杀】或【闪】，则此【杀】或【决斗】对其造成的伤害+1。
  - 引用：实现 3 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/huanjie-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 8 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/ai-forecast.ts`×2、`src/engine/ai-respond-branches.ts`×1 等 5 个文件）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 利驭（lvbu_mou_liyu）

- 谋吕布（lvbu_mou） · `lvbu_mou_liyu`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你使用【杀】对其他角色造成伤害后，你可以获得其区域里至多等同于伤害数张牌，若你获得的牌不包含装备牌，则其摸一张牌，否则视为你对其指定的另一名其他角色使用一张【决斗】。
  - 引用：实现 6 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-21.ts`×2、`checks/engine/_checks-spec-optional-49.ts`×2、`checks/engine/_checks-brawl-offense-37.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋·吕布技能介绍与玩法（站点：三国杀移动版官网）](https://wwwtest.sanguosha.cn/hero-detail-613.html)
- [2] [谋吕布强度评析：断牌后一刀收割（站点：小米游戏中心）](https://test-game.xiaomi.com/viewpoint/1195705742_1780475482983_100)

### 无双

- 你的杀需两张闪才能抵消，与你决斗的角色每次需打出两张杀；每回合限一次，对方未使用或打出杀/闪时，此杀或决斗伤害 +1。（来源：[1]）
- **使用时机**：等对方断杀断闪时再出杀或决斗，吃满无双加伤；对面握有闪杀时不要强打，先骗掉其防御牌再出手。（来源：[1]）

### 利驭

- 杀对其他角色造成伤害后，可获得其区域里至多等同于伤害数张牌；优先拿敌人装备区的武器、防具、坐骑。（来源：[1]）
- 利驭转化优先级：拿到的牌不含装备牌时，对方摸一张牌，等于白给对面补牌，慎拿纯手牌；拿到装备牌后，视为你对其指定的另一名角色使用一张决斗。（来源：[1]）
- **补牌分配**：利驭拿到的装备牌优先留在自己装备区或转给己方菜刀；决斗目标由受伤角色指定，注意其可能挑拨你打到己方队友，残局留好防御牌。（来源：[1]）
- 利驭拿牌会让对面摸牌，单看牌差偏负收益；只有拿到装备牌触发挑拨决斗时才有压制力，因此破防优先于拆零散手牌。（来源：[2]）

### 其他要点

- 谋吕布核心逻辑是等对面手里没闪没杀时出击，一刀砍到底；开局不明朗时先用牌试探，不急于交出决斗。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋吕布）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 无双**（谋吕布）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 无双**（谋吕布）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 利驭**（谋吕布）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 利驭**（谋吕布）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvbu_mou
```
