import { useState } from "react";

const USER_LINKS = [
  {
    id: "dashboard",
    label: "Inicio",
    icon: "\u{1F3E0}",
  },
  {
    id: "wardrobe",
    label: "Mi armario",
    icon: "\u{1F455}",
  },
  {
    id: "marketplace",
    label: "Marketplace",
    icon: "\u{1F6CD}",
  },
  {
    id: "favorites",
    label: "Mis favoritos",
    icon: "\u{2665}",
  },
  {
    id: "cart",
    label: "Mi carrito",
    icon: "\u{1F6D2}",
  },
  {
    id: "checkout",
    label: "Compra y recuperación",
    icon: "\u{1F4B3}",
  },
  {
    id: "orders",
    label: "Compras y ventas",
    icon: "\u{1F4E6}",
  },
  {
    id: "exchanges",
    label: "Intercambios",
    icon: "\u{1F504}",
  },
  {
    id: "profile",
    label: "Mi perfil",
    icon: "\u{1F464}",
  },
];

const ADMIN_LINKS = [
  {
    id: "admin-dashboard",
    label: "Panel administrativo",
    icon: "\u{1F4CA}",
  },
  {
    id: "admin-users",
    label: "Gestión de usuarios",
    icon: "\u{1F465}",
  },
  {
    id: "admin-clothing",
    label: "Prendas registradas",
    icon: "\u{1F455}",
  },
  {
    id: "admin-exchanges",
    label: "Moderación",
    icon: "\u{1F6E1}",
  },
  {
    id: "admin-requests",
    label: "Solicitudes",
    icon: "\u{1F504}",
  },
  {
    id: "admin-audit",
    label: "Auditoría",
    icon: "\u{1F4CB}",
  },
  {
    id: "profile",
    label: "Mi perfil",
    icon: "\u{1F464}",
  },
];

export function getAllowedPages(role) {
  if (role === "admin") {
    return ADMIN_LINKS.map((item) => item.id);
  }

  if (role === "user") {
    return USER_LINKS.map((item) => item.id);
  }

  return [];
}

export function getDefaultPage(role) {
  if (role === "admin") {
    return "admin-dashboard";
  }

  if (role === "user") {
    return "dashboard";
  }

  return null;
}

export default function RoleNavigation({
  user,
  page,
  cartCount = 0,
  onNavigate,
  onLogout,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  if (
    !user ||
    user.is_active !== true ||
    !["user", "admin"].includes(user.role)
  ) {
    return null;
  }

  const isAdmin = user.role === "admin";

  const links = isAdmin
    ? ADMIN_LINKS
    : USER_LINKS;

  const defaultPage = getDefaultPage(user.role);

  function navigate(target) {
    if (!getAllowedPages(user.role).includes(target)) {
      return;
    }

    setMenuOpen(false);
    onNavigate(target);
  }

  function logout() {
    setMenuOpen(false);
    onLogout();
  }

  return (
    <header
      className={
        `role-navigation ${
          isAdmin
            ? "role-navigation-admin"
            : "role-navigation-user"
        }`
      }
    >
      <div className="role-navigation-inner">
        <div className="role-navigation-heading">
          <button
            type="button"
            className="role-navigation-brand"
            onClick={() => navigate(defaultPage)}
            aria-label="Ir al inicio de StylenPL"
          >
            <span aria-hidden="true">
              {"♻"}
            </span>

            <span>StylenPL</span>
          </button>

          <div className="role-navigation-identity">
            <span className="role-navigation-name">
              {user.name}
            </span>

            <span className="role-navigation-badge">
              {isAdmin ? "ADMIN" : "USER"}
            </span>
          </div>

          <button
            type="button"
            className="role-navigation-toggle"
            aria-expanded={menuOpen}
            aria-controls="role-navigation-menu"
            onClick={() =>
              setMenuOpen((value) => !value)
            }
          >
            {menuOpen
              ? "Cerrar menú"
              : "Abrir menú"}
          </button>
        </div>

        <nav
          id="role-navigation-menu"
          aria-label={
            isAdmin
              ? "Navegación administrativa"
              : "Navegación personal"
          }
          className={
            `role-navigation-menu ${
              menuOpen ? "is-open" : ""
            }`
          }
        >
          {links.map((item) => (
            <button
              type="button"
              key={item.id}
              className={
                `role-navigation-link ${
                  (page === item.id ||
                    (page === 'checkout-success' &&
                      item.id === 'checkout'))
                    ? "is-active"
                    : ""
                }`
              }
              aria-current={
                page === item.id
                  ? "page"
                  : undefined
              }
              onClick={() => navigate(item.id)}
            >
              <span aria-hidden="true">
                {item.icon}
              </span>

              <span>
                {item.label}
                {item.id === "cart" &&
                  ` (${cartCount})`}
              </span>
            </button>
          ))}

          <button
            type="button"
            className="role-navigation-logout"
            onClick={logout}
          >
            <span aria-hidden="true">
              {"\u{1F6AA}"}
            </span>

            Cerrar sesión
          </button>
        </nav>
      </div>
    </header>
  );
}
