export const USER_LINKS = [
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
    id: "sustainability",
    label: "Sostenibilidad",
    icon: "\u267B",
  },
  {
    id: "ratings",
    label: "Mis calificaciones",
    icon: "\u2605",
  },
  {
    id: "notifications",
    label: "Notificaciones",
    icon: "\u{1F514}",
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

export const ADMIN_LINKS = [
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
    id: "admin-commerce",
    label: "Comercio",
    icon: "\u{1F6CD}",
  },
  {
    id: "admin-commerce-dashboard",
    label: "Estadísticas",
    icon: "\u{1F4CA}",
  },
  {
    id: "admin-ratings",
    label: "Calificaciones",
    icon: "\u2605",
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
