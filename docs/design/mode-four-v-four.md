# 4v4 模式（禁选布阵）

一名玩家操控同势力 4 名武将（同势力手牌互相明牌），冷色方对阵暖色方。每方由 1 名主公与 3 名忠臣组成：主公体力上限与体力 +1，双方主公位置公开；任意一方主公阵亡即游戏结束，另一方获胜。

## 阵型

每局随机抽取阵型决定 8 个座位的势力归属（1–8 号位）。判定阵营时以座位上的势力为准：

| 阵型 id | 1–8 号位势力 | 说明 |
| --- | --- | --- |
| `warm23_cold45` | 冷-暖-暖-冷-冷-暖-暖-冷 | 暖 23 联动 |
| `warm23_cold67` | 冷-暖-暖-冷-暖-冷-冷-暖 | 暖 23 联动（冷 67） |
| `warm23` | 冷-暖-暖-冷-暖-冷-暖-冷 | 暖 23 联动 |
| `warm45` | 冷-暖-冷-暖-暖-冷-暖-冷 | 暖 45 联动 |
| `none` | 冷-暖-冷-暖-冷-暖-冷-暖 | 无联动 |

同一势力的 4 个座位中随机 1 席为主公（`SeatRole.FOUR_LORD`），主宰座位记录在 `fourDraft.lordSeats`。

## 禁选布阵

- **禁将**：共用将池翻开 24 名候选，暖方先手，`1-1-1-1-1-1`（每方禁 3 名）。
- **选将**：暖方先手，`1-2-2-2-2-2-2-2-2-1`（每方选 9 名）。
- **布阵**：暖方先手，`1-2-2-2-1`；每次由当前行动方按己方空位从低到高依次布阵（`fourNextDeploySeat`），双方可见。无联动阵型顺序为：暖 2 → 冷 1、3 → 暖 4、6 → 冷 5、7 → 暖 8。

选将与布阵可点选后点「确认」，也可再次点击同卡确认。单机模式下人类走 `autoDraft=false` 手动禁选，AI 座位由 `advanceFourAiDraft` 完成；本地对战（hotseat）双方均由玩家操作。

## 开局

- 落座后全员发 4 张起始手牌，8 号位（下标 7）额外 +1。
- 7 号位、8 号位各可置换一次起始手牌（`ResponseType.FOUR_MULLIGAN`）：把选中的手牌洗回牌堆后重新摸等量；可跳过。全部处理完后由 `runFourStartOfGame` 进入首回合。
- 牌堆采用 `tongshuai161`（沿用 4 人以上通用牌堆配置）。

## 回合与胜负

- 座位按 1→8 顺序行动，跳过已阵亡角色，不沿用 3v3 的行动单位机制。
- 主公击杀己方忠臣：弃置自己的全部手牌与装备区牌（判定区牌不属于角色所有，不弃置）。
- 主公击杀敌方忠臣：摸 `2 + X` 张，`X` 为包含刚击杀者在内敌方存活人数 − 己方存活人数（下限 0）。
- 【无中生有】在 4v4 中固定摸 2 张，不启用“己方存活人数少于对方多摸 1 张”。
- 一方主公阵亡（`FOUR_LORD`）立即结束，另一方获胜。
- 同势力手牌与身份对同阵营可见（`toClientView` 按 `g.faction === myFaction` 展开）。

## 4v4 专属武将

`four-draft.ts` 的 `FOUR_EXCLUSIVE_GENERAL_IDS` 登记仅在本模式选将池出现的武将；`getFourGeneralPool()` 在 4v4 基础池（默认乱斗池）之后追加专属武将。专属武将不进 `BRAWL_POOL_IDS`，也不会出现在其他模式的选将池。

| 武将 | 专属技能与 4v4 规则 |
| --- | --- |
| SP 董昭（`dongzhao_sp`） | `先略`①只在己方主公回合开始时记录普通锦囊牌名；②其他角色使用同名牌结算后可摸两张并逐张分配给任意角色，然后重新记录。`造王`为限定技：令一名角色加 1 点体力上限、回复 1 点体力并摸三张；对己方忠臣发动后，己方主公阵亡时由该忠臣与主公交换身份（继位为主公）；对敌方忠臣发动后，该敌方忠臣被己方主公或己方忠臣击杀时己方立即获胜。 |

造王继位与击杀获胜分别落在 `dying.ts` 的 4v4 死亡流程与 `game-state.ts checkGameOver()` 的 4v4 分支；相关状态字段为武将上的 `zaowangSuccessorFaction` / `zaowangRewardFaction` 与对局上的 `fourZaowangWinFaction`。

## 实现位置

| 文件 | 职责 |
| --- | --- |
| `shared/src/types/{state,cards,protocol,general}.ts` | `GameMode.FOUR_VS_FOUR`、`SeatRole.FOUR_LORD`、`FourDraftState`、`ResponseType.FOUR_MULLIGAN` |
| `client/src/modes/FourVFour/four-formations.ts` | 五种阵型、座位势力与主公抽签 |
| `client/src/modes/FourVFour/four-draft.ts` | 禁选布阵序列、轮次归属、AI 禁选、候选池、4v4 专属将池 |
| `client/src/modes/FourVFour/four-match.ts` | 建局、落座主公加成、发牌、置换询问入队 |
| `client/src/modes/FourVFour/four-start.ts` | 双方置换完成后启动首回合 |
| `client/src/modes/FourVFour/four-turn.ts` | 4v4 座位推进与轮次计数 |
| `client/src/engine/game-actions/{dying,respond,lethal}.ts` | 主公奖惩、置换响应、主公阵亡判负 |
| `client/src/engine/lord-role.ts` | `isLordRole`：主公/主帅视作核心位的通用 AI 判断 |
| `client/src/pages/FourDraftPage.tsx` / `.css` | 禁选布阵界面 |
| `client/checks/modes/FourVFour/_checks-four.ts` | 阵型、禁选、开局、置换、奖惩、胜负、可见性、AI 自对弈断言 |

## 验证

```bash
npm run check -- four        # 只跑 4v4 断言
npm run check                # 全量（含 checks/modes/FourVFour/_checks-four.ts）
npm run check:regression     # 引擎改动回归
```

---

## 相关文档

- 同属选将阶段：[mode-point-pick.md](mode-point-pick.md)（点将）、[mode-oddity.md](mode-oddity.md)（奇技）
- 工程结构与命令：[arch-overview.md](arch-overview.md)
