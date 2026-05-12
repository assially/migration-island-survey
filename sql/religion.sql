SET NAMES utf8mb4;



DROP TABLE IF EXISTS `religion`;

CREATE TABLE `religion` (

  `island_case` varchar(128) NOT NULL COMMENT '汉族移民岛典型案例名称',

  `preservation_level` varchar(64) DEFAULT NULL COMMENT '礼制保留程度（祭祀、宗族信仰、庙会等语境下的归纳）',

  `central_surrounding_diff` text COMMENT '与中原、周边礼俗异同',

  `ceremony_stages_json` json DEFAULT NULL COMMENT '仪式环节：[{"category":"祭祖","steps":["清明祭扫","中元"]}, ...]',

  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',

  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',

  PRIMARY KEY (`island_case`),

  KEY `idx_religion_preservation` (`preservation_level`)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='宗教信仰结构化归纳（主表 religious_belief 为原文）';

