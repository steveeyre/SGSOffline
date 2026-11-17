# generals.ts 调整记录

本文件保存 generals.ts 的历史修改痕迹；代码文件本身只保留最终版。

## 2026-11-16 乱斗池扩充：陆凯 / 郤正

新增两名武将、4 个技能（乱斗池 +2，共 248；`BRAWL_POOL_IDS` 与 README / audit 清单同步）。势力：陆凯吴、郤正蜀；体力 3/3，均为男将，暂无原画，界面回退到首字占位。两将均为主动 + 锁定/被动组合，未引入新状态机，只新增少量状态位与响应处理器。

- 陆凯（`lukai`，3 血男吴）：
  - 玄注：转换技，每回合限一次（按 `turnSerial` 记 `xuanzhuTurn`），先把一张手牌或装备区的牌置于武将牌上（复用 `generalPile`，“玄注”牌在界面显示为“玄”），再按当前形态选择视为使用的牌：阳 = 杀/火杀/雷杀/桃/酒，阴 = 无中生有/决斗/过河拆桥/顺手牵羊/火攻/借刀杀人（排除【无懈可击】、群体锦囊与铁索连环，符合“仅指定唯一目标”）。视为使用的牌走 `dispatchCardUse` / `executeVirtualTrick` 的完整结算（距离、防具、闪、无懈都不特殊处理）；结算结束后由 autoExecute 收尾：置入的牌不是装备牌则弃一张牌，是装备牌则移去所有“玄注”并摸等量的牌。另可在响应窗口发动：需要出【闪】（杀 / 万箭齐发）、出【杀】（决斗 / 南蛮入侵）或濒死求【桃】时，阳形态可以置一张牌视为使用对应的基本牌（`applyXuanzhuResponse`，与活墨共用同一套响应分支），阴形态没有响应时机；这使玄注在他人的回合里同样可用，并按 `turnSerial` 计入“每回合限一次”。界面激活时已经选好的牌直接结算，不再二次询问；形态在选定牌名后翻转（[game-actions.ts:31092](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31092)）。
  - 謇谔：锁定技。①陆凯对其他角色使用的牌在 `dispatchCardUse` 成功派发后，给每个目标写 `jianEBlockNegateThisTurn` 与本张牌 id；出【闪】/【无懈可击】的入口（`handleDodgeResponse`、`AOE_DODGE`、`handleNegateRespondImpl`）统一拒绝，正在结算的这张牌本身按 id 豁免（[game-actions.ts:24221](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L24221)）。②陆凯成功出【闪】或【无懈可击】后置 `jianEImmuneThisTurn`：杀的目标校验、锦囊目标校验、群体锦囊的 `aoeExclude`、虚拟杀候选表都会跳过它。两个标记都按“本回合”在 `runTurnStart` 对全体清零；群体锦囊的目标由 `handleTrickCard` 展开，謇谔①与耽意在那一层对展开后的名单补记一次。
- 郤正（`xizheng`，3 血男蜀）：
  - 耽意：`dispatchCardUse` 成功后把本张牌的目标集与 `danyiLastTargets` 求交，交集数 X>0 时询问是否摸 X 张；目标为空或使用失败都不记入“上一张牌”（[game-actions.ts:31333](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31333)）。
  - 文灿：出牌阶段限一次，先选至多两名体力值互不相同的其他角色（校验交给响应处理器，非法选择不会吃掉询问），再按座次逐个询问：弃两张花色不同的牌（校验花色），或令郤正本回合对其使用牌无距离与次数限制。豁免与新写的 `wenkanNoLimit` 并进“立牧”同一套判断，覆盖【杀】的次数/距离、【顺手牵羊】与【兵粮寸断】的距离限制；界面已选好的角色直接开始逐个询问（[game-actions.ts:31357](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31357)）。
- 界面：玄注加入主动技面板（选 1 张手牌 → 选视为使用的牌 → 【杀】或锦囊再选目标），文灿允许一次点选两名角色；武将牌上的“玄注”并入通用牌堆徽标，标签为“玄”（[GamePage.tsx:449](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L449)、[GamePage.tsx:715](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L715)）。
- AI：耽意自动确认；玄注在手里有 2 张以上牌且有敌人时发动，弃牌挑保留价值最低的一张，牌名按“杀 > 决斗/顺手/过拆/火攻 > 无中/借刀 > 桃/酒”的优先级选择；文灿选两名体力值不同的敌人，被点名时手牌富余（手牌数 ≥ 体力 + 2）就弃牌、否则放行；没有【闪】时改用手牌最没用的那张发动玄注阳形态换【闪】；謇谔①生效的目标不再尝试出闪/无懈，謇谔②的角色不再进入 AI 的杀与锦囊目标候选（[local-ai.ts:6144](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L6144)、[local-ai.ts:784](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L784)）。
- 验证：`_checks.ts` 新增 41 项检查（玄注阳/阴形态、装备牌收尾摸牌、每回合限一次；耽意相同目标摸牌；文灿多选校验、弃牌与放行两条分支；謇谔①②的正反例；玄注响应窗口的【闪】/【桃】/决斗【杀】与“阴形态不能再响应”；另加三段 AI 自动应答冒烟）。`npx tsc -b`、`npm run check`、`check:regression`、`check:selfplay:fast` 均通过。界面改动未逐项做浏览器交互验证。

## 2026-11-16 乱斗池扩充：秦朗 / 谋蒋干 / 蒋干 / 赵俨-竞 / 赵俨 / 彭羕

新增六名武将、12 个技能（乱斗池 +6，共 246；`BRAWL_POOL_IDS` 与 README 同步；原画 `qinlang.png` / `jianggan_mou.png` / `jianggan.jpg` / `zhaoyan_jing.png` / `zhaoyan.png` / `pengyang.png` 已登记到 `generalImages.ts`）。势力：秦朗魏、谋蒋干魏、蒋干魏、赵俨-竞魏、赵俨魏、彭羕蜀；体力 3/3/3/3/4/3。六将各自使用独立基础 id（`zhaoyan_jing` 与 `zhaoyan` 不共用实现）；拼点统一走引擎现有拼点流程，不引入“迸点”别名。

- 秦朗（`qinlang`，3 血男魏）：
  - 贤膺：准备阶段或受伤后摸两张并弃任意张，本轮已用过的弃牌张数不能重复；弃牌牌名均相同时记入 `xianyingEndCards`，回合结束时依次询问是否视为使用（[game-actions.ts:39107](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39107)、[game-actions.ts:39121](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39121)、[game-actions.ts:39339](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39339)）。
- 谋蒋干（`jianggan_mou`，3 血男魏）：
  - 明访：①回合开始令一名其他角色展示一张手牌，该牌仍在其手牌中时其受到的伤害 +1（伤害入口统一检查 `mingfangCardIds`）；②出牌阶段开始拼点，赢则造成 1 点伤害并标记本回合结束阶段可再次拼点，没赢摸一张并与对方横置（[game-actions.ts:25188](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25188)、[game-actions.ts:25209](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25209)、[game-actions.ts:4346](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4346)）。
  - 急辩：拼点参与者可摸至多三张，令本次拼点牌点数减摸牌数；双方分别记录 `jibianReduceInitiator` / `jibianReduceOpponent`（[game-actions.ts:25346](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25346)）。
- 蒋干（`jianggan`，3 血男魏）：
  - 伪诚：交给其他角色手牌后，或手牌被其他角色获得后，若手牌数小于体力值可摸一张；两条路径均从 `askSkill` 询问（[game-actions.ts:2615](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2615)）。
  - 盗书：出牌阶段限一次，选择一种花色后获得其他角色一张手牌；花色相同造成 1 点伤害并清除本阶段限制，不同则交给其一张其他花色的手牌（无其他花色时展示所有手牌）（[game-actions.ts:38502](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38502)）。
- 赵俨-竞（`zhaoyan_jing`，3 血男魏）：
  - 抚宁：使用一张牌时可摸两张并弃 X 张（X 为本回合发动次数），弃牌数按当前次数强制校验（[game-actions.ts:38624](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38624)）。
  - 秉纪：出牌阶段每种花色限一次，手牌花色全同时展示并视为对一名其他角色使用【桃】或无次数限制的【杀】；按花色记录 `bingjiSuits`（[game-actions.ts:38691](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38691)）。
- 赵俨（`zhaoyan`，4 血男魏）：
  - 同协：出牌阶段开始时令自己与至多两名其他角色获得“协”，手牌唯一最少者摸一张；①“协”角色仅指定唯一目标的【杀】结算后，其他“协”角色可依次跟进无距离【杀】；②“协”角色受到伤害时，本回合未失去过体力的一名其他“协”角色可失去 1 点体力防止之（[game-actions.ts:38817](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38817)、[game-actions.ts:38898](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38898)、[game-actions.ts:39015](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39015)）。
- 彭羕（`pengyang`，3 血男蜀）：
  - 嚣翻：出牌阶段主动发动，或按需使用牌时观看牌堆底的 X+1 张牌（X 为本回合使用过牌的类别数）并使用其中一张；此牌结算结束后依次弃置判定区 / 装备区 / 手牌前 X 项。响应侧同样可用：杀/万箭取【闪】，决斗/南蛮/借刀/乱武/挑衅取【杀】，濒死取【桃】（自己濒死时含【酒】）；选中牌会临时入手并交回原响应流程结算，失败放回牌堆底（[game-actions.ts:39649](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39649)、[game-actions.ts:39736](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39736)）。无懈可击因侻失①锁定禁用；判定改判属于“打出牌”而非“使用牌”，未接入。修复牌堆底方向：查看由 `state.deck.slice(0)` 改为 `slice(-viewCount)`，失败恢复由 `unshift` 改为 `push`，与寸目、置底约定一致（[game-actions.ts:39868](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39868)）。
  - 侻失：锁定技。①无懈窗口与 `canPlayAsNegate` 拒绝彭羕使用【无懈可击】；②字母点数牌无效并摸一张，随后 `tuishiBuff` 使下一张无距离与次数限制；③同回合第三次伤害牌未造成伤害后本回合禁用嚣翻（[game-actions.ts:574](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L574)、[game-actions.ts:39526](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39526)）。
  - 寸目：摸牌统一改为从牌堆底，与许攸共用 `drawForGeneral` 分支（[game-actions.ts:3143](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3143)）。
- 界面：秉纪 / 盗书 / 嚣翻加入主动技面板（[GamePage.tsx:529](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L529)）；嚣翻按钮同时接入【闪】/【杀】/【桃】/借刀四个响应面板，失效回合隐藏（[GamePage.tsx:3087](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3087)、[GamePage.tsx:3981](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3981)、[GamePage.tsx:4679](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L4679)、[GamePage.tsx:4764](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L4764)）；无懈窗口过滤持有侻失的角色（[GamePage.tsx:2357](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L2357)）；同协在出牌阶段开始自动询问，无需按钮。
- AI：贤膺 / 伪诚 / 同协（含伤害防止）自动确认；抚宁前两次发动；急辩按手牌最大点数选择摸 1/2/3；明访选展示者与拼点对象；盗书按已亮出手牌的花色分布选花色；同协跟进【杀】不指向队友；秉纪优先杀敌、无敌人则治疗受伤队友；嚣翻 X≤1 时从牌堆底挑价值最高的可用牌，响应侧在无手牌【闪】/【杀】或自己濒死时自动改走嚣翻并在候选中选保留价值最低的一张（[local-ai.ts:325](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L325)、[local-ai.ts:1287](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1287)、[local-ai.ts:1395](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1395)、[local-ai.ts:1438](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1438)、[local-ai.ts:4211](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L4211)、[local-ai.ts:8353](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L8353)）。出牌阶段候选新增盗书、秉纪、嚣翻（[local-ai.ts:1492](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1492)、[local-ai.ts:3911](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L3911)、[local-ai.ts:8258](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L8258)、[local-ai.ts:7306](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L7306)）。
- 验证：`_checks.ts` 本次未改动（沿用外部编辑版本），改用临时冒烟脚本覆盖侻失①/② + 寸目、嚣翻主动使用（含牌堆底修复）、嚣翻响应（杀→闪、南蛮→杀、濒死→桃、借刀→杀、挑衅→杀、AI 自动响应）、盗书、秉纪，验证后删除；`npx tsc --noEmit`、`npm run check`、`check:regression`、`check:selfplay:fast`（20 局 0 失败 0 拒绝）均通过。界面改动未逐项做浏览器交互验证。

## 2026-11-16 乱斗池扩充：周处 / 羊祜 / 界曹植 / 势田丰 / 杜预

新增五名武将（乱斗池 +5，共 246；README 已同步）。势力：周处吴、羊祜魏、界曹植魏、势田丰群、杜预魏；用户文本中的“☆卫成”按确认实现为【卫戍】。五名武将原画均已登记到 `generalImages.ts`。

- 周处（`zhouchu`，4 血男吴）：
  - 善断：锁定技。①回合外受伤后，可选数值中最小的一个 +1（至多 9）；②摸牌/出牌/弃牌阶段开始时，从本回合未选择过的数值中强制分配，出牌阶段依次分配攻击范围基数与【杀】次数上限。每次进入本回合首个阶段时快照上一轮数值并重置可选池；阶段询问带 `mandatory`，缺省时取第一个数值继续，避免阶段停住（[game-actions.ts:31257](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31257)、[game-actions.ts:31307](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31307)）。
  - 义烈：每种基本牌每轮限一次，将两张同色手牌当所需基本牌使用/打出。主动使用先选牌名再走虚拟【杀】/回复/酒；响应时按当前所需基本牌注入一张虚拟牌并交回原有响应流程（[game-actions.ts:31364](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31364)、[game-actions.ts:31463](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31463)）。
- 羊祜（`yanghu`，3 血男魏）：
  - 怀远：开局以初始手牌 id 记录“绥”（[local-match.ts:203](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-match.ts#L203)），用牌区差集检测失去并令一名角色三选一；死亡时可把累计的手牌上限/攻击范围加值交给一名其他角色（[game-actions.ts:31527](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31527)、[game-actions.ts:31542](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31542)）。
  - 崇信：出牌阶段限一次，令一名有手牌的其他角色与自己各重铸一张牌；重铸统一走 `recastYanghuCard`（[game-actions.ts:31572](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31572)）。
  - 德彰：准备阶段若没有“绥”则减 1 点体力上限并获得【卫戍】（[turn-manager.ts:844](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L844)）。
  - 卫戍：锁定技。①自己摸牌阶段外、非因此技能摸牌后，令一名角色摸一张；②自己弃牌阶段外弃牌后，弃置一名其他角色一张牌。①会标记自身摸出的牌，避免递归（[game-actions.ts:31613](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31613)、[game-actions.ts:31642](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31642)）。
- 界曹植（`caozhi_jie`，3 血男魏）：
  - 落英：其他角色的牌因判定或弃置进入弃牌堆后可获得；同一批牌在询问中不重复入队，改判替换牌会撤回对应询问（[game-actions.ts:31676](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31676)）。
  - 酒诗：①濒死需【酒】时正面朝上可翻面视为使用【酒】；②背面朝上受到伤害且受伤时也背面朝上，可翻面；③成章后任意翻面均从牌堆随机获得一张锦囊牌（由 `flipGeneral` 统一触发）。成章前②翻面仍按旧文本摸锦囊，成章后不再重复（[game-actions.ts:31719](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31719)、[game-actions.ts:31746](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31746)、[game-actions.ts:25039](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25039)）。
  - 成章：准备阶段造成与受到的伤害值之和≥7，回复 1 点体力、摸一张并修改【酒诗】（[turn-manager.ts:855](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L855)）。
- 势田丰（`tianfeng_shi`，3 血男群）：
  - 刚鲠：出牌阶段限一次，将至少两张手牌交给一名其他角色；回合结束时比较其手牌数，为全场最多则自己摸一张，否则弃置其区域里一张牌（[game-actions.ts:31765](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31765)、[turn-manager.ts:4072](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L4072)）。
  - 死谏：每回合限两次，失去最后一张手牌后或进入濒死时可选项 1/2；濒死外可背水同时执行两项并失去 X 点体力（X 含本次）（[game-actions.ts:31799](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31799)、[game-actions.ts:12633](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L12633)）。
- 杜预（`duyu`，4 血男魏）：
  - 三陈：出牌阶段限一次，令一名角色摸三弃三；类别均不同则其摸一张、本阶段次数上限 +1 且本阶段不能再选择该角色（[game-actions.ts:31874](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31874)、[game-actions.ts:20120](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L20120)）。
  - 昭讨：准备阶段累计发动三陈≥3 次，减 1 点体力上限并获得【破竹】（[turn-manager.ts:866](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L866)）。
  - 破竹：出牌阶段弃一张手牌并展示目标一张手牌，花色不同造成 1 点伤害；未造成伤害则本回合失效（[game-actions.ts:31913](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31913)）。
- AI：善断/怀远/死谏补充选项决策；义烈支持主动与响应两条路径（同色低价值牌配对）；崇信、刚鲠、三陈、破竹接入出牌阶段评估；卫戍锁定目标缺失时兜底 `candidates[0]`，死谏不主动背水（[local-ai.ts:823](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L823)、[local-ai.ts:7073](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L7073)、[local-ai.ts:8494](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L8494)、[local-ai.ts:3777](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L3777)）。
- 界面：义烈/崇信/刚鲠/三陈/破竹加入主动技面板与选牌上限；义烈的【杀】选项在校验合法目标后才可点；【闪】/【杀】/濒死响应面板新增义烈按钮（[GamePage.tsx:507](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L507)、[GamePage.tsx:1154](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L1154)、[GamePage.tsx:3074](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3074)、[GamePage.tsx:4650](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L4650)）。
- 断言：`_checks.ts` 新增 [周处：善断 / 义烈]、[羊祜：怀远 / 崇信 / 德彰 / 卫戍]、[界曹植：落英 / 酒诗 / 成章]、[势田丰：刚鲠 / 死谏]、[杜预：三陈 / 昭讨 / 破竹] 五组共 57 条；`npm run check`、`check:regression`、`check:selfplay:fast`（20 局 0 失败 0 拒绝）与 `npm run build` 均通过；`audit:inventory` 中五名武将 zeroImpl 0、声明冲突 0。界面改动未逐项做浏览器交互验证。

## 2026-11-16 乱斗池扩充：星董卓 / 谋戏志才 / 周不疑

新增三名武将（乱斗池 +3，共 240；README 的 240 将同步）。定位：星董卓 `tank`、谋戏志才 `support`、周不疑 `control`；三名武将原画已登记到 `generalImages.ts`。

- 星董卓（`dongzhuo_xing`，5/3 男群）：
  - 雄进：每轮各限一次。①自己出牌阶段开始时摸 X 张牌（X 为已损失体力值，1–3），本回合弃牌阶段开始时弃置所有非基本牌；②其他角色出牌阶段开始时可令其摸 X 张牌，其本回合弃牌阶段开始时弃置所有基本牌（[game-actions.ts:36574](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36574)、[turn-manager.ts:1665](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1665)）。
  - 镇边：锁定技，手牌上限等于体力上限；不因使用进入弃牌堆的牌记录花色，四种花色齐备且体力上限小于 8 时清除记录并加 1 点体力上限（[game-state.ts:665](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L665)、[game-actions.ts:36547](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36547)）。
  - 暴袭：每轮各限一次。①一次性至少两张基本牌进入弃牌堆后，可减 1 点体力上限，将一张手牌当【决斗】使用；②至少两张非基本牌进入弃牌堆后，减 1 点体力上限，将一张手牌当无次数限制的【杀】使用（[game-actions.ts:36660](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36660)）。
- 谋戏志才（`xizhicai_mou`，3 血男魏）：
  - 薪传：自己使用的锦囊牌进入弃牌堆后，可令一名角色依次摸 X 张并依次弃置 X 张（X 为本回合弃牌堆缺失的花色数）；其手牌数变为等于体力值时，由下家继续剩余流程（[game-actions.ts:36762](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36762)）。
  - 金烬：出牌阶段，可移出本回合弃牌堆中任意张不同花色的牌并失去本技能，视为使用一张普通锦囊；下次受到伤害的回合结束时，令一名角色获得移出的牌与本技能。失去/获得走 `lostSkills` / `acquiredSkills`，主动技面板同步过滤（[game-actions.ts:37102](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L37102)、[GamePage.tsx:3622](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3622)）。
- 周不疑（`zhoubuyi`，3 血男魏）：
  - 十计：一名角色的结束阶段若其本回合未造成伤害，可声明一种普通锦囊牌名（无目标与默认目标为自己的牌除外，每种牌名每轮限一次），然后其将一张牌当该牌使用且不能指定自己（[game-actions.ts:37217](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L37217)）。
  - 四论：准备阶段或受到伤害后，摸四张牌，然后依次四次将一张牌置于场上、牌堆顶或牌堆底；装备区牌数因此变化的角色复原武将牌（[game-actions.ts:37317](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L37317)、[turn-manager.ts:1162](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1162)）。
- AI：四论默认确认并优先置于场上（否则沉底）；十计优先声明伤害类锦囊；金烬归还优先自己，虚拟锦囊按牌名区分敌人/队友；四论装备给己方、延时锦囊给敌人（[local-ai.ts:2456](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L2456)）。
- 断言：`_checks.ts` 新增定义/定位、雄进①②、镇边（手牌上限/集齐花色）、暴袭、薪传、金烬（移出/归还）、十计（声明/每轮限一次）、四论（摸四/放置）共 36 条；`_legal-check.ts` 补 21 个响应路由与金烬主动技探针。

## 2026-11-16 乱斗池扩充：张翼-竞 / 闪张辽 / 闪张郃 / 成济 / 杨艳 / 钟琰

新增六名武将、12 个技能，均已收录进洛书池（`BRAWL_POOL_IDS` 与 README 当前均为 232 条）。原画 `zhangyi-jing.png` / `zhangliao_shan.png` / `zhanghe_shan.png` / `chengji.jpg` / `yangyan.png` / `zhongyan.png` 已登记到 `generalImages.ts`；杨艳、钟琰原属晋，按项目现有势力登记为魏。

- 张翼-竞（`zhangyi_jing`，4 血男蜀）：
  - 殿军：回合结束时自伤 1 点并执行额外出牌阶段（[turn-manager.ts:3967](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3967)）。自伤的可选响应（如亢锐）会打断收尾，先用 `dianjunPending` 记下，队列清空后由 `continueEndPhase` 补上额外出牌阶段。
  - 亢锐：角色于自己回合首次受伤后询问，摸一张并令其回复 1 点或下次伤害 +1；任一选项都会挂 `kangruiWatch`，其本回合造成伤害时手牌上限为 0，加伤选项同时把该次伤害 +1（[game-actions.ts:2180](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2180)、[game-actions.ts:4296](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4296)）。
- 闪张辽（`shanzhangliao`，4 血男群）：
  - 开局强制二选一：群（整兵）或魏（突围），写入 `kingdomOverride`（`shanzhangliao_kingdom`）。
  - 整兵：出牌阶段限三次重铸一张牌；【杀】手牌上限 +1、【闪】摸一张、【桃】/【酒】记 `zhengbinExtraPhase`，三个选项齐备后变更为魏（[game-actions.ts:30478](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30478)）。
  - 突围：魏势力技，出牌阶段开始时可获得攻击范围内任意名有牌角色各一张牌（多选目标），回合结束时其中未受伤的角色各获得其一张手牌（[turn-manager.ts:3985](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3985)）。
- 闪张郃（`shanzhanghe`，4 血男群）：
  - 穷途：每回合限一次，在无懈窗口视为使用【无懈可击】并摸一张；生效则把被响应牌置于武将牌上，被反制则势力变更为魏并取回武将牌上的所有牌。
  - 先著：魏势力技，出牌阶段每个类型限一次，弃一张非伤害牌视为使用无次数限制的【杀】；造成伤害后可再使用本次弃置的牌。
- 成济（`chengji`，4 血男魏）：
  - 透髓：任意张手牌置于牌堆底，视为使用需等量张【闪】抵消的【杀】（`requiredDodges`）。
  - 畜鸣：锁定技，非实体牌造成的伤害 +1；实体牌伤害则于当前回合结束时令来源将该牌当【借刀杀人】或【过河拆桥】对成济使用。
- 杨艳（`yangyan`，3 血女魏）：
  - 选备：出牌阶段限一次，令一名其他角色将其区域内一张牌当无距离限制的【杀】对杨艳使用；未造成伤害摸一张，否则摸两张。
  - 娴婉：未横置时以横置武将牌代替【闪】，横置时以重置代替【杀】。
- 钟琰（`zhongyan`，3 血女魏）：
  - 博览：出牌阶段开始时询问当前回合角色；同意后非钟琰一方失去 1 点体力，钟琰从技能池随机三选一授予其本阶段使用（`acquiredSkills` + `bolanGranted`，阶段结束时收回）。
  - 仪法：锁定技，其他角色使用【杀】（两处指定目标流程）或黑色普通锦囊指定钟琰为目标后，其本回合手牌上限 -1（[game-actions.ts:6961](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6961)、[game-actions.ts:8106](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L8106)）。
- AI：新增整兵、突围、透髓、先著、选备、博览、亢锐、畜鸣、娴婉与先著复用的决策分支；突围只拿敌人，仪法/殿军等锁定效果无额外询问。
- 界面：透髓解除手牌选择上限；娴婉在【闪】/【杀】响应面板给出按钮；选备的选牌面板改用专属标题；势力技在不符条件时显示禁用原因。
- 断言：`_checks.ts` 新增 [张翼-竞：殿军]、[张翼-竞：亢锐]、[闪张辽：势力选择 / 整兵]、[闪张辽：突围] 四组，覆盖殿军被打断后的续接、亢锐回复/加伤两条路径的手牌上限归零、整兵三选项与势力变更、突围多选与回合结束返牌；`npx tsc -b` 0 错误，全量引擎检查通过；`audit:inventory` 零实现技能 0、重复定义冲突 0。界面改动未能在内嵌浏览器中交互验证（操作超时），已通过类型检查与生产构建。

## 2026-11-16 乱斗池扩充：陈珪 / 谋沮授 / 承许攸；武将起始体力/护甲通用化

新增三名武将（乱斗池 +3，共 232；README 同步）。定位：陈珪 `card`、谋沮授 `support`、承许攸 `burst`；原画 `chengui.png` / `jushou_mou.png` / `xuyou_mou.jpeg` 登记到 `generalImages.ts`。

- 起始体力/护甲通用化：`GeneralDefinition` 新增可选 `startingHp` / `startingArmor`，建局统一走 `createGeneralInstance` 应用；`local-match`、斗地主、欢乐成双原先各自的“开局失血/加护甲”钩子删除。
- 界孙坚（`sunjian_jie`）：5/4，移除【英魂】“游戏开始时，你失去1点体力”。
- 界沮授（`jushou_jie`）：3/2 且开局 3 护甲，移除【矢北】“游戏开始时，你失去1点体力，获得3点护甲”。
- 神甘宁（`ganning_shen`）：6/3，移除【魄袭】“游戏开始时，你失去3点体力”（后续 2026-11-12 条目记录的是当时实现）。
- 陈珪（`chengui`，3 血男群）：营图、从势。
  - 营图：距离 1 的其他角色于摸牌阶段外获得牌后，每回合限一次，获得其一张牌，再交给自己的上家/下家一张牌；若交出的是装备牌，接收者使用之。
  - 从势：锁定技，一名角色使用装备牌结算结束后，若其装备区牌数为全场最多（含并列），陈珪摸一张牌。
- 谋沮授（`jushou_mou`，3 血男群）：佐军、暮往。
  - 佐军：出牌阶段限一次，令一名角色摸三张牌，然后其选择：1. 这些牌直到其下个回合结束不能使用且不计入手牌上限；2. 失去 1 点体力，摸一张牌并使用此次摸到的四张牌（无次数限制），然后弃置未使用的牌。
  - 暮往：锁定技，基本牌/普通锦囊每回合首次进入弃牌堆后，随机收回其中一张；本回合下一次失去此牌后弃置一张牌。
- 承许攸（`xuyou_cheng`，3 血男魏）：离叛、轻袭、烬灭。
  - 离叛：回合结束时，可变更势力，摸 X 张牌并执行一个额外的出牌阶段（X 为变更后同势力其他角色数）；该阶段结束时，所有同势力角色依次可将一张牌当【决斗】对其使用。
  - 轻袭：群势力技，出牌阶段对每名角色限一次，弃手牌至与一名手牌数小于你的角色相同，视为对其使用无次数距离限制的刺【杀】。
  - 烬灭：魏势力技，出牌阶段限一次，视为对一名手牌数大于你的角色使用无次数距离限制的火【杀】；此牌造成伤害后，将其手牌弃至与你相同。
- 刺【杀】（新增通用牌标记）：被【闪】抵消后，目标须弃一张手牌，否则仍受伤害；轻袭以虚拟牌实现，另 `stab` 标记供后续技能复用。
- 断言：`_checks.ts` 新增起始体力/护甲、三名武将定义与乱斗池、从势、佐军（标记/手牌上限/限一次）、离叛（变更势力摸牌/额外阶段/反噬）共 13 条；`_legal-check.ts` 补三名主动技与 9 个响应路由；`npx tsc --noEmit` 0 错误，`npm run check` 全部通过。

## 2026-11-15 AI 李肃【巧言】免伤、行动单元选择面板裁切

本批来自作者按随机种子 `3727365513`（`mmwhwhvgs-1pn6dmx.a25` / `.a56`）反馈，未改动任何技能实现与文本。

- AI 李肃：【巧言】在回合外且武将牌上无“珠”时受伤会被锁定技防止，此时放弃响应比交牌划算。新增 `qiaoyanWillPrevent`（[local-ai.ts:82](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L82)），在【杀】/【闪】响应分支（南蛮、万箭、决斗、借刀等）直接选择放弃并留下手牌，回合内可用于【献珠】的虚拟【杀】（[local-ai.ts:1169](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1169)、[local-ai.ts:1291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1291)）。有“珠”时仍照常出【杀】，避免把珠交给来源。
- 行动单元选择面板无按钮：`.game-center.ask-overlay` 因 `transform` 成为包含块，其内部 `position: fixed/absolute` 的 `.action-unit-choice` 不贡献高度，浮层高度为 0 且 `overflow-y: auto` 把按钮裁掉，只剩行动栏的引导文字；窄屏下百分比 `max-height` 还会归零。现让面板在浮层内回到文档流（`position: static`）参与布局（[GamePage.css:2433](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.css#L2433)）。
- 断言：新增 2 条 AI 断言——回合外无珠时南蛮不交【杀】（受伤被防止、获得 1 珠）、有珠时交【杀】抵挡（[_checks.ts:1357](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L1357)）。`npx tsc -b` 0 错误，`npm run check --workspace=client` 全部通过；面板结构在浏览器中确认可点击并正常推进回合（内嵌浏览器视口为 0×0，仅做了 DOM 结构验证）。

## 2026-11-15 崔琰【雅俊】改版、谋溃弃牌自选、斗地主座次、补牌/过牌

- 雅俊（`cuiyan_yajun`）：文本统一为“①摸牌阶段，你多摸一张牌；②出牌阶段开始时，你可以与一名其他角色拼点，若你赢，你可以将其中一张拼点牌置于牌堆顶；若你没赢，你本回合的手牌上限-1。”
  - 实现口径：出牌阶段开始时的询问只看手牌与可拼点目标，不再要求“本回合获得过牌”（[turn-manager.ts:1754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1754)）；拼点可从全部手牌中选择，删除原先“只能用本回合获得的牌”的校验（[game-actions.ts:30314](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30314)）。AI 在手里至少 2 张时同意拼点。①的摸牌阶段多摸一张不变。
- 谋溃弃牌改为玩家自选：
  - 经典伏完：两项都选且【杀】被【闪】抵消时，目标弃置伏完一张牌，原先按价值自动弃；现改为 `TRICK_TARGET_CARD_PICK` 询问，由目标选择手牌/装备区（[game-actions.ts:23754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23754)）。
  - 伏完-竞：此牌未造成伤害时的自罚弃牌（摸一 / 都选模式）改为 `SKILL_PICK_CARD`，候选为全部手牌与装备，由伏完自己选择（[game-actions.ts:14458](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14458)）。
- 斗地主座次：地主在下方时，对手行改为从右到左显示 [二号位农民, 一号位农民]，使首先行动的一号位农民位于右上方（[GamePage.tsx:962](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L962)）。
- 赛后统计把原“补牌”拆为“补牌 / 过牌”：
  - 补牌：交给队友的牌（同阵营手牌/装备转移），或当前回合的队友技能令其从牌堆获得的牌（[shared/src/index.ts:1305](file:///C:/Users/ASUS/MyProjects/SGSOffline/shared/src/index.ts#L1305)）。
  - 过牌：自身因技能从牌堆获得的牌。摸牌阶段保底 2 张（`base`）与无中生有/五谷丰登等牌本身效果获得的牌（`cause: 'card'`）不计入（[turn-manager.ts:1233](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1233)、[game-actions.ts:418](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L418)）。
  - 实现口径：`drawCards` 记录牌 id，手牌归属差集在 `noteGainedHandCards` 统一结算（[game-actions.ts:2426](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2426)）；旧存档的 `draws` 字段迁移为 0。
- 断言：`_checks.ts` 更新谋溃-竞延时锦囊自罚选牌，新增经典谋溃被抵消后由目标选牌、以及补牌/过牌 6 项；`npx tsc -b` 0 错误，`npm run check --workspace=client` 全部通过。

## 2026-11-15 文聘-竞镇卫 id 分离、缓释日志与同名技能文本统一

- 文聘-竞（`wenpin_jing`）：镇卫技能 id 由 `wenpin_zhenwei_jing` 改为 `wenpin_jing_zhenwei`，并登记到 `SEPARATE_BASE_SKILL_IDS`，不参与 `_jie/_jing_` 归一。原 id 与普通文聘的转移镇卫 `wenpin_zhenwei` 只差结尾形态段，距离管线又按基 id 查询，导致光环挂在普通文聘身上、竞版反而没有。改名并独立基 id 后：普通文聘保留转移/无效，竞版只提供距离光环。
- 缓释（`zhugejin_huanshi` / `zhugejin_jing_huanshi`）：`judgeInterveneSkillName` 补 `缓释` 分支，判定日志不再写成“鬼道”；机制不变。
- 无双（`lvbu_wushuang`）：吕布、界吕布同机制，界吕布文本改为与吕布一致；不拆 id，实现不变。
- 奇袭（`ganning_qixi`）：甘宁、界甘宁、甘宁-竞同机制，甘宁-竞文本改为与甘宁一致；不拆 id，实现不变。
- 龙胆（`zhaoyun_longdan`）：赵云-竞、SP 赵云同机制，SP 赵云文本改为与赵云-竞一致；不拆 id，实现不变。
- 检查：`_checks.ts` 新增 6 条同名变体定义一致性断言；`npm run audit:inventory` 的同 id 重复定义冲突由 3 组降为 0。

## 2026-11-14 乱斗池扩充：神孙权

新增神孙权（乱斗池 +1，共 223；`BRAWL_POOL_IDS` 与 README 的池规模同步校正为实际条目数）。定位表登记 `sunquan_shen: 'card'`；原画（png）登记到 `generalImages.ts`。☆圣质 / ☆权道 / ☆持纲不是原生技能，定义放在 `GRANTED_SKILL_DEFS`，不进入选将技能栏。

- 神孙权（`sunquan_shen`，4 血男吴）：驭衡、帝力。
  - 驭衡（锁定，回合开始时）：你弃置任意张花色不同的牌，从技能池中随机抽取并获得等量个技能，然后本回合结束时，你失去这些技能，摸失去的技能数张牌。
  - 实现口径：`turn-manager.runTurnStart` 在准备阶段技能区压 `SKILL_PICK_CARD`（`sunquan_shen_yuheng`，`mode: 'discard'`，候选为全部手牌、`count` 为手牌数，放弃即弃 0 张）。处理器 `pickSunquanShenYuheng` 按选择顺序去重花色（同花色只有第一张有效），逐张 `removeCardFromHandOrEquip` 后从 `YUHENG_SKILL_POOL`（15 个，按需求给出顺序）随机抽取等量技能，排除当前实际拥有的技能；获得的 id 同时写入 `acquiredSkills` 与 `yuhengSkills`。`advanceAfterTurn` 末尾由 `expireYuheng` 移除仍在 `acquiredSkills` 里的 `yuhengSkills` 并按实际移除数摸牌——已被帝力提前失去的临时技能不重复计数。
  - 简化说明：随机抽取不询问、不受「技能栏上限」限制；驭衡询问排在准备阶段其它技能之后、`runTurnStart` 返回之前。
  - 帝力（觉醒，回合开始时）：当你的技能数大于体力上限时，你减 1 点体力上限，失去任意个其他技能并获得技能「圣质」「权道」「持纲」中的前等量个。
  - 实现口径：驭衡结算后（以及任何时刻可由 `maybeSunquanShenDianli` 判定）若 `技能数 > maxHp` 且未觉醒，压 `SKILL_ACTIVATE_CONFIRM`（`sunquan_shen_dianli`），`options` 为 `dianli_1..dianli_k`（k = min(3, 可失去技能数)）与 `dianli_0`；`dianliLoseCandidates` 记录候选。确认处理器 `confirmSunquanShenDianli` 先减 `maxHp`（下限 1）并夹紧当前体力，再按「驭衡临时技能 → 其他已获得技能 → 原生技能」的顺序自动选择要失去的技能：原生技能写入 `lostSkills`，已获得技能直接从 `acquiredSkills` 移除（不写入 `lostSkills`，避免影响后续驭衡再次获得），最后按失去数取「圣质/权道/持纲」前缀。
  - 简化说明：「失去任意个其他技能」具体失去哪些由引擎按上述优先级自动决定，玩家只选失去的个数；觉醒只发生一次。
  - ☆圣质（锁定，使用牌时）：当你发动非锁定技后，你本回合使用的下一张牌无距离和次数限制。
  - 实现口径：`handleUseSkill` 成功结算非锁定技后置 `shengzhiNext`；`handleUseCardImpl` 入口处消费该标记，给牌打上 `noRange` / `noAttackLimit`，杀的次数检查与顺手牵羊等距离检查均识别；回合结束时由 `advanceAfterTurn` 清空未使用的标记。
  - ☆权道（锁定，使用牌时）：当你使用【杀】或普通锦囊牌时，你将手牌中两者数量弃至相同并摸一张牌。
  - 实现口径：`triggerUseCardResolvedHooks` 中在牌结算后调用 `maybeQuandao`：统计当前手牌中的杀（`isSlashLikeCard`）与普通锦囊（`TRICK` 且非延时），从数量较多的一侧按保留价值（桃 > 闪 > 无中/拆/顺 > 杀 > 酒 > 装备 > 其他）弃置差额张，再摸一张。
  - ☆持纲（转换技，锁定，判定阶段开始前）：阳：将此阶段改为摸牌阶段；阴：将此阶段改为出牌阶段。
  - 实现口径：抽出 `maybeChigang`，同时挂在 `startJudgePhase` 与 `continueFromPrepPhase → continueTurnFromJudge` 两条入口（驭衡等准备阶段技能结算后不会经过 `startJudgePhase`，必须两处都接）。阳走 `finishJudgePhaseAndContinue` 直接进入摸牌阶段（判定区牌不再判），阴直接 `beginActionPhase`（跳过摸牌）；每次触发后翻转 `chigangYang`。
  - 简化说明：按技能字面执行，被跳过的阶段内延时锦囊留在判定区，不额外结算。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `yuhengSkills?: string[]`（本回合临时技能）、`chigangYang?: boolean`（持纲当前为阳/阴）、`shengzhiNext?: boolean`（圣质下一张牌加成），均可选、带中文注释。
- 界面：`GamePage` 的 `acquiredSkillDefs` 只把 `SkillType.ACTIVE` 的已获得技能渲染成按钮，帝力获得的三个锁定技与驭衡随机到的被动技不会误显示为可点击技能。
- AI：`SKILL_SCORE` 补 5 个技能；驭衡每种花色弃一张保留价值最低的牌（数量取花色数）；帝力优先选 `dianli_3` 换取全部三个☆技能。
- 己方检查：`_checks.ts` 新增「神孙权 / 神孙权 AI」15 项，覆盖驭衡询问与同花色去重、放弃、技能数未超上限不触发帝力、帝力觉醒的选项与失去顺序、持纲阳/阴两条路径与帝力当回合接管判定阶段、权道的弃牌与摸牌、圣质对杀次数限制的解除、回合结束失去临时技能并摸牌，以及 AI 驭衡与帝力决策。`_checks.ts` 930 项通过，`npm run check` 的 10 个脚本合计 1237 项通过；`check:selfplay` 20 局无卡死、无非法操作；`npm run build` 通过。

## 2026-11-14 乱斗池扩充：吕范 / 孙邵 / 吾彦

新增三名吴将（乱斗池 +3，共 222；`BRAWL_POOL_IDS` 与 README 的池规模同步校正为实际条目数）。定位表登记 `lvfan: support`、`sunshao: support`、`wuyan: card`；原画（png）登记到 `generalImages.ts`。

- 吕范（`lvfan`，3 血男吴）：调度、典财。
  - 调度（主动）：出牌阶段开始时，你可以获得距离 1 以内的一名角色装备区里的一张牌，将此牌交给另一名角色，然后该角色可以使用此牌；若其使用则你摸一张牌，否则其摸一张牌。
  - 实现口径：`turn-manager.beginActionPhase` 在进入出牌阶段时压 `SKILL_ACTIVATE_CONFIRM`（`lvfan_diaodu`），仅当存在有装备的来源（自己或距离 1 以内的角色）且存在其他角色时询问。确认后依次走 `SKILL_CHOOSE_TARGET`（`diaoduStage: 'source'`，来源候选为「自己或距离 1 以内且有装备」）、`SKILL_PICK_CARD`（来源装备区，`candidateCardIds` + `areaOwnerIndex`）、`SKILL_CHOOSE_TARGET`（`diaoduStage: 'recipient'`，除吕范外的存活角色），然后压一条 `lvfan_diaodu_use` 确认让接受者决定是否使用。取得装备牌复用 `expTakeAreaCard`（会触发【枭姬】等失去装备的钩子）；使用走 `handleEquipCard` 并以 `lvfan_diaodu_use` 标记来源。典财触发的第二段调度用 `diaoduAfterEnd` 在结算后回到出牌阶段结束流程。
  - 典财（被动，回合结束时触发）：其他角色的出牌阶段结束时，若你本阶段失去过至少体力值数张牌，你可以将手牌摸至体力上限（至多摸至五）；若如此做，你可以发动一次「调度」。
  - 实现口径：`turn-manager.beginActionPhase` 为每名典财持有者记录 `diancaiPhaseIds`（该阶段开始时的手牌 + 装备 id 快照）；`handleEndTurn` 在阶段切换时对所有**其他**典财持有者计算「快照中有、当前手牌与装备中已不存在」的牌数，达到其当前体力值时压 `lvfan_diancai` 确认（`diancaiLost` 记录失去数）。确认后摸至 `min(5, maxHp)`，再以 `afterEnd` 模式调用调度；不接受则在出牌阶段结束时正常续接。
  - 简化说明：调度获得的牌来自装备区，因此恒为装备牌；代码里对「非装备牌」的分支只作防御性处理。接受者的「使用」即置入其装备区。
- 孙邵（`sunshao`，3 血男吴）：弼政、佚典。
  - 弼政（被动，摸牌阶段结束时）：你可以令一名其他角色摸两张牌，然后你与其之中手牌数大于体力上限的角色各弃置两张牌。
  - 实现口径：`finishJudgePhaseAndContinue` 在摸牌阶段结束、进入将驰/双雄之前压 `sunshao_bizheng` 确认（`skipAction` 随上下文透传）；确认后走 `SKILL_CHOOSE_TARGET`（其他存活角色）→ 目标摸两张 → 对「孙邵与目标」中手牌数超过体力上限者压 `SKILL_PICK_CARD`（`sunshao_bizheng_discard`，`count = min(2, 手牌 + 装备数)`，候选为该角色全部手牌与装备），逐个结算后按 `skipAction` 回到出牌阶段或直接进入弃牌阶段。
  - 简化说明：弃置范围为手牌 + 装备区（与「手牌数」判定一致地按拥有的牌计算），可弃装备。
- 佚典（`sunshao_yidian`，被动，使用牌时触发）：当你使用基本牌或普通锦囊牌指定目标后，若弃牌堆中没有与之牌名相同的牌，你可以额外选择一个目标。
  - 实现口径：`handleUseCardImpl` 在 `resolveTargets` 之后、正式结算之前调用 `maybeYidianDefer`；满足条件（非虚拟牌、单目标、基本牌或即时锦囊【过河拆桥/顺手牵羊/决斗/火攻/铁索连环】、弃牌堆无同名牌、额外目标合法）时先压 `sunshao_yidian` 询问并返回，等响应后以 `__yidianResume` 重新进入用牌结算。额外目标的选择结果：普通【杀】与【铁索连环】直接以「原目标 + 额外目标」在同一次结算中复用；其余单目标普通锦囊在结算完原目标后再压一条 `extra_target_use` 自动执行，对额外目标单独结算一次。
  - 简化说明：「额外选择一个目标」只放宽目标数，不改变牌本身的其他限制（如距离、每回合次数）。
- 吾彦（`wuyan`，4 血男吴）：澜疆。
  - 澜疆（被动，结束阶段）：你可以令所有手牌数不小于你的角色依次选择是否令你摸一张牌；若如此做，你可以对其中一名手牌数等于你的角色造成 1 点伤害，然后令其中一名手牌数小于你的角色摸一张牌。
  - 实现口径：`turn-manager.runEndPhaseSkills` 末尾压 `wuyan_lanjiang` 确认，`lanjiangAsked` 为按行动顺序从吾彦本人开始排好的、手牌数不小于吾彦的角色列表。确认后 `lanjiangAskNext` 逐个询问（`wuyan_lanjiang_ask`）；轮到吾彦本人时自动响应（记「令自己摸一张牌」并计数）。询问结束后进入伤害阶段（`wuyan_lanjiang_damage`，候选为手牌数等于吾彦的其他角色）与补牌阶段（`wuyan_lanjiang_draw`，候选为手牌数小于吾彦的角色）。造成伤害后若产生濒死等后续响应，用 `wuyan_lanjiang_resume` 自动执行把补牌阶段排到队尾，避免插队；全部结算完成才推进回合。
  - 简化说明：吾彦本人固定选择令自己摸牌（不询问）；伤害与补牌都可放弃；同手牌数候选排除吾彦本人。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `diancaiPhaseIds?: string[]`（典财的阶段开始快照，可复用于界面展示）。
- 界面：`GamePage` 的选目标/选牌面板直接复用通用 `targetIndex` / `cardIds` 响应；服务端处理器对澜疆的伤害/摸牌响应接受裸 `targetIndex`（与界面一致，只有显式 `decline` 才视为放弃）。
- AI：`local-ai.ts` 的自动确认集合加入 `lvfan_diaodu`、`lvfan_diaodu_use`、`lvfan_diancai`、`sunshao_bizheng`、`wuyan_lanjiang`，并对 `wuyan_lanjiang_ask` 在询问对象为友方时自动确认；选目标：调度来源取装备最多的敌人、接受者取手牌最少的队友，弼政取手牌最少的队友，佚典按牌名收益（桃/桃园/无中/五谷给队友，其余给血最少的敌人），澜疆伤害取血最少的敌人、补牌取手牌最少的队友；选牌：调度取来源装备中保留价值最高的一张，弼政弃牌取保留价值最低的若干张。
- 己方检查：`_checks.ts` 新增「吕范 / 孙邵 / 吾彦（2026-11-14）」一组 37 项，覆盖调度全流程（来源判定、选牌、转移、接受者使用/不使用、放弃）、典财达标与不达标、典财后的第二段调度、弼政确认/放弃/两目标弃牌、佚典（含铁索同次结算、弃牌堆同名牌拦截、放弃）、澜疆（询问顺序、自摸、队友响应、伤害、补牌、放弃），以及三项 AI 决策（调度自动走完整条链、弼政选队友、澜疆队友自动响应）。`_checks.ts` 915 项通过，`npm run check` 的 10 个脚本合计 1222 项通过；`check:selfplay` 20 局无卡死、无非法操作。

## 2026-11-13 洛书扩充武将（操作口径修正）

按实际对局口径修正前三个批次的实现细节（规则理解与 AI 打法），不新增武将。

- 周旋（SP张郃）AI 放置：按「手牌充足、且剩余手牌回合外能用出（闪/杀/桃/酒/无懈）时置 3-5 张」的策略，`手牌 ≥ 5` 且回合外可用牌 ≥ 2 时置 `max(3, 手牌数 - 回合外可用牌数)` 张（至多 5 张），优先置回合外用不出去的牌、保住防御牌；其余情况只置 1-2 张。
- 蹈节（族荀攸）同族判定：「同族」= **拥有同一宗族技（如【蹈节】）的角色**，不再按势力判定；没有同族时自己收回此牌。
- 蹈节「失去锁定技」：优先放弃【蹈节】自身（宗族技），不再默认丢掉【百出】这类核心锁定技；AI 在 1-2 血时选「失去【蹈节】」，否则选「失去 1 点体力」。
- 百出（族荀攸）记录顺序：改为「现用现记」——先记录手里已有的锦囊牌名，其次按 无中生有 → 顺手牵羊 → 过河拆桥 → 铁索连环 → 桃园结义 → 五谷丰登 → 借刀杀人 → 兵粮寸断 → 乐不思蜀 → 决斗 → 南蛮入侵 → 万箭齐发 → 火攻 的顺序取第一张未记录的牌名（原先随机）。
- 龙怒（神刘备）改为真正的锁定效果：不再需要玩家点「发动龙怒」，出牌阶段有目标使用红牌时自动视为火【杀】（无距离限制）、阴形态下锦囊自动视为雷【杀】（无次数限制）；无目标时不转化（吃桃/喝酒按原牌使用）。`GamePage` 移除龙怒的主动/切换按钮与 `extra.longnu` 注入，`TOGGLE_SKILLS` 同步移除。
- 极略（神司马懿）：五个子技能只在【拜印】觉醒后由 `grantJilue` 写入 `acquiredSkills`，觉醒前无法发动；【完杀】现在与其余四项一致，触发濒死禁桃时移去 1 枚「忍」（忍为 0 时不生效）。
- 评鉴（界许劭）：获得的技能**发动一次即失效**——主动技能在 `handleUseSkill` 成功后清理，被动/锁定技在对应时机（受伤、用牌）钩子末尾由 `expireXushaoJiePassive` 清理，不再保留到下个回合开始。
- 评鉴「移去另一张访客」：按 `visitorWeakness` 的弱度评分移去**最弱**的访客（负面技能权重最高），留下更强的武将牌，便于后续回合补到更好的技能。
- 渐专（谋曹爽）第 1 项的自动目标、结营（神刘备）的横置目标都改为**优先敌方**（渐专：敌方优先、手牌多优先；结营：敌方优先、未横置优先）。
- 己方检查：`_checks.ts` 的蹈节断言改为「无同族时自己收回」「失去锁定技优先指向【蹈节】」，全套 1033 项通过。


## 2026-11-13 洛书扩充武将（第一批：界严颜 / 转马超 / SP张郃 / 族荀攸）

本轮实现 8 个新将中的前 4 个（其余 4 个见后续批次）。武将定义、将池、定位表与原画已就绪，本轮未改。

- 界严颜（`yanyan_jie`，4 血男蜀）：拒战。旧 `yanyan` 的「拒战」行为一行未动。
  - 拒战①：成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌。
  - 拒战②：当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。
  - 实现口径：两段都挂在 `handleBasicCard` 的【杀】目标结算里、【闪】之前询问（`SKILL_ACTIVATE_CONFIRM` + `skillId: 'yanyan_jie_juzhan'`，`juzhanPhase` 区分两段；响应在 `handleRespondImpl` 的确认分支里结算）。「本回合不能再使用牌」复用裸严颜已有的 `forbiddenTargetIndex` / `forbiddenTargetTurn`（与 `handleUseCardImpl` 里那条限制检查共用）：阳段记在**来源**身上、回合标记写来源自己的座位下标（该回合的行动者），阴段记在自己身上、回合标记写自己的座位下标。获得牌复用 `TRICK_TARGET_CARD_PICK`（`trickType: 'steal'`）。
  - 简化说明：无。「本回合」按座位下标比对 `activeGeneralIndex`（与裸严颜同一口径），若回合被打断（额外回合等）仍视为同一回合。
- 转马超（`machao_zhuan`，4 血男蜀）：追命、马术。
  - 马术：在 `game-state.ts` 的 `getAttackRange` 马术分支加入 `machao_zhuan_mashu`，与马超/庞德/马岱/吕布-竞同一条 `-1` 距离修正。
  - 追命：当你使用【杀】指定唯一目标后，你可以声明一种颜色并令目标弃置任意张牌，然后你展示目标一张牌；若颜色相同，此【杀】不计入次数、不可被响应且伤害+1。
  - 实现口径：「声明颜色」用 `options: red / black` 询问（响应走 `resolveSkillOption` 的 `machao_zhuan_zhuiming`），随后给**目标**压一条 `SKILL_PICK_CARD`（`machao_zhuan_zhuiming_discard`）让其选牌弃置；之后 `resolveZhuimingReveal` 从目标手牌 + 装备区随机展示一张（`markDaili` 公示），颜色命中时：`attackUsedThisTurn -= 1`（不计次数）、把队列里那张【杀】的 `DODGE` 事件的 `unavoidable` 置真（不可被响应）、记 `zhuimingBonusCardId`，由 `dealDamage` 里的同名牌 id 钩子 +1 伤。
  - 简化说明：①「弃置任意张牌」简化为**必须弃 1 张**（目标无牌时不弃）；②「展示目标一张牌」由引擎随机展示一张（不指定具体牌）；③颜色命中判定在【闪】之前完成，因此命中即等于锁定「不可被响应」。
- SP张郃（`zhanghe_sp`，4 血男魏）：周旋。
  - 周旋①：弃牌阶段开始时，你可以将至多五张手牌置于武将牌上，称为「旋」，直到你的下个出牌阶段结束。
  - 周旋②：当你使用牌后，若你有「旋」，你摸 X 张牌（若你的手牌数为全场唯一最多则 X=1，否则 X=「旋」的数量），然后移去一张「旋」（置入弃牌堆）。
  - 实现口径：「旋」直接存在 `generalPile`（与权/荣/田同一套展示）。①在 `turn-manager.ts` 的 `enterDiscardPhaseOrSkip` 里询问（`zhouxuanMax` = min(5, 手牌数)），确认后走 `SKILL_PICK_CARD` 的 `mode: 'pile'` 放置，放置完成用 `zhouxuanTurn = turnSerial` 记归属回合，再由新导出的 `continueAfterZhouxuan` 接着进弃牌阶段。②挂在 `triggerUseCardResolvedHooks`（回合内外都触发）的 `maybeZhouxuanDraw`。③同一个入口的开头：`zhouxuanTurn < turnSerial` 时把剩余「旋」收回手牌。
  - 简化说明：①「直到你的下个出牌阶段结束」按回合序号实现：置入当回合不收回，下一次自己的出牌阶段结束（`enterDiscardPhaseOrSkip` 被调用时）收回；②②的摸牌发生在用牌钩子里（【杀】的目标响应还没结算完就摸），不是严格的「结算结束后」。
- 族荀攸（`xunyou_zu`，3 血男魏）：百出、蹈节 + 由百出授予的奇策。
  - 百出（锁定）：当你使用牌结算结束后——①若「花色+类别」组合是第一次使用，记录该组合并记录一个未被记录的普通锦囊牌名；否则本轮你视为拥有「奇策」；②若此牌牌名在已记录列表里，你摸一张牌或回复 1 点体力。
  - 实现口径：`maybeBaichu`（在 `triggerUseCardResolvedHooks` 开头调用）用 `baichuCombos` 存 `花色:类别`、`baichuNames` 存记录的锦囊牌名（从 13 张普通锦囊里随机取未记录的一张）。组合重复时把 `xunyou_zu_qice` 写进 `acquiredSkills`，并用 `baichuQiceRound` 记所属大回合号；下一次使用牌时若大回合号已变则自动移除（本轮结束清掉）。②用 `SKILL_ACTIVATE_CONFIRM` + `options: draw / heal` 询问，响应走 `resolveSkillOption` 的 `xunyou_zu_baichu_choice`（满血时回复项自动折算成摸一张）。
  - 蹈节（锁定）：每回合第一次使用非伤害普通锦囊牌结算结束后，选择失去 1 点体力或失去一个锁定技，然后令一名同族角色获得此牌。
  - 实现口径：`maybeDaojie`（同一钩子、`daojieTurn` 记回合序号限一次）。「非伤害普通锦囊」= 即时锦囊且牌名不在【决斗】【南蛮入侵】【万箭齐发】【火攻】之内。选项 `loseHp / loseSkill`（后者只在还有锁定技时出现，写入 `lostSkills`，`hasSkill` 天然失效），随后把此牌从弃牌堆取出交给「势力相同的其他角色」（没有则自己）。
  - 奇策（`xunyou_zu_qice`，百出授予，主动）：出牌阶段限一次，将所有手牌当任意一张普通锦囊牌使用。
  - 实现口径：`handleUseSkillImpl` 新增 `case 'xunyou_zu_qice'`，与界荀攸的奇策共用 `SKILL_QICE_PICK` 响应（先交光手牌、再选锦囊、走 `pushNegateCheck`）。界面按 `requireAcquired` 只在 `acquiredSkills` 含该技能时显示按钮。
  - 简化说明：①「同族」项目里没有族字段，按**势力（kingdom）相同**处理，且由引擎自动挑第一个存活的同势力角色，不弹选人；②失去锁定技固定取技能列表里的第一个锁定技，不弹选择；③蹈节给牌是从弃牌堆取回（若此牌已因其他技能离开弃牌堆则整段跳过）；④奇策可选锦囊沿用引擎已支持的四种（无中生有/决斗/过河拆桥/顺手牵羊），不是任意普通锦囊。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `zhuimingBonusCardId`、`zhouxuanTurn`、`zhouxuanAskedTurn`、`baichuCombos`、`baichuNames`、`baichuQiceRound`、`daojieTurn`（均可选，带中文注释）；界严颜沿用已有的 `forbiddenTargetIndex` / `forbiddenTargetTurn`。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `xunyou_zu`（奇策，`requireAcquired`），并让奇策处于「不需要先选牌」的手牌选择模式；「旋」沿用武将牌上牌的既有展示。
- AI：技能权重表补 `yanyan_jie_juzhan`、`machao_zhuan_zhuiming`、`machao_zhuan_mashu`、`zhanghe_sp_zhouxuan`、`xunyou_zu_baichu`、`xunyou_zu_daojie`、`xunyou_zu_qice`；拒战与周旋的确认询问自动确认；追命默认声明红色；周旋放置「旋」时挑最没用的手牌；百出受伤时选回复、否则摸牌；蹈节优先失去体力以保住锁定技；奇策沿用荀攸的报价逻辑（手里杀够多才发）。
- 己方检查：`_checks.ts` 新增两组「洛书扩充：界严颜 / 转马超」与「洛书扩充：SP张郃 / 族荀攸」，覆盖拒战两段（含「不能再使用牌」的真实拒绝）、马术距离、追命四段收益（弃牌/不计次数/不可响应/伤害+1）、周旋的放置与收回、周旋的摸牌与移去、百出组合记录与授予奇策、奇策视为无中生有、蹈节的失血与给牌。

## 2026-11-13 洛书扩充武将（第二批：谋曹爽 / 神刘备）

上述第一批之后继续实现，本批做谋曹爽与神刘备（最后两名见第三批）。武将定义、将池、定位表与原画本轮未改。

- 谋曹爽（`caoshuang_mou`，4 血男魏）：渐专、返势 + 由返势授予的覆斗。
  - 渐专（锁定）：出牌阶段每项各限一次，当你使用牌时选择一项：1.令一名角色弃置 X 张牌；2.摸 X 张牌；3.重铸 X 张牌；4.弃置 X 张牌（X 为本阶段发动次数）。本阶段四个选项都选过后，于本阶段结束时随机删除一个选项。
  - 实现口径：触发点是 `dispatchCardUse` 里 `maybeJianzhuan`（要求 `turnPhase === ACTION` 且自己就是当前行动者），用 `jianzhuanPhaseKey`（`回合序号:阶段`）判断阶段切换，切换时清零 `jianzhuanCount` / `jianzhuanUsedOptions`。询问走 `SKILL_ACTIVATE_CONFIRM` + `options: jianzhuan_1..4`（只列出未用且未被删除的项），响应在 `resolveSkillOption` 的 `caoshuang_mou_jianzhuan` 里结算：记录选项与 X 后调 `applyJianzhuanOption`。第 1 项先压一条 `SKILL_CHOOSE_TARGET`（`caoshuang_mou_jianzhuan_target`）选人，再按保留价值从低到高弃其牌；第 2 项直接摸；第 3 项弃价值最低的 X 张后摸等量；第 4 项弃自己价值最低的 X 张。阶段结束的删除在 `turn-manager.enterDiscardPhaseOrSkip` 开头的 `triggerJianzhuanPhaseEnd`（随机删一项写进 `jianzhuanRemovedOptions`，并清空本阶段已选项）。
  - 返势（觉醒）：结束阶段，若渐专剩余选项数小于 2，执行三次剩余选项（X 视为 1），加 2 点体力上限并回复 2 点体力，失去渐专、获得覆斗。
  - 实现口径：`runEndPhaseSkills` 里调 `triggerFanshiAwaken`；「剩余选项数」按未被删除的项计（`jianzhuanRemovedOptions`）。觉醒时用 `applyJianzhuanOption(…, 1)` 连做三次，把 `caoshuang_mou_jianzhuan` 写进 `lostSkills`（`hasSkill` 随之失效）、`caoshuang_mou_fudou` 写进 `acquiredSkills`，`awakened = true` 防重复。
  - 覆斗：当你使用黑色/红色牌指定其他角色为唯一目标后，若其已对你/未对你造成过伤害，你可以与其各失去 1 点体力/摸一张牌。
  - 实现口径：`maybeFudou`（同一用牌钩子，唯一目标才询问）。「是否对你造成过伤害」用新字段 `fudouDamagedBy`（`dealDamage` 里对持有覆斗的受伤者记录来源座位）。红牌 + 未伤害过 → 各摸一张；黑牌 + 已伤害过 → 各失去 1 点体力；其余情况不询问。询问带 `options: confirm`，响应在 `resolveSkillOption` 的 `caoshuang_mou_fudou`。
  - 简化说明：①「重铸 X 张牌」与「弃置 X 张牌」不弹选牌，自动取保留价值最低的 X 张（重铸 = 弃置后摸等量）；②第 1 项「令一名角色弃置」由被指定者自动弃置价值最低的牌，不弹其本人选择；③返势觉醒时若剩余选项为第 1 项，三次都自动选「手牌最多的其他角色」；④X = 本阶段第几次发动（第一次为 1），与「发动次数」同义。
- 神刘备（`liubei_shen`，4 血男蜀）：龙怒、结营。
  - 龙怒（转换技，锁定）：出牌阶段开始时切换形态。阳：失去 1 点体力并摸「已损失体力值」张牌，本阶段红色手牌均可当火【杀】使用且无距离限制；阴：减 1 点体力上限并摸「体力值」张牌，本阶段锦囊牌均可当雷【杀】使用且无次数限制。
  - 实现口径：`beginActionPhase` 里结算（`longnuYang` 记形态，切换后写 `longnuFirePhase` / `longnuThunderPhase`）；「失去体力」走 `loseHp`（会正常进入濒死流程）。转化入口在 `handleUseCardImpl`：客户端/AI 传 `extra.longnu` 时，阳形态的红色牌转成「火【杀】+`noRange`」，阴形态的锦囊牌转成「雷【杀】+`noAttackLimit`」，再交给 `handleBasicCard` 走正常【杀】结算（无距离/无次数限制直接复用这两个既有标记）。
  - 结营（锁定）：①游戏开始时横置自己；②你即将重置武将牌时取消之；③已横置的角色手牌上限 +2；④结束阶段，你横置一名其他角色并令任意名已横置的角色各摸一张牌。
  - 实现口径：①在 `localDeployGenerals` 的建局钩子里置 `chained = true` 并打 `jieyingBonus`；②新增统一入口 `tryResetChain`（导出），把铁索连环锦囊、属性伤害传导后的重置、精舟、奋威等重置点全部改走它——拥有结营的角色重置会被取消；③`getHandLimit` 里 `jieyingBonus` 时 +2（横置时由 `chainGeneral` / 精舟 / 奋威打标记，重置成功时清掉）；④`runEndPhaseSkills` 里优先横置一名未横置的其他角色，然后所有已横置角色各摸一张。
  - 简化说明：①阳形态不做「整阶段红色手牌视为火杀」的自动转化，改为**转化入口**（界面「龙怒」按钮 / AI 报价传 `extra.longnu`），文本与效果一致但不是无提示自动生效；②③只对被打上 `jieyingBonus` 的角色生效：结营在场时横置的角色会带标记，结营不在场后才横置的角色不加（不再回溯补标记）；④「任意名已横置的角色」简化为全部已横置角色（含神刘备自己，因其重置被取消会一直横置）；⑤「横置一名其他角色」自动挑未横置的其他人（优先手牌多者），不弹选人；⑥结营取消重置时，属性伤害的连环传导本轮不再发生（避免同一伤害反复触发）。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `jianzhuanCount`、`jianzhuanPhaseKey`、`jianzhuanUsedOptions`、`jianzhuanRemovedOptions`、`fudouDamagedBy`、`longnuYang`、`longnuFirePhase`、`longnuThunderPhase`、`jieyingBonus`（均可选，带中文注释）；`GeneralClientView` 新增 `longnuFirePhase` / `longnuThunderPhase`（界面与自对弈判断转化入口用）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `liubei_shen`（龙怒，切换模式）；`handleUseCard` 在龙怒模式下给用牌请求带上 `extra.longnu`，并把 `liubei_shen_longnu` 加进 `TOGGLE_SKILLS`。渐专 / 返势 / 覆斗都是锁定或觉醒触发，不需要按钮。
- AI：技能权重表补 `caoshuang_mou_jianzhuan`、`caoshuang_mou_fanshi`、`caoshuang_mou_fudou`、`liubei_shen_longnu`、`liubei_shen_jieying`；渐专选项决策（敌方手牌够多就先拆牌，否则摸牌）、渐专目标决策（手牌最多的敌人）、覆斗决策（摸牌项直接发，失去体力项在残血时放弃）；龙怒转化报价补进 `aiPlayOne`（阳形态用红牌当火杀、阴形态用锦囊当雷杀，与武圣同一套评分）。
- 己方检查：`_checks.ts` 新增「洛书扩充：谋曹爽 / 神刘备」一组 25 条，覆盖渐专的询问/摸牌/次数与已选项记录/每项限一次/X=2 弃两张、四项用尽后阶段结束删项、返势觉醒三段收益（上限+2回2血/执行三次剩余选项/换技能）、覆斗的伤害来源记录与红黑两分支、龙怒阳阴两形态的失血/上限/摸牌与形态标记、龙怒把红色手牌当火杀（远距离验证无距离限制）、结营的手牌上限+2、重置取消（含属性伤害路径）、结束阶段横置与已横置者摸牌。
- 自对弈抽查：另用临时脚本强制双方都上「神刘备 / 谋曹爽 / 华佗(甄姬)」跑了 12 局全 AI 对局（固定种子 5000~5011），全部正常结束、0 次被拒动作，日志中渐专/龙怒/结营均实际触发。

## 2026-11-13 竞版调整：伏完-竞、界刘封、貂蝉、界貂蝉、张郃-竞

- 池内替换（总数不变，仍为 196）：乱斗池 `fuwan` → `fuwan_jing`、`liufeng` → `liufeng_jie`、`zhanghe` → `zhanghe_jing`；旧三条仍在 `GENERALS` 里（平衡版/平衡扩展版仍在用 `fuwan`）。定位表补登记 `fuwan_jing: blade`、`liufeng_jie: control`、`zhanghe_jing: control`（`diaochan_jie` 早已登记为 `burst`）。
- 新增伏完-竞（`fuwan_jing`，4 血男群）：谋溃。
  - 谋溃：每当你使用牌指定一名其他角色为目标后，你选择一项：①摸一张牌，此牌结算后若未造成过伤害，你弃置一张牌；②弃置其一张牌，此牌结算后若未造成过伤害，其摸一张牌。你可以同时选择两项，若如此做且此牌未造成过伤害，你失去1点体力。
  - 实现口径：触发点挂在【杀】的“指定目标后”（`handleBasicCard` 与 `handleWushengAttack` 两处），选择后立刻摸1 / 弃其1（弃牌复用 `TRICK_TARGET_CARD_PICK`，`trickType: 'dismantle'`），并在这张牌上留 `__moukuiJing` 标记数组（支持多目标）。目标逐一结算完毕的 `noteSlashTargetResolved` 里统一检查 `didDamage`：造成过伤害则什么都不做；否则按模式反噬——摸一则伏完自动弃一张价值最低的牌，弃其一则目标摸一张，两项都选则伏完失去1点体力（按“都选”的罚则覆盖前两项的自罚，只扣1点）。
  - 简化说明：只覆盖【杀】路径，锦囊牌的使用不询问谋溃。虚拟【杀】（侵凌、峻攻等）不在任何牌区，`dealDamage` 的 `didDamage` 标记挂不上，这类牌会被当作“未造成伤害”处理。
  - 与旧伏完隔离：`skillMatches` 只靠基础 id 匹配，`hasSkill(伏完-竞, 'fuwan_moukui')` 同样为真，所以旧谋溃的两个触发点改成 `hasSkill(general, 'fuwan_moukui') && !hasSkill(general, 'fuwan_jing_moukui')`，旧伏完行为完全不变。
- 新增界刘封（`liufeng_jie`，4 血男蜀）：陷嗣、侵凌。
  - 侵凌：每回合限一次，你可以弃置一张牌，视为使用一张【杀】；若此【杀】造成过伤害，你摸一张牌，否则你将以此法弃置的牌置于你的武将牌上，称为“逆”。
  - 实现口径：主动技走 `handleUseSkillImpl` 的 `liufeng_qinling`，`qinlingTurn` 记本回合是否已发动；视为【杀】通过 `useVirtualSlash` 创建并用 `onCreated` 记下虚拟牌 id，弃置的牌 id 记在 `qinlingDiscardId`。结算在 `noteSlashTargetResolved`：造成伤害摸1，否则把弃置的牌 `pushToGeneralPile` 为“逆”。UI 上“逆”按武将 id 前缀显示（`liufeng` 系列同名标记）。
  - 简化说明：与上一条相同的限制——虚拟【杀】的 `didDamage` 挂不上，实战中目前一律走“置为逆”的分支。
- 貂蝉 / 界貂蝉：离间改为“弃1张牌，令一名男性角色视为对另一名男性角色使用【决斗】”（`useVirtualDuel`，即走锦囊入口、有无懈窗口），方向为“后选的目标对先选的目标”；界貂蝉不再自带离间，改为开局用巧计二选一获得。
  - 界貂蝉（`diaochan_jie`）技能列表：`diaochan_jie_qiaoji`（巧计）+ `diaochan_jie_biyue`（闭月）。
  - 巧计：锁定技，游戏开始时你从【离间】【离魂】中选择一个获得。
  - 实现口径：`triggerQiaojiChoose` 在建局钩子里给每个带巧计的角色压 `SKILL_ACTIVATE_CONFIRM`（`options: lijian / lihun`，`mandatory`），响应走 `resolveSkillOption`，把选中的 `diaochan_lijian` / `diaochan_jie_lihun` 写入 `acquiredSkills` 并记 `qiaojiSkill`；放弃（旧界面）按默认【离间】结算，保证锁定技不会卡住队列。AI 手牌≤2 时选【离魂】，否则选【离间】。界面按钮按 `acquiredSkills` 显示（`requireAcquired`），因此未获得的那个技能不会出现在技能栏，武将悬停里的技能说明也按 `acquiredSkills` 渲染。
  - 离魂（`diaochan_jie_lihun`，巧计获得）：出牌阶段限一次，你可以弃置一张牌并翻面，然后获得一名男性角色的所有手牌；若如此做，该阶段结束时你交给其X张牌（X为其体力值）。
  - 实现口径：主动技走 `handleUseSkillImpl` 的 `diaochan_jie_lihun`；翻面复用 `flipGeneral`（会正常触发设变/法恩/解围），获得手牌时记 `lihunTargetIndex` 与 `lihunDebt = min(目标体力值, 获得张数)`。交还在 `enterDiscardPhaseOrSkip` 开头自动结算：按保留价值从低到高挑 X 张还给目标（目标已阵亡则进弃牌堆），清空记录并 `addLog`。
  - 简化说明：交还由引擎自动选牌，不弹询问。
- 新增张郃-竞（`zhanghe_jing`，4 血男魏）：巧变。
  - 巧变：游戏开始时，你额外摸两张牌；一名角色的回合结束时，若本回合有阶段被跳过，你摸一张牌（另保留原有“弃一张手牌跳过阶段”的巧变主体，见竞版技能文本）。
  - 实现口径：开局额外摸2在 `localDeployGenerals` 的巨贾之后、`state.phase = PLAYING` 之前结算；跳过阶段由 `applyQiaobianSkip` 写入 `skippedPhasesThisTurn`（`runTurnStart` 里随回合重置），回合结束时 `runEndPhaseSkills` 检查该数组非空则摸一张。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `liufeng_jie`（侵凌）与 `diaochan_jie`（离间 / 离魂，均标记 `requireAcquired`），并给这两个技能补了激活提示文案。
- AI：技能权重表补 `fuwan_jing_moukui`、`liufeng_qinling`、`zhanghe_jing_qiaobian`、`diaochan_jie_qiaoji`、`diaochan_jie_lihun`；主动技报价补侵凌（弃废牌视为杀）与离魂（目标手牌数大于其体力值时才发，避免交还亏牌）；响应侧补谋溃（敌方有牌优先弃其一，血厚且手牌少时才两项都选）与巧计。
- 己方检查：`_checks.ts` 新增「竞版调整：伏完-竞 / 界刘封 / 界貂蝉 / 张郃-竞」一组，覆盖武将可查、乱斗池替换、界貂蝉技能组成、巧计开局二选一（含 AI 自动结算）、离魂获得/交还、张郃-竞开局摸2、巧变跳阶段后回合结束摸1、谋溃三种模式与“造成伤害不再反噬”、侵凌的视为【杀】与“逆”。

## 2026-11-13 新增田畴、高览、崔琰、张翼

- 新增田畴（`tianchou`，3 血男群）：善刀。洛书池归入辅助（`support`）。
  - 善刀：出牌阶段限一次，将任意名角色的各一张牌置于牌堆顶，视为对这些角色使用一张【五谷丰登】，然后视为对除这些角色外的其他角色使用一张【万箭齐发】。
  - 实现口径：发动时由玩家点选角色集合（可多选，跳过没有牌的角色），引擎按“手牌价值最低优先、其次装备区、最后判定区”各取一张置顶（`deck.unshift`，后取的压在上面）。五谷丰登的牌数等于被取牌的角色数，只对被取牌的角色逐个询问（沿用 `HARVEST_PICK`，牌不够时剩余进弃牌堆）。万箭齐发的目标 = 所有存活角色 ∖ 被选中角色，**恒不包含田畴自己**（即使他没被选中）；目标按角色集合逐个入队 `AOE_DODGE`，仍尊重【藤甲】【智迟】的免疫与无懈可击窗口。两次结算共用虚拟 ♥A【万箭齐发】牌 id，好让无懈/响应日志可读。
- 新增高览（`gaolan`，4 血男魏）：峻攻、等力。洛书池归入菜刀（`blade`）。
  - 峻攻：出牌阶段，弃置 X 张牌或失去 X 点体力（X = 本阶段此前发动次数 +1），视为使用一张无距离次数限制的【杀】，然后当此【杀】造成伤害后，此技能失效直至本回合结束。
  - 实现口径：X 用 `jungongCount`（出牌阶段重置）计数；代价二选一，弃牌需要手牌+装备合计 ≥ X，失去体力需要当前体力 > X（否则不提供该项，两项都不成立时直接拒绝发动）。视为使用的【杀】通过 `useVirtualSlash` 的 `noRange` + `noLimit` 创建（不计次数、无距离）。伤害结算走 `dealDamage` 的牌 id 钩子（`jungongSlashId`），只有这张【杀】真的造成伤害才把 `jungongDisabledTurn` 置为本回合序号；被【闪】抵消则不失效，可以继续以更高的 X 再发动。
  - 等力：当你使用【杀】指定一名角色为目标时，或当你成为其他角色使用【杀】的目标时，若你与其体力值相等，你可以摸一张牌。
  - 实现口径：在【杀】的目标确定后逐目标询问（使用者一侧与目标一侧各问一次，均按“双方当前体力值相等”过滤），不相等不询问。
- 新增崔琰（`cuiyan`，3 血男魏）：雅俊、尊嫡。洛书池归入辅助（`support`）。
  - 雅俊：①摸牌阶段，你多摸一张牌；②出牌阶段开始时，你可以用一张本回合获得的牌与一名其他角色拼点，若你赢，你可以将其中一张拼点牌置于牌堆顶；若你没赢，你本回合的手牌上限-1。
  - 实现口径：①走 `drawForTurn` 的 +1 分支；②在 `beginActionPhase` 询问，候选牌限定为本回合获得的牌（`gainedCardIdsThisTurn`，摸牌阶段到手的牌在摸牌时当场写入，避免“第X阶段开始”时还没统计到）。拼点走 `pindianStart` 同一套流程（`state.pindian.skillId = 'cuiyan_yajun'`），引擎侧兜底校验发起者只能提交本回合获得的牌。赢则给出“把哪一张拼点牌置于牌堆顶 / 不放置”的选项（两张都来自弃牌堆，可任选）；没赢则 `handLimitDelta -= 1`。
  - 尊嫡：出牌阶段限一次，弃置一张手牌并选择一名角色，然后进行一次判定：黑色其摸三张牌；红色其可以移动场上的一张牌。
  - 实现口径：判定走 `performSkillJudge` / `resolveSkillJudge` 的新类型 `zundi`（鬼才/缓释/鬼道介入后仍按同一 `extraContext.zundiTargetIndex` 结算）。黑色：目标摸三张（`drawForGeneral`）。红色：目标先确认是否移动，再依次选“装备来源 → 获得者”，复用与巧变相同的搬装备逻辑（含被替换装备进弃牌堆）；场上没有装备时直接跳过。不选目标时默认以自己为目标。
- 新增张翼（`zhangyi`，4 血男蜀）：执义。洛书池归入肉盾（`tank`）。
  - 执义：锁定技，一名角色的结束阶段，若你本回合使用或打出过基本牌，你选择一项：1.视为使用任意一张你本回合使用或打出过的基本牌；2.摸一张牌。
  - 实现口径：插在 `runEndPhaseSkills`，遍历全场（含张翼自己）的结束阶段，按 `basicUsedThisTurn` 逐张给出“视为使用”选项；【闪】不能主动使用故不作为选项，【桃】只在已受伤时出现，【杀】类需要攻击范围内有合法目标（无合法目标时只留“摸一张牌”）。选项 1 通过 `useVirtualSlash` 使用（火/雷杀保留属性），【桃】直接回复、【酒】直接醉；选项 2 摸一张。锁定技默认一定会结算：界面上的“放弃”按选项 2 处理，保证队列不卡死。
  - 补齐“打出”记录：出【闪】（含 AOE 万箭）、出【杀】响应南蛮/决斗、濒死出【桃】/【酒】的路径现在都会写入 `basicUsedThisTurn`（原实现只记录“使用”）。
- 洛书池新增 4 名（辅助 +田畴/崔琰，菜刀 +高览，肉盾 +张翼），并在 `POSITION_ROLE_BY_ID` 登记定位。
- 界面：三个主动技能（善刀/峻攻/尊嫡）进入技能按钮栏并给出操作提示；雅俊②、峻攻、尊嫡移装备、执义、等力的询问都由通用 `SKILL_ACTIVATE_CONFIRM` 选项渲染；AI 侧为上述每个询问都写了决策分支（等力/尊嫡自动确认、峻攻优先弃废牌、雅俊手牌不吃紧才拼点、执义优先斩杀/回血否则摸牌）。

## 2026-11-13 新增文鸯；欢乐成双 / 斗地主支持本地对战

- 新增文鸯（`wenyang`，4 血男魏）：却敌、仇决、椎锋。
  - 却敌：每回合限一次，当你使用【杀】或【决斗】指定一名角色为唯一目标后，你可以选择一项：1.获得该角色的一张手牌；2.弃置一张基本牌，令此牌造成的伤害+1。你可以同时选择两项，若如此做，你减1点体力上限。
  - 仇决：锁定技，当你杀死其他角色后，你加1点体力上限并摸两张牌，然后你本回合发动“却敌”的次数上限+1。
  - 椎锋：出牌阶段限两次，你可以失去1点体力，视为使用一张【决斗】，然后若你因此受到伤害，你防止此伤害且本阶段此技能失效。
- 洛书池新增文鸯，定位为菜刀。
- 本地对战扩展至欢乐成双与斗地主：同一窗口分两屏，暖/冷或地主/农民各由一名本地玩家操作；选将阶段双方各自选择本方席位，不跑 AI，复用到断点续局与再战。

## 2026-11-12 神甘宁体力设定

- 神甘宁（`ganning_shen`）：体力上限 6，游戏开始时失去 3 点体力（基础 3/6）。
- 统率三军、斗地主、欢乐成双三处建局钩子同步实现；统率三军主帅与斗地主地主先 +1 上限与体力，再失去 3 点（7 上限 / 4 体力）。

## 2026-11-12 界荀彧节命调整与新增吴景

- 界荀彧（`xunyu`）：节命改为二选一——①令一名角色摸X张牌，然后其将手牌弃置至X张（X为其体力上限且至多为5）；②令一名角色摸两张牌，然后若其手牌数小于体力上限，你可以摸一张牌。
- 新增吴景（`wujing`，4 血男吴）：合击、流兵。
  - 合击：当一名角色对其他角色使用仅指定一个目标的【决斗】或红色【杀】结算结束后，你可以对该目标角色使用一张无距离与次数限制的【杀】或【决斗】，然后若你使用的牌不为转化牌，你随机获得一张红色牌。
  - 流兵：锁定技，①当你于出牌阶段内使用第一张非虚拟【杀】时，此牌的花色视为♦；②当其他角色于其出牌阶段内使用非转化的黑色【杀】结算结束后，若此牌未造成过伤害，你获得之。
- 洛书池新增吴景，定位为菜刀。

## 2026-11-09 洛书版武将池更新（第十一批）

- 文聘：镇卫改为“其他角色成为【杀】/黑色锦囊牌唯一目标且体力低于你时，弃一张牌转移目标（摸一张牌）或令此牌无效（回合结束归还）”。原距离镇卫改名 `文聘-竞`（`wenpin_jing` / `wenpin_zhenwei_jing`），2013 版与平衡版池改指向它。（竞版技能 id 已于 2026-11-15 改为 `wenpin_jing_zhenwei`，见上方记录。）
- 界孙坚（`sunjian_jie`）：体力上限 4 → 5，英魂追加“游戏开始时你失去1点体力”，武烈文本不变。
- 新增界姜维（`jiangwei_jie`）：挑衅改为“由目标选择：若你在其攻击范围内则对你出【杀】，否则令你弃其一张牌”；志继觉醒后获得观星（观看5张，存活不足4人时3张，全置底可于结束阶段再次观星）。
- 新增界孙乾（`sunqian_jie`）：说盟“赢则视为使用【无中生有】，没赢则视为其对你使用【过河拆桥】”；谦雅追加“每阶段限一次，交给一名角色所有手牌或交给的牌数不小于体力值时摸一张”。
- 界华佗（`huatuo_jie`）：除疠改为青囊——弃一张手牌令一名角色回复1点体力，弃置红色牌则本阶段可再次发动，每名角色每阶段限一次。
- 洛书池：控制替换 `jiangwei_jie`、`wenpin`；牌差替换 `sunqian_jie`；数量仍为 184。

## 2026-11-09 洛书版武将池更新（第十批）

- 新增：满宠、骥李典、马忠、胡班、牵招、孟达、罗宪、张华、屈晃、界凌统、SP赵云、SP马超、许劭、谋姜维、族吴苋、势孙綝、郑浑（共 17 名）。
- 界李典沿用既有 `lidian_jie`（恂恂/忘隙）；孙綝保留原 `sunchen`（逆固/戮连），另立 `sunchen_shi` 势孙綝（自固/作威）。
- 诸葛瑾按新文本更新：缓释改为“观看你的手牌并选择一张代替判定牌”，弘援改为“每阶段限一次，一次获得至少两张牌后交给至多两名角色各一张”，明哲改为“出牌阶段外失去红色牌后展示并摸一张”。
- 洛书池 168 → 184 名，按定位插入：辅助 +马忠/许劭，牌差 +骥李典/孟达/罗宪/族吴苋/势孙綝/郑浑/界凌统，菜刀 +SP赵云/SP马超/谋姜维，直伤 +胡班，控制 +满宠/牵招/张华/屈晃。
- 新增头像映射：`huban`、`mazhong`、`mengda`、`luoxian`、`zhanghua`、`quhuang`、`xushao`、`machao_sp`、`zhaoyun_sp`、`jiangwei_mou`、`wuxian_zu`、`sunchen_shi`、`lidian_ji`、`lingtong_jie`；`lidian_jie` 改用 `lidian.jpg`。
- 满宠、牵招、郑浑暂无原画，头像回退为姓名首字。

## 2026-11-09 按类别重排洛书池

- 洛书池武将 168 名，按 辅助/牌差/菜刀/直伤/控制/肉盾/回复 的顺序重排，同类保持原有相对顺序。
- 非洛书池武将位置不变。
- 删除的批次注释：

  - `// 洛书版扩展（二）：新武将`
  - `// 洛书版扩展（二）：界武将`
  - `// ── 洛书版扩展（三）：界将升级 ──`
  - `// ── 洛书版扩展（四）：新增武将 ──`
  - `// ══ 洛书版扩展（五）：新增武将 ══`
  - `// 洛书版扩展（九）：新增武将`

## 2026-11-13 洛书扩充武将（第三批：神司马懿 / 界许劭）

第三批补齐最后两名新将。至此本轮 8 个新将（含界严颜为修改）全部落地，武将定义、将池、定位表、原画（6 张 png/jpg 已转 webp 挂到 `generalImages.ts`）均已就绪。

- 神司马懿（`simayi_shen`，4 血男魏）：忍戒、拜印、连破 + 由拜印授予的极略与五个子技能。
  - 忍戒（锁定）：受到伤害后 / 弃牌阶段弃置手牌后，获得等量的「忍」标记。
  - 实现口径：受伤在 `dealDamage` 落伤后累加 `renjieMarks`；弃牌在 `turn-manager.ts` 的 `handleDiscard` 里按实际弃置张数累加。
  - 拜印（觉醒）：准备阶段若「忍」≥4，减 1 点体力上限并获得【极略】。
  - 实现口径：`runTurnStart` 的准备阶段分支判定，`grantJilue` 把 `simayi_shen_jilue` 与五个子技能一起写进 `acquiredSkills`。
  - 连破：一名角色的回合结束时，若你本回合杀死过角色，你可以执行一个额外的回合。
  - 实现口径：`recordKill` 时写 `lianpoKillTurn = turnSerial`；`advanceAfterTurn` 在放权之前检查该字段并直接 `runTurnStart` 进入额外回合。
  - 极略：每发动 1 次移去 1 枚「忍」，对应子技能各自挂到原有钩子：
    - 制衡：主动技能（出牌阶段限一次），移去 1 枚「忍」，弃任意张牌摸等量牌，弃光手牌再额外摸一张。
    - 集智：使用非转化锦囊牌结算结束后询问，移去 1 枚「忍」摸一张牌。
    - 放逐：受到伤害后询问，选择一名其他角色，移去 1 枚「忍」令其摸「你已损失体力值」张牌并翻面。
    - 鬼才：判定介入候选里加入 `simayi_shen_guicai`（要求「忍」>0 且手牌非空），实际改判时扣 1 枚「忍」。
    - 完杀：`wanshaOwner` 判定扩展为「拥有 `simayi_shen_wansha` 且当前「忍」>0」，效果与贾诩【完杀】同一条禁桃逻辑。
  - 简化说明：①五子技能在拜印后常驻授予，不按「本回合只能选一项」切换，只以「忍」为唯一代价；②【完杀】作为锁定效果不额外扣「忍」；③【放逐】的翻面用 `flipped` 取反，不处理叠加多层的极端情况；④【连破】的额外回合自动执行、不弹确认询问。
- 界许劭（`xushao_jie`，3 血男群）：盈门、评鉴。
  - 盈门（锁定）：游戏开始时将「剩余武将牌堆」随机四张武将牌置于武将牌上称为「访客」；回合开始时补至四张。
  - 实现口径：`refillYingmenVisitors` 在 `local-match.ts` 开局初始化与 `runTurnStart` 的回合开始各调用一次；「剩余武将牌堆」取当前将池中未在本局上场、且尚未成为「访客」的武将 id，存入 `yingmenVisitors`。
  - 评鉴：你可以于对应时机发动「访客」的一个锁定技或无类型标签技能，然后选择一项：1.移去该「访客」并摸一张牌；2.移去另一张「访客」。
  - 实现口径：主动技能入口（`handleUseSkillImpl` 在技能 id 归一化**之前**单独分派，避免 `xushao_jie_pingjian` 被折成旧【评荐】`xushao_pingjian`）。询问列出所有「访客」的「锁定技或 `trigger === ACTIVE`」技能（`action` 形如 `pingjian:<武将id>:<技能id>`），选定后把技能写进 `acquiredSkills` 并记 `xushaoJieGranted` / `xushaoJieGrantedTurn`，再询问移去该「访客」并摸一张、或移去另一张「访客」。
  - 简化说明：①「访客」来自当前将池而非真实的武将牌堆，被移去后不回收；②获得技能的持续期实现为「到下一次自己的回合开始」（`runTurnStart` 里检测并移除），不是严格的「发动完此技能即失效」；③评鉴技能池只收锁定技与无触发标签（ACTIVE）技能，避免授予需要特定时机的被动技后无入口；④「移去另一张访客」由引擎随机挑一张，不弹具体选择。
- 状态位：`shared/src/index.ts` 新增 `renjieMarks`、`lianpoKillTurn`、`yingmenVisitors`、`xushaoJieGranted`、`xushaoJieGrantedTurn`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `simayi_shen`（制衡，`requireAcquired`）与 `xushao_jie`（评鉴）。
- AI：权重表补 `simayi_shen_*` 与 `xushao_jie_*`；极略·集智默认发动、制衡只换废牌、放逐只挑手牌极少的队友、评鉴优先拿锁定技、覆斗/渐专沿用第二批决策。
- 己方检查：`_checks.ts` 新增「洛书扩充：神司马懿 / 界许劭」16 条，覆盖忍戒两处累加、拜印觉醒与六项技能授予、极略·制衡的扣「忍」与弃光手牌额外摸牌、「忍」不足时拒绝发动、极略·集智的询问与结算、盈门补至四张且不含在场武将、评鉴的授予/移去/摸牌与回合结束失效。
- 汇总：本轮自检 1011 条全部通过（基线 937 → 1011），`tsc -b` 0 错误。

## 2026-11-13 族陈群 / 族陈泰

- 族陈群（`chenqun_zu`，3 血男魏）：革制、明典、士则。
  - 革制：每回合限一次，当你或你攻击范围内的角色受到伤害后，若伤害来源不为你，你可以弃置你与伤害来源各一张牌，且可分配这些牌。若两张牌类别不同，你与伤害来源本回合只能使用这些类别的牌。
  - 实现口径：`triggerExpansionDamageHooks` → `handleZuDamageHooks` 判「受害者是你或在你攻击范围内、来源不是你、双方均有牌、本回合未发动」；确认后先由你选自己一张牌（唯一则自动），伤害来源的一张由引擎按保留价值最低自动取，再逐张弹出分配询问（`chenqun_zu_gezhi_give`，可交给任意存活角色或不分配）。类别不同时给双方写 `gezhiLockTurn` / `gezhiLockCategories`，`handleUseCardImpl` 按 `state.turnSerial` 校验。
  - 明典：出牌阶段或受到伤害后，可重铸任意张基本牌（每轮每个牌名限一次）；若重铸了本回合使用过的牌名，获得一张手牌中未拥有牌名的基本牌。
  - 实现口径：主动技直接结算（`resolveMingdian`），受伤后由 `askSkill` 询问再进入 `SKILL_PICK_CARD` 选牌；牌名记录放在 `mingdianNames` + `mingdianRound`（`currentRound`），「本回合用过的牌名」由 `noteExpansionCardUsed` 写入 `usedCardNamesThisTurn`；获得的新基本牌从牌堆中按「牌名不在手牌」检索。
  - 士则（锁定）：你于回合内使用牌首次被响应后，令一名同族角色攻击范围+1，直到其下次受到伤害。
  - 实现口径：闪避成功（`handleDodgeSucceededAfterRemoval`）与锦囊被无懈（`resolveNegateWindow`）各调一次 `maybeShize`，以 `shizeTurn === turnSerial` 去重；「同族」按武将名姓氏判定（去掉族/界/SP/谋/竞/转/神 等前缀后比较首字），加成写入 `shizeBonus` 并在 `getAttackRange` 计入，受伤时清零。
- 族陈泰（`chentai_zu`，4 血男魏）：奋剑、动虚、士则。
  - 奋剑：出牌阶段每项限一次，视为对一名角色使用【杀】；该角色攻击范围须小于/等于/大于你；若选择角色与上次不同须先弃一张牌；此【杀】造成伤害后本回合攻击范围-1（至多减至0）。
  - 实现口径：主动技先校验目标，按双方「自身攻击范围」筛出本阶段未用过的比较项，再弹选项（`chentai_zu_fenjian_choice`）选择后 `useVirtualSlash`；`fenjianUsed` 按阶段键重置，`fenjianLastTarget` 跨回合保留；伤害结算时把 `fenjianRangePenalty + 1`，`getAttackRange` 中与 `shizeBonus` / `dufengBonus` 合并后下限为 0。
  - 动虚（转换技）：出牌阶段限一次。阳：将装备区一张牌置于其他角色装备区（替换原装备）；阴：将手牌摸至攻击范围（至多5）。然后选择视为使用一张【闪】或令你被抵消的【杀】依然造成伤害。
  - 实现口径：阳形态未选牌时自动取保留价值最低的装备，替换下的原装备进弃牌堆；阴形态按 `ownAttackRange` 补至上限；随后弹二选一，「pierce」写 `dongxuPierceTurn`，在 `handleDodgeSucceededAfterRemoval` 中抵消后仍按 `calcKillDamage` 结算伤害并清标记。
- 状态位：`shared/src/index.ts` 新增 `gezhiTurn`、`gezhiLockTurn`、`gezhiLockCategories`、`gezhiDistributeIds`、`mingdianNames`、`mingdianRound`、`usedCardNamesThisTurn`、`shizeTurn`、`shizeBonus`、`fenjianUsed`、`fenjianPhaseKey`、`fenjianLastTarget`、`fenjianCardId`、`fenjianRangePenalty`、`dongxuYang`、`dongxuPhaseKey`、`dongxuPierceTurn`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `chenqun_zu`（明典）与 `chentai_zu`（奋剑、动虚）；`generalImages.ts` 挂 `chenqun_zu.png` / `chentai_zu.png`。
- AI：革制只在来源为敌人且自己有牌可弃时发动；明典手里有基本牌即发动；革制分配优先留给自己、否则给手牌最少的队友；士则优先给有【杀】的己方角色；动虚有【杀】时选「依然造成伤害」。
- 己方检查：`_checks.ts` 新增「族陈群 / 族陈泰」20 条，覆盖革制询问/选牌/分配/类别限制、明典的重铸与获得新牌名基本牌/同名每轮限一次、士则的询问/加成/受伤清除、奋剑的比较选项/视为出杀/伤害后减范围、动虚的移装备/形态切换/依然造成伤害/阴形态摸牌。
- 汇总：`tsc -b` 0 错误，`npm run check` 全部通过。

## 2026-11-14 族钟氏（族钟会 / 族钟毓 / 族钟繇）

本轮只补技能：三名武将的定义、原画（webp）、乱斗池（+3，共 196）、定位表均由上一轮完成，未改动。新增文件 `client/src/engine/card-name-length.ts` 提供「牌名字数」工具（`cardNameLength` / `cardNameLengthOf`，导出给技能与检查复用）：杀/火杀/雷杀/闪/桃/酒=1、决斗/火攻/闪电=2、过河拆桥/顺手牵羊/无中生有/南蛮入侵/万箭齐发/桃园结义/五谷丰登/借刀杀人/乐不思蜀/兵粮寸断/铁索连环/无懈可击=4，装备按装备名文字数（八卦阵=3、赤兔类坐骑=2、诸葛连弩=4、青龙偃月刀=5…）。

- 族钟会（`zhonghui_zu`，4 血男魏）：迂志、挟术、保族。
  - 迂志（锁定）：①每轮开始展示并标记一张手牌，摸「牌名字数」张；②每轮结束弃置标记牌，若本轮使用牌数或上一轮因此摸的牌数小于 X，二选一（1 点雷电伤害 / 失去【保族】）。
  - 实现口径：每轮开始/结束挂在 `turn-manager.ts` 的 `startNewRound`——进入函数时先结算上一轮的「每轮结束」（`triggerYuzhiRoundEnd`），`roundNumber++` 之后结算「每轮开始」（`triggerYuzhiRoundStart`）。标记牌 id 记 `yuzhiMarkedCardId`、X 记 `yuzhiX`、上一轮摸牌数记 `yuzhiPrevDraw`、本轮用牌数记 `roundCardsUsed`（`noteExpansionCardUsed` 累加、每轮开始清零）。②的二选一用 `SKILL_ACTIVATE_CONFIRM` + `options`，选「thunder」走 `dealDamage(..., {nature:'thunder'})`，选「lose_baozu」把 `zhonghui_zu_baozu` 写进 `lostSkills`（`hasSkill` 会因此返回 false）。
  - 简化说明：①「每轮开始/结束」按大回合号变化点（`startNewRound`）结算，而不是精确判定「本轮第一个回合开始 / 最后一个回合结束」；②展示哪张手牌由引擎自动挑牌名字数最大的一张，不弹选择；③第 1 轮没有「上一轮」，该分支不参与判定（只按「本轮使用牌数 < X」触发）；④两条件按原文用「或」（任一小于 X 即触发）。
- 族钟毓（`zhongyu_zu`，3 血男魏）：捷谏、惶汗、保族。
  - 捷谏：使用非装备牌指定目标后，若此牌为本回合使用的第 X 张牌（X 为此牌牌名字数），可令其中一名目标角色摸 X 张牌。
  - 实现口径：`noteExpansionCardUsed` 里统计 `usedCardsTurnNoResponse`（只计「使用」，不含打出/响应），累加后等于牌名字数时 `askChooseTarget`（候选为此牌的目标）。因 `askChooseTarget` 是追加，询问排在【闪】响应之后。
  - 惶汗：受到牌造成的伤害后，摸牌名字数张牌、弃已损失体力值张牌；本回合第 2 次发动起复原【保族】。
  - 实现口径：`handleZhongshiDamageHooks` 判定「伤害牌名字数 > 0」（无伤害牌的伤害不触发），确认后 `resolveHuanghan` 摸/弃并累加 `huanghanCount`（按 `turnSerial` 分回合），次数 > 1 时用 `restoreLimitedSkill` 从 `usedLimitedSkills` 移除对应【保族】。
  - 简化说明：弃牌由引擎挑保留价值最低的，不弹选牌。
- 族钟繇（`zhongyao_zu`，3 血男魏）：承启、诫厉、保族。
  - 承启：可将至少两张手牌当任意一张「牌名字数 ≤ X」的基本牌/普通锦囊使用（本回合用过的牌名除外，X 为这些牌的牌名字数之和）；牌名字数等于 X 时令一名角色摸一张牌。
  - 实现口径：出牌阶段主动技（`handleZhongshiActiveSkill` → `handleChengqi`），先校验 ≥2 张手牌并算出 X，再用 `SKILL_ACTIVATE_CONFIRM` + `options` 列出合法牌名（选定后才把实体牌置入弃牌堆，放弃则不消耗）；自指牌名（桃/酒/无中生有）与群体锦囊立即结算，单目标牌名再走 `SKILL_CHOOSE_TARGET` 选目标；结算复用 `useVirtualSlash` / `handleTrickCard(cardIdx = -1)`。
  - 简化说明：①可选牌名只开放【闪】【无懈可击】以外的 5 张基本牌，与延时锦囊以外、引擎入口为单目标的普通锦囊（决斗/火攻/无中生有/过河拆桥/顺手牵羊/南蛮入侵/万箭齐发/桃园结义/五谷丰登）；【借刀杀人】（需两名目标）与【铁索连环】（逐目标结算）未开放；②「令一名角色摸一张牌」默认令自己摸，不弹选人；③「本回合使用过的基本牌或普通锦囊牌除外」用 `usedCardNamesThisTurn` 判定。
  - 诫厉：结束阶段，观看一名角色手牌中牌名字数最大的牌，然后可用其中任意张交换牌堆顶的 Y 张牌中的等量张（Y 为本回合使用过的牌中牌名字数的最大值）。
  - 实现口径：`runEndPhaseSkills` 末尾（励战之前）调 `triggerJieliEnd`，Y 由 `usedCardNamesThisTurn` 的最大牌名字数算出；确认后选观看对象，`applyJieli` 取该角色「牌名字数最大」的手牌与牌堆顶等量交换（目标的手牌置顶、牌堆顶的等量牌进其手牌）。
  - 简化说明：①「观看」只在日志记张数与字数，不公开具体牌名；②交换张数自动取上限 `min(该字数的手牌数, Y, 牌堆数)`，交换哪几张由引擎挑（保留价值最低者先交出去），不弹「任意张」选择。
- 保族（三名各一份，限定技）：当一名同族角色进入濒死状态时，可以令其横置并回复 1 点体力。
  - 实现口径：`enterDyingState` 末尾（仁心询问之后）调 `maybeBaozu`，以 `sameClan` 判同族、`usedLimitedSkills` 判限定技，询问用 `unshift` 插到求桃之前；确认后标记限定技已用、`chainGeneral` 横置、`recoverHp` 回复 1 点（求桃询问在体力 > 0 时自动跳过）。
- 状态位：`shared/src/index.ts` 新增 `yuzhiMarkedCardId`、`yuzhiX`、`yuzhiPrevDraw`、`roundCardsUsed`、`usedCardsTurnNoResponse`、`xieshuDisabledTurn`、`xieshuUsedTurn`、`huanghanCount`、`huanghanTurn`、`chengqiX`、`chengqiName`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `zhongyao_zu`（承启，可选任意张手牌）；诫厉、保族、迂志、挟术、惶汗、捷谏都在既有待响应面板里结算，不需要新按钮。
- AI：权重表补 `zhonghui_zu_*` / `zhongyu_zu_*` / `zhongyao_zu_*`，抓将梯度补三名武将；决策上——迂志体力 > 1 时选雷电伤害（保【保族】）、挟术已受伤且手牌够付代价才发动、惶汗必发动、保族对同族必发、诫厉看手牌最多的自己人、承启按「桃 > 无中生有 > 决斗 > 顺手牵羊 > 过河拆桥 > 火攻 > 杀 > …」挑牌名并优先打残血敌人，出牌阶段有 3 张以上手牌时会主动发动承启。
- 己方检查：`_checks.ts` 新增「族钟氏（2026-11-14）」20 条，覆盖牌名字数表、迂志的标记/摸牌/弃置/二选一与雷电伤害、挟术的询问与横置换牌、惶汗的两段结算与第 2 次复原【保族】、保族的濒死询问/横置回血/限定技标记、捷谏的「第 X 张牌」询问与令目标摸牌、诫厉的询问/选人/交换牌堆顶、承启的牌名字数限制/选目标/等值摸牌。
- 汇总：`tsc -b` 0 错误，`npm run check` 1060 条全部通过（基线 1033 → 1060）。
- 遗留：`generals.ts` 里族钟会的技能名写作「抉术」、族钟毓的写作「慑汗」（原文为「挟术」「惶汗」），按「不改 generals.ts 技能文字」的约束未动，只有 id 是正确的（`zhonghui_zu_xieshu` / `zhongyu_zu_huanghan`）。

## 2026-11-14 族王氏（族王浑 / 族王沦 / 族王广）

本轮只补技能：三名武将的定义、原画（`public/generals/`，已登记到 `generalImages.ts`）、乱斗池（+3，共 199）、定位表均由上一轮完成，未改动。三名武将共用宗族技【中流】（`wangling_zu_zhongliu`），沿用族王凌已有的实现，未重复注册。

- 族王浑（`wanghun_zu`，3 血男魏）：抚循、沉雅、中流。
  - 抚循：出牌阶段限一次，选择获得一名其他角色一张手牌，或交给一名其他角色一张手牌；若其手牌数与你相同且于本阶段仅以此法变化过，可将一张牌当任意一张基本牌使用。
  - 实现口径：主动技走 `handleUseSkillImpl` 的 `wanghun_zu_fuxun`（`startFuxun`），先按「有牌可拿 / 有牌可给」生成选项（`SKILL_ACTIVATE_CONFIRM` + `options: fuxun_gain / fuxun_give`），再选人（`wanghun_zu_fuxun_target`）。获得一张手牌由引擎随机取；交出时弹 `wanghun_zu_fuxun_give`（`SKILL_PICK_CARD`）选牌。两种方式结算后都调用 `offerFuxunConvert` 判定转化条件：转化询问 `wanghun_zu_fuxun_convert` 提供【杀】（受伤时另有【桃】）与【酒】，选定后从手牌挑一张作为代价（`wanghun_zu_fuxun_convert_cost`），【酒】直接醉、【桃】直接回复，【杀】再选一名攻击范围内的目标并 `useVirtualSlash`（代价牌置入弃牌堆）。
  - 简化说明：①「本阶段仅以此法变化过」用阶段开始时的手牌数快照（`phaseStartHandCount`）近似——要求双方当前手牌数相等、且你相对快照 +1 / 对方 -1（给对方牌时相反）；阶段内还有摸牌/弃牌等变化时不会误触发，但若有与本法张数相同、方向相反的其他变化则无法区分；②【杀】只受距离限制，按普通【杀】结算。
- 族王沦（`wanglun_zu`，3 血男魏）：求心、简远、中流。
  - 求心：出牌阶段限一次，令一名其他角色选择【杀】或普通锦囊牌；若如此做，当你对其使用的下一张该类型牌结算结束后，视为对其使用一张另一类牌（声明【杀】→任意普通锦囊；声明锦囊→【杀】）。
  - 实现口径：主动技走 `wanglun_zu_qiuxin`（`startQiuxin`）→ 选目标（`wanglun_zu_qiuxin_target`）→ 目标本人二选一（`wanglun_zu_qiuxin_choice`，选项 `qiuxin_slash / qiuxin_trick`），把 `qiuxinTargetIndex` 与 `qiuxinDeclared` 记在使用者身上。命中判定在 `triggerUseCardResolvedHooks` 开头的 `maybeQiuxinResolve`：此牌目标包含约定目标且类别匹配时清空记录，并压一条 `wanglun_zu_qiuxin_reward`。声明【杀】时提供【过河拆桥】/【决斗】/【顺手牵羊】三选一（`reward_trick:*`），声明锦囊时提供【杀】（`reward_slash`，`useVirtualSlash`）。
  - 简化说明：①「任意一种普通锦囊牌」只开放引擎已有的单目标普通锦囊（过河拆桥/决斗/顺手牵羊），视为使用会经过无懈可击窗口，并遵守【帷幕】【空城】与「无牌可弃」的校验；②判定在牌的结算钩子末尾触发（与其他「结算结束后」技能同一时机），无持续时间限制——约定一直保留到打出匹配牌或目标阵亡。
- 族王广（`wangguang_zu`，3 血男魏）：离论、见机、中流。
  - 离论：出牌阶段限一次，重铸两张牌名相同的牌（每种牌名每回合限一次），然后可以使用其中一张。
  - 实现口径：主动技走 `wangguang_zu_lilun`（`startLilun`）→ 选两张同名牌（`wangguang_zu_lilun_pick`，候选牌已按「未在本回合重铸过的牌名」过滤）→ `resolveLilunRecast` 校验牌名相同且本回合未用过后弃两张、摸两张，并记录到 `lilunNames` / `lilunTurn`，随后压 `wangguang_zu_lilun_use` 提供「使用其中一张」。使用走 `useLilunCard`：把牌从弃牌堆取回手牌，依次尝试对其他每名存活角色、自己、无目标三种方式 `dispatchCardUse`；【杀】类临时 +1 次数配额并在尝试后还原；最终未能使用则放回弃牌堆。
  - 简化说明：「然后你可以使用其中一张」的选目标由引擎按固定顺序尝试（先敌方/其他角色，再自己，最后无目标），不在界面额外弹选人；装备牌/【闪】这类无法主动使用的牌会被回收到弃牌堆。
  - 见机（限定技）：一名角色的回合结束时，若与其相邻的角色本回合未使用过牌，你可以与其各摸一张牌；若未成为过【杀】或【决斗】的目标，你可以视为使用一张【杀】。
  - 实现口径：`turn-manager.finishTurn` 在承诏之后、标记 `hasActed` 之前调 `triggerJianjiTurnEnd`，按回合角色的相邻存活座位（`adjacentAliveIndices`，环形、跳过阵亡）检查 `usedCardTurnSerial` / `targetedBySlashDuelTurn` 是否等于本回合序号；满足任一项即给每名持【见机】的存活角色压确认询问（`wangguang_zu_jianji`，`jianjiTurnIndex` 记录回合角色座位）。确认后 `resolveJianji` 标记限定技已用：对每个「本回合未使用过牌」的相邻角色，双方各摸一张（相邻者恰为自己时只摸一张）；再对第一个「本回合未成为【杀】/【决斗】目标」的其他相邻角色 `useVirtualSlash`。
  - 简化说明：①「未使用过牌 / 未成为目标」按全局回合序号记录（`dispatchCardUse` 与 `useVirtualSlash` 写入），不区分主动使用与响应打出；②摸牌与视为【杀】两项按原文一并结算（不额外二选一），视为【杀】仍受距离与响应限制。
- 沉雅（族王浑）/ 简远（族王沦）：当一名角色发动「出牌阶段限一次」的技能后，可令其重铸任意张牌名字数为 X 的牌（X 分别为其手牌数 / 本阶段使用的牌数）。
  - 实现口径：`handleUseSkill` 在主动技成功结算后调 `triggerJianyuanChenya`，用 `getSkillDefById` 判断该技能是否为主动技（`type === ACTIVE` 或 `trigger === ACTIVE`）。对每名持【沉雅】/【简远】的存活角色，若技能发动者的手牌里存在牌名字数恰为 X 的牌，则 `askSkill(..., immediate = false)` 询问（排在队列末尾）；确认后由技能发动者选牌（`wanghun_zu_chenya_pick` / `wanglun_zu_jianyuan_pick`，候选为该字数的牌）重铸等量张。
  - 简化说明：①X 在询问时取快照；②「任意张」上限为所有符合条件的牌（`count = candidates.length`），可全选；重铸牌由 `card-name-length.ts` 的 `cardNameLength` 判定字数。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `phaseStartHandCount`、`qiuxinTargetIndex`、`qiuxinDeclared`、`lilunNames`、`lilunTurn`、`usedCardTurnSerial`、`targetedBySlashDuelTurn`（均可选、带中文注释）；`beginActionPhase` 为全场角色写 `phaseStartHandCount`。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `wanghun_zu`（抚循）、`wanglun_zu`（求心）、`wangguang_zu`（离论）；其余询问都在既有待响应面板里结算，不需要新按钮。
- AI：权重表补 `wanghun_zu_*` / `wanglun_zu_*` / `wangguang_zu_*` / `wangling_zu_zhongliu`；抚循优先拿手牌最多的敌人（交给队友时挑手牌最少的），求心挑最值得压制的敌人，离论在有未重铸同名牌对时发动并自动选两张价值最低的同名牌；沉雅/简远自动确认；目标选择的决策按「敌人优先、手牌/体力」排序。
- 己方检查：`_checks.ts` 新增「族王氏（2026-11-14）」25 条，覆盖抚循的获得/交出与转化条件（含转化【酒】）、求心的目标声明与奖励视为【过河拆桥】、离论的重铸/使用/每牌名每回合限一次、见机的限定询问/各摸一张/视为【杀】、沉雅与简远的触发与字数校验。
- 汇总：新增代码 `tsc -b` 0 错误（仅剩未跟踪的临时文件 `src/engine/_probe-tmp.ts` 既有报错）；主检查脚本 830 条、`npm run check` 全部脚本合计 1084 条全部通过。

## 2026-11-14 族吴苋 / 族荀采 / 族荀谌

本轮给族吴苋（`wuxian_zu`，已有移荣/贵相）补【穆荫】，新增族荀采（`xuncai_zu`）、族荀谌（`xunchen_zu`）两名武将（乱斗池 +2，共 201）；原画已登记到 `generalImages.ts`，定位表分别记为 `burst` / `control`，标签记为 `damage + core` / `control + core`。另外补上了上一批遗漏的族王广（`wangguang_zu`）定义——此前 `BRAWL_POOL_IDS`、定位表、AI、自检都已引用该 id，但 `GENERALS` 中没有定义，构建本地对局时 `getGeneralById` 返回 undefined 会直接抛错。

- 族吴苋（3 血女蜀）：穆荫。
  - 穆荫：回合开始时，可以令一名手牌上限不为全场最大的同族角色手牌上限 +1。
  - 实现口径：`turn-manager.runTurnStart` 在准备阶段询问队列最前面调 `triggerMuyinTurnStart`；候选为存活同族（`sameClan`）且当前 `getHandLimit` 小于全场存活角色最大值的角色（含自己）。选定后累加 `muyinBonus`，`getHandLimit` 把 `muyinBonus` 计入；结算后用 `continueFromPrepPhase` 继续准备阶段（若后面还有其它准备阶段询问，它会自行等待）。
  - 简化说明：「不为全场最大」按当前手牌上限比较，加成可叠加；没有候选时不询问，放弃则不加成。
- 族荀采（`xuncai_zu`，3 血女魏）：烈誓、点盏、还阴、蹈节。
  - 烈誓：出牌阶段，选择一项执行：1.废除判定区并受到 1 点火焰伤害；2.弃置所有【闪】；3.弃置所有【杀】。然后令一名其他角色在其余两项中选择一项执行。
  - 实现口径：主动技 `handleXunZuActiveSkill` → `startLieshi`（`SKILL_ACTIVATE_CONFIRM`，`options` 为三项）。①清空判定区、置 `abolishedJudgeZone = true`，并以无来源 `dealDamage(..., { nature: 'fire' })` 造成 1 点火焰伤害；②③把对应手牌全部置入弃牌堆。随后 `continueLieshi` 用 `SKILL_CHOOSE_TARGET` 选其他角色，再给目标压一条 `xuncai_zu_lieshi_choice`，其选项只含剩余两项。
  - 简化说明：原文对目标只写「选择其他两项中的一项」，实现按官方口径让目标**执行**所选项；判定区已废除后仍可再选①（只再受 1 点火焰伤害）。
  - 点盏（锁定）：每轮第一次使用一种花色的牌后，依次横置此牌的唯一目标、重铸此花色的所有手牌；若两项均执行则摸一张。
  - 实现口径：`maybeDianzhan` 挂在结算钩子上，用 `dianzhanRound`（= `state.roundSerial`）与 `dianzhanSuits` 记录本轮已触发的花色。目标唯一时 `chainGeneral` 横置（已横置也算“执行”）；然后把该花色手牌全部置入弃牌堆并摸等量牌，两项都执行时再摸一张。
  - 简化说明：②视为总能执行（没有该花色手牌时重铸 0 张），因此奖励摸牌实际只取决于横置一项是否成立。
  - 还阴（锁定）：进入濒死状态时，将手牌摸至四张。
  - 实现口径：`enterDyingState` 在记录濒死日志之后、求桃询问之前结算，手牌不足 4 张时摸到 4 张。
  - 蹈节（锁定）：每回合第一次使用非伤害普通锦囊牌结算结束后，选择一项：1.失去 1 点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 实现口径：`maybeDaojie` 已泛化为识别任意 `*_daojie`（族荀攸沿用同一实现）；排除伤害类普通锦囊（`DAOJIE_DAMAGE_TRICKS`），按 `daoJieTurn === turnSerial` 限每回合一次。选项优先提供「失去【蹈节】自身」，没有其它锁定技时只给自身。获得此牌的结算在响应 case 里：从弃牌堆取回，交给第一个拥有 `*_daojie` 的存活同族；没有同族时自己收回。
  - 简化说明：「失去哪个锁定技」由引擎自动选择（优先【蹈节】），「交给哪名同族」也自动取第一名符合条件的角色，均不弹选择。
- 族荀谌（`xunchen_zu`，3 血男魏）：三恇、卑势、蹈节（同为通用宗族技实现）。
  - 三恇（锁定）：每轮首次使用一种类别的牌后，令一名其他角色交给你至少 X 张牌并获得你使用的牌（X 为其满足的条件数：场上有牌、已受伤、体力值小于手牌数）。
  - 实现口径：`maybeSankuang` 用 `sankuangRound` / `sankuangCategories` 按轮记录已触发的牌类别（基本牌/锦囊/装备），`SKILL_CHOOSE_TARGET` 选其他角色；`resolveSankuang` 用 `sankuangConditionCount` 计算 X（装备区/判定区有牌、已受伤、体力小于手牌数），目标交出 `min(X, 手牌数)` 张保留价值最低的牌，然后从弃牌堆（若不在弃牌堆则从使用者装备区）取回所用牌交给目标。
  - 简化说明：交哪几张由引擎自动挑最低价值手牌；「场上有牌」按目标装备区 + 判定区有牌理解；X 为 0 时不交牌但仍结算「获得所用牌」。
  - 卑势（锁定）：第一次发动「三恇」选择的角色失去最后的手牌后，回复 1 点体力。
  - 实现口径：`resolveSankuang` 在**首次**三恇结算时永久记录目标与交牌前手牌数（`beishiDesignated` / `beishiChosenIndex` / `beishiWatchHandCount`）；`syncCardState` 末尾的 `maybeBeishi` 观测到该角色手牌由 >0 变 0 时立即回复 1 点，但不清除点名，之后再次失去最后手牌仍可触发。
  - 简化说明：点名与轮次无关、跨轮保留；目标阵亡只停止观测，不重新点名；回复自动结算不弹询问；目标若在交牌瞬间失去最后手牌也能触发（先记快照再交牌）。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `muyinBonus`、`dianzhanSuits` / `dianzhanRound`、`sankuangCategories` / `sankuangRound`、`beishiDesignated` / `beishiChosenIndex` / `beishiWatchHandCount`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `xuncai_zu`（烈誓）；穆荫、点盏、还阴、蹈节、三恇、卑势都在既有待响应面板里结算，不需要新按钮。
- AI：`SKILL_WEIGHTS` 补 `wuxian_zu_muyin`、`xuncai_zu_*`、`xunchen_zu_*`；蹈节在体力 ≤2 时选择失去锁定技、否则失去体力；烈誓的使用者与目标都按「零代价优先（没有闪/杀就弃对应的牌）→ 体力充足时废除判定区」决策；三恇选敌方手牌最多者；出牌阶段有零代价烈誓选项、或体力 ≥3 且判定区未废除时会主动发动烈誓。
- 己方检查：`_checks.ts` 新增「族吴苋 / 族荀采 / 族荀谌（2026-11-14）」25 条，覆盖穆荫的候选过滤与上限 +1、烈誓两侧的三选一/弃牌/废除判定区与火焰伤害、点盏的横置/重铸/每轮每花色一次、还阴摸至四张、蹈节的失去体力与同族收牌及每回合一次、三恇的 X 计数/收回所用牌/类别每轮一次、卑势的回血。
- 汇总：`tsc -b` 0 错误，`npm run check` 主脚本 855 条、全部脚本合计 1109 条全部通过（基线合计 1084 → 1109）。

## 2026-11-14 界顾雍 / 界甄姬技能改写

按新规则改写两名界将的技能描述与实现，不新增武将、不改将池。

- 界顾雍（`guyong_jie`）：
  - 慎行：出牌阶段，你可以弃置两张牌，摸一张牌。
  - 实现口径：删除界版「限体力值次」的次数检查与「颜色不同摸两张」分支，与基础顾雍的行为完全合并——固定弃 2 张摸 1 张，不限次数（`skillsUsedThisTurn` 只做记录）。
  - 秉壹：每阶段限一次，当你的牌因弃置而置入弃牌堆后，你可以展示所有手牌，若这些牌颜色均相同，你与至多手牌数名角色各摸一张牌。
  - 实现口径：改为 `ON_DISCARD` 触发，挂在既有的弃置总钩子 `maybeZongxuan` 上（内部新增 `maybeBingyiDiscard`），因此弃牌阶段、过河拆桥/顺手牵羊/寒冰箭、`removeCardFromHandOrEquip` 等所有「因弃置进弃牌堆」的路径都会询问。用 `bingyiPhaseKey = 回合序号:阶段` 做每阶段一次；询问时按弃置后的手牌判定颜色，候选排除自己，`maxPicks` = 当前手牌数，响应后自己与所选角色各摸 1 张（可选 0 名，自己仍摸 1）。不再在结束阶段静态检查，`turn-manager` 的结束阶段秉壹块只保留基础顾雍。
  - 简化说明：X 按弃置后的手牌数取上限，且「你与至多X名角色」理解为「自己固定摸 1，再选至多 X 名其他角色各摸 1」；空手牌不触发。
- 界甄姬（`zhenji_jie`）：
  - 洛神：准备阶段，你可以进行判定，并获得生效后的判定牌，然后若你本次获得的牌颜色均相同，你可以重复此流程；你的手牌上限 +X（X 为你本回合因「洛神」获得的牌数）。
  - 倾国：你可以将一张黑色牌当【闪】使用或打出（沿用共享的 `zhenji_qingguo`，无实现改动）。
  - 实现口径：抽出 `resolveLuoshenJudge` 统一「准备阶段直接判定」与「鬼才/缓释介入后由 `performSkillJudge` 结算」两条路径。界版总是获得生效后的判定牌（不再要求黑色），用 `luoshenTurn` / `luoshenGainedCount` / `luoshenColors` 记录本回合洛神所得牌的颜色序列；牌堆非空且颜色序列全同时才继续询问 `zhenji_luoshen_continue`。手牌上限通过 `handLimitDelta` 每获得一张 +1（下个回合开始时由回合初始化清零），即「本回合因洛神获得的牌数」。
  - 基础甄姬保持原逻辑：仅黑色判定获得，红色停止并走【天妒】，不增加手牌上限。
- 界面：`ACTIVE_SKILLS_FOR` 修正 `guyong` 慎行描述（原描述误写成界版旧效果），并新增 `guyong_jie`（慎行，无次数限制）。
- AI：秉壹沿用目标处理器，AI 选友方至多 `maxPicks` 名；慎行的出价逻辑（手牌 ≥5 时弃两张最废牌）不变。
- 己方检查：`_checks.ts` 新增「界顾雍 / 界甄姬（2026-11-14）」21 条，覆盖慎行无次数限制且固定摸 1、秉壹的弃置触发/每阶段一次/放弃后同阶段可再次询问/候选与上限/自己与目标各摸 1/非弃牌阶段不推进回合/弃牌阶段放弃后结束回合/颜色不同不触发/结束阶段不再触发、界洛神的获得红牌/同色连判/异色停止/上限 +X、基础顾雍结束阶段秉壹保留、基础洛神的红停黑得且不加上限。
- 汇总：`tsc -b` 0 错误，`npm run check` 主脚本 878 条、全部脚本合计 1185 条全部通过。

## 更早的批次说明（原 generals.ts 中的注释）
