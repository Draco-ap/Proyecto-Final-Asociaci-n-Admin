const sql = require("mssql");

const config = {
  server: process.env.DB_SERVER || "localhost",
  database: process.env.DB_NAME || "ControlAsociacion",
  options: {
    encrypt: true,
    trustServerCertificate: true,
  },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

if (process.env.DB_USER) {
  config.user = process.env.DB_USER;
  config.password = process.env.DB_PASSWORD || "";
}

const pool = new sql.ConnectionPool(config);
let connectedPool = null;

async function getPool() {
  if (!connectedPool) connectedPool = await pool.connect();
  return connectedPool;
}

module.exports = { sql, getPool };
