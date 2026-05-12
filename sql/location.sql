/*
  空间与地理模块：由「地理位置信息」解析得到的落库结果（中心点、行政区边界 GeoJSON 等）。
  建议在库 immigrant_analyze 执行。
  后端在响应 GET /api/locations 时会比对个案源表（如 han_immigrant_island.geographic_location）
  与 location 是否一致，不一致则自动全量同步（等同 npm run sync:location）。
  同步会调高德行政区 API 拉取县/区/市边界，需 .env 中配置 VITE_ISLANDLOCATION 或 AMAP_KEY。
*/

SET NAMES utf8mb4;

DROP TABLE IF EXISTS `location`;
CREATE TABLE `location` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `island_case` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '个案名称（汉族移民岛典型案例）',
  `migration_type` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '移民类型',
  `location_text` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '原始地理位置描述',
  `province` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '省级行政区：省/自治区/直辖市（含特别行政区之省级口径）',
  `prefecture_city` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '省级（省/直辖市）下一级：自治州/地区/盟/地级市/州/市辖区(区)/自治县等；不含普通县、乡镇、村；列名沿用历史字段名',
  `center_lng` decimal(10, 6) NULL DEFAULT NULL COMMENT '中心经度 WGS84',
  `center_lat` decimal(10, 6) NULL DEFAULT NULL COMMENT '中心纬度 WGS84',
  `uncertainty_km` decimal(8, 2) NOT NULL DEFAULT 80.00 COMMENT '无行政区边界时的兜底圆半径（公里）',
  `bbox_west` decimal(10, 6) NULL DEFAULT NULL COMMENT '（保留）省级包络西界',
  `bbox_south` decimal(10, 6) NULL DEFAULT NULL COMMENT '（保留）省级包络南界',
  `bbox_east` decimal(10, 6) NULL DEFAULT NULL COMMENT '（保留）省级包络东界',
  `bbox_north` decimal(10, 6) NULL DEFAULT NULL COMMENT '（保留）省级包络北界',
  `extent_summary` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '东南西北等方位表述摘要',
  `parse_method` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT 'city_match|province_bbox|municipality|unknown',
  `admin_shadow_name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '地图阴影对应行政区名称（高德）',
  `admin_shadow_level` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '高德 level：country|province|city|district|street（街道无边界）',
  `boundary_geojson` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '行政区边界 GeoJSON Feature（GCJ-02，与高德底图一致）',
  `sort_order` int unsigned NOT NULL DEFAULT 0 COMMENT '展示顺序',
  `create_time` datetime(0) NULL DEFAULT CURRENT_TIMESTAMP(0) COMMENT '创建时间',
  `update_time` datetime(0) NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0) COMMENT '更新时间',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uk_island_case` (`island_case`) USING BTREE,
  KEY `idx_province` (`province`) USING BTREE,
  KEY `idx_migration_type` (`migration_type`) USING BTREE
) ENGINE = InnoDB CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '移民岛地理位置解析（地图可视化）' ROW_FORMAT = Dynamic;
