---
schema: 3
id: yujin_sp
name: SP于禁
status: auto-draft
sourceHash: 9d7405b4aa55252b005020fe483c2748a24e54ae567f78f5f70b000b77a6c0f6
---

# SP于禁（yujin_sp）

## 形态详情

- 技能组：SP于禁（yujin_sp）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9d7405b4aa55`
- 同族其他技能组（技能组不同，不合并）：[界于禁（yujin_jie）](../generals/yujin_jie.md)、[谋于禁（yujin_mou）](../generals/yujin_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP于禁（yujin_sp） | 4 / male / wei | `brawl` | 控制 / 限制出牌 | 厉行、贪生 | auto-draft |

### SP于禁（yujin_sp）

- 定位：控制 / 限制出牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：厉行（`yujin_sp_lixing`）、贪生（`yujin_sp_tansheng`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 厉行**：「厉行」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 贪生**：「贪生」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 厉行（yujin_sp_lixing）

- SP于禁（yujin_sp） · `yujin_sp_lixing`（主动技（active）；使用牌时（on_use_card））
  - 权威描述：你可以将一张黑色基本牌或装备牌当【兵粮寸断】对自己或其他角色使用；当一名角色成为其他角色使用牌的目标时，若其判定区里有同色的牌，你可以取消之。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/game-actions/yujin-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-yujin-sp.ts`×8、`checks/repo/_selectors-check.ts`×1）；登记：否
- 文本一致性：一致

### 贪生（yujin_sp_tansheng）

- SP于禁（yujin_sp） · `yujin_sp_tansheng`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：当一名角色跳过摸牌阶段后，你可以与其各摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/yujin-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-yujin-sp.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP于禁）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 厉行**（SP于禁）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 厉行**（SP于禁）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 厉行**（SP于禁）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 贪生**（SP于禁）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yujin_sp
```
