---
created: 2026-1223-1600-39
modified: 2026-1226-1213-07
---
# 武将 · 技能 · 台词对照表
> 生成于 2026-12-26。数据来源：`client/src/engine/generals.ts` 的武将/技能表 + 本地 `client/public/audio/` 素材（QSanguosha + 三国杀 OL BWIKI 官方语音补全）。
>
> - `类别` 为 **技能** 的行对应武将技能；**阵亡**、**胜利** 等属于通用台词，不对应具体技能。
> - 语音文件相对 `client/public/audio/`：技能语音在 `skill/`，阵亡在 `death/`，胜利在 `win/`。
> - 官方 OL 语音为 `.mp3`，原 QSanguosha 语音为 `.ogg`；标题为「未收录」表示本地暂无语音素材。
> - 阵亡 / 胜利按同名文件优先，并支持同角色变体前缀与本体回退（例如 `界步练师` → `tenyear_bulianshi.ogg`、`SP 孙权` → `spsunquan.ogg`）。

**当前覆盖**：武将 577 名，技能 1188 个，技能语音 954 个（80%）；阵亡台词 531 / 577；胜利台词 15 / 577。

---

## 郭嘉 `guojia`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天妒 | 罢了… / 也好… | `audio/skill/tiandu1.ogg`、`audio/skill/tiandu2.ogg`、`audio/skill/tiandu3.ogg` |
| 技能 | 遗计 | 就这样吧… / 哦？… | `audio/skill/yiji1.ogg`、`audio/skill/yiji2.ogg`、`audio/skill/nosyiji1.ogg`、`audio/skill/nosyiji2.ogg`、`audio/skill/tenyearyiji1.ogg`、`audio/skill/tenyearyiji2.ogg` |
| 阵亡 | 阵亡 | （咳嗽声） | `audio/death/guojia.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 刘备 `liubei`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 仁德 | 惟贤惟德，能服于人。 / 以德服人。 | `audio/skill/rende1.ogg`、`audio/skill/rende2.ogg`、`audio/skill/nosrende1.ogg`、`audio/skill/nosrende2.ogg`、`audio/skill/tenyearrende1.ogg`、`audio/skill/tenyearrende2.ogg`、`audio/skill/mourende1.ogg`、`audio/skill/mourende2.ogg`、`audio/skill/mourende3.ogg` |
| 技能 | 激将 | 尔等敢应战否？ / 蜀将何在？ | `audio/skill/jijiang1.ogg`、`audio/skill/jijiang2.ogg`、`audio/skill/jijiang3.ogg`、`audio/skill/moujijiang1.ogg`、`audio/skill/moujijiang2.ogg` |
| 阵亡 | 阵亡 | 这就是，桃园吗？ | `audio/death/liubei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 小乔 `xiaoqiao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天香 | 替我挡着～ / 接着哦～ | `audio/skill/tianxiang1.ogg`、`audio/skill/tianxiang2.ogg`、`audio/skill/tianxiang3.ogg`、`audio/skill/tenyeartianxiang1.ogg`、`audio/skill/tenyeartianxiang2.ogg`、`audio/skill/tenyeartianxiang3.ogg`、`audio/skill/moutianxiang1.ogg`、`audio/skill/moutianxiang2.ogg` |
| 技能 | 红颜 | （本地语音已收录，暂无官方台词文本） | `audio/skill/hongyan.ogg` |
| 阵亡 | 阵亡 | 公瑾，我先走一步。 | `audio/death/xiaoqiao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 诸葛瑾 `zhugejin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 缓释 | 缓乐之危急，释兵之困顿。 / 尽死生之力，保友邦之安。 | `audio/skill/huanshi.ogg` |
| 技能 | 弘援 | 诸将莫慌，粮草已到。 / 自舍其身，施于天下。 | `audio/skill/hongyuan.ogg` |
| 技能 | 明哲 | 明以洞察，哲以保身。 / 塞翁失马，焉知非福。 | `audio/skill/mingzhe.ogg` |
| 阵亡 | 阵亡 | 君臣不相负，来世复君臣。 | `audio/death/zhugejin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 司马懿 `simayi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 反馈 | 出来混，早晚要还的。 / 下次注意点。 | `audio/skill/fankui1.ogg`、`audio/skill/fankui2.ogg`、`audio/skill/fankui3.ogg`、`audio/skill/nosfankui1.ogg`、`audio/skill/nosfankui2.ogg` |
| 技能 | 鬼才 | 天命？哈哈哈哈…… / 吾乃天命之子。 | `audio/skill/guicai1.ogg`、`audio/skill/guicai2.ogg`、`audio/skill/nosguicai1.ogg`、`audio/skill/nosguicai2.ogg` |
| 阵亡 | 阵亡 | 难道真是，天命难违。 | `audio/death/simayi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 黄盖 `huanggai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 苦肉 | 赴汤蹈火，在所不辞！ / 请鞭挞我吧，公瑾！ | `audio/skill/kurou1.ogg`、`audio/skill/kurou2.ogg`、`audio/skill/noskurou1.ogg`、`audio/skill/noskurou2.ogg`、`audio/skill/moukurou1.ogg`、`audio/skill/moukurou2.ogg` |
| 阵亡 | 阵亡 | 失血，过多了…… | `audio/death/huanggai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张辽 `zhangliao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 突袭 | 哼，没想到吧！ / 拿来吧！ | `audio/skill/tuxi1.ogg`、`audio/skill/tuxi2.ogg`、`audio/skill/nostuxi1.ogg`、`audio/skill/nostuxi2.ogg`、`audio/skill/tenyeartuxi1.ogg`、`audio/skill/tenyeartuxi2.ogg` |
| 阵亡 | 阵亡 | 真的没想到。 | `audio/death/zhangliao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 黄月英 `huangyueying`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 集智 | 嗯…… / 哼哼…… | `audio/skill/jizhi1.ogg`、`audio/skill/jizhi2.ogg`、`audio/skill/nosjizhi1.ogg`、`audio/skill/nosjizhi2.ogg`、`audio/skill/tenyearjizhi1.ogg`、`audio/skill/tenyearjizhi2.ogg`、`audio/skill/moujizhi1.ogg`、`audio/skill/moujizhi2.ogg` |
| 技能 | 奇才 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mouqicai1.ogg`、`audio/skill/mouqicai2.ogg` |
| 阵亡 | 阵亡 | 亮~ | `audio/death/huangyueying.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙权 `sunquan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 制衡 | 容我三思。 / 且慢！ | `audio/skill/zhiheng1.ogg`、`audio/skill/zhiheng2.ogg`、`audio/skill/tenyearzhiheng1.ogg`、`audio/skill/tenyearzhiheng2.ogg`、`audio/skill/tenyearzhiheng3.ogg` |
| 技能 | 任能 | — | 未收录 |
| 阵亡 | 阵亡 | 父亲，大哥，仲谋愧矣。 | `audio/death/sunquan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 甄姬 `zhenji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 洛神 | 仿佛兮若轻云之蔽月。 / 飘摇兮若流风之回雪。 | `audio/skill/luoshen1.ogg`、`audio/skill/luoshen2.ogg`、`audio/skill/tenyearluoshen1.ogg`、`audio/skill/tenyearluoshen2.ogg`、`audio/skill/mouluoshen1.ogg`、`audio/skill/mouluoshen2.ogg` |
| 技能 | 倾国 | 凌波微步，罗袜生尘。 / 体迅飞凫，飘忽若神。 | `audio/skill/qingguo1.ogg`、`audio/skill/qingguo2.ogg`、`audio/skill/qingguo3.ogg`、`audio/skill/mouqingguo1.ogg`、`audio/skill/mouqingguo2.ogg` |
| 阵亡 | 阵亡 | 悼良会之永绝兮，哀一逝而异乡。 | `audio/death/zhenji.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 姜维 `jiangwei`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 挑衅 | 汝等小儿，可敢杀我？ / 贼将早降，可免一死。 / 小小娃儿，乳臭未干。 / 快滚回去，叫你主将出来。 | `audio/skill/tiaoxin1.ogg`、`audio/skill/tiaoxin2.ogg`、`audio/skill/tiaoxin3.ogg` |
| 技能 | 志继 | 先帝之志，丞相之托，不可忘也！ / 丞相厚恩，维万死不能相报！ | `audio/skill/zhiji1.ogg`、`audio/skill/zhiji.ogg`、`audio/skill/zhiji2.ogg` |
| 阵亡 | 阵亡 | 我计不成，乃天命也…… | `audio/death/jiangwei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 周瑜 `zhouyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 英姿 | 哈哈哈哈！ / 汝等看好了！ | `audio/skill/yingzi1.ogg`、`audio/skill/yingzi2.ogg`、`audio/skill/yingzi3.ogg`、`audio/skill/nosyingzi1.ogg`、`audio/skill/nosyingzi2.ogg`、`audio/skill/mouyingzi1.ogg`、`audio/skill/mouyingzi2.ogg`、`audio/skill/mouyingzi3.ogg` |
| 技能 | 反间 | 痛苦吧！在仇与恨的地狱中！ / 挣扎吧！在血和暗的深渊里！ | `audio/skill/fanjian1.ogg`、`audio/skill/fanjian2.ogg`、`audio/skill/nosfanjian1.ogg`、`audio/skill/nosfanjian2.ogg`、`audio/skill/moufanjian1.ogg`、`audio/skill/moufanjian2.ogg` |
| 阵亡 | 阵亡 | 既生瑜，何生…… | `audio/death/zhouyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张飞 `zhangfei`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 咆哮 | 啊啊啊啊！ / 燕人张飞在此！ | `audio/skill/paoxiao1.ogg`、`audio/skill/paoxiao2.ogg`、`audio/skill/paoxiao3.ogg`、`audio/skill/tenyearpaoxiao1.ogg`、`audio/skill/tenyearpaoxiao2.ogg`、`audio/skill/moupaoxiao1.ogg`、`audio/skill/moupaoxiao2.ogg` |
| 阵亡 | 阵亡 | 实在是，杀不动了。 | `audio/death/zhangfei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 夏侯渊 `xiahouyuan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 神速 | 吾善于千里袭人。 / 取汝首级，如探囊取物。 | `audio/skill/shensu1.ogg`、`audio/skill/shensu2.ogg`、`audio/skill/shensu3.ogg`、`audio/skill/tenyearshensu1.ogg`、`audio/skill/tenyearshensu2.ogg` |
| 阵亡 | 阵亡 | 竟然，比我还，快。 | `audio/death/xiahouyuan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 关羽 `guanyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 武圣 | 关羽在此，尔等受死！ / 看尔乃插标卖首！ / 习武之人，手底见真章。 | `audio/skill/wusheng1.ogg`、`audio/skill/wusheng2.ogg`、`audio/skill/wusheng3.ogg`、`audio/skill/tenyearwusheng1.ogg`、`audio/skill/tenyearwusheng2.ogg`、`audio/skill/mouwusheng1.ogg`、`audio/skill/mouwusheng2.ogg`、`audio/skill/mouwusheng3.ogg` |
| 技能 | 忠义 | 忠义是为将之本。 / 为国尽忠，天经地义。 | `audio/skill/zhongyi1.ogg`、`audio/skill/zhongyi2.ogg` |
| 阵亡 | 阵亡 | 什么？此地名叫麦城。 | `audio/death/guanyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 吕布 `lvbu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 无双 | 神挡杀神，佛挡杀佛！ / 谁能挡我！ | `audio/skill/wushuang1.ogg`、`audio/skill/wushuang2.ogg`、`audio/skill/wushuang3.ogg` |
| 阵亡 | 阵亡 | 不可能。 | `audio/death/lvbu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 马超 `machao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 马术 | （本地语音已收录，暂无官方台词文本） | `audio/skill/machao_mashu1.mp3` |
| 技能 | 铁骑 | 全军突击！ / （马嘶鸣） | `audio/skill/tieqi1.mp3`、`audio/skill/tieqi2.mp3`、`audio/skill/tenyeartieqi1.mp3`、`audio/skill/tenyeartieqi2.mp3` |
| 阵亡 | 阵亡 | （马蹄声） | `audio/death/machao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 庞德 `pangde`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 马术 | — | 未收录 |
| 技能 | 鞬出 | 我要杀你们个片甲不留！ / 你可敢挡我？ | `audio/skill/tenyearjianchu1.ogg`、`audio/skill/tenyearjianchu2.ogg` |
| 阵亡 | 阵亡 | 四面都是水……我命休矣…… | `audio/death/pangde.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 贾诩 `jiaxu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 完杀 | 我要你三更死，谁敢留你到五更！ / 神仙难救，神仙难救啊！ | `audio/skill/wansha1.ogg`、`audio/skill/wansha.ogg`、`audio/skill/wansha2.ogg` |
| 技能 | 乱武 | 哼哼哼哼，坐山观虎斗。 / 哭喊吧，哀求吧，挣扎吧，然后……死吧！ | `audio/skill/luanwu1.ogg`、`audio/skill/luanwu.ogg`、`audio/skill/luanwu2.ogg`、`audio/skill/luanwu3.ogg` |
| 技能 | 帷幕 | 你奈我何？ / 此计伤不到我。 | `audio/skill/weimu1.ogg`、`audio/skill/weimu2.ogg`、`audio/skill/weimu3.ogg` |
| 阵亡 | 阵亡 | 我的时辰……也到了…… | `audio/death/jiaxu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 貂蝉 `diaochan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 离间 | 呵呵…… / 夫君，你要替妾身做主啊。 | `audio/skill/lijian1.ogg`、`audio/skill/lijian2.ogg`、`audio/skill/noslijian1.ogg`、`audio/skill/noslijian2.ogg`、`audio/skill/moulijian1.ogg`、`audio/skill/moulijian2.ogg` |
| 技能 | 闭月 | 失礼了。 / 羡慕吧。 | `audio/skill/biyue1.ogg`、`audio/skill/biyue2.ogg`、`audio/skill/biyue3.ogg`、`audio/skill/tenyearbiyue1.ogg`、`audio/skill/tenyearbiyue2.ogg`、`audio/skill/moubiyue1.ogg`、`audio/skill/moubiyue2.ogg` |
| 阵亡 | 阵亡 | 父亲大人，对不起。 | `audio/death/diaochan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 大乔 `daqiao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 国色 | 你累了…… / 请休息吧…… | `audio/skill/guose1.ogg`、`audio/skill/guose2.ogg`、`audio/skill/nosguose1.ogg`、`audio/skill/nosguose2.ogg`、`audio/skill/mouguose1.ogg`、`audio/skill/mouguose2.ogg` |
| 技能 | 流离 | 交给你了。 / 你来嘛~ | `audio/skill/liuli1.ogg`、`audio/skill/liuli2.ogg`、`audio/skill/liuli3.ogg`、`audio/skill/mouliuli1.ogg`、`audio/skill/mouliuli2.ogg` |
| 阵亡 | 阵亡 | 伯符，我去了。 | `audio/death/daqiao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 甘宁 `ganning`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奇袭 | 你的牌太多了！ / 接招吧！ | `audio/skill/qixi1.ogg`、`audio/skill/qixi2.ogg`、`audio/skill/qixi3.ogg`、`audio/skill/mouqixi1.ogg`、`audio/skill/mouqixi2.ogg` |
| 阵亡 | 阵亡 | 二十年后，又是一条，好汉。 | `audio/death/ganning.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 诸葛亮 `zhugeliang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 观星 | 观今夜天象，知天下大事。 / 知天易，逆天难。 | `audio/skill/guanxing1.ogg`、`audio/skill/guanxing2.ogg`、`audio/skill/guanxing3.ogg`、`audio/skill/tenyearguanxing1.ogg`、`audio/skill/tenyearguanxing2.ogg`、`audio/skill/tenyearguanxing3.ogg`、`audio/skill/mouguanxing1.ogg`、`audio/skill/mouguanxing2.ogg` |
| 技能 | 空城 | （琴声） / （琴声） | `audio/skill/kongcheng1.ogg`、`audio/skill/kongcheng2.ogg`、`audio/skill/kongcheng3.ogg`、`audio/skill/moukongcheng1.ogg`、`audio/skill/moukongcheng2.ogg` |
| 阵亡 | 阵亡 | 将星陨落，天命难违。 | `audio/death/zhugeliang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 徐晃 `xuhuang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 断粮 | 人是铁，饭是钢。 / 截其援，断其粮，贼可擒也。 | `audio/skill/duanliang1.ogg`、`audio/skill/duanliang2.ogg`、`audio/skill/tenyearduanliang1.ogg`、`audio/skill/tenyearduanliang2.ogg` |
| 阵亡 | 阵亡 | 一顿不吃，饿得慌。 | `audio/death/xuhuang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 文聘 `wenpin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 镇卫 | 再敢来犯，仍叫你无功而返！ / 江夏防线，固若金汤！ | `audio/skill/zhenwei1.ogg`、`audio/skill/zhenwei1.mp3`、`audio/skill/zhenwei2.ogg`、`audio/skill/zhenwei2.mp3` |
| 阵亡 | 阵亡 | 终于也守不住了。 | `audio/death/wenpin.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 曹操 `caocao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奸雄 | 宁教我负天下人，休教天下人负我！ / 吾好梦中杀人。 | `audio/skill/jianxiong1.ogg`、`audio/skill/jianxiong.ogg`、`audio/skill/jianxiong2.ogg`、`audio/skill/jianxiong3.ogg`、`audio/skill/nosjianxiong1.ogg`、`audio/skill/nosjianxiong2.ogg`、`audio/skill/tenyearjianxiong1.ogg`、`audio/skill/tenyearjianxiong2.ogg`、`audio/skill/moujianxiong1.ogg`、`audio/skill/moujianxiong2.ogg` |
| 技能 | 横槊 | — | 未收录 |
| 阵亡 | 阵亡 | 霸业未成，未成啊。 | `audio/death/caocao.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/caocao.ogg` |

## 夏侯惇 `xiahoudun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 刚烈 | 鼠辈，竟敢伤我！ / 以彼之道，还施彼身！ | `audio/skill/ganglie1.ogg`、`audio/skill/ganglie2.ogg`、`audio/skill/nosganglie1.ogg`、`audio/skill/nosganglie2.ogg` |
| 阵亡 | 阵亡 | 两，两边都看不见啦！ | `audio/death/xiahoudun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙策 `sunce`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 激昂 | 吾乃江东小霸王孙伯符。 / 江东子弟，何惧于天下？ | `audio/skill/jiang1.ogg`、`audio/skill/jiang2.ogg`、`audio/skill/jiang3.ogg`、`audio/skill/moujiang1.ogg`、`audio/skill/moujiang2.ogg` |
| 技能 | 魂姿 | 父亲在上，魂佑江东；公瑾在旁，智定天下。 / 愿承父志，与公瑾共谋天下。 | `audio/skill/hunzi1.ogg`、`audio/skill/hunzi.ogg`、`audio/skill/hunzi2.ogg`、`audio/skill/hunzi3.ogg`、`audio/skill/mouhunzi1.ogg`、`audio/skill/mouhunzi2.ogg` |
| 技能 | 立军 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lijun1.ogg`、`audio/skill/lijun2.ogg` |
| 阵亡 | 阵亡 | 内事不决问张昭，外事不决问周瑜。 | `audio/death/sunce.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙坚 `sunjian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 英魂 | 以吾魂魄，保佑吾儿之基业。 / 不诛此贼三族，则吾死不瞑目！ | `audio/skill/yinghun1.ogg`、`audio/skill/yinghun2.ogg`、`audio/skill/yinghun3.ogg` |
| 技能 | 破虏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/polu1.ogg`、`audio/skill/polu2.ogg` |
| 阵亡 | 阵亡 | 有埋伏，呃……啊…… | `audio/death/sunjian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 华佗 `huatuo`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 急救 | 别紧张，有老夫呢。 / 救人一命，胜造七级浮屠。 / 救死扶伤，悬壶济世。 / 妙手仁心，药到病除。 | `audio/skill/jijiu1.ogg`、`audio/skill/jijiu2.ogg`、`audio/skill/jijiu3.ogg` |
| 技能 | 青囊 | 越老越要补啊。 / 早睡早起，方能养生。 | `audio/skill/qingnang1.ogg`、`audio/skill/qingnang2.ogg`、`audio/skill/tenyearqingnang1.ogg`、`audio/skill/tenyearqingnang2.ogg` |
| 阵亡 | 阵亡 | 医者不能自医啊。 | `audio/death/huatuo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙尚香 `sunshangxiang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 结姻 | 夫君，身体要紧。 / 他好我也好。 | `audio/skill/jieyin1.ogg`、`audio/skill/jieyin2.ogg`、`audio/skill/jieyin3.ogg`、`audio/skill/tenyearjieyin1.ogg`、`audio/skill/tenyearjieyin2.ogg`、`audio/skill/moujieyin1.ogg`、`audio/skill/moujieyin2.ogg` |
| 技能 | 枭姬 | 哼…… / 看我的厉害。 / 你可要看好了！ / 谁说女子不如男！ | `audio/skill/xiaoji1.ogg`、`audio/skill/xiaoji2.ogg`、`audio/skill/xiaoji3.ogg`、`audio/skill/mouxiaoji1.ogg`、`audio/skill/mouxiaoji2.ogg` |
| 阵亡 | 阵亡 | 不，还不可以死。 | `audio/death/sunshangxiang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 赵云-竞 `zhaoyun_jing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 龙胆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/longdan1.ogg`、`audio/skill/longdan2.ogg`、`audio/skill/longdan3.ogg`、`audio/skill/moulongdan1.ogg`、`audio/skill/moulongdan2.ogg` |
| 技能 | 救主 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jiuzhu1.ogg`、`audio/skill/jiuzhu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhaoyun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界郭嘉 `guojia_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天妒 | 那…就这样吧… / 天意如此吗… | `audio/skill/tiandu1.ogg`、`audio/skill/tiandu2.ogg`、`audio/skill/tiandu3.ogg` |
| 技能 | 遗计 | 锦囊妙策，终定社稷。 / 依此计行，辽东可定。 | `audio/skill/tenyearyiji1.ogg`、`audio/skill/tenyearyiji2.ogg`、`audio/skill/nosyiji1.ogg`、`audio/skill/nosyiji2.ogg`、`audio/skill/yiji1.ogg`、`audio/skill/yiji2.ogg` |
| 阵亡 | 阵亡 | （咳嗽声） | `audio/death/guojia_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界刘备 `liubei_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 仁德 | 施仁布泽，乃我大汉立国之本！ / 同心同德，救困扶危！ | `audio/skill/tenyearrende1.ogg`、`audio/skill/tenyearrende2.ogg`、`audio/skill/nosrende1.ogg`、`audio/skill/nosrende2.ogg`、`audio/skill/rende1.ogg`、`audio/skill/rende2.ogg`、`audio/skill/mourende1.ogg`、`audio/skill/mourende2.ogg`、`audio/skill/mourende3.ogg` |
| 技能 | 激将 | 哪位将军，替我拿下此贼！ / 欺我军无人乎！？ | `audio/skill/jijiang1.ogg`、`audio/skill/jijiang2.ogg`、`audio/skill/jijiang3.ogg`、`audio/skill/moujijiang1.ogg`、`audio/skill/moujijiang2.ogg` |
| 阵亡 | 阵亡 | 汉室未兴，祖宗未耀，朕实不忍此时西去。 | `audio/death/liubei_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 陈宫 `chengong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 明策 | 如此，霸业可图也。 / 如此，一击可擒也。 | `audio/skill/mingce1.ogg`、`audio/skill/mingce2.ogg`、`audio/skill/tenyearmingce1.ogg`、`audio/skill/tenyearmingce2.ogg`、`audio/skill/moumingce1.ogg`、`audio/skill/moumingce2.ogg` |
| 技能 | 智迟 | 若吾早知如此…… / 如今之计，唯有退守，再做决断。 | `audio/skill/zhichi1.ogg`、`audio/skill/zhichi2.ogg`、`audio/skill/zhichi3.ogg`、`audio/skill/mouzhichi1.ogg`、`audio/skill/mouzhichi2.ogg` |
| 阵亡 | 阵亡 | 请出就戮！ | `audio/death/chengong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙乾 `sunqian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谦雅 | 君子不妄动，动必有道。 / 哎！将军过誉了！ | `audio/skill/qianya1.ogg`、`audio/skill/qianya2.ogg` |
| 技能 | 说盟 | 你我唇齿相依，共御外敌，何如？ / 今兵薄势寡，可遣某为使往说之。 | `audio/skill/shuomeng1.ogg`、`audio/skill/shuomeng2.ogg` |
| 阵亡 | 阵亡 | 恨不能得见皇叔早登大宝，咳咳咳…… | `audio/death/sunqian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 司马懿-竞 `simayi_jing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 鬼才 | （本地语音已收录，暂无官方台词文本） | `audio/skill/guicai1.ogg`、`audio/skill/guicai2.ogg`、`audio/skill/nosguicai1.ogg`、`audio/skill/nosguicai2.ogg` |
| 技能 | 矫诏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jiaozhao1.ogg`、`audio/skill/jiaozhao2.ogg`、`audio/skill/tenyearjiaozhao1.ogg`、`audio/skill/tenyearjiaozhao2.ogg` |
| 技能 | 藏器 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/simayi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 李典 `lidian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 恂恂 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xunxun1.ogg`、`audio/skill/xunxun2.ogg`、`audio/skill/xunxun3.ogg` |
| 技能 | 忘隙 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wangxi1.ogg`、`audio/skill/wangxi2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/lidian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界周瑜 `zhouyu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 英姿 | 伯符，且看我这一手！ / 哈哈哈哈哈哈哈哈哈！ | `audio/skill/nosyingzi1.ogg`、`audio/skill/nosyingzi2.ogg`、`audio/skill/yingzi1.ogg`、`audio/skill/yingzi2.ogg`、`audio/skill/yingzi3.ogg`、`audio/skill/mouyingzi1.ogg`、`audio/skill/mouyingzi2.ogg`、`audio/skill/mouyingzi3.ogg` |
| 技能 | 反间 | 抉择吧，在苦与痛的地狱中！ / 与我为敌，就当这般生不如死！ | `audio/skill/nosfanjian1.ogg`、`audio/skill/nosfanjian2.ogg`、`audio/skill/fanjian1.ogg`、`audio/skill/fanjian2.ogg`、`audio/skill/moufanjian1.ogg`、`audio/skill/moufanjian2.ogg` |
| 阵亡 | 阵亡 | 既生瑜，何生亮；既生瑜，何生亮！ | `audio/death/zhouyu_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 黄权 `huangquan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 点虎 | 预则立，不预则废！ / 就用你，给我军祭旗！ | `audio/skill/dianhu1.ogg`、`audio/skill/dianhu2.ogg` |
| 技能 | 谏计 | 锦上添花，不如雪中送炭。 / 密计交于将军，可解燃眉之困。 | `audio/skill/jianji1.ogg`、`audio/skill/jianji2.ogg` |
| 阵亡 | 阵亡 | 魏王厚待于我，降魏又有何错？ | `audio/death/huangquan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 顾雍 `guyong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 慎行 | 此需斟酌一二。 / 审时度势，乃容万变。 | `audio/skill/shenxing1.ogg`、`audio/skill/shenxing2.ogg`、`audio/skill/tenyearshenxing1.ogg`、`audio/skill/tenyearshenxing2.ogg` |
| 技能 | 秉壹 | 诸君看仔细了。 / 公正无私，秉持如一。 | `audio/skill/bingyi1.ogg`、`audio/skill/bingyi2.ogg`、`audio/skill/tenyearbingyi1.ogg`、`audio/skill/tenyearbingyi2.ogg` |
| 阵亡 | 阵亡 | 病趋渐重，国事难安。 | `audio/death/guyong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 虞翻 `yufan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 纵玄 | 世间万物，皆有定数。 / 依易设象，以占吉凶。 | `audio/skill/zongxuan1.ogg`、`audio/skill/zongxuan2.ogg`、`audio/skill/tenyearzongxuan1.ogg`、`audio/skill/tenyearzongxuan2.ogg` |
| 技能 | 直言 | 直言劝谏，不惧祸否！ / 志节分明，折而不曲！ | `audio/skill/zhiyan1.ogg`、`audio/skill/zhiyan2.ogg`、`audio/skill/tenyearzhiyan1.ogg`、`audio/skill/tenyearzhiyan2.ogg` |
| 阵亡 | 阵亡 | 我枉称东方朔再世…… | `audio/death/yufan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界许褚 `xuchu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 裸衣 | 废话少说，放马过来吧。 / 过来打一架，对，就是你！ | `audio/skill/tenyearluoyi1.ogg`、`audio/skill/tenyearluoyi2.ogg`、`audio/skill/nosluoyi1.ogg`、`audio/skill/nosluoyi2.ogg`、`audio/skill/luoyi1.ogg`、`audio/skill/luoyi2.ogg` |
| 阵亡 | 阵亡 | 丞相，末将尽力了！ | `audio/death/xuchu_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 吕布-竞 `lvbu_jing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 无双 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wushuang1.ogg`、`audio/skill/wushuang2.ogg`、`audio/skill/wushuang3.ogg` |
| 技能 | 战神 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhanshen1.ogg`、`audio/skill/zhanshen2.ogg` |
| 技能 | 虓雄 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/lvbu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界马超 `machao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 马术 | （本地语音已收录，暂无官方台词文本） | `audio/skill/machao_mashu1.mp3` |
| 技能 | 铁骑 | 敌人阵型已乱！随我杀啊啊啊啊啊！ / 目标敌阵，全军突击！ | `audio/skill/tenyeartieqi1.mp3`、`audio/skill/tenyeartieqi2.mp3`、`audio/skill/tieqi1.mp3`、`audio/skill/tieqi2.mp3` |
| 阵亡 | 阵亡 | 请将我，葬在西凉。 | `audio/death/machao_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 周仓 `zhoucang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 忠勇 | 为将军提刀携马，万死不辞！ / 驱刀飞血，直取寇首！ | `audio/skill/zhongyong1.ogg`、`audio/skill/zhongyong2.ogg`、`audio/skill/tenyearzhongyong1.ogg`、`audio/skill/tenyearzhongyong2.ogg` |
| 阵亡 | 阵亡 | 为将军操刀牵马，此生无憾。 | `audio/death/zhoucang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 伏完 `fuwan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谋溃 | 你的死期到了。 / 同归于尽吧。 | `audio/skill/moukui1.ogg`、`audio/skill/moukui2.ogg`、`audio/skill/moukui3.ogg` |
| 阵亡 | 阵亡 | 后会有期…… | `audio/death/fuwan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张角 `zhangjiao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 雷击 | 成为黄天之世的祭品吧。 / 呼风唤雨，驱雷策电。 | `audio/skill/leiji1.ogg`、`audio/skill/leiji2.ogg`、`audio/skill/nosleiji1.ogg`、`audio/skill/nosleiji2.ogg`、`audio/skill/tenyearleiji1.ogg`、`audio/skill/tenyearleiji2.ogg` |
| 技能 | 鬼道 | 道施所向，皆由我控。 / 哼哼，天意如此。 | `audio/skill/guidao1.ogg`、`audio/skill/guidao2.ogg`、`audio/skill/guidao3.ogg` |
| 阵亡 | 阵亡 | 黄天既覆，苍生何存…… | `audio/death/zhangjiao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界典韦 `dianwei_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 强袭 | 典韦来也，谁敢一战。 / 双戟青罡，百死无生。 | `audio/skill/qiangxi1.ogg`、`audio/skill/qiangxi.ogg`、`audio/skill/qiangxi2.ogg` |
| 技能 | 狞恶 | 古之恶来，今之典韦。 / 宁为刀俎，不为鱼肉。 | `audio/skill/tenyearninge1.mp3`、`audio/skill/tenyearninge2.mp3` |
| 阵亡 | 阵亡 | 为将者，怎可徒手而亡？ | `audio/death/dianwei_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界大乔 `daqiao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 国色 | 旅途劳顿，请下马休整吧~ / 还没到休息的时候！ | `audio/skill/nosguose1.ogg`、`audio/skill/nosguose2.ogg`、`audio/skill/guose1.ogg`、`audio/skill/guose2.ogg`、`audio/skill/mouguose1.ogg`、`audio/skill/mouguose2.ogg` |
| 技能 | 流离 | 帮帮人家嘛~ / 伯符不在身边，我要自己保重！ | `audio/skill/liuli1.ogg`、`audio/skill/liuli2.ogg`、`audio/skill/liuli3.ogg`、`audio/skill/mouliuli1.ogg`、`audio/skill/mouliuli2.ogg` |
| 阵亡 | 阵亡 | 伯符，再也没人能欺负我了。 | `audio/death/daqiao_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界孙鲁班 `sunluban_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谮毁 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearzenhui1.ogg`、`audio/skill/tenyearzenhui2.ogg`、`audio/skill/zenhui1.ogg`、`audio/skill/zenhui2.ogg` |
| 技能 | 骄矜 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearjiaojin1.ogg`、`audio/skill/tenyearjiaojin2.ogg`、`audio/skill/jiaojin1.ogg`、`audio/skill/jiaojin2.ogg` |
| 阵亡 | 阵亡 | 。 | `audio/death/sunluban_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界甘宁 `ganning_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奇袭 | 弟兄们，准备动手！ / 你用不了这么多了！ | `audio/skill/qixi1.ogg`、`audio/skill/qixi2.ogg`、`audio/skill/qixi3.ogg`、`audio/skill/mouqixi1.ogg`、`audio/skill/mouqixi2.ogg` |
| 技能 | 奋威 | 奋勇当先，威名远扬！ / 哼！敢欺我东吴无人？ | `audio/skill/fenwei1.ogg`、`audio/skill/fenwei2.ogg`、`audio/skill/fenwei3.ogg`、`audio/skill/moufenwei1.ogg`、`audio/skill/moufenwei2.ogg` |
| 阵亡 | 阵亡 | 别管我，继续…上… | `audio/death/ganning_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 凌统 `lingtong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 旋风 | 伤敌于千里之外。 / 索命于须臾之间。 | `audio/skill/xuanfeng1.ogg`、`audio/skill/xuanfeng2.ogg`、`audio/skill/nosxuanfeng1.ogg`、`audio/skill/nosxuanfeng2.ogg`、`audio/skill/tenyearxuanfeng1.ogg`、`audio/skill/tenyearxuanfeng2.ogg` |
| 阵亡 | 阵亡 | 大丈夫，不惧死亡…… | `audio/death/lingtong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 荀攸 `xunyou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奇策 | 倾力为国，算无遗策。 / 奇策在此，谁与争锋？ | `audio/skill/qice1.ogg`、`audio/skill/qice2.ogg`、`audio/skill/qice3.ogg` |
| 技能 | 智愚 | 大勇若怯，大智如愚。 / 愚者既出，智者何存？ | `audio/skill/zhiyu1.ogg`、`audio/skill/zhiyu2.ogg`、`audio/skill/tenyearzhiyu1.ogg`、`audio/skill/tenyearzhiyu2.ogg` |
| 阵亡 | 阵亡 | 主公，臣下……先行告退…… | `audio/death/xunyou.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界张辽 `zhangliao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 突袭 | 快马突袭，占尽先机。 / 马似飞影，枪如霹雳。 | `audio/skill/tenyeartuxi1.ogg`、`audio/skill/tenyeartuxi2.ogg`、`audio/skill/nostuxi1.ogg`、`audio/skill/nostuxi2.ogg`、`audio/skill/tuxi1.ogg`、`audio/skill/tuxi2.ogg` |
| 阵亡 | 阵亡 | 被敌人占了先机，呃。 | `audio/death/zhangliao_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 夏侯惇-竞 `xiahoudun_jing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 刚烈 | （本地语音已收录，暂无官方台词文本） | `audio/skill/ganglie1.ogg`、`audio/skill/ganglie2.ogg`、`audio/skill/nosganglie1.ogg`、`audio/skill/nosganglie2.ogg` |
| 技能 | 清俭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qingjian1.ogg`、`audio/skill/qingjian2.ogg`、`audio/skill/tenyearqingjian1.ogg`、`audio/skill/tenyearqingjian2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xiahoudun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界邓艾 `dengai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 屯田 | 兵农一体，以屯养战。 / 垦田南山，志在西川。 | `audio/skill/tuntian1.ogg`、`audio/skill/tuntian2.ogg` |
| 技能 | 凿险 | 良田厚土，足平蜀道之难。 / 效仿五丁开川，赢粮直捣黄龙。 | `audio/skill/zaoxian1.ogg`、`audio/skill/zaoxian.ogg`、`audio/skill/zaoxian2.ogg`、`audio/skill/zaoxian3.ogg` |
| 阵亡 | 阵亡 | 钟会！你为何害我！ | `audio/death/dengai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 王异 `wangyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 贞烈 | 虽是妇人，亦当奋身一搏！ / 为雪前耻，不惜吾身！ | `audio/skill/zhenlie1.ogg`、`audio/skill/zhenlie2.ogg`、`audio/skill/zhenlie3.ogg`、`audio/skill/noszhenlie1.ogg`、`audio/skill/noszhenlie2.ogg` |
| 技能 | 秘计 | 此计，可歼敌精锐！ / 此举，可破敌之围！ | `audio/skill/miji1.ogg`、`audio/skill/miji2.ogg`、`audio/skill/miji3.ogg`、`audio/skill/nosmiji1.ogg`、`audio/skill/nosmiji2.ogg`、`audio/skill/nosmiji3.ogg` |
| 阵亡 | 阵亡 | 月儿，不要责怪你爹爹。 | `audio/death/wangyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界曹操 `caocao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奸雄 | 夫英雄者，胸怀大志，腹有良谋！ / 燕雀安知鸿鹄之志！ | `audio/skill/tenyearjianxiong1.ogg`、`audio/skill/tenyearjianxiong2.ogg`、`audio/skill/nosjianxiong1.ogg`、`audio/skill/nosjianxiong2.ogg`、`audio/skill/jianxiong1.ogg`、`audio/skill/jianxiong.ogg`、`audio/skill/jianxiong2.ogg`、`audio/skill/jianxiong3.ogg`、`audio/skill/moujianxiong1.ogg`、`audio/skill/moujianxiong2.ogg` |
| 技能 | 清正 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qingzheng1.ogg`、`audio/skill/qingzheng2.ogg`、`audio/skill/mouqingzheng1.ogg`、`audio/skill/mouqingzheng2.ogg` |
| 技能 | 述志 | — | 未收录 |
| 技能 | 横槊 | — | 未收录 |
| 阵亡 | 阵亡 | 华佗何在…… | `audio/death/caocao_jie.mp3` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/caocao.ogg` |

## 界孙策 `sunce_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 激昂 | 策虽暗稚，窃有微志。 / 收合流散，东据吴会。 | `audio/skill/jiang1.ogg`、`audio/skill/jiang2.ogg`、`audio/skill/jiang3.ogg`、`audio/skill/moujiang1.ogg`、`audio/skill/moujiang2.ogg` |
| 技能 | 魂姿 | 江东新秀，由此崛起。 / 看汝等大展英气！ | `audio/skill/hunzi1.ogg`、`audio/skill/hunzi.ogg`、`audio/skill/hunzi2.ogg`、`audio/skill/hunzi3.ogg`、`audio/skill/mouhunzi1.ogg`、`audio/skill/mouhunzi2.ogg` |
| 技能 | 立军 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lijun1.ogg`、`audio/skill/lijun2.ogg` |
| 阵亡 | 阵亡 | 汝等，怎能受于吉蛊惑？ | `audio/death/sunce_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界孙坚 `sunjian_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 英魂 | 提刀奔走，灭敌不休。 / 贼寇草莽，我且出战。 | `audio/skill/yinghun1.ogg`、`audio/skill/yinghun2.ogg`、`audio/skill/yinghun3.ogg` |
| 技能 | 武烈 | 孙武之后，英烈勇战。 / 兴义之忠，忠烈之名。 | `audio/skill/tenyearwulie1.mp3`、`audio/skill/tenyearwulie2.mp3` |
| 技能 | 破虏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/polu1.ogg`、`audio/skill/polu2.ogg` |
| 阵亡 | 阵亡 | 袁术之辈，不可共谋！ | `audio/death/sunjian_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 程普 `chengpu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 疠火 | 将士们，引火对敌！ / 和我同归于尽吧！ | `audio/skill/lihuo1.ogg`、`audio/skill/lihuo2.ogg`、`audio/skill/lihuo3.ogg` |
| 技能 | 醇醪 | 唉，帐中不可无酒啊！ / 无碍，且饮一杯！ | `audio/skill/chunlao1.ogg`、`audio/skill/chunlao2.ogg`、`audio/skill/chunlao3.ogg`、`audio/skill/tenyearchunlao1.ogg`、`audio/skill/tenyearchunlao2.ogg` |
| 阵亡 | 阵亡 | 没，没有酒了…… | `audio/death/chengpu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界陆逊 `luxun_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谦逊 | 满招损，谦受益。 / 谦谦君子，温润如玉。 | `audio/skill/nosqianxun1.ogg`、`audio/skill/nosqianxun2.ogg`、`audio/skill/qianxun1.ogg`、`audio/skill/qianxun2.ogg` |
| 技能 | 连营 | 生生不息，源源不绝。 / 失之淡然，得之坦然。 | `audio/skill/noslianying1.ogg`、`audio/skill/noslianying2.ogg`、`audio/skill/lianying1.ogg`、`audio/skill/lianying2.ogg` |
| 阵亡 | 阵亡 | 我的未竟之业…… | `audio/death/luxun_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP孙尚香 `sunshangxiang_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 良助 | 吾愿携弩征战沙场，助君一战！ / 两国结盟，你我都是一家人！ | `audio/skill/liangzhu1.ogg`、`audio/skill/liangzhu2.ogg` |
| 技能 | 返乡 | 兄命难违，从此两别。 / 今昔一别，不知何日再见… | `audio/skill/fanxiang1.ogg`、`audio/skill/fanxiang2.ogg` |
| 阵亡 | 阵亡 | 东途难归，初心难追。 | `audio/death/sunshangxiang_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 王基 `wangji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奇制 | 声东击西，敌寇一网成擒！ / 吾意不在此地，已遣别部出发。 | `audio/skill/qizhi1.ogg`、`audio/skill/qizhi2.ogg` |
| 技能 | 进趋 | 建上昶水城，以逼夏口。 / 通川聚粮，伐吴之业，当步步为营。 | `audio/skill/jinqu1.ogg`、`audio/skill/jinqu2.ogg` |
| 阵亡 | 阵亡 | 天下之势，必归大魏，可恨未能得见呐。 | `audio/death/wangji.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 沮授 `jushou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 渐营 | 事需缓图，欲速不达也。 / 由缓至急，循循而进。 | `audio/skill/jianying1.ogg`、`audio/skill/jianying2.ogg`、`audio/skill/tenyearjianying1.ogg`、`audio/skill/tenyearjianying2.ogg` |
| 技能 | 矢北 | 命系袁氏，一心向北。 / 矢志于北，尽忠于国！ | `audio/skill/shibei1.ogg`、`audio/skill/shibei2.ogg`、`audio/skill/shibei3.ogg`、`audio/skill/tenyearshibei1.ogg`、`audio/skill/tenyearshibei2.ogg` |
| 阵亡 | 阵亡 | 智士凋亡，河北哀矣。 | `audio/death/jushou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 王平 `wangping`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 飞军 | 山地崎岖，也挡不住飞军破势！ / 无当飞军，伐叛乱，镇蛮夷！ | `audio/skill/feijun1.ogg`、`audio/skill/feijun2.ogg` |
| 技能 | 兵略 | 兵略者，明战胜攻取之数，形机之势，诈谲之变。 / 奇略兵术，敌，未能料之。 | `audio/skill/binglue1.mp3`、`audio/skill/binglue2.mp3` |
| 阵亡 | 阵亡 | 无当飞军，也有困于深林之时。 | `audio/death/wangping.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 祖茂 `zumao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 引兵 | 追兵凶猛，末将断后！ / 将军走此小道，追兵交我应付！ | `audio/skill/yinbing1.ogg`、`audio/skill/yinbing2.ogg` |
| 技能 | 绝地 | 困兽之斗，以全忠义！ / 提起武器，最后一搏！ | `audio/skill/juedi1.ogg`、`audio/skill/juedi2.ogg` |
| 阵亡 | 阵亡 | 孙将军，已经，安全了吧…… | `audio/death/zumao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 丁奉 `dingfeng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 短兵 | 众将官，短刀出鞘！ / 短兵轻甲也可取汝性命！ | `audio/skill/duanbing1.ogg`、`audio/skill/duanbing2.ogg` |
| 技能 | 奋迅 | 取封侯爵赏，正在今日！ / 给我拉过来！ | `audio/skill/fenxun1.ogg`、`audio/skill/fenxun2.ogg` |
| 阵亡 | 阵亡 | 这风太冷了。 | `audio/death/dingfeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界马岱 `madai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 马术 | — | 未收录 |
| 技能 | 潜袭 | 藏锋弑血头上刀，须臾剑影斩麒麟！ / 长史为其外，余暗为其内，魏延足定！ | `audio/skill/qianxi1.ogg`、`audio/skill/qianxi.ogg`、`audio/skill/qianxi2.ogg`、`audio/skill/nosqianxi1.ogg`、`audio/skill/nosqianxi2.ogg`、`audio/skill/nosqianxi3.ogg`、`audio/skill/tenyearqianxi1.ogg`、`audio/skill/tenyearqianxi2.ogg` |
| 阵亡 | 阵亡 | 文…文长，君何兀自回头？ | `audio/death/madai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 凌操 `lingcao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 独锋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/dufeng1.ogg`、`audio/skill/dufeng2.ogg` |
| 阵亡 | 阵亡 | 啊，此箭何来…… | `audio/death/lingcao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 乐进 `yuejin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 骁果 | 三军听我号令，不得撤退！ / 看我先登城头，立下首功！ | `audio/skill/xiaoguo1.ogg`、`audio/skill/xiaoguo2.ogg`、`audio/skill/xiaoguo3.ogg` |
| 阵亡 | 阵亡 | 箭疮发作，吾命休矣。 | `audio/death/yuejin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 蔡夫人 `caifuren`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 窃听 | 想欺我蔡氏，痴心妄想！ / 此人不露锋芒，断不可留。 | `audio/skill/qieting1.ogg`、`audio/skill/qieting2.ogg`、`audio/skill/tenyearqieting1.ogg`、`audio/skill/tenyearqieting2.ogg` |
| 技能 | 献州 | 献荆襄九郡，图一世之安。 / 丞相挟天威而至，吾等安敢不降？ | `audio/skill/xianzhou1.ogg`、`audio/skill/xianzhou2.ogg`、`audio/skill/xianzhou3.ogg`、`audio/skill/tenyearxianzhou1.ogg`、`audio/skill/tenyearxianzhou2.ogg` |
| 阵亡 | 阵亡 | 孤儿寡母，何必赶尽杀绝呢。 | `audio/death/caifuren.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 诸葛恪 `zhugeke`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 傲才 | 哼，易如反掌。 / 吾主圣明，泽被臣属。 | `audio/skill/aocai1.ogg`、`audio/skill/aocai2.ogg`、`audio/skill/tenyearaocai1.ogg`、`audio/skill/tenyearaocai2.ogg` |
| 技能 | 黩武 | 全力攻城，言退者，斩！ / 破曹大功，正在今朝！ | `audio/skill/duwu1.ogg`、`audio/skill/duwu2.ogg`、`audio/skill/tenyearduwu1.ogg`、`audio/skill/tenyearduwu2.ogg` |
| 阵亡 | 阵亡 | 重权震主，是我疏忽了。 | `audio/death/zhugeke.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 李通 `litong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 推锋 | 摧锋陷阵，以杀贼首。 / 敌锋之锐，我已尽知。 | `audio/skill/tuifeng1.ogg`、`audio/skill/tuifeng2.ogg` |
| 阵亡 | 阵亡 | 战死沙场，快哉！ | `audio/death/litong.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 严颜 `yanyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 拒战 | 砍头便砍头，何为怒邪！ / 我州但有断头将军，无降将军也！ | `audio/skill/juzhan1.ogg`、`audio/skill/juzhan2.ogg` |
| 阵亡 | 阵亡 | 宁可断头死，安能屈膝降？ | `audio/death/yanyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界许劭 `xushao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 盈门 | — | 未收录 |
| 技能 | 评鉴 | （本地语音已收录，暂无官方台词文本） | `audio/skill/pingjian1.ogg`、`audio/skill/pingjian2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xushao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 许劭 `xushao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 评荐 | （本地语音已收录，暂无官方台词文本） | `audio/skill/pingjian1.ogg`、`audio/skill/pingjian2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/xushao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 钟琰 `zhongyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 博览 | 博览群书，融会贯通。 / 博览于文，约之以礼。 | `audio/skill/bolan1.mp3`、`audio/skill/bolan2.mp3` |
| 技能 | 仪法 | 仪法不明，则实不称名。 / 仪法明晰，则长治久安。 | `audio/skill/yifa1.mp3`、`audio/skill/yifa2.mp3` |
| 阵亡 | 阵亡 | 嗟尔姜任，邈不我留。 | `audio/death/zhongyan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 张裕 `zhangyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 相谶 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiangchen1.ogg`、`audio/skill/xiangchen2.ogg` |
| 技能 | 命定 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mingding1.ogg`、`audio/skill/mingding2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhangyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP诸葛亮 `zhugeliang_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 并驱 | — | 未收录 |
| 技能 | 燔心 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhugeliang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界鲁肃 `lusu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 好施 | 仗义疏财，深得人心！ / 招聚少年，给其衣食。 | `audio/skill/haoshi1.ogg`、`audio/skill/haoshi.ogg`、`audio/skill/haoshi2.ogg` |
| 技能 | 缔盟 | 深知其奇，相与亲结。 / 同盟之人，言归于好。 | `audio/skill/dimeng1.ogg`、`audio/skill/dimeng2.ogg` |
| 阵亡 | 阵亡 | 一生为国，纵死无憾！ | `audio/death/lusu_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界张松 `zhangsong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 强识 | 今观丞相之威，可比当年董卓英雄十倍！ / 丞相有情有义，吾等西川陋人岂敢比之？ | `audio/skill/tenyearqiangshi1.mp3`、`audio/skill/tenyearqiangshi2.mp3` |
| 技能 | 献图 | 既入汉中，皇叔得川乃是天意！ / 入川在即，皇叔何拒吾等仁义之谏？ | `audio/skill/xiantu1.ogg`、`audio/skill/xiantu2.ogg` |
| 阵亡 | 阵亡 | 在下真是庄松啊…！ | `audio/death/zhangsong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界曹叡 `caorui`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 恢拓 | （本地语音已收录，暂无官方台词文本） | `audio/skill/huituo1.ogg`、`audio/skill/huituo2.ogg` |
| 技能 | 明鉴 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mingjian1.ogg`、`audio/skill/mingjian2.ogg` |
| 技能 | 兴衰 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xingshuai1.ogg`、`audio/skill/xingshuai2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/caorui.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 刘协 `liuxie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天命 | 朕乃大汉皇帝，天命之子！ / 皇汉国祚，千年不息。 | `audio/skill/tianming1.ogg`、`audio/skill/tianming2.ogg`、`audio/skill/tianming3.ogg` |
| 技能 | 密诏 | 爱卿世受皇恩，堪此重任。 / 此诏事关重大，切记小心行事。 | `audio/skill/mizhao1.ogg`、`audio/skill/mizhao2.ogg`、`audio/skill/mizhao3.ogg` |
| 技能 | 坠庭 | — | 未收录 |
| 阵亡 | 阵亡 | 为什么不把复兴汉室的权力交给我…… | `audio/death/liuxie.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界孙乾 `sunqian_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谦雅 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qianya1.ogg`、`audio/skill/qianya2.ogg` |
| 技能 | 说盟 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shuomeng1.ogg`、`audio/skill/shuomeng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/sunqian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界顾雍 `guyong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 慎行 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearshenxing1.ogg`、`audio/skill/tenyearshenxing2.ogg`、`audio/skill/shenxing1.ogg`、`audio/skill/shenxing2.ogg` |
| 技能 | 秉壹 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearbingyi1.ogg`、`audio/skill/tenyearbingyi2.ogg`、`audio/skill/bingyi1.ogg`、`audio/skill/bingyi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_guyong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 星徐晃 `xuhuang_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 治严 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhiyan1.ogg`、`audio/skill/zhiyan2.ogg`、`audio/skill/tenyearzhiyan1.ogg`、`audio/skill/tenyearzhiyan2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xing_xuhuang.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/xingxuhuang.ogg` |

## 马良 `maliang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 自书 | 慢着，让我来！ / 身外之物，不要也罢！ | `audio/skill/zishu1.ogg`、`audio/skill/zishu2.ogg` |
| 技能 | 应援 | 接好嘞！ / 好牌只用一次怎么够？ | `audio/skill/yingyuan1.ogg`、`audio/skill/yingyuan2.ogg` |
| 阵亡 | 阵亡 | 我的使命，完成了吗…… | `audio/death/maliang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙邵 `sunshao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 弼政 | 弼亮四世，正色率下。 / 弼佐辅君，国事政法。 | `audio/skill/bizheng1.ogg`、`audio/skill/bizheng2.ogg` |
| 技能 | 佚典 | 无传书卷记，功过自有评。 / 佚以典传，千秋谁记。 | `audio/skill/yidian1.ogg`、`audio/skill/yidian2.ogg` |
| 阵亡 | 阵亡 | 此去一别，难见文举。 | `audio/death/sunshao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋沮授 `jushou_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 佐军 | — | 未收录 |
| 技能 | 暮往 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/jushou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP许靖 `xujing_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 赏誉 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spshangyu1.ogg`、`audio/skill/spshangyu2.ogg` |
| 技能 | 才瑕 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spcaixia1.ogg`、`audio/skill/spcaixia2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xujing.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族杨彪 `yangbiao_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 间难 | 上既临危遘难，臣当尽节卫主。 / 事君不避难，凛身危困间。 | `audio/skill/jiannan1.mp3`、`audio/skill/jiannan2.mp3` |
| 技能 | 义叱 | 黎民重迁，动易安难，遑论宗庙社稷！ / 捐宗庙，弃园陵，岂是为国事者所为！ | `audio/skill/yichi1.mp3`、`audio/skill/yichi2.mp3` |
| 技能 | 去惑 | 君子曰，臣治烦去惑者也，是以伏死而争。 / 杨氏累世清德，当守家风，去三惑。 | `audio/skill/quhuo1.mp3`、`audio/skill/quhuo2.mp3` |
| 阵亡 | 阵亡 | 见华岳松枯，闻五色鸟啼…… | `audio/death/yangbiao_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 星诸葛瑾 `zhugejin_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 尊谏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zunjian1.ogg`、`audio/skill/zunjian2.ogg` |
| 技能 | 弘雅 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhugejin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界荀彧 `xunyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 驱虎 | 两虎相斗，旁观成败。 / 驱兽相争，坐收渔利。 | `audio/skill/quhu1.ogg`、`audio/skill/quhu2.ogg`、`audio/skill/quhu3.ogg` |
| 技能 | 节命 | 含气在胸，有进无退。 / 蕴节于形，生死无惧。 | `audio/skill/jieming1.ogg`、`audio/skill/jieming2.ogg` |
| 阵亡 | 阵亡 | 一招不慎，为虎所噬…… | `audio/death/xunyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界小乔 `xiaoqiao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天香 | 碧玉闺秀，只可远观。 / 你岂会懂我的美丽？ | `audio/skill/tenyeartianxiang1.ogg`、`audio/skill/tenyeartianxiang2.ogg`、`audio/skill/tenyeartianxiang3.ogg`、`audio/skill/tianxiang1.ogg`、`audio/skill/tianxiang2.ogg`、`audio/skill/tianxiang3.ogg`、`audio/skill/moutianxiang1.ogg`、`audio/skill/moutianxiang2.ogg` |
| 技能 | 红颜 | 红颜娇花好，折花门前盼。 / 我的容貌，让你心动了吗？ | `audio/skill/hongyan.ogg` |
| 阵亡 | 阵亡 | 同心而离居，忧伤以终老…… | `audio/death/xiaoqiao_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 戏志才 `xizhicai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天妒 | 天意，不可逆。 / 既是如此。 | `audio/skill/tiandu1.ogg`、`audio/skill/tiandu2.ogg`、`audio/skill/tiandu3.ogg` |
| 技能 | 先辅 | 辅佐明君，从一而终。 / 吾于此生，竭尽所能。 / 吾于此生，竭尽所能。春蚕至死，蜡炬成灰！ / 愿为主公，尽我所能。 / 愿为主公，尽我所能。赠人玫瑰，手有余香。 / 主公之幸，我之幸也。 | `audio/skill/xianfu1.ogg`、`audio/skill/xianfu2.ogg`、`audio/skill/xianfu3.ogg` |
| 技能 | 筹策 | 一筹一划，一策一略。 / 主公之忧，吾之所思也。 | `audio/skill/chouce1.ogg`、`audio/skill/chouce2.ogg` |
| 阵亡 | 阵亡 | 为何……不再给我……一点点时间…… | `audio/death/xizhicai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋郭嘉 `guojia_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天妒 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoutiandu1.ogg`、`audio/skill/mobilemoutiandu2.ogg`、`audio/skill/tiandu1.ogg`、`audio/skill/tiandu2.ogg`、`audio/skill/tiandu3.ogg` |
| 技能 | 遗计 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemouyiji1.ogg`、`audio/skill/mobilemouyiji2.ogg`、`audio/skill/yiji1.ogg`、`audio/skill/yiji2.ogg`、`audio/skill/nosyiji1.ogg`、`audio/skill/nosyiji2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_guojia.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 钟繇 `zhongyao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 活墨 | 笔墨写春秋，挥毫退万敌！ / 妙笔在手，研墨在心。 | `audio/skill/huomo1.ogg`、`audio/skill/huomo2.ogg` |
| 技能 | 佐定 | 只有忠心，没有谋略是不够的。 / 承君恩宠，报效国家！ | `audio/skill/zuoding1.ogg`、`audio/skill/zuoding2.ogg` |
| 阵亡 | 阵亡 | 墨尽，岁终。 | `audio/death/zhongyao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界陈群 `chenqun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 品第 | — | 未收录 |
| 技能 | 法恩 | （本地语音已收录，暂无官方台词文本） | `audio/skill/faen1.ogg`、`audio/skill/faen2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/chenqun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界法正 `fazheng_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 恩怨 | 恩重如山，必报之以雷霆之势！ / 怨深似海，必还之以烈火之怒！ | `audio/skill/tenyearenyuan1.ogg`、`audio/skill/tenyearenyuan2.ogg`、`audio/skill/nosenyuan1.ogg`、`audio/skill/nosenyuan2.ogg`、`audio/skill/nosenyuan3.ogg`、`audio/skill/enyuan1.ogg`、`audio/skill/enyuan2.ogg`、`audio/skill/mouenyuan1.ogg`、`audio/skill/mouenyuan2.ogg` |
| 技能 | 眩惑 | 眩惑之术，非为迷惑，乃为明辨贤愚。 / 以眩惑试人心，以真情待贤才，方能得天下。 | `audio/skill/tenyearxuanhuo1.ogg`、`audio/skill/tenyearxuanhuo2.ogg`、`audio/skill/nosxuanhuo1.ogg`、`audio/skill/nosxuanhuo2.ogg`、`audio/skill/xuanhuo1.ogg`、`audio/skill/xuanhuo2.ogg`、`audio/skill/mouxuanhuo1.ogg`、`audio/skill/mouxuanhuo2.ogg` |
| 阵亡 | 阵亡 | 孝直不忠，不能佑主公复汉室了…… | `audio/death/fazheng_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界周妃 `zhoufei_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 良姻 | （本地语音已收录，暂无官方台词文本） | `audio/skill/liangyin1.ogg`、`audio/skill/liangyin2.ogg` |
| 技能 | 箜声 | （本地语音已收录，暂无官方台词文本） | `audio/skill/kongsheng1.ogg`、`audio/skill/kongsheng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhoufei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界夏侯氏 `xiahoushi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 樵拾 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qiaoshi1.ogg`、`audio/skill/qiaoshi2.ogg`、`audio/skill/tenyearqiaoshi1.ogg`、`audio/skill/tenyearqiaoshi2.ogg`、`audio/skill/mouqiaoshi1.ogg`、`audio/skill/mouqiaoshi2.ogg` |
| 技能 | 燕语 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mouyanyu1.ogg`、`audio/skill/mouyanyu2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/xiahoushi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界徐庶 `xushu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 诛害 | 善恶有报，天道轮回。 / 早知今日，何必当初。 | `audio/skill/zhuhai1.ogg`、`audio/skill/zhuhai2.ogg`、`audio/skill/tenyearzhuhai1.ogg`、`audio/skill/tenyearzhuhai2.ogg` |
| 技能 | 潜心 | 既遇明主，天下可图。 / 弃武从文，安邦卫国。 | `audio/skill/qianxin1.ogg`、`audio/skill/qianxin2.ogg`、`audio/skill/tenyearqianxin1.ogg`、`audio/skill/tenyearqianxin2.ogg` |
| 阵亡 | 阵亡 | 母亲，孩儿尽孝来了。 | `audio/death/xushu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 崔琰 `cuiyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 雅俊 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yajun1.ogg`、`audio/skill/yajun2.ogg` |
| 技能 | 尊嫡 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zundi1.ogg`、`audio/skill/zundi2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/cuiyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 鲁芝 `luzhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 清忠 | 执政为民，当尽我所能。 / 吾自幼流离失所，更能体恤百姓之苦。 | `audio/skill/qingzhong1.ogg`、`audio/skill/qingzhong2.ogg` |
| 技能 | 卫境 | 战事兴起，最苦的仍是百姓。 / 国乃大家，保大家才有小家。 | `audio/skill/weijing1.ogg`、`audio/skill/weijing2.ogg` |
| 阵亡 | 阵亡 | 年迈力微，是该告老还乡了。 | `audio/death/luzhi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族陈群 `chenqun_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 革制 | （本地语音已收录，暂无官方台词文本） | `audio/skill/gezhi1.ogg`、`audio/skill/gezhi2.ogg` |
| 技能 | 明典 | — | 未收录 |
| 技能 | 士则 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/chenqun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族王浑 `wanghun_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 抚循 | 东吴遗民惶惶，宜抚而不宜罚。 / 江东新附，不可以严法度之。 | `audio/skill/fuxun1.mp3`、`audio/skill/fuxun2.mp3` |
| 技能 | 沉雅 | 喜怒不现于形，此为执中之道。 / 胸有万丈之海，故而波澜不惊。 | `audio/skill/chenya1.mp3`、`audio/skill/chenya2.mp3` |
| 技能 | 中流 | 国潮汹涌，当为中流之砥柱。 / 执剑斩巨浪，息风波者出我辈。 | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | 灭国之功本属我，奈何罔做他人衣。 | `audio/death/wanghun_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 势田丰 `tianfeng_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 刚鲠 | （本地语音已收录，暂无官方台词文本） | `audio/skill/ganggeng1.ogg`、`audio/skill/ganggeng2.ogg`、`audio/skill/ganggeng3.ogg` |
| 技能 | 死谏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/sijian1.ogg`、`audio/skill/sijian2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilebs_tianfeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋戏志才 `xizhicai_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 薪传 | 火光虽微，但火种不灭。 / 此身虽朽，未竟之谋当付来人。 | `audio/skill/xinchuan1.ogg`、`audio/skill/xinchuan2.ogg` |
| 技能 | 金烬 | 当燃至最后一刻，照亮前路。 / 余下的，便交给你了。 | `audio/skill/jinjin1.ogg`、`audio/skill/jinjin2.ogg` |
| 阵亡 | 阵亡 | 望主公寻得那继我薪火之人…… | `audio/death/xizhicai_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 李婉 `liwan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 联对 | （本地语音已收录，暂无官方台词文本） | `audio/skill/liandui1.ogg`、`audio/skill/liandui2.ogg` |
| 技能 | 别君 | （本地语音已收录，暂无官方台词文本） | `audio/skill/biejun1.ogg`、`audio/skill/biejun2.ogg` |
| 阵亡 | 阵亡 | 及尔偕老，老使我怨。 | `audio/death/liwan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP陈群 `chenqun_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 定品 | （本地语音已收录，暂无官方台词文本） | `audio/skill/dingpin1.ogg`、`audio/skill/dingpin2.ogg` |
| 技能 | 法恩 | （本地语音已收录，暂无官方台词文本） | `audio/skill/faen1.ogg`、`audio/skill/faen2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_chenqun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 势陈群 `chenqun_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 定品 | （本地语音已收录，暂无官方台词文本） | `audio/skill/dingpin1.ogg`、`audio/skill/dingpin2.ogg` |
| 技能 | 法恩 | （本地语音已收录，暂无官方台词文本） | `audio/skill/faen1.ogg`、`audio/skill/faen2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/chenqun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙资刘放 `sunziliufang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 勤慎 | — | 未收录 |
| 技能 | 伪谠 | — | 未收录 |
| 阵亡 | 阵亡 | 唉，树倒猢狲散，鼓破众人锤啊！ | `audio/death/sunziliufang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 步骘 `buzhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 弘德 | 德无单行，福必双至。 / 江南重义，东吴尚德。 | `audio/skill/hongde1.ogg`、`audio/skill/hongde2.ogg` |
| 技能 | 定叛 | 从孙者生，从刘者死！ / 多行不义必自毙！ | `audio/skill/dingpan1.ogg`、`audio/skill/dingpan2.ogg` |
| 阵亡 | 阵亡 | 交州已定，主公尽可放心。 | `audio/death/buzhi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 卫兹 `weizi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 援资 | 不过是些身外之物罢了。 / 兹之家资，将军可尽取之。 | `audio/skill/yuanzi1.ogg`、`audio/skill/yuanzi2.ogg` |
| 技能 | 烈节 | 头可断，然节不可夺。 / 血可流，而志不可改。 | `audio/skill/liejie1.ogg`、`audio/skill/liejie2.ogg` |
| 阵亡 | 阵亡 | 敌军势众，速退！ | `audio/death/weizi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 蒯良蒯越 `kuailiangkuaiyue`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 荐降 | 曹公得荆不喜，喜得吾二人足矣。 / 得遇曹公，吾之幸也。 | `audio/skill/jiandjiang1.mp3`、`audio/skill/jiandjiang2.mp3` |
| 技能 | 审时 | 深中足智，鉴时审情。 / 数语之言，审时度势。 | `audio/skill/shenshi1.ogg`、`audio/skill/shenshi2.ogg` |
| 阵亡 | 阵亡 | 表不能善用，所憾也。 | `audio/death/kuailiangkuaiyue.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀彧 `xunyu_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 定安 | 今人心思动，非天子无以讨不臣。 / 现大乱将起，非英杰无以定海内。 | `audio/skill/dingan1.mp3`、`audio/skill/dingan2.mp3` |
| 技能 | 抚宁 | 内外协一，方定天下社稷。 / 屯田养战，此为乱世良方。 | `audio/skill/tenyearfuning1.ogg`、`audio/skill/tenyearfuning2.ogg` |
| 技能 | 蹈节 | 魏公之议，恕宁死不从。 / 荀氏家风，唯忠节二字。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 生无救时，今唯死矣。 | `audio/death/xunyu_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 卞玥 `bianyue`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 庇族 | （本地语音已收录，暂无官方台词文本） | `audio/skill/bizu1.ogg`、`audio/skill/bizu2.ogg` |
| 技能 | 无胁 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wuxie1.ogg`、`audio/skill/wuxie2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/bianyue.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 阮瑀 `ruanyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 兴作 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xingzuo1.ogg`、`audio/skill/xingzuo2.ogg` |
| 技能 | 妙弦 | （本地语音已收录，暂无官方台词文本） | `audio/skill/miaoxian1.ogg`、`audio/skill/miaoxian2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/ruanyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陈登 `chendeng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 周旋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhouxuan1.ogg`、`audio/skill/zhouxuan2.ogg` |
| 技能 | 丰积 | 此退彼进，月亏待盈。 / 取舍有道，待机而赢。 | `audio/skill/fengji1.ogg`、`audio/skill/fengji2.ogg` |
| 阵亡 | 阵亡 | 可无命，不可无脍…… | `audio/death/chendeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 甘夫人 `ganfuren`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 智诫 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhijie1.ogg`、`audio/skill/zhijie2.ogg` |
| 技能 | 淑慎 | 妾身无恙，相公请安心征战。 / 船到桥头自然直。 | `audio/skill/shushen1.ogg`、`audio/skill/shushen2.ogg` |
| 阵亡 | 阵亡 | 请替我照顾好阿斗…… | `audio/death/ganfuren.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 丁夫人 `dingfuren`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 讽言 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fengyan1.ogg`、`audio/skill/fengyan2.ogg` |
| 技能 | 抚悼 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fudao1.ogg`、`audio/skill/fudao2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## SP陈登 `chendeng_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 望族 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wangzu1.ogg`、`audio/skill/wangzu2.ogg` |
| 技能 | 营说 | — | 未收录 |
| 技能 | 扶援 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fuyuan1.ogg`、`audio/skill/fuyuan2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/chendeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋黄权 `huangquan_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 巧对 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qiaodui1.ogg`、`audio/skill/qiaodui2.ogg` |
| 技能 | 推诚 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tuicheng1.ogg`、`audio/skill/tuicheng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/thmou_huangquan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 徐氏 `xushi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 问卦 | 阴阳相生相克，万事周而复始。 / 卦不能佳，可须异日。 | `audio/skill/wengua1.ogg`、`audio/skill/wengua2.ogg` |
| 技能 | 伏诛 | 我连做梦都在等这一天呢！ / 既然来了，就别想走了！ | `audio/skill/fuzhu1.ogg`、`audio/skill/fuzhu2.ogg` |
| 阵亡 | 阵亡 | 莫问前程凶吉，但求落幕无悔。 | `audio/death/xushi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 董和 `donghe`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 抑盈 | — | 未收录 |
| 技能 | 抚恤 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 徐馨 `xuxin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 育贤 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yuxian1.ogg`、`audio/skill/yuxian2.ogg` |
| 技能 | 愍善 | （本地语音已收录，暂无官方台词文本） | `audio/skill/minshan1.ogg`、`audio/skill/minshan2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/xuxin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界陈宫 `chengong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 明策 | 阁下若纳此谋，则大业可成也！ / 形势如此，将军可按计行事。 | `audio/skill/tenyearmingce1.ogg`、`audio/skill/tenyearmingce2.ogg`、`audio/skill/mingce1.ogg`、`audio/skill/mingce2.ogg`、`audio/skill/moumingce1.ogg`、`audio/skill/moumingce2.ogg` |
| 技能 | 智迟 | 不若先行退避，再做打算。 / 敌势汹汹，不宜与其交锋。 | `audio/skill/zhichi1.ogg`、`audio/skill/zhichi2.ogg`、`audio/skill/zhichi3.ogg`、`audio/skill/mouzhichi1.ogg`、`audio/skill/mouzhichi2.ogg` |
| 阵亡 | 阵亡 | 一步迟，步步迟啊。 | `audio/death/chengong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界关平 `guanping_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 龙吟 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearlongyin1.ogg`、`audio/skill/tenyearlongyin2.ogg`、`audio/skill/longyin1.ogg`、`audio/skill/longyin2.ogg` |
| 技能 | 竭勇 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_guanping.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 李肃 `lisu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 利熏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lixun1.ogg`、`audio/skill/lixun2.ogg` |
| 技能 | 馈珠 | （本地语音已收录，暂无官方台词文本） | `audio/skill/kuizhu1.ogg`、`audio/skill/kuizhu2.ogg` |
| 阵亡 | 阵亡 | 忘恩负义之徒！ | `audio/death/lisu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界刘禅 `liushan_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 享乐 | 美好的日子，应该好好享受。 / 诶嘿嘿嘿，还是玩耍快乐。 | `audio/skill/xiangle1.ogg`、`audio/skill/xiangle2.ogg`、`audio/skill/xiangle3.ogg` |
| 技能 | 放权 | 蜀汉有相父在，我可安心。 / 这些事情，你们安排就好。 | `audio/skill/fangquan1.ogg`、`audio/skill/fangquan2.ogg` |
| 技能 | 若愚 | 若愚故泰，巧骗众人。 / 愚昧者，非真傻也。 | `audio/skill/ruoyu.ogg` |
| 阵亡 | 阵亡 | 将军英勇，我…我投降…… | `audio/death/liushan_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 潘濬 `panjun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 观微 | 天下未定，请主公以大局为重。 / 今日宴请诸位，有要事相商。 | `audio/skill/guanwei1.ogg`、`audio/skill/guanwei2.ogg` |
| 技能 | 公清 | 尔辈何故与降虏交善。 / 豪将在外，增兵必成祸患啊！ | `audio/skill/gongqing1.ogg`、`audio/skill/gongqing2.ogg` |
| 阵亡 | 阵亡 | 耻失荆州，耻失荆州啊！ | `audio/death/panjun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 赵俨 `zhaoyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 同协 | 分则必败，合则可胜。 / 唯同心协力，方可破敌。 | `audio/skill/tongxie1.ogg`、`audio/skill/tongxie2.ogg` |
| 阵亡 | 阵亡 | 援军不至，樊城之围难解。 | `audio/death/zhaoyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族杨众 `yangzhong_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 绝途 | 此天子銮驾，尔可有异心耶？ / 断途绝路，莫使凉州人追来！ | `audio/skill/juetu1.mp3`、`audio/skill/juetu2.mp3` |
| 技能 | 苦渡 | 大河汤汤，行路艰难辛苦。 / 羁途苦旅，终见月明花开。 | `audio/skill/kudu1.mp3`、`audio/skill/kudu2.mp3` |
| 技能 | 去惑 | 莫愁前路漫漫，脚下便是归途。 / 多疑离情无用，长歌可以当哭。 | `audio/skill/quhuo1.mp3`、`audio/skill/quhuo2.mp3` |
| 阵亡 | 阵亡 | 为之奈何，为之奈何！ | `audio/death/yangzhong_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP张翼 `zhangyi_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 殿军 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spdianjun1.ogg`、`audio/skill/spdianjun2.ogg` |
| 技能 | 亢锐 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spkangrui1.ogg`、`audio/skill/spkangrui2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/sp_zhangyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 胡班 `huban`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 晖云 | 舍身饲离火，不负万古名。 / 义士今犹在，青笺气千云。 | `audio/skill/huiyun1.ogg`、`audio/skill/huiyun2.ogg` |
| 阵亡 | 阵亡 | 无耻鼠辈，吾耻与为伍。 | `audio/death/huban.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 马忠 `mazhong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 抚蛮 | 恩威并施，蛮夷可为我所用。 / 发兵器了。 | `audio/skill/fuman1.ogg`、`audio/skill/fuman2.ogg` |
| 阵亡 | 阵亡 | 丞相不在，你们竟然…… | `audio/death/mazhong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP貂蝉 `diaochan_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 秘会 | — | 未收录 |
| 技能 | 死志 | — | 未收录 |
| 阵亡 | 阵亡 | 父亲大人，对不起。 | `audio/death/diaochan_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 桓阶 `huanjie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谏立 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jianli1.ogg`、`audio/skill/jianli2.ogg` |
| 技能 | 清政 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qingzheng1.ogg`、`audio/skill/qingzheng2.ogg`、`audio/skill/mouqingzheng1.ogg`、`audio/skill/mouqingzheng2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/huanjie.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 势桓阶 `huanjie_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 共谋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/gongmou1.ogg`、`audio/skill/gongmou2.ogg` |
| 技能 | 正朔 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/huanjie.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋鲁肃 `lusu_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 独断 | 图高帝之业，观曹操凶衅，不患贫而患不安。 / 坐东南吴会，望九州离乱，不患寡而患不均。 | `audio/skill/mobilemoududuan1.mp3`、`audio/skill/mobilemoududuan2.mp3` |
| 技能 | 英略 | 盟堪市肆，近宅兴家，醉宾客而能贵东主。 / 势如明渠，决川距海，活支流然尽注五湖。 | `audio/skill/mobilemouyinglue1.mp3`、`audio/skill/mobilemouyinglue2.mp3` |
| 技能 | 盟势 | 商人趋利，察，虽万难必蹈。 / 商人择良，用，虽一布必慎。 | `audio/skill/mengshi1.ogg`、`audio/skill/mengshi2.ogg` |
| 阵亡 | 阵亡 | 利来利往，黄泉路上熙攘… | `audio/death/lusu_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 刘繇 `liuyao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 野破 | — | 未收录 |
| 技能 | 狭局 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/liuyao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 阮籍 `ruanji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 同醉 | — | 未收录 |
| 技能 | 咏怀 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_ruanji.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族王昶 `wangchang_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 开济 | 开济国朝之心，可曰昭昭。 / 开大胜之世，匡大魏之朝。 | `audio/skill/kaiji1.ogg`、`audio/skill/kaiji2.ogg` |
| 技能 | 中流 | 吾族以国为重，故可为之中流。 / 柱国之重担，击水之中流。 | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | 大任未继，如何长眠九泉。 | `audio/death/wangchang_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 枣祗 `zaozhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 积粟 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 马钧 `majun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 巧思 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qiaosi1.ogg`、`audio/skill/qiaosi2.ogg`、`audio/skill/qiaosi3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_majun.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/mobile_majun.ogg` |

## 廖化 `liaohua`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 当先 | 先锋就由老夫来当！ / 看我先行破敌！ | `audio/skill/dangxian1.ogg`、`audio/skill/dangxian.ogg`、`audio/skill/dangxian2.ogg`、`audio/skill/dangxian3.ogg`、`audio/skill/tenyeardangxian1.ogg`、`audio/skill/tenyeardangxian2.ogg` |
| 技能 | 伏枥 | 今天是个拼命的好日子，哈哈哈！ / 有老夫在，蜀汉就不会倒下！ | `audio/skill/fuxi1.mp3`、`audio/skill/fuxi2.mp3` |
| 阵亡 | 阵亡 | 今后，就靠你们了…… | `audio/death/liaohua.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 胡烈 `hulie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 传舆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chuanyu1.ogg`、`audio/skill/chuanyu2.ogg` |
| 技能 | 倚投 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yitou1.ogg`、`audio/skill/yitou2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/hulie.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 昌豨 `changxi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 反侧 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 刘兰芝 `liulanzhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 相赴 | — | 未收录 |
| 技能 | 一心 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 向宠 `xiangchong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 维律 | — | 未收录 |
| 技能 | 同裳 | — | 未收录 |
| 阵亡 | 阵亡 | 蛮夷怀异，战乱难平…… | `audio/death/xiangchong.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP钟繇 `zhongyao_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 活墨 | （本地语音已收录，暂无官方台词文本） | `audio/skill/huomo1.ogg`、`audio/skill/huomo2.ogg` |
| 技能 | 佐定 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zuoding1.ogg`、`audio/skill/zuoding2.ogg` |
| 技能 | 挥毫 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhongyao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP鲁肃 `lusu_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 赈济 | — | 未收录 |
| 技能 | 盟谟 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/lusu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 费诗 `feishi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 攒和 | — | 未收录 |
| 技能 | 按祚 | （本地语音已收录，暂无官方台词文本） | `audio/skill/anzuo1.ogg`、`audio/skill/anzuo2.ogg`、`audio/skill/anzuo3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 刘永 `liuyong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 诛佞 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuning1.ogg`、`audio/skill/zhuning2.ogg` |
| 技能 | 封乡 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fengxiang1.ogg`、`audio/skill/fengxiang2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/liuyong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹嵩 `caosong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 礼赂 | 乱狱滋丰，以礼赂之。 / 微薄之礼，聊表敬意！ | `audio/skill/lilu1.ogg`、`audio/skill/lilu2.ogg` |
| 技能 | 翊正 | 玉树盈阶，望子成龙！ / 择善者，翊赞季兴。 | `audio/skill/yizheng1.ogg`、`audio/skill/yizheng2.ogg` |
| 阵亡 | 阵亡 | 孟德，勿忘汝父之仇！ | `audio/death/caosong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 管宁 `guanning`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 遁世 | （本地语音已收录，暂无官方台词文本） | `audio/skill/dunshi1.ogg`、`audio/skill/dunshi2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/guanning.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP董昭 `dongzhao_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 先略 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xianlve1.ogg`、`audio/skill/xianlve2.ogg` |
| 技能 | 造王 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zaowang1.ogg`、`audio/skill/zaowang2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/dongzhao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋袁术 `yuanshu_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 矜名 | 士举义或举利，吾，当举大名耳！ / 人生百代，我欲垂名于青史。 | `audio/skill/jinming1.ogg`、`audio/skill/jinming2.ogg` |
| 技能 | 枭噬 | 胸有欲壑，泰山难填、息壤难掩。 / 子欲奉汝之骨肉为宴否？ | `audio/skill/xiaoshi1.ogg`、`audio/skill/xiaoshi2.ogg` |
| 技能 | 伪帝 | （本地语音已收录，暂无官方台词文本） | `audio/skill/weidi1.ogg`、`audio/skill/weidi2.ogg` |
| 阵亡 | 阵亡 | 谋事在人，奈何成事不在人。 | `audio/death/yuanshu_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 庞德公 `pangdegong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 和洽 | （本地语音已收录，暂无官方台词文本） | `audio/skill/heqia1.ogg`、`audio/skill/heqia2.ogg` |
| 技能 | 隐逸 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yinyi1.ogg`、`audio/skill/yinyi2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/pangdegong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 神鲁肃 `lusu_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 榻谟 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tamo1.ogg`、`audio/skill/tamo2.ogg` |
| 技能 | 定州 | — | 未收录 |
| 技能 | 智盟 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhimeng1.ogg`、`audio/skill/zhimeng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_shenlusu.ogg` |
| 胜利 | 胜利 | — | `audio/win/mobile_shenlusu.ogg` |

## SP曹髦 `caomao_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 潜龙 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qianlong1.ogg`、`audio/skill/qianlong2.ogg` |
| 技能 | 助势 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhushi1.ogg`、`audio/skill/zhushi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_caomao.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/mobile_caomao.ogg` |

## 吴懿 `wuyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奔袭 | 袭敌千里，溃敌百步！ / 奔战万里，袭关斩将。 | `audio/skill/benxi1.ogg`、`audio/skill/benxi2.ogg`、`audio/skill/tenyearbenxi1.ogg`、`audio/skill/tenyearbenxi2.ogg` |
| 技能 | 识变 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shibian1.ogg`、`audio/skill/shibian2.ogg` |
| 阵亡 | 阵亡 | 奔波已疲，难以，再战…… | `audio/death/wuyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 乐就 `yuejiu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 催进 | （本地语音已收录，暂无官方台词文本） | `audio/skill/cuijin1.ogg`、`audio/skill/cuijin2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/yuejiu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 来莺儿 `laiyinger`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 绡舞 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiaowu1.ogg`、`audio/skill/xiaowu2.ogg` |
| 技能 | 化萍 | （本地语音已收录，暂无官方台词文本） | `audio/skill/huaping1.ogg`、`audio/skill/huaping2.ogg` |
| 技能 | ☆沙舞 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/laiyinger.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 数曹冲 `caochong_shu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 称象 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chengxiang1.ogg`、`audio/skill/chengxiang2.ogg`、`audio/skill/noschengxiang1.ogg`、`audio/skill/noschengxiang2.ogg` |
| 技能 | 仁心 | （本地语音已收录，暂无官方台词文本） | `audio/skill/renxin1.ogg`、`audio/skill/renxin2.ogg`、`audio/skill/nosrenxin1.ogg`、`audio/skill/nosrenxin2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/caochong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 留赞 `liuzan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奋音 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fenyin1.ogg`、`audio/skill/fenyin2.ogg`、`audio/skill/tenyearfenyin1.ogg`、`audio/skill/tenyearfenyin2.ogg`、`audio/skill/tenyearfenyin3.ogg` |
| 技能 | 力激 | （本地语音已收录，暂无官方台词文本） | `audio/skill/liji1.ogg`、`audio/skill/liji2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/liuzan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族吴苋 `wuxian_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 移荣 | 花开彼岸，繁荣不减当年。 / 移花接木，花容更胜从前。 | `audio/skill/yirong1.mp3`、`audio/skill/yirong2.mp3` |
| 技能 | 贵相 | 女相显贵，凤仪从龙。 / 正官七杀，天生富贵。 | `audio/skill/guixiang1.mp3`、`audio/skill/guixiang2.mp3` |
| 技能 | 穆荫 | 吴门隆盛，闻钟而鼎食。 / 吴氏一族，感明君青睐。 | `audio/skill/muyin1.mp3`、`audio/skill/muyin2.mp3` |
| 阵亡 | 阵亡 | 玄德东征，何日归还？ | `audio/death/wuxian_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族吴班 `wuban_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 斩钉 | 汝颈硬，比之金铁何如？ / 魍魉鼠辈，速速系颈俯首！ | `audio/skill/zhanding1.mp3`、`audio/skill/zhanding2.mp3` |
| 技能 | 穆荫 | 世代佐忠义，子孙何绝焉？ / 祖训秉心，其荫何能薄也？ | `audio/skill/muyin1.mp3`、`audio/skill/muyin2.mp3` |
| 阵亡 | 阵亡 | 无胆鼠辈，安敢暗箭伤人…… | `audio/death/wuban_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 神孙权 `sunquan_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 驭衡 | 权术妙用，存乎一心。 / 为权之道，皆在于衡。 | `audio/skill/yuheng1.mp3`、`audio/skill/yuheng2.mp3` |
| 技能 | 帝力 | 身处巅峰，揽天下大事。 / 位居至尊，掌至高之权。 | `audio/skill/dianli1.mp3`、`audio/skill/dianli2.mp3` |
| 阵亡 | 阵亡 | 困居江东，枉称至尊…… | `audio/death/sunquan_shen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 志孙权 `sunquan_zhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 承帆 | — | 未收录 |
| 技能 | 镇舷 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 族钟毓 `zhongyu_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 捷谏 | 庙胜之策，不临矢石。 / 王者之兵，有征无战。 | `audio/skill/jiejian1.ogg`、`audio/skill/jiejian2.ogg`、`audio/skill/jiejian3.ogg` |
| 技能 | 惶汗 | 居天子阶下，故诚惶诚恐。 / 战战惶惶，汗出如浆。 | `audio/skill/huanghan1.mp3`、`audio/skill/huanghan2.mp3` |
| 技能 | 保族 | 弟会腹有恶谋，不可不防。 / 会期大祸将至，请晋公恕之。 | `audio/skill/baozu1.mp3`、`audio/skill/baozu2.mp3`、`audio/skill/baozu3.mp3` |
| 阵亡 | 阵亡 | 百年钟氏，一朝为尘矣…… | `audio/death/zhongyu_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族陆康 `lukang_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 修备 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lukang_zu_xiubei1.mp3`、`audio/skill/lukang_zu_xiubei2.mp3` |
| 技能 | 孤城 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lukang_zu_gucheng1.mp3`、`audio/skill/lukang_zu_gucheng2.mp3` |
| 技能 | 泽烈 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zelie1.ogg`、`audio/skill/zelie1.mp3`、`audio/skill/zelie2.ogg`、`audio/skill/zelie2.mp3`、`audio/skill/zelie3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/lukang_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族陆郁生 `luyusheng_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 拾昔 | 满枝橘子香，小女窗前贴花黄。 / 提裙扑流萤，囊灯一盏照夜读。 | `audio/skill/shixi1.mp3`、`audio/skill/shixi2.mp3` |
| 技能 | 坚白 | 阿耶答应我的事，一定能做到。 / 花开有期，世间流水终会相逢。 | `audio/skill/jianbai1.mp3`、`audio/skill/jianbai2.mp3` |
| 技能 | 泽烈 | 不许哭，要做个大人。 / 转瞬之景，何故常忧我心。 | `audio/skill/zelie1.ogg`、`audio/skill/zelie1.mp3`、`audio/skill/zelie2.ogg`、`audio/skill/zelie2.mp3`、`audio/skill/zelie3.ogg` |
| 阵亡 | 阵亡 | 船儿总有码头，鸟儿总有窠，我又往何处去呢？ | `audio/death/luyusheng_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界李典 `lidian_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 恂恂 | 众将死战，非我之功。 / 爱兵如子，胜乃可全。 | `audio/skill/xunxun1.ogg`、`audio/skill/xunxun2.ogg`、`audio/skill/xunxun3.ogg` |
| 技能 | 忘隙 | 大丈夫，何拘小节？ / 前尘往事，莫再提起。 | `audio/skill/wangxi1.ogg`、`audio/skill/wangxi2.ogg` |
| 阵亡 | 阵亡 | 报国杀敌，虽死犹荣。 | `audio/death/lidian_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 刘巴 `liuba`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 流转 | （本地语音已收录，暂无官方台词文本） | `audio/skill/liuzhuan1.ogg`、`audio/skill/liuzhuan2.ogg` |
| 技能 | 铸币 | 钱货之通者，在乎币。 / 融金为料，可铸五铢。 | `audio/skill/zhubi1.ogg`、`audio/skill/zhubi2.ogg` |
| 阵亡 | 阵亡 | 恨未见，铸兵为币之日…… | `audio/death/liuba.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族王沈 `wangchen_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 岸然 | 此身伟岸，何惧悠悠之口。 / 天时在彼，何故抱残守缺。 | `audio/skill/anran1.mp3`、`audio/skill/anran2.mp3` |
| 技能 | 告变 | 帝髦召甲士带兵，欲图不轨。 / 晋公何在？君上欲谋反作乱！ | `audio/skill/gaobian1.mp3`、`audio/skill/gaobian2.mp3` |
| 技能 | 中流 | 活水驱沧海，天下大势不可违。 / 志随中流之水，可济沧海之云帆。 | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | 我有从龙之志，何惧万世骂名。 | `audio/death/wangchen_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界黄月英 `huangyueying_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 集智 | 得上通，智集心。 / 集万千才智，制巧具显用。 | `audio/skill/tenyearjizhi1.ogg`、`audio/skill/tenyearjizhi2.ogg`、`audio/skill/nosjizhi1.ogg`、`audio/skill/nosjizhi2.ogg`、`audio/skill/jizhi1.ogg`、`audio/skill/jizhi2.ogg`、`audio/skill/moujizhi1.ogg`、`audio/skill/moujizhi2.ogg` |
| 技能 | 奇才 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mouqicai1.ogg`、`audio/skill/mouqicai2.ogg` |
| 阵亡 | 阵亡 | 我的面容，有吓到你吗？ | `audio/death/huangyueying_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界步练师 `bulianshi_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 安恤 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearanxu1.ogg`、`audio/skill/tenyearanxu2.ogg`、`audio/skill/anxu1.ogg`、`audio/skill/anxu2.ogg` |
| 技能 | 追忆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearzhuiyi1.ogg`、`audio/skill/tenyearzhuiyi2.ogg`、`audio/skill/zhuiyi1.ogg`、`audio/skill/zhuiyi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_bulianshi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界甄姬 `zhenji_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 洛神 | 冯夷鸣鼓，女娲清歌。 / 屏翳收风，川后静波。 | `audio/skill/tenyearluoshen1.ogg`、`audio/skill/tenyearluoshen2.ogg`、`audio/skill/luoshen1.ogg`、`audio/skill/luoshen2.ogg`、`audio/skill/mouluoshen1.ogg`、`audio/skill/mouluoshen2.ogg` |
| 技能 | 倾国 | 肩若削成，腰如约素。 / 延颈秀项，皓质呈露。 | `audio/skill/qingguo1.ogg`、`audio/skill/qingguo2.ogg`、`audio/skill/qingguo3.ogg`、`audio/skill/mouqingguo1.ogg`、`audio/skill/mouqingguo2.ogg` |
| 阵亡 | 阵亡 | 出亦复何苦，入亦复何愁。 | `audio/death/zhenji_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界沮授 `jushou_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 渐营 | 佳策数 shuò成，破敌垂手可得！ / 良谋百出，渐定决战胜势！ | `audio/skill/tenyearjianying1.ogg`、`audio/skill/tenyearjianying2.ogg`、`audio/skill/jianying1.ogg`、`audio/skill/jianying2.ogg` |
| 技能 | 矢北 | 心向袁氏，绝无背离可言！ / 只有杀身士，绝无降曹夫！ | `audio/skill/tenyearshibei1.ogg`、`audio/skill/tenyearshibei2.ogg`、`audio/skill/shibei1.ogg`、`audio/skill/shibei2.ogg`、`audio/skill/shibei3.ogg` |
| 阵亡 | 阵亡 | 授，无愧主公之恩。 | `audio/death/jushou_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界韩当 `handang_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 弓骑 | 马踏飞箭，弓骑无双！ / 提弓上马，箭砺八方！ | `audio/skill/tenyeargongqi1.ogg`、`audio/skill/tenyeargongqi2.ogg`、`audio/skill/nosgongqi1.ogg`、`audio/skill/nosgongqi.ogg`、`audio/skill/nosgongqi2.ogg`、`audio/skill/gongqi1.ogg`、`audio/skill/gongqi.ogg`、`audio/skill/gongqi2.ogg` |
| 技能 | 解烦 | 烦忧千万，且看我一刀解之！ / 莫道雄兵属北地，解烦威名天下扬！ | `audio/skill/tenyearjiefan1.ogg`、`audio/skill/tenyearjiefan2.ogg`、`audio/skill/nosjiefan1.ogg`、`audio/skill/nosjiefan2.ogg`、`audio/skill/jiefan1.ogg`、`audio/skill/jiefan2.ogg` |
| 阵亡 | 阵亡 | 三石雕弓今犹在，不见当年挽弓人。 | `audio/death/handang_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界郭图逢纪 `guotu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 急攻 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearjigong1.ogg`、`audio/skill/tenyearjigong2.ogg`、`audio/skill/jigong1.ogg`、`audio/skill/jigong2.ogg` |
| 技能 | 饰非 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shifei1.ogg`、`audio/skill/shifei2.ogg`、`audio/skill/shifei3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 周鲂 `zhoufang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 断发 | 身体发肤，受之父母。 / 今断发以明志，尚不可证吾之心意？ | `audio/skill/duanfa1.ogg`、`audio/skill/duanfa2.ogg` |
| 技能 | 诱敌 | 笺书七条，足以表我归降之心。 / 东吴已容不下我，愿降以保周全。 | `audio/skill/youdi1.ogg`、`audio/skill/youdi.ogg`、`audio/skill/youdi2.ogg` |
| 阵亡 | 阵亡 | 功亏一篑，功亏一篑啊。 | `audio/death/zhoufang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界郭淮 `guohuai_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 精策 | 此地薄弱，当加强防御。 / 诸葛小计，吾早已预料。 | `audio/skill/tenyearjingce1.ogg`、`audio/skill/tenyearjingce2.ogg`、`audio/skill/jingce1.ogg`、`audio/skill/jingce2.ogg` |
| 阵亡 | 阵亡 | 无五子，亦无淮也。 | `audio/death/guohuai_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界朱治 `zhuzhi_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 安国 | （本地语音已收录，暂无官方台词文本） | `audio/skill/anguo1.ogg`、`audio/skill/anguo2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhuzhi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP庞统 `pangtong_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 过论 | 品过是非，讨评好坏。 / 若有天下太平时，必讨四海之内才。 | `audio/skill/guolun1.ogg`、`audio/skill/guolun2.ogg` |
| 技能 | 送丧 | 送丧至东吴，使命已完。 / 送丧虽至，吾与孝则得相交。 | `audio/skill/songsang1.ogg`、`audio/skill/songsang2.ogg` |
| 阵亡 | 阵亡 | 我终究……不得东吴赏识。 | `audio/death/pangtong_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 费祎 `feiyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 晏如 | 国有宁日，民有丰年，大同也。 / 及臻厥成，天下晏如也。 | `audio/skill/yanru1.mp3`、`audio/skill/yanru2.mp3` |
| 技能 | 和衷 | 家和而万事兴，国亦如是。 / 你我同殿为臣，理当协力同心。 | `audio/skill/hezhong1.mp3`、`audio/skill/hezhong2.mp3` |
| 阵亡 | 阵亡 | 今为小人所伤，皆酒醉之误…… | `audio/death/feiyi.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 孟达 `mengda`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 苟得 | 蝼蚁尚且偷生，况我大将军乎。 / 为保身家性命，做奔臣又如何？ | `audio/skill/goude1.mp3`、`audio/skill/goude2.mp3` |
| 阵亡 | 阵亡 | 丞相援军何其远乎？ | `audio/death/mengda.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 罗宪 `luoxian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 带砺 | 国朝倾覆，吾宁当为降虏乎！ / 弃百姓之所仰，君子不为也。 | `audio/skill/daili1.ogg`、`audio/skill/daili2.ogg` |
| 阵亡 | 阵亡 | 汉亡矣，命休矣…… | `audio/death/luoxian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 李丰 `lifeng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 屯储 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tunchu1.ogg`、`audio/skill/tunchu2.ogg` |
| 技能 | 输粮 | 三军征伐在前，吾等勠力于后。 / 不求史册载吾名，但记此粮抵阴平。 | `audio/skill/shuliang1.ogg`、`audio/skill/shuliang2.ogg` |
| 阵亡 | 阵亡 | 惟望否可复通，逝可复还。 | `audio/death/lifeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 沙摩柯 `shamoke`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 蒺藜 | 蒺藜骨朵，威震慑敌。 / 看我一招铁蒺藜骨朶！ | `audio/skill/jili1.ogg`、`audio/skill/jili2.ogg` |
| 阵亡 | 阵亡 | 五溪蛮夷，不可能输！ | `audio/death/shamoke.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界孙登 `sundeng_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 匡弼 | （本地语音已收录，暂无官方台词文本） | `audio/skill/kuangbi1.ogg`、`audio/skill/kuangbi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/sundeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 吕范 `lvfan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 调度 | 开源节流，作法于凉。 / 调度征求，省刑薄敛。 | `audio/skill/diaodu1.mp3`、`audio/skill/diaodu2.mp3` |
| 技能 | 典财 | 量入为出，利析秋毫。 / 天下熙攘，皆为利往。 | `audio/skill/diancai1.mp3`、`audio/skill/diancai2.mp3` |
| 阵亡 | 阵亡 | 印绶未下，疾病已发…… | `audio/death/lvfan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 羊祜 `yanghu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 怀远 | 当怀远志，砥砺奋进。 / 举有成资，谋有全策。 | `audio/skill/huaiyuan1.mp3`、`audio/skill/huaiyuan2.mp3` |
| 技能 | 崇信 | 非诚不行，无信不立。 / 以诚待人，可得其心。 | `audio/skill/chongxin1.mp3`、`audio/skill/chongxin2.mp3` |
| 技能 | 德彰 | 以德怀柔，广得军心。 / 德彰四海，威震八荒。 | `audio/skill/dezhang1.mp3`、`audio/skill/dezhang2.mp3` |
| 阵亡 | 阵亡 | 当断不断，反受其乱…… | `audio/death/yanghu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀攸 `xunyou_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 百出 | 腹有经纶，到用时施无穷之计。 / 胸纳甲兵，烽烟起可靖疆晏海。 | `audio/skill/baichu1.mp3`、`audio/skill/baichu2.mp3` |
| 技能 | 蹈节 | 秉忠正之心，可抚宁内外。 / 贤者，温良恭俭让以得之。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 无知命之寿，明知命之节…… | `audio/death/xunyou_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP张郃 `zhanghe_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 周旋 | 详勘细察，洞若观火！ / 知敌底细，方能百战百胜。 | `audio/skill/zhouxuan1.ogg`、`audio/skill/zhouxuan2.ogg` |
| 阵亡 | 阵亡 | 我终究，是看不透这人心。 | `audio/death/zhanghe_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 吾彦 `wuyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 澜疆 | 一人擒虎力，千军拗锋芒。 / 勇力擎四疆，狂澜涌八荒。 | `audio/skill/lanjiang1.ogg`、`audio/skill/lanjiang2.ogg` |
| 阵亡 | 阵亡 | 世间再无擒虎客…… | `audio/death/wuyan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 杨艳 `yangyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 选备 | 博选良家，以充后宫。 / 非良家，不可选也。 | `audio/skill/xuanbei1.mp3`、`audio/skill/xuanbei2.mp3` |
| 技能 | 娴婉 | 婉而从物，不竞不争。 / 娴婉恭谨，重贤加礼。 | `audio/skill/xianwan1.mp3`、`audio/skill/xianwan2.mp3` |
| 阵亡 | 阵亡 | 一旦殂陨，痛悼伤怀…… | `audio/death/yangyan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 陈珪 `chengui`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 营图 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yingtu1.ogg`、`audio/skill/yingtu2.ogg` |
| 技能 | 从势 | （本地语音已收录，暂无官方台词文本） | `audio/skill/congshi1.ogg`、`audio/skill/congshi2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/chengui.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 杜预 `duyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 三陈 | 陈书弼国，当一而再再而三。 / 勘除弼事，三陈而就。 | `audio/skill/sanchen1.mp3`、`audio/skill/sanchen2.mp3` |
| 技能 | 昭讨 | 奉诏伐吴，定鼎东南。 / 三陈方得诏，一股下孙吴。 | `audio/skill/zhaotao1.mp3`、`audio/skill/zhaotao2.mp3` |
| 阵亡 | 阵亡 | 金瓯尚缺，死难瞑目…… | `audio/death/duyu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 秦朗 `qinlang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 贤膺 | 古之贤良，不以一己之得失论成败。 / 朗感亚父大恩，纵百死亦衔环相报。 | `audio/skill/xianying1.ogg`、`audio/skill/xianying2.ogg` |
| 阵亡 | 阵亡 | 我秦姓人，非属高门。 | `audio/death/qinlang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 彭羕 `pengyang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 嚣翻 | 吾得三顾之伯乐，必登九丈之高台。 / 诸君食肉而鄙，空有大腹作碍。 | `audio/skill/xiaofan1.mp3`、`audio/skill/xiaofan2.mp3` |
| 技能 | 侻失 | 备者，久居行伍之丘八，何知礼仪？ / 老革荒悖，可复道邪。 | `audio/skill/tuishi1.mp3`、`audio/skill/tuishi2.mp3` |
| 技能 | 寸目 | 腹有锦绣千里，奈何偏居一隅。 / 心大志广之人，必难以保安。 | `audio/skill/cunmu1.ogg`、`audio/skill/cunmu2.ogg`、`audio/skill/cunmu3.ogg` |
| 阵亡 | 阵亡 | 羕酒后失言，主公勿怪。 | `audio/death/pengyang.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 郤正 `xizheng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 耽意 | （本地语音已收录，暂无官方台词文本） | `audio/skill/danyi1.ogg`、`audio/skill/danyi2.ogg` |
| 技能 | 文灿 | （本地语音已收录，暂无官方台词文本） | `audio/skill/ny_tenth_wencan1.ogg`、`audio/skill/ny_tenth_wencan2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_xizheng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 周处 `zhouchu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 善断 | 浪子回头，其期未晚矣。 / 心既存蛟虎，秉慧剑斩之。 | `audio/skill/shanduan1.mp3`、`audio/skill/shanduan2.mp3` |
| 技能 | 义烈 | 从来天下义，只在青山中。 / 沥血染征袍，英名万古存。 | `audio/skill/yilie1.ogg`、`audio/skill/yilie2.ogg` |
| 阵亡 | 阵亡 | 死战死谏，死义可乎？ | `audio/death/zhouchu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族杨修 `yangxiu_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 捷悟 | 只此四字，绝、妙、好、辞。 / 君侯，他日君若乘上高轩，我当为君揽辔策马！ | `audio/skill/jiewu1.mp3`、`audio/skill/jiewu2.mp3` |
| 技能 | 高视 | 听风仰德，省览建安辞章。 / 杨宗显迹，高视魏京群英。 | `audio/skill/gaoshi1.mp3`、`audio/skill/gaoshi2.mp3` |
| 技能 | 去惑 | 非鱼非我，惟知君侯心意而已。 / 依我所教，答记方能无有疑惑。 | `audio/skill/quhuo1.mp3`、`audio/skill/quhuo2.mp3` |
| 阵亡 | 阵亡 | 空晓事而未见老，枉少作而愧对君…… | `audio/death/yangxiu_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族钟会 `zhonghui_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 迂志 | 风水轮流转，轮到我钟某问鼎重几何了。 / 空将宝地赠他人，某怎会心甘情愿？ / 空将宝地赠他人，某怎会心甘情愿？入宝山而空手回，其与匹夫何异？ / 天降大任于斯，不受必遭其殃。 / 天降大任于斯，不受必遭其殃。汉鹿已失，魏牛犹在，吾欲执其耳。 / 我欲行夏禹旧事，为天下人。 | `audio/skill/yuzhi1.ogg`、`audio/skill/yuzhi2.ogg` |
| 技能 | 挟术 | 大丈夫胸怀四海，有提携玉龙之术。 / 王霸之志在胸，我岂池中之物？ / 王霸之志在胸，我岂池中之物？历经风浪至此，会不可止步于龙门。 / 我若束手无策，诸位又有何施为？ / 我若束手无策，诸位又有何施为？今长缨在手，欲问鼎九州。 / 我有佐国之术，可缚苍龙。 | `audio/skill/xieshu1.mp3`、`audio/skill/xieshu2.mp3`、`audio/skill/xieshu3.mp3` |
| 技能 | 保族 | 动我钟家的人，哼，你长了几个脑袋？ / 有我在一日，谁也动不得吾族分毫。 / 有我在一日，谁也动不得吾族分毫。钟门欲屹万年，当先居万人之上。 / 诸位同门，随我钟会赌一遭如何？ / 诸位同门，随我钟会赌一遭如何？不为刀下脍，且做俎上刀。 / 吾族恒大，谁敢欺之。 | `audio/skill/baozu1.mp3`、`audio/skill/baozu2.mp3`、`audio/skill/baozu3.mp3` |
| 阵亡 | 阵亡 | 兵来似欲作恶，当云何？ | `audio/death/zhonghui_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋蒋干 `jianggan_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 明访 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mingfang1.ogg`、`audio/skill/mingfang2.ogg` |
| 技能 | 急辩 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jibian1.ogg`、`audio/skill/jibian2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/thmou_jianggan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 诸葛瞻 `zhugezhan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 罪论 | 唉……数罪当论，吾愧对先帝恩惠。 / 吾有三罪，未能除黄皓、制伯约、守国土。 | `audio/skill/zuilun1.ogg`、`audio/skill/zuilun2.ogg` |
| 技能 | 父荫 | 得父荫庇，平步青云。 / 吾自幼心怀父诫，方不愧父亲荫庇。 | `audio/skill/fuyin1.ogg`、`audio/skill/fuyin2.ogg` |
| 阵亡 | 阵亡 | 临难而死义，无愧先父。 | `audio/death/zhugezhan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP秦朗 `qinlang_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 昊宠 | （本地语音已收录，暂无官方台词文本） | `audio/skill/haochong1.ogg`、`audio/skill/haochong2.ogg` |
| 技能 | 矜谨 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jinjin1.ogg`、`audio/skill/jinjin2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/spqinlang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP吕蒙 `lvmeng_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 克己 | （本地语音已收录，暂无官方台词文本） | `audio/skill/keji1.ogg`、`audio/skill/keji2.ogg`、`audio/skill/keji3.ogg` |
| 技能 | 博图 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spbotu1.ogg`、`audio/skill/spbotu2.ogg`、`audio/skill/spbotu3.ogg`、`audio/skill/tenyearbotu1.mp3`、`audio/skill/tenyearbotu2.mp3` |
| 技能 | 揭江 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/lvmeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张嶷 `zhangni`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 捐往 | — | 未收录 |
| 技能 | 矢志 | — | 未收录 |
| 阵亡 | 阵亡 | 大丈夫当战死沙场，马革裹尸而还。 | `audio/death/zhangni.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 王濬 `wangjun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 踏浪 | — | 未收录 |
| 技能 | 乘流 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/wangjun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 刘表 `liubiao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 自守 | 荆襄之地，固若金汤。 / 江河霸主，何惧之有？ | `audio/skill/zishou1.ogg`、`audio/skill/zishou2.ogg`、`audio/skill/zishou3.ogg`、`audio/skill/tenyearzishou1.ogg`、`audio/skill/tenyearzishou2.ogg` |
| 技能 | 宗室 | 宗室子弟，尽收民心。 / 汉室百年，坚如磐石。 | `audio/skill/zongshi1.ogg`、`audio/skill/zongshi2.ogg`、`audio/skill/tenyearzongshi1.ogg`、`audio/skill/tenyearzongshi2.ogg` |
| 阵亡 | 阵亡 | 优柔寡断，要不得啊。 | `audio/death/liubiao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹仁 `caoren`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 佯北 | — | 未收录 |
| 技能 | 阴锋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yinfeng1.ogg`、`audio/skill/yinfeng2.ogg` |
| 阵亡 | 阵亡 | 长江以南，再无王土矣！ | `audio/death/caoren.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 刘衿刘佩 `liujinliupei`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 契心 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qixin1.ogg`、`audio/skill/qixin2.ogg` |
| 技能 | 纠思 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jiusi1.ogg`、`audio/skill/jiusi2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 钟毓 `zhongyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 智对 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhidui1.ogg`、`audio/skill/zhidui2.ogg` |
| 技能 | 捷思 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhongyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀爽 `xunshuang_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 佯疾 | 吾女性烈，非力可强，唯情可欺。 / 此身病弱，难当社稷之重。 | `audio/skill/banji1.mp3`、`audio/skill/banji2.mp3` |
| 技能 | 耽道 | 吾志在学，不在仕。 / 愿为学海之舟，耻为樊笼之雀。 | `audio/skill/dandao1.mp3`、`audio/skill/dandao2.mp3` |
| 技能 | 清励 | 身在红尘心自远，独揖孤舟钓寒秋。 / 吾心向明月，世俗于我，如浮云尔。 | `audio/skill/qingli1.mp3`、`audio/skill/qingli2.mp3` |
| 技能 | 蹈节 | 君子固穷，心如石，不可转。 / 志节不屈，为玉碎，不为瓦全。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 父不知子贤，子不知父愚。 | `audio/death/xunshuang_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 徐妏 `xuwen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 赋绘 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fuhui1.ogg`、`audio/skill/fuhui2.ogg` |
| 技能 | 摹画 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mohua1.ogg`、`audio/skill/mohua2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/xuwen.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界左慈 `zuoci_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 役魂 | — | 未收录 |
| 技能 | 新生 | 风靡云涌，万丈光芒。 / 枯木发荣，朽木逢春。 | `audio/skill/xinsheng1.ogg`、`audio/skill/xinsheng2.ogg`、`audio/skill/xinsheng3.ogg` |
| 阵亡 | 阵亡 | 红尘看破，驾鹤仙升…… | `audio/death/zuoci_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 孟获 `menghuo`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 蛮王 | （本地语音已收录，暂无官方台词文本） | `audio/skill/manwang1.ogg`、`audio/skill/manwang2.ogg` |
| 阵亡 | 阵亡 | 七纵之恩，来世，再报了！ | `audio/death/menghuo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张芝 `zhangzhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 笔心 | 携笔落云藻，文书剖纤毫。 / 执纸抒胸臆，挥笔涕汍澜。 | `audio/skill/bixin1.mp3`、`audio/skill/bixin2.mp3` |
| 技能 | 洗墨 | 帛尽漂洗，以待后用。 / 故帛无尽，而笔不停也。 / 以帛为纸，临池习书。 | `audio/skill/ximuo1.mp3`、`audio/skill/ximuo2.mp3`、`audio/skill/ximuo3.mp3` |
| 阵亡 | 阵亡 | 力透三分，何以言老…… | `audio/death/zhangzhi.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀淑 `xunshu_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 神君 | 区区障眼之法，难遮神人之目。 / 我以天地为师，自可道法自然。 | `audio/skill/shenjun1.mp3`、`audio/skill/shenjun2.mp3` |
| 技能 | 八龙 | 八龙之蜿蜿，云旗之委蛇。 / 穆王乘八牡，天地恣遨游。 | `audio/skill/balong1.mp3`、`audio/skill/balong2.mp3` |
| 技能 | 蹈节 | 荀人如玉，向节而生。 / 竹有其节，焚之不改。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 天下陆沉，荀氏难支…… | `audio/death/xunshu_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP袁绍 `yuanshao_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 会盟 | — | 未收录 |
| 技能 | 雄望 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobile_yuanshao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP罗宪 `luoxian_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 果毅 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spguoyi1.ogg`、`audio/skill/spguoyi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/luoxian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 刘辩 `liubian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 辖命 | — | 未收录 |
| 技能 | 虚尊 | — | 未收录 |
| 阵亡 | 阵亡 | 侯非侯，王非王。 | `audio/death/liubian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 势贺齐 `heqi_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 闪袭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shanxi1.ogg`、`audio/skill/shanxi2.ogg` |
| 技能 | 绮胄 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/heqi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陈式 `chenshi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 擎北 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qingbei1.ogg`、`audio/skill/qingbei2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_chenshi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 薛灵芸 `xuelingyun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 霞泪 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xialei1.ogg`、`audio/skill/xialei2.ogg` |
| 技能 | 暗织 | （本地语音已收录，暂无官方台词文本） | `audio/skill/anzhi1.ogg`、`audio/skill/anzhi2.ogg` |
| 阵亡 | 阵亡 | 宫墙阻春柳，此心藏玉壶。 | `audio/death/xuelingyun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 荀勖 `xunxu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 笛音 | — | 未收录 |
| 技能 | 博洽 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## SP薛灵芸 `xuelingyun_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 思泣 | （本地语音已收录，暂无官方台词文本） | `audio/skill/siqi1.ogg`、`audio/skill/siqi2.ogg` |
| 技能 | 巧织 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qiaozhi1.ogg`、`audio/skill/qiaozhi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xuelingyun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙翊 `sunyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 激峭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jiqiao1.ogg`、`audio/skill/jiqiao2.ogg` |
| 技能 | 凶疑 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiongyi.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/sunyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹宪 `caoxian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 灵犀 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lingxi1.ogg`、`audio/skill/lingxi2.ogg` |
| 技能 | 知否 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhifou1.ogg`、`audio/skill/zhifou2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_caoxian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 夏侯杰 `xiahoujie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 裂胆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/liedan1.ogg`、`audio/skill/liedan2.ogg` |
| 技能 | 壮胆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuangdan1.ogg`、`audio/skill/zhuangdan2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/xiahoujie.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 诸葛果 `zhugeguo`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 祈禳 | 集母亲之智，效父亲之法，祈以七星。 / 仙甲既来，岂无仙术乎？ | `audio/skill/tenyearqirang1.ogg`、`audio/skill/tenyearqirang2.ogg` |
| 技能 | 羽化 | 凤羽飞烟，乘化仙尘。 / 此乃仙人之物，不可轻弃。 | `audio/skill/tenyearyuhua1.ogg`、`audio/skill/tenyearyuhua2.ogg` |
| 阵亡 | 阵亡 | 飘飘乎如遗世独立，羽化而登仙。 | `audio/death/zhugeguo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 吉平 `jiping`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 酖毒 | （本地语音已收录，暂无官方台词文本） | `audio/skill/dandu1.ogg`、`audio/skill/dandu2.ogg` |
| 技能 | 指誓 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhishi1.ogg`、`audio/skill/zhishi2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/jiping.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 数张梁 `shu_zhangliang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 集军 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jijun1.ogg`、`audio/skill/jijun2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 张梁 `zhangliang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 集军 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jijun1.ogg`、`audio/skill/jijun2.ogg` |
| 技能 | 方统 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fangtong1.ogg`、`audio/skill/fangtong2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhangliang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 王荣 `wangrong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 吉占 | 得吉占之兆，延福运之气。 / 吉占逢时，化险为夷。 | `audio/skill/jizhan1.mp3`、`audio/skill/jizhan2.mp3` |
| 技能 | 丰姿 | 丰姿秀丽，礼法不失。 / 倩影姿态，悄然入心。 | `audio/skill/fengzi1.ogg`、`audio/skill/fengzi2.ogg` |
| 技能 | 赋颂 | 陛下垂爱，妾身方有此位。 / 长情颂，君王恩。 | `audio/skill/fusong1.ogg`、`audio/skill/fusong2.ogg` |
| 阵亡 | 阵亡 | 只求吾儿，一生平安…… | `audio/death/wangrong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 王凌 `wangling`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 秘备 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mibei1.ogg`、`audio/skill/mibei2.ogg`、`audio/skill/mibei3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 界张昭张纮 `zhangzhaozhanghong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 直谏 | 君有恙，臣者当舍命除之。 / 臣有言在喉，不吐不快。 | `audio/skill/zhijian1.ogg`、`audio/skill/zhijian.ogg`、`audio/skill/zhijian2.ogg` |
| 技能 | 固政 | 兴国为任，可驱百里之行。 / 固政之责，在君亦在臣。 | `audio/skill/guzheng1.ogg`、`audio/skill/guzheng2.ogg` |
| 阵亡 | 阵亡 | 老臣年迈，无力为继。 | `audio/death/zhangzhaozhanghong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界吕蒙 `lvmeng_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 克己 | 蓄力待时，不争首功。 / 最好的机会，还在等着我… | `audio/skill/keji1.ogg`、`audio/skill/keji2.ogg`、`audio/skill/keji3.ogg` |
| 技能 | 勤学 | 兵书熟读，了然于胸。 / 勤以修身，学以报国。 | `audio/skill/qinxue1.ogg`、`audio/skill/qinxue2.ogg` |
| 技能 | 博图 | 今日起兵，渡江攻敌！ / 时机已到，全军出击！ | `audio/skill/tenyearbotu1.mp3`、`audio/skill/tenyearbotu2.mp3` |
| 阵亡 | 阵亡 | 你，给我等着。 | `audio/death/lvmeng_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋吕蒙 `lvmeng_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 横野 | （本地语音已收录，暂无官方台词文本） | `audio/skill/hengye1.ogg`、`audio/skill/hengye2.ogg` |
| 技能 | 英博 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yingbo1.ogg`、`audio/skill/yingbo2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_lvmeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 邓芝 `dengzhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 修好 | 吴蜀合同，可御魏敌。 / 与吴修好，共为唇齿。 | `audio/skill/xiuhao1.ogg`、`audio/skill/xiuhao2.ogg` |
| 技能 | 素俭 | 不苟素俭，不置私产。 / 高风亮节，摆袖却金。 | `audio/skill/sujian1.ogg`、`audio/skill/sujian2.ogg` |
| 阵亡 | 阵亡 | 修好未成，蜀汉恐危。 | `audio/death/dengzhi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 星甘宁 `xingganning`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 锦帆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jinfan1.ogg`、`audio/skill/jinfan2.ogg`、`audio/skill/jinfan3.ogg` |
| 技能 | 射却 | （本地语音已收录，暂无官方台词文本） | `audio/skill/sheque1.ogg`、`audio/skill/sheque2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/xingganning.ogg` |

## 族荀莳 `xunshi_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 清绝 | 节草长于绝涯，唯得清寒而自立。 / 芷兰生深林，非以无人而不芳。 | `audio/skill/qingjue1.ogg`、`audio/skill/qingjue2.ogg`、`audio/skill/qingjue3.ogg` |
| 技能 | 萦香 | 风丝寸缕轻柔肠，夜雨把盏，屏后萦香。 / 白马簪缨缄数语，明明公议，空留荀香。 | `audio/skill/yingxiang1.mp3`、`audio/skill/yingxiang2.mp3` |
| 技能 | 蹈节 | 不慕荣华，惟守初心之节。 / 寒梅立雪，守此一身清贵。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 空奁满尘埃，闲愁旧恨一番新。 | `audio/death/xunshi_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP孙权 `sunquan_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 制衡 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhiheng1.ogg`、`audio/skill/zhiheng2.ogg`、`audio/skill/tenyearzhiheng1.ogg`、`audio/skill/tenyearzhiheng2.ogg`、`audio/skill/tenyearzhiheng3.ogg` |
| 技能 | 任能 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/spsunquan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 马伦 `malun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 辩眉 | — | 未收录 |
| 技能 | 营盈 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 界王基 `wangji_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奇制 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qizhi1.ogg`、`audio/skill/qizhi2.ogg` |
| 技能 | 进趋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jinqu1.ogg`、`audio/skill/jinqu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/wangji.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙权-竞 `sunquan_jing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 制衡 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhiheng1.ogg`、`audio/skill/zhiheng2.ogg`、`audio/skill/tenyearzhiheng1.ogg`、`audio/skill/tenyearzhiheng2.ogg`、`audio/skill/tenyearzhiheng3.ogg` |
| 技能 | 任能 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/sunquan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界凌统 `lingtong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 旋风 | 短兵相接，让敌人丢盔弃甲。 / 攻敌不备，看他们闻风而逃。 | `audio/skill/tenyearxuanfeng1.ogg`、`audio/skill/tenyearxuanfeng2.ogg`、`audio/skill/nosxuanfeng1.ogg`、`audio/skill/nosxuanfeng2.ogg`、`audio/skill/xuanfeng1.ogg`、`audio/skill/xuanfeng2.ogg` |
| 阵亡 | 阵亡 | 先停一下吧…… | `audio/death/lingtong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界朱桓 `zhuhuan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奋励 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fenli1.ogg`、`audio/skill/fenli2.ogg`、`audio/skill/fenli3.ogg`、`audio/skill/tenyearfenli1.ogg`、`audio/skill/tenyearfenli2.ogg` |
| 技能 | 平寇 | （本地语音已收录，暂无官方台词文本） | `audio/skill/pingkou1.ogg`、`audio/skill/pingkou2.ogg`、`audio/skill/tenyearpingkou1.ogg`、`audio/skill/tenyearpingkou2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhuhuan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族王广 `wangguang_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 离论 | 明胆异气，不能相生。 / 心之与声，明为二物。 | `audio/skill/lilun1.mp3`、`audio/skill/lilun2.mp3` |
| 技能 | 见机 | 夫谋大事者，非见利而行。 / 今爽咎由自取，民心自失尔。 | `audio/skill/jianji1.ogg`、`audio/skill/jianji2.ogg` |
| 技能 | 中流 | 潮有信，民有心，当依大势而为。 / 中流之水不可逆，唯顺尔。 | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | 父过盈渊，子愿代父偿…… | `audio/death/wangguang_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界曹植 `caozhi_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 落英 | 花落白宣上，秉笔有天工。 / 泼墨染秋意，落花亦有情。 | `audio/skill/luoying1.ogg`、`audio/skill/luoying2.ogg`、`audio/skill/luoying3.ogg` |
| 技能 | 酒诗 | 绿蚁洗墨锋，入喉酒香浓。 / 新酒赋旧词，墨香正醉人。 | `audio/skill/jiushi1.ogg`、`audio/skill/jiushi2.ogg`、`audio/skill/jiushi3.ogg` |
| 技能 | 成章 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearchengzhang1.ogg`、`audio/skill/tenyearchengzhang2.ogg` |
| 阵亡 | 阵亡 | 酒醉不知归路，唯见星河漫天…… | `audio/death/caozhi_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 许靖 `xujing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 博名 | （本地语音已收录，暂无官方台词文本） | `audio/skill/boming1.ogg`、`audio/skill/boming2.ogg` |
| 技能 | 恶荐 | （本地语音已收录，暂无官方台词文本） | `audio/skill/ejian1.ogg`、`audio/skill/ejian2.ogg`、`audio/skill/ejian3.ogg` |
| 阵亡 | 阵亡 | 漂薄风波，绝粮茹草。 | `audio/death/xujing.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族钟繇 `zhongyao_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 承启 | 世有十万字形，亦当有十万字体。 / 笔画如骨，不可拘于一形。 | `audio/skill/chengqi1.mp3`、`audio/skill/chengqi2.mp3` |
| 技能 | 诫厉 | 子不学难成其材，子不教难筑其器。 / 此子顽劣如斯，必当严加管教。 | `audio/skill/jieli1.mp3`、`audio/skill/jieli2.mp3` |
| 技能 | 保族 | 立规定矩，教习钟门之才。 / 放任纨绔，于族是祸非福。 | `audio/skill/baozu1.mp3`、`audio/skill/baozu2.mp3`、`audio/skill/baozu3.mp3` |
| 阵亡 | 阵亡 | 幼子得宠而无忌，恐生无妄之祸。 | `audio/death/zhongyao_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP祝融 `zhurong_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 蛮后 | — | 未收录 |
| 技能 | 探乱 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobile_zhurong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族诸葛瞻 `zhugezhan_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 承望 | — | 未收录 |
| 技能 | 纷势 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhugezhan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族诸葛果 `zhugeguo_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 扶摇 | — | 未收录 |
| 技能 | 纷势 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhugeguo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张让 `zhangrang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 滔乱 | 国家承平，神器稳固，陛下勿忧。 / 睁开你的眼睛看看，现在是谁说了算？ | `audio/skill/taoluan1.ogg`、`audio/skill/taoluan2.ogg`、`audio/skill/tenyeartaoluan1.ogg`、`audio/skill/tenyeartaoluan2.ogg` |
| 阵亡 | 阵亡 | 臣等殄灭，唯陛下自爱…（跳水声） | `audio/death/zhangrang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 神司马懿 `simayi_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 忍戒 | 忍一时风平浪静。 / 退一步海阔天空。 | `audio/skill/renjie.ogg` |
| 技能 | 拜印 | 老骥伏枥，志在千里！ / 烈士暮年，壮心不已！ | `audio/skill/baiyin.ogg` |
| 技能 | 连破 | 一鼓作气，破敌制胜。 / 受命于天，既寿永昌！ | `audio/skill/lianpo.ogg` |
| 阵亡 | 阵亡 | 鼎足三分已成梦，一切都结束了。 | `audio/death/simayi_shen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 李严 `liyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 督粮 | 粮草已到，请将军验看。 / 告诉丞相，山路难走！请宽限几天。 | `audio/skill/duliang1.ogg`、`audio/skill/duliang2.ogg` |
| 阵亡 | 阵亡 | 孔明这一走，我算是没指望了。 | `audio/death/liyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP刘封 `liufeng_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 怀兵 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/liufeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族诸葛诞 `zhugedan_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 矫节 | — | 未收录 |
| 技能 | 抚驭 | — | 未收录 |
| 技能 | 纷势 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhugedan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界全琮 `quancong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 邀名 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yaoming1.ogg`、`audio/skill/yaoming2.ogg`、`audio/skill/tenyearyaoming1.ogg`、`audio/skill/tenyearyaoming2.ogg` |
| 技能 | 赈赡 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenshan1.ogg`、`audio/skill/zhenshan2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/quancong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 星董卓 `dongzhuo_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 雄进 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiongjin1.ogg`、`audio/skill/xiongjin2.ogg` |
| 技能 | 镇边 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenbian1.ogg`、`audio/skill/zhenbian2.ogg` |
| 技能 | 暴袭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/baoxi1.ogg`、`audio/skill/baoxi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/dongzhuo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 阚泽 `kanze`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 下书 | 吾有密信，特来献于将军！ / 将军若不信，可亲自验看！ | `audio/skill/xiashu1.ogg`、`audio/skill/xiashu2.ogg`、`audio/skill/xiashu3.ogg` |
| 技能 | 宽释 | 不知者无罪！ / 罚酒三杯，下不为例！ | `audio/skill/kuanshi1.ogg`、`audio/skill/kuanshi2.ogg`、`audio/skill/tenyearkuanshi1.ogg`、`audio/skill/tenyearkuanshi2.ogg` |
| 阵亡 | 阵亡 | 我早已做好了牺牲的准备。 | `audio/death/kanze.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 董白 `dongbai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 连诛 | 若有不臣之心，定当株连九族。 / 你们都是一条绳上的蚂蚱。 | `audio/skill/lianzhu1.ogg`、`audio/skill/lianzhu2.ogg`、`audio/skill/tenyearlianzhu1.ogg`、`audio/skill/tenyearlianzhu2.ogg` |
| 技能 | 黠慧 | — | 未收录 |
| 阵亡 | 阵亡 | 放肆，我要让爷爷赐你们死罪！ | `audio/death/dongbai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 薛综 `xuezong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 复难 | 礼尚往来，乃君子风范。 / 以子之矛，攻子之盾。 | `audio/skill/funan1.ogg`、`audio/skill/funan2.ogg` |
| 技能 | 诫训 | 帝王应以社稷为重，以大观为主。 / 吾冒昧进谏，只求陛下思虑。 | `audio/skill/jiexun1.ogg`、`audio/skill/jiexun2.ogg` |
| 阵亡 | 阵亡 | 尔等，竟做如此有辱斯文之事。 | `audio/death/xuezong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陈琳 `chenlin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 笔伐 | 笔墨纸砚，皆兵器也！ / 汝德行败坏，人所不齿也！ | `audio/skill/bifa1.ogg`、`audio/skill/bifa2.ogg` |
| 技能 | 颂词 | 将军德才兼备，大汉之栋梁也！ / 汝窃国奸贼，人人得而诛之！ | `audio/skill/songci1.ogg`、`audio/skill/songci2.ogg`、`audio/skill/tenyearsongci1.ogg`、`audio/skill/tenyearsongci2.ogg` |
| 阵亡 | 阵亡 | 来人，我的笔呢…… | `audio/death/chenlin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋陈琳 `chenlin_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 邀作 | — | 未收录 |
| 技能 | 撰文 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/chenlin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陈祗 `chenzhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 权势 | — | 未收录 |
| 技能 | 仇隙 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chouxi1.ogg`、`audio/skill/chouxi2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 杨仪 `yangyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狷狭 | 汝有何功？竟能居我之上！ / 恃才傲立，恩怨必偿。 | `audio/skill/xiaan1.mp3`、`audio/skill/xiaan2.mp3` |
| 技能 | 定措 | 丞相新丧，吾当继之。 / 规画分部，筹度粮谷。 | `audio/skill/dingcuo1.ogg`、`audio/skill/dingcuo2.ogg` |
| 阵亡 | 阵亡 | 魏延庸奴，吾，誓杀汝！ | `audio/death/yangyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪司马懿 `simayi_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 鹰视 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yingshi1.ogg`、`audio/skill/yingshi2.ogg` |
| 技能 | 蜕骨 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tuigu1.ogg`、`audio/skill/tuigu2.ogg`、`audio/skill/tuigu3.ogg` |
| 技能 | 背誓 | （本地语音已收录，暂无官方台词文本） | `audio/skill/beishi1.ogg`、`audio/skill/beishi1.mp3`、`audio/skill/beishi2.ogg`、`audio/skill/beishi2.mp3` |
| 阵亡 | 阵亡 | — | `audio/death/simayi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪陆抗 `lukang_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 筑围 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuwei1.mp3`、`audio/skill/zhuwei2.mp3` |
| 技能 | 匡谏 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/lukang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪郭照 `guozhao_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 偏宠 | （本地语音已收录，暂无官方台词文本） | `audio/skill/pianchong1.ogg`、`audio/skill/pianchong2.ogg` |
| 技能 | 尊位 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zunwei1.ogg`、`audio/skill/zunwei2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/guozhao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界关羽 `guanyu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 武圣 | 刀锋所向，战无不克！ / 逆贼！哪里走！ | `audio/skill/tenyearwusheng1.ogg`、`audio/skill/tenyearwusheng2.ogg`、`audio/skill/wusheng1.ogg`、`audio/skill/wusheng2.ogg`、`audio/skill/wusheng3.ogg`、`audio/skill/mouwusheng1.ogg`、`audio/skill/mouwusheng2.ogg`、`audio/skill/mouwusheng3.ogg` |
| 技能 | 义绝 | 恩已断，义当绝。 / 关某向来恩怨分明。 | `audio/skill/tenyearyijue1.ogg`、`audio/skill/tenyearyijue2.ogg`、`audio/skill/yijue1.ogg`、`audio/skill/yijue2.ogg`、`audio/skill/mouyijue1.ogg`、`audio/skill/mouyijue2.ogg` |
| 阵亡 | 阵亡 | 桃园一拜，恩义常在。 | `audio/death/guanyu_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界曹休 `caoxiu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 千驹 | — | 未收录 |
| 技能 | 倾袭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearqingxi1.ogg`、`audio/skill/tenyearqingxi2.ogg`、`audio/skill/qingxi1.ogg`、`audio/skill/qingxi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_caoxiu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 灵雎 `lingju`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 竭缘 | 我所有的努力，都是为了杀你！ / 我必须活下去！ | `audio/skill/jieyuan1.ogg`、`audio/skill/jieyuan2.ogg` |
| 技能 | 焚心 | 杀人，诛心！ / 主上，这是最后的机会！ | `audio/skill/fenxin.ogg` |
| 阵亡 | 阵亡 | 主上……对不起…… | `audio/death/lingju.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族王凌 `wangling_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 驳龙 | 驳者，食虎之兽焉，可摄冢虎。 / 主上暗弱，当另择明主侍之。 | `audio/skill/bolong1.mp3`、`audio/skill/bolong2.mp3` |
| 技能 | 中流 | 王门世代骨鲠，皆为国之柱石。 / 行舟至中流而遇浪，大风起兮。 | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | — | `audio/death/kezu_wangling.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陆抗 `lukang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 恪守 | 城固兵足，无所忧患。 / 攻城易之，守城难矣。 | `audio/skill/keshou1.mp3`、`audio/skill/keshou2.mp3` |
| 技能 | 筑围 | 不筑，必将有盗。 / 缮完城围，葺其墙屋。 | `audio/skill/zhuwei1.mp3`、`audio/skill/zhuwei2.mp3` |
| 阵亡 | 阵亡 | 吾即亡矣，吴又能存几时？ | `audio/death/lukang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋公孙瓒 `gongsunzan_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 剿狄 | 犯强汉者，虽远必诛！ / 非我族类，其心必异！ / 异族贼寇，安敢犯我汉家疆土！ | `audio/skill/mobilemoujiaodi1.mp3`、`audio/skill/mobilemoujiaodi2.mp3`、`audio/skill/mobilemoujiaodi3.mp3` |
| 技能 | 保京 | 凭你袁本初，还破不了这易京城！ / 人在城在，吾誓与此城共存亡！ / 众志为城，白马为垛，必让尔等有犯无回！ | `audio/skill/mobilemoubaojing1.mp3`、`audio/skill/mobilemoubaojing2.mp3`、`audio/skill/mobilemoubaojing3.mp3` |
| 阵亡 | 阵亡 | 将军离魂灭，白马啸西风…… | `audio/death/gongsunzan_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 曹婴 `caoying`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 凌人 | 敌势已缓，休要走了，老贼！ / 精兵如炬，困龙难飞！ | `audio/skill/lingren1.ogg`、`audio/skill/lingren2.ogg` |
| 技能 | 伏间 | 兵者，诡道也。 / 粮资军备，一览无遗。 | `audio/skill/fujian1.ogg`、`audio/skill/fujian2.ogg` |
| 阵亡 | 阵亡 | 曹魏天下存，魂归故土安。 | `audio/death/caoying.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/caoying.ogg` |

## 星张辽 `zhangliao_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 威风 | （本地语音已收录，暂无官方台词文本） | `audio/skill/weifeng1.ogg`、`audio/skill/weifeng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xing_zhangliao.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/xingzhangliao.ogg` |

## 势魏延 `weiyan_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 壮誓 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuangshi1.ogg`、`audio/skill/zhuangshi2.ogg`、`audio/skill/zhuangshi3.ogg` |
| 技能 | 饮战 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yinzhan1.ogg`、`audio/skill/yinzhan2.ogg`、`audio/skill/yinzhan3.ogg` |
| 技能 | 孤厉 | （本地语音已收录，暂无官方台词文本） | `audio/skill/guli1.ogg`、`audio/skill/guli2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/bsshi_weiyan.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/bsshi_weiyan.ogg` |

## SP太史慈 `taishici_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 振锋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenfeng1.ogg`、`audio/skill/zhenfeng2.ogg`、`audio/skill/zhenfeng3.ogg` |
| 技能 | 饮战 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yinzhan1.ogg`、`audio/skill/yinzhan2.ogg`、`audio/skill/yinzhan3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/sp_taishici.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 管亥 `guanhai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 卸尾 | 嘿嘿，卖个破绽且容我！ / 哼，添点心眼吧你们！ | `audio/skill/xiewan1.mp3`、`audio/skill/xiewan2.mp3` |
| 技能 | 诱阙 | 诶诶，站位疏些弟兄们，叫里面人掉以轻心！ / 哼哼，中计了他，中计了他！ | `audio/skill/youque1.ogg`、`audio/skill/youque2.ogg` |
| 阵亡 | 阵亡 | 刘备，哪里来的？ | `audio/death/guanhai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP关羽 `guanyu_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 武圣 | 以义传魂，以武入圣！ / 义击逆流，武安黎庶。 | `audio/skill/wusheng1.ogg`、`audio/skill/wusheng2.ogg`、`audio/skill/wusheng3.ogg`、`audio/skill/tenyearwusheng1.ogg`、`audio/skill/tenyearwusheng2.ogg` |
| 技能 | 义绝 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yijue1.ogg`、`audio/skill/yijue2.ogg`、`audio/skill/tenyearyijue1.ogg`、`audio/skill/tenyearyijue2.ogg` |
| 阵亡 | 阵亡 | 樊城一去，死亦无惧。 | `audio/death/guanyu_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP文鸯 `wenyang_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 覆阵 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobile_wenyang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 朱绩 `zhuji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 竭逐 | — | 未收录 |
| 技能 | 还施 | （本地语音已收录，暂无官方台词文本） | `audio/skill/huanshi.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 界张飞 `zhangfei_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 咆哮 | 喝啊！ / 今必斩汝马下！ | `audio/skill/tenyearpaoxiao1.ogg`、`audio/skill/tenyearpaoxiao2.ogg`、`audio/skill/paoxiao1.ogg`、`audio/skill/paoxiao2.ogg`、`audio/skill/paoxiao3.ogg`、`audio/skill/moupaoxiao1.ogg`、`audio/skill/moupaoxiao2.ogg` |
| 技能 | 替身 | 欺我无谋？定要尔等血偿！ / 谁还敢过来一战！ | `audio/skill/tenyeartishen1.ogg`、`audio/skill/tenyeartishen2.ogg`、`audio/skill/tishen1.ogg`、`audio/skill/tishen2.ogg` |
| 阵亡 | 阵亡 | 桃园一拜，此生无憾！ | `audio/death/zhangfei_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界黄盖 `huanggai_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 苦肉 | 我这把老骨头，不算什么！ / 为成大义，死不足惜！ | `audio/skill/noskurou1.ogg`、`audio/skill/noskurou2.ogg`、`audio/skill/kurou1.ogg`、`audio/skill/kurou2.ogg`、`audio/skill/moukurou1.ogg`、`audio/skill/moukurou2.ogg` |
| 技能 | 诈降 | 铁索连舟而行，东吴水师可破！ / 两军阵前，不斩降将！ | `audio/skill/zhaxiang1.ogg`、`audio/skill/zhaxiang2.ogg`、`audio/skill/zhaxiang3.ogg`、`audio/skill/mouzhaxiang1.ogg`、`audio/skill/mouzhaxiang2.ogg` |
| 阵亡 | 阵亡 | 盖，有负公瑾重托。 | `audio/death/huanggai_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 刘焉 `liuyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 图射 | 非英杰不图？吾既谋之且射毕。 / 汉室衰微，朝纲祸乱，必图后福。 | `audio/skill/tushe1.ogg`、`audio/skill/tushe2.ogg` |
| 技能 | 立牧 | 废史立牧，可得一方安定。 / 米贼作乱，吾必为益州自保。 | `audio/skill/limu1.ogg`、`audio/skill/limu2.ogg` |
| 技能 | 通绝 | — | 未收录 |
| 阵亡 | 阵亡 | 背疮难治，世子难继。 | `audio/death/liuyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 吴景 `wujing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 合击 | 伯符！今日之战，务必全力攻之！ / 你我合势而击之，区区贼寇岂会费力？ | `audio/skill/heji1.mp3`、`audio/skill/heji2.mp3` |
| 技能 | 流兵 | 尔等流寇，亦可展吾军之勇！ / 流寇不堪大用，勤加操练可为精兵！ | `audio/skill/liubing1.mp3`、`audio/skill/liubing2.mp3` |
| 阵亡 | 阵亡 | 贼寇未除，奈何……吾身先丧！ | `audio/death/wujing.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 高览 `gaolan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 峻攻 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jungong1.ogg`、`audio/skill/jungong2.ogg` |
| 技能 | 等力 | （本地语音已收录，暂无官方台词文本） | `audio/skill/dengli1.ogg`、`audio/skill/dengli2.ogg` |
| 阵亡 | 阵亡 | 郭图小辈之计，误军啊！ | `audio/death/gaolan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 魏延 `weiyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狂骨 | 哈哈哈哈哈，赢你，还不容易？ / 哼，也不看看我是何人？ | `audio/skill/kuanggu1.ogg`、`audio/skill/kuanggu2.ogg`、`audio/skill/tenyearkuanggu1.ogg`、`audio/skill/tenyearkuanggu2.ogg`、`audio/skill/tenyearkuanggu3.ogg` |
| 技能 | 奇谋 | 成王败寇，怎可有勇无谋？ / 且不要因为暂时的得失而胆怯。 | `audio/skill/tenyearqimou1.ogg`、`audio/skill/tenyearqimou2.ogg` |
| 阵亡 | 阵亡 | 奸贼，害我…… | `audio/death/weiyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界夏侯渊 `xiahouyuan_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 神速 | 奔轶绝尘，不留踪影。 / 健步如飞，破敌不备。 | `audio/skill/tenyearshensu1.ogg`、`audio/skill/tenyearshensu2.ogg`、`audio/skill/shensu1.ogg`、`audio/skill/shensu2.ogg`、`audio/skill/shensu3.ogg` |
| 技能 | 设变 | 设变力战，虏敌千万。 / 随机应变，临机设变。 | `audio/skill/tenyearshebian1.mp3`、`audio/skill/tenyearshebian2.mp3` |
| 技能 | 整辎 | — | 未收录 |
| 阵亡 | 阵亡 | 我的速度，还是不够…… | `audio/death/xiahouyuan_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界太史慈 `taishici_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 天义 | 天降大任，速战解围！ / 义不从之，天必不佑！ | `audio/skill/tianyi1.ogg`、`audio/skill/tianyi.ogg`、`audio/skill/tianyi2.ogg`、`audio/skill/tianyi3.ogg` |
| 技能 | 酣战 | 伯符，且与我一战！ / 与君酣战，快哉快哉！ | `audio/skill/tenyearhanzhan1.mp3`、`audio/skill/tenyearhanzhan2.mp3` |
| 阵亡 | 阵亡 | 无妄之灾，难以避免…… | `audio/death/taishici_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界高顺 `gaoshun_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 陷阵 | 攻则破城，战则克敌。 / 陷阵之志，有死无生！ | `audio/skill/tenyearxianzhen1.ogg`、`audio/skill/tenyearxianzhen2.ogg`、`audio/skill/xianzhen1.ogg`、`audio/skill/xianzhen2.ogg` |
| 技能 | 禁酒 | 耽此黄汤，岂不误事？ / 陷阵营中，不可饮酒。 | `audio/skill/jinjiu1.ogg`、`audio/skill/jinjiu2.ogg`、`audio/skill/jinjiu3.ogg` |
| 阵亡 | 阵亡 | 可叹主公知而不用啊！ | `audio/death/gaoshun_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 曹纯 `caochun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 缮甲 | 缮甲厉兵，伺机而行。 / 战当取精锐之兵而弃驽钝也。 | `audio/skill/shanjia1.ogg`、`audio/skill/shanjia2.ogg` |
| 阵亡 | 阵亡 | 银甲在身，竟败于你手。 | `audio/death/caochun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 裴秀 `peixiu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 行图 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xingtu1.ogg`、`audio/skill/xingtu2.ogg`、`audio/skill/nosxingtu1.ogg`、`audio/skill/nosxingtu2.ogg` |
| 技能 | 爵制 | （本地语音已收录，暂无官方台词文本） | `audio/skill/juezhi1.ogg`、`audio/skill/juezhi2.ogg` |
| 阵亡 | 阵亡 | 此酒微寒，不妨入腹… | `audio/death/peixiu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP蔡文姬 `caiwenji_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 陈情 | 陈生死离别之苦，悲乱世之跌宕。 / 乱世陈情，字字血泪。 | `audio/skill/chenqing1.ogg`、`audio/skill/chenqing2.ogg` |
| 技能 | 默识 | 博闻强识，不辱才女之名。 / 今日默书，方恨千卷诗书未能全记。 | `audio/skill/spmoshi1.mp3`、`audio/skill/spmoshi2.mp3` |
| 阵亡 | 阵亡 | 命运…弄人… | `audio/death/caiwenji_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 曹性 `caoxing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 流矢 | 就你叫夏侯惇？ / 兀那贼将，且吃我一箭！ | `audio/skill/liushi1.ogg`、`audio/skill/liushi2.ogg` |
| 技能 | 斩腕 | 郝萌！尔敢造反不成！ / 健儿护主，奸逆断腕！ | `audio/skill/zhanwan1.ogg`、`audio/skill/zhanwan2.ogg` |
| 阵亡 | 阵亡 | 夏侯将军，有话好说。 | `audio/death/caoxing.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP马超 `machao_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 追击 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spzhuiji1.ogg`、`audio/skill/spzhuiji2.ogg`、`audio/skill/spzhuiji3.ogg` |
| 技能 | 誓仇 | 灭族之恨，不共戴天！ / 休想跑！ | `audio/skill/spshicou1.mp3`、`audio/skill/spshicou2.mp3` |
| 阵亡 | 阵亡 | 西凉……回不去了…… | `audio/death/machao_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋姜维 `jiangwei_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 逐日 | 效逐日之夸父，怀忠志而长存。 / 知天命而不顺，履穷途而强为。 | `audio/skill/mobilemouzhuri1.mp3`、`audio/skill/mobilemouzhuri2.mp3` |
| 技能 | 燃己 | 此身为薪，炬成灰亦照大汉长明。 / 维之一腔骨血，可驱驰来北马否？ | `audio/skill/mobilemouranji1.mp3`、`audio/skill/mobilemouranji2.mp3` |
| 阵亡 | 阵亡 | 姜维，姜维，又将何为？ | `audio/death/jiangwei_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 张翼 `zhangyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 暮锐 | — | 未收录 |
| 技能 | 鏖刃 | （本地语音已收录，暂无官方台词文本） | `audio/skill/aoren1.ogg`、`audio/skill/aoren2.ogg`、`audio/skill/aoren3.ogg` |
| 阵亡 | 阵亡 | 伯约不见疲惫之国力乎？ | `audio/death/zhangyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹髦 `caomao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 潜龙 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qianlong1.ogg`、`audio/skill/qianlong2.ogg` |
| 技能 | 忿肆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fensi1.ogg`、`audio/skill/fensi2.ogg` |
| 技能 | 决讨 | （本地语音已收录，暂无官方台词文本） | `audio/skill/juetao1.ogg`、`audio/skill/juetao2.ogg` |
| 技能 | 助势 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhushi1.ogg`、`audio/skill/zhushi2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/caomao.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/mobile_caomao.ogg` |

## 董承 `dongcheng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 承诏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chengzhao1.ogg`、`audio/skill/chengzhao2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/dongcheng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 牵招 `qianzhao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 威抚 | 蛮人畏威，当束甲抚之。 / 以威为抚，可定万世之太平。 | `audio/skill/weifu1.ogg`、`audio/skill/weifu2.ogg` |
| 技能 | 款塞 | 君既以礼相待，我何干戈相向。 / 我备美酒，待君玉帛。 | `audio/skill/kuansai1.ogg`、`audio/skill/kuansai2.ogg` |
| 阵亡 | 阵亡 | 玄德兄，弟来迟矣…… | `audio/death/qianzhao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 神刘备 `liubei_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 龙怒 | 兄弟疾难，血债血偿！ / 损身熬心，誓报此仇！ | `audio/skill/longnu1.ogg`、`audio/skill/longnu2.ogg` |
| 技能 | 结营 | 结草衔环，报兄弟大恩。 / 桃园结义，营一世之交。 | `audio/skill/jieying1.ogg`、`audio/skill/jieying2.ogg` |
| 阵亡 | 阵亡 | 桃园依旧，来世再结。 | `audio/death/liubei_shen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族陈泰 `chentai_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奋剑 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fenjian1.ogg`、`audio/skill/fenjian2.ogg` |
| 技能 | 动虚 | — | 未收录 |
| 技能 | 士则 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 族陆景 `lujing_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 探锋 | 轻身涉险地，探敌锋芒，利刃出鞘斩乱局。 / 仗剑探虎穴，寻其破绽，当凭此刃破万军。 | `audio/skill/tanfeng1.mp3`、`audio/skill/tanfeng2.mp3` |
| 技能 | 绝围 | 今老贼入彀，徒做困兽而斗。 / 围虽固，然凭吾之勇毅可决。 | `audio/skill/juewei1.mp3`、`audio/skill/juewei2.mp3` |
| 技能 | 泽烈 | 曹贼之强，跨险南北，终止濡须铁壁。 / 伪备之盛，泽身白帝，胆裂江东风雷。 | `audio/skill/zelie1.ogg`、`audio/skill/zelie1.mp3`、`audio/skill/zelie2.ogg`、`audio/skill/zelie2.mp3`、`audio/skill/zelie3.ogg` |
| 阵亡 | 阵亡 | 阿童复阿童，不畏岸兽，畏蛟龙…… | `audio/death/lujing_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP赵俨 `zhaoyan_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 抚宁 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearfuning1.ogg`、`audio/skill/tenyearfuning2.ogg` |
| 技能 | 秉纪 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearbingji1.ogg`、`audio/skill/tenyearbingji2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhaoyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP许攸 `xuyou_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 离叛 | （本地语音已收录，暂无官方台词文本） | `audio/skill/splipan1.ogg`、`audio/skill/splipan2.ogg` |
| 技能 | 轻袭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qingxi1.ogg`、`audio/skill/qingxi2.ogg`、`audio/skill/tenyearqingxi1.ogg`、`audio/skill/tenyearqingxi2.ogg` |
| 技能 | 烬灭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spjinmie1.ogg`、`audio/skill/spjinmie2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xuyou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 严夫人 `yanfuren`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 保城 | — | 未收录 |
| 技能 | 长醉 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/yanfuren.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 星马岱 `madai_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 马术 | — | 未收录 |
| 技能 | 隐锋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yinfeng1.ogg`、`audio/skill/yinfeng2.ogg` |
| 技能 | 陇骁 | — | 未收录 |
| 技能 | 决仇 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/madai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP华佗 `huatuo_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 灭害 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/huatuo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界丁奉 `dingfeng_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 短兵 | （本地语音已收录，暂无官方台词文本） | `audio/skill/duanbing1.ogg`、`audio/skill/duanbing2.ogg` |
| 技能 | 奋迅 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fenxun1.ogg`、`audio/skill/fenxun2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/dingfeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP夏侯渊 `xiahouyuan_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 神速 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shensu1.ogg`、`audio/skill/shensu2.ogg`、`audio/skill/shensu3.ogg`、`audio/skill/tenyearshensu1.ogg`、`audio/skill/tenyearshensu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xiahouyuan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界李通 `litong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 推锋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tuifeng1.ogg`、`audio/skill/tuifeng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/litong.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 赵云 `zhaoyun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 诈夺 | — | 未收录 |
| 阵亡 | 阵亡 | 这，就是失败的，滋味吗。 | `audio/death/zhaoyun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋孟获 `menghuo_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 击虚 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jixu1.ogg`、`audio/skill/jixu2.ogg` |
| 技能 | 再砺 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_menghuo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 文钦 `wenqin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 犷骜 | 策马觅封侯，长驱万里之数。 / 大丈夫行事，焉能畏首畏尾。 | `audio/skill/kuangao1.mp3`、`audio/skill/kuangao2.mp3` |
| 技能 | 彗企 | 今大星西垂，此天降清君侧之证。 / 彗星竟于西北，此罚天狼之兆。 | `audio/skill/huiqi1.mp3`、`audio/skill/huiqi2.mp3` |
| 阵亡 | 阵亡 | 天不佑国魏，天不佑族文！ | `audio/death/wenqin.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 星张郃 `zhanghe_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 知略 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/xing_zhanghe.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/xingzhanghe.ogg` |

## 诸葛尚 `zhugeshan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 驰阵 | — | 未收录 |
| 技能 | 死地 | （本地语音已收录，暂无官方台词文本） | `audio/skill/sidi1.ogg`、`audio/skill/sidi.ogg`、`audio/skill/sidi2.ogg`、`audio/skill/tenyearsidi1.ogg`、`audio/skill/tenyearsidi2.ogg` |
| 技能 | 捐生 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 霍峻 `huojun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 竭御 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jieyu1.ogg`、`audio/skill/jieyu2.ogg` |
| 技能 | 伺攻 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearsigong1.ogg`、`audio/skill/tenyearsigong2.ogg` |
| 阵亡 | 阵亡 | 主公，峻有负所托…… | `audio/death/huojun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 乐綝 `lechen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 破锐 | （本地语音已收录，暂无官方台词文本） | `audio/skill/porui1.ogg`、`audio/skill/porui2.ogg` |
| 技能 | 共护 | （本地语音已收录，暂无官方台词文本） | `audio/skill/gonghu1.ogg`、`audio/skill/gonghu2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 势赵云 `zhaoyun_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 武翊 | — | 未收录 |
| 技能 | 振翼 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenyi1.ogg`、`audio/skill/zhenyi2.ogg`、`audio/skill/tenyearzhenyi1.ogg`、`audio/skill/tenyearzhenyi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhaoyun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀灌 `xunguan_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 遁迹 | — | 未收录 |
| 技能 | 云影 | — | 未收录 |
| 技能 | 蹈节 | （本地语音已收录，暂无官方台词文本） | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 公孙瓒 `gongsunzan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 义从 | 众将听令，摆好阵势，御敌！ / 冲啊！ | `audio/skill/yicong1.ogg`、`audio/skill/yicong2.ogg`、`audio/skill/yicong3.ogg` |
| 阵亡 | 阵亡 | 我军将败，我已无颜苟活于世。 | `audio/death/gongsunzan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 凌烈 `linglie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狩虎 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shouhu1.ogg`、`audio/skill/shouhu2.ogg` |
| 技能 | 凝准 | （本地语音已收录，暂无官方台词文本） | `audio/skill/ningzhun1.ogg`、`audio/skill/ningzhun2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/linglie.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹轶 `caoyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 蜜饴 | （本地语音已收录，暂无官方台词文本） | `audio/skill/miyi1.ogg`、`audio/skill/miyi2.ogg` |
| 技能 | 寅君 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yinjun1.ogg`、`audio/skill/yinjun2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_caoyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 吕玲绮 `lvlingqi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 帼武 | （本地语音已收录，暂无官方台词文本） | `audio/skill/guowu1.ogg`、`audio/skill/guowu2.ogg` |
| 技能 | 妆戎 | 乘赤兔，舞画戟，温侯之志岂绝于此？ / 勇士之血，才是最好的红妆！ | `audio/skill/zhuangrong1.ogg`、`audio/skill/zhuangrong2.ogg` |
| 阵亡 | 阵亡 | （女哭声）（男声）妆都哭花了…… | `audio/death/lvlingqi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋张绣 `zhangxiu_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 附袭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoufuxi1.ogg`、`audio/skill/mobilemoufuxi2.ogg`、`audio/skill/fuxi1.mp3`、`audio/skill/fuxi2.mp3` |
| 技能 | 豪义 | — | 未收录 |
| 阵亡 | 阵亡 | 文和，可有良计救我？ | `audio/death/zhangxiu_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 阎柔 `yanrou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 仇讨 | 大恨深仇，此剑讨之！ / 是非恩怨，此役决之！ | `audio/skill/choutao1.ogg`、`audio/skill/choutao2.ogg` |
| 技能 | 襄戌 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiangxu1.ogg`、`audio/skill/xiangxu2.ogg` |
| 阵亡 | 阵亡 | 寒风折戍矛，铁衣裹枯骨。 | `audio/death/yanrou.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP姜维 `jiangwei_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 幽复 | — | 未收录 |
| 技能 | 暗计 | （本地语音已收录，暂无官方台词文本） | `audio/skill/anji1.ogg`、`audio/skill/anji2.ogg` |
| 阵亡 | 阵亡 | 伯约已尽力而为，奈何大汉国运衰微…… | `audio/death/jiangwei_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 伍孚 `wufu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 忠锷 | — | 未收录 |
| 技能 | 绝忾 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 张曼成 `zhangmancheng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 掠城 | — | 未收录 |
| 技能 | 螽集 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhongji1.ogg`、`audio/skill/zhongji2.ogg` |
| 阵亡 | 阵亡 | 逡巡不前者，杀！ | `audio/death/zhangmancheng.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 胡遵 `huzun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 斩涛 | — | 未收录 |
| 技能 | 安境 | （本地语音已收录，暂无官方台词文本） | `audio/skill/anjing1.ogg`、`audio/skill/anjing2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 星文丑 `wenchou_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 连战 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lianzhan1.ogg`、`audio/skill/lianzhan2.ogg` |
| 技能 | 威名 | （本地语音已收录，暂无官方台词文本） | `audio/skill/weiming1.ogg`、`audio/skill/weiming2.ogg`、`audio/skill/weiming3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## SP张飞 `zhangfei_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 暴喝 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spbaohe1.ogg`、`audio/skill/spbaohe2.ogg` |
| 技能 | 虚势 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spxushi1.ogg`、`audio/skill/spxushi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_zhangfei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张任 `zhangren`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 伏匿 | （本地语音已收录，暂无官方台词文本） | `audio/skill/funi1.ogg`、`audio/skill/funi2.ogg` |
| 技能 | 穿心 | 一箭穿心，哪里可逃！ / 穿心之痛，细细品吧！呵哈哈哈。 | `audio/skill/chuanxin1.ogg`、`audio/skill/chuanxin2.ogg` |
| 阵亡 | 阵亡 | 本将军败于诸葛，无憾。 | `audio/death/zhangren.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋马超 `machao_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 马术 | （本地语音已收录，暂无官方台词文本） | `audio/skill/machao_mashu1.mp3` |
| 技能 | 铁骑 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoutieqi1.ogg`、`audio/skill/mobilemoutieqi2.ogg`、`audio/skill/mobilemoutieqi3.ogg`、`audio/skill/tieqi1.mp3`、`audio/skill/tieqi2.mp3` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_machao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界黄忠 `huangzhong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 烈弓 | 中！ / 百步穿杨！ | `audio/skill/tenyearliegong1.ogg`、`audio/skill/tenyearliegong2.ogg`、`audio/skill/liegong1.ogg`、`audio/skill/liegong2.ogg` |
| 阵亡 | 阵亡 | 不得不服老啊！ | `audio/death/huangzhong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界吕布 `lvbu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 无双 | 还有哪个敢挑战我！ / 三个齐上，也不是我的对手！ | `audio/skill/wushuang1.ogg`、`audio/skill/wushuang2.ogg`、`audio/skill/wushuang3.ogg` |
| 技能 | 利驭 | 大丈夫相时而动。 / 人不为己，天诛地灭。 | `audio/skill/tenyearliyu1.ogg`、`audio/skill/tenyearliyu2.ogg`、`audio/skill/liyu1.ogg`、`audio/skill/liyu2.ogg` |
| 阵亡 | 阵亡 | 我竟然输了，不可能。 | `audio/death/lvbu_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界周仓 `zhoucang_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 忠勇 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearzhongyong1.ogg`、`audio/skill/tenyearzhongyong2.ogg`、`audio/skill/zhongyong1.ogg`、`audio/skill/zhongyong2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_zhoucang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界庞德 `pangde_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 马术 | — | 未收录 |
| 技能 | 鞬出 | 你这身躯，怎么能快过我？ / 这些怎么能挡住我的威力！ | `audio/skill/tenyearjianchu1.ogg`、`audio/skill/tenyearjianchu2.ogg` |
| 阵亡 | 阵亡 | 人亡马倒，命之所归。 | `audio/death/pangde_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界伏完 `fuwan_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谋溃 | （本地语音已收录，暂无官方台词文本） | `audio/skill/moukui1.ogg`、`audio/skill/moukui2.ogg`、`audio/skill/moukui3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/fuwan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪马超 `machao_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 追命 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuiming1.ogg`、`audio/skill/zhuiming2.ogg` |
| 技能 | 飏驹 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/machao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 成济 `chengji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 透髓 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tousui1.ogg`、`audio/skill/tousui2.ogg` |
| 技能 | 畜鸣 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chuming1.ogg`、`audio/skill/chuming2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/chengji.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陆凯 `lukai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 玄注 | 提笔注太玄，佐国定江山。 / 总太玄之要，纵弼国之实。 | `audio/skill/xuanzhu1.ogg`、`audio/skill/xuanzhu2.ogg` |
| 技能 | 謇谔 | 臣者，未死于战，则死于谏。 / 君有弊，坐视之辈甚于外贼。 | `audio/skill/jiane1.ogg`、`audio/skill/jiane2.ogg` |
| 阵亡 | 阵亡 | 注经之人，终寄身于土。 | `audio/death/lukai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪孙坚 `sunjian_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 平讨 | 二贼作乱日久，该以时进讨！ / 王师天兵已至，贼徒还不速降！ | `audio/skill/pingtao1.mp3`、`audio/skill/pingtao2.mp3` |
| 技能 | 绝烈 | 此战，当立千秋之功烈，绝万世之祸危！ / 坚固以躯命，与贼争生死！ | `audio/skill/juelie1.mp3`、`audio/skill/juelie2.mp3` |
| 阵亡 | 阵亡 | 罪逆董卓，该杀，该杀！ | `audio/death/sunjian_shan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 闪朱儁 `zhujun_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 分敌 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fendi1.ogg`、`audio/skill/fendi2.ogg` |
| 技能 | 拒降 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhujun_shan_jujiang1.mp3`、`audio/skill/zhujun_shan_jujiang2.mp3` |
| 阵亡 | 阵亡 | 郭多竖子，恨不能悬头见你殁亡之日… | `audio/death/zhujun_shan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋典韦 `dianwei_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狂战 | — | 未收录 |
| 技能 | 亢勇 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/dianwei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋吕布 `lvbu_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 无双 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wushuang1.ogg`、`audio/skill/wushuang2.ogg`、`audio/skill/wushuang3.ogg` |
| 技能 | 利驭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/liyu1.ogg`、`audio/skill/liyu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/lvbu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋关羽 `guanyu_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 冠武 | — | 未收录 |
| 技能 | 威势 | — | 未收录 |
| 技能 | 倨傲 | （本地语音已收录，暂无官方台词文本） | `audio/skill/juao1.ogg`、`audio/skill/juao2.ogg` |
| 阵亡 | 阵亡 | 玉碎不改白，竹焚不毁节。 | `audio/death/guanyu_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 张星彩 `zhangxingcai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 甚贤 | 愿尽己力，为君分忧。 / 抚慰军心，以安国事。 | `audio/skill/shenxian1.ogg`、`audio/skill/shenxian2.ogg` |
| 技能 | 枪舞 | 父亲未竟之业，由我继续！ / 咆哮沙场，万夫不敌！ | `audio/skill/qiangwu1.ogg`、`audio/skill/qiangwu2.ogg` |
| 阵亡 | 阵亡 | 复兴汉室之路，臣妾再也不能陪伴左右。 | `audio/death/zhangxingcai.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 势黄祖 `huangzu_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 鸱张 | — | 未收录 |
| 技能 | 断鞅 | — | 未收录 |
| 阵亡 | 阵亡 | 命也……势也…… | `audio/death/huangzu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP公孙瓒 `gongsunzan_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 趫猛 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qiaomeng1.ogg`、`audio/skill/qiaomeng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_gongsunzan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 霍弋 `huoyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 继锋 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 神吕布 `lvbu_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狂暴 | 哼！ / 嗯！ | `audio/skill/kuangbao.ogg` |
| 技能 | 无谋 | 不管这些了！ / 哪个说我有勇无谋？！ | `audio/skill/wumou.ogg` |
| 技能 | 无前 | 天王老子也保不住你！ / 看我神威，无坚不摧！ | `audio/skill/wuqian1.ogg`、`audio/skill/wuqian2.ogg` |
| 技能 | 神愤 | 这才是活生生的地狱！ / 凡人们，颤抖吧，这是神之怒火！ | `audio/skill/shenfen1.ogg`、`audio/skill/shenfen2.ogg` |
| 阵亡 | 阵亡 | 我在修罗炼狱等着你们！呵哈哈哈。 | `audio/death/lvbu_shen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP关平 `guanping_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 义继 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yiji1.ogg`、`audio/skill/yiji2.ogg`、`audio/skill/nosyiji1.ogg`、`audio/skill/nosyiji2.ogg`、`audio/skill/tenyearyiji1.ogg`、`audio/skill/tenyearyiji2.ogg` |
| 技能 | 龙吟 | （本地语音已收录，暂无官方台词文本） | `audio/skill/longyin1.ogg`、`audio/skill/longyin2.ogg`、`audio/skill/tenyearlongyin1.ogg`、`audio/skill/tenyearlongyin2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/guanping.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP贾诩 `jiaxu_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 完杀 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wansha1.ogg`、`audio/skill/wansha.ogg`、`audio/skill/wansha2.ogg` |
| 技能 | 帷幕 | （本地语音已收录，暂无官方台词文本） | `audio/skill/weimu1.ogg`、`audio/skill/weimu2.ogg`、`audio/skill/weimu3.ogg` |
| 技能 | 乱武 | （本地语音已收录，暂无官方台词文本） | `audio/skill/luanwu1.ogg`、`audio/skill/luanwu.ogg`、`audio/skill/luanwu2.ogg`、`audio/skill/luanwu3.ogg` |
| 阵亡 | 阵亡 | 立嫡之事，真是取祸之道。 | `audio/death/jiaxu_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 文鸯 `wenyang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 却敌 | （本地语音已收录，暂无官方台词文本） | `audio/skill/quedi1.ogg`、`audio/skill/quedi2.ogg` |
| 技能 | 仇决 | 家仇未报，怎可独安。 / 逆臣之军，不足为惧。 | `audio/skill/qiujue1.mp3`、`audio/skill/qiujue2.mp3` |
| 技能 | 椎锋 | — | 未收录 |
| 阵亡 | 阵亡 | 痛贯心膂，天灭大魏啊！ | `audio/death/wenyang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界马谡 `masu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 散谣 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearsanyao1.ogg`、`audio/skill/tenyearsanyao2.ogg`、`audio/skill/sanyao1.ogg`、`audio/skill/sanyao2.ogg` |
| 技能 | 制蛮 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearzhiman1.ogg`、`audio/skill/tenyearzhiman2.ogg`、`audio/skill/zhiman1.ogg`、`audio/skill/zhiman2.ogg`、`audio/skill/zhiman3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_masu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 势孙綝 `sunchen_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 逆固 | — | 未收录 |
| 技能 | 戮连 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 孙綝 `sunchen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 自固 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zigu1.ogg`、`audio/skill/zigu2.ogg` |
| 技能 | 作威 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zuowei1.ogg`、`audio/skill/zuowei2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_sunchen.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP赵云 `zhaoyun_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 龙胆 | 吾乃常山赵子龙也。 / 能进能退乃真正法器！ | `audio/skill/longdan1.ogg`、`audio/skill/longdan2.ogg`、`audio/skill/longdan3.ogg` |
| 技能 | 冲阵 | 陷阵杀敌，一马当先！ / 贼将休走，可敢与我一战？ | `audio/skill/chongzhen.ogg` |
| 阵亡 | 阵亡 | 这，就是失败的，滋味吗。 | `audio/death/zhaoyun_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界乐进 `yuejin_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 骁果 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiaoguo1.ogg`、`audio/skill/xiaoguo2.ogg`、`audio/skill/xiaoguo3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/yuejin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界诸葛恪 `zhugeke_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 傲才 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearaocai1.ogg`、`audio/skill/tenyearaocai2.ogg`、`audio/skill/aocai1.ogg`、`audio/skill/aocai2.ogg` |
| 技能 | 黩武 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearduwu1.ogg`、`audio/skill/tenyearduwu2.ogg`、`audio/skill/duwu1.ogg`、`audio/skill/duwu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhugeke.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 鲍信 `baoxin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 募讨 | 募州郡义士，讨祸国逆贼！ / 董贼暴乱，天下定当奋节讨之！ | `audio/skill/taotao1.mp3`、`audio/skill/taotao2.mp3` |
| 技能 | 毅谋 | 今蓄士众之力，据其要害，贼可破之。 / 绍因权专利，久必生变，不若屯军以观。 | `audio/skill/yimou1.mp3`、`audio/skill/yimou2.mp3` |
| 阵亡 | 阵亡 | 区区黄巾流寇，如何挡我？呃啊…… | `audio/death/baoxin.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界张角 `zhangjiao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 雷击 | 疾雷迅电，不可趋避！ / 雷霆之诛，灭军毁城！ | `audio/skill/tenyearleiji1.ogg`、`audio/skill/tenyearleiji2.ogg`、`audio/skill/nosleiji1.ogg`、`audio/skill/nosleiji2.ogg`、`audio/skill/leiji1.ogg`、`audio/skill/leiji2.ogg` |
| 技能 | 鬼道 | 鬼道运行，由我把控！ / 汝之命运，吾来改之！ | `audio/skill/guidao1.ogg`、`audio/skill/guidao2.ogg`、`audio/skill/guidao3.ogg` |
| 技能 | 黄天 | 黄天法力，万军可灭！ / 天书庇佑，黄巾可兴！ | `audio/skill/huangtian1.ogg`、`audio/skill/huangtian2.ogg`、`audio/skill/huangtian3.ogg` |
| 阵亡 | 阵亡 | 天书无效，人心难聚。 | `audio/death/zhangjiao_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 关银屏 `guanyinping`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 雪恨 | 这炙热的鲜血，父亲，你可感觉得到？ / 取你首级，祭先父之灵。 | `audio/skill/xuehen1.ogg`、`audio/skill/xuehen2.ogg` |
| 技能 | 虎啸 | 大仇未报，还不能放弃。 / 虎父无犬女！ | `audio/skill/huxiao1.ogg`、`audio/skill/huxiao2.ogg` |
| 技能 | 武继 | 我感受到了，父亲的力量。 / 我也要像父亲那样坚强。 | `audio/skill/wuji.ogg` |
| 阵亡 | 阵亡 | 父亲，你来救我了吗？ | `audio/death/guanyinping.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界贾诩 `jiaxu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 完杀 | 有谁敢试试？ / 斩草务尽，以绝后患。 | `audio/skill/wansha1.ogg`、`audio/skill/wansha.ogg`、`audio/skill/wansha2.ogg` |
| 技能 | 乱武 | 一切，都在我的掌控中。 / 这乱世还不够乱！ | `audio/skill/luanwu1.ogg`、`audio/skill/luanwu.ogg`、`audio/skill/luanwu2.ogg`、`audio/skill/luanwu3.ogg` |
| 技能 | 帷幕 | 此伤与我无关。 / 还是另寻他法吧。 | `audio/skill/weimu1.ogg`、`audio/skill/weimu2.ogg`、`audio/skill/weimu3.ogg` |
| 阵亡 | 阵亡 | 此劫……我已有所算…… | `audio/death/jiaxu_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界蔡夫人 `caifuren_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 窃听 | 好你个刘玄德，敢坏我儿大事。 / 两个大男人窃窃私语，定没有好事。 | `audio/skill/tenyearqieting1.ogg`、`audio/skill/tenyearqieting2.ogg`、`audio/skill/qieting1.ogg`、`audio/skill/qieting2.ogg` |
| 技能 | 献州 | 今献州以降，请丞相善待我孤儿寡母。 / 我儿志短才疏，只求方寸之地安享富贵。 | `audio/skill/tenyearxianzhou1.ogg`、`audio/skill/tenyearxianzhou2.ogg`、`audio/skill/xianzhou1.ogg`、`audio/skill/xianzhou2.ogg`、`audio/skill/xianzhou3.ogg` |
| 阵亡 | 阵亡 | 这哪里是青州，分明是黄泉。 | `audio/death/caifuren_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界虞翻 `yufan_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 纵玄 | 易字从日下月，此乃自然之理。 / 笔著太玄十四卷，继往圣之学。 | `audio/skill/tenyearzongxuan1.ogg`、`audio/skill/tenyearzongxuan2.ogg`、`audio/skill/zongxuan1.ogg`、`audio/skill/zongxuan2.ogg` |
| 技能 | 直言 | 尔降虏，何敢与吾君齐马首乎！ / 当闭反开，当开反闭，匹夫何故反复？ | `audio/skill/tenyearzhiyan1.ogg`、`audio/skill/tenyearzhiyan2.ogg`、`audio/skill/zhiyan1.ogg`、`audio/skill/zhiyan2.ogg` |
| 阵亡 | 阵亡 | 彼皆死人，何语神仙？ | `audio/death/yufan_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 张绣 `zhangxiu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 雄乱 | 雄踞宛城，虽乱世可安。 / 北地枭雄，乱世不败。 | `audio/skill/xiongluan1.ogg`、`audio/skill/xiongluan2.ogg` |
| 技能 | 从谏 | 从谏良计，可得自保。 / 听君谏言，去危亡，保宗祀。 | `audio/skill/congjian1.ogg`、`audio/skill/congjian2.ogg`、`audio/skill/congjian3.ogg` |
| 阵亡 | 阵亡 | 若失文和，吾将何归？ | `audio/death/zhangxiu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界李儒 `liru`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 绝策 | 汝为孤家寡人，生死自当由我。 / 我以拳殴帝，帝可有还手之力？ | `audio/skill/juece1.ogg`、`audio/skill/juece2.ogg`、`audio/skill/juece3.ogg`、`audio/skill/nosjuece1.ogg`、`audio/skill/nosjuece2.ogg` |
| 技能 | 灭计 | 喝了这杯酒，别再理这世间事！ / 我欲借陛下性命一用。 | `audio/skill/mieji1.ogg`、`audio/skill/mieji2.ogg`、`audio/skill/nosmieji1.ogg`、`audio/skill/nosmieji2.ogg`、`audio/skill/tenyearmieji1.ogg`、`audio/skill/tenyearmieji2.ogg` |
| 技能 | 焚城 | 愿这火光，照亮董公西行之路！ / 诸公且看，此火可戏天下诸侯否？ | `audio/skill/fencheng1.ogg`、`audio/skill/fencheng2.ogg`、`audio/skill/fencheng3.ogg`、`audio/skill/nosfencheng1.ogg`、`audio/skill/nosfencheng2.ogg`、`audio/skill/tenyearfencheng1.ogg`、`audio/skill/tenyearfencheng2.ogg`、`audio/skill/tenyearfencheng3.ogg` |
| 阵亡 | 阵亡 | 火熄人亡，都结束了。 | `audio/death/liru.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张华 `zhanghua`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 弼昏 | 辅弼天家，以扶朝纲。 / 为国治政，尽忠匡辅。 | `audio/skill/bihun1.mp3`、`audio/skill/bihun2.mp3` |
| 技能 | 剑合 | 身临朝阙，腰悬太阿。 / 位登三事，当配龙泉。 | `audio/skill/jianhe1.mp3`、`audio/skill/jianhe2.mp3` |
| 技能 | 穿屋 | 斩蛇穿屋，其志绥远。 / 祝融侵库，剑怀远志。 | `audio/skill/chuanwu1.mp3`、`audio/skill/chuanwu2.mp3` |
| 阵亡 | 阵亡 | 桑化为柏，此非不祥乎？ | `audio/death/zhanghua.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 麹义 `quyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 伏骑 | 既来之，休走之！ / 白马？哼~定叫他有来无回！ | `audio/skill/fuqi1.ogg`、`audio/skill/fuqi2.ogg`、`audio/skill/tenyearfuqi1.ogg`、`audio/skill/tenyearfuqi2.ogg` |
| 技能 | 骄恣 | 今日之获，皆是吾之功劳！ / 今吾于此，尔等皆为飞灰！ | `audio/skill/jiaozi1.ogg`、`audio/skill/jiaozi2.ogg` |
| 阵亡 | 阵亡 | 为主公戎马一生，主公为何如此对我。 | `audio/death/quyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 何太后 `hetaihou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 鸩毒 | 怪只怪你，不该生有皇子！ / 后宫之中，岂有你的位置？ | `audio/skill/zhendu1.ogg`、`audio/skill/zhendu2.ogg` |
| 技能 | 戚乱 | 待我召吾兄入宫，谁敢不从！ / 本后自有哥哥在外照应，有什么好担心的？ | `audio/skill/qiluan1.ogg`、`audio/skill/qiluan2.ogg` |
| 阵亡 | 阵亡 | 你们男人造的孽，非要说什么红颜祸水！ | `audio/death/hetaihou.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀采 `xuncai_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 烈誓 | 拭刃为誓，女无二夫。 / 霜刃证言，宁死不贰。 | `audio/skill/lieshi1.mp3`、`audio/skill/lieshi2.mp3` |
| 技能 | 点盏 | 此灯如我，独向光明。 / 此间皆暗，唯灯瞩明。 | `audio/skill/dianzhan1.mp3`、`audio/skill/dianzhan2.mp3` |
| 技能 | 还阴 | 且将此身，还于阴氏。 / 生不得同户，死可葬同穴乎？ | `audio/skill/huanyin1.mp3`、`audio/skill/huanyin2.mp3` |
| 技能 | 蹈节 | 女子有节，宁死蹈之。 / 荀氏三纲，死不贰嫁。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 苦难已过，世间大好…… | `audio/death/xuncai_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 朱儁 `zhujun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 摧破 | 虎贲冯河，何惧千城。 / 长锋在手，万寇辟易。 | `audio/skill/cuipo1.mp3`、`audio/skill/cuipo2.mp3` |
| 阵亡 | 阵亡 | 李郭匹夫，安敢辱我！ | `audio/death/zhujun.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋祝融 `zhurong_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 刃掣 | — | 未收录 |
| 技能 | 牙镰 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_zhurong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 王瓘 `wangguan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谬焰 | 未时引火，必大败蜀军。 / 我等诈降，必欺姜维于不意。 | `audio/skill/miaoyan1.mp3`、`audio/skill/miaoyan2.mp3` |
| 技能 | 失路 | 吾计不成，吾命何归？ / 烟尘四起，无处寻路。 | `audio/skill/shilu1.ogg`、`audio/skill/shilu2.ogg` |
| 阵亡 | 阵亡 | 我本魏将，将军救我！ | `audio/death/wangguan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 皇甫嵩 `huangfusong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 焰靖 | — | 未收录 |
| 技能 | 奋钺 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fenyue1.ogg`、`audio/skill/fenyue2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/huangfusong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 孙峻 `sunjun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 备诛 | （本地语音已收录，暂无官方台词文本） | `audio/skill/beizhu1.ogg`、`audio/skill/beizhu2.ogg`、`audio/skill/beizhu3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 糜芳 `mifang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 火厄 | — | 未收录 |
| 技能 | 贪惰 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## SP荀彧 `xunyu_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 迴策 | — | 未收录 |
| 技能 | 异合 | — | 未收录 |
| 技能 | 赍志 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jizhi1.ogg`、`audio/skill/jizhi2.ogg`、`audio/skill/nosjizhi1.ogg`、`audio/skill/nosjizhi2.ogg`、`audio/skill/tenyearjizhi1.ogg`、`audio/skill/tenyearjizhi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_xunyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族王明山 `wangmingshan_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 弹雀 | 挽弓射莺雀，势惊执刀人。 / 吾可射落山雀，亦可毙汝性命。 | `audio/skill/dianque1.mp3`、`audio/skill/dianque2.mp3` |
| 技能 | 剩墨 | 挥毫纵墨，诸君可见砚底之春秋。 / 余墨染青衫，墨尽颜色存。 | `audio/skill/shengmo1.mp3`、`audio/skill/shengmo2.mp3` |
| 技能 | 中流 | 既敢居于中流，何惧水漫之厄。 / 往昔门庭若鸿，府内俱藏乾坤。 | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | 一人之罪，王门何辜? | `audio/death/wangmingshan_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 神庞统 `pangtong_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 鸾锁 | （本地语音已收录，暂无官方台词文本） | `audio/skill/luansuo1.ogg`、`audio/skill/luansuo2.ogg` |
| 技能 | 凤燎 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fengliao1.ogg`、`audio/skill/fengliao2.ogg` |
| 技能 | 鹍浴 | （本地语音已收录，暂无官方台词文本） | `audio/skill/kunyu1.ogg`、`audio/skill/kunyu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/shenpangtong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 李傕郭汜 `lijue_guosi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 凶算 | 此战虽凶，得益颇高。 / 谋算计策，吾二人尚有险招。 | `audio/skill/xiongsuan1.ogg`、`audio/skill/xiongsuan2.ogg` |
| 阵亡 | 阵亡 | 异心相争，兵败战损。 | `audio/death/lijue_guosi.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 闪黄忠 `huangzhong_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 摧锋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/cuifeng1.ogg`、`audio/skill/cuifeng2.ogg` |
| 技能 | 登难 | — | 未收录 |
| 技能 | 献馘 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/huangzhong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 何进 `hejin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 诏兵 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhaobing1.ogg`、`audio/skill/zhaobing2.ogg` |
| 技能 | 诛宦 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuhuan1.ogg`、`audio/skill/zhuhuan2.ogg` |
| 技能 | 延祸 | 乱世，才刚刚开始。 / 你很快就笑不出来啦。 | `audio/skill/yanhuo1.ogg`、`audio/skill/yanhuo2.ogg` |
| 阵亡 | 阵亡 | 不能……遗祸世间。 | `audio/death/hejin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 笮融 `zerong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 残肆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/cansi1.ogg`、`audio/skill/cansi2.ogg` |
| 技能 | 佛宗 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fozong1.ogg`、`audio/skill/fozong2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zerong.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/mobile_zerong.ogg` |

## 界祝融 `zhurong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 巨象 | 巨象冲锋，踏平敌阵！ / 南兵象阵，刀枪不入！ | `audio/skill/juxiang1.ogg`、`audio/skill/juxiang2.ogg`、`audio/skill/juxiang3.ogg` |
| 技能 | 烈刃 | 烈火飞刃，例无虚发！ / 烈刃一出，谁与争锋？ | `audio/skill/tenyearlierend1.mp3`、`audio/skill/tenyearlierend2.mp3` |
| 技能 | 长标 | 长标如虹，以伐蜀汉！ / 长标在此，谁敢拦我？ | `audio/skill/tenyearchangbiao1.mp3`、`audio/skill/tenyearchangbiao2.mp3` |
| 阵亡 | 阵亡 | 这汉人，竟如此厉害…… | `audio/death/zhurong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP孟获 `menghuo_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 蛮王 | 不服王命，纵兵凶战危，也应以血相偿。 / 夷汉所服，据南中诸郡，当以蛮王为号。 | `audio/skill/manwang1.ogg`、`audio/skill/manwang2.ogg` |
| 阵亡 | 阵亡 | 有材而得生，无材而得纵…… | `audio/death/menghuo_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 田畴 `tianchou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 善刀 | 君子藏器，待天时而动。 / 善刀而藏之，可解充栋之牛。 | `audio/skill/shandao1.mp3`、`audio/skill/shandao2.mp3` |
| 阵亡 | 阵亡 | 吾罪大矣，何堪封侯之荣？ | `audio/death/tianchou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界袁绍 `yuanshao_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 乱击 | 我的箭支，准备颇多！ / 谁都挡不住，我的箭阵！ | `audio/skill/luanji1.ogg`、`audio/skill/luanji2.ogg`、`audio/skill/mouluanji1.ogg`、`audio/skill/mouluanji2.ogg` |
| 技能 | 血裔 | 高贵名门，族裔盛名。 / 贵裔之脉，后起之秀！ | `audio/skill/mouxueyi1.ogg`、`audio/skill/mouxueyi2.ogg` |
| 阵亡 | 阵亡 | 孟德此计，防不胜防！ | `audio/death/yuanshao_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界刘谌 `liuchen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 战绝 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhanjue1.ogg`、`audio/skill/zhanjue2.ogg`、`audio/skill/tenyearzhanjue1.ogg`、`audio/skill/tenyearzhanjue2.ogg` |
| 技能 | 勤王 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qinwang1.ogg`、`audio/skill/qinwang2.ogg`、`audio/skill/tenyearqinwang1.ogg`、`audio/skill/tenyearqinwang2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/liuchen.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界颜良文丑 `yanliangwenchou_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 双雄 | 吾执矛，汝执槊，此天下可有挡我者。 / 兄弟协力，定可于乱世纵横。 | `audio/skill/shuangxiong1.ogg`、`audio/skill/shuangxiong2.ogg` |
| 阵亡 | 阵亡 | 双雄皆陨，徒隆武圣之名…… | `audio/death/yanliangwenchou_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界貂蝉 `diaochan_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 巧计 | — | 未收录 |
| 技能 | 闭月 | 梦蝶幻月，如沫虚妄。 / 水映月明，芙蓉照倩影。 | `audio/skill/tenyearbiyue1.ogg`、`audio/skill/tenyearbiyue2.ogg`、`audio/skill/biyue1.ogg`、`audio/skill/biyue2.ogg`、`audio/skill/biyue3.ogg`、`audio/skill/moubiyue1.ogg`、`audio/skill/moubiyue2.ogg` |
| 阵亡 | 阵亡 | 我的任务，终于完成了…… | `audio/death/diaochan_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界华雄 `huaxiong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 耀武 | 有吾在此，解太师烦忧。 / 这些杂兵，我有何惧！ | `audio/skill/tenyearyaowu1.ogg`、`audio/skill/tenyearyaowu2.ogg`、`audio/skill/tenyearyaowu3.ogg`、`audio/skill/yaowu1.ogg`、`audio/skill/yaowu2.ogg` |
| 技能 | 势斩 | 看你能坚持几个回合！ / 兀那汉子，且报上名来！ | `audio/skill/tenyearshizhan1.mp3`、`audio/skill/tenyearshizhan2.mp3` |
| 阵亡 | 阵亡 | 我掉以轻心了…… | `audio/death/huaxiong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 夏侯荣 `xiahourong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奋剑 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fenjian1.ogg`、`audio/skill/fenjian2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 李异谢旌 `liyixiejing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 斗阵 | （本地语音已收录，暂无官方台词文本） | `audio/skill/douzhen1.ogg`、`audio/skill/douzhen2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/liyixiejing.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP刘备 `liubei_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 乘变 | — | 未收录 |
| 阵亡 | 阵亡 | 一介凡夫俗子，不识龙为何物…… | `audio/death/liubei_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP严夫人 `yanfuren_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谗逆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/channi1.ogg`、`audio/skill/channi2.ogg` |
| 技能 | 匿伏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/nifu1.ogg`、`audio/skill/nifu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/yanfuren.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 星颜良 `yanliang_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 骁决 | — | 未收录 |
| 技能 | 促狭 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 谋庞统 `pangtong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 连环 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lianhuan1.ogg`、`audio/skill/lianhuan.ogg`、`audio/skill/lianhuan2.ogg`、`audio/skill/moulianhuan1.ogg`、`audio/skill/moulianhuan2.ogg` |
| 技能 | 涅槃 | （本地语音已收录，暂无官方台词文本） | `audio/skill/niepan1.ogg`、`audio/skill/niepan.ogg`、`audio/skill/niepan2.ogg`、`audio/skill/mouniepan1.ogg`、`audio/skill/mouniepan2.ogg` |
| 阵亡 | 阵亡 | 未与孔明把酒锦官城，恨也，恨也。 | `audio/death/pangtong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 蔡瑁 `caimao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 佐练 | 有我操练水军，曹公大可放心！ / 好！儿郎们很有精神！ | `audio/skill/zuolian1.ogg`、`audio/skill/zuolian2.ogg` |
| 技能 | 精舟 | 艨艟连江，敌必不战自退。 / 精舟锐进，直捣孙家老巢。 | `audio/skill/jingzhou1.ogg`、`audio/skill/jingzhou2.ogg` |
| 阵亡 | 阵亡 | 丞相，末将忠心耿耿呀！ | `audio/death/caimao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 岑昏 `cenhun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 极奢 | 孙吴正当盛世，兴些土木又何妨。 / 当再建新殿，扬我国威。 | `audio/skill/jishe1.ogg`、`audio/skill/jishe2.ogg` |
| 技能 | 链祸 | 用那剩下的铁石，正好做些工事。 / 铸下这铁链，江东天险牢不可破。 | `audio/skill/lianhuo1.ogg`、`audio/skill/lianhuo2.ogg` |
| 阵亡 | 阵亡 | 我为主上出过力，啊… | `audio/death/cenhun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪王濬 `wangjun_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 乘流 | — | 未收录 |
| 技能 | 舰楼 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/wangjun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋陆逊 `luxun_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 隽谋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/junmou1.ogg`、`audio/skill/junmou2.ogg`、`audio/skill/junmou3.ogg` |
| 技能 | 绽炎 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhanyan1.ogg`、`audio/skill/zhanyan2.ogg`、`audio/skill/zhanyan3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_luxun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪陆逊 `luxun_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 诱进 | — | 未收录 |
| 技能 | 待劳 | — | 未收录 |
| 技能 | 逐北 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/luxun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界满宠 `manchong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 峻刑 | （本地语音已收录，暂无官方台词文本） | `audio/skill/junxing1.ogg`、`audio/skill/junxing2.ogg` |
| 技能 | 御策 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yuce1.ogg`、`audio/skill/yuce2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/manchong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界伏皇后 `fuhuanghou_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 惴恐 | 曹贼一日不除，旦夕如不终日。 / 见许田曹瞒骖乘，叫人如芒在背。 | `audio/skill/tenyearzhuikong1.ogg`、`audio/skill/tenyearzhuikong2.ogg`、`audio/skill/noszhuikong1.ogg`、`audio/skill/noszhuikong2.ogg`、`audio/skill/zhuikong1.ogg`、`audio/skill/zhuikong2.ogg` |
| 技能 | 求援 | 我父伏完常有杀操之心，今当修书一封，秘密图之。 / 中朝能称忠义者，莫当黄门穆顺。 | `audio/skill/tenyearxuanqiu1.mp3`、`audio/skill/tenyearxuanqiu2.mp3` |
| 阵亡 | 阵亡 | 只恨邪风不静，不能杀了老贼…… | `audio/death/fuhuanghou_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 孙鲁育 `sunluyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 魅步 | 萧墙之乱，宫闱之衅，实为吴国之祸啊！ / 若要动手，就请先杀我吧！ | `audio/skill/meibu1.ogg`、`audio/skill/meibu2.ogg`、`audio/skill/tenyearmeibu1.ogg`、`audio/skill/tenyearmeibu2.ogg` |
| 技能 | 穆穆 | 立储乃国家大事，我们姐妹不便参与。 / 只求相夫教子，不求参政议事。 | `audio/skill/mumu1.ogg`、`audio/skill/mumu2.ogg`、`audio/skill/tenyearmumu1.ogg`、`audio/skill/tenyearmumu2.ogg` |
| 技能 | ☆止息 | — | 未收录 |
| 阵亡 | 阵亡 | 姐姐，你且好自为之。 | `audio/death/sunluyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谯周 `qiaozhou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 知命 | 天定人命，仅可一窥。 / 知命而行，尽诸人事。 | `audio/skill/zhiming1.ogg`、`audio/skill/zhiming2.ogg` |
| 技能 | 星卜 | 天现祥瑞，此乃大吉之兆。 / 天象显异，北伐万不可期。 | `audio/skill/xingbu1.ogg`、`audio/skill/xingbu2.ogg` |
| 阵亡 | 阵亡 | 老夫死不足惜，但求蜀地百姓无虞！ | `audio/death/qiaozhou.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界曹丕 `caopi_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 行殇 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xingshang1.ogg`、`audio/skill/xingshang2.ogg`、`audio/skill/xingshang3.ogg` |
| 技能 | 放逐 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fangzhu1.ogg`、`audio/skill/fangzhu2.ogg`、`audio/skill/fangzhu3.ogg` |
| 技能 | 举才 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/caopi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 审配 `shenpei`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 刚直 | 死便死，降？断不能降！ / 只恨箭支太少，不能射杀汝等！ | `audio/skill/gangzhi1.ogg`、`audio/skill/gangzhi2.ogg` |
| 技能 | 备战 | 今伐曹氏，譬如覆手之举。 / 十，则围之；五，则攻之。 | `audio/skill/beizhan1.ogg`、`audio/skill/beizhan2.ogg` |
| 阵亡 | 阵亡 | 吾君在北，但求面北而亡。 | `audio/death/shenpei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 田丰 `tianfeng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 刚谏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/gangjian1.ogg`、`audio/skill/gangjian2.ogg` |
| 技能 | 瑰杰 | — | 未收录 |
| 阵亡 | 阵亡 | 不纳吾言而反诛吾心，奈何，奈何…… | `audio/death/tianfeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹真 `caozhen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 镇敌 | — | 未收录 |
| 技能 | 明伐 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearmingfa1.ogg`、`audio/skill/tenyearmingfa2.ogg` |
| 阵亡 | 阵亡 | 秋雨凄迷，军心已乱。 | `audio/death/caozhen.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP于禁 `yujin_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 厉行 | — | 未收录 |
| 技能 | 贪生 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobile_yujin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界徐晃 `xuhuang_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 断粮 | 兵行无常，既行断粮。 / 焚其粮营，断其粮道。 | `audio/skill/tenyearduanliang1.ogg`、`audio/skill/tenyearduanliang2.ogg`、`audio/skill/duanliang1.ogg`、`audio/skill/duanliang2.ogg` |
| 技能 | 截輜 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearjiezi1.ogg`、`audio/skill/tenyearjiezi2.ogg` |
| 阵亡 | 阵亡 | 亚夫易老，李广难封…… | `audio/death/xuhuang_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界韩浩史涣 `hanhaoshihuan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 慎断 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shenduan1.ogg`、`audio/skill/shenduan2.ogg`、`audio/skill/tenyearshenduan1.ogg`、`audio/skill/tenyearshenduan2.ogg` |
| 技能 | 勇略 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/hanhaoshihuan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 郑浑 `zhenghun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 强峙 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qiangzhi1.ogg`、`audio/skill/qiangzhi2.ogg` |
| 技能 | 辟田 | （本地语音已收录，暂无官方台词文本） | `audio/skill/pitian1.ogg`、`audio/skill/pitian2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhenghun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界公孙渊 `gongsunyuan_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 怀异 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearhuaiyi1.ogg`、`audio/skill/tenyearhuaiyi2.ogg`、`audio/skill/huaiyi1.ogg`、`audio/skill/huaiyi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/gongsunyuan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张虎乐綝 `zhanghuyuechen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 袭爵 | 承爵于父，安能辱之？ / 虎父安有犬子乎！ | `audio/skill/xijue1.mp3`、`audio/skill/xijue2.mp3` |
| 技能 | 突袭 | 动如霹雳，威震枭首！ / 行略如风，摧枯拉朽！ | `audio/skill/tuxi1.ogg`、`audio/skill/tuxi2.ogg`、`audio/skill/nostuxi1.ogg`、`audio/skill/nostuxi2.ogg`、`audio/skill/tenyeartuxi1.ogg`、`audio/skill/tenyeartuxi2.ogg` |
| 技能 | 骁果 | 大丈夫生于世，当沙场效忠！ / 骁勇善战，刚毅果断！ | `audio/skill/xiaoguo1.ogg`、`audio/skill/xiaoguo2.ogg`、`audio/skill/xiaoguo3.ogg` |
| 阵亡 | 阵亡 | 儿有辱，父亲威名…… | `audio/death/zhanghuyuechen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋张辽 `zhangliao_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 突袭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoutuxi1.ogg`、`audio/skill/mobilemoutuxi2.ogg`、`audio/skill/tuxi1.ogg`、`audio/skill/tuxi2.ogg`、`audio/skill/nostuxi1.ogg`、`audio/skill/nostuxi2.ogg` |
| 技能 | 登锋 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoudengfeng1.ogg`、`audio/skill/mobilemoudengfeng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_zhangliao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀谌 `xunchen_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 三恇 | 人言可畏，宜常辟之。 / 天地可敬，可常惧之。 | `audio/skill/sankuang1.mp3`、`audio/skill/sankuang2.mp3` |
| 技能 | 卑势 | 虎卑其势，将有所逮。 / 至山穷水尽，复柳暗花明。 | `audio/skill/beishi1.ogg`、`audio/skill/beishi1.mp3`、`audio/skill/beishi2.ogg`、`audio/skill/beishi2.mp3` |
| 技能 | 蹈节 | 此生所重者，慷慨之节也。 / 愿以此身，全清尚之节。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 行贰臣之为，羞见列祖。 | `audio/death/xunchen_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 骥李典 `lidian_ji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 断津 | — | 未收录 |
| 技能 | 慨公 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 界姜维 `jiangwei_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 挑衅 | 会闻用师，观衅而动。 / 宜乘其兴会，以挑敌将。 | `audio/skill/tiaoxin1.ogg`、`audio/skill/tiaoxin2.ogg`、`audio/skill/tiaoxin3.ogg` |
| 技能 | 志继 | 丞相遗志，不死不休！ / 大业未成，矢志不渝！ | `audio/skill/zhiji1.ogg`、`audio/skill/zhiji.ogg`、`audio/skill/zhiji2.ogg` |
| 阵亡 | 阵亡 | 星散流离…… | `audio/death/jiangwei_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界郝昭 `haozhao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 镇骨 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhengu1.ogg`、`audio/skill/zhengu2.ogg` |
| 技能 | 整备 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/haozhao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋曹爽 `caoshuang_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 渐专 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoujianzhuan1.ogg`、`audio/skill/mobilemoujianzhuan2.ogg` |
| 技能 | 返势 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoufanshi1.ogg`、`audio/skill/mobilemoufanshi2.ogg`、`audio/skill/mobilemoufanshi3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/caoshuang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪张辽 `zhangliao_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 整兵 | 厉兵秣马，待敌制胜。 / 戎装既整，如羽扣弦。 | `audio/skill/zhengbing1.mp3`、`audio/skill/zhengbing2.mp3` |
| 技能 | 突围 | 成败之机，在此一战！ / 一相与一，勇者得前！ | `audio/skill/tuwei1.mp3`、`audio/skill/tuwei2.mp3` |
| 阵亡 | 阵亡 | 病厄缠身，君恩难报…… | `audio/death/zhangliao_shan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋朱然 `zhuran_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 镇御 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenyu1.ogg`、`audio/skill/zhenyu2.ogg` |
| 技能 | 截路 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jielu1.ogg`、`audio/skill/jielu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/thmou_zhuran.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族王允 `wangyun_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 解悬 | 允不才，愿以天下苍生为己任。 / 愿以此身为膳，饲天下以太平。 | `audio/skill/jiexuan1.mp3`、`audio/skill/jiexuan2.mp3` |
| 技能 | 铭戒 | 大公至正，恪忠义于国。 / 此生柱国之志，铭恪于胸。 | `audio/skill/mingjie1.ogg`、`audio/skill/mingjie2.ogg`、`audio/skill/tenyearmingjie1.ogg`、`audio/skill/tenyearmingjie2.ogg` |
| 技能 | 中流 | 国朝汹汹如涌，当如柱石镇之。 / 砥中流之柱，其舍我复谁？ | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | 获罪于君，当伏大辟以谢天下。 | `audio/death/wangyun_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 曹爽 `caoshuang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 托孤 | 君托以六尺之孤，爽，当寄百里之命。 / 先帝以大事托我，任重而道远。 | `audio/skill/tuogu1.ogg`、`audio/skill/tuogu2.ogg` |
| 技能 | 擅专 | 打入冷宫，禁足绝食。 / 我言既出，谁敢不从？ | `audio/skill/shanzhuan1.ogg`、`audio/skill/shanzhuan2.ogg` |
| 阵亡 | 阵亡 | 悔不该降了司马懿。 | `audio/death/caoshuang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界朱然 `zhuran_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 胆守 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyeardanshou1.ogg`、`audio/skill/tenyeardanshou2.ogg`、`audio/skill/nosdanshou1.ogg`、`audio/skill/nosdanshou2.ogg`、`audio/skill/danshou1.ogg`、`audio/skill/danshou2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_zhuran.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界孙休 `sunxiu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 宴诛 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearyanzhu1.ogg`、`audio/skill/tenyearyanzhu2.ogg`、`audio/skill/yanzhu1.ogg`、`audio/skill/yanzhu2.ogg` |
| 技能 | 兴学 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearxingxue1.ogg`、`audio/skill/tenyearxingxue2.ogg`、`audio/skill/xingxue1.ogg`、`audio/skill/xingxue2.ogg` |
| 技能 | 诏缚 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearzhaofu1.ogg`、`audio/skill/tenyearzhaofu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_sunxiu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 毌丘俭 `guanqiujian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 征荣 | 跨海东征，家国俱荣。 / 东征高句丽，保辽东安稳。 | `audio/skill/zhengrong1.ogg`、`audio/skill/zhengrong2.ogg` |
| 技能 | 鸿举 | 一举拿下，鸿途可得。 / 鸿飞荣升，举重若轻。 | `audio/skill/hongju1.ogg`、`audio/skill/hongju2.ogg` |
| 阵亡 | 阵亡 | 峥嵘一生，然被平民所击射！ | `audio/death/guanqiujian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界于禁 `yujin_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 镇军 | 奉令无犯，当敌制决，靡有遗失！ / 军令在此，围而后降者皆不赦！ | `audio/skill/tenyearzhenjun1.ogg`、`audio/skill/tenyearzhenjun2.ogg` |
| 技能 | 毅重 | 在乱能整，讨暴克坚，此毅重也。 / 质忠性一，守执节义，自当无坚不陷。 | `audio/skill/yizhong1.ogg`、`audio/skill/yizhong2.ogg` |
| 阵亡 | 阵亡 | 这漫天大雨，终究是忘不掉吗？ | `audio/death/yujin_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界孙亮 `sunliang_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 溃诛 | （本地语音已收录，暂无官方台词文本） | `audio/skill/kuizhu1.ogg`、`audio/skill/kuizhu2.ogg` |
| 技能 | 掣政 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chezheng1.ogg`、`audio/skill/chezheng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/sunliang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 阳球 `yangqiu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 扫奸 | （本地语音已收录，暂无官方台词文本） | `audio/skill/saojian1.ogg`、`audio/skill/saojian2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 神张辽 `zhangliao_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 猝袭 | — | 未收录 |
| 技能 | 夺锐 | 夺敌军锐气，杀敌方士气。 / 尖锐之势，吾亦可一人夺之！ | `audio/skill/duorui1.ogg`、`audio/skill/duorui2.ogg` |
| 技能 | 止啼 | 娃闻名止啼，孙损十万休。 / 江东小儿安敢啼哭？ | `audio/skill/zhiti1.ogg`、`audio/skill/zhiti2.ogg` |
| 阵亡 | 阵亡 | 我也有被孙仲谋所伤之时？ | `audio/death/zhangliao_shen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 刘琦 `liuqi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 问计 | 还望先生救我！ / 言出子口，入于吾耳，可以言未？ | `audio/skill/wenji1.ogg`、`audio/skill/wenji2.ogg` |
| 技能 | 屯江 | 江夏冲要之地，孩儿愿往守之。 / 皇叔勿惊，吾与关将军已到！ | `audio/skill/tunjiang1.ogg`、`audio/skill/tunjiang2.ogg` |
| 阵亡 | 阵亡 | 父亲……孩儿来见你了。 | `audio/death/liuqi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP刘琦 `liuqi_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 问计 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wenji1.ogg`、`audio/skill/wenji2.ogg` |
| 技能 | 屯江 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tunjiang1.ogg`、`audio/skill/tunjiang2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/liuqi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 董昭 `dongzhao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 妙略 | — | 未收录 |
| 技能 | 迎驾 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yingjia1.ogg`、`audio/skill/yingjia2.ogg` |
| 阵亡 | 阵亡 | 昭，一心向魏，绝无二心！ | `audio/death/dongzhao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 管辂 `guanlu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 稽疑 | — | 未收录 |
| 技能 | 观象 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/guanlu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族陆昙 `lutan_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 款曲 | — | 未收录 |
| 技能 | 暗流 | — | 未收录 |
| 技能 | 泽烈 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zelie1.ogg`、`audio/skill/zelie1.mp3`、`audio/skill/zelie2.ogg`、`audio/skill/zelie2.mp3`、`audio/skill/zelie3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## SP甘宁 `ganning_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奇袭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qixi1.ogg`、`audio/skill/qixi2.ogg`、`audio/skill/qixi3.ogg` |
| 技能 | 奋威 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fenwei1.ogg`、`audio/skill/fenwei2.ogg`、`audio/skill/fenwei3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ganning.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 星丁奉 `dingfeng_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 荡尘 | — | 未收录 |
| 技能 | 翦羽 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jianyu1.ogg`、`audio/skill/jianyu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/dingfeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张布 `zhangbu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 惩凶 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chengxiong1.ogg`、`audio/skill/chengxiong2.ogg` |
| 技能 | 妄专 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wangzhuan1.ogg`、`audio/skill/wangzhuan2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhangbu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP朱治 `zhuzhi_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 安国 | （本地语音已收录，暂无官方台词文本） | `audio/skill/anguo1.ogg`、`audio/skill/anguo2.ogg` |
| 技能 | 奉贽 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobile_zhuzhi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 仓慈 `cangci`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 抑挫 | — | 未收录 |
| 技能 | 清约 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 星张让 `zhangrang_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 蠹害 | — | 未收录 |
| 技能 | 令色 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhangrang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP杜预 `duyu_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谏国 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spjianguo1.ogg`、`audio/skill/spjianguo2.ogg` |
| 技能 | 倾势 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qingshi1.ogg`、`audio/skill/qingshi2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/duyu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界诸葛瑾 `zhugejin_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 明哲 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mingzhe.ogg` |
| 技能 | 缓释 | （本地语音已收录，暂无官方台词文本） | `audio/skill/huanshi.ogg` |
| 技能 | 弘援 | （本地语音已收录，暂无官方台词文本） | `audio/skill/hongyuan.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhugejin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界诸葛亮 `zhugeliang_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 观星 | 天星之变，吾窥探一二。 / 星途莫测，细细推敲。 | `audio/skill/tenyearguanxing1.ogg`、`audio/skill/tenyearguanxing2.ogg`、`audio/skill/tenyearguanxing3.ogg`、`audio/skill/guanxing1.ogg`、`audio/skill/guanxing2.ogg`、`audio/skill/guanxing3.ogg`、`audio/skill/mouguanxing1.ogg`、`audio/skill/mouguanxing2.ogg` |
| 技能 | 空城 | 淡然相对，转危为安。 / 绝处逢生，此招慎用。 | `audio/skill/kongcheng1.ogg`、`audio/skill/kongcheng2.ogg`、`audio/skill/kongcheng3.ogg`、`audio/skill/moukongcheng1.ogg`、`audio/skill/moukongcheng2.ogg` |
| 阵亡 | 阵亡 | 穷尽毕生，有憾无悔。 | `audio/death/zhugeliang_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族杨赐 `yangci_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 切议 | 张角将成祸患，何不庙胜先分之、弱之？ / 昔授尚书于华光，今剖时弊于朝堂。 | `audio/skill/qieyi1.mp3`、`audio/skill/qieyi2.mp3` |
| 技能 | 谏直 | 昔虹贯牛山，管仲谏桓公无近妃宫。 / 老臣三尺讲席未冷，岂容佞言惑君？ | `audio/skill/jiandzhi1.mp3`、`audio/skill/jiandzhi2.mp3` |
| 技能 | 去惑 | 为师为傅，所在授业解惑。 / 荧惑守心，宋景退殿，惟德可去蛇变。 | `audio/skill/quhuo1.mp3`、`audio/skill/quhuo2.mp3` |
| 阵亡 | 阵亡 | 泰山颓，梁木坏，哲人萎。 | `audio/death/yangci_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 卫瓘 `weiguan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 忠允 | 秉公行事，无所亲疏。 / 明晰法理，通晓人情。 | `audio/skill/zhongyun1.mp3`、`audio/skill/zhongyun2.mp3` |
| 技能 | 神品 | 考其遗法，肃若神明。 / 气韵生动，出于天成。 | `audio/skill/shenpin1.mp3`、`audio/skill/shenpin2.mp3` |
| 阵亡 | 阵亡 | 辞荣善终，不可求…… | `audio/death/weiguan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 志张角 `zhangjiao_zhi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 众信 | — | 未收录 |
| 技能 | 天启 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 吕伯奢 `lvboshe`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 请君 | — | 未收录 |
| 技能 | 设伏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shefu1.ogg`、`audio/skill/shefu2.ogg` |
| 阵亡 | 阵亡 | 阿瞒，我沽酒回来……呃…… | `audio/death/lvboshe.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP陈宫 `chengong_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狭策 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spxiace1.ogg`、`audio/skill/spxiace2.ogg` |
| 技能 | 莽伏 | — | 未收录 |
| 技能 | 设伏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shefu1.ogg`、`audio/skill/shefu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/chengong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP伏皇后 `fuhuanghou_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 密图 | — | 未收录 |
| 技能 | 潜流 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobile_fuhuanghou.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 神甘宁 `ganning_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 魄袭 | 受主知遇，袭敌不惧。 / 夜袭敌军，挫其锐气。 | `audio/skill/poxi1.ogg`、`audio/skill/poxi2.ogg` |
| 技能 | 劫营 | 裹甲衔枚，劫营如入无人之境。 / 劫营速战，措手不及。 | `audio/skill/jieying1.ogg`、`audio/skill/jieying2.ogg` |
| 阵亡 | 阵亡 | 吾不能奉主，谁辅主基业？ | `audio/death/ganning_shen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP曹仁 `caoren_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 伪溃 | 骑兵列队，准备突围。 / 休整片刻，且随我杀出一条血路。 | `audio/skill/weikui1.ogg`、`audio/skill/weikui2.ogg` |
| 技能 | 励战 | 敌军围困万千重，我自岿然不动。 / 行伍严整，百战不殆。 | `audio/skill/lizhan1.ogg`、`audio/skill/lizhan2.ogg` |
| 阵亡 | 阵亡 | 城在人在，城破人亡。 | `audio/death/caoren_sp.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP陆逊 `luxun_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谄谀 | — | 未收录 |
| 技能 | 从风 | （本地语音已收录，暂无官方台词文本） | `audio/skill/congfeng1.ogg`、`audio/skill/congfeng2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/luxun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP蒋干 `jianggan_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 纵横 | — | 未收录 |
| 技能 | 对辩 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/jianggan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 徐盛 `xusheng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 破军 | 大军在此！汝等休想前进一步！ / 敬请，养精蓄锐！ | `audio/skill/pojun1.ogg`、`audio/skill/pojun2.ogg`、`audio/skill/tenyearpojun1.ogg`、`audio/skill/tenyearpojun2.ogg` |
| 阵亡 | 阵亡 | 盛不能奋身出命，不亦辱乎。 | `audio/death/xusheng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 蒋钦 `jiangqin`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 尚义 | 大丈夫为人坦荡，看下手牌算什么！ / 敌情已了然于胸，即刻出发。 | `audio/skill/shangyi1.ogg`、`audio/skill/shangyi2.ogg` |
| 技能 | 俭衣 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jianyi1.ogg`、`audio/skill/jianyi2.ogg` |
| 阵亡 | 阵亡 | 竟……破我阵法。 | `audio/death/jiangqin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 许攸 `xuyou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 成略 | 成略在胸，良计速出。 / 吾有良略在怀，必为阿瞒所需。 | `audio/skill/chenglue1.mp3`、`audio/skill/chenglue2.mp3` |
| 技能 | 恃才 | 吾才满腹，袁本初竟不从之！ / 阿瞒有我良计，取冀州便是易如反掌。 | `audio/skill/shicai1.mp3`、`audio/skill/shicai2.mp3` |
| 技能 | 寸目 | 哼，目光所及，短寸之间。 / 狭目之见，只能窥底。 | `audio/skill/cunmu1.ogg`、`audio/skill/cunmu2.ogg`、`audio/skill/cunmu3.ogg` |
| 阵亡 | 阵亡 | 阿瞒，没有我，你得不到冀州啊！ | `audio/death/xuyou.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界简雍 `jianyong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 巧说 | 慧心妙舌，难题可解。 / 巧言善辩，应对自如。 | `audio/skill/qiaoshuo1.mp3`、`audio/skill/qiaoshuo2.mp3` |
| 技能 | 纵适 | 能断大事者，不拘小节。 / 闲暇自得，威仪不肃。 | `audio/skill/zongshi1.ogg`、`audio/skill/zongshi2.ogg`、`audio/skill/tenyearzongshi1.ogg`、`audio/skill/tenyearzongshi2.ogg` |
| 阵亡 | 阵亡 | 此景竟无言以对。 | `audio/death/jianyong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 屈晃 `quhuang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 切谏 | 东宫不稳，必使众人生异。 / 今三方鼎持，不宜擅动储君。 | `audio/skill/qiejian1.mp3`、`audio/skill/qiejian2.mp3` |
| 技能 | 泥首 | 臣以泥涂首，足证本心。 / 人生百年，终埋一抔黄土。 | `audio/skill/nishou1.mp3`、`audio/skill/nishou2.mp3` |
| 阵亡 | 阵亡 | 臣死谏于斯，死得其所…… | `audio/death/quhuang.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族王沦 `wanglun_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 求心 | 此生所求者，顺心意尔。 / 羡孔丘知天命之岁，叹吾生之不达。 | `audio/skill/qiuxin1.mp3`、`audio/skill/qiuxin2.mp3` |
| 技能 | 简远 | 我视天地为三，其为众妙之门。 / 昔年孔明有言，宁静方能致远。 | `audio/skill/jianyuan1.mp3`、`audio/skill/jianyuan2.mp3` |
| 技能 | 中流 | 上善若水，中流而引全局。 / 泽物无声，此真名士风流。 | `audio/skill/zhongliu1.mp3`、`audio/skill/zhongliu2.mp3` |
| 阵亡 | 阵亡 | 人间多锦绣，奈何我云不喜。 | `audio/death/wanglun_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 蒋干 `jianggan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 伪诚 | 略施谋略，敌军便信以为真。 / 吾只观雅规，而非说客。 | `audio/skill/weicheng1.ogg`、`audio/skill/weicheng2.ogg` |
| 技能 | 盗书 | 得此文书，丞相定可高枕无忧。 / 让我看看，这是什么机密。 | `audio/skill/daoshu1.ogg`、`audio/skill/daoshu2.ogg` |
| 阵亡 | 阵亡 | 丞相，再给我一次机会啊。 | `audio/death/jianggan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 高定 `gaoding`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 叛探 | — | 未收录 |
| 技能 | 蛮异 | （本地语音已收录，暂无官方台词文本） | `audio/skill/manyi1.ogg`、`audio/skill/manyi2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 王元姬 `wangyuanji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 识预 | — | 未收录 |
| 技能 | 率俭 | — | 未收录 |
| 阵亡 | 阵亡 | 祖父已逝，哀凄悲戚。 | `audio/death/wangyuanji.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/wangyuanji.ogg` |

## 谋周瑜 `zhouyu_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 醉锋 | — | 未收录 |
| 技能 | 顾曲 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_zhouyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 族钟琰 `zhongyan_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 观骨 | 此才拔萃，然观其形骨，恐早夭。 / 绯衣者，汝所拔乎？ | `audio/skill/guangu1.mp3`、`audio/skill/guangu2.mp3` |
| 技能 | 啸咏 | 凉风萧条，露沾我衣。 / 忧来多方，慨然永怀。 | `audio/skill/xiaoyong1.mp3`、`audio/skill/xiaoyong2.mp3` |
| 技能 | 保族 | 好女宜家，可度大厄。 / 宗族有难，当施以援手。 | `audio/skill/baozu1.mp3`、`audio/skill/baozu2.mp3`、`audio/skill/baozu3.mp3` |
| 阵亡 | 阵亡 | 此间天下人，皆分一斗之才。 | `audio/death/zhongyan_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 吴匡 `wukuang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 联诛 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lianzhu1.ogg`、`audio/skill/lianzhu2.ogg`、`audio/skill/tenyearlianzhu1.ogg`、`audio/skill/tenyearlianzhu2.ogg` |
| 阵亡 | 阵亡 | 孟德何在？本初何在？ | `audio/death/wukuang.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP司马懿 `simayi_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 伏枭 | — | 未收录 |
| 技能 | 蓄逆 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/spsimayi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 王必 `wangbi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 指逆 | — | 未收录 |
| 技能 | 炴营 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 徐母 `xumu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 嚣獚 | — | 未收录 |
| 技能 | 舌耕 | — | 未收录 |
| 技能 | ☆挑衅 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tiaoxin1.ogg`、`audio/skill/tiaoxin2.ogg`、`audio/skill/tiaoxin3.ogg` |
| 技能 | ☆严教 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yanjiao1.ogg`、`audio/skill/yanjiao2.ogg`、`audio/skill/yanjiao3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## SP徐晃 `xuhuang_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 长驱 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spchangqu1.ogg`、`audio/skill/spchangqu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/xuhuang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 何晏 `heyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 崖柴 | — | 未收录 |
| 技能 | 清谈 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qingtan1.ogg`、`audio/skill/qingtan2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/heyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 魏讽 `weifeng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 惑众 | （本地语音已收录，暂无官方台词文本） | `audio/skill/huozhong1.ogg`、`audio/skill/huozhong2.ogg` |
| 技能 | 蛀国 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuguo1.ogg`、`audio/skill/zhuguo2.ogg`、`audio/skill/zhuguo3.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/weifeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 辛宪英 `xinxianying`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 才鉴 | — | 未收录 |
| 技能 | 诫节 | — | 未收录 |
| 阵亡 | 阵亡 | 吾一生明鉴，竟错看于你。 | `audio/death/xinxianying.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 星孙尚香 `sunshangxiang_xing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 闺忌 | （本地语音已收录，暂无官方台词文本） | `audio/skill/guiji1.ogg`、`audio/skill/guiji2.ogg` |
| 技能 | 骄豪 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jiaohao1.ogg`、`audio/skill/jiaohao2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/sunshangxiang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 司马昭 `simazhao`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谦吞 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qiantun1.ogg`、`audio/skill/qiantun2.ogg` |
| 技能 | 挟征 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiezheng1.ogg`、`audio/skill/xiezheng2.ogg` |
| 技能 | 昭凶 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhaoxiong1.ogg`、`audio/skill/zhaoxiong2.ogg` |
| 技能 | 威肆 | — | 未收录 |
| 技能 | 荡异 | — | 未收录 |
| 阵亡 | 阵亡 | 司马三代，一梦成空。 | `audio/death/simazhao.ogg` |
| 胜利 | 胜利 | （本地 QSanguosha 语音） | `audio/win/simazhao.ogg` |

## 文聘-竞 `wenpin_jing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 镇卫 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenwei1.ogg`、`audio/skill/zhenwei1.mp3`、`audio/skill/zhenwei2.ogg`、`audio/skill/zhenwei2.mp3` |
| 技能 | 守御 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/wenpin.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界刘封 `liufeng_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 陷嗣 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearxiansi1.ogg`、`audio/skill/tenyearxiansi2.ogg`、`audio/skill/xiansi1.ogg`、`audio/skill/xiansi2.ogg`、`audio/skill/xiansi3.ogg` |
| 技能 | 侵凌 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_liufeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界张郃 `zhanghe_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 巧变 | 顺势而变，则胜矣。 / 万物变化，固无休息。 | `audio/skill/qiaobian1.ogg`、`audio/skill/qiaobian2.ogg`、`audio/skill/qiaobian3.ogg` |
| 阵亡 | 阵亡 | 何处之流矢…… | `audio/death/zhanghe_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋诸葛瑾 `zhugejin_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 厚德 | — | 未收录 |
| 技能 | 讨州 | — | 未收录 |
| 技能 | ☆自矜 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_zhugejin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 徐夫人 `xufuren`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 至柔 | — | 未收录 |
| 技能 | 动刚 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 张虎 `zhanghu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 摧坚 | （本地语音已收录，暂无官方台词文本） | `audio/skill/cuijian1.ogg`、`audio/skill/cuijian2.ogg` |
| 技能 | 同援 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tongyuan1.ogg`、`audio/skill/tongyuan2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhanghu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 袁术 `yuanshu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 倾鼎 | — | 未收录 |
| 阵亡 | 阵亡 | 把玉玺还给我！ | `audio/death/yuanshu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 势诸葛亮 `zhugeliang_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 空城 | （本地语音已收录，暂无官方台词文本） | `audio/skill/kongcheng1.ogg`、`audio/skill/kongcheng2.ogg`、`audio/skill/kongcheng3.ogg`、`audio/skill/moukongcheng1.ogg`、`audio/skill/moukongcheng2.ogg` |
| 技能 | 远虑 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhugeliang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹彰 `caozhang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 将驰 | 谨遵父训，不可逞匹夫之勇。 / 吾定当身先士卒，振魏武雄风！ | `audio/skill/jiangchi1.ogg`、`audio/skill/jiangchi2.ogg`、`audio/skill/tenyearjiangchi1.ogg`、`audio/skill/tenyearjiangchi2.ogg` |
| 阵亡 | 阵亡 | 子桓，你害我！ | `audio/death/caozhang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 张璇 `zhangxuan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 同礼 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tongli1.ogg`、`audio/skill/tongli2.ogg` |
| 技能 | 奢葬 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shezang1.ogg`、`audio/skill/shezang2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhangxuan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 任婉 `renwan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狷急 | — | 未收录 |
| 技能 | 纫霜 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 势曹真 `caozhen_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 伺锋 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/caozhen.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 庞宏 `panghong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 评骘 | （本地语音已收录，暂无官方台词文本） | `audio/skill/pingzhi1.ogg`、`audio/skill/pingzhi2.ogg` |
| 技能 | 刚简 | （本地语音已收录，暂无官方台词文本） | `audio/skill/gangjian1.ogg`、`audio/skill/gangjian2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/panghong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 神貂蝉 `diaochan_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 绯祸 | — | 未收录 |
| 技能 | 神魅 | — | 未收录 |
| 技能 | 迷朦 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/diaochan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 黄承彦 `huangchengyan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 解阵 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearjiezhen1.ogg`、`audio/skill/tenyearjiezhen2.ogg` |
| 技能 | 择才 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearzecai1.ogg`、`audio/skill/tenyearzecai2.ogg` |
| 技能 | 隐世 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yinshi1.ogg`、`audio/skill/yinshi2.ogg`、`audio/skill/tenyearyinshi1.ogg`、`audio/skill/tenyearyinshi2.ogg` |
| 阵亡 | 阵亡 | 皆为虚妄…… | `audio/death/huangchengyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹芳 `caofang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 诏图 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhaotu1.ogg`、`audio/skill/zhaotu2.ogg` |
| 技能 | 惊惧 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jingju1.ogg`、`audio/skill/jingju2.ogg` |
| 技能 | 危坠 | （本地语音已收录，暂无官方台词文本） | `audio/skill/weizhui1.ogg`、`audio/skill/weizhui2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_caofang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪邓艾 `dengai_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 辟奇 | — | 未收录 |
| 技能 | 骤临 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/dengai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪诸葛诞 `zhugedan_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 坐瞻 | — | 未收录 |
| 技能 | 摧冰 | — | 未收录 |
| 技能 | 阑干 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/zhugedan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 杨奉 `yangfeng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 血途 | — | 未收录 |
| 技能 | 威命 | （本地语音已收录，暂无官方台词文本） | `audio/skill/weiming1.ogg`、`audio/skill/weiming2.ogg`、`audio/skill/weiming3.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/yangfeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋杨奉 `yangfeng_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 逐波 | — | 未收录 |
| 技能 | 挟势 | — | 未收录 |
| 技能 | 歧抉 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/yangfeng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 公孙度 `gongsundu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 震泽 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenze1.ogg`、`audio/skill/zhenze2.ogg` |
| 技能 | 安辽 | （本地语音已收录，暂无官方台词文本） | `audio/skill/anliao1.ogg`、`audio/skill/anliao2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/gongsundu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 秦宓 `qinmi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 谏征 | 天时不当，必难取胜。 / 且慢，此仗打不得。 | `audio/skill/jianzheng1.ogg`、`audio/skill/jianzheng2.ogg` |
| 技能 | 专对 | 你已无话可说了吧！ / 黄口小儿，也敢来班门弄斧？ | `audio/skill/zhuandui1.ogg`、`audio/skill/zhuandui2.ogg` |
| 技能 | 天辩 | 当今天子为刘，天亦姓刘。 / 阁下知其然，而未知其所以然。 | `audio/skill/tianbian1.ogg`、`audio/skill/tianbian2.ogg` |
| 阵亡 | 阵亡 | 我居然，也百口莫辩了。 | `audio/death/qinmi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 曹昂 `caoang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 慷忾 | 典将军，比比看谁杀敌更多！ / 父亲快走，有我殿后！ | `audio/skill/kangkai1.ogg`、`audio/skill/kangkai2.ogg` |
| 阵亡 | 阵亡 | 典将军，还是你赢了…… | `audio/death/caoang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陆绩 `luji`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 怀橘 | 情深舐犊，怀擢藏橘。 / 袖中怀绿桔，遗母报乳哺。 | `audio/skill/huaiyu1.mp3`、`audio/skill/huaiyu2.mp3` |
| 技能 | 遗礼 | 违失礼仪，则俱非议。 / 行遗礼之举，于不敬王者。 | `audio/skill/yili1.mp3`、`audio/skill/yili2.mp3` |
| 技能 | 整论 | 整论四海未泰，修文德以平。 / 今论者不务道德怀取之术，而惟尚武，窃所未安。 | `audio/skill/zhenglun1.ogg`、`audio/skill/zhenglun2.ogg` |
| 阵亡 | 阵亡 | 恨不能见，车同轨，书同文。 | `audio/death/luji.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界卧龙诸葛 `wolong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 八阵 | 八阵连星，日月同辉。 / 此阵变化，岂是汝等可解？ | `audio/skill/bazhen1.ogg`、`audio/skill/bazhen2.ogg`、`audio/skill/bazhen3.ogg` |
| 技能 | 火计 | 赤壁借东风，燃火灭魏军。 / 东风，让这火烧得再猛烈些吧！ | `audio/skill/huoji1.ogg`、`audio/skill/huoji2.ogg`、`audio/skill/mouhuoji1.ogg`、`audio/skill/mouhuoji2.ogg`、`audio/skill/mouhuoji3.ogg` |
| 技能 | 看破 | 此计奥妙，我已看破。 / 还有什么是我看不破的呢？ | `audio/skill/kanpo1.ogg`、`audio/skill/kanpo.ogg`、`audio/skill/kanpo2.ogg`、`audio/skill/moukanpo1.ogg`、`audio/skill/moukanpo2.ogg` |
| 技能 | 藏拙 | 藏巧于拙，用晦而明。 / 寓清于浊，以屈为伸。 | `audio/skill/tenyearcangzhuo1.mp3`、`audio/skill/tenyearcangzhuo2.mp3` |
| 阵亡 | 阵亡 | 星途半废，夙愿未完…… | `audio/death/wolong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 闪张郃 `zhanghe_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 穷途 | — | 未收录 |
| 技能 | 先著 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xianzhu1.ogg`、`audio/skill/xianzhu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhanghe.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋曹仁 `caoren_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 据守 | （本地语音已收录，暂无官方台词文本） | `audio/skill/moujushou1.ogg`、`audio/skill/moujushou2.ogg`、`audio/skill/moujushou3.ogg`、`audio/skill/jushou1.ogg`、`audio/skill/jushou.ogg`、`audio/skill/jushou2.ogg`、`audio/skill/nosjushou1.ogg`、`audio/skill/nosjushou2.ogg` |
| 技能 | 解围 | （本地语音已收录，暂无官方台词文本） | `audio/skill/moujiewei1.ogg`、`audio/skill/moujiewei2.ogg`、`audio/skill/jiewei1.ogg`、`audio/skill/jiewei.ogg`、`audio/skill/jiewei2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_caoren.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界荀攸 `xunyou_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 奇策 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qice1.ogg`、`audio/skill/qice2.ogg`、`audio/skill/qice3.ogg` |
| 技能 | 智愚 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearzhiyu1.ogg`、`audio/skill/tenyearzhiyu2.ogg`、`audio/skill/zhiyu1.ogg`、`audio/skill/zhiyu2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/tenyear_xunyou.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 董允 `dongyun`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 秉正 | 自古，就是邪不胜正！ / 主公面前，岂容小人搬弄是非！ | `audio/skill/bingzheng1.ogg`、`audio/skill/bingzheng2.ogg` |
| 技能 | 舍宴 | 公事为重，宴席不去也罢。 / 还是改日吧。 | `audio/skill/sheyan1.ogg`、`audio/skill/sheyan2.ogg` |
| 阵亡 | 阵亡 | 大汉，要亡于宦官之手了。 | `audio/death/dongyun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 程昱 `chengyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 设伏 | 圈套已设，埋伏已完，只等敌军进来。 / 如此天网，量你插翅也难逃！ | `audio/skill/shefu1.ogg`、`audio/skill/shefu2.ogg` |
| 技能 | 贲育 | 曹公智略乃上天所授。 / 天下大乱，群雄并起，必有命世！ | `audio/skill/benyu1.ogg`、`audio/skill/benyu2.ogg` |
| 阵亡 | 阵亡 | 此诚报效国家之时，吾却休矣。 | `audio/death/chengyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP程昱 `chengyu_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 设伏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shefu1.ogg`、`audio/skill/shefu2.ogg` |
| 技能 | 贲育 | （本地语音已收录，暂无官方台词文本） | `audio/skill/benyu1.ogg`、`audio/skill/benyu2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/chengyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋于禁 `yujin_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 狭援 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemouxiayuan1.ogg`、`audio/skill/mobilemouxiayuan2.ogg` |
| 技能 | 节钺 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoujieyue1.ogg`、`audio/skill/mobilemoujieyue2.ogg`、`audio/skill/mobilemoujieyue3.ogg`、`audio/skill/jieyue1.ogg`、`audio/skill/jieyue2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_yujin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界蔡文姬 `caiwenji_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 悲歌 | 箜篌鸣九霄，闻者心俱伤。 / 琴弹十八拍，听此双泪流。 | `audio/skill/beige1.ogg`、`audio/skill/beige2.ogg`、`audio/skill/beige3.ogg` |
| 技能 | 断肠 | 红颜留塞外，愁思欲断肠。 / 莫吟苦辛曲，此生谁忍闻。 | `audio/skill/duanchang1.ogg`、`audio/skill/duanchang2.ogg`、`audio/skill/duanchang3.ogg` |
| 阵亡 | 阵亡 | 飘飘外域里，何日能归乡？ | `audio/death/caiwenji_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 羊徽瑜 `yanghuiyu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 弘仪 | （本地语音已收录，暂无官方台词文本） | `audio/skill/hongyi1.ogg`、`audio/skill/hongyi2.ogg` |
| 技能 | 劝封 | （本地语音已收录，暂无官方台词文本） | `audio/skill/quanfeng1.ogg`、`audio/skill/quanfeng2.ogg` |
| 阵亡 | 阵亡 | 韶华易老，佳容不再。 | `audio/death/yanghuiyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪刘备 `liubei_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 积善 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jishan1.ogg`、`audio/skill/jishan2.ogg` |
| 技能 | 振鞘 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhenqiao1.ogg`、`audio/skill/zhenqiao2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/liubei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪张角 `zhangjiao_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 相濡 | — | 未收录 |
| 技能 | 悟道 | — | 未收录 |
| 技能 | 惊雷 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jinglei1.ogg`、`audio/skill/jinglei2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhangjiao.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 闪甄姬 `zhenji_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 济乡 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jixiang1.ogg`、`audio/skill/jixiang2.ogg` |
| 技能 | 称贤 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chengxian1.ogg`、`audio/skill/chengxian2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhenji.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋刘璋 `liuzhang_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 据土 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemoujutu1.ogg`、`audio/skill/mobilemoujutu2.ogg` |
| 技能 | 仁善 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 势程普 `chengpu_shi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 督佐 | — | 未收录 |
| 技能 | 蔽扦 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/chengpu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 朱佩兰 `zhupeilan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 辞虑 | — | 未收录 |
| 技能 | 痛悼 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 界赵云 `zhaoyun_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 竭战 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearjiezhan1.ogg`、`audio/skill/tenyearjiezhan2.ogg` |
| 技能 | 龙烬 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearlongjin1.ogg`、`audio/skill/tenyearlongjin2.ogg` |
| 阵亡 | 阵亡 | 你们谁，还敢再上！ | `audio/death/zhaoyun_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界孟获 `menghuo_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 祸首 | 啸据哀牢，闻祸而喜！ / 坐据三山，蛮霸四野！ | `audio/skill/huoshou1.ogg`、`audio/skill/huoshou2.ogg`、`audio/skill/huoshou3.ogg`、`audio/skill/mouhuoshou1.ogg`、`audio/skill/mouhuoshou2.ogg` |
| 技能 | 再起 | 挫而弥坚，战而弥勇！ / 蛮人骨硬，其势复来！ | `audio/skill/zaiqi1.ogg`、`audio/skill/zaiqi2.ogg`、`audio/skill/zaiqi3.ogg`、`audio/skill/mouzaiqi1.ogg`、`audio/skill/mouzaiqi2.ogg` |
| 阵亡 | 阵亡 | 勿再放我，但求速死！ | `audio/death/menghuo_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 陆郁生 `luyusheng`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 润微 | 流水不言，泽德万物。 / 生如春雨，润物无声。 | `audio/skill/runwei1.ogg`、`audio/skill/runwei2.ogg` |
| 技能 | 藏心 | 世间百味，品在唇而味在心。 / 我藏风雨于心，故而衣不沾雨。 | `audio/skill/cangxin1.mp3`、`audio/skill/cangxin2.mp3` |
| 阵亡 | 阵亡 | 郁生既为张妇，誓不再许。 | `audio/death/luyusheng.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋夏侯惇 `xiahoudun_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 刚烈 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemouganglie1.ogg`、`audio/skill/mobilemouganglie2.ogg`、`audio/skill/ganglie1.ogg`、`audio/skill/ganglie2.ogg`、`audio/skill/nosganglie1.ogg`、`audio/skill/nosganglie2.ogg` |
| 技能 | 清俭 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mobilemouqingjian1.ogg`、`audio/skill/mobilemouqingjian2.ogg`、`audio/skill/qingjian1.ogg`、`audio/skill/qingjian2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobilemou_xiahoudun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界王异 `wangyi_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 贞烈 | 女子有节，宁死不折！ / 伤在我身，痛在谁心？ | `audio/skill/noszhenlie1.ogg`、`audio/skill/noszhenlie2.ogg`、`audio/skill/zhenlie1.ogg`、`audio/skill/zhenlie2.ogg`、`audio/skill/zhenlie3.ogg` |
| 技能 | 秘计 | 深入虎穴，但谋虎子。 / 以身为饵，必擒马儿。 | `audio/skill/nosmiji1.ogg`、`audio/skill/nosmiji2.ogg`、`audio/skill/nosmiji3.ogg`、`audio/skill/miji1.ogg`、`audio/skill/miji2.ogg`、`audio/skill/miji3.ogg` |
| 阵亡 | 阵亡 | 匹夫，还我儿命来！ | `audio/death/wangyi_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界严颜 `yanyan_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 拒战 | （本地语音已收录，暂无官方台词文本） | `audio/skill/juzhan1.ogg`、`audio/skill/juzhan2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/yanyan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界董卓 `dongzhuo`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 酒色 | — | 未收录 |
| 技能 | 横征 | （本地语音已收录，暂无官方台词文本） | `audio/skill/hengzheng1.ogg`、`audio/skill/hengzheng2.ogg` |
| 技能 | 崩坏 | 何人伤我？ / 酒色伤身呐…… | `audio/skill/banghuai1.mp3`、`audio/skill/banghuai2.mp3` |
| 技能 | 暴虐 | 天下群雄，唯我独尊！ / 吾乃人屠，当以兵为贡。 | `audio/skill/baonue1.ogg`、`audio/skill/baonue.ogg`、`audio/skill/baonue2.ogg` |
| 阵亡 | 阵亡 | 地府可有美人乎？ | `audio/death/dongzhuo.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界钟会 `zhonghui_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 权计 | （本地语音已收录，暂无官方台词文本） | `audio/skill/quanji1.ogg`、`audio/skill/quanji2.ogg` |
| 技能 | 自立 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zili1.ogg`、`audio/skill/zili.ogg`、`audio/skill/zili2.ogg`、`audio/skill/zili3.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/zhonghui.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界张春华 `zhangchunhua_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 绝情 | 情丝如雪，难当暖阳。 / 有情总被无情负，绝情方无软肋生。 | `audio/skill/tenyearjueqing1.ogg`、`audio/skill/tenyearjueqing2.ogg`、`audio/skill/jueqing1.ogg`、`audio/skill/jueqing2.ogg`、`audio/skill/jueqing3.ogg` |
| 技能 | 伤逝 | 伤我最深的，竟是你司马懿。 / 世间刀剑数万，何以情字伤人？ | `audio/skill/nosshangshi1.ogg`、`audio/skill/nosshangshi2.ogg`、`audio/skill/shangshi1.ogg`、`audio/skill/shangshi2.ogg`、`audio/skill/shangshi3.ogg` |
| 技能 | 翦灭 | 莫说是你，天潢贵胄亦可杀得！ / 你我不到黄泉，不复相见！ | `audio/skill/tenyearjianmie1.mp3`、`audio/skill/tenyearjianmie2.mp3` |
| 阵亡 | 阵亡 | 我不负懿，懿负我。 | `audio/death/zhangchunhua_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界曹冲 `caochong_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 称象 | 谁知道称大象需要几步？ / 象虽大，然可并舟称之。 | `audio/skill/noschengxiang1.ogg`、`audio/skill/noschengxiang2.ogg`、`audio/skill/chengxiang1.ogg`、`audio/skill/chengxiang2.ogg` |
| 技能 | 仁心 | 待三日中，然后自归。 / 王者仁心，尚性善之本。 | `audio/skill/nosrenxin1.ogg`、`audio/skill/nosrenxin2.ogg`、`audio/skill/renxin1.ogg`、`audio/skill/renxin2.ogg` |
| 阵亡 | 阵亡 | 性慧早夭，为之奈何？ | `audio/death/caochong_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 周泰 `zhoutai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 不屈 | 战如熊虎，不惜躯命！ / 哼，这点小伤算什么。 / 还不够！ / 我绝不会倒下！ | `audio/skill/buqu1.ogg`、`audio/skill/buqu2.ogg`、`audio/skill/nosbuqu1.ogg`、`audio/skill/nosbuqu2.ogg` |
| 技能 | 奋激 | 百战之身，奋勇趋前！ / 两肋插刀，愿付此躯！ | `audio/skill/fenji1.ogg`、`audio/skill/fenji2.ogg` |
| 阵亡 | 阵亡 | 敌众我寡，无力回天。 | `audio/death/zhoutai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 周不疑 `zhoubuyi`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 十计 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shiji1.ogg`、`audio/skill/shiji2.ogg`、`audio/skill/shiji3.ogg` |
| 技能 | 四论 | （本地语音已收录，暂无官方台词文本） | `audio/skill/silun1.ogg`、`audio/skill/silun2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/ny_10th_zhoubuyi.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋淳于琼 `chunyuqiong_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 领戍 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lingshu1.ogg`、`audio/skill/lingshu2.ogg` |
| 技能 | 顽抗 | （本地语音已收录，暂无官方台词文本） | `audio/skill/wankang1.ogg`、`audio/skill/wankang2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/thmou_chunyuqiong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 王皑 `wangai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 勤励 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 花鬘 `huaman`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 象阵 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xiangzhen1.ogg`、`audio/skill/xiangzhen2.ogg` |
| 技能 | 芳踪 | （本地语音已收录，暂无官方台词文本） | `audio/skill/fangzong1.ogg`、`audio/skill/fangzong2.ogg` |
| 技能 | 嬉战 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xizhan1.ogg`、`audio/skill/xizhan2.ogg`、`audio/skill/xizhan3.ogg` |
| 阵亡 | 阵亡 | 南蛮之地的花，还在开吗…… | `audio/death/huaman.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 骆统 `luotong`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 仁政 | （本地语音已收录，暂无官方台词文本） | `audio/skill/renzheng1.ogg`、`audio/skill/renzheng2.ogg` |
| 技能 | 进谏 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jinjian1.ogg`、`audio/skill/jinjian2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/luotong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋骆统 `luotong_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 举策 | （本地语音已收录，暂无官方台词文本） | `audio/skill/juce1.ogg`、`audio/skill/juce2.ogg` |
| 技能 | 抗明 | （本地语音已收录，暂无官方台词文本） | `audio/skill/kangming1.ogg`、`audio/skill/kangming2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/thmou_luotong.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP邓艾 `dengai_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 军屯 | （本地语音已收录，暂无官方台词文本） | `audio/skill/spjuntun1.ogg`、`audio/skill/spjuntun2.ogg` |
| 阵亡 | 阵亡 | — | `audio/death/mobile_dengai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 吕岱 `lvdai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 勤国 | （本地语音已收录，暂无官方台词文本） | `audio/skill/qinguo1.ogg`、`audio/skill/qinguo2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/lvdai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP文聘 `wenpin_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 庇部 | （本地语音已收录，暂无官方台词文本） | `audio/skill/bibu1.ogg`、`audio/skill/bibu2.ogg` |
| 技能 | 金汤 | — | 未收录 |
| 阵亡 | 阵亡 | — | `audio/death/sp_wenpin.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 兀突骨 `wutugu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 燃殇 | 战火燃尽英雄胆！ / 尔等，竟如此歹毒！ | `audio/skill/ranshang1.ogg`、`audio/skill/ranshang2.ogg`、`audio/skill/tenyearranshang1.ogg`、`audio/skill/tenyearranshang2.ogg` |
| 技能 | 悍勇 | 犯我者，杀！ / 藤甲军从无对手，不服来战！ | `audio/skill/hanyong1.ogg`、`audio/skill/hanyong2.ogg`、`audio/skill/tenyearhanyong1.ogg`、`audio/skill/tenyearhanyong2.ogg` |
| 阵亡 | 阵亡 | 撤，快撤！ | `audio/death/wutugu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP朱绩 `zhuji_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 事尊 | — | 未收录 |
| 技能 | 承业 | （本地语音已收录，暂无官方台词文本） | `audio/skill/chengye1.ogg`、`audio/skill/chengye2.ogg`、`audio/skill/chengye3.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 陶谦 `taoqian`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 招祸 | 曹家车骑入徐，沿途卫所当便宜行事。 / 张闿何在，速去将曹老太爷礼送出境！ | `audio/skill/zhaohe1.mp3`、`audio/skill/zhaohe2.mp3` |
| 技能 | 义襄 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yixiang1.ogg`、`audio/skill/yixiang2.ogg`、`audio/skill/tenyearyixiang1.ogg`、`audio/skill/tenyearyixiang2.ogg` |
| 技能 | 揖让 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yirang1.ogg`、`audio/skill/yirang2.ogg`、`audio/skill/tenyearyirang1.ogg`、`audio/skill/tenyearyirang2.ogg` |
| 阵亡 | 阵亡 | 玄德，徐州就交给你了…… | `audio/death/taoqian.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界华佗 `huatuo_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 急救 | 救死扶伤，悬壶济世。 / 妙手仁心，药到病除。 | `audio/skill/jijiu1.ogg`、`audio/skill/jijiu2.ogg`、`audio/skill/jijiu3.ogg` |
| 技能 | 青囊 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearqingnang1.ogg`、`audio/skill/tenyearqingnang2.ogg`、`audio/skill/qingnang1.ogg`、`audio/skill/qingnang2.ogg` |
| 技能 | 普济 | — | 未收录 |
| 阵亡 | 阵亡 | 生老病死，命不可违。 | `audio/death/huatuo_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 神赵云 `zhaoyun_shen`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 绝境 | 置于死地，方能后生！ / 背水一战，无胜便死！ | `audio/skill/juejing.ogg` |
| 技能 | 龙魂 | 常山赵子龙在此！ / 能屈能伸，才是大丈夫。 | `audio/skill/longhun1.ogg`、`audio/skill/longhun2.ogg`、`audio/skill/longhun3.ogg` |
| 阵亡 | 阵亡 | 龙身虽死，魂魄不灭！ | `audio/death/zhaoyun_shen.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 闪赵云 `zhaoyun_shan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 龙临 | 江山北望，熄天下烽火！ / 龙吟震九州，翼展蔽日月！ | `audio/skill/longlin1.mp3`、`audio/skill/longlin2.mp3` |
| 技能 | 镇胆 | 匹马行南北，何暇问此生！ / 纵千万人，吾往矣！ | `audio/skill/zhendan1.mp3`、`audio/skill/zhendan2.mp3` |
| 阵亡 | 阵亡 | 北伐！北伐……北伐…… | `audio/death/zhaoyun_shan.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界孙尚香 `sunshangxiang_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 结姻 | 得遇夫君，妾身福分。 / 随夫嫁娶，宜室宜家。 | `audio/skill/tenyearjieyin1.ogg`、`audio/skill/tenyearjieyin2.ogg`、`audio/skill/jieyin1.ogg`、`audio/skill/jieyin2.ogg`、`audio/skill/jieyin3.ogg`、`audio/skill/moujieyin1.ogg`、`audio/skill/moujieyin2.ogg` |
| 技能 | 枭姬 | 剑利弓疾，你可打不过我！ / 我会的武器可多着呢！ | `audio/skill/xiaoji1.ogg`、`audio/skill/xiaoji2.ogg`、`audio/skill/xiaoji3.ogg`、`audio/skill/mouxiaoji1.ogg`、`audio/skill/mouxiaoji2.ogg` |
| 阵亡 | 阵亡 | 哎呀，这次弓箭射歪了。 | `audio/death/sunshangxiang_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 界程普 `chengpu_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 醇醪 | 备下佳酿，以做庆功之用。 / 饮此壮行酒，当立先头功。 | `audio/skill/tenyearchunlao1.ogg`、`audio/skill/tenyearchunlao2.ogg`、`audio/skill/chunlao1.ogg`、`audio/skill/chunlao2.ogg`、`audio/skill/chunlao3.ogg` |
| 技能 | 殷鉴 | — | 未收录 |
| 阵亡 | 阵亡 | 以暴讨贼，竟遭报应么…… | `audio/death/chengpu_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 糜竺 `mizhu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 资援 | 区区薄礼，万望使君笑纳。 / 雪中送炭，以解君愁。 | `audio/skill/ziyuan1.ogg`、`audio/skill/ziyuan2.ogg` |
| 技能 | 巨贾 | 钱！？要多少有多少！ / 君子爱财，取之有道。 | `audio/skill/jujia1.mp3`、`audio/skill/jujia2.mp3` |
| 阵亡 | 阵亡 | 劣弟背主，我之罪也。 | `audio/death/mizhu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 蒋琬-竞 `jiangwan_jing`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 生息 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shengxi1.ogg`、`audio/skill/shengxi2.ogg`、`audio/skill/shengxi3.ogg` |
| 技能 | 守成 | — | 未收录 |
| 技能 | 尽瘁 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jincui1.ogg`、`audio/skill/jincui2.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 司马朗 `simalang`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 兴化 | — | 未收录 |
| 技能 | 去疾 | 若不去兵之疾，则将何以守国？ / 愿为将士，略尽绵薄。 | `audio/skill/quji1.ogg`、`audio/skill/quji2.ogg` |
| 阵亡 | 阵亡 | 微功未效，有辱国恩。 | `audio/death/simalang.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界吴国太 `wuguotai_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 甘露 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearganlu1.ogg`、`audio/skill/tenyearganlu2.ogg`、`audio/skill/ganlu1.ogg`、`audio/skill/ganlu2.ogg` |
| 技能 | 补益 | （本地语音已收录，暂无官方台词文本） | `audio/skill/tenyearbuyi1.ogg`、`audio/skill/tenyearbuyi2.ogg`、`audio/skill/buyi1.ogg`、`audio/skill/buyi2.ogg` |
| 阵亡 | 阵亡 | 竖子，何以胞妹为饵乎？ | `audio/death/wuguotai_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 族荀粲 `xuncan_zu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 熨身 | 此心恋卿，尽融三九之冰。 / 寒梅傲雪，馥郁三尺之香。 | `audio/skill/fushen1.mp3`、`audio/skill/fushen2.mp3` |
| 技能 | 伤神 | 识字数万，此痛无字可言。 / 吾妻已逝，吾心悲怆。 | `audio/skill/shangshen1.mp3`、`audio/skill/shangshen2.mp3` |
| 技能 | 分钗 | 钗同我心，奈何分之？ / 夫妻分钗，天涯陌路。 | `audio/skill/fenchai1.mp3`、`audio/skill/fenchai2.mp3` |
| 技能 | 蹈节 | 君子持节，何移情乎？ / 我心慕鸳，从一而终。 | `audio/skill/daojie1.ogg`、`audio/skill/daojie1.mp3`、`audio/skill/daojie2.ogg`、`audio/skill/daojie2.mp3`、`audio/skill/daojie3.ogg` |
| 阵亡 | 阵亡 | 此钗，今日可合乎？ | `audio/death/xuncan_zu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋张飞 `zhangfei_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 咆哮 | （本地语音已收录，暂无官方台词文本） | `audio/skill/moupaoxiao1.ogg`、`audio/skill/moupaoxiao2.ogg`、`audio/skill/paoxiao1.ogg`、`audio/skill/paoxiao2.ogg`、`audio/skill/paoxiao3.ogg` |
| 技能 | 协击 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mouxieji1.ogg`、`audio/skill/mouxieji2.ogg`、`audio/skill/mouxieji3.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/mobilemou_zhangfei.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋赵云 `zhaoyun_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 龙胆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/moulongdan1.ogg`、`audio/skill/moulongdan2.ogg`、`audio/skill/longdan1.ogg`、`audio/skill/longdan2.ogg`、`audio/skill/longdan3.ogg` |
| 技能 | 积著 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/mobilemou_zhaoyun.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 杨婉 `yangwan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 诱言 | （本地语音已收录，暂无官方台词文本） | `audio/skill/youyan1.ogg`、`audio/skill/youyan2.ogg` |
| 技能 | 追还 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhuihuan1.ogg`、`audio/skill/zhuihuan2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/yangwan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 谋杨婉 `yangwan_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 暝眩 | （本地语音已收录，暂无官方台词文本） | `audio/skill/moumingxuan1.ogg`、`audio/skill/moumingxuan2.ogg` |
| 技能 | 陷仇 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mouxianchou1.ogg`、`audio/skill/mouxianchou2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/mobilemou_yangwan.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 士燮 `shixie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 避乱 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shixie_bili1.mp3`、`audio/skill/shixie_bili2.mp3` |
| 技能 | 礼下 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lixia1.ogg`、`audio/skill/lixia2.ogg`、`audio/skill/tenyearlixia1.ogg`、`audio/skill/tenyearlixia2.ogg` |
| 技能 | 修文 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/shixie.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## SP郭嘉 `guojia_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 先谋 | — | 未收录 |
| 技能 | 论世 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/guojia.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 界曹节 `caojie_jie`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 守玺 | （本地语音已收录，暂无官方台词文本） | `audio/skill/shouxi1.ogg`、`audio/skill/shouxi2.ogg` |
| 技能 | 惠民 | （本地语音已收录，暂无官方台词文本） | `audio/skill/huimin1.ogg`、`audio/skill/huimin2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/caojie_jie.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## SP孙鲁育 `sunluyu_sp`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 魅步 | （本地语音已收录，暂无官方台词文本） | `audio/skill/meibu1.ogg`、`audio/skill/meibu2.ogg`、`audio/skill/tenyearmeibu1.ogg`、`audio/skill/tenyearmeibu2.ogg` |
| 技能 | 穆穆 | （本地语音已收录，暂无官方台词文本） | `audio/skill/mumu1.ogg`、`audio/skill/mumu2.ogg`、`audio/skill/tenyearmumu1.ogg`、`audio/skill/tenyearmumu2.ogg` |
| 技能 | ☆止息 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/sunluyu.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 陈泰 `chentai`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 救陷 | （本地语音已收录，暂无官方台词文本） | `audio/skill/jiuxian1.ogg`、`audio/skill/jiuxian2.ogg` |
| 技能 | 沉勇 | — | 未收录 |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/ny_10th_chentai.ogg` |
| 胜利 | 胜利 | — | 未收录 |

## 董予安 `dongyuan`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 和煦 | — | 未收录 |
| 技能 | 泽光 | — | 未收录 |
| 技能 | 承恩 | — | 未收录 |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 张昌蒲 `zhangchangpu`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 严教 | （本地语音已收录，暂无官方台词文本） | `audio/skill/yanjiao1.ogg`、`audio/skill/yanjiao2.ogg`、`audio/skill/yanjiao3.ogg` |
| 技能 | 省身 | （本地语音已收录，暂无官方台词文本） | `audio/skill/zhangchangpu_shenshen1.mp3`、`audio/skill/zhangchangpu_shenshen2.mp3` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/zhangchangpu.mp3` |
| 胜利 | 胜利 | — | 未收录 |

## 谋马谡 `masu_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 呈策 | — | 未收录 |
| 技能 | 心战 | （本地语音已收录，暂无官方台词文本） | `audio/skill/xinzhan.ogg` |
| 阵亡 | 阵亡 | — | 未收录 |
| 胜利 | 胜利 | — | 未收录 |

## 谋黄月英 `huangyueying_mou`
| 类别 | 技能 / 类别 | 台词 | 语音文件 |
|---|---|---|---|
| 技能 | 理贤 | （本地语音已收录，暂无官方台词文本） | `audio/skill/lixian1.ogg`、`audio/skill/lixian2.ogg` |
| 技能 | 并才 | （本地语音已收录，暂无官方台词文本） | `audio/skill/bingcai1.ogg`、`audio/skill/bingcai2.ogg` |
| 阵亡 | 阵亡 | （本地语音已收录，暂无官方台词文本） | `audio/death/huangyueying_mou.mp3` |
| 胜利 | 胜利 | — | 未收录 |
