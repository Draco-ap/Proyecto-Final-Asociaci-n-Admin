# Control Asociación

Sistema web de control financiero, padrón de miembros y gestión de cuotas para asociaciones. Permite administrar cargos ordinarios y extraordinarios, registrar pagos y egresos, consultar estados de cuenta y generar cortes de caja exportables a CSV.

## Funcionalidades

### Autenticación y roles
- Inicio y cierre de sesión con cookies seguras (`express-session`) y contraseñas cifradas con `bcryptjs`.
- Control de acceso por rol: `ADMIN` y `MIEMBRO`.
- Cambio de contraseña desde la cuenta del usuario (mínimo 10 caracteres).

### Panel de Administrador (`ADMIN`)
- **Dashboard financiero:** totales de ingresos, egresos, saldo disponible, miembros activos y adeudo pendiente.
- **Gestión de miembros:** alta de socios con número de socio y cuota mensual base, además de actualización de cuota y estatus activo/inactivo.
- **Cargos:**
  - Generación masiva de cuotas mensuales ordinarias por periodo (evitando duplicados).
  - Emisión de cargos extraordinarios individuales o para todo el padrón activo.
- **Pagos:** registro de pagos completos o abonos parciales aplicados a uno o varios cargos en una transacción SQL (`SERIALIZABLE`), con métodos `EFECTIVO`, `TRANSFERENCIA` y `TARJETA`.
- **Egresos:** registro de gastos con concepto, categoría, monto, fecha y referencia de comprobante.
- **Corte de caja:** consulta por rango de fechas (saldo inicial, ingresos, egresos, flujo neto, saldo final y detalle) con exportación a **CSV**.

### Panel de Miembro (`MIEMBRO`)
- Consulta de estado de cuenta personal: cargos emitidos, saldos pendientes/liquidados e historial detallado de pagos.

## Tecnologías

- **Backend:** Node.js, Express 5, `express-session`, `bcryptjs`, `dotenv`
- **Base de datos:** Microsoft SQL Server (`mssql`)
- **Frontend:** HTML, CSS y JavaScript vanilla (`public/`)

## Estructura del proyecto

```text
.
├── database/
│   └── ControlAsociacion.sql   # Script de creación de base de datos, tablas, índices y datos iniciales
├── docs/
│   └── MatrizPruebas.md        # Matriz de pruebas del sistema
├── public/
│   ├── index.html              # Interfaz principal
│   ├── app.js                  # Lógica del cliente
│   └── styles.css              # Estilos
├── routes/
│   ├── auth.js                 # Rutas de autenticación y cuenta (/api)
│   ├── admin.js                # Rutas de administración (/api/admin)
│   └── member.js               # Rutas de consulta para miembros (/api/member)
├── auth.js                     # Middlewares de autenticación y autorización por rol
├── database.js                 # Pool de conexión a SQL Server
├── server.js                   # Punto de entrada del servidor Express
├── .env.example                # Plantilla de variables de entorno
└── package.json
```

## Requisitos previos

- [Node.js](https://nodejs.org/) (v18 o superior recomendado)
- Microsoft SQL Server (local o remoto)

## Instalación y ejecución

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/Draco-ap/Proyecto-Final-Asociaci-n-Admin.git
   cd Proyecto-Final-Asociaci-n-Admin
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Crear la base de datos:**
   Ejecuta el script `database/ControlAsociacion.sql` en tu instancia de Microsoft SQL Server (por ejemplo, desde SQL Server Management Studio o `sqlcmd`). Esto creará la base de datos `ControlAsociacion`, sus tablas, índices y usuarios iniciales (`admin@asociacion.local`, `maria@asociacion.local` y `carlos@asociacion.local`).

4. **Configurar variables de entorno:**
   Crea un archivo `.env` en la raíz a partir de `.env.example`:
   ```env
   PORT=5173
   SESSION_SECRET=cambie-esta-clave-larga-y-aleatoria

   DB_SERVER=localhost
   DB_NAME=ControlAsociacion
   DB_USER=tu_usuario_sql
   DB_PASSWORD=tu_contraseña_sql
   ```

5. **Iniciar la aplicación:**
   - Producción:
     ```bash
     npm start
     ```
   - Desarrollo (con recarga automática):
     ```bash
     npm run dev
     ```

6. Abre `http://localhost:5173` en tu navegador.

## Endpoints principales

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| `POST` | `/api/login` | Público | Inicia sesión |
| `POST` | `/api/logout` | Autenticado | Cierra sesión |
| `GET` | `/api/me` | Autenticado | Obtiene el usuario en sesión |
| `POST` | `/api/account/password` | Autenticado | Cambia la contraseña |
| `GET` | `/api/admin/dashboard` | `ADMIN` | Resumen financiero general |
| `GET` | `/api/admin/members` | `ADMIN` | Lista el padrón de miembros |
| `POST` | `/api/admin/members` | `ADMIN` | Registra un nuevo miembro |
| `PUT` | `/api/admin/members/:id` | `ADMIN` | Actualiza cuota mensual y estatus |
| `GET` | `/api/admin/charges` | `ADMIN` | Lista todos los cargos |
| `POST` | `/api/admin/charges/monthly` | `ADMIN` | Genera cuotas mensuales del periodo |
| `POST` | `/api/admin/charges/extra` | `ADMIN` | Genera cargos extraordinarios |
| `POST` | `/api/admin/payments` | `ADMIN` | Registra pagos y abonos |
| `POST` | `/api/admin/expenses` | `ADMIN` | Registra egresos |
| `GET` | `/api/admin/cash-cut` | `ADMIN` | Consulta corte de caja por fechas |
| `GET` | `/api/admin/cash-cut.csv` | `ADMIN` | Descarga corte de caja en CSV |
| `GET` | `/api/member/account` | `MIEMBRO` | Consulta cargos y pagos propios |

## Documentación adicional

- Consulta la matriz de pruebas en [`docs/MatrizPruebas.md`](docs/MatrizPruebas.md).
