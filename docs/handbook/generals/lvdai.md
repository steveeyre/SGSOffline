---
schema: 3
id: lvdai
name: 吕岱
status: auto-draft
sourceHash: 9fb4fbdd22d89e8b6d3d447415ac62d379a93106a9e818f796511499d6ed4e85
---

# 吕岱（lvdai）

## 形态详情

- 技能组：吕岱（lvdai）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：2
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9fb4fbdd22d8`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吕岱（lvdai） | 4 / male / wu | `brawl` | 防御 / 肉盾 | 勤国 | auto-draft |

### 吕岱（lvdai）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：勤国（`lvdai_qinguo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvdai.json`。

## 技能组与差异

### 勤国（lvdai_qinguo）

- 吕岱（lvdai） · `lvdai_qinguo`（被动技（passive）；on_hp_changed）
  - 权威描述：当你于出牌阶段内①体力值②手牌数③攻击范围④可使用【杀】的次数变化时，可改为另一项并删除之直至本回合结束，然后原项数值+1；仅存一项时，你减少1点体力上限并重置该技能。
  - 引用：实现 1 处（`src/engine/game-actions/lvdai-zhugeshan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吕岱）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 勤国**（吕岱）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 勤国**（吕岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvdai
```
