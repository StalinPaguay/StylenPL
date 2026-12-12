import { useEffect, useState } from "react";
import { getMySustainability } from "../services/sustainabilityService";
import "./SustainabilityPage.css";

const numberFormatter = new Intl.NumberFormat("es-EC");

const INDICATORS = Object.freeze([
  {
    field: "completed_exchanges",
    icon: "\u{1F504}",
    title: "Intercambios completados",
    description: "Intercambios finalizados en los que participaste.",
  },
  {
    field: "delivered_purchases",
    icon: "\u{1F6CD}",
    title: "Compras recibidas",
    description: "Pedidos cuya recepción fue confirmada.",
  },
  {
    field: "delivered_sales",
    icon: "\u{1F4E6}",
    title: "Ventas entregadas",
    description: "Pedidos entregados a tus compradores.",
  },
  {
    field: "purchased_items",
    icon: "\u{1F455}",
    title: "Prendas adquiridas",
    description: "Prendas incluidas en tus compras entregadas.",
  },
  {
    field: "sold_items",
    icon: "\u{1F49A}",
    title: "Prendas vendidas",
    description: "Prendas entregadas mediante tus ventas.",
  },
]);

function IndicatorCard({ indicator, value }) {
  return (
    <article className="sus-indicator">
      <span className="sus-icon" aria-hidden="true">
        {indicator.icon}
      </span>

      <h3>{indicator.title}</h3>

      <strong className="sus-number">
        {numberFormatter.format(value)}
      </strong>

      <p>{indicator.description}</p>
    </article>
  );
}

function SustainabilityWorkspace({
  token,
  onBack,
  onOpenMarketplace,
  onOpenOrders,
  onOpenExchanges,
}) {
  const [revision, setRevision] = useState(0);

  const [resource, setResource] = useState({
    revision: -1,
    data: null,
    error: "",
    updatedAt: null,
  });

  const loading = resource.revision !== revision;
  const data = loading ? null : resource.data;
  const error = loading ? "" : resource.error;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadStatistics() {
      try {
        const result = await getMySustainability(
          token,
          controller.signal
        );

        if (!active || controller.signal.aborted) {
          return;
        }

        setResource({
          revision,
          data: result,
          error: "",
          updatedAt: new Date(),
        });
      } catch (requestError) {
        if (
          !active ||
          controller.signal.aborted ||
          requestError?.name === "AbortError"
        ) {
          return;
        }

        setResource({
          revision,
          data: null,
          error:
            "No se pudieron consultar tus indicadores. " +
            "Comprueba tu conexión e inténtalo nuevamente.",
          updatedAt: null,
        });
      }
    }

    loadStatistics();

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, revision]);

  function refresh() {
    setRevision((previous) => previous + 1);
  }

  const hasActivity = Boolean(
    data &&
    (
      data.completed_exchanges > 0 ||
      data.delivered_purchases > 0 ||
      data.delivered_sales > 0
    )
  );

  return (
    <main
      className="sus-page"
      aria-labelledby="sus-title"
    >
      <header className="sus-header">
        <div>
          <span className="sus-eyebrow">
            STYLENPL / ECONOMÍA CIRCULAR
          </span>

          <h1 id="sus-title">
            Mi contribución sostenible
          </h1>

          <p>
            Conoce tu participación en la circulación
            de prendas dentro de nuestra comunidad.
          </p>
        </div>

        <button
          type="button"
          className="sus-button sus-secondary"
          onClick={onBack}
        >
          Volver al inicio
        </button>
      </header>

      <div className="sus-toolbar">
        <div role="status" aria-live="polite">
          {loading
            ? "Consultando indicadores..."
            : resource.updatedAt
              ? "Actualizado: " +
                resource.updatedAt.toLocaleString(
                  "es-EC",
                  { timeZone: "America/Guayaquil" }
                )
              : "Indicadores personales"}
        </div>

        <button
          type="button"
          className="sus-button sus-secondary"
          onClick={refresh}
          disabled={loading}
        >
          Actualizar
        </button>
      </div>

      <section
        aria-label="Indicadores personales"
        aria-busy={loading}
        className="sus-content"
      >
        {loading && (
          <div className="sus-state" role="status">
            <span
              className="sus-spinner"
              aria-hidden="true"
            />
            <h2>Consultando tu actividad</h2>
            <p>Estamos recuperando tus indicadores.</p>
          </div>
        )}

        {error && (
          <div className="sus-state sus-error" role="alert">
            <h2>Indicadores no disponibles</h2>
            <p>{error}</p>

            <button
              type="button"
              className="sus-button sus-primary"
              onClick={refresh}
            >
              Reintentar
            </button>
          </div>
        )}

        {data && (
          <>
            <article className="sus-hero">
              <div>
                <span className="sus-hero-label">
                  TU PARTICIPACIÓN
                </span>

                <h2>Prendas distintas en circulación</h2>

                <strong className="sus-hero-number">
                  {numberFormatter.format(
                    data.distinct_circulated_garments
                  )}
                </strong>

                <p>
                  Prendas identificadas en tus operaciones
                  completadas, sin contar dos veces
                  el mismo identificador.
                </p>
              </div>

              <span
                className="sus-hero-symbol"
                aria-hidden="true"
              >
                {"♻"}
              </span>
            </article>

            {!hasActivity && (
              <div className="sus-empty">
                <h2>Tu historia circular comienza aquí</h2>

                <p>
                  Todavía no tienes operaciones completadas.
                  Tus indicadores se actualizarán cuando
                  finalices intercambios o pedidos.
                </p>

                <button
                  type="button"
                  className="sus-button sus-primary"
                  onClick={onOpenMarketplace}
                >
                  Explorar marketplace
                </button>
              </div>
            )}

            <div className="sus-grid">
              {INDICATORS.map((indicator) => (
                <IndicatorCard
                  key={indicator.field}
                  indicator={indicator}
                  value={data[indicator.field]}
                />
              ))}
            </div>
          </>
        )}
      </section>

      <section
        className="sus-methodology"
        aria-labelledby="sus-methodology-title"
      >
        <h2 id="sus-methodology-title">
          ¿Cómo calculamos tus indicadores?
        </h2>

        <p>
          Utilizamos las operaciones registradas en StylenPL
          en las que participas como comprador, vendedor,
          propietario o solicitante de un intercambio.
        </p>

        <ul>
          <li>
            Los pedidos cuentan cuando su estado es entregado.
          </li>
          <li>
            Los intercambios requieren una solicitud aceptada
            y una publicación finalizada.
          </li>
          <li>
            Las prendas distintas se identifican mediante
            sus registros individuales.
          </li>
          <li>
            No se estiman emisiones evitadas, ahorro de agua
            ni otros beneficios ambientales no medidos.
          </li>
        </ul>

        <p className="sus-note">
          Los pagos son simulados. Estos indicadores describen
          la actividad registrada en la plataforma y no
          certifican un impacto ambiental real.
        </p>
      </section>

      <section
        className="sus-actions"
        aria-labelledby="sus-actions-title"
      >
        <h2 id="sus-actions-title">
          Sigue participando en la economía circular
        </h2>

        <div className="sus-action-buttons">
          <button
            type="button"
            className="sus-button sus-primary"
            onClick={onOpenMarketplace}
          >
            Explorar marketplace
          </button>

          <button
            type="button"
            className="sus-button sus-secondary"
            onClick={onOpenExchanges}
          >
            Mis intercambios
          </button>

          <button
            type="button"
            className="sus-button sus-secondary"
            onClick={onOpenOrders}
          >
            Mis compras y ventas
          </button>
        </div>
      </section>
    </main>
  );
}

export default function SustainabilityPage(props) {
  return (
    <SustainabilityWorkspace
      key={props.token}
      {...props}
    />
  );
}
