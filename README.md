# Control Asociación

Sistema web de control financiero, padrón de miembros y gestión de cuotas para asociaciones.

## Funcionalidades
- Autenticación con roles de **Administrador** y **Miembro**.
- Gestión de socios, cuotas mensuales y cargos extraordinarios.
- Registro de pagos (totales o parciales), egresos y corte de caja exportable a CSV.
- Consulta de estado de cuenta e historial de pagos para miembros.

## Tecnologías
Node.js, Express, Microsoft SQL Server (`mssql`), HTML, CSS y JavaScript.

## Instalación rápida
1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Ejecuta `database/ControlAsociacion.sql` en Microsoft SQL Server para crear la base de datos.
3. Copia `.env.example` a `.env` y configura tus credenciales de SQL Server.
4. Inicia el servidor:
   ```bash
   npm start
   ```
5. Abre `http://localhost:5173`.
