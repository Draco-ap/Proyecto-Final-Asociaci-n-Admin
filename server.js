require("dotenv").config();

const path = require("path");
const express = require("express");
const session = require("express-session");

const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const memberRoutes = require("./routes/member");

const app = express();
const port = Number(process.env.PORT) || 5173;

app.use(express.json());
app.use(session({
  name: "ControlAsociacion.Session",
  secret: process.env.SESSION_SECRET || "clave-local-desarrollo",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: false,
    maxAge: 8 * 60 * 60 * 1000,
  },
}));

app.use("/api", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/member", memberRoutes);

app.use(express.static(path.join(__dirname, "public")));
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).json({
    error: "Ocurrió un error interno. Verifique la conexión y los registros del servidor.",
  });
});

app.listen(port, () => {
  console.log(`ControlAsociacion ejecutándose en http://localhost:${port}`);
});
