---
schema: 3
id: xuhuang_sp
name: SP徐晃
status: auto-draft
sourceHash: 1e18842b073dd22259438ccb70894045f611e2bb40c83154b6ed9b4e8af22bc6
---

# SP徐晃（xuhuang_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP徐晃（xuhuang_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：8（变体（SP）；无检查引用：长驱）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1e18842b073d`
- 同族其他技能组（技能组不同，不合并）：[徐晃 / 界徐晃（xuhuang）](../generals/xuhuang&xuhuang_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xuhuang_sp.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP徐晃（xuhuang_sp） | 4 / male / wei | `brawl` | 控制 / 影响手牌 | 长驱 | auto-draft |

## 技能组与差异

### 长驱（xuhuang_sp_changqu）

- SP徐晃（xuhuang_sp） · `xuhuang_sp_changqu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用牌结算后，你可以观看一名手牌数为偶数的角色的手牌，然后你可以对其的上家或下家使用其中一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xuhuang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP徐晃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 长驱**（SP徐晃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。

## 形态详情

### SP徐晃（xuhuang_sp）

- 定位：控制 / 影响手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：徐晃（xuhuang））
- 技能：长驱（`xuhuang_sp_changqu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuhuang_sp
```
