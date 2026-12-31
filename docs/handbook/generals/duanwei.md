---
schema: 3
id: duanwei
name: 段煨
status: auto-draft
sourceHash: 4fdd971439e94279988b3e306c91b336d9ad94c913316cea0d31edc360ce0836
---

# 段煨（duanwei）

## 形态详情

- 技能组：段煨（duanwei）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：2
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4fdd971439e9`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：狼灭（`duanwei_langmie`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 狼灭**：「狼灭」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 狼灭**：「狼灭」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 狼灭（duanwei_langmie）

- 段煨（duanwei） · `duanwei_langmie`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的出牌阶段结束时，若其此阶段使用过两张或更多同类型的牌，你可以摸一张牌；其他角色的结束阶段，若其此回合造成了2点或更多伤害，你可以弃置一张牌对其造成1点伤害
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/duanwei-zhangchunhua-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-duanwei-zhangchunhua-sp.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（段煨）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 狼灭**（段煨）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 狼灭**（段煨）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=duanwei
```
