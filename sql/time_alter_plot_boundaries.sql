-- 历史脉络：为各时段叙事地点拉取行政区多边形后写入（npm run sync:time，需配置高德 Key）
SET NAMES utf8mb4;

ALTER TABLE `time`
  ADD COLUMN `plot_boundaries_json` mediumtext NULL DEFAULT NULL COMMENT 'JSON：pathBoundaries（与 path 同序）+ placeShadows（地点关键词行政区面）；旧版可为纯数组' AFTER `plot_lng`;
