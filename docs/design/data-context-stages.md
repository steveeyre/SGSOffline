# 待响应上下文：响应阶段与字段分布

`PendingContext` 的字段在响应链上只出现在三个位置：**询问前写入**、**结算时读取**、**续跑时重建**。
一个字段落在哪几段，决定了它该不该带技能前缀、以及改名时要注意什么。这篇给阶段判据、
阶段组合的命名要求，逐字段结果由命令生成（`checks/data/ctx-stages.tsv`）。

## 三个阶段与代码入口

| 阶段 | 代码入口 | 字段在这里做什么 |
|---|---|---|
| 询问 | `pendingResponseQueue.push({ type, context: {...} })` | 提问时把「谁、哪张牌、几张、什么选项」塞进 context |
| 结算 | 响应处理器里的 `ctx.xxx`（`respond-*.ts`、`responses/*`、`skill-response.ts`） | 作答回来时取出这些值执行结算 |
| 续跑 | `resume*` / `continue*` 函数（`respond-tail.ts`、`stage-impls.ts`、`skill-asks-branches.ts`） | 二次询问后重建上一段的状态，再继续结算 |

三段的边界不是类型边界：同一个 `pending.context` 对象会跨越整条链，所以「字段属于哪个技能」
和「字段属于哪个阶段」是两个正交的问题 —— 前者决定前缀，后者决定它能不能被安全地重命名
（续跑段读不到的字段，改名就是静默改结算）。

## 阶段组合与命名要求

| 出现位置 | 含义 | 命名要求 |
|---|---|---|
| 询问 + 结算 | 最常见：提问时写入、作答时读取 | 正常按 `<skillId>_<语义>` 前缀化 |
| 询问 + 结算 + 续跑 | 会跨越二次询问，续跑函数里要重建 | 前缀化可以，但改名要连 `resume*` 一起看；漏一处就是「续跑后状态丢失」 |
| 只在结算 | 由更早的步骤或 `state` / `general` 塞进来，不经过 push | 先找写入源（可能在 `general` 上，属于两处存，改要连 `shared` 一起） |
| 只在询问 | 目前没有 `ctx.x` 读取方，可能是给界面/AI 的提示字段，也可能是死字段 | 先确认读取方（AI 侧可能通过 `ai-*` 读），确认为死字段就删声明 |
| 只在续跑 | 仅续跑函数用 | 通常该并进前一段的语义，命名要写清「重建什么」 |

## 命令

```bash
npm run map:ctx:stage            # 打印阶段组合计数与样例
npm run map:ctx:stage -- --write # 重写 checks/data/ctx-stages.tsv（field / 出现位置）
```

判据是「标识符出现在哪段文本里」：先在 `pendingResponseQueue.push` 的括号块里找，再在
`ctx.xxx` 的读取集合里找，最后在 `function resume*` / `function continue*` 的函数体里找。
三个阶段都不出现的字段标 `未判定`，这类通常是类型声明残留，按死字段处理。

## 判读注意

- **「只在结算」不是私有**：这批字段的写入源常在更早的 `skill-use.ts` / 回合阶段文件里，
  它们绕过 push 直接把值塞进后续 `pending.context`。改名时不能只改读取方。
- **「只在询问」要先查读取方再动手**：AI 侧（`ai-respond-*`、`ai-skill-option`）会按 `skillId` 读这些键，
  但用的是 `ctx.xxx`，会被算进「结算」；剩下确实没人读的，就是死字段。
- **没人读的两种，处理方式不同**：只在询问里出现、也没有任何读取方的，按「只写不读」处理
  （删声明连同写点）；三段全不出现的，按「全仓零引用」处理。两条都有断言守着，
  见 [data-pending-context.md](data-pending-context.md) 的「守护」。
  删写点时要留意 **JSON 尾逗号**：删完属性后若对象还有后续键，必须补逗号，否则 `tsc` 报
  `TS1005: ',' expected`（这一批就踩了 6 处）。
- 阶段组合只是**判读线索**，不是命名的一部分：名字里不要再写 `_ask` / `_settle`，
  阶段会随实现变化，技能归属不会。

## 相关文档

- [data-context-taxonomy.md](data-context-taxonomy.md) — 语义类别（角色/素材/数量/进度/候选/快照/标记/开关）
- [data-pending-context.md](data-pending-context.md) — 前缀命名规则、存量基线与三条断言
- [arch-trigger-model.md](arch-trigger-model.md) — 五种挂法与阶段锚点
- [../log/2026-12-09-index-wiring.md](../log/2026-12-09-index-wiring.md) — P2-② 的分批实施记录
