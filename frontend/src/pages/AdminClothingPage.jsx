import { useEffect, useState } from "react";
import { adminService } from "../services/adminService";

const PAGE_SIZE = 10;

const CATEGORIES = {
  camiseta: "Camiseta",
  pantalon: "Pantalón",
  vestido: "Vestido",
  chaqueta: "Chaqueta",
  calzado: "Calzado",
  accesorio: "Accesorio",
  otro: "Otro",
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

export default function AdminClothingPage({
  token,
  onNavigate,
}) {
  const [clothes, setClothes] = useState([]);
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadClothing() {
      setLoading(true);
      setError("");

      try {
        const data = await adminService.listClothing(
          token,
          {
            category,
            skip: page * PAGE_SIZE,
            limit: PAGE_SIZE + 1,
          }
        );

        if (!Array.isArray(data)) {
          throw new Error(
            "Respuesta de prendas no valida."
          );
        }

        if (active) {
          setClothes(data.slice(0, PAGE_SIZE));
          setHasNext(data.length > PAGE_SIZE);
        }
      } catch (err) {
        if (active) {
          setClothes([]);
          setHasNext(false);
          setError(
            err.message ||
            "No se pudieron cargar las prendas."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadClothing();

    return () => {
      active = false;
    };
  }, [token, category, page, revision]);

  function changeCategory(event) {
    setCategory(event.target.value);
    setPage(0);
  }

  function clearFilters() {
    setCategory("");
    setPage(0);
  }

  return (
    <main className="admin-dashboard admin-management">
      <header className="admin-dashboard-hero">
        <div>
          <span className="admin-eyebrow">
            Administración de StylenPL
          </span>

          <h1>Prendas registradas</h1>

          <p>
            Supervisa el inventario general de prendas
            registradas en la plataforma.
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
          Actualizar prendas
        </button>
      </div>

      <section className="admin-management-card">
        <h2>Inventario general</h2>

        <div className="admin-filters">
          <label>
            Categoría

            <select
              value={category}
              onChange={changeCategory}
              disabled={loading}
            >
              <option value="">
                Todas las categorías
              </option>

              {Object.entries(CATEGORIES).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </select>
          </label>

          <div className="admin-filter-actions">
            <button
              type="button"
              className="admin-refresh-button"
              onClick={clearFilters}
              disabled={loading}
            >
              Limpiar filtro
            </button>
          </div>
        </div>

        {loading && (
          <p className="admin-loading" role="status">
            Cargando prendas registradas...
          </p>
        )}

        {error && (
          <div className="admin-error" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && clothes.length === 0 && (
          <p className="admin-empty">
            No se encontraron prendas con esta
            categoría.
          </p>
        )}

        {!loading && !error && clothes.length > 0 && (
          <div
            className="admin-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Inventario general de prendas"
          >
            <table className="admin-table">
              <caption>
                Prendas registradas en StylenPL
              </caption>

              <thead>
                <tr>
                  <th scope="col">Prenda</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Color</th>
                  <th scope="col">Talla</th>
                  <th scope="col">Fotografía</th>
                  <th scope="col">Propietario (ID)</th>
                  <th scope="col">Fecha de registro</th>
                </tr>
              </thead>

              <tbody>
                {clothes.map((clothing) => (
                  <tr key={clothing.id}>
                    <td>{clothing.name}</td>

                    <td>
                      {CATEGORIES[clothing.category] ||
                        clothing.category}
                    </td>

                    <td>{clothing.color}</td>
                    <td>{clothing.size}</td>

                    <td>
                      <span
                        className={
                          clothing.has_image
                            ? "admin-status admin-status-active"
                            : "admin-status admin-status-cancelled"
                        }
                      >
                        {clothing.has_image
                          ? "Registrada"
                          : "Sin fotografía"}
                      </span>
                    </td>

                    <td>
                      <code title={clothing.owner_id}>
                        {clothing.owner_id}
                      </code>
                    </td>

                    <td>
                      {formatDate(clothing.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <nav
          className="admin-pagination"
          aria-label="Paginación de prendas"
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
        Las prendas originales permanecen bajo la
        gestión de sus propietarios.
      </p>
    </main>
  );
}
