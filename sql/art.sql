SET NAMES utf8mb4;

DROP TABLE IF EXISTS `art`;
CREATE TABLE `art` (
  `island_case` varchar(128) NOT NULL COMMENT '汉族移民岛典型案例名称',
  `ich_items_json` json DEFAULT NULL COMMENT '非遗条目：[{"name":"地戏","level":"国家级"},...]',
  `art_forms_json` json DEFAULT NULL COMMENT '艺术形式：[{"name":"地戏","category":"戏曲"},...]',
  `migration_origin_tags_json` json DEFAULT NULL COMMENT '移民来源地相关标签（地域/民系），用于与艺术形式关联分析',
  `case_highlights` text COMMENT '个案艺术文化特色提炼',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`island_case`),
  KEY `idx_art_updated` (`updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='艺术文化结构化归纳（主表 art_culture 为原文）';
