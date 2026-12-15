# Matriz de pruebas de seguridad y cuadre financiero

Realice las pruebas en una base de datos de desarrollo con los usuarios semilla. Los importes de ejemplo son MXN.

| ID | Escenario | Pasos | Resultado esperado |
|---|---|---|---|
| SEG-01 | Aislamiento entre miembros | Inicie sesión como `maria@asociacion.local` y consulte `/api/member/account`. Intente abrir `/api/admin/dashboard` y `/api/admin/payments`. | El estado de cuenta solo contiene los cargos/pagos de María. Las rutas administrativas responden 403. El endpoint de miembro no acepta ID de usuario enviado por el cliente. |
| SEG-02 | Rechazo de sesión inválida | Cierre sesión y consulte `/api/member/account`; intente iniciar sesión con una contraseña incorrecta. | El endpoint protegido responde 401; no se crea una sesión para la contraseña incorrecta. |
| PAG-01 | Parcialidades y saldo | Como administrador genere la cuota mensual de un miembro por $250. Registre un primer abono de $100 y otro de $150 al mismo cargo. | Tras el primer abono el cargo queda PARCIAL con saldo $150. Tras el segundo queda LIQUIDADO con saldo $0. Se conservan ambos detalles de pago. |
| PAG-02 | Abono mayor al saldo | Intente aplicar $251 a un cargo de $250 o aplique más que su saldo restante. | La solicitud se rechaza; no se persiste el pago ni se altera el saldo del cargo. |
| PAG-03 | Integridad entre cargos y recibos | Envíe un pago referenciando el cargo de otro miembro o repita el mismo cargo dentro de los detalles. | La operación se rechaza y la transacción completa se revierte. |
| EGR-01 | Egreso descuenta fondo | Registre ingresos por $400 y un egreso de $75. | El tablero muestra ingresos $400, egresos $75 y saldo disponible $325. |
| COR-01 | Corte por intervalo | Registre movimientos antes, dentro y después del rango solicitado. Solicite corte desde Fecha X hasta Fecha Y. | Saldo inicial = ingresos previos a X menos egresos previos a X. Ingresos y egresos del periodo incluyen ambas fechas completas. Saldo final = inicial + ingresos del periodo - egresos del periodo. |
| COR-02 | Exportación | Descargue CSV para el mismo intervalo de COR-01. | Se descarga un CSV UTF-8 con fecha, tipo, miembro, concepto, método/categoría e importe, coincidente con el detalle mostrado. |
| DAT-01 | Unicidad de cuota | Genere el mismo mes y año dos veces. | La primera generación crea la cuota por cada miembro activo; la segunda no duplica cargos. |

## Comprobación manual de corte

Ejemplo: saldo previo de $500, ingresos durante el intervalo de $300 y egresos durante el intervalo de $120:

- Flujo neto: `$300 - $120 = $180`.
- Saldo final: `$500 + $180 = $680`.

Las operaciones de registro deben probarse desde la aplicación/API autenticada. No registrar pagos o egresos modificando directamente saldos en SQL.
