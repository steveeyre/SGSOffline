/**
 * 技能包统一加载点（P2）。
 *
 * 背景：技能包的登记发生在模块求值，漏加载的症状是「武将永远白板」。过去每个可能被单独加载的
 * 入口都自己把整包列表 import 一遍——`skill-asks` / `skill-hooks` / `respond` 等 15 个文件
 * 合计 601 行纯副作用 import，同一个包最多被 24 个文件重复加载（体检 §3.2）。
 *
 * 现在：这一批文件只 import 本文件一次，由这里按固定顺序 import 全部需要的技能包。
 * 只有本文件与 `game-actions/index.ts` 允许副作用 import 技能包（`_import-guard-check` 与
 * `_skill-packages-check` 各有一条断言看守）。
 *
 * 顺序要求：这里列的顺序即求值顺序。调整顺序前先跑 `npm run check` 与 `npm run check:selfplay:fast`，
 * 因为技能包在模块求值时就会往 `skill-registry` 登记响应，个别包还会在顶层读别的包导出的常量。
 */
import './bianyue-skills'
import './brawl10-skills'
import './brawl11-skills'
import './brawl12-skills'
import './brawl13-skills'
import './brawl15-skills'
import './brawl16-skills'
import './brawl17-skills'
import './brawl18-skills'
import './brawl19-skills'
import './brawl2-skills'
import './brawl20-skills'
import './brawl21-skills'
import './brawl22-skills'
import './brawl23-skills'
import './brawl24-skills'
import './brawl26-skills'
import './brawl3-skills'
import './brawl4-skills'
import './brawl5-skills'
import './brawl6-skills'
import './brawl8-skills'
import './brawl9-skills'
import './caomao-sp-skills'
import './caoren-skills'
import './chengong-sp-skills'
import './classic-extra-skills'
import './huatuo-sp-skills'
import './jianggan-sp-skills'
import './liubei-sp-skills'
import './liufeng-sp-skills'
import './lvboshe-skills'
import './mifang-skills'
import './new-brawl-skills'
import './rogue-skills'
import './shenpei-skills'
import './wangji-jie-skills'
import './wenqin-kuangao'
import './wenqin-skills'
import './xiahourong-skills'
import './xingganning-skills'
import './xusheng-skills'
import './yanfuren-skills'
