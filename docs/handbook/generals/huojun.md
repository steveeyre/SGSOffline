---
schema: 3
id: huojun
name: 霍峻
status: auto-draft
sourceHash: 96aa5070a9f1ea8c146a2bd512ff46ba2367b9c2d35839ec8c8c82c013459934
---

# 霍峻（huojun）

## 形态详情

- 技能组：霍峻（huojun）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`96aa5070a9f1`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：竭御（`huojun_jieyu`）、伺攻（`huojun_sigong`）
- 审校状态：auto-draft

## 技能组与差异

### 竭御（huojun_jieyu）

- 霍峻（huojun） · `huojun_jieyu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，每轮限0.5次，你仅能将目标为你/其他角色的手牌当【无中生有】／【杀】使用。
  - 引用：实现 3 处（`src/engine/game-actions/zaozhi-skills.ts`×3）；AI 8 处（`src/engine/local-ai-play-candidates.ts`×7、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-card.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 伺攻（huojun_sigong）

- 霍峻（huojun） · `huojun_sigong`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你使用牌后攻击范围、出牌阶段使用【杀】的限制次数、技能限制次数+0.1，你造成伤害后翻倍你一个技能的数值。
  - 引用：实现 1 处（`src/engine/game-actions/zaozhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（霍峻）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 竭御**（霍峻）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 伺攻**（霍峻）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 伺攻**（霍峻）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huojun
```
