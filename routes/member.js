const express = require("express");
const { sql, getPool } = require("../database");
const { requireRole } = require("../auth");

const router = express.Router();
router.use(requireRole("MIEMBRO"));

router.get("/account", async (req, res, next) => {
  try {
    const pool = await getPool();
    const id = req.session.user.id;

    const charges = await pool.request()
      .input("id", sql.Int, id)
      .query(`
        SELECT c.id_cargo, c.tipo_cargo, c.concepto, c.periodo_mes, c.periodo_anio,
               c.monto_total, c.monto_pagado, c.saldo_pendiente, c.estatus, c.fecha_emision
        FROM dbo.cargos c
        WHERE c.id_usuario = @id
        ORDER BY c.fecha_emision DESC, c.id_cargo DESC;
      `);

    const payments = await pool.request()
      .input("id", sql.Int, id)
      .query(`
        SELECT p.fecha_pago, p.monto_total_recibido, p.metodo_pago, p.referencia,
               c.concepto, d.monto_abonado
        FROM dbo.pagos p
        JOIN dbo.detalle_pagos d ON d.id_pago = p.id_pago
        JOIN dbo.cargos c ON c.id_cargo = d.id_cargo
        WHERE p.id_usuario = @id
        ORDER BY p.fecha_pago DESC, p.id_pago DESC;
      `);

    res.json({
      cargos: charges.recordset.map(row => ({
        id: row.id_cargo,
        tipo: row.tipo_cargo,
        concepto: row.concepto,
        mes: row.periodo_mes ?? null,
        anio: row.periodo_anio ?? null,
        total: Number(row.monto_total),
        pagado: Number(row.monto_pagado),
        saldo: Number(row.saldo_pendiente),
        estatus: row.estatus,
        fecha: row.fecha_emision instanceof Date
          ? row.fecha_emision.toISOString().slice(0, 10)
          : String(row.fecha_emision).slice(0, 10),
      })),
      pagos: payments.recordset.map(row => ({
        fecha: formatDateTime(row.fecha_pago),
        totalRecibo: Number(row.monto_total_recibido),
        metodo: row.metodo_pago,
        referencia: row.referencia || "",
        concepto: row.concepto,
        abonado: Number(row.monto_abonado),
      })),
    });
  } catch (error) {
    next(error);
  }
});

function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  const pad = number => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

module.exports = router;
