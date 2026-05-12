SET NAMES utf8mb4;

DROP TABLE IF EXISTS `ritual`;
CREATE TABLE `ritual` (
  `island_case` varchar(128) NOT NULL COMMENT '汉族移民岛典型案例名称',
  `preservation_level` varchar(64) DEFAULT NULL COMMENT '礼制保留程度（如：高/中/低或短语归纳）',
  `central_surrounding_diff` text COMMENT '与中原、周边礼俗异同',
  `ceremony_stages_json` json DEFAULT NULL COMMENT '仪式环节：[{"category":"婚礼","steps":["议婚","说亲",...]}, ...]',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`island_case`),
  KEY `idx_ritual_preservation` (`preservation_level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='人生仪礼结构化归纳（主表 life_ritual 为原文）';
