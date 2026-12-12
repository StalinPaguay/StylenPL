import { useEffect, useState } from "react";
import { adminService } from "../services/adminService";

const PAGE_SIZE = 10;

const STATUSES = {
  disponible: {
    label: "Disponible",
    style: "admin-status-available",
  },
  reservado: {
    label: "Reservado",
    style: "admin-status-reserved",
  },
  intercambiado: {
    label: "Intercambiado",
    style: "admin-status-completed",
  },
  vendido: {
    label: "Vendido",
    style: "admin-status-completed",
  },
};

const MODES = {
  venta: "Venta",
  intercambio: "Intercambio",
  ambos: "Venta e intercambio",
};

const CONDITIONS = {
  nuevo: "Nuevo",
  como_nuevo: "Como nuevo",
  muy_bueno: "Muy bueno",
  bueno: "Bueno",
  aceptable: "Aceptable",
};

const moneyFormatter = new Intl.NumberFormat("es-EC", {
  style: "currency",
  currency: "USD",
});

function formatPrice(exchange) {
  if (exchange.mode === "intercambio") {
    return "Sin precio";
  }

  if (
    !Number.isSafeInteger(exchange.price_cents) ||
    exchange.price_cents < 1
  ) {
    return "No registrado";
  }

  return moneyFormatter.format(exchange.price_cents / 100);
}

function formatDate(value) {
  if (!value) {
    return "No registrada";
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "No disponible"
    : date.toLocaleString("es-EC");
}

export default function AdminExchangesPage({
  token,
  onNavigate,
}) {
  const [exchanges, setExchanges] = useState([]);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadExchanges() {
      setLoading(true);
      setError("");

      try {
        const data = await adminService.listExchanges(
          token,
          {
            status,
            skip: page * PAGE_SIZE,
            limit: PAGE_SIZE + 1,
          }
        );

        if (!Array.isArray(data)) {
          throw new Error(
            "Respuesta de publicaciones no válida."
          );
        }

        if (active) {
          setExchanges(data.slice(0, PAGE_SIZE));
          setHasNext(data.length > PAGE_SIZE);
        }
      } catch (err) {
        if (active) {
          setExchanges([]);
          setHasNext(false);
          setError(
            err.message ||
            "No se pudieron cargar las publicaciones."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadExchanges();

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

  function openModeration(exchange) {
    if (
      exchange.status !== "disponible" ||
      saving
    ) {
      return;
    }

    setSelected(exchange);
    setReason("");
    setActionError("");
    setSuccess("");
  }

  function closeModeration() {
    if (saving) {
      return;
    }

    setSelected(null);
    setReason("");
    setActionError("");
  }

  async function confirmModeration(event) {
    event.preventDefault();

    if (
      !selected ||
      saving ||
      selected.status !== "disponible"
    ) {
      return;
    }

    const cleanReason = reason.trim();

    if (
      cleanReason.length < 5 ||
      cleanReason.length > 300
    ) {
      setActionError(
        "El motivo debe tener entre 5 y 300 caracteres."
      );
      return;
    }

    setSaving(true);
    setActionError("");

    try {
      const result = await adminService.moderateExchange(
        token,
        selected.id,
        cleanReason
      );

      setSuccess(
        result.message ||
        "Publicación retirada correctamente."
      );

      setSelected(null);
      setReason("");
      setPage(0);
      setRevision((value) => value + 1);
    } catch (err) {
      setActionError(
        err.message ||
        "No se pudo moderar la publicación."
      );
    } finally {
      setSaving(false);
    }
  }

  const actionOpen = Boolean(selected);

  return (
    <main className="admin-dashboard admin-management">
      <header className="admin-dashboard-hero">
        <div>
          <span className="admin-eyebrow">
            Administración de StylenPL
          </span>

          <h1>Moderación de publicaciones</h1>

          <p>
            Supervisa las publicaciones de intercambio
            y gestiona el cumplimiento de las normas
            de la plataforma.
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
          disabled={saving}
          onClick={() => onNavigate("admin-dashboard")}
        >
          Volver al panel
        </button>

        <button
          type="button"
          className="admin-refresh-button"
          disabled={loading || actionOpen}
          onClick={() => setRevision((value) => value + 1)}
        >
          Actualizar publicaciones
        </button>
      </div>

      {success && (
        <div className="admin-success" role="status">
          {success}
        </div>
      )}

      <section className="admin-management-card">
        <h2>Publicaciones registradas</h2>

        <div className="admin-filters">
          <label>
            Estado de publicación

            <select
              value={status}
              onChange={changeStatus}
              disabled={loading || actionOpen}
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
              disabled={loading || actionOpen}
              onClick={clearFilters}
            >
              Limpiar filtro
            </button>
          </div>
        </div>

        {loading && (
          <p className="admin-loading" role="status">
            Cargando publicaciones...
          </p>
        )}

        {error && (
          <div className="admin-error" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && exchanges.length === 0 && (
          <p className="admin-empty">
            No se encontraron publicaciones
            con este estado.
          </p>
        )}

        {!loading && !error && exchanges.length > 0 && (
          <div
            className="admin-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Publicaciones de intercambio"
          >
            <table className="admin-table">
              <caption>
                Publicaciones de intercambio de StylenPL
              </caption>

              <thead>
                <tr>
                  <th scope="col">Publicación</th>
                  <th scope="col">Descripción</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Modalidad</th>
                  <th scope="col">Precio USD</th>
                  <th scope="col">Condición</th>
                  <th scope="col">Propietario (ID)</th>
                  <th scope="col">Prenda (ID)</th>
                  <th scope="col">Fecha de registro</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>

              <tbody>
                {exchanges.map((exchange) => {
                  const state = STATUSES[exchange.status];

                  return (
                    <tr key={exchange.id}>
                      <td>{exchange.title}</td>

                      <td>{exchange.description}</td>

                      <td>
                        <span
                          className={
                            `admin-status ${
                              state?.style ||
                              "admin-status-cancelled"
                            }`
                          }
                        >
                          {state?.label || exchange.status}
                        </span>
                      </td>

                      <td>
                        {MODES[exchange.mode] || "No registrada"}
                      </td>

                      <td>{formatPrice(exchange)}</td>

                      <td>
                        {CONDITIONS[exchange.condition] || "No registrada"}
                      </td>

                      <td>
                        <code>{exchange.owner_id}</code>
                      </td>

                      <td>
                        <code>{exchange.clothing_id}</code>
                      </td>

                      <td>
                        {formatDate(exchange.created_at)}
                      </td>

                      <td>
                        {exchange.status === "disponible" ? (
                          <button
                            type="button"
                            className="admin-danger-button"
                            disabled={actionOpen || saving}
                            onClick={() =>
                              openModeration(exchange)
                            }
                          >
                            Moderar
                          </button>
                        ) : (
                          <span className="admin-protected-label">
                            Publicación protegida
                          </span>
                        )}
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
          aria-label="Paginación de publicaciones"
        >
          <button
            type="button"
            className="admin-refresh-button"
            disabled={page === 0 || loading || actionOpen}
            onClick={() => setPage((value) => value - 1)}
          >
            Anterior
          </button>

          <span>Página {page + 1}</span>

          <button
            type="button"
            className="admin-refresh-button"
            disabled={!hasNext || loading || actionOpen}
            onClick={() => setPage((value) => value + 1)}
          >
            Siguiente
          </button>
        </nav>
      </section>

      {selected && (
        <section
          className="admin-confirmation-card"
          aria-labelledby="admin-moderation-title"
        >
          <h2 id="admin-moderation-title">
            Confirmar moderación
          </h2>

          <p>
            Publicación seleccionada:
            {" "}
            <strong>{selected.title}</strong>
          </p>

          <p>{selected.description}</p>

          <div className="admin-error">
            <strong>Esta acción es irreversible.</strong>

            <p>
              Se retirará la publicación y se
              rechazarán sus solicitudes pendientes.
              La prenda original se conservará.
            </p>

            <p>
              La acción y su motivo quedarán
              registrados en el historial de auditoría.
            </p>
          </div>

          <form onSubmit={confirmModeration}>
            <label htmlFor="admin-moderation-reason">
              Motivo obligatorio
            </label>

            <textarea
              id="admin-moderation-reason"
              value={reason}
              minLength={5}
              maxLength={300}
              rows={4}
              required
              autoFocus
              disabled={saving}
              onChange={(event) =>
                setReason(event.target.value)
              }
              placeholder="Describe el motivo de la moderación."
            />

            <small>{reason.length}/300 caracteres</small>

            {actionError && (
              <div className="admin-error" role="alert">
                {actionError}
              </div>
            )}

            <div className="admin-confirmation-actions">
              <button
                type="button"
                className="admin-refresh-button"
                disabled={saving}
                onClick={closeModeration}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="admin-danger-button"
                disabled={
                  saving ||
                  reason.trim().length < 5
                }
              >
                {saving
                  ? "Procesando..."
                  : "Retirar publicación"}
              </button>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
