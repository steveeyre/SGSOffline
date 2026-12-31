---
schema: 3
id: changxi
name: 昌豨
status: auto-draft
sourceHash: e503b9b7e02d5b998b48abc2856afc3dc56524b402051750cee48dfb9bc0036e
---

# 昌豨（changxi）

## 形态详情

- 技能组：昌豨（changxi）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：6（长文本技能：反侧）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e503b9b7e02d`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：反侧（`changxi_fance`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：昌豨 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **转化优先级 · 反侧**：「反侧」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 反侧**：「反侧」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 反侧（changxi_fance）

- 昌豨（changxi） · `changxi_fance`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：若本阶段没有角色使用/获得牌，你可以将你场上一张牌当【无懈可击】／【洞烛先机】使用。若你的体力值/手牌数等于上限，你可以将至少半数手牌当【桃园结义】/【出其不意】使用。若场上没有武器牌/与你势力不同的角色，你可以视为使用【借刀杀人】/【远交近攻】。结算后，若上文的所有前半句皆不满足，你交换之。
  - 引用：实现 4 处（`src/engine/game-actions/respond-batch.ts`×2、`src/engine/card-utils.ts`×1、`src/engine/game-actions/changxi-skills.ts`×1）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×3）；检查 5 处（`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_checks-preselect-options.ts`×1、`checks/engine/_checks-xunshu-zu.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（昌豨）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 反侧**（昌豨）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 反侧**（昌豨）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **回复 · 反侧**（昌豨）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=changxi
```
