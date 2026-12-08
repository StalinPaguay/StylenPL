import { useEffect, useState } from "react";
import { adminService } from "../services/adminService";

const PAGE_SIZE = 10;

export default function AdminUsersPage({ token, onNavigate }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [filters, setFilters] = useState({});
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

    async function loadUsers() {
      setLoading(true);
      setError("");

      try {
        const data = await adminService.listUsers(token, {
          ...filters,
          skip: page * PAGE_SIZE,
          limit: PAGE_SIZE + 1,
        });

        if (!Array.isArray(data)) {
          throw new Error("Respuesta de usuarios no valida.");
        }

        if (active) {
          setHasNext(data.length > PAGE_SIZE);
          setUsers(data.slice(0, PAGE_SIZE));
        }
      } catch (err) {
        if (active) {
          setUsers([]);
          setHasNext(false);
          setError(
            err.message || "No se pudieron cargar los usuarios."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadUsers();

    return () => {
      active = false;
    };
  }, [token, filters, page, revision]);

  function applyFilters(event) {
    event.preventDefault();

    setPage(0);
    setFilters({
      search: search.trim(),
      role,
      is_active: status,
    });
  }

  function clearFilters() {
    setSearch("");
    setRole("");
    setStatus("");
    setPage(0);
    setFilters({});
  }

  function openAction(user) {
    if (user.role !== "user") {
      return;
    }

    setSelected(user);
    setReason("");
    setActionError("");
    setSuccess("");
  }

  function closeAction() {
    if (saving) {
      return;
    }

    setSelected(null);
    setReason("");
    setActionError("");
  }

  async function confirmAction(event) {
    event.preventDefault();

    if (!selected || saving || selected.role !== "user") {
      return;
    }

    const cleanReason = reason.trim();

    if (cleanReason.length < 5 || cleanReason.length > 300) {
      setActionError(
        "El motivo debe tener entre 5 y 300 caracteres."
      );
      return;
    }

    setSaving(true);
    setActionError("");

    try {
      const result = await adminService.updateUserStatus(
        token,
        selected.id,
        !selected.is_active,
        cleanReason
      );

      setSuccess(
        result.message || "Estado de la cuenta actualizado."
      );

      setSelected(null);
      setReason("");
      setPage(0);
      setRevision((value) => value + 1);
    } catch (err) {
      setActionError(
        err.message || "No se pudo actualizar la cuenta."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="admin-dashboard admin-management">
      <header className="admin-dashboard-hero">
        <div>
          <span className="admin-eyebrow">
            Administración de StylenPL
          </span>

          <h1>Gestión de usuarios</h1>

          <p>
            Consulta las cuentas y administra su acceso
            a la plataforma.
          </p>
        </div>

        <span className="admin-role-label">ADMIN</span>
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
          disabled={loading || saving}
          onClick={() => setRevision((value) => value + 1)}
        >
          Actualizar usuarios
        </button>
      </div>

      {success && (
        <div className="admin-success" role="status">
          {success}
        </div>
      )}

      <section className="admin-management-card">
        <h2>Usuarios registrados</h2>

        <form
          className="admin-filters"
          onSubmit={applyFilters}
        >
          <label>
            Buscar usuario

            <input
              type="search"
              value={search}
              maxLength={100}
              placeholder="Nombre o correo"
              disabled={saving}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label>
            Rol

            <select
              value={role}
              disabled={saving}
              onChange={(event) => setRole(event.target.value)}
            >
              <option value="">Todos los roles</option>
              <option value="user">Usuario</option>
              <option value="admin">Administrador</option>
            </select>
          </label>

          <label>
            Estado

            <select
              value={status}
              disabled={saving}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">Todos los estados</option>
              <option value="true">Activo</option>
              <option value="false">Bloqueado o inactivo</option>
            </select>
          </label>

          <div className="admin-filter-actions">
            <button
              type="submit"
              className="admin-primary-button"
              disabled={loading || saving}
            >
              Buscar
            </button>

            <button
              type="button"
              className="admin-refresh-button"
              disabled={saving}
              onClick={clearFilters}
            >
              Limpiar
            </button>
          </div>
        </form>

        {loading && (
          <p className="admin-loading" role="status">
            Cargando usuarios...
          </p>
        )}

        {error && (
          <div className="admin-error" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && users.length === 0 && (
          <p className="admin-empty">
            No se encontraron usuarios con estos filtros.
          </p>
        )}

        {!loading && !error && users.length > 0 && (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <caption>
                Usuarios registrados en StylenPL
              </caption>

              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>

              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>

                    <td>
                      <span className="admin-table-role">
                        {user.role.toUpperCase()}
                      </span>
                    </td>

                    <td>
                      <span
                        className={
                          user.is_active
                            ? "admin-status admin-status-active"
                            : "admin-status admin-status-blocked"
                        }
                      >
                        {user.is_active ? "Activo" : "Inactivo"}
                      </span>
                    </td>

                    <td>
                      {user.role === "admin" ? (
                        <span className="admin-protected-label">
                          Cuenta protegida
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={saving || Boolean(selected)}
                          className={
                            user.is_active
                              ? "admin-danger-button"
                              : "admin-primary-button"
                          }
                          onClick={() => openAction(user)}
                        >
                          {user.is_active ? "Bloquear" : "Reactivar"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <nav
          className="admin-pagination"
          aria-label="Paginación de usuarios"
        >
          <button
            type="button"
            className="admin-refresh-button"
            disabled={page === 0 || loading || saving}
            onClick={() => setPage((value) => value - 1)}
          >
            Anterior
          </button>

          <span>Página {page + 1}</span>

          <button
            type="button"
            className="admin-refresh-button"
            disabled={!hasNext || loading || saving}
            onClick={() => setPage((value) => value + 1)}
          >
            Siguiente
          </button>
        </nav>
      </section>

      {selected && (
        <section
          className="admin-confirmation-card"
          aria-labelledby="admin-user-action-title"
        >
          <h2 id="admin-user-action-title">
            {selected.is_active
              ? "Confirmar bloqueo"
              : "Confirmar reactivación"}
          </h2>

          <p>
            Cuenta seleccionada: <strong>{selected.name}</strong>
          </p>

          <p>{selected.email}</p>

          <p>
            {selected.is_active
              ? "El usuario perderá el acceso a la plataforma y sus sesiones anteriores quedarán invalidadas."
              : "El usuario podrá iniciar sesión nuevamente."}
          </p>

          <form onSubmit={confirmAction}>
            <label htmlFor="admin-user-reason">
              Motivo obligatorio
            </label>

            <textarea
              id="admin-user-reason"
              value={reason}
              minLength={5}
              maxLength={300}
              rows={4}
              required
              autoFocus
              disabled={saving}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Describe el motivo de esta acción."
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
                onClick={closeAction}
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={saving || reason.trim().length < 5}
                className={
                  selected.is_active
                    ? "admin-danger-button"
                    : "admin-primary-button"
                }
              >
                {saving
                  ? "Procesando..."
                  : selected.is_active
                    ? "Confirmar bloqueo"
                    : "Confirmar reactivación"}
              </button>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
