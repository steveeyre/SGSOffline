---
schema: 3
id: zhongyao
name: 钟繇
status: auto-draft
sourceHash: e72917ab0d31dd47bae617fd80f7d9e18394cf2af2bbe2b0f64ba8cd6f0da592
---

# 钟繇（zhongyao）

## 形态详情

- 技能组：钟繇（zhongyao）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：12（无检查引用：活墨；无检查引用：佐定）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`e72917ab0d31`
- 同族其他技能组（技能组不同，不合并）：[SP钟繇（zhongyao_sp）](../generals/zhongyao_sp.md)、[族钟繇（zhongyao_zu）](../generals/zhongyao_zu.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 钟繇（zhongyao） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 活墨、佐定 | auto-draft |

### 钟繇（zhongyao）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：活墨（`zhongyao_huomo`）、佐定（`zhongyao_zuoding`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhongyao.json`。

## 技能组与差异

### 活墨（zhongyao_huomo）

- 钟繇（zhongyao） · `zhongyao_huomo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你需要使用基本牌时（你本回合使用过的基本牌除外），你可以将一张黑色非基本牌置于牌堆顶，视为使用此基本牌。
  - 引用：实现 6 处（`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/dodge-response.ts`×1 等 6 个文件）；AI 4 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai-play.ts`×1 等 4 个文件）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 佐定（zhongyao_zuoding）

- 钟繇（zhongyao） · `zhongyao_zuoding`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当其他角色于其出牌阶段内使用♠牌指定目标后，若本阶段没有角色受到过伤害，你可以令其中一名目标角色摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [钟繇排位详解攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-117.html)
- [2] [【正楷萧曹】钟繇使用攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?action=printable&mod=viewthread&tid=443480)

### 活墨

- 当你需要使用基本牌时（本回合使用过的基本牌除外），将一张黑色非基本牌置于牌堆顶，视为使用此基本牌；转化出的是虚拟牌，不受仁王盾限制，也不触发实体牌相关技能。（来源：[1]）
- 黑色非基本牌包括黑色锦囊与黑色装备；置于牌堆顶的牌可用来控顶改判定、保护己方兵乐不被天妒，留牌时适当保留黑色锦囊与装备作为活墨弹药。（来源：[1]）
- 活墨进可酒杀配铁索属性杀，退可酒桃保全队；回合内外需要基本牌时优先用黑色非基本牌转化，不要先把自己的实体基本牌用掉导致同名基本牌被封。（来源：[2]）

### 活墨只能“使用”基本牌，不能响应“打出”

- 万箭齐发、南蛮入侵、决斗要求打出杀或闪时，不能发动活墨。（来源：[1]）

### 佐定

- 当其他角色于其出牌阶段内使用♠牌指定目标后，若本阶段没有角色受到过伤害，可令其中一名目标摸一张牌。（来源：[1]）
- 佐定可把摸牌补给急需手牌的空城队友；南蛮入侵等多目标黑桃锦囊可成为给队友过牌的渠道。（来源：[2]）

### 佐定阶段内一旦有角色受伤即失效

- 对手通常先打一点伤害再出黑桃牌；己方队友可先挂黑桃装备、酒，让自己过牌后再放黑桃南蛮等给队友补牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（钟繇）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 活墨**（钟繇）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 活墨**（钟繇）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 活墨**（钟繇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 佐定**（钟繇）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyao
```
