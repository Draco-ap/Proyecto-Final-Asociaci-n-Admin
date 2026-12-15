const express = require("express");
const bcrypt = require("bcryptjs");
const { sql, getPool } = require("../database");
const { requireRole } = require("../auth");

const router = express.Router();
router.use(requireRole("ADMIN"));

router.get("/dashboard", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        (SELECT COALESCE(SUM(monto_total_recibido), 0) FROM dbo.pagos) AS ingresos,
        (SELECT COALESCE(SUM(monto), 0) FROM dbo.egresos) AS egresos,
        (SELECT COUNT(*) FROM dbo.usuarios WHERE rol = 'MIEMBRO' AND activo = 1) AS miembros,
        (SELECT COALESCE(SUM(saldo_pendiente), 0) FROM dbo.cargos WHERE estatus <> 'LIQUIDADO') AS adeudo;
    `);
    const row = result.recordset[0];
    res.json({
      ingresos: Number(row.ingresos),
      egresos: Number(row.egresos),
      saldo: Number(row.ingresos) - Number(row.egresos),
      miembrosActivos: row.miembros,
      adeudoPendiente: Number(row.adeudo),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/members", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT id_usuario, numero_socio, nombre_completo, correo, cuota_mensual_base, activo
      FROM dbo.usuarios
      WHERE rol = 'MIEMBRO'
      ORDER BY
        CASE
          WHEN TRY_CONVERT(BIGINT, numero_socio) IS NOT NULL THEN 0
          WHEN TRY_CONVERT(BIGINT, RIGHT(
            numero_socio,
            PATINDEX('%[^0-9]%', REVERSE(numero_socio) + 'X') - 1
          )) IS NOT NULL THEN 0
          ELSE 1
        END,
        COALESCE(
          TRY_CONVERT(BIGINT, numero_socio),
          TRY_CONVERT(BIGINT, RIGHT(
            numero_socio,
            PATINDEX('%[^0-9]%', REVERSE(numero_socio) + 'X') - 1
          ))
        ),
        numero_socio,
        nombre_completo;
    `);
    res.json(result.recordset.map(row => ({
      id: row.id_usuario,
      numeroSocio: row.numero_socio || "",
      nombre: row.nombre_completo,
      correo: row.correo,
      cuotaMensual: Number(row.cuota_mensual_base),
      activo: Boolean(row.activo),
    })));
  } catch (error) {
    next(error);
  }
});

router.post("/members", async (req, res, next) => {
  try {
    const { numeroSocio, nombre, correo, password, cuotaMensual } = req.body;
    if (!numeroSocio || !nombre || !correo || !password || password.length < 10 || Number(cuotaMensual) < 0) {
      return res.status(400).json({ error: "Verifique los datos. La contraseña debe tener al menos 10 caracteres." });
    }

    const pool = await getPool();
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.request()
      .input("numero", sql.VarChar(20), String(numeroSocio).trim())
      .input("nombre", sql.VarChar(120), String(nombre).trim())
      .input("correo", sql.VarChar(100), String(correo).trim())
      .input("hash", sql.VarChar(255), hash)
      .input("cuota", sql.Decimal(10, 2), Number(cuotaMensual))
      .query(`
        INSERT INTO dbo.usuarios
          (numero_socio, nombre_completo, correo, password_hash, rol, cuota_mensual_base)
        OUTPUT INSERTED.id_usuario
        VALUES (@numero, @nombre, @correo, @hash, 'MIEMBRO', @cuota);
      `);
    res.status(201).json({ id: result.recordset[0].id_usuario });
  } catch (error) {
    if (error.number === 2601 || error.number === 2627) {
      return res.status(409).json({ error: "El número de socio o correo ya está registrado." });
    }
    next(error);
  }
});

router.put("/members/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const cuotaMensual = Number(req.body.cuotaMensual);
    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(cuotaMensual) || cuotaMensual < 0) {
      return res.status(400).json({ error: "Datos inválidos." });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .input("cuota", sql.Decimal(10, 2), cuotaMensual)
      .input("activo", sql.Bit, Boolean(req.body.activo))
      .query(`
        UPDATE dbo.usuarios SET cuota_mensual_base = @cuota, activo = @activo
        WHERE id_usuario = @id AND rol = 'MIEMBRO';
      `);
    if (!result.rowsAffected[0]) {
      return res.status(404).json({ error: "No se encontró el miembro." });
    }
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

router.post("/charges/monthly", async (req, res, next) => {
  try {
    const mes = Number(req.body.mes);
    const anio = Number(req.body.anio);
    if (!Number.isInteger(mes) || mes < 1 || mes > 12 ||
        !Number.isInteger(anio) || anio < 2000 || anio > 2100) {
      return res.status(400).json({ error: "El periodo indicado no es válido." });
    }

    const pool = await getPool();
    const result = await pool.request()
      .input("mes", sql.TinyInt, mes)
      .input("anio", sql.SmallInt, anio)
      .query(`
        INSERT INTO dbo.cargos
          (id_usuario, tipo_cargo, concepto, periodo_mes, periodo_anio,
           monto_total, monto_pagado, saldo_pendiente, estatus, fecha_emision)
        SELECT u.id_usuario, 'CUOTA_MENSUAL',
          CONCAT('Cuota ordinaria ', @mes, '/', @anio),
          @mes, @anio, u.cuota_mensual_base, 0, u.cuota_mensual_base,
          'PENDIENTE', CAST(GETDATE() AS date)
        FROM dbo.usuarios u
        WHERE u.rol = 'MIEMBRO' AND u.activo = 1 AND u.cuota_mensual_base > 0
          AND NOT EXISTS (
            SELECT 1 FROM dbo.cargos c
            WHERE c.id_usuario = u.id_usuario AND c.tipo_cargo = 'CUOTA_MENSUAL'
              AND c.periodo_mes = @mes AND c.periodo_anio = @anio
          );
      `);
    res.json({ cargosGenerados: result.rowsAffected[0] || 0 });
  } catch (error) {
    next(error);
  }
});

router.post("/charges/extra", async (req, res, next) => {
  try {
    const concepto = String(req.body.concepto || "").trim();
    const monto = Number(req.body.monto);
    if (!concepto || !Number.isFinite(monto) || monto <= 0) {
      return res.status(400).json({ error: "El concepto y el monto son obligatorios." });
    }
    const todos = req.body.todosLosMiembros === true;
    const idMiembro = req.body.idMiembro == null ? null : Number(req.body.idMiembro);
    if ((!todos && !idMiembro) || (todos && idMiembro)) {
      return res.status(400).json({ error: "Seleccione un miembro o el padrón completo." });
    }

    const pool = await getPool();
    const fecha = req.body.fechaEmision ? new Date(`${req.body.fechaEmision}T00:00:00`) : new Date();
    const result = await pool.request()
      .input("concepto", sql.VarChar(150), concepto)
      .input("monto", sql.Decimal(10, 2), monto)
      .input("fecha", sql.Date, fecha)
      .input("todos", sql.Bit, todos)
      .input("miembro", sql.Int, idMiembro || 0)
      .query(`
        INSERT INTO dbo.cargos
          (id_usuario, tipo_cargo, concepto, monto_total, monto_pagado,
           saldo_pendiente, estatus, fecha_emision)
        SELECT u.id_usuario, 'EXTRAORDINARIO', @concepto, @monto, 0, @monto,
          'PENDIENTE', @fecha
        FROM dbo.usuarios u
        WHERE u.rol = 'MIEMBRO' AND u.activo = 1
          AND (@todos = 1 OR u.id_usuario = @miembro);
      `);
    const count = result.rowsAffected[0] || 0;
    if (!count) {
      return res.status(404).json({ error: "No se encontró un miembro activo para asignar el cargo." });
    }
    res.json({ cargosGenerados: count });
  } catch (error) {
    next(error);
  }
});

router.get("/charges", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT c.id_cargo, c.id_usuario, u.nombre_completo, c.tipo_cargo, c.concepto,
             c.periodo_mes, c.periodo_anio, c.monto_total, c.monto_pagado,
             c.saldo_pendiente, c.estatus, c.fecha_emision
      FROM dbo.cargos c
      INNER JOIN dbo.usuarios u ON u.id_usuario = c.id_usuario
      ORDER BY c.fecha_emision DESC, c.id_cargo DESC;
    `);
    res.json(result.recordset.map(row => ({
      id: row.id_cargo,
      idMiembro: row.id_usuario,
      miembro: row.nombre_completo,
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
    })));
  } catch (error) {
    next(error);
  }
});

router.post("/payments", async (req, res, next) => {
  const transaction = new sql.Transaction(await getPool());
  try {
    const { idMiembro, metodoPago, referencia, fechaPago, abonos } = req.body;
    const methods = ["EFECTIVO", "TRANSFERENCIA", "TARJETA"];
    if (!Number.isInteger(Number(idMiembro)) || Number(idMiembro) <= 0 ||
        !Array.isArray(abonos) || abonos.length === 0 ||
        !methods.includes(metodoPago) ||
        abonos.some(item => !Number.isInteger(Number(item.idCargo)) || !(Number(item.monto) > 0))) {
      return res.status(400).json({ error: "Los datos del pago no son válidos." });
    }
    const ids = abonos.map(item => Number(item.idCargo));
    if (new Set(ids).size !== ids.length) {
      return res.status(400).json({ error: "Los datos del pago no son válidos." });
    }

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    for (const item of abonos) {
      const check = await new sql.Request(transaction)
        .input("cargo", sql.Int, Number(item.idCargo))
        .input("miembro", sql.Int, Number(idMiembro))
        .query(`
          SELECT monto_total, monto_pagado
          FROM dbo.cargos WITH (UPDLOCK, ROWLOCK)
          WHERE id_cargo = @cargo AND id_usuario = @miembro AND estatus <> 'LIQUIDADO';
        `);
      if (!check.recordset[0]) {
        await transaction.rollback();
        return res.status(400).json({ error: "Uno de los cargos no pertenece al miembro o ya está liquidado." });
      }
      const balance = Number(check.recordset[0].monto_total) - Number(check.recordset[0].monto_pagado);
      if (Number(item.monto) > balance) {
        await transaction.rollback();
        return res.status(400).json({ error: `El abono excede el saldo pendiente del cargo ${item.idCargo}.` });
      }
    }

    const total = abonos.reduce((sum, item) => sum + Number(item.monto), 0);
    const payment = await new sql.Request(transaction)
      .input("miembro", sql.Int, Number(idMiembro))
      .input("admin", sql.Int, req.session.user.id)
      .input("fecha", sql.DateTime, fechaPago ? new Date(fechaPago) : null)
      .input("total", sql.Decimal(10, 2), total)
      .input("metodo", sql.VarChar(20), metodoPago)
      .input("referencia", sql.VarChar(80), referencia || null)
      .query(`
        INSERT INTO dbo.pagos
          (id_usuario, registrado_por, fecha_pago, monto_total_recibido, metodo_pago, referencia)
        OUTPUT INSERTED.id_pago
        VALUES (@miembro, @admin, COALESCE(@fecha, GETDATE()), @total, @metodo, @referencia);
      `);
    const paymentId = payment.recordset[0].id_pago;

    for (const item of abonos) {
      await new sql.Request(transaction)
        .input("pago", sql.Int, paymentId)
        .input("cargo", sql.Int, Number(item.idCargo))
        .input("monto", sql.Decimal(10, 2), Number(item.monto))
        .query(`
          INSERT INTO dbo.detalle_pagos (id_pago, id_cargo, monto_abonado)
          VALUES (@pago, @cargo, @monto);
          UPDATE dbo.cargos
          SET monto_pagado = monto_pagado + @monto,
              saldo_pendiente = saldo_pendiente - @monto,
              estatus = CASE WHEN saldo_pendiente - @monto = 0 THEN 'LIQUIDADO' ELSE 'PARCIAL' END
          WHERE id_cargo = @cargo;
        `);
    }

    await transaction.commit();
    res.json({ mensaje: "Pago registrado.", total });
  } catch (error) {
    if (transaction._aborted === false) {
      try { await transaction.rollback(); } catch (_) {}
    }
    next(error);
  }
});

router.post("/expenses", async (req, res, next) => {
  const transaction = new sql.Transaction(await getPool());
  try {
    const concepto = String(req.body.concepto || "").trim();
    const categoria = String(req.body.categoria || "").trim();
    const monto = Number(req.body.monto);
    if (!concepto || !categoria || !Number.isFinite(monto) || monto <= 0) {
      return res.status(400).json({ error: "Capture concepto, categoría y un monto mayor a cero." });
    }
    await transaction.begin();
    await new sql.Request(transaction)
      .input("admin", sql.Int, req.session.user.id)
      .input("concepto", sql.VarChar(150), concepto)
      .input("categoria", sql.VarChar(60), categoria)
      .input("monto", sql.Decimal(10, 2), monto)
      .input("fecha", sql.DateTime, req.body.fecha ? new Date(req.body.fecha) : null)
      .input("comprobante", sql.VarChar(100), req.body.comprobante || null)
      .query(`
        INSERT INTO dbo.egresos
          (registrado_por, concepto, categoria, monto, fecha_egreso, comprobante_ref)
        VALUES (@admin, @concepto, @categoria, @monto, COALESCE(@fecha, GETDATE()), @comprobante);
      `);
    await transaction.commit();
    res.json({ mensaje: "Egreso registrado." });
  } catch (error) {
    try { await transaction.rollback(); } catch (_) {}
    next(error);
  }
});

router.get("/cash-cut", async (req, res, next) => {
  try {
    const inicio = String(req.query.inicio || "");
    const fin = String(req.query.fin || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fin) || fin < inicio) {
      return res.status(400).json({ error: "Indique un rango de fechas válido." });
    }
    const pool = await getPool();
    const totals = await pool.request()
      .input("inicio", sql.Date, inicio)
      .input("fin", sql.Date, fin)
      .query(`
        SELECT
          (SELECT COALESCE(SUM(monto_total_recibido), 0) FROM dbo.pagos WHERE fecha_pago < @inicio)
          - (SELECT COALESCE(SUM(monto), 0) FROM dbo.egresos WHERE fecha_egreso < @inicio) AS saldoInicial,
          (SELECT COALESCE(SUM(monto_total_recibido), 0) FROM dbo.pagos
           WHERE fecha_pago >= @inicio AND fecha_pago < DATEADD(day, 1, @fin)) AS ingresos,
          (SELECT COALESCE(SUM(monto), 0) FROM dbo.egresos
           WHERE fecha_egreso >= @inicio AND fecha_egreso < DATEADD(day, 1, @fin)) AS egresos;
      `);
    const row = totals.recordset[0];
    const opening = Number(row.saldoInicial);
    const income = Number(row.ingresos);
    const expenses = Number(row.egresos);

    const incomeRows = await pool.request()
      .input("inicio", sql.Date, inicio)
      .input("fin", sql.Date, fin)
      .query(`
        SELECT p.fecha_pago, u.nombre_completo, c.concepto, p.metodo_pago,
               d.monto_abonado, p.referencia
        FROM dbo.pagos p
        INNER JOIN dbo.usuarios u ON u.id_usuario = p.id_usuario
        INNER JOIN dbo.detalle_pagos d ON d.id_pago = p.id_pago
        INNER JOIN dbo.cargos c ON c.id_cargo = d.id_cargo
        WHERE p.fecha_pago >= @inicio AND p.fecha_pago < DATEADD(day, 1, @fin)
        ORDER BY p.fecha_pago, p.id_pago;
      `);
    const expenseRows = await pool.request()
      .input("inicio", sql.Date, inicio)
      .input("fin", sql.Date, fin)
      .query(`
        SELECT fecha_egreso, concepto, categoria, monto, comprobante_ref
        FROM dbo.egresos
        WHERE fecha_egreso >= @inicio AND fecha_egreso < DATEADD(day, 1, @fin)
        ORDER BY fecha_egreso, id_egreso;
      `);

    res.json({
      inicio,
      fin,
      saldoInicial: opening,
      ingresos: income,
      egresos: expenses,
      flujoNeto: income - expenses,
      saldoFinal: opening + income - expenses,
      detalleIngresos: incomeRows.recordset.map(item => ({
        fecha: formatDateTime(item.fecha_pago),
        miembro: item.nombre_completo,
        concepto: item.concepto,
        metodo: item.metodo_pago,
        monto: Number(item.monto_abonado),
        referencia: item.referencia || "",
      })),
      detalleEgresos: expenseRows.recordset.map(item => ({
        fecha: formatDateTime(item.fecha_egreso),
        concepto: item.concepto,
        categoria: item.categoria,
        monto: Number(item.monto),
        comprobante: item.comprobante_ref || "",
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/cash-cut.csv", async (req, res, next) => {
  try {
    const inicio = String(req.query.inicio || "");
    const fin = String(req.query.fin || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fin) || fin < inicio) {
      return res.status(400).json({ error: "Indique un rango de fechas válido." });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input("inicio", sql.Date, inicio)
      .input("fin", sql.Date, fin)
      .query(`
        SELECT fecha, tipo, miembro, concepto, metodo, monto FROM (
          SELECT p.fecha_pago AS fecha, 'INGRESO' AS tipo, u.nombre_completo AS miembro,
                 c.concepto, p.metodo_pago AS metodo, d.monto_abonado AS monto
          FROM dbo.pagos p
          JOIN dbo.usuarios u ON u.id_usuario = p.id_usuario
          JOIN dbo.detalle_pagos d ON d.id_pago = p.id_pago
          JOIN dbo.cargos c ON c.id_cargo = d.id_cargo
          WHERE p.fecha_pago >= @inicio AND p.fecha_pago < DATEADD(day, 1, @fin)
          UNION ALL
          SELECT fecha_egreso, 'EGRESO', '', concepto, categoria, monto
          FROM dbo.egresos
          WHERE fecha_egreso >= @inicio AND fecha_egreso < DATEADD(day, 1, @fin)
        ) mov ORDER BY fecha;
      `);
    const lines = [
      "Fecha,Tipo,Miembro,Concepto,Metodo o categoria,Monto",
      ...result.recordset.map(row => [
        formatDateTime(row.fecha),
        row.tipo,
        row.miembro,
        row.concepto,
        row.metodo,
        Number(row.monto).toFixed(2),
      ].map(csvValue).join(",")),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition",
      `attachment; filename="corte-caja-${inicio.replaceAll("-", "")}-${fin.replaceAll("-", "")}.csv"`);
    res.send(`\uFEFF${lines.join("\r\n")}`);
  } catch (error) {
    next(error);
  }
});

function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  const pad = number => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function csvValue(value) {
  return `"${String(value ?? "").replaceAll("\"", "\"\"")}"`;
}

module.exports = router;
