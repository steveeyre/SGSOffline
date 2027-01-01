---
schema: 3
id: guohuai_sp
name: SP郭淮
status: auto-draft
sourceHash: aace5400afd6a0e4d220c4a37bf91477a163559a9f32cad046d99cad7e1d766e
---

# SP郭淮（guohuai_sp）

## 形态详情

- 技能组：SP郭淮（guohuai_sp）
- 定位：牌差 / 阶段牌差
- 合并形态数：1
- 审校优先级：7（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`aace5400afd6`
- 同族其他技能组（技能组不同，不合并）：[界郭淮（guohuai_jie）](../generals/guohuai_jie.md)

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：精策（`guohuai_sp_jingce`）
- 审校状态：auto-draft

## 技能组与差异

### 精策（guohuai_sp_jingce）

- SP郭淮（guohuai_sp） · `guohuai_sp_jingce`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，若你本回合使用过的牌数不小于体力值，你可以在此阶段结束后执行一个摸牌阶段或出牌阶段（若你本回合使用过的牌的花色数也不小于体力值，改为两个阶段均执行）。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/xiahouhui-guohuai-hanfu-skills.ts`×1、`src/engine/turn-finish.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-xiahouhui-guohuai-hanfu.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP郭淮）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 精策**（SP郭淮）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 精策**（SP郭淮）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guohuai_sp
```
