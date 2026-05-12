import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production'
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '7d'

export const ROLES = {
  researcher: 'researcher',
  data_admin: 'data_admin',
  super_admin: 'super_admin',
}

export const ORG_UNITS = {
  institute: 'institute',
  data_center: 'data_center',
  super_center: 'super_center',
}

const ORG_TO_ROLE = {
  [ORG_UNITS.institute]: ROLES.researcher,
  [ORG_UNITS.data_center]: ROLES.data_admin,
  [ORG_UNITS.super_center]: ROLES.super_admin,
}

const ROLE_LABELS = {
  [ROLES.researcher]: '研究人员',
  [ROLES.data_admin]: '数据管理员',
  [ROLES.super_admin]: '超级管理员',
}

function passwordOk(password) {
  if (typeof password !== 'string' || password.length < 4) return false
  return password.length <= 128
}

const DB_NAME = process.env.MYSQL_DATABASE || 'immigrant_analyze'

/**
 * 将常见 MySQL 错误转为可读响应，避免前端只看到笼统的「登录失败」
 * @returns {boolean} 是否已写入响应
 */
function mysqlAuthErrorResponse(res, e) {
  const code = e && e.code
  if (code === 'ER_NO_SUCH_TABLE') {
    res.status(503).json({
      error: `数据库「${DB_NAME}」缺少表 analytics_user，请执行 sql/analytics_auth_users.sql`,
    })
    return true
  }
  if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
    res.status(503).json({
      error:
        '无法连接 MySQL，请确认服务已启动，并检查 MYSQL_HOST、MYSQL_PORT',
    })
    return true
  }
  if (code === 'ER_ACCESS_DENIED_ERROR') {
    res.status(503).json({
      error: 'MySQL 拒绝连接，请检查 MYSQL_USER、MYSQL_PASSWORD',
    })
    return true
  }
  if (code === 'ER_BAD_DB_ERROR') {
    res.status(503).json({
      error: `数据库「${DB_NAME}」不存在，请先创建该库`,
    })
    return true
  }
  if (code === 'ER_BAD_FIELD_ERROR') {
    res.status(503).json({
      error: `analytics_user 表结构与当前后端不一致（缺少列或列名不符）。请在库「${DB_NAME}」执行 sql/analytics_auth_users.sql；若曾为旧版 password_hash，可按该文件末尾注释改为 password 列。`,
    })
    return true
  }
  return false
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES })
}

export function verifyToken(token) {
  if (!token) return null
  try {
    return jwt.verify(token, JWT_SECRET)
  } catch {
    return null
  }
}

export function authMiddleware() {
  return (req, res, next) => {
    const h = req.headers.authorization
    const raw =
      typeof h === 'string' && h.startsWith('Bearer ')
        ? h.slice(7)
        : null
    const decoded = verifyToken(raw)
    if (!decoded || !decoded.sub) {
      res.status(401).json({ error: '未登录或登录已过期' })
      return
    }
    req.user = {
      id: Number(decoded.sub),
      username: decoded.username,
      role: decoded.role,
    }
    next()
  }
}

export function requireRoles(...allowed) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: '未登录' })
      return
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({ error: '无权访问' })
      return
    }
    next()
  }
}

export function mountAuth(app, pool) {
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { username, password, organizationUnit, phone } = req.body ?? {}
      const u =
        typeof username === 'string' ? username.trim() : ''
      const p = typeof password === 'string' ? password : ''
      const org = organizationUnit
      const tel = typeof phone === 'string' ? phone.trim() : ''

      if (!u || u.length < 2 || u.length > 64) {
        res.status(400).json({ error: '用户名长度应为 2～64 个字符' })
        return
      }
      if (!passwordOk(p)) {
        res.status(400).json({ error: '密码长度应为 4～128 个字符' })
        return
      }
      if (!ORG_TO_ROLE[org]) {
        res.status(400).json({ error: '请选择有效的所属单位' })
        return
      }
      if (!tel || tel.length < 5 || tel.length > 32) {
        res.status(400).json({ error: '请填写有效的联系电话（5～32 位）' })
        return
      }

      const role = ORG_TO_ROLE[org]

      await pool.query(
        `INSERT INTO analytics_user
         (username, password, role, organization_unit, phone, approval_status)
         VALUES (?, ?, ?, ?, ?, 'pending')`,
        [u, p, role, org, tel],
      )

      res.json({
        ok: true,
        message:
          '注册成功，您的账号已提交超级管理员审核，审核通过后方可登录。',
      })
    } catch (e) {
      if (e && e.code === 'ER_DUP_ENTRY') {
        res.status(400).json({ error: '用户名已被占用' })
        return
      }
      console.error('[auth/register]', e)
      if (mysqlAuthErrorResponse(res, e)) return
      res.status(500).json({ error: '注册失败，请稍后重试' })
    }
  })

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { username, password } = req.body ?? {}
      const u =
        typeof username === 'string' ? username.trim() : ''
      const p = typeof password === 'string' ? password : ''

      if (!u || !p) {
        res.status(400).json({ error: '请输入账号和密码' })
        return
      }

      const [rows] = await pool.query(
        `SELECT id, username, password, role, approval_status
         FROM analytics_user WHERE username = ? LIMIT 1`,
        [u],
      )
      const row = rows[0]
      if (!row) {
        res.status(401).json({ error: '账号密码错误' })
        return
      }

      const stored =
        row.password === null || row.password === undefined
          ? ''
          : Buffer.isBuffer(row.password)
            ? row.password.toString('utf8')
            : String(row.password)
      if (stored !== p) {
        res.status(401).json({ error: '账号密码错误' })
        return
      }

      const status = String(row.approval_status ?? '').trim().toLowerCase()
      if (status === 'pending') {
        res
          .status(403)
          .json({ error: '账号待超级管理员审核，审核通过后方可登录' })
        return
      }
      if (status === 'rejected') {
        res.status(403).json({ error: '账号未通过审核，请联系超级管理员' })
        return
      }

      let token
      try {
        token = signToken({
          sub: String(row.id),
          username: row.username,
          role: row.role,
        })
      } catch (jwtErr) {
        console.error('[auth/login] jwt.sign', jwtErr)
        res.status(500).json({
          error:
            '签发登录令牌失败，请检查环境变量 JWT_SECRET、JWT_EXPIRES_IN 是否合法',
        })
        return
      }

      res.json({
        token,
        user: {
          id: row.id,
          username: row.username,
          role: row.role,
          roleLabel: ROLE_LABELS[row.role] ?? row.role,
        },
      })
    } catch (e) {
      console.error('[auth/login]', e)
      if (mysqlAuthErrorResponse(res, e)) return
      res.status(500).json({ error: '登录失败，请稍后重试' })
    }
  })

  const requireAuth = authMiddleware()

  app.get('/api/auth/me', requireAuth, async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT id, username, role, organization_unit, phone, approval_status
         FROM analytics_user WHERE id = ? LIMIT 1`,
        [req.user.id],
      )
      const row = rows[0]
      if (!row) {
        res.status(401).json({ error: '用户不存在' })
        return
      }
      res.json({
        user: {
          id: row.id,
          username: row.username,
          role: row.role,
          roleLabel: ROLE_LABELS[row.role] ?? row.role,
          organizationUnit: row.organization_unit,
          phone: row.phone,
          approvalStatus: row.approval_status,
        },
      })
    } catch (e) {
      console.error('[auth/me]', e)
      if (mysqlAuthErrorResponse(res, e)) return
      res.status(500).json({ error: '获取用户信息失败' })
    }
  })

  app.get(
    '/api/auth/pending-users',
    requireAuth,
    requireRoles(ROLES.super_admin),
    async (_req, res) => {
      try {
        const [rows] = await pool.query(
          `SELECT id, username, role, organization_unit, phone, created_at
           FROM analytics_user
           WHERE approval_status = 'pending'
           ORDER BY created_at ASC`,
        )
        res.json({
          users: rows.map((r) => ({
            id: r.id,
            username: r.username,
            role: r.role,
            roleLabel: ROLE_LABELS[r.role] ?? r.role,
            organizationUnit: r.organization_unit,
            phone: r.phone,
            createdAt: r.created_at,
          })),
        })
      } catch (e) {
        console.error('[auth/pending-users]', e)
        res.status(500).json({ error: '加载待审核用户失败' })
      }
    },
  )

  app.post(
    '/api/auth/approve-user',
    requireAuth,
    requireRoles(ROLES.super_admin),
    async (req, res) => {
      try {
        const { userId, approve } = req.body ?? {}
        const id = Number(userId)
        if (!Number.isInteger(id) || id < 1) {
          res.status(400).json({ error: '无效的用户 ID' })
          return
        }
        const status = approve === true ? 'approved' : 'rejected'
        const [result] = await pool.query(
          `UPDATE analytics_user
           SET approval_status = ?
           WHERE id = ? AND approval_status = 'pending'`,
          [status, id],
        )
        if (result.affectedRows === 0) {
          res.status(404).json({ error: '未找到待审核记录或已处理' })
          return
        }
        res.json({
          ok: true,
          message: approve ? '已通过审核' : '已拒绝',
        })
      } catch (e) {
        console.error('[auth/approve-user]', e)
        res.status(500).json({ error: '操作失败' })
      }
    },
  )

  app.post('/api/auth/request-password-reset', async (req, res) => {
    try {
      const { username, phone } = req.body ?? {}
      const u = typeof username === 'string' ? username.trim() : ''
      const tel = typeof phone === 'string' ? phone.trim() : ''
      if (!u || !tel) {
        res.status(400).json({ error: '请填写账号与联系电话' })
        return
      }

      const [rows] = await pool.query(
        `SELECT id, phone, approval_status FROM analytics_user WHERE username = ? LIMIT 1`,
        [u],
      )
      const row = rows[0]
      const genericOk = {
        ok: true,
        message:
          '若账号与联系电话匹配，已记录密码重置申请，请等待超级管理员处理。',
      }
      if (!row) {
        res.json(genericOk)
        return
      }
      if (String(row.phone ?? '').trim() !== tel) {
        res.json(genericOk)
        return
      }

      const st = String(row.approval_status ?? '').trim().toLowerCase()
      if (st !== 'approved') {
        res.status(400).json({
          error: '账号尚未通过审核，无法申请密码重置',
        })
        return
      }

      const [pending] = await pool.query(
        `SELECT id FROM analytics_password_reset_request
         WHERE user_id = ? AND status = 'pending' LIMIT 1`,
        [row.id],
      )
      if (pending.length > 0) {
        res.json({
          ok: true,
          message: '您已提交过申请，请等待超级管理员处理。',
        })
        return
      }

      await pool.query(
        `INSERT INTO analytics_password_reset_request (user_id, status) VALUES (?, 'pending')`,
        [row.id],
      )
      res.json({
        ok: true,
        message: '已提交密码重置申请，请等待超级管理员审核并设置新密码。',
      })
    } catch (e) {
      console.error('[auth/request-password-reset]', e)
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({
          error: `缺少表 analytics_password_reset_request，请在库「${DB_NAME}」执行 sql/analytics_password_reset.sql`,
        })
        return
      }
      if (mysqlAuthErrorResponse(res, e)) return
      res.status(500).json({ error: '提交失败，请稍后重试' })
    }
  })

  app.get(
    '/api/auth/password-reset-requests',
    requireAuth,
    requireRoles(ROLES.super_admin),
    async (_req, res) => {
      try {
        const [rows] = await pool.query(
          `SELECT r.id, r.user_id AS userId, r.created_at AS createdAt,
                  u.username, u.role, u.organization_unit AS organizationUnit, u.phone
           FROM analytics_password_reset_request r
           INNER JOIN analytics_user u ON u.id = r.user_id
           WHERE r.status = 'pending'
           ORDER BY r.created_at ASC`,
        )
        res.json({
          requests: rows.map((r) => ({
            id: r.id,
            userId: r.userId,
            username: r.username,
            role: r.role,
            roleLabel: ROLE_LABELS[r.role] ?? r.role,
            organizationUnit: r.organizationUnit,
            phone: r.phone,
            createdAt: r.createdAt,
          })),
        })
      } catch (e) {
        console.error('[auth/password-reset-requests]', e)
        if (e && e.code === 'ER_NO_SUCH_TABLE') {
          res.status(503).json({
            error: `缺少表 analytics_password_reset_request，请执行 sql/analytics_password_reset.sql`,
          })
          return
        }
        res.status(500).json({ error: '加载密码重置申请失败' })
      }
    },
  )

  app.post(
    '/api/auth/resolve-password-reset-request',
    requireAuth,
    requireRoles(ROLES.super_admin),
    async (req, res) => {
      const conn = await pool.getConnection()
      try {
        const { requestId, approve, newPassword } = req.body ?? {}
        const rid = Number(requestId)
        if (!Number.isInteger(rid) || rid < 1) {
          res.status(400).json({ error: '无效的申请 ID' })
          return
        }
        const [reqRows] = await conn.query(
          `SELECT user_id, status FROM analytics_password_reset_request WHERE id = ? LIMIT 1`,
          [rid],
        )
        const pr = reqRows[0]
        if (!pr || String(pr.status) !== 'pending') {
          res.status(404).json({ error: '未找到待处理的申请' })
          return
        }

        if (approve === true) {
          const p =
            typeof newPassword === 'string' ? newPassword : ''
          if (!passwordOk(p)) {
            res.status(400).json({ error: '新密码长度应为 4～128 个字符' })
            return
          }
          await conn.beginTransaction()
          await conn.query(
            `UPDATE analytics_user SET password = ? WHERE id = ?`,
            [p, pr.user_id],
          )
          await conn.query(
            `UPDATE analytics_password_reset_request
             SET status = 'approved', resolved_at = NOW() WHERE id = ?`,
            [rid],
          )
          await conn.commit()
          res.json({ ok: true, message: '已设置新密码' })
        } else {
          await conn.query(
            `UPDATE analytics_password_reset_request
             SET status = 'rejected', resolved_at = NOW() WHERE id = ?`,
            [rid],
          )
          res.json({ ok: true, message: '已拒绝该申请' })
        }
      } catch (e) {
        try {
          await conn.rollback()
        } catch {
          /* ignore */
        }
        console.error('[auth/resolve-password-reset-request]', e)
        if (e && e.code === 'ER_NO_SUCH_TABLE') {
          res.status(503).json({
            error: '缺少表 analytics_password_reset_request，请执行 sql/analytics_password_reset.sql',
          })
          return
        }
        res.status(500).json({ error: '操作失败' })
      } finally {
        conn.release()
      }
    },
  )

  app.get(
    '/api/auth/all-users',
    requireAuth,
    requireRoles(ROLES.super_admin),
    async (_req, res) => {
      try {
        const [rows] = await pool.query(
          `SELECT id, username, role, organization_unit AS organizationUnit, phone,
                  approval_status AS approvalStatus, created_at AS createdAt
           FROM analytics_user
           ORDER BY id ASC`,
        )
        res.json({
          users: rows.map((r) => ({
            id: r.id,
            username: r.username,
            role: r.role,
            roleLabel: ROLE_LABELS[r.role] ?? r.role,
            organizationUnit: r.organizationUnit,
            phone: r.phone,
            approvalStatus: r.approvalStatus,
            createdAt: r.createdAt,
          })),
        })
      } catch (e) {
        console.error('[auth/all-users]', e)
        if (mysqlAuthErrorResponse(res, e)) return
        res.status(500).json({ error: '加载用户列表失败' })
      }
    },
  )

  app.post(
    '/api/auth/admin-reset-password',
    requireAuth,
    requireRoles(ROLES.super_admin),
    async (req, res) => {
      try {
        const { userId, newPassword } = req.body ?? {}
        const id = Number(userId)
        const p = typeof newPassword === 'string' ? newPassword : ''
        if (!Number.isInteger(id) || id < 1) {
          res.status(400).json({ error: '无效的用户 ID' })
          return
        }
        if (!passwordOk(p)) {
          res.status(400).json({ error: '新密码长度应为 4～128 个字符' })
          return
        }
        const [result] = await pool.query(
          `UPDATE analytics_user SET password = ? WHERE id = ?`,
          [p, id],
        )
        if (result.affectedRows === 0) {
          res.status(404).json({ error: '用户不存在' })
          return
        }
        await pool.query(
          `UPDATE analytics_password_reset_request
           SET status = 'rejected', resolved_at = NOW()
           WHERE user_id = ? AND status = 'pending'`,
          [id],
        ).catch(() => {
          /* 表不存在时忽略 */
        })
        res.json({ ok: true, message: '密码已更新' })
      } catch (e) {
        console.error('[auth/admin-reset-password]', e)
        if (mysqlAuthErrorResponse(res, e)) return
        res.status(500).json({ error: '重置失败' })
      }
    },
  )
}
