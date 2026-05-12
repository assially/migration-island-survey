SET NAMES utf8mb4;

-- 数据分析模块用户：注册后待超级管理员审核，审核通过后方可按角色登录
DROP TABLE IF EXISTS `analytics_user`;
CREATE TABLE `analytics_user` (
  `id` int NOT NULL AUTO_INCREMENT,
  `username` varchar(64) NOT NULL COMMENT '登录账号',
  `password` varchar(255) NOT NULL COMMENT '登录密码（明文，仅适用于内网/演示）',
  `role` varchar(32) NOT NULL COMMENT 'researcher|data_admin|super_admin',
  `organization_unit` varchar(32) NOT NULL COMMENT 'institute|data_center|super_center',
  `phone` varchar(32) NOT NULL DEFAULT '' COMMENT '联系电话',
  `approval_status` varchar(16) NOT NULL DEFAULT 'pending' COMMENT 'pending|approved|rejected',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_username` (`username`),
  KEY `idx_approval` (`approval_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='数据分析模块用户表';

-- 初始超级管理员（密码 123456，生产环境请立即修改）
INSERT INTO `analytics_user`
  (`username`, `password`, `role`, `organization_unit`, `phone`, `approval_status`)
VALUES
  (
    'superadmin',
    '123456',
    'super_admin',
    'super_center',
    '',
    'approved'
  );

-- 若数据库仍为旧版 password_hash（bcrypt）列，可先执行：
-- ALTER TABLE analytics_user CHANGE password_hash password varchar(255) NOT NULL;
-- 然后需将各用户密码改为明文或重新注册/重置。

-- 密码重置申请（忘记密码流程）需额外执行：sql/analytics_password_reset.sql
