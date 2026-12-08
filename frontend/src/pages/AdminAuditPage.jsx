import { useEffect, useState } from "react";
import { adminService } from "../services/adminService";

const PAGE_SIZE = 10;

const ACTIONS = {
  user_blocked: {
    label: "Usuario bloqueado",
    style: "admin-status-blocked",
  },
  user_activated: {
    label: "Usuario reactivado",
    style: "admin-status-active",
  },
  exchange_moderated: {
    label: "Publicación moderada",
    style: "admin-status-pending",
  },
};

const RESOURCE_TYPES = {
  user: "Usuario",
  exchange: "Publicación",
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

export default function AdminAuditPage({
  token,
  onNavigate,
}) {
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadAuditLogs() {
      setLoading(true);
      setError("");

      try {
        const data = await adminService.listAuditLogs(
          token,
          {
            skip: page * PAGE_SIZE,
            limit: PAGE_SIZE + 1,
          }
        );

        if (!Array.isArray(data)) {
          throw new Error(
            "Respuesta de auditoría no válida."
          );
        }

        if (active) {
          setLogs(data.slice(0, PAGE_SIZE));
          setHasNext(data.length > PAGE_SIZE);
          setUpdatedAt(new Date());
        }
      } catch (err) {
        if (active) {
          setLogs([]);
          setHasNext(false);
          setError(
            err.message ||
            "No se pudo cargar el historial de auditoría."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadAuditLogs();

    return () => {
      active = false;
    };
  }, [token, page, revision]);

  function refreshLogs() {
    setPage(0);
    setRevision((value) => value + 1);
  }

  return (
    <main className="admin-dashboard admin-management">
      <header className="admin-dashboard-hero">
        <div>
          <span className="admin-eyebrow">
            Administración de StylenPL
          </span>

          <h1>Historial de auditoría</h1>

          <p>
            Consulta las acciones administrativas,
            sus responsables y los motivos registrados.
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
          onClick={refreshLogs}
        >
          Actualizar historial
        </button>
      </div>

      <section className="admin-management-card">
        <h2>Registro de actividad administrativa</h2>

        {updatedAt && (
          <p className="admin-protected-label">
            Última consulta:
            {" "}
            {updatedAt.toLocaleString("es-EC")}
          </p>
        )}

        <p>
          Este historial permite supervisar las acciones
          de bloqueo, reactivación y moderación
          realizadas por los administradores.
        </p>

        {loading && (
          <p className="admin-loading" role="status">
            Cargando historial de auditoría...
          </p>
        )}

        {error && (
          <div className="admin-error" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && logs.length === 0 && (
          <div className="admin-empty">
            <span
              aria-hidden="true"
              style={{ fontSize: "2rem" }}
            >
              {"\u{1F4CB}"}
            </span>

            <h3>
              {page === 0
                ? "No hay acciones administrativas registradas."
                : "No hay registros en esta página."}
            </h3>

            <p>
              Las acciones administrativas registradas
              aparecerán en este historial.
            </p>
          </div>
        )}

        {!loading && !error && logs.length > 0 && (
          <div
            className="admin-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Historial de auditoría"
          >
            <table className="admin-table">
              <caption>
                Acciones administrativas registradas
                en StylenPL
              </caption>

              <thead>
                <tr>
                  <th scope="col">Acción</th>
                  <th scope="col">Administrador (ID)</th>
                  <th scope="col">Tipo de recurso</th>
                  <th scope="col">Recurso (ID)</th>
                  <th scope="col">Motivo</th>
                  <th scope="col">Fecha y hora</th>
                  <th scope="col">Registro (ID)</th>
                </tr>
              </thead>

              <tbody>
                {logs.map((log) => {
                  const action = ACTIONS[log.action];

                  return (
                    <tr key={log.id}>
                      <td>
                        <span
                          className={
                            `admin-status ${
                              action?.style ||
                              "admin-status-cancelled"
                            }`
                          }
                        >
                          {action?.label || log.action}
                        </span>
                      </td>

                      <td>
                        <code>{log.admin_id}</code>
                      </td>

                      <td>
                        {RESOURCE_TYPES[log.resource_type] ||
                          log.resource_type}
                      </td>

                      <td>
                        <code>{log.resource_id}</code>
                      </td>

                      <td>
                        {log.reason || "Sin motivo registrado"}
                      </td>

                      <td>
                        {formatDate(log.created_at)}
                      </td>

                      <td>
                        <code>{log.id}</code>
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
          aria-label="Paginación de auditoría"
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

      <section className="admin-management-card">
        <h2>Tipos de acciones administrativas</h2>

        <div className="admin-stats-grid">
          {Object.entries(ACTIONS).map(
            ([value, action]) => (
              <article
                className="admin-stat-card"
                key={value}
              >
                <span
                  className={
                    `admin-status ${action.style}`
                  }
                >
                  {action.label}
                </span>

                <code>{value}</code>
              </article>
            )
          )}
        </div>

        <p className="admin-protected-label">
          Historial de solo lectura. La interfaz no
          permite modificar ni eliminar registros
          de auditoría.
        </p>
      </section>
    </main>
  );
}
