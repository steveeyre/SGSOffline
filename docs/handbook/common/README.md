# common/ — 通用逻辑卡（人读）

跨武将复用的通用操作逻辑，一个主题一张卡（给牌、补牌、过牌与牌差、直伤、集火、杀与命中、多刀、锦囊、控制、装备、判定、留牌防御、回复生存、手牌管理、卖血、转化、响应、队友协作、牌序、残局、蓄爆、模式、技能发动）。本目录由 `client/scripts/gen-general-handbook.mjs` 生成，不要手改。

## 文件用途

- `<topic>.md`：主题卡，含 frontmatter（id/title/status/sourceHash）、核心口径、已内化通用口径、自动断言建议（开发项）、关联的已生成武将卡链接；
- 主题清单与关联数量以 `../manifest.json` 的 `commonDocs` 为准；
- 与 `../generals/` 的分工：通用判断按主题复用，具体技能机制只看 `../generals/<memberId&memberId>.md`（技能文本以 `client/src/engine/generals.ts` 为准）。

## 相关文件

- 对应结构化数据：`../data/common/<topic>.json`；
- 目录总览：`../README.md`；重生成：`cd client && npm run handbook:gen`；校验：`npm run handbook:check`。
