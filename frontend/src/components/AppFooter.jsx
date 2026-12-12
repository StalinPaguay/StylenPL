import { getAllowedPages } from "../utils/roleNavigation";

const USER_LINKS = [
  { id: "dashboard", label: "Inicio" },
  { id: "wardrobe", label: "Mi armario" },
  { id: "marketplace", label: "Marketplace" },
  { id: "sustainability", label: "Sostenibilidad" },
  { id: "ratings", label: "Mis calificaciones" },
  { id: "notifications", label: "Notificaciones" },
  { id: "favorites", label: "Mis favoritos" },
  { id: "cart", label: "Mi carrito" },
  { id: "checkout", label: "Compra y recuperación" },
  { id: "orders", label: "Compras y ventas" },
  { id: "exchanges", label: "Intercambios" },
  { id: "profile", label: "Mi perfil" },
];

const ADMIN_LINKS = [
  {
    id: "admin-dashboard",
    label: "Panel administrativo",
  },
  {
    id: "admin-users",
    label: "Usuarios",
  },
  {
    id: "admin-clothing",
    label: "Prendas",
  },
  {
    id: "admin-exchanges",
    label: "Moderación",
  },
  {
    id: "admin-requests",
    label: "Solicitudes",
  },
  { id: "admin-commerce", label: "Comercio" },
  {
    id: "admin-commerce-dashboard",
    label: "Estadísticas comerciales",
  },
  { id: "admin-ratings", label: "Calificaciones" },
  {
    id: "admin-audit",
    label: "Auditoría",
  },
  {
    id: "profile",
    label: "Mi perfil",
  },
];

function AppFooter({
  role,
  onNavigate,
  onLogout,
}) {
  const isAdmin = role === "admin";

  const allowedPages = getAllowedPages(role);

  const links = (
    isAdmin ? ADMIN_LINKS : USER_LINKS
  ).filter((item) =>
    allowedPages.includes(item.id)
  );

  return (
    <footer
      className={
        `app-footer ${
          isAdmin
            ? "app-footer-admin"
            : "app-footer-user"
        }`
      }
    >
      <div className="app-footer-inner">
        <div className="app-footer-brand">
          <strong>
            {"✳"} StylenPL
          </strong>

          {isAdmin && (
            <span className="footer-admin-label">
              ADMIN
            </span>
          )}

          <p>
            {isAdmin
              ? "Gestión y supervisión responsable de la plataforma."
              : "Renueva tu estilo. Reutiliza la moda."}
          </p>
        </div>

        <nav
          className="app-footer-links"
          aria-label="Navegación del pie de página"
        >
          {links.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          ))}

          {allowedPages.length > 0 && (
            <button
              type="button"
              onClick={onLogout}
            >
              Cerrar sesión
            </button>
          )}
        </nav>

        <div className="app-footer-bottom">
          <small>
            {"©"} {new Date().getFullYear()} StylenPL.
          </small>

          <small>
            {isAdmin
              ? "Administración de la plataforma."
              : "Moda circular y consumo responsable."}
          </small>
        </div>
      </div>

      <div className="footer-photo-credits">
        <a
          href="/creditos.html"
          target="_blank"
          rel="noopener noreferrer"
        >
          Créditos fotográficos
        </a>
      </div>
    </footer>
  );
}

export default AppFooter;
