---
schema: 3
id: dongzhuo
name: 界董卓
status: auto-draft
sourceHash: aa0886e9f7cdfe350c79de272d9beafa34e2ed0537b771a69e3bc05cb0a7ceb7
guideCovers: ["卖血安全线·崩坏"]
---

# 界董卓（dongzhuo）

## 形态详情

- 技能组：界董卓（dongzhuo）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：17（变体（界）；主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`aa0886e9f7cd`

- 体力/性别/势力：8 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：酒色（`dongzhuo_jiuse`）、横征（`dongzhuo_hengzheng`）、崩坏（`dongzhuo_banghuai`）、暴虐（`dongzhuo_baonue`）
- 审校状态：auto-draft

## 技能组与差异

### 酒色（dongzhuo_jiuse）

- 界董卓（dongzhuo） · `dongzhuo_jiuse`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张手牌或一名女性角色装备区里的一张牌当【酒】使用。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-brawl-defense-4.ts`×1）；登记：否
- 文本一致性：一致

### 横征（dongzhuo_hengzheng）

- 界董卓（dongzhuo） · `dongzhuo_hengzheng`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，若你没有手牌或体力值为1，你可以放弃摸牌，改为获得每名其他角色区域内的一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/dongzhuo-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-brawl-defense-4.ts`×2）；登记：否
- 文本一致性：一致

### 崩坏（dongzhuo_banghuai）

- 界董卓（dongzhuo） · `dongzhuo_banghuai`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，结束阶段，若你不是全场体力值最低的角色，你选择一项：1.失去1点体力；2.减1点体力上限。
  - 引用：实现 5 处（`src/engine/turn-end-phase.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1）；AI 3 处（`src/engine/ai-locked-play.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-defense-11.ts`×2、`checks/engine/_checks-core.ts`×2）；登记：否
- 文本一致性：一致

### 暴虐（dongzhuo_baonue）

- 界董卓（dongzhuo） · `dongzhuo_baonue`（被动技（passive）；on_damage_dealt；主公技）
  - 权威描述：主公技，当其他群势力角色造成伤害后，其可以进行一次判定，若结果为♠️，你回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/lord-more-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-61.ts`×2、`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [董卓技能规则解析（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%91%A3%E5%8D%93)
- [2] [界董卓攻略点评（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-99.html)

### 酒色

- 酒色可将一张手牌或女性角色装备区里的一张牌当【酒】；酒杀命中能加快压血、延缓崩坏压力，但别为此把防御牌打光。（来源：[1]）

### 横征

- 摸牌阶段若无手牌或体力为1，可放弃摸牌改为获得每名其他角色区域内一张牌；空城/残血时开横征补资源，先看清敌我装备与手牌位置。（来源：[1]）

### 崩坏

- 崩坏是锁定技：结束阶段若你不是全场体力值最低的角色，必须选择失去1点体力或减1点体力上限；高上限董卓优先扣体力、保留体力上限，给暴虐回血留空间。（来源：[1]）
- 不要在多人存活、自己明显不是最低血的局面硬吃伤害拖到结束阶段；回合内主动打伤害、控场，避免连续崩坏失血。（来源：[1]）
- 董卓身板高但时间越久越脆弱，前期要利用高血量主动进攻，不要龟缩等崩坏慢慢磨血。（来源：[2]）
- 崩坏扣上限还是扣体力按场面选：后期需要靠体力上限扛伤时优先失体力；血线健康时可减上限、保留手牌。（来源：[2]）

### 暴虐

- 暴虐为主公技：其他群势力角色造成伤害后判定，若为黑桃你回复1点体力；配合群势力队友续航，非主公局该技能不生效。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界董卓）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 酒色**（界董卓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 横征**（界董卓）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **机制 · 崩坏**（界董卓）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 崩坏**（界董卓）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 暴虐**（界董卓）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 暴虐**（界董卓）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **回复 · 暴虐**（界董卓）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **模式 · 暴虐**（界董卓）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongzhuo
```
