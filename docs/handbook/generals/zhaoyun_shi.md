---
schema: 3
id: zhaoyun_shi
name: 势赵云
status: auto-draft
sourceHash: 45a12618a5df63865228188e10e43007dce83d3298c71aa4284dfbc050d1e8fd
---

# 势赵云（zhaoyun_shi）

## 形态详情

- 技能组：势赵云（zhaoyun_shi）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：12（变体（势）；无检查引用：武翊）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`45a12618a5df`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势赵云（zhaoyun_shi） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 武翊、振翼 | auto-draft |

### 势赵云（zhaoyun_shi）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：势（基武将：赵云（zhaoyun））
- 技能：武翊（`zhaoyun_shi_wuyi`）、振翼（`zhaoyun_shi_zhenyi`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 振翼**：「振翼」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 振翼**：「振翼」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 武翊（zhaoyun_shi_wuyi）

- 势赵云（zhaoyun_shi） · `zhaoyun_shi_wuyi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：若你从手牌中使用或者打出过的基本牌牌名数大于等于：【1】你拥有技能“龙胆”；【2】你使用基本牌无次数限制；【3】你拥有技能“龙魂”；【4】你的手牌数始终为4。
  - 引用：实现 3 处（`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/respond.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 振翼（zhaoyun_shi_zhenyi）

- 势赵云（zhaoyun_shi） · `zhaoyun_shi_zhenyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，从牌堆或弃牌堆获取一张与你本局已从手牌使用或打出过的牌牌名不同的基本牌或普通锦囊牌。
  - 引用：实现 5 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×4、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-zhugeliang-sp.ts`×5、`checks/repo/_selectors-check.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势赵云）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 武翊**（势赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 振翼**（势赵云）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 振翼**（势赵云）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 振翼**（势赵云）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_shi
```
