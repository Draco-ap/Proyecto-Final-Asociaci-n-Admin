const express = require("express");
const bcrypt = require("bcryptjs");
const { sql, getPool } = require("../database");
const { requireAuth } = require("../auth");

const router = express.Router();

router.post("/login", async (req, res, next) => {
  try {
    const correo = String(req.body.correo || "").trim();
    const password = String(req.body.password || "");
    if (!correo || !password) {
      return res.status(400).json({ error: "Capture correo y contraseña." });
    }

    const pool = await getPool();
    const result = await pool.request()
      .input("correo", sql.VarChar(100), correo)
      .query("SELECT id_usuario, nombre_completo, correo, password_hash, rol, activo FROM dbo.usuarios WHERE correo = @correo;");

    const user = result.recordset[0];
    if (!user || !user.activo || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Correo o contraseña incorrectos." });
    }

    req.session.user = {
      id: user.id_usuario,
      nombre: user.nombre_completo,
      correo: user.correo,
      rol: user.rol,
    };
    res.json(req.session.user);
  } catch (error) {
    next(error);
  }
});

router.post("/logout", requireAuth, (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie("ControlAsociacion.Session");
    res.status(204).end();
  });
});

router.get("/me", requireAuth, (req, res) => {
  res.json(req.session.user);
});

router.post("/account/password", requireAuth, async (req, res, next) => {
  try {
    const actual = String(req.body.passwordActual || "");
    const nueva = String(req.body.passwordNueva || "");
    if (!actual || nueva.length < 10) {
      return res.status(400).json({ error: "La nueva contraseña debe tener al menos 10 caracteres." });
    }

    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, req.session.user.id)
      .query("SELECT password_hash FROM dbo.usuarios WHERE id_usuario = @id AND activo = 1;");

    const hash = result.recordset[0]?.password_hash;
    if (!hash || !(await bcrypt.compare(actual, hash))) {
      return res.status(400).json({ error: "La contraseña actual no es correcta." });
    }

    await pool.request()
      .input("id", sql.Int, req.session.user.id)
      .input("hash", sql.VarChar(255), await bcrypt.hash(nueva, 12))
      .query("UPDATE dbo.usuarios SET password_hash = @hash WHERE id_usuario = @id;");

    res.json({ mensaje: "Contraseña actualizada." });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
