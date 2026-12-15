const app = document.querySelector("#app");
const sessionArea = document.querySelector("#session-area");
const notice = document.querySelector("#notice");
let currentUser = null;
let members = [];
let charges = [];

const money = value => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value || 0);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function message(text, isError = false) {
    notice.textContent = text;
    notice.className = `notice show${isError ? " error" : ""}`;
    setTimeout(() => notice.className = "notice", 3500);
}

async function api(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
        ...options
    });
    if (!response.ok) {
        let body = {};
        try { body = await response.json(); } catch { }
        if (response.status === 401) throw new Error("La sesión terminó o los datos de acceso no son correctos.");
        throw new Error(body.error || `Error ${response.status}`);
    }
    return response.status === 204 ? null : response.json();
}

function loginView() {
    currentUser = null;
    sessionArea.innerHTML = "";
    app.innerHTML = `
        <section class="login-box">
            <h1>Iniciar sesión</h1>
            <p class="muted">Control de cuotas y finanzas de la asociación.</p>
            <form id="login-form">
                <label>Correo electrónico<input name="correo" type="email" required autocomplete="username"></label>
                <label>Contraseña<input name="password" type="password" required autocomplete="current-password"></label>
                <button class="primary" type="submit">Entrar</button>
            </form>
        </section>`;
}

function showSession() {
    sessionArea.innerHTML = `<span class="muted">${esc(currentUser.nombre)} · ${currentUser.rol === "ADMIN" ? "Administrador" : "Miembro"}</span>
        <button id="logout" type="button">Salir</button>`;
}

sessionArea.addEventListener("click", async event => {
    if (!event.target.closest("#logout")) return;
    try {
        await api("/api/logout", { method: "POST" });
        loginView();
    } catch (error) {
        message(error.message, true);
    }
});

async function start() {
    try {
        currentUser = await api("/api/me");
        showSession();
        if (currentUser.rol === "ADMIN") await dashboard();
        else await memberAccount();
    } catch {
        loginView();
    }
}

function adminNav(active = "inicio") {
    const links = [
        ["inicio", "Resumen"], ["miembros", "Miembros"], ["cargos", "Cargos"],
        ["pagos", "Registrar pago"], ["egresos", "Registrar egreso"], ["corte", "Corte de caja"]
    ];
    return `<nav class="toolbar">${links.map(([key, text]) =>
        `<button data-page="${key}" class="${key === active ? "primary" : ""}">${text}</button>`).join("")}
        <button data-page="password">Cambiar contraseña</button></nav>`;
}

async function dashboard() {
    const data = await api("/api/admin/dashboard");
    app.innerHTML = `${adminNav("inicio")}
        <h1>Resumen financiero</h1>
        <p class="muted">Estado acumulado de la asociación.</p>
        <div class="stats">
            <div class="stat"><div class="label">Total recaudado</div><div class="value">${money(data.ingresos)}</div></div>
            <div class="stat"><div class="label">Total egresado</div><div class="value">${money(data.egresos)}</div></div>
            <div class="stat"><div class="label">Saldo disponible</div><div class="value">${money(data.saldo)}</div></div>
            <div class="stat"><div class="label">Adeudo pendiente</div><div class="value">${money(data.adeudoPendiente)}</div></div>
            <div class="stat"><div class="label">Miembros activos</div><div class="value">${data.miembrosActivos}</div></div>
        </div>`;
}

async function loadMembers() {
    members = await api("/api/admin/members");
}

async function membersPage() {
    await loadMembers();
    app.innerHTML = `${adminNav("miembros")}
        <h1>Miembros</h1>
        <section class="panel">
            <h2>Agregar miembro</h2>
            <form id="member-form" class="form-grid">
                <label>Número de socio<input name="numeroSocio" required maxlength="20"></label>
                <label>Nombre completo<input name="nombre" required maxlength="120"></label>
                <label>Correo<input name="correo" type="email" required maxlength="100"></label>
                <label>Contraseña inicial (mín. 10 caracteres)<input name="password" type="password" required minlength="10"></label>
                <label>Cuota mensual<input name="cuotaMensual" type="number" min="0" step="0.01" value="0" required></label>
                <div class="inline"><button class="primary" type="submit">Guardar miembro</button></div>
            </form>
        </section>
        <section class="panel section-spacer">
            <h2>Padrón de miembros</h2>
            <div class="table-wrap"><table><thead><tr><th>Número</th><th>Nombre</th><th>Correo</th><th>Cuota</th><th>Estado</th><th>Acción</th></tr></thead>
            <tbody>${members.map(m => `<tr><td>${esc(m.numeroSocio)}</td><td>${esc(m.nombre)}</td><td>${esc(m.correo)}</td>
                <td>${money(m.cuotaMensual)}</td><td>${m.activo ? "Activo" : "Inactivo"}</td>
                <td><button data-toggle="${m.id}" data-active="${m.activo}">${m.activo ? "Desactivar" : "Activar"}</button></td></tr>`).join("")}</tbody></table></div>
        </section>`;
}

async function chargesPage() {
    await Promise.all([loadMembers(), api("/api/admin/charges").then(data => charges = data)]);
    app.innerHTML = `${adminNav("cargos")}
        <h1>Cargos y cuotas</h1>
        <div class="panel">
            <h2>Generar cuotas mensuales</h2>
            <form id="monthly-form" class="form-grid">
                <label>Mes<select name="mes">${Array.from({ length: 12 }, (_, i) =>
                    `<option value="${i + 1}" ${i + 1 === new Date().getMonth() + 1 ? "selected" : ""}>${new Date(2000, i).toLocaleString("es-MX", { month: "long" })}</option>`).join("")}</select></label>
                <label>Año<input name="anio" type="number" min="2000" max="2100" value="${new Date().getFullYear()}" required></label>
                <div class="inline"><button class="primary">Generar cuotas de miembros activos</button></div>
            </form>
            <h2 class="section-spacer">Cargo extraordinario</h2>
            <form id="extra-form" class="form-grid">
                <label>Asignar a<select name="destino"><option value="all">Todos los miembros activos</option>
                    ${members.filter(m => m.activo).map(m => `<option value="${m.id}">${esc(m.nombre)}</option>`).join("")}</select></label>
                <label>Concepto<input name="concepto" maxlength="150" required></label>
                <label>Monto<input name="monto" type="number" min="0.01" step="0.01" required></label>
                <label>Fecha de emisión<input name="fechaEmision" type="date" value="${new Date().toISOString().slice(0, 10)}"></label>
                <div class="inline"><button class="primary">Crear cargo</button></div>
            </form>
        </div>
        <section class="panel section-spacer"><h2>Cargos registrados</h2>
            <div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Miembro</th><th>Concepto</th><th>Total</th><th>Pagado</th><th>Saldo</th><th>Estado</th></tr></thead>
            <tbody>${charges.map(c => `<tr><td>${esc(c.fecha)}</td><td>${esc(c.miembro)}</td><td>${esc(c.concepto)}</td>
                <td>${money(c.total)}</td><td>${money(c.pagado)}</td><td>${money(c.saldo)}</td><td class="status">${esc(c.estatus)}</td></tr>`).join("")}</tbody></table></div>
        </section>`;
}

async function paymentPage() {
    await Promise.all([loadMembers(), api("/api/admin/charges").then(data => charges = data)]);
    const activeMembers = members.filter(m => m.activo);
    app.innerHTML = `${adminNav("pagos")}<h1>Registrar pago</h1>
        <section class="panel">
            <p class="muted">Un recibo puede abonar a un cargo. Para liquidar en parcialidades, registre cada abono en su fecha.</p>
            <form id="payment-form" class="form-grid">
                <label>Miembro<select name="idMiembro" id="payment-member" required>${activeMembers.map(m =>
                    `<option value="${m.id}">${esc(m.nombre)} (${esc(m.numeroSocio)})</option>`).join("")}</select></label>
                <label>Cargo<select name="idCargo" id="payment-charge" required></select></label>
                <label>Monto abonado<input name="monto" type="number" min="0.01" step="0.01" required></label>
                <label>Método<select name="metodoPago"><option>EFECTIVO</option><option>TRANSFERENCIA</option><option>TARJETA</option></select></label>
                <label>Referencia (opcional)<input name="referencia" maxlength="80"></label>
                <label>Fecha y hora (opcional)<input name="fechaPago" type="datetime-local"></label>
                <div class="inline"><button class="primary">Guardar pago</button></div>
            </form>
        </section>`;
    updateChargeOptions();
}

function updateChargeOptions() {
    const memberId = Number(document.querySelector("#payment-member")?.value);
    const select = document.querySelector("#payment-charge");
    if (!select) return;
    const due = charges.filter(c => c.idMiembro === memberId && c.saldo > 0);
    select.innerHTML = due.map(c =>
        `<option value="${c.id}">${esc(c.concepto)} · saldo ${money(c.saldo)} · #${c.id}</option>`).join("");
    if (!due.length) select.innerHTML = `<option value="">No hay cargos pendientes</option>`;
}

async function expensePage() {
    app.innerHTML = `${adminNav("egresos")}<h1>Registrar egreso</h1>
        <section class="panel"><form id="expense-form" class="form-grid">
            <label>Concepto<input name="concepto" maxlength="150" required></label>
            <label>Categoría<input name="categoria" maxlength="60" required></label>
            <label>Monto<input name="monto" type="number" min="0.01" step="0.01" required></label>
            <label>Fecha y hora (opcional)<input name="fecha" type="datetime-local"></label>
            <label>Folio o comprobante<input name="comprobante" maxlength="100"></label>
            <div class="inline"><button class="primary">Guardar egreso</button></div>
        </form></section>`;
}

async function cashPage() {
    const today = new Date().toISOString().slice(0, 10);
    app.innerHTML = `${adminNav("corte")}<h1>Corte de caja</h1>
        <section class="panel">
            <form id="cash-form" class="form-grid">
                <label>Fecha inicial<input name="inicio" type="date" required></label>
                <label>Fecha final<input name="fin" type="date" value="${today}" required></label>
                <div class="inline"><button class="primary">Consultar corte</button></div>
            </form>
            <div id="cash-result"></div>
        </section>`;
}

async function loadCashReport(inicio, fin) {
    const data = await api(`/api/admin/cash-cut?inicio=${encodeURIComponent(inicio)}&fin=${encodeURIComponent(fin)}`);
    const target = document.querySelector("#cash-result");
    target.innerHTML = `<div class="stats">
        <div class="stat"><div class="label">Saldo inicial</div><div class="value">${money(data.saldoInicial)}</div></div>
        <div class="stat"><div class="label">Ingresos del periodo</div><div class="value">${money(data.ingresos)}</div></div>
        <div class="stat"><div class="label">Egresos del periodo</div><div class="value">${money(data.egresos)}</div></div>
        <div class="stat"><div class="label">Flujo neto</div><div class="value">${money(data.flujoNeto)}</div></div>
        <div class="stat"><div class="label">Saldo final</div><div class="value">${money(data.saldoFinal)}</div></div>
        </div>
        <a id="download-csv" class="button" href="/api/admin/cash-cut.csv?inicio=${encodeURIComponent(inicio)}&fin=${encodeURIComponent(fin)}">Descargar CSV</a>
        <h3>Ingresos y abonos</h3>${table(data.detalleIngresos, ["fecha", "miembro", "concepto", "metodo", "monto"], ["Fecha", "Miembro", "Concepto", "Método", "Monto"])}
        <h3>Egresos</h3>${table(data.detalleEgresos, ["fecha", "concepto", "categoria", "monto"], ["Fecha", "Concepto", "Categoría", "Monto"])}`;
}

function table(rows, fields, labels) {
    if (!rows.length) return `<p class="muted">Sin movimientos para el periodo.</p>`;
    return `<div class="table-wrap"><table><thead><tr>${labels.map(label => `<th>${label}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(row => `<tr>${fields.map(field => `<td>${field === "monto" ? money(row[field]) : esc(row[field])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

async function memberAccount() {
    const data = await api("/api/member/account");
    app.innerHTML = `<nav class="toolbar"><button data-page="password">Cambiar contraseña</button></nav>
        <h1>Mi estado de cuenta</h1>
        <p class="muted">Esta información corresponde únicamente a tu cuenta.</p>
        <section class="panel"><h2>Cargos y saldo pendiente</h2>
            ${table(data.cargos, ["fecha", "concepto", "tipo", "total", "pagado", "saldo", "estatus"],
                ["Emisión", "Concepto", "Tipo", "Total", "Pagado", "Pendiente", "Estado"])}</section>
        <section class="panel section-spacer"><h2>Historial de abonos</h2>
            ${table(data.pagos, ["fecha", "concepto", "abonado", "metodo", "referencia"],
                ["Fecha", "Concepto", "Abonado", "Método", "Referencia"])}</section>`;
}

function passwordPage() {
    app.innerHTML = `${currentUser.rol === "ADMIN" ? adminNav("password") : ""}
        <h1>Cambiar contraseña</h1><section class="panel">
        <form id="password-form">
            <label>Contraseña actual<input name="passwordActual" type="password" required></label>
            <label>Nueva contraseña (mín. 10 caracteres)<input name="passwordNueva" type="password" minlength="10" required></label>
            <button class="primary">Actualizar contraseña</button>
        </form></section>`;
}

app.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    try {
        if (button.dataset.page) {
            const page = button.dataset.page;
            if (page === "inicio") await dashboard();
            else if (page === "miembros") await membersPage();
            else if (page === "cargos") await chargesPage();
            else if (page === "pagos") await paymentPage();
            else if (page === "egresos") await expensePage();
            else if (page === "corte") await cashPage();
            else if (page === "password") passwordPage();
            return;
        }
        if (button.dataset.toggle) {
            const member = members.find(item => item.id === Number(button.dataset.toggle));
            await api(`/api/admin/members/${member.id}`, {
                method: "PUT",
                body: JSON.stringify({ cuotaMensual: member.cuotaMensual, activo: button.dataset.active !== "true" })
            });
            message("Estado del miembro actualizado.");
            await membersPage();
        }
    } catch (error) { message(error.message, true); }
});

app.addEventListener("change", event => {
    if (event.target.id === "payment-member") updateChargeOptions();
});

app.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.target;
    const values = Object.fromEntries(new FormData(form).entries());
    try {
        if (form.id === "login-form") {
            currentUser = await api("/api/login", { method: "POST", body: JSON.stringify(values) });
            showSession();
            if (currentUser.rol === "ADMIN") await dashboard();
            else await memberAccount();
        } else if (form.id === "member-form") {
            values.cuotaMensual = Number(values.cuotaMensual);
            await api("/api/admin/members", { method: "POST", body: JSON.stringify(values) });
            message("Miembro registrado.");
            await membersPage();
        } else if (form.id === "monthly-form") {
            const result = await api("/api/admin/charges/monthly", {
                method: "POST", body: JSON.stringify({ mes: Number(values.mes), anio: Number(values.anio) })
            });
            message(`Cuotas generadas: ${result.cargosGenerados}.`);
            await chargesPage();
        } else if (form.id === "extra-form") {
            const all = values.destino === "all";
            const payload = {
                todosLosMiembros: all, idMiembro: all ? null : Number(values.destino),
                concepto: values.concepto, monto: Number(values.monto),
                fechaEmision: values.fechaEmision || null
            };
            const result = await api("/api/admin/charges/extra", { method: "POST", body: JSON.stringify(payload) });
            message(`Cargos creados: ${result.cargosGenerados}.`);
            await chargesPage();
        } else if (form.id === "payment-form") {
            if (!values.idCargo) throw new Error("El miembro no tiene cargos pendientes.");
            const payload = {
                idMiembro: Number(values.idMiembro), metodoPago: values.metodoPago,
                referencia: values.referencia || null, fechaPago: values.fechaPago || null,
                abonos: [{ idCargo: Number(values.idCargo), monto: Number(values.monto) }]
            };
            await api("/api/admin/payments", { method: "POST", body: JSON.stringify(payload) });
            message("Pago registrado correctamente.");
            await paymentPage();
        } else if (form.id === "expense-form") {
            values.monto = Number(values.monto);
            values.fecha = values.fecha || null;
            values.comprobante = values.comprobante || null;
            await api("/api/admin/expenses", { method: "POST", body: JSON.stringify(values) });
            message("Egreso registrado.");
            await expensePage();
        } else if (form.id === "cash-form") {
            await loadCashReport(values.inicio, values.fin);
        } else if (form.id === "password-form") {
            await api("/api/account/password", { method: "POST", body: JSON.stringify(values) });
            form.reset();
            message("Contraseña actualizada.");
        }
    } catch (error) { message(error.message, true); }
});

start();
