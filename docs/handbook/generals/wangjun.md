---
schema: 3
id: wangjun
name: 王濬
status: auto-draft
sourceHash: d57474a1945b92caec223ae4900fad1f9fee0cbd4d8bf6751732c44052cfe1ef
---

# 王濬（wangjun）

## 形态详情

- 技能组：王濬（wangjun）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：10（无检查引用：踏浪；无检查引用：乘流）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`d57474a1945b`
- 同族其他技能组（技能组不同，不合并）：[闪王濬（wangjun_shan）](../generals/wangjun_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王濬（wangjun） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 踏浪、乘流 | auto-draft |

### 王濬（wangjun）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：踏浪（`wangjun_talang`）、乘流（`wangjun_chengliu`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 踏浪**：「踏浪」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 乘流**：「乘流」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 踏浪（wangjun_talang）

- 王濬（wangjun） · `wangjun_talang`（主动技（active）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以改为与手牌多你一张的角色交换手牌并重复此流程。
  - 引用：实现 1 处（`src/engine/game-actions/zhangni-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 乘流（wangjun_chengliu）

- 王濬（wangjun） · `wangjun_chengliu`（主动技（active）；弃牌阶段（on_discard））
  - 权威描述：弃牌阶段，你可以改为与手牌数少于你的角色交换手牌至你的手牌不多于上限。然后你可以对期间失去牌的其他角色各造成1点伤害。
  - 引用：实现 1 处（`src/engine/game-actions/zhangni-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王濬）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 踏浪**（王濬）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 乘流**（王濬）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangjun
```
