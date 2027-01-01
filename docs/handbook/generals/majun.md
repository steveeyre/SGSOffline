---
schema: 3
id: majun
name: 马钧
status: auto-draft
sourceHash: 9a89234d2d3fcb8f2af604f6547bbc210a64002ef6c665fe1a76fcac1db1af21
---

# 马钧（majun）

## 形态详情

- 技能组：马钧（majun）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：2
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9a89234d2d3f`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：巧思（`majun_qiaosi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：马钧 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **发动时机 · 巧思**：「巧思」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 巧思（majun_qiaosi）

- 马钧（majun） · `majun_qiaosi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将【杀/酒/铁索连环】【闪/桃/过河拆桥】当另一侧一张牌使用并将两者移至同侧。任意侧唯一需要使用的牌名改为【无中生有】。
  - 引用：实现 1 处（`src/engine/game-actions/zaozhi-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-cancel-batch.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（马钧）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 巧思**（马钧）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **联动 · 巧思**（马钧）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 巧思**（马钧）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=majun
```
