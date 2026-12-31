/**
 * 变体技能（`<武将>_jie_<技能>` / `_jing_`）与基技能文本差异的对账快照。
 *
 * 由 checks/engine/_variant-text-gen.ts 生成，_variant-check.ts 用它对账：
 * 变体或基技能的描述一旦改动而没重新生成，检查会失败——每一处差异都必须显式确认。
 *
 * verdict 的含义见 _variant-text-util.ts 的 classifyVerdict（number / wording / rewrite）。
 */
export interface VariantTextDiff {
    /** 变体技能 id（中缀形态） */
    id: string
    /** 归一后的基技能 id */
    base: string
    verdict: 'number' | 'wording' | 'rewrite'
    /** 基技能描述的短哈希 */
    baseHash: string
    /** 变体技能描述的短哈希 */
    textHash: string
}

export const VARIANT_TEXT_DIFFS: readonly VariantTextDiff[] = [
    { id: 'caifuren_jie_qieting', base: 'caifuren_qieting', verdict: 'wording', baseHash: '0610fa97dada', textHash: 'a0e27a66a833' },
    { id: 'caocao_jie_jianxiong', base: 'caocao_jianxiong', verdict: 'rewrite', baseHash: 'b41fb4b724f0', textHash: 'a5c966d25991' },
    { id: 'chengong_jie_mingce', base: 'chengong_mingce', verdict: 'rewrite', baseHash: 'c7816d2e9630', textHash: '18c2a2a5ffb0' },
    { id: 'chengong_jie_zhichi', base: 'chengong_zhichi', verdict: 'wording', baseHash: 'bafed6ca231a', textHash: '7ae584788395' },
    { id: 'chengpu_jie_chunlao', base: 'chengpu_chunlao', verdict: 'rewrite', baseHash: '1902005399bb', textHash: '7b26d9cc67c1' },
    { id: 'daqiao_jie_guose', base: 'daqiao_guose', verdict: 'rewrite', baseHash: '27585e23ce32', textHash: 'c21981bdf9ca' },
    { id: 'daqiao_jie_liuli', base: 'daqiao_liuli', verdict: 'wording', baseHash: '877e4c76ee43', textHash: '777bf28c9f99' },
    { id: 'diaochan_jie_biyue', base: 'diaochan_biyue', verdict: 'rewrite', baseHash: 'c34be23962ab', textHash: '164bc12ea9bc' },
    { id: 'dingfeng_jie_duanbing', base: 'dingfeng_duanbing', verdict: 'rewrite', baseHash: '807dc5753505', textHash: '17b002948250' },
    { id: 'dingfeng_jie_fenxun', base: 'dingfeng_fenxun', verdict: 'rewrite', baseHash: 'd1b8e761e06f', textHash: '3b2c602a7b1a' },
    { id: 'fuwan_jie_moukui', base: 'fuwan_moukui', verdict: 'rewrite', baseHash: 'f50b162bd517', textHash: '2ca9ceaeab28' },
    { id: 'guanyu_jie_wusheng', base: 'guanyu_wusheng', verdict: 'wording', baseHash: 'e4a54b11080c', textHash: 'fe4c7fe50968' },
    { id: 'guojia_jie_tiandu', base: 'guojia_tiandu', verdict: 'wording', baseHash: 'ce131bd89508', textHash: '5f9ccc6607b6' },
    { id: 'guojia_jie_yiji', base: 'guojia_yiji', verdict: 'rewrite', baseHash: 'a41c55b33281', textHash: 'c9fcbe6c99e1' },
    { id: 'guyong_jie_bingyi', base: 'guyong_bingyi', verdict: 'rewrite', baseHash: '75d03621107d', textHash: 'ce142310920e' },
    { id: 'guyong_jie_shenxing', base: 'guyong_shenxing', verdict: 'wording', baseHash: 'e00c77055329', textHash: '8d6ee35222f9' },
    { id: 'huanggai_jie_kurou', base: 'huanggai_kurou', verdict: 'rewrite', baseHash: '1d724c2057fb', textHash: '97034ab704e2' },
    { id: 'huangyueying_jie_jizhi', base: 'huangyueying_jizhi', verdict: 'rewrite', baseHash: '864860561c13', textHash: '84f947c812b7' },
    { id: 'huangyueying_jie_qicai', base: 'huangyueying_qicai', verdict: 'rewrite', baseHash: '1fcb92774677', textHash: 'cec37c46a52f' },
    { id: 'huatuo_jie_qingnang', base: 'huatuo_qingnang', verdict: 'rewrite', baseHash: 'f570630df488', textHash: 'e197923f33df' },
    { id: 'jiangwei_jie_tiaoxin', base: 'jiangwei_tiaoxin', verdict: 'rewrite', baseHash: '0eadd6775626', textHash: 'bbe5cf9215b9' },
    { id: 'jiangwei_jie_zhiji', base: 'jiangwei_zhiji', verdict: 'wording', baseHash: 'c5c66f72dd2b', textHash: '0fbf431b3263' },
    { id: 'jiaxu_jie_luanwu', base: 'jiaxu_luanwu', verdict: 'rewrite', baseHash: 'ce74b95415af', textHash: 'a242a8f93fed' },
    { id: 'jiaxu_jie_wansha', base: 'jiaxu_wansha', verdict: 'rewrite', baseHash: 'af9b9ab63072', textHash: '08e17d4b5cc0' },
    { id: 'jiaxu_jie_weimu', base: 'jiaxu_weimu', verdict: 'rewrite', baseHash: 'a5d1d55f74a0', textHash: '6b2835a9d7fb' },
    { id: 'jushou_jie_jianying', base: 'jushou_jianying', verdict: 'rewrite', baseHash: '9fd8887225c8', textHash: 'd09733ef18e5' },
    { id: 'jushou_jie_shibei', base: 'jushou_shibei', verdict: 'wording', baseHash: '8bcb24691011', textHash: 'd1a660fefafc' },
    { id: 'lidian_jie_wangxi', base: 'lidian_wangxi', verdict: 'wording', baseHash: 'ab3b9c290557', textHash: 'c40395b82fc6' },
    { id: 'lingtong_jie_xuanfeng', base: 'lingtong_xuanfeng', verdict: 'rewrite', baseHash: '9151e5d24ff1', textHash: '8dcb1dd17230' },
    { id: 'litong_jie_tuifeng', base: 'litong_tuifeng', verdict: 'wording', baseHash: 'a986bc678bd4', textHash: 'cbde0968e6c3' },
    { id: 'liubei_jie_rende', base: 'liubei_rende', verdict: 'rewrite', baseHash: '4a916dbace28', textHash: 'afbfca04a531' },
    { id: 'luxun_jie_lianying', base: 'luxun_lianying', verdict: 'rewrite', baseHash: 'b1d13d2c4ce0', textHash: 'c3486c1a101b' },
    { id: 'lvbu_jing_wushuang', base: 'lvbu_wushuang', verdict: 'rewrite', baseHash: '977948a9b671', textHash: '66e8e04c1d34' },
    { id: 'machao_jie_tieqi', base: 'machao_tieqi', verdict: 'rewrite', baseHash: '2e602535e0f5', textHash: 'eed0e38bfd42' },
    { id: 'pangde_jie_jianchu', base: 'pangde_jianchu', verdict: 'wording', baseHash: '19db10429d6f', textHash: 'd8c25c667dd5' },
    { id: 'pangtong_jie_lianhuan', base: 'pangtong_lianhuan', verdict: 'rewrite', baseHash: '9cbcb4146071', textHash: '62eb2ec44bc9' },
    { id: 'simayi_jing_guicai', base: 'simayi_guicai', verdict: 'wording', baseHash: '248e800f3b38', textHash: 'b6af0f68d4fd' },
    { id: 'sunce_jie_hunzi', base: 'sunce_hunzi', verdict: 'rewrite', baseHash: '3ba2e4a79abf', textHash: 'd6baa82e5528' },
    { id: 'sunce_jie_jiang', base: 'sunce_jiang', verdict: 'rewrite', baseHash: '35879f292c4c', textHash: '7699c114860f' },
    { id: 'sunqian_jie_qianya', base: 'sunqian_qianya', verdict: 'rewrite', baseHash: '935d4c0d13ad', textHash: '0c03de5a5787' },
    { id: 'sunqian_jie_shuomeng', base: 'sunqian_shuomeng', verdict: 'rewrite', baseHash: 'eaebb6f0d967', textHash: 'ed2a22432df5' },
    { id: 'sunquan_jing_zhiheng', base: 'sunquan_zhiheng', verdict: 'rewrite', baseHash: 'b7997e7d245d', textHash: '2cf1496f1210' },
    { id: 'sunshangxiang_jie_jieyin', base: 'sunshangxiang_jieyin', verdict: 'rewrite', baseHash: 'fb843b734029', textHash: 'ab2088539a20' },
    { id: 'sunshangxiang_jie_xiaoji', base: 'sunshangxiang_xiaoji', verdict: 'wording', baseHash: '5502b795768f', textHash: '7e4fb8ff060e' },
    { id: 'wangji_jie_jinqu', base: 'wangji_jinqu', verdict: 'rewrite', baseHash: 'adad89f34b7d', textHash: '34b90ac5e6bf' },
    { id: 'wangji_jie_qizhi', base: 'wangji_qizhi', verdict: 'rewrite', baseHash: 'd815aff640ad', textHash: 'd0947f84df39' },
    { id: 'wangyi_jie_miji', base: 'wangyi_miji', verdict: 'wording', baseHash: '311e5d36a605', textHash: '43eed5989d10' },
    { id: 'wangyi_jie_zhenlie', base: 'wangyi_zhenlie', verdict: 'wording', baseHash: '8f9aa869e659', textHash: '73e4faa9f1cc' },
    { id: 'wolong_jie_huoji', base: 'wolong_huoji', verdict: 'wording', baseHash: '00c057abe00f', textHash: '3d725a24385b' },
    { id: 'xiahoudun_jing_ganglie', base: 'xiahoudun_ganglie', verdict: 'rewrite', baseHash: '76adbc099790', textHash: '253903fb90c6' },
    { id: 'xiahouyuan_jie_shensu', base: 'xiahouyuan_shensu', verdict: 'wording', baseHash: 'b561420aea57', textHash: 'fae579ed6b5e' },
    { id: 'xiaoqiao_jie_hongyan', base: 'xiaoqiao_hongyan', verdict: 'rewrite', baseHash: '31bb619be677', textHash: '566ed6611577' },
    { id: 'xiaoqiao_jie_tianxiang', base: 'xiaoqiao_tianxiang', verdict: 'rewrite', baseHash: '6fdec9ed7e1d', textHash: '94bdcda7746c' },
    { id: 'xuhuang_jie_duanliang', base: 'xuhuang_duanliang', verdict: 'wording', baseHash: '7546102fa7c7', textHash: 'f731b73074a4' },
    { id: 'xunyou_jie_zhiyu', base: 'xunyou_zhiyu', verdict: 'rewrite', baseHash: 'fe8dbffc4c13', textHash: 'f4fa63b24354' },
    { id: 'xushao_jie_pingjian', base: 'xushao_pingjian', verdict: 'rewrite', baseHash: '1abf00e7127d', textHash: '29626e24f6a1' },
    { id: 'yanyan_jie_juzhan', base: 'yanyan_juzhan', verdict: 'wording', baseHash: '684e46f51811', textHash: '181e91b1437e' },
    { id: 'yuejin_jie_xiaoguo', base: 'yuejin_xiaoguo', verdict: 'rewrite', baseHash: '87fb28856b00', textHash: 'dbce9d40cdb6' },
    { id: 'yufan_jie_zhiyan', base: 'yufan_zhiyan', verdict: 'rewrite', baseHash: '27def5e9e25b', textHash: 'c72e2ad2fcfc' },
    { id: 'yufan_jie_zongxuan', base: 'yufan_zongxuan', verdict: 'wording', baseHash: 'b58dc742c1f3', textHash: 'd91c6273041c' },
    { id: 'zhangfei_jie_paoxiao', base: 'zhangfei_paoxiao', verdict: 'rewrite', baseHash: '0c14dd05fe8f', textHash: '9102b35790ef' },
    { id: 'zhangjiao_jie_guidao', base: 'zhangjiao_guidao', verdict: 'rewrite', baseHash: 'ae99978d41fe', textHash: 'd5e85a68df96' },
    { id: 'zhangjiao_jie_leiji', base: 'zhangjiao_leiji', verdict: 'rewrite', baseHash: 'edb789994936', textHash: '9d63b576ffd1' },
    { id: 'zhangliao_jie_tuxi', base: 'zhangliao_tuxi', verdict: 'rewrite', baseHash: 'ee1bd720e158', textHash: 'c62846c4222e' },
    { id: 'zhenji_jie_luoshen', base: 'zhenji_luoshen', verdict: 'rewrite', baseHash: 'e22a8c8e9f9d', textHash: 'f9c2ce37f3cd' },
    { id: 'zhoucang_jie_zhongyong', base: 'zhoucang_zhongyong', verdict: 'rewrite', baseHash: '185f9f227318', textHash: 'e4a8f7e245e7' },
    { id: 'zhouyu_jie_fanjian', base: 'zhouyu_fanjian', verdict: 'rewrite', baseHash: 'bffd2b231b62', textHash: 'fb9293fb974d' },
    { id: 'zhouyu_jie_yingzi', base: 'zhouyu_yingzi', verdict: 'rewrite', baseHash: '5a33181a9c9e', textHash: 'fd6b2f6b0207' },
    { id: 'zhugejin_jie_hongyuan', base: 'zhugejin_hongyuan', verdict: 'rewrite', baseHash: 'f4037f8fddd1', textHash: '30ad15a87cc8' },
    { id: 'zhugejin_jie_huanshi', base: 'zhugejin_huanshi', verdict: 'wording', baseHash: '376c33e885ac', textHash: '9a8375c55d14' },
    { id: 'zhugejin_jie_mingzhe', base: 'zhugejin_mingzhe', verdict: 'rewrite', baseHash: '97c0374a2a52', textHash: '14c1ba5502e8' },
    { id: 'zhugeke_jie_aocai', base: 'zhugeke_aocai', verdict: 'wording', baseHash: '230795d69dfb', textHash: '9c370a052465' },
    { id: 'zhugeliang_jie_guanxing', base: 'zhugeliang_guanxing', verdict: 'rewrite', baseHash: '0760745f1d67', textHash: 'a633cd75897f' },
]
