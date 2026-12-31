---
schema: 3
id: sundeng_jie
name: 界孙登
status: auto-draft
sourceHash: 48b743c3d20785e8285345e9a8eb8d6d140fb5503fb3bc489a1b30b4bff48c7c
guideCovers: ["补牌分配·匡弼"]
---

# 界孙登（sundeng_jie）

## 形态详情

- 技能组：界孙登（sundeng_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（界）；长文本技能：匡弼）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`48b743c3d207`

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：匡弼（`sundeng_jie_kuangbi`）
- 审校状态：auto-draft

## 技能组与差异

### 匡弼（sundeng_jie_kuangbi）

- 界孙登（sundeng_jie） · `sundeng_jie_kuangbi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名其他角色将至多三张牌置于你的武将牌上直到本阶段结束（当你使用牌时，若“匡弼”牌中没有与此牌花色相同的牌，则你随机移去一张“匡弼”牌并摸一张牌，否则移去一张此花色的“匡弼”牌并与该角色各摸一张牌）。
  - 引用：实现 9 处（`src/engine/game-actions/wangyun-zu-skills.ts`×5、`src/engine/activation-preselect.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-24.ts`×2、`checks/engine/_checks-ai-strategy-ag.ts`×1、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [十周年界孙登：匡弼重做机制解析（站点：哔哩哔哩专栏）](https://www.bilibili.com/read/cv20900280/?opus_fallback=1)
- [2] [界孙登突破版匡弼要点（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/748109756151889961)

### 匡弼

- **补牌分配**：用牌与匡弼牌同花色时双方各摸一张，优先配合能刷牌的队友；队友不知道你有没有对应花色，若放的都是你用不到的花色，就只有你自己摸牌，别把队友防牌彻底掏空。（来源：[1]）
- 匡弼牌只留到本阶段结束，不再像旧版破军队友一整轮；选队友优先手牌利用率高、需要清废牌的目标。（来源：[1]）
- 突破后可以放一个花色、再用同花色牌给队友刷牌，最后用同花色清掉匡弼牌；牌序上先挂匡弼再规划本阶段用牌花色。（来源：[2]）
- 匡弼对象给牌后由其选择放几张，己方核心残血时不要强压其装备和闪。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孙登）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 匡弼**（界孙登）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 匡弼**（界孙登）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sundeng_jie
```
