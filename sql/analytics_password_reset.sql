SET NAMES utf8mb4;

-- 密码重置申请：用户通过「忘记密码」提交，由超级管理员审批并设置新密码
CREATE TABLE IF NOT EXISTS `analytics_password_reset_request` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL COMMENT 'analytics_user.id',
  `status` varchar(16) NOT NULL DEFAULT 'pending' COMMENT 'pending|approved|rejected',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resolved_at` datetime NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_status` (`user_id`, `status`),
  CONSTRAINT `fk_pwd_reset_user` FOREIGN KEY (`user_id`) REFERENCES `analytics_user` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='密码重置申请';
