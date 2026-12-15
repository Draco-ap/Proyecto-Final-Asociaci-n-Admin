function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({
      error: "La sesión terminó o los datos de acceso no son correctos.",
    });
  }
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user) return res.status(401).json({ error: "La sesión terminó." });
    if (req.session.user.rol !== role) {
      return res.status(403).json({ error: "No tiene permisos para realizar esta acción." });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
