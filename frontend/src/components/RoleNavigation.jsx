import { useState } from "react";

import {
  USER_LINKS,
  ADMIN_LINKS,
  getAllowedPages,
  getDefaultPage,
} from "../utils/roleNavigation";

export default function RoleNavigation({
  user,
  page,
  cartCount = 0,
  notificationCount = 0,
  notificationCounterError = false,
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

  const safeNotificationCount =
    Number.isSafeInteger(notificationCount) &&
    notificationCount >= 0
      ? notificationCount
      : 0;

  const notificationCountLabel =
    notificationCounterError
      ? "?"
      : safeNotificationCount > 99
        ? "99+"
        : String(safeNotificationCount);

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
              aria-label={
                item.id === "notifications"
                  ? notificationCounterError
                    ? "Notificaciones, contador no disponible"
                    : `Notificaciones, ${safeNotificationCount} sin leer`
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
                {item.id === "notifications" &&
                  ` (${notificationCountLabel})`}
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
