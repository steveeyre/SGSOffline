# 2026-12-25 武将操作手册试点

## 目标

按「技能卡 + 武将组合卡 + 可执行断言」三层方案，先落地可生成的手册骨架与 20 将试点，验证「不从零逐将手写」的流水线。

## 实施

- 新增 `client/scripts/gen-general-handbook.mjs`：
  - esbuild 载入 `GENERALS`、将池、`GENERAL_ARCHETYPE_LIST`；
  - 扫描 `src/engine` / `src/modes` / `checks` 的实现、AI 与检查引用；
  - 推导变体/基武将关系、共享技能、审校优先级与待审校问题；
  - 生成 Markdown + JSON + manifest + catalog；
  - 支持 `annotations/<id>.json` 合并作者确认规则。
- 新增 `handbook:gen` / `handbook:check` 脚本（client 与根 package 转发）。
- 试点 20 将覆盖 8 个主分类及经典/复杂/变体将：郭嘉、刘备、小乔、张辽、黄盖、司马懿、华佗、界陈群、胡班、星董卓、SP于禁、势诸葛亮、SP关平、界荀攸、界曹节、SP郭嘉、谋赵云、闪陆逊、许劭、张角。
- 产物在 `docs/handbook/`：20 张技能组武将卡（覆盖 30 名武将/形态）、23 张通用逻辑卡（`common/*.md` + `data/common/*.json`）、`manifest.json`、`catalog.json`、`README.md`；manifest/catalog 覆盖当前 `GENERALS` 全量（575 将，520 个技能组）。
- 合并规则调整：不再为单个技能（如“郭嘉的遗计”）单独建 md，改为同技能组的武将及变体合并一张卡——郭嘉 + 界郭嘉共写 `generals/guojia&guojia_jie.md`；谋郭嘉、SP郭嘉因技能组不同各自成卡，只在卡内列出“同族其他技能组”链接。分组依据：同名家族内按技能基 id 集合是否相交聚类。
- 文件名调整：技能组卡与数据文件名包含组内全部武将 id（以 `&` 连接、无空格），便于按任意成员检索；旧短名文件（如 `guojia.md`、`xunyou_jie.md`）在生成时清理。
- 通用逻辑扩充到 23 张：原 6 张（给牌、补牌、直伤、集火、留牌与防御、控制与拆牌）之外，新增过牌与牌差、杀与命中、多刀与连杀、锦囊使用、装备与距离、延时锦囊与判定、回复与生存、手牌管理与弃牌、卖血与受伤收益、转化与虚拟牌、响应与无懈、目标选择与队友协作、牌序与动作顺序、残局与斩杀、蓄爆与节奏、模式与主公技、技能发动与代价。武将卡按技能/流派/触发条件自动链接，并列出关联的已生成武将卡。
- 作者规则按层级写入：`annotations/<generalId>.json`（形态）/ `annotations/groups/<groupId>.json`（技能组共用）/ `annotations/common/<topic>.json`（通用逻辑）。
- 设计口径见 [docs/design/ai-general-handbook.md](../../design/ai-general-handbook.md)。

## 验证

- `cd client && npm run handbook:gen`：生成 20 张技能组武将卡（覆盖 30 名武将/形态）+ 23 张通用逻辑卡，退出码 0；旧逐将/逐技能/旧短名文件已清理。
- `cd client && npm run handbook:check`：通过，20 张技能组武将卡、23 张通用逻辑卡、catalog 575 将、源哈希全部最新。
- `cd client && npm run check -- doc-links`：通过（组卡、通用逻辑卡、README 相对链接全部可解析）。
- 临时目录验证 `annotations/guojia.json` 合并：`status`、`confirmedRules` 均写入生成卡。
- 本次未改 AI / 引擎行为，未自动提交。