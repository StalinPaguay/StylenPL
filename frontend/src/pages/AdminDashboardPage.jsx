import { useEffect, useState } from "react";
import { adminService } from "../services/adminService";

const numberFormat = new Intl.NumberFormat("es-EC");

function StatCard({ label, value, icon }) {
  return (
    <article className="admin-stat-card">
      <span className="admin-stat-icon" aria-hidden="true">
        {icon}
      </span>
      <strong>{numberFormat.format(value ?? 0)}</strong>
      <span>{label}</span>
    </article>
  );
}

function StatusChart({ title, items, total }) {
  return (
    <section className="admin-chart-card">
      <h2>{title}</h2>

      {items.map((item) => {
        const percentage = total > 0
          ? Math.min(100, (item.value / total) * 100)
          : 0;

        return (
          <div className="admin-chart-item" key={item.label}>
            <div className="admin-chart-label">
              <span>{item.label}</span>
              <strong>{numberFormat.format(item.value)}</strong>
            </div>

            <div
              className="admin-chart-track"
              role="progressbar"
              aria-label={item.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(percentage)}
            >
              <div
                className={`admin-chart-fill ${item.color}`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        );
      })}
    </section>
  );
}

export default function AdminDashboardPage({
  token,
  onNavigate,
}) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError("");

      try {
        const data = await adminService.dashboard(token);

        if (active) {
          setStats(data);
          setUpdatedAt(new Date());
        }
      } catch (err) {
        if (active) {
          setError(
            err.message ||
            "No se pudieron cargar las estadísticas."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, [token, revision]);

  const shortcuts = [
    {
      page: "admin-users",
      title: "Gestión de usuarios",
      description: "Supervisa y administra las cuentas.",
      icon: "\u{1F465}",
    },
    {
      page: "admin-clothing",
      title: "Prendas registradas",
      description: "Consulta el inventario de la plataforma.",
      icon: "\u{1F455}",
    },
    {
      page: "admin-exchanges",
      title: "Publicaciones",
      description: "Supervisa y modera las publicaciones.",
      icon: "\u{1F4CB}",
    },
    {
      page: "admin-requests",
      title: "Solicitudes",
      description: "Consulta el estado de los intercambios.",
      icon: "\u{1F504}",
    },
    {
      page: "admin-audit",
      title: "Historial de auditoría",
      description: "Consulta las acciones administrativas.",
      icon: "\u{1F6E1}",
    },
  ];

  return (
    <main className="admin-dashboard">
      <header className="admin-dashboard-hero">
        <div>
          <span className="admin-eyebrow">
            Administración de StylenPL
          </span>

          <h1>Panel administrativo</h1>

          <p>
            Supervisa la actividad y gestiona la plataforma
            desde un solo lugar.
          </p>
        </div>

        <span className="admin-role-label">
          ADMIN
        </span>
      </header>

      <div className="admin-dashboard-toolbar">
        <div>
          <h2>Resumen de la plataforma</h2>

          {updatedAt && (
            <small>
              Actualizado: {updatedAt.toLocaleString("es-EC")}
            </small>
          )}
        </div>

        <button
          type="button"
          className="admin-refresh-button"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          {loading ? "Actualizando..." : "Actualizar datos"}
        </button>
      </div>

      {loading && (
        <p className="admin-loading" role="status">
          Cargando estadísticas administrativas...
        </p>
      )}

      {error && (
        <div className="admin-error" role="alert">
          {error}
        </div>
      )}

      {stats && (
        <>
          <section
            className="admin-stats-grid"
            aria-label="Indicadores generales"
          >
            <StatCard
              label="Usuarios registrados"
              value={stats.total_users}
              icon={"\u{1F465}"}
            />

            <StatCard
              label="Usuarios activos"
              value={stats.active_users}
              icon={"✔"}
            />

            <StatCard
              label="Usuarios bloqueados o inactivos"
              value={stats.inactive_users}
              icon={"\u{1F512}"}
            />

            <StatCard
              label="Administradores"
              value={stats.total_admins}
              icon={"\u{1F6E1}"}
            />

            <StatCard
              label="Prendas registradas"
              value={stats.total_clothing}
              icon={"\u{1F455}"}
            />

            <StatCard
              label="Publicaciones"
              value={stats.total_exchanges}
              icon={"\u{1F4CB}"}
            />

            <StatCard
              label="Solicitudes"
              value={stats.total_requests}
              icon={"\u{1F504}"}
            />

            <StatCard
              label="Intercambios completados"
              value={stats.completed_exchanges}
              icon={"\u{1F91D}"}
            />

            <StatCard
              label="Publicaciones vendidas"
              value={stats.sold_exchanges}
              icon={"\u{1F6CD}"}
            />
          </section>

          <div className="admin-charts-grid">
            <StatusChart
              title="Estado de publicaciones"
              total={stats.total_exchanges}
              items={[
                {
                  label: "Disponibles",
                  value: stats.available_exchanges,
                  color: "admin-color-green",
                },
                {
                  label: "Reservadas",
                  value: stats.reserved_exchanges,
                  color: "admin-color-amber",
                },
                {
                  label: "Intercambiadas",
                  value: stats.completed_exchanges,
                  color: "admin-color-dark",
                },
                {
                  label: "Vendidas",
                  value: stats.sold_exchanges,
                  color: "admin-color-dark",
                },
              ]}
            />

            <StatusChart
              title="Estado de solicitudes"
              total={stats.total_requests}
              items={[
                {
                  label: "Pendientes",
                  value: stats.pending_requests,
                  color: "admin-color-amber",
                },
                {
                  label: "Aceptadas",
                  value: stats.accepted_requests,
                  color: "admin-color-green",
                },
                {
                  label: "Rechazadas",
                  value: stats.rejected_requests,
                  color: "admin-color-red",
                },
                {
                  label: "Canceladas",
                  value: stats.cancelled_requests,
                  color: "admin-color-gray",
                },
              ]}
            />
          </div>
        </>
      )}

      <section className="admin-shortcuts-section">
        <h2>Módulos administrativos</h2>

        <div className="admin-shortcuts-grid">
          {shortcuts.map((item) => (
            <button
              type="button"
              className="admin-shortcut-card"
              key={item.page}
              onClick={() => onNavigate(item.page)}
            >
              <span aria-hidden="true">
                {item.icon}
              </span>

              <strong>{item.title}</strong>

              <small>{item.description}</small>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
