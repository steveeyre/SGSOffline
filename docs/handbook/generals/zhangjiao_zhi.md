---
schema: 3
id: zhangjiao_zhi
name: 志张角
status: auto-draft
sourceHash: 3f5ed98534dbc25a7f534a59768be1002439a8e04afe966e57d058c18843bf82
---

# 志张角（zhangjiao_zhi）

## 形态详情

- 技能组：志张角（zhangjiao_zhi）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：10（长文本技能：众信）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`3f5ed98534db`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 志张角（zhangjiao_zhi） | 3 / male / qun | `brawl` | 控制 / 影响手牌 | 众信、天启 | auto-draft |

### 志张角（zhangjiao_zhi）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：众信（`zhangjiao_zhi_zhongxin`）、天启（`zhangjiao_zhi_tianqi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangjiao_zhi.json`。

## 技能组与差异

### 众信（zhangjiao_zhi_zhongxin）

- 志张角（zhangjiao_zhi） · `zhangjiao_zhi_zhongxin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用非装备牌结算结束后，可令一名其他角色获得此牌并选择本回合未选择过的一项（每种牌名限一次）：1.令其交给你一张牌名不同的牌；2.令你获得其手牌中所有“众信”记录牌名的牌；3.令其本回合受到的伤害+1；4.强攻：记录一个基本牌名。【选择强攻时先执行强攻效果，然后依次执行其余选项，执行完毕后须选择除强攻外的一项将其删除；当选项仅剩强攻和另一项时无法选择强攻。】
  - 引用：实现 10 处（`src/engine/game-actions/zhangjiao-zhi-skills.ts`×4、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2 等 5 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-9.ts`×4）；登记：是
- 文本一致性：一致

### 天启（zhangjiao_zhi_tianqi）

- 志张角（zhangjiao_zhi） · `zhangjiao_zhi_tianqi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名角色，将其手牌中本回合被使用过牌名的牌置于其武将牌上，直到其下一次受到伤害。若其因此放置了众信记录牌名的牌或所有手牌，你可以令其将手牌摸至体力上限。
  - 引用：实现 6 处（`src/engine/game-actions/zhangjiao-zhi-skills.ts`×5、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-9.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀张角各版本技能一览：小程序志张角众信/天启（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%BC%A0%E8%A7%92)
- [2] [小程序志张角实战思路：锦囊互转与强攻强中（站点：哔哩哔哩）](https://www.bilibili.com/video/BV1bnrGBQELV/)

### 众信

- 每种牌名限一次，你使用非装备牌结算结束后，可令一名其他角色获得此牌，并选择本回合未选择过的一项：1.令其交给你一张牌名不同的牌；2.令你获得其手牌中所有众信记录牌名的牌；3.令其本回合受到的伤害+1；4.强攻：记录一个基本牌名。（来源：[1]）
- **给牌目标**：使用非装备牌结算后把此牌交给目标；可在队友间流转锦囊反复触发选项，敌人手牌关键时选夺其众信记录牌或加伤。（来源：[1]）
- **卖血安全线**：强攻选项先执行强攻效果再依次执行其余选项，执行完毕后须选除强攻外一项将其删除；选项仅剩强攻和另一项时不能选强攻；每种牌名限一次，规划好回合内用牌顺序，别把选项提前删光。（来源：[1]）

### 天启

- **发动时机**：出牌阶段限一次；优先封置敌人本回合用过的牌名牌，压其手牌与后续出牌；对队友使用时若放置了众信记录牌名或其全部手牌，可帮其摸至体力上限。（来源：[1]）
- **卖血安全线**：被封置的牌要等该角色下次受到伤害才归还；不要把关键防御牌封给队友导致其回合外空虚，也别在敌人满血满手牌时空封。（来源：[1]）
- 天启把本回合出过的牌名记录封到一名角色武将牌上，有同名全部去除；也可选自己，若正好失去所有手牌，最多可摸至四张（体力上限）。（来源：[2]）

### 众信以锦囊相互流转

- 有用锦囊对敌人使用后转给队友，队友再把锦囊还给张角；锦囊足够多前提下尽量把三个选项选完；杀之前先把最没用的锦囊交给要杀的目标，选强攻扣闪基本强中。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（志张角）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 众信**（志张角）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 众信**（志张角）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 天启**（志张角）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 天启**（志张角）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangjiao_zhi
```
