# 上游 AI 数值表抽取报告

> 生成命令：`node client/scripts/audit/upstream-ai-tables.mjs`
> 上游目录：`C:/softwares/games/QSanguosha2026-11/lua/ai`
> 口径：只抽取纯数值赋值（ai_use_priority / ai_use_value / ai_keep_value / ai_equip_value / weapon_range）；同一键出现不同值时视为冲突，不进入生成数据。

## 总览

- 抽取键：1865，映射到本项目牌名：37 张牌，冲突：5，未映射键：1748

## 已映射（按表）

### ai_use_priority（33）

| 本项目 | 上游 | 值 |
| --- | --- | ---: |
| `arrows` | ArcheryAttack | 3.5 |
| `attack` | Slash | 2.6 |
| `barbarians` | SavageAssault | 3.5 |
| `borrow_sword` | Collateral | 2.75 |
| `crossbow` | Crossbow | 2.63 |
| `dismantle` | Dismantlement | 9.4 |
| `double_swords` | DoubleSword | 2.665 |
| `draw_two` | ExNihilo | 9.3 |
| `duel` | Duel | 2.9 |
| `eight_trigrams` | EightDiagram | 0.8 |
| `fangtian_halberd` | Halberd | 2.685 |
| `fire_attack` | FireAttack | 3.4 |
| `fire_slash` | FireSlash | 2.5 |
| `green_dragon` | Blade | 2.675 |
| `guding_blade` | GudingBlade | 2.67 |
| `ice_sword` | IceSword | 2.65 |
| `iron_chain` | IronChain | 9.1 |
| `kylin_bow` | KylinBow | 2.68 |
| `lightning` | Lightning | 0 |
| `minus_horse` | OffensiveHorse | 2.69 |
| `nioh_shield` | RenwangShield | 0.85 |
| `overindulgence` | Indulgence | 0.5 |
| `peach` | Peach | 0.9 |
| `plus_horse` | DefensiveHorse | 2.75 |
| `qinggang_sword` | QinggangSword | 2.645 |
| `silver_lion` | SilverLion | 1 |
| `steal` | Snatch | 9.3 |
| `stone_axe` | Axe | 2.688 |
| `supply_shortage` | SupplyShortage | 0.5 |
| `thunder_slash` | ThunderSlash | 2.5 |
| `vine` | Vine | 0.95 |
| `wine` | Analeptic | 3 |
| `zhuque_fan` | Fan | 2.655 |

### ai_use_value（36）

| 本项目 | 上游 | 值 |
| --- | --- | ---: |
| `arrows` | ArcheryAttack | 3.8 |
| `attack` | Slash | 4.5 |
| `barbarians` | SavageAssault | 3.9 |
| `borrow_sword` | Collateral | 5.8 |
| `crossbow` | Crossbow | 6 |
| `dismantle` | Dismantlement | 5.6 |
| `dodge` | Jink | 8.9 |
| `double_swords` | DoubleSword | 5.2 |
| `draw_two` | ExNihilo | 9 |
| `duel` | Duel | 3.7 |
| `eight_trigrams` | EightDiagram | 5 |
| `fangtian_halberd` | Halberd | 5 |
| `fire_slash` | FireSlash | 4.6 |
| `green_dragon` | Blade | 5.2 |
| `guding_blade` | GudingBlade | 4.8 |
| `harvest` | GodSalvation | 4 |
| `ice_sword` | IceSword | 5 |
| `iron_chain` | IronChain | 5.4 |
| `kylin_bow` | KylinBow | 4.5 |
| `lightning` | Lightning | 1 |
| `minus_horse` | OffensiveHorse | 4 |
| `negate` | Nullification | 8 |
| `nioh_shield` | RenwangShield | 5 |
| `overindulgence` | Indulgence | 8 |
| `peach` | Peach | 6 |
| `plus_horse` | DefensiveHorse | 4 |
| `qinggang_sword` | QinggangSword | 5.5 |
| `silver_lion` | SilverLion | 3.5 |
| `steal` | Snatch | 9 |
| `stone_axe` | Axe | 5 |
| `supply_shortage` | SupplyShortage | 7 |
| `thunder_slash` | ThunderSlash | 4.55 |
| `vine` | Vine | 4 |
| `wine` | Analeptic | 5.98 |
| `zhangba_spear` | Spear | 5 |
| `zhuque_fan` | Fan | 5 |

### ai_keep_value（34）

| 本项目 | 上游 | 值 |
| --- | --- | ---: |
| `arrows` | ArcheryAttack | 3.38 |
| `attack` | Slash | 3.6 |
| `barbarians` | SavageAssault | 3.36 |
| `borrow_sword` | Collateral | 3.4 |
| `crossbow` | Crossbow | 5 |
| `dismantle` | Dismantlement | 3.44 |
| `dodge` | Jink | 5.2 |
| `double_swords` | DoubleSword | 4.2 |
| `draw_two` | ExNihilo | 3.9 |
| `duel` | Duel | 3.42 |
| `eight_trigrams` | EightDiagram | 4.5 |
| `fangtian_halberd` | Halberd | 4 |
| `fire_slash` | FireSlash | 3.63 |
| `green_dragon` | Blade | 4.2 |
| `guding_blade` | GudingBlade | 3.8 |
| `ice_sword` | IceSword | 4 |
| `iron_chain` | IronChain | 3.34 |
| `kylin_bow` | KylinBow | 3.5 |
| `minus_horse` | OffensiveHorse | 3.5 |
| `negate` | Nullification | 3.8 |
| `nioh_shield` | RenwangShield | 4.5 |
| `overindulgence` | Indulgence | 3.5 |
| `peach` | Peach | 7 |
| `plus_horse` | DefensiveHorse | 3.5 |
| `qinggang_sword` | QinggangSword | 4.5 |
| `silver_lion` | SilverLion | 3 |
| `steal` | Snatch | 3.46 |
| `stone_axe` | Axe | 4 |
| `supply_shortage` | SupplyShortage | 3.48 |
| `thunder_slash` | ThunderSlash | 3.66 |
| `vine` | Vine | 3 |
| `wine` | Analeptic | 4.1 |
| `zhangba_spear` | Spear | 4 |
| `zhuque_fan` | Fan | 4 |

### ai_equip_value（0）

（无）

### weapon_range（9）

| 本项目 | 上游 | 值 |
| --- | --- | ---: |
| `crossbow` | Crossbow | 1 |
| `double_swords` | DoubleSword | 2 |
| `fangtian_halberd` | Halberd | 4 |
| `green_dragon` | Blade | 3 |
| `guding_blade` | GudingBlade | 2 |
| `ice_sword` | IceSword | 2 |
| `kylin_bow` | KylinBow | 5 |
| `qinggang_sword` | QinggangSword | 2 |
| `stone_axe` | Axe | 3 |

## 冲突键

- `ai_use_value:FireAttack` → `fire_attack`：4.8 / 3.5（maneuvering-ai.lua, standard_cards-ai.lua）
- `ai_keep_value:FireAttack` → `fire_attack`：3.3 / 2.5（maneuvering-ai.lua, standard_cards-ai.lua）
- `ai_use_priority:GodSalvation` → `harvest`：4.1 / 1.2（standard_cards-ai.lua）
- `ai_keep_value:GodSalvation` → `harvest`：3.32 / 3（standard_cards-ai.lua）
- `ai_keep_value:Lightning` → `lightning`：1.5 / -1（standard_cards-ai.lua）

## 未映射但可能是本项目的牌（人工确认候选）

- `ai_use_priority:FanjianCard` = 0.2（standard-ai.lua）
- `ai_keep_value:Armor` = 2.06（standard_cards-ai.lua）
- `ai_keep_value:Horse` = 2.04（standard_cards-ai.lua）

其余未映射键 1745 个（多为技能/衍生牌，暂不处理）。
