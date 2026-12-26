# 音频素材说明（来源：QSanguosha2026-11）

本目录下的 `.ogg` 全部取自 `C:\softwares\games\QSanguosha2026-11\audio`。
浏览器可直接播放，运行时 URL 为 `/audio/<子目录>/<文件名>.ogg`（Vite public 根目录）。

> **2026-12 补充**：`skill/` 与 `death/` 下新增了一批 `.mp3`，来自三国杀OL官方资源直链（经 BWIKI 收录的 `web.sanguosha.com/.../voice/spell/...` 抓取），用于补齐 QS 素材缺失的技能/阵亡台词；`voice.ts` 会按「同名 `.ogg` 优先、`.mp3` 兜底」探测，并对阵亡/胜利按同角色变体前缀与本体回退（如 `xuhuang_xing` → `xing_xuhuang.ogg`、`zhaoyun_jing` → `zhaoyun.ogg`）。技能候选在通用前缀之后还会尝试 `skill/<完整 skillId><n>.mp3`，供官方按技能原 id 命名的补全文件精确命中（如 `shixie_bili1.mp3`、`zhujun_shan_jujiang1.mp3`）。2026-12-26 补入的阵亡文件有 `death/diaochan_sp.mp3`、`death/wukuang.mp3`、`death/lukang_zu.mp3`、`death/caojie_jie.mp3`、`death/zhangchangpu.mp3`、`death/huangyueying_mou.mp3`；技能文件有 `lukang_zu_xiubei1/2.mp3`、`lukang_zu_gucheng1/2.mp3`、`zhangchangpu_shenshen1/2.mp3`、`machao_mashu1.mp3`、`zhujun_shan_jujiang1/2.mp3`、`shixie_bili1/2.mp3`。BWIKI 其余新武将页没有可下载语音，胜利语音仍只有 QS 的 38 个文件。完整武将-技能-台词对照与覆盖率见 `docs/general-voices/general-skill-voice-lines.md`。

本项目只使用以下四类：

| 类别 | 目录 | 说明 |
|------|------|------|
| 牌音效/出牌语音 | `card/`、`equip/` | 使用、打出、装备牌时的声音 |
| 技能台词 | `skill/` | 技能发动时的武将语音 |
| 阵亡台词 | `death/` | 武将阵亡语音 |
| 胜利台词 | `win/` | 武将获胜语音（覆盖极少，见下） |

`system/`（界面音效、受伤、胜负、BGM）与 `system/BGM/` 当前不需要，保留作后续 UI 素材，映射时可忽略。

## 1. 目录与文件数量

| 目录 | 文件数 | 内容 | 是否使用 |
|------|--------|------|----------|
| `card/male/` | 66 | 男性武将出牌/响应牌时的配音（文件名 = QS 牌 id） | 是 |
| `card/female/` | 66 | 女性武将出牌/响应牌时的配音 | 是 |
| `card/common/` | 83 | 通用牌类别音效 + 扩展/皮肤/模式变体语音 | 部分（见 §3.2） |
| `equip/` | 16 | 装备牌音效 | 是 |
| `skill/` | 7311 | 技能台词，文件名 = QS 技能 id / OL 技能 id / 完整 skillId + 句号（含 QS `ogg` 与官方补全 `mp3`） | 是 |
| `death/` | 1782 | 阵亡台词；其中 10 个 `bgm_*` 不是台词（含 QS `ogg` 与官方补全 `mp3`） | 是（排除 `bgm_*`） |
| `win/` | 38 | 胜利台词，只覆盖少数武将 | 是（必须做存在性检查，支持同角色变体回退） |
| `system/` | 42 | 界面音效、受伤音、胜负音、判定、BGM 等 | 否（备用） |
| `system/BGM/` | 4 | 背景音乐 | 否 |

## 2. 命名规则

- 技能：`<QS技能id><n>.ogg`，`n` 从 1 开始；只有一句时可能没有数字，形如 `<QS技能id>.ogg`。
  例：`jianxiong1.ogg`、`jianxiong2.ogg`、`danji.ogg`。
- 阵亡：`<武将id>.ogg`，如 `caocao.ogg`。
- 胜利：`<武将id>.ogg`，如 `caocao.ogg`。
- 牌：`<QS牌id>.ogg`，如 `slash.ogg`、`ex_nihilo.ogg`。
- 装备：`<QS装备id>.ogg`，如 `axe.ogg`、`eight_diagram.ogg`。
- 特殊前缀（扩展包/皮肤/模式/旧版变体，不是基础 id）：
  `bgm_`、`cs_`、`hzg_`、`hzg2_`、`jl_`、`yj_`、`zd_`、`_kecheng_`、`_ov_`、`mobile`、`mobilebs_`、
  `mobilesp_`、`ov_`、`ovhuan_`、`ovhuan2_`、`ny_`、`ny_10th_`、`nos`、`ollongdan` 等。
  这些可作候选，但必须逐条核对文本或试听，不能默认与基础 id 同义。
- `@recast.ogg` = 重铸，`@tiesuo.ogg` = 铁索连环，在 `card/male|female/` 下。
- 文件名区分大小写（存在 `Ivxin1.ogg` 这类非全小写文件）；匹配时按精确文件名，不要自行小写化后拼路径。

## 3. 映射规则

### 3.1 技能台词（priority）

SGSOffline 的技能 id 形态为 `<武将id>[_jie|_jing|_mou|...]_<技能基名>`，例如
`caocao_jianxiong`、`caocao_jie_jianxiong`、`guojia_yiji`、`zhaoyun_longdan`。
QS 的技能 id 不带武将前缀，且变体用前缀区分。

映射步骤：

1. 在 `client/src/engine/generals.ts` 找到该武将条目的 `skills[].id` 与技能文本（文本是权威）。
2. 去掉武将 id 和变体中缀，得到技能基名，如 `jianxiong`。
3. 在 `public/audio/skill` 查找候选，按以下顺序尝试：
   - 基础：`jianxiong*.ogg`
   - 旧版/经典：`nosjianxiong*.ogg`
   - 界/十周年：`tenyearjianxiong*.ogg`（QS 的 `JXTPPackageLines.lua` 用 `tenyear*` 键）
   - 谋：`moujianxiong*.ogg`
   - OL：`ollongdan*.ogg` 等 `ol` 前缀
   - SP：`sp*`、`mobile*`
   - 其他：`ny_10th_*`、`_ov_*`、`_kecheng_*` 等
4. 用源仓库的文本表核对（见 §4）：
   `lang/zh_CN/Audio/*PackageLines.lua` 中 `["$<技能id><n>"] = "台词"`。
5. 若变体没有对应语音：
   - 语义与基础技能一致 → 回退基础技能音频；
   - 语义不同 → 不播放（静音），不要拿别的技能凑。
   - `_jing`（竞）属于 SGSOffline 自有平衡变体，通常没有 QS 对应语音，优先回退基础技能。

示例：

| SGSOffline skillId | 候选文件 |
|--------------------|----------|
| `caocao_jianxiong` | `skill/jianxiong1.ogg`、`skill/jianxiong2.ogg` |
| `caocao_jie_jianxiong` | `skill/tenyearjianxiong1.ogg`、`2`（用文本核对；`nos` 是旧版） |
| `xiahoudun_ganglie` | `skill/ganglie1.ogg`、`2` |
| `xiahoudun_mou_ganglie` | `skill/mobilemouganglie1.ogg`、`2`（谋版在 QS 是 `mobilemou` 前缀） |

注意：QS 的变体命名按扩展包而非统一规则，例如 `tenyear`、`nos`、`mou`、`ol`、`mobile`、
`mobilemou`、`mobilebs`、`ny_10th_` 都可能出现；不要只试一种。

### 3.2 牌音效（card + equip）

- 出牌/响应语音按角色性别选目录：`card/male/` 或 `card/female/`。
- `card/common/` 里只有 5 个通用类别音效：`weapon`、`armor`、`horse`、`chain`、`monkey`；
  其余 `cs_*_taunt`、`hzg_*`、`hzg2_*`、`jl_*`、`yj_*`、`zd_*`、`_kecheng_*`、`_ov_*` 是皮肤/扩展/模式变体，
  默认不要选。
- 牌名对照（SGSOffline `shared/src/types/cards.ts` 枚举值 → QS 文件 id）：

| SGSOffline 牌 | 含义 | QS 文件 id |
|---------------|------|------------|
| `attack` | 杀 | `slash` |
| `fire_slash` | 火杀 | `fire_slash` |
| `thunder_slash` | 雷杀 | `thunder_slash` |
| `ice_slash` | 冰杀 | `ice_slash` |
| `dodge` | 闪 | `jink` |
| `peach` | 桃 | `peach` |
| `wine` | 酒 | `analeptic` |
| `assassinate` | 刺杀 | 未确认，候选 `_stabs_slash` / `yj_stabs_slash`（需试听） |
| `draw_two` | 无中生有 | `ex_nihilo` |
| `dismantle` | 过河拆桥 | `dismantlement` |
| `steal` | 顺手牵羊 | `snatch` |
| `duel` | 决斗 | `duel` |
| `barbarians` | 南蛮入侵 | `savage_assault` |
| `arrows` | 万箭齐发 | `archery_attack` |
| `peach_garden` | 桃园结义 | `god_salvation` |
| `harvest` | 五谷丰登 | `amazing_grace` |
| `negate` | 无懈可击 | `nullification` |
| `borrow_sword` | 借刀 | `collateral` |
| `overindulgence` | 乐不思蜀 | `indulgence` |
| `supply_shortage` | 兵粮寸断 | `supply_shortage` |
| `fire_attack` | 火攻 | `fire_attack` |
| `iron_chain` | 铁索连环 | `iron_chain` |
| `lightning` | 闪电 | `lightning` |
| `candle` | 洞烛先机 | `dongzhuxianji` |
| `near_far` | 逐近弃远 | `zhujinqiyuan` |
| `binglin` | 兵临城下 | `_ov_binglinchengxia`（变体前缀，需试听） |
| `chuyi` | 出其不意 | `chuqibuyi` |
| `shushang` | 树上开花 | `yj_shushangkaihua` |
| `shuiyan` | 水淹七军 | `drowning` |
| `chenhuo` | 趁火打劫 | `yj_chenhuodajie` / `_kecheng_chenhuodajie` |
| `tuixin` | 推心置腹 | `yj_tuixinzhifu` / `_kecheng_tuixinzhifu` |

- 装备对照（`equip/`）：

| SGSOffline 装备 | 含义 | QS 文件 id |
|-----------------|------|------------|
| `crossbow` | 诸葛连弩 | `crossbow` |
| `double_swords` | 雌雄双股剑 | `double_sword` |
| `qinggang_sword` | 青釭剑 | `qinggang_sword` |
| `ice_sword` | 寒冰剑 | `ice_sword` |
| `zhangba_spear` | 丈八蛇矛 | `spear` |
| `green_dragon` | 青龙偃月刀 | `blade` |
| `stone_axe` | 贯石斧 | `axe` |
| `fangtian_halberd` | 方天画戟 | `halberd` |
| `kylin_bow` | 麒麟弓 | `kylin_bow` |
| `guding_blade` | 古锭刀 | `guding_blade` |
| `zhuque_fan` | 朱雀羽扇 | `fan` |
| `eight_trigrams` | 八卦阵 | `eight_diagram` |
| `nioh_shield` | 仁王盾 | `renwang_shield` |
| `vine` | 藤甲 | `vine`（被火伤害时可用 `vineburn`） |
| `silver_lion` | 白银狮子 | `silver_lion` |
| `plus_horse` / `minus_horse` | +1/-1 马 | 无专属音效，可用 `card/common/horse` 或不播放 |

### 3.3 阵亡与胜利

- 阵亡：`death/<generalId>.ogg|mp3`；同名文件缺失时按同角色变体前缀（`tenyear_`、`xing_`、`mobilemou_`、`spsunquan` 等）与本体回退，具体见 `voice.ts` 的 `generalVoiceIds`。
- 胜利：`win/<generalId>.ogg|mp3`，同样支持同角色变体前缀与本体回退。**素材本体只有 38 个文件，绝大多数武将没有胜利语音**；
  播放前仍会做存在性检查，缺失时建议不播，或用 `system/win.ogg`（胜利音效）代替，不要复用技能语音。
- 部分 `death/` 下的 `bgm_*.ogg`（如 `bgm_caoren.ogg`）是阵亡相关背景音乐，不是台词，映射时应排除。

## 4. 权威文本来源（校验用，不在本仓库内）

源仓库 `C:\softwares\games\QSanguosha2026-11`：

- `lang/zh_CN/Audio/*PackageLines.lua`：语音键与台词文本
  - `["$<技能id><n>"] = "台词"` → `audio/skill/<技能id><n>.ogg`
  - 单句技能：`["$<技能id>"] = "台词"` → `audio/skill/<技能id>.ogg`
  - `["~<武将id>"] = "台词"` → `audio/death/<武将id>.ogg`
  - `["$<武将id>"] = "台词"` → `audio/win/<武将id>.ogg`
  - 注意 `$<id>` 既可能是单句技能（文件在 `skill/`），也可能是武将胜利台词（文件在 `win/`）；
    以文件实际所在目录为准。
- `lang/zh_CN/Package/*.lua`：武将中文名、技能名、技能描述，用于判断变体语义是否一致。
- 该目录只作核对参考，不要把它整体拷进本项目。

常用校验命令（Git Bash）：

```bash
# 某技能全部候选
ls client/public/audio/skill | grep -i '^jianxiong'
# 某武将阵亡/胜利是否存在
ls client/public/audio/death/<generalId>.ogg client/public/audio/win/<generalId>.ogg 2>/dev/null
# 试听/转码可用 ffplay / ffmpeg
```

## 5. 已知坑

- 文件名是字符串契约：不要重命名音频文件，也不要凭 `generalId` 拼 QS id；
  以目录实际文件为准。
- 变体前缀不统一，同一技能可能有 `nos`、`tenyear`、`mou`、`ol`、`mobilemou` 多套，语义可能不同；
  必须用 `generals.ts` 的技能文本和 QS 的 `PackageLines.lua` 双重核对。
- `win/` 覆盖极低；`death/` 有 1624 个文件但并非每个武将都有，二者都要做存在性检查。
- `card/common/` 除 5 个通用音效外都是变体语音，不要按前缀误选。
- 部分特殊牌的 QS id 与 SGSOffline 枚举名不同（见 §3.2 表），且部分只有变体前缀版本。
- QS 语言表的键数（技能约 4186、阵亡约 988、胜利约 54）与实际文件数（6766/1614/38）不一致：
  部分语音来自编译进 exe 的扩展包、部分旧文件没有文本。映射时以目录实际文件为准，文本表只用于核对语义。
- `system/` 未纳入本项目需求；若后续需要 UI 音效，可直接复用该目录（按钮、摸牌、受伤、判定、胜负等）。

## 附：UI 与特效素材位置

QSanguosha2026-11：

- UI 图像：`image/system/`（按钮、边框、控件、阶段、聊天表情、数字、身份、1v1/3v3 等）、
  `image/fullskin/`、`image/compact/`、`image/kingdom/`、`image/icon/`、`image/logo/`、
  `image/mark/`、`image/gender/`
- 牌面/武将图：`image/card/`、`image/generals/`、`image/fullskin/generals/`
- 界面样式：`qss/*.qss`
- 特效贴图/帧动画：`image/animate/`（含 `mobile_effects/`）、
  `image/system/animation/`（杀、火、冰、雷、无懈、台风等）、
  `image/system/emotion/`（牌名情绪气泡）、`image/system/chatface/`（表情）
- 界面音效/BGM：`audio/system/`、`audio/system/BGM/`

noname-main（备选来源）：

- UI：`layout/`（CSS）、`theme/style/`（牌背、体力、玩家框样式）、`image/background/`、
  `image/splash/`、`image/pointer/`
- 特效/表情：`image/emotion/<武将>_emotion/*.gif`、`image/zhanfa/`（战法图标）
- 音效/BGM：`audio/effect/`（受伤、金币、翻牌等）、`audio/background/`
