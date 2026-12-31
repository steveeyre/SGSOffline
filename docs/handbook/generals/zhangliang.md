---
schema: 3
id: zhangliang
name: 张梁
status: auto-draft
sourceHash: 34e53fe3de58b5809d386f1efd5077d2e6045cacdd0f716d4bc641adf016cc3f
---

# 张梁（zhangliang）

## 形态详情

- 技能组：张梁（zhangliang）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`34e53fe3de58`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：集军（`zhangliang_jijun`）、方统（`zhangliang_fangtong`）
- 审校状态：auto-draft

## 技能组与差异

### 集军（zhangliang_jijun）

- 张梁（zhangliang） · `zhangliang_jijun`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌指定自己为目标后，你可以进行一次判定，然后你获得判定牌或将判定牌置于你的武将牌上，称为“方”。
  - 引用：实现 5 处（`src/engine/game-actions/zhangliang-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/judge.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zhangfei-sp.ts`×2、`checks/engine/_checks-ai-strategy-ag.ts`×1）；登记：否
- 文本一致性：一致

### 方统（zhangliang_fangtong）

- 张梁（zhangliang） · `zhangliang_fangtong`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以将一张手牌置入“方”中，然后你可以移去若干张“方”，对一名其他角色造成1点雷电伤害（若移去的“方”的点数之和等于36，改为造成3点雷电伤害）。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhangliang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zhangfei-sp.ts`×2、`checks/engine/_checks-ai-strategy-ag.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界张梁集军蓄势方统轰雷武将攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2715090)
- [2] [界张梁短攻略：攒方算点劈人（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2716978)

### 集军

- 使用指定自己为目标的牌后，可以进行一次判定，然后获得判定牌或将判定牌置于武将牌上，称为“方”。（来源：[1]）
- 集军触发依赖对自己使用的牌（桃、酒、装备、自身锦囊等），留意这类牌的使用时机来攒“方”。（来源：[1]）
- 集军先攒“方”，方统在结束阶段结算；手牌全是闪、缺少自用品时，攒“方”速度会明显变慢。（来源：[2]）

### 方统

- 核心思路：持续积攒“方”，出牌与弃牌阶段留意保留凑点组合；点数凑到 36 时再方统打出 3 点雷电爆发，平时可先打 1 点直伤压血线。（来源：[1]）
- 方统凑点 36 才出 3 点雷伤；移去的“方”点数不足 36 时只打 1 点直伤，别急着把“方”全交出去。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张梁）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 集军**（张梁）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 集军**（张梁）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 方统**（张梁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 方统**（张梁）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliang
```
