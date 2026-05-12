import mysql from 'mysql2/promise'

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD ?? '',
  database: process.env.MYSQL_DATABASE || 'immigrant_analyze',
})

const [r] = await pool.query(
  "DELETE FROM ana_migrant_island_case WHERE case_code = 'DEMO'",
)
console.log('Deleted DEMO rows:', r.affectedRows)
await pool.end()
