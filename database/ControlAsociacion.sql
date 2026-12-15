IF DB_ID(N'ControlAsociacion') IS NULL
    CREATE DATABASE ControlAsociacion;
GO

USE ControlAsociacion;
GO

IF OBJECT_ID(N'dbo.detalle_pagos', N'U') IS NOT NULL DROP TABLE dbo.detalle_pagos;
IF OBJECT_ID(N'dbo.cortes_caja', N'U') IS NOT NULL DROP TABLE dbo.cortes_caja;
IF OBJECT_ID(N'dbo.egresos', N'U') IS NOT NULL DROP TABLE dbo.egresos;
IF OBJECT_ID(N'dbo.pagos', N'U') IS NOT NULL DROP TABLE dbo.pagos;
IF OBJECT_ID(N'dbo.cargos', N'U') IS NOT NULL DROP TABLE dbo.cargos;
IF OBJECT_ID(N'dbo.usuarios', N'U') IS NOT NULL DROP TABLE dbo.usuarios;
GO

CREATE TABLE dbo.usuarios (
    id_usuario INT IDENTITY(1,1) NOT NULL,
    numero_socio VARCHAR(20) NULL,
    nombre_completo VARCHAR(120) NOT NULL,
    correo VARCHAR(100) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    rol VARCHAR(20) NOT NULL,
    cuota_mensual_base DECIMAL(10,2) NOT NULL CONSTRAINT DF_usuarios_cuota DEFAULT (0),
    activo BIT NOT NULL CONSTRAINT DF_usuarios_activo DEFAULT (1),
    fecha_registro DATETIME NOT NULL CONSTRAINT DF_usuarios_fecha DEFAULT (GETDATE()),
    CONSTRAINT PK_usuarios PRIMARY KEY (id_usuario),
    CONSTRAINT UQ_usuarios_numero UNIQUE (numero_socio),
    CONSTRAINT UQ_usuarios_correo UNIQUE (correo),
    CONSTRAINT CK_usuarios_rol CHECK (rol IN ('ADMIN','MIEMBRO')),
    CONSTRAINT CK_usuarios_cuota CHECK (cuota_mensual_base >= 0)
);

CREATE TABLE dbo.cargos (
    id_cargo INT IDENTITY(1,1) NOT NULL,
    id_usuario INT NOT NULL,
    tipo_cargo VARCHAR(20) NOT NULL,
    concepto VARCHAR(150) NOT NULL,
    periodo_mes TINYINT NULL,
    periodo_anio SMALLINT NULL,
    monto_total DECIMAL(10,2) NOT NULL,
    monto_pagado DECIMAL(10,2) NOT NULL CONSTRAINT DF_cargos_pagado DEFAULT (0),
    saldo_pendiente DECIMAL(10,2) NOT NULL,
    estatus VARCHAR(20) NOT NULL,
    fecha_emision DATE NOT NULL,
    fecha_vencimiento DATE NULL,
    CONSTRAINT PK_cargos PRIMARY KEY (id_cargo),
    CONSTRAINT FK_cargos_usuario FOREIGN KEY (id_usuario) REFERENCES dbo.usuarios(id_usuario),
    CONSTRAINT CK_cargos_tipo CHECK (tipo_cargo IN ('CUOTA_MENSUAL','EXTRAORDINARIO')),
    CONSTRAINT CK_cargos_monto CHECK (monto_total >= 0),
    CONSTRAINT CK_cargos_pagado CHECK (monto_pagado >= 0),
    CONSTRAINT CK_cargos_saldo CHECK (saldo_pendiente >= 0),
    CONSTRAINT CK_cargos_estatus CHECK (estatus IN ('PENDIENTE','PARCIAL','LIQUIDADO')),
    CONSTRAINT CK_cargos_periodo CHECK (
        periodo_mes IS NULL OR (periodo_mes BETWEEN 1 AND 12)
    )
);

CREATE TABLE dbo.pagos (
    id_pago INT IDENTITY(1,1) NOT NULL,
    id_usuario INT NOT NULL,
    registrado_por INT NOT NULL,
    fecha_pago DATETIME NOT NULL CONSTRAINT DF_pagos_fecha DEFAULT (GETDATE()),
    monto_total_recibido DECIMAL(10,2) NOT NULL,
    metodo_pago VARCHAR(20) NOT NULL,
    referencia VARCHAR(80) NULL,
    CONSTRAINT PK_pagos PRIMARY KEY (id_pago),
    CONSTRAINT FK_pagos_usuario FOREIGN KEY (id_usuario) REFERENCES dbo.usuarios(id_usuario),
    CONSTRAINT FK_pagos_admin FOREIGN KEY (registrado_por) REFERENCES dbo.usuarios(id_usuario),
    CONSTRAINT CK_pagos_monto CHECK (monto_total_recibido > 0),
    CONSTRAINT CK_pagos_metodo CHECK (metodo_pago IN ('EFECTIVO','TRANSFERENCIA','TARJETA'))
);

CREATE TABLE dbo.detalle_pagos (
    id_detalle INT IDENTITY(1,1) NOT NULL,
    id_pago INT NOT NULL,
    id_cargo INT NOT NULL,
    monto_abonado DECIMAL(10,2) NOT NULL,
    CONSTRAINT PK_detalle_pagos PRIMARY KEY (id_detalle),
    CONSTRAINT FK_detalle_pago FOREIGN KEY (id_pago) REFERENCES dbo.pagos(id_pago),
    CONSTRAINT FK_detalle_cargo FOREIGN KEY (id_cargo) REFERENCES dbo.cargos(id_cargo),
    CONSTRAINT CK_detalle_monto CHECK (monto_abonado > 0)
);

CREATE TABLE dbo.egresos (
    id_egreso INT IDENTITY(1,1) NOT NULL,
    registrado_por INT NOT NULL,
    concepto VARCHAR(150) NOT NULL,
    categoria VARCHAR(60) NOT NULL,
    monto DECIMAL(10,2) NOT NULL,
    fecha_egreso DATETIME NOT NULL CONSTRAINT DF_egresos_fecha DEFAULT (GETDATE()),
    comprobante_ref VARCHAR(100) NULL,
    CONSTRAINT PK_egresos PRIMARY KEY (id_egreso),
    CONSTRAINT FK_egresos_admin FOREIGN KEY (registrado_por) REFERENCES dbo.usuarios(id_usuario),
    CONSTRAINT CK_egresos_monto CHECK (monto > 0)
);

CREATE TABLE dbo.cortes_caja (
    id_corte INT IDENTITY(1,1) NOT NULL,
    registrado_por INT NOT NULL,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    saldo_inicial DECIMAL(10,2) NOT NULL,
    ingresos_periodo DECIMAL(10,2) NOT NULL,
    egresos_periodo DECIMAL(10,2) NOT NULL,
    saldo_final DECIMAL(10,2) NOT NULL,
    fecha_generacion DATETIME NOT NULL CONSTRAINT DF_cortes_fecha DEFAULT (GETDATE()),
    CONSTRAINT PK_cortes PRIMARY KEY (id_corte),
    CONSTRAINT FK_cortes_admin FOREIGN KEY (registrado_por) REFERENCES dbo.usuarios(id_usuario),
    CONSTRAINT CK_cortes_rango CHECK (fecha_fin >= fecha_inicio)
);

CREATE INDEX IX_cargos_usuario ON dbo.cargos(id_usuario);
CREATE INDEX IX_cargos_periodo ON dbo.cargos(tipo_cargo, periodo_mes, periodo_anio);
CREATE INDEX IX_pagos_fecha ON dbo.pagos(fecha_pago);
CREATE INDEX IX_pagos_usuario ON dbo.pagos(id_usuario);
CREATE INDEX IX_egresos_fecha ON dbo.egresos(fecha_egreso);

DECLARE @Hash VARCHAR(255) =
    '$2b$12$7s5WVuexVBdypki4e9O3a.xySWhLPXPRqfLRrWHDZU7jkbRb.NIke';

INSERT dbo.usuarios
    (numero_socio, nombre_completo, correo, password_hash, rol, cuota_mensual_base, activo)
VALUES
    (NULL, 'Administrador', 'admin@asociacion.local', @Hash, 'ADMIN', 0, 1),
    ('SOC-001', 'María López', 'maria@asociacion.local', @Hash, 'MIEMBRO', 250, 1),
    ('SOC-002', 'Carlos Ruiz', 'carlos@asociacion.local', @Hash, 'MIEMBRO', 300, 1);
GO
