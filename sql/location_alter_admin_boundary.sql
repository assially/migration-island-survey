-- 已有 location 表时追加行政区阴影字段（执行一次即可）
SET NAMES utf8mb4;

ALTER TABLE `location`
  ADD COLUMN `admin_shadow_name` varchar(128) NULL DEFAULT NULL COMMENT '地图阴影对应行政区名称（高德）' AFTER `parse_method`,
  ADD COLUMN `admin_shadow_level` varchar(32) NULL DEFAULT NULL COMMENT 'district|city|province|country' AFTER `admin_shadow_name`,
  ADD COLUMN `boundary_geojson` mediumtext NULL DEFAULT NULL COMMENT '行政区边界 GeoJSON Feature（GCJ-02）' AFTER `admin_shadow_level`;
