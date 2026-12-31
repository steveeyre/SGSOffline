---
schema: 3
id: dongyun_xing
name: 星董允
status: auto-draft
sourceHash: 4c70edb27dbb8d315137fd4db535e6971a98615ce4f441fce7940f6d6be9f7e6
---

# 星董允（dongyun_xing）

## 形态详情

- 技能组：星董允（dongyun_xing）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：10（长文本技能：弼士）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4c70edb27dbb`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：弼士（`dongyun_xing_bishi`）、正听（`dongyun_xing_zhengting`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 弼士**：「弼士」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 正听**：「正听」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 正听**：「正听」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 弼士（dongyun_xing_bishi）

- 星董允（dongyun_xing） · `dongyun_xing_bishi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮限一次，一名角色的回合结束时，你可以：交给其任意张牌，然后若其手牌数与体力值相等，其于此回合结束后执行一个仅有出牌阶段的额外回合（此出牌阶段内：1.其使用的第一张牌不能被响应；2.其使用伤害牌时，你摸一张牌）。
  - 引用：实现 1 处（`src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-reference-96.ts`×1、`checks/engine/_checks-xing-dongyun-huangzhong-zhangrang.ts`×1）；登记：否
- 文本一致性：一致

### 正听（dongyun_xing_zhengting）

- 星董允（dongyun_xing） · `dongyun_xing_zhengting`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色观看对方的手牌，然后你选择一项：1.你与其各选择手牌中每种花色各一张，然后弃置其余的手牌；2.你与其随机获得手牌中每种未包含的花色的牌各一张。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-xing-dongyun-huangzhong-zhangrang.ts`×2、`checks/engine/ai-wiring-baseline.ts`×2、`checks/engine/_checks-brawl-reference-96.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星董允）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 弼士**（星董允）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 弼士**（星董允）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 正听**（星董允）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 正听**（星董允）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 正听**（星董允）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 正听**（星董允）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongyun_xing
```
