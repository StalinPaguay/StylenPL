import { useEffect, useState } from "react";
import { adminService } from "../services/adminService";

const PAGE_SIZE = 10;

const STATUSES = {
  pendiente: {
    label: "Pendiente",
    style: "admin-status-pending",
  },
  aceptada: {
    label: "Aceptada",
    style: "admin-status-accepted",
  },
  rechazada: {
    label: "Rechazada",
    style: "admin-status-rejected",
  },
  cancelada: {
    label: "Cancelada",
    style: "admin-status-cancelled",
  },
};

function formatDate(value) {
  if (!value) {
    return "No registrada";
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "No disponible"
    : date.toLocaleString("es-EC");
}

export default function AdminRequestsPage({
  token,
  onNavigate,
}) {
  const [requests, setRequests] = useState([]);
  const [stats, setStats] = useState(null);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadStatistics() {
      setStatsError("");

      try {
        const data = await adminService.dashboard(token);

        if (active) {
          setStats(data);
        }
      } catch (err) {
        if (active) {
          setStats(null);
          setStatsError(
            err.message ||
            "No se pudieron cargar los indicadores."
          );
        }
      }
    }

    loadStatistics();

    return () => {
      active = false;
    };
  }, [token, revision]);

  useEffect(() => {
    let active = true;

    async function loadRequests() {
      setLoading(true);
      setError("");

      try {
        const data = await adminService.listRequests(
          token,
          {
            status,
            skip: page * PAGE_SIZE,
            limit: PAGE_SIZE + 1,
          }
        );

        if (!Array.isArray(data)) {
          throw new Error(
            "Respuesta de solicitudes no válida."
          );
        }

        if (active) {
          setRequests(data.slice(0, PAGE_SIZE));
          setHasNext(data.length > PAGE_SIZE);
        }
      } catch (err) {
        if (active) {
          setRequests([]);
          setHasNext(false);
          setError(
            err.message ||
            "No se pudieron cargar las solicitudes."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRequests();

    return () => {
      active = false;
    };
  }, [token, status, page, revision]);

  function changeStatus(event) {
    setStatus(event.target.value);
    setPage(0);
  }

  function clearFilters() {
    setStatus("");
    setPage(0);
  }

  const indicators = stats
    ? [
        {
          label: "Pendientes",
          value: stats.pending_requests,
          icon: "\u{23F3}",
        },
        {
          label: "Aceptadas",
          value: stats.accepted_requests,
          icon: "✔",
        },
        {
          label: "Rechazadas",
          value: stats.rejected_requests,
          icon: "✖",
        },
        {
          label: "Canceladas",
          value: stats.cancelled_requests,
          icon: "\u{1F6AB}",
        },
      ]
    : [];

  return (
    <main className="admin-dashboard admin-management">
      <header className="admin-dashboard-hero">
        <div>
          <span className="admin-eyebrow">
            Administración de StylenPL
          </span>

          <h1>Solicitudes de intercambio</h1>

          <p>
            Supervisa las solicitudes y el estado
            de los intercambios entre usuarios.
          </p>
        </div>

        <span className="admin-role-label">
          ADMIN
        </span>
      </header>

      <div className="admin-dashboard-toolbar">
        <button
          type="button"
          className="admin-refresh-button"
          onClick={() => onNavigate("admin-dashboard")}
        >
          Volver al panel
        </button>

        <button
          type="button"
          className="admin-refresh-button"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          Actualizar solicitudes
        </button>
      </div>

      {statsError && (
        <div className="admin-error" role="alert">
          {statsError}
        </div>
      )}

      {stats && (
        <section
          className="admin-stats-grid"
          aria-label="Indicadores generales de solicitudes"
        >
          {indicators.map((item) => (
            <article
              className="admin-stat-card"
              key={item.label}
            >
              <span
                className="admin-stat-icon"
                aria-hidden="true"
              >
                {item.icon}
              </span>

              <strong>{item.value}</strong>

              <span>{item.label}</span>
            </article>
          ))}
        </section>
      )}

      <section className="admin-management-card">
        <h2>Historial de solicitudes</h2>

        <div className="admin-filters">
          <label>
            Estado de solicitud

            <select
              value={status}
              onChange={changeStatus}
              disabled={loading}
            >
              <option value="">
                Todos los estados
              </option>

              {Object.entries(STATUSES).map(
                ([value, item]) => (
                  <option key={value} value={value}>
                    {item.label}
                  </option>
                )
              )}
            </select>
          </label>

          <div className="admin-filter-actions">
            <button
              type="button"
              className="admin-refresh-button"
              disabled={loading}
              onClick={clearFilters}
            >
              Limpiar filtro
            </button>
          </div>
        </div>

        {loading && (
          <p className="admin-loading" role="status">
            Cargando solicitudes de intercambio...
          </p>
        )}

        {error && (
          <div className="admin-error" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && requests.length === 0 && (
          <p className="admin-empty">
            No se encontraron solicitudes
            con este estado.
          </p>
        )}

        {!loading && !error && requests.length > 0 && (
          <div
            className="admin-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Solicitudes de intercambio"
          >
            <table className="admin-table">
              <caption>
                Solicitudes registradas en StylenPL
              </caption>

              <thead>
                <tr>
                  <th scope="col">Solicitud (ID)</th>
                  <th scope="col">Publicación (ID)</th>
                  <th scope="col">Solicitante (ID)</th>
                  <th scope="col">Propietario (ID)</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Fecha de registro</th>
                </tr>
              </thead>

              <tbody>
                {requests.map((request) => {
                  const state = STATUSES[request.status];

                  return (
                    <tr key={request.id}>
                      <td>
                        <code>{request.id}</code>
                      </td>

                      <td>
                        <code>{request.exchange_id}</code>
                      </td>

                      <td>
                        <code>{request.requester_id}</code>
                      </td>

                      <td>
                        <code>{request.owner_id}</code>
                      </td>

                      <td>
                        <span
                          className={
                            `admin-status ${
                              state?.style ||
                              "admin-status-cancelled"
                            }`
                          }
                        >
                          {state?.label || request.status}
                        </span>
                      </td>

                      <td>
                        {formatDate(request.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <nav
          className="admin-pagination"
          aria-label="Paginación de solicitudes"
        >
          <button
            type="button"
            className="admin-refresh-button"
            disabled={page === 0 || loading}
            onClick={() => setPage((value) => value - 1)}
          >
            Anterior
          </button>

          <span>Página {page + 1}</span>

          <button
            type="button"
            className="admin-refresh-button"
            disabled={!hasNext || loading}
            onClick={() => setPage((value) => value + 1)}
          >
            Siguiente
          </button>
        </nav>
      </section>

      <p className="admin-protected-label">
        Módulo de supervisión de solo lectura.
        Las decisiones sobre las solicitudes corresponden
        a los usuarios participantes, salvo las acciones
        de moderación autorizadas.
      </p>
    </main>
  );
}
