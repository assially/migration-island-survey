/*
  建筑子模块（维度 + 附件）：
  - building：个案名 + 维度类型 为联合主键；value 为从建筑原文识别出的关键词（可多值，顿号/逗号等分隔）。
  - building_attachment：个案上传 / 外链（原 building 表中带 url 的行）。
*/

SET NAMES utf8mb4;

DROP TABLE IF EXISTS `building_attachment`;
DROP TABLE IF EXISTS `building`;

CREATE TABLE `building` (
  `island_case` varchar(128) NOT NULL COMMENT '个案名字',
  `type` enum(
    '文化标签',
    '形制',
    '材料',
    '结构',
    '防御设计',
    '文化符号'
  ) NOT NULL COMMENT '维度类型（与建筑原文识别关键词对应）',
  `value` text COMMENT '该维度下从原文识别出的关键词（多个可用顿号、逗号、分号等分隔）',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`island_case`, `type`),
  KEY `idx_building_island_case` (`island_case`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='建筑维度（个案×类型×关键词）';

CREATE TABLE `building_attachment` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT '主键',
  `island_case` varchar(128) NOT NULL COMMENT '个案（汉族移民岛典型案例）',
  `type` varchar(20) NOT NULL DEFAULT 'link' COMMENT 'link=外链；file=上传附件',
  `title` varchar(255) DEFAULT NULL COMMENT '标题或说明',
  `url` varchar(500) NOT NULL COMMENT '附件路径或外链',
  `resource_id` int DEFAULT NULL COMMENT '关联 resources.id，可选',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_building_attachment_island_case` (`island_case`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='建筑个案附件与外链';
