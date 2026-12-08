# 塔防 P6 打磨：存档迁移 / 日志与战斗记录 / 音效动画（2026-12-08）

P6 打磨四项里「失败重开」早前已完成（结果页「重开一局」会 `clearTdSession()`），这次补另外三项。
规则与数值未动，只改会话存档、页面展示和表现层。

## 1. 存档版本迁移

- 存档从"缺字段就地补默认"改成显式版本化：`TdSession.schemaVersion`，当前版本
  `TD_SESSION_VERSION = 2`；读档统一走纯函数 `migrateSessionPayload(raw)`。
- 迁移规则：v1（没有 `schemaVersion`）按 v2 处理——补 `chest / shop / shopBought / publicDeck`、
  难度夹到 0–5、`log` 补空表、`records` 补空表；缺 `run.map` 直接返回 null；
  `schemaVersion` 比当前新时返回 null（拒绝降级覆盖，旧 key 也不动，免得丢数据）。
- key 从 `sgsoffline.towerDefenseRun.v1` 换成 `sgsoffline.towerDefenseRun`，旧 key 列进
  `TD_SESSION_LEGACY_KEYS`：读到旧 key 时迁移、写到新 key、随后删旧 key；`clearTdSession` 两个 key 一起清。
- 页面不需要知道版本，`loadTdSession()` 返回的一定是当前结构。

## 2. 日志与战斗记录页

- 每场单层战斗在开打前拍快照（环 / 轮 / 层 / 我方人数 / 敌方星级和 / 帅旗耐久），结算回写后
  追加一条 `TdFloorRecord`（含打完是否清空、打完帅旗耐久），由 `td-session.recordFloorBattle` 写入，
  上限 `TD_RECORD_LIMIT = 40` 条，只留最近的。
- 塔防页新增两块展示：
  - 「完整日志」：原来的 `.td-log` 仍显示最近 8 条，超过 8 条时多一个可展开的 `details`，按时间顺序列全部；
    战场视图读 `field.log`，地图视图读 `run.log`。
  - 「战斗记录」：可展开列表，每行"环 · 轮 · 层 / 几打几星 / 清空或未清空 / 帅旗耐久"，
    清空行左侧绿条、未清空红条；战场视图与地图视图都能看到（收环后也能回看）。
- 战斗记录随存档走，刷新页面不丢。

## 3. 动画与音效接入

- 音效统一走 `src/audio/sfx.ts`（`playSfx` / `playResultSfx`，受设置里的静音开关控制）：
  - 部署武将成功 → `play`，失败 → `click`；
  - 术法 / 战法 / 装备 / 额外手牌生效 → `play`，技能 → `skill`；
  - 选将、选分支、开商店、开宝箱 → `draw` / `click`；营地回耐久 → `heal`；
  - 收轮敌袭：这一轮掉旗 → `damage`，否则 → `tick`；
  - 单层结算：掉旗 → `damage`，没掉 → `heal`；本环清空 → `playResultSfx('win')`，帅旗失守 → `lose`。
- CSS 只补两处瞬时反馈，不做逐帧动画：日志行淡入（`td-log-in`）、单位出现（`td-pop`），
  主按钮与卡牌操作按钮按下时缩放并提亮。

## 4. 验证

- `npx tsc --noEmit` 无错；`npm run build` 通过（32.9 秒，含 CSS 打包）。
- `_checks-td-run.ts` 新增 `[存档迁移：版本号与缺字段补默认]` 9 条：v1 迁移到当前版本、缺字段补默认、
  公有牌堆补标准牌堆、记录补空表、难度保留、版本超前返回 null、没有地图返回 null、
  记录超上限只留最近一批、记录能随存档读回。
- `npm run check -- TowerDefense` 11 片全过（178.9 秒）。

## 5. 仍未完成

- 界面手工验收（交接文档 §2.4）仍是"未做"：这次新增的完整日志 / 战斗记录面板 / 音效，
  需要在同一次人工走查里一起确认（重点：刷新后战斗记录还在、静音开关能关掉塔防音效）。
- 术法进阶强度、难度 4 / 5 的实际难度仍缺强策略样本，见 `2026-12-07-tower-defense-p6-calibration.md`。
