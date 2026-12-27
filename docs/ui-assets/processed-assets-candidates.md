# 三国杀OL互通版 UI：「处理后可用」素材判定清单

> 用途：回答“APK 里标成『处理后可用』的到底是哪些、值不值得采用”。
> 判定依据为 40 个候选切片的实图对比（同目录下方附图）与逐张尺寸核对，不按文件名猜测。
> 配套对比图：`docs/ui-assets/previews/processed-candidates-compare.png`

![处理后可用候选对比](previews/processed-candidates-compare.png)

## 一、判定口径

- **可直接用 / 仅需 9-slice**：画面本身就是完整控件、图标或底板，只需九宫格拉伸、调色或补 2× 导出。
- **处理后可用**：画面里混了多个状态、拼图碎片、烘焙文字或局部装饰，必须切图 / 去字 / 拆状态 / 重导出后才能落地。
- **不建议**：碎片过小、名不符实或拼不回完整控件，重画成本高于收益。

40 个候选里：**24 个已进素材评审模式**（另补 25 个干净切片，含牌面底板、牌背备选、装备区与标记/判定共 49 个 UI 候选）；**16 个未进评审清单**，原因是它们基本都是“处理后可用”或“不建议”，列在下表供你拍板。

---

## 二、可直接用 / 仅需 9-slice（已进评审清单）

| 文件（`/image/ui/sgsol/table/...` 等） | 尺寸 | 实际画面 | 处理方式 | 适合用途 |
|---|---|---|---|---|
| `game__gamewindow/skill2025_option_normal.png` / `_select` / `_disable` | 308×101 | 一条完整的深褐描金技能选项条，正常 / 选中 / 禁用三态 | 9-slice（四边约 22–28px），文字用 DOM 叠加 | 技能按钮、技能二选一 |
| `game__gamewindow/skill2025_bg_card.png` | 128×173 | 团龙暗纹竖卡底 | 直接缩放或低透明度叠纹理 | 小面板 / 技能区底 |
| `game__gamewindow/skill2025_tab_normal.png` / `_select` | 137×42 | 小页签常态 / 暖光选中态 | 直接 1× 用，偏小 | 技能面板小页签 |
| `game__gamewindow/skill_win_close.png` | 56×55 | 菱形关闭按钮（叉） | 直接 1× | 弹窗 / 面板关闭 |
| `game__gamewindow/skill_window_close.png` | 44×41 | 方框箭头，实际是「收起 / 返回」不是关闭 | 直接 1×，需配 tooltip | 收起面板 / 返回 |
| `game__seatBottom/seat_select_state_1.png` | 80×80 | 绿色选中发光方框 | 直接 1×；放大会糊 | 目标选中 / 可指定提示 |
| `game__seatBottom/general_seat_base.png` | 172×224 | 暗色座位底板，带「将」字水印 | 直接 1× | 武将牌底垫 |
| `game__seat/SeatSate_Yang.png` / `SeatSate_Yin.png` | 32×36 | 「阳」/「阴」圆形徽章 | 直接 1× | 阴阳 / 转换技状态角标 |
| `game__seatDead/Seat_Dead_0.png` | 91×86 | 黑底红框「阵亡」牌 | 直接 1×（文字已烘焙） | 阵亡遮罩 |
| `selectGeneral__selectGeneral/select_general_kuang_self_new.png` | 158×158 | 金色发光选中框 | 9-slice 参考 / 直接 1× | 自己 / 目标高亮框 |
| `cards__emptyCards/cardBack_0.png` | 126×174 | 带「三国杀」书法字与卷云金纹的牌背 | 直接 1×（4K 需 2×） | 手牌牌背 |
| `Common__baseUI1/counter_slider.png` | 416×12 | 细长金色滑条轨道 | 横向拉伸 | 数值条 / 进度条 |
| `Common__baseUI1/general_name_bg.png` | 98×33 | 上深下浅的渐变姓名条底板 | 横向 9-slice | 座位姓名条 / 标签底 |
| `game__seat/SeatRoundState_0.png` | 133×27 | 墨黑横向状态条 | 9-slice，放大需补边 | 回合 / 座位状态条 |
| `Common__baseUI1/popwin_bg.png` | 28×28 | 纯底纹 28×28，无文字 | 9-slice；**必须 4× 重导出否则糊** | 提示气泡底 |

---

## 三、处理后可用（需动刀，按推荐度排序）

| 文件 | 尺寸 | 实际画面 | 需要怎么处理 | 建议 |
|---|---|---|---|---|
| `Common__baseUI1/secbtn_nrm.png` | 204×68 | **上下两态**：暖黄常态 + 深褐压暗态 | 上下切开，分别做 hover / normal，再 9-slice，补 2× | **推荐处理**：主按钮候选，切两态即可 |
| `game__gamewindow/skill_tab_normal.png` / `skill_tab_select.png` | 294×96 / 325×118 | 深色大页签 / 暖橙发光大页签，两态尺寸不一致 | 统一包围盒，或只取常态 + CSS 光晕补选中态 | **可处理**：选中态外扩需预留位 |
| `game__gamewindow/skill2025_bg_ex.png` | 183×364 | 只是一条竖向暗色渐变，没有边框收口 | 当背景渐变 / 低透明度垫层，不能当完整面板底 | 低优先级：只能取色或垫层 |
| `game__generalToolView/generalTool_info_icon.png` | 106×106 | 清晰的人物图标，但下方烘焙「个人信息」四字 | 去字只留图标，文案由 DOM 提供 | **可处理**：图标本体质量不错 |
| `Common__baseUI1/check_box_mul.png` | 40×40 | 「+」号、方框、金色块等拼在一张图集的碎片 | 切图，可得到加号 / 勾选块 | 低优先级：只值得切「+」 |
| `Common__baseUI1/check_box_light.png` | 40×40 | 箭头、圆环、条块拼图，**不是勾选框** | 切图辨认，必要时按新控件重画 | 低优先级：名不符实 |
| `Common__baseUI1/toggle_bg_light.png` | 82×32 | 左半是开关底，右半混入「将」字与图标局部 | 裁掉右侧文字区后才可能当 toggle 底 | 不建议：裁完太窄，建议重画 |
| `Common__baseUI1/wndbtn_nrm.png` | 203×68 | 左米色方块 + 两条黄色横条，像拼接件不是完整按钮 | 重新拼装成按钮 | 不建议：直接用 `secbtn_*` 更省事 |
| `Common__baseUI1/counter_slider_head.png` | 30×30 | 实为并排两枚竖色块（朱红 / 深棕），不是圆钮 | 改作状态块 / 进度块，不能当滑块 | 不建议当滑条圆钮 |
| `Common__baseUI1/cmn_combox_normal.png` | 306×40 | 下拉框条上混有文字碎片与开关局部 | 去字、重排成 9-slice | 不建议：清理成本高 |
| `selectGeneral__selectGeneral/select_general_queren.png` | 111×54 | 实际画面是发光的「取消选择」书法字 | 去字重绘，或只当贴字素材 | 不建议做按钮底 |
| `Common__baseUI1/dmdtab_nrm.png` | 234×74 | 黑条 + 金菱形 + 橙色底线，像页签状态部件 | 切成指示条 / 角标 | 低优先级：只取菱形/底线 |
| `Common__baseUI1/dmdsubtab_sel.png` | 234×74 | 画面几乎只有两条细线 | 只能当分隔线 | 不采用 |
| `Common__baseUI1/pritab_sel.png` | 234×74 | 金色斜线 + 星点 + 小箭头，页签装饰局部 | 只能取装饰元素 | 不采用 |
| `Common__baseUI1/sectab_sel.png` | 158×54 | 含「利」字 + 聊天气泡图标 + 红底线 | 去字、切出气泡图标 | 不建议：只可参考角标 |
| `Common__baseUI1/pribtn_nrm.png` | 286×88 | 只有顶部回纹装饰，没有按钮本体 | 当纯装饰条使用 | 可作装饰参考，非控件 |

---

## 四、基本不可用（碎片，不建议采用）

| 文件 | 尺寸 | 实际画面 | 原因 |
|---|---|---|---|
| `Common__baseUI1/input_bg.png` | 32×32 | 红线 + 金色圆弧 + 高光碎片 | 拼不完整输入框 |
| `Common__baseUI1/window_bg2.png` | 44×44 | 白色圆环的右下角局部 | 只能做角件，其余三边要补画 |
| `Common__baseUI1/common_bg0.png` | 40×40 | 金色角、小块等多件碎片 | 需人工识别拼接，不划算 |
| `Common__baseUI1/toggle_head.png` | 38×38 | 小三角 + 细线碎片 | 拼不出完整开关头 |
| `Common__baseUI1/check_box_normal.png` | 40×40 | 一块纯棕色方块，无描边无勾 | 信息量太低，重画更快 |

---

## 五、给你的取舍建议

1. **优先采用（推荐）**：技能条三态（308×101）、牌背 / 座位选中框 / 阵亡牌 / 阴阳徽章 / 滑条轨 / 姓名条底板 / 菱形关闭键。它们画面完整、风格统一，评审模式里已可原位叠加或实机套皮。
2. **值得进入二期处理**：`secbtn_nrm` 上下切两态后做 9-slice；`skill_tab_*` 统一尺寸；`popwin_bg` 4× 重导出；`generalTool_info_icon` 去字；`check_box_mul` 切出「+」。
3. **不建议投入**：所有“拼图碎片 + 烘焙文字”类（`input_bg`、`window_bg2`、`common_bg0`、`wndbtn_nrm`、`toggle_*`、`cmn_combox_normal`、`select_general_queren`、`sectab_sel`、`dmd*`、`pritab_sel`）——它们在手机端是图集临时件，到 PC 上重画成本高于收益。
4. **评审模式入口**：对局中按 `F9`（或 `?review=1`）→「UI 试装」，支持分组筛选、搜索、0.5–2.5× 放大、原位叠加与评分；记录可导出 JSON / 复制 Markdown。