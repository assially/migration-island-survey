/*
  历史脉络模块：由 han_immigrant_island 的 historical_context 解析时段与叙事，
  geographic_location 作为个案定居地锚点写入 geographic_location 列（与源字段对齐语义）。
  建议在库 immigrant_analyze 执行后运行：npm run sync:time
*/

SET NAMES utf8mb4;

DROP TABLE IF EXISTS `time`;
CREATE TABLE `time` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `island_case` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '个案名称（汉族移民岛典型案例）',
  `immigration_type` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '移民类型',
  `sort_order` int NOT NULL DEFAULT 0 COMMENT '时段排序（从小到大）',
  `start_year` int NULL DEFAULT NULL COMMENT '起始公元年',
  `end_year` int NULL DEFAULT NULL COMMENT '结束公元年（open_end=1 时可空）',
  `open_end` tinyint(1) NOT NULL DEFAULT 0 COMMENT '1 表示延续至今',
  `dynasty_label` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '宋/元/明/清/近代/民国等',
  `geographic_location` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '该时段对应地理描述（定居锚点+叙事地名综合）',
  `stage_description` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '该时段叙事摘录',
  `plot_lat` decimal(10, 6) NULL DEFAULT NULL COMMENT '地图示意点纬度 WGS84',
  `plot_lng` decimal(10, 6) NULL DEFAULT NULL COMMENT '地图示意点经度 WGS84',
  `plot_boundaries_json` mediumtext NULL DEFAULT NULL COMMENT 'JSON：{ pathBoundaries: 与 path 同序的 Feature|null[], placeShadows: 地点关键词补全面 Feature[] }；旧版可为纯数组（仅 pathBoundaries）',
  `created_at` datetime(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_time_island` (`island_case`) USING BTREE,
  KEY `idx_time_sort` (`island_case`, `sort_order`) USING BTREE
) ENGINE = InnoDB CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '历史脉络时段表（由个案源表派生）' ROW_FORMAT = Dynamic;
