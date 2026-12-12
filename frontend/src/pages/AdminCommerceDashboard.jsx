import { useEffect, useState } from 'react';

import {
  getCommerceStatistics,
  getSustainabilityStatistics,
} from '../services/adminCommerceService';

import './AdminCommerceDashboard.css';

const numberFormatter = new Intl.NumberFormat('es-EC');

const moneyFormatter = new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD',
});

const dateFormatter = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Guayaquil',
});

const LABELS = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  preparando: 'Preparando',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  rechazado: 'Rechazado',
  reembolsado: 'Reembolsado',
  disponible: 'Disponible',
  reservado: 'Reservado',
  intercambiado: 'Intercambiado',
  vendido: 'Vendido',
  tarjeta_simulada: 'Tarjeta simulada',
  transferencia_simulada: 'Transferencia simulada',
  efectivo_simulado: 'Efectivo simulado',
};

function formatNumber(value) {
  return numberFormatter.format(value);
}

function formatMoney(value) {
  return moneyFormatter.format(value / 100);
}

function MetricCard({
  icon,
  label,
  value,
  description,
}) {
  return (
    <article className="acd-metric">
      <span className="acd-metric-icon" aria-hidden="true">
        {icon}
      </span>

      <h3>{label}</h3>

      <strong className="acd-metric-value">
        {value}
      </strong>

      <p>{description}</p>
    </article>
  );
}

function DistributionChart({
  title,
  values,
  total,
}) {
  return (
    <article className="acd-chart">
      <h3>{title}</h3>

      <p className="acd-chart-total">
        {formatNumber(total)} registros
      </p>

      {total === 0 && (
        <p className="acd-chart-empty">
          Todavía no existen registros.
        </p>
      )}

      {Object.entries(values).map(([key, count]) => {
        const percentage = total > 0
          ? count / total * 100
          : 0;

        return (
          <div className="acd-chart-row" key={key}>
            <div className="acd-chart-label">
              <span>{LABELS[key] || key}</span>

              <strong>
                {formatNumber(count)}
                {' ('}
                {percentage.toFixed(1)}
                {'%)'}
              </strong>
            </div>

            <div
              className="acd-chart-track"
              role="progressbar"
              aria-label={LABELS[key] || key}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percentage}
              aria-valuetext={`${count} de ${total}`}
            >
              <div
                className={`acd-chart-fill acd-fill-${key}`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        );
      })}
    </article>
  );
}

function useDashboardResource(token, loader) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  const current = result?.revision === revision
    ? result
    : null;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      try {
        const data = await loader(
          token,
          controller.signal
        );

        if (!active || controller.signal.aborted) {
          return;
        }

        setResult({
          revision,
          data,
          error: '',
          updatedAt: new Date(),
        });

      } catch (error) {
        if (!active || controller.signal.aborted) {
          return;
        }

        setResult({
          revision,
          data: null,
          error: error instanceof Error
            ? error.message
            : 'No se pudo consultar los indicadores.',
          updatedAt: null,
        });
      }
    }

    load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, loader, revision]);

  function refresh() {
    setRevision((previous) => previous + 1);
  }

  return {
    data: current?.data ?? null,
    error: current?.error ?? '',
    updatedAt: current?.updatedAt ?? null,
    loading: current === null,
    refresh,
  };
}

function SectionFeedback({ resource }) {
  if (resource.loading) {
    return (
      <div className="acd-feedback" role="status">
        Consultando indicadores...
      </div>
    );
  }

  if (resource.error) {
    return (
      <div className="acd-feedback acd-error" role="alert">
        <p>{resource.error}</p>

        <button
          type="button"
          className="acd-button"
          onClick={resource.refresh}
        >
          Reintentar consulta
        </button>
      </div>
    );
  }

  return null;
}

function CommerceSection({ resource }) {
  const data = resource.data;

  return (
    <section
      className="acd-section"
      aria-labelledby="acd-commerce-title"
      aria-busy={resource.loading}
    >
      <div className="acd-section-header">
        <div>
          <p className="acd-eyebrow">ACTIVIDAD COMERCIAL</p>

          <h2 id="acd-commerce-title">
            Resumen de operaciones
          </h2>
        </div>

        <button
          type="button"
          className="acd-button acd-secondary"
          onClick={resource.refresh}
          disabled={resource.loading}
        >
          Actualizar
        </button>
      </div>

      <SectionFeedback resource={resource} />

      {data && (
        <>
          <div className="acd-metrics">
            <MetricCard
              icon={'\u{1F4E6}'}
              label="Pedidos registrados"
              value={formatNumber(data.total_orders)}
              description="Todos los estados comerciales"
            />

            <MetricCard
              icon={'\u{1F4B3}'}
              label="Pagos registrados"
              value={formatNumber(data.total_payments)}
              description="Operaciones exclusivamente simuladas"
            />

            <MetricCard
              icon={'\u{1F455}'}
              label="Publicaciones"
              value={formatNumber(data.total_publications)}
              description="Total de publicaciones registradas"
            />

            <MetricCard
              icon={'\u{1F6CD}'}
              label="Publicaciones vendidas"
              value={formatNumber(data.publications.vendido)}
              description="Publicaciones con estado vendido"
            />

            <MetricCard
              icon={'\u{1F4B5}'}
              label="Importe confirmado"
              value={formatMoney(data.confirmed_payment_cents)}
              description="USD simulados, no ingresos reales"
            />

            <MetricCard
              icon={'\u{1F4CB}'}
              label="Importe reembolsado"
              value={formatMoney(data.refunded_payment_cents)}
              description="Reembolsos registrados en simulación"
            />
          </div>

          <div className="acd-charts">
            <DistributionChart
              title="Estados de pedidos"
              values={data.orders}
              total={data.total_orders}
            />

            <DistributionChart
              title="Estados de pagos"
              values={data.payments}
              total={data.total_payments}
            />

            <DistributionChart
              title="Métodos de pago"
              values={data.payment_methods}
              total={data.total_payments}
            />

            <DistributionChart
              title="Estados de publicaciones"
              values={data.publications}
              total={data.total_publications}
            />
          </div>

          <p className="acd-updated">
            Consulta realizada:{' '}
            {dateFormatter.format(resource.updatedAt)}
          </p>
        </>
      )}
    </section>
  );
}

function SustainabilitySection({ resource }) {
  const data = resource.data;

  return (
    <section
      className="acd-section acd-sustainability"
      aria-labelledby="acd-sustainability-title"
      aria-busy={resource.loading}
    >
      <div className="acd-section-header">
        <div>
          <p className="acd-eyebrow">
            ECONOMÍA CIRCULAR
          </p>

          <h2 id="acd-sustainability-title">
            Indicadores de sostenibilidad
          </h2>
        </div>

        <button
          type="button"
          className="acd-button acd-secondary"
          onClick={resource.refresh}
          disabled={resource.loading}
        >
          Actualizar
        </button>
      </div>

      <SectionFeedback resource={resource} />

      {data && (
        <>
          <div className="acd-impact">
            <span aria-hidden="true">{'♻'}</span>

            <div>
              <strong>
                {formatNumber(
                  data.distinct_circulated_garments
                )}
              </strong>

              <h3>Prendas distintas en circulación</h3>

              <p>
                Identificadores de prendas registrados en
                intercambios completados y pedidos entregados,
                sin contabilizar el mismo identificador dos veces.
              </p>
            </div>
          </div>

          <div className="acd-metrics">
            <MetricCard
              icon={'\u{1F91D}'}
              label="Intercambios completados"
              value={formatNumber(data.completed_exchanges)}
              description="Publicaciones intercambiadas"
            />

            <MetricCard
              icon={'\u{1F4E6}'}
              label="Pedidos entregados"
              value={formatNumber(data.delivered_orders)}
              description="Operaciones con entrega confirmada"
            />

            <MetricCard
              icon={'\u{1F455}'}
              label="Prendas entregadas"
              value={formatNumber(data.delivered_items)}
              description="Artículos de pedidos entregados"
            />
          </div>

          <aside className="acd-methodology">
            <h3>Metodología y transparencia</h3>

            <p>
              Se contabilizan operaciones completadas
              registradas en la plataforma. Las publicaciones
              disponibles y los pedidos pendientes no se
              consideran prendas en circulación.
            </p>

            <p>
              Estos indicadores describen actividad registrada.
              No constituyen una medición certificada
              del impacto ambiental ni estimaciones de
              emisiones, agua o energía ahorradas.
            </p>
          </aside>

          <p className="acd-updated">
            Consulta realizada:{' '}
            {dateFormatter.format(resource.updatedAt)}
          </p>
        </>
      )}
    </section>
  );
}

function DashboardWorkspace({
  token,
  onBack,
  onOpenCommerce,
}) {
  const commerce = useDashboardResource(
    token,
    getCommerceStatistics
  );

  const sustainability = useDashboardResource(
    token,
    getSustainabilityStatistics
  );

  return (
    <main className="acd-page">
      <header className="acd-header">
        <div>
          <p className="acd-eyebrow">
            STYLENPL / ADMINISTRACIÓN
          </p>

          <h1>Inteligencia comercial</h1>

          <p>
            Indicadores comerciales y seguimiento de
            la economía circular de StylenPL.
          </p>
        </div>

        <div className="acd-actions">
          <button
            type="button"
            className="acd-button acd-secondary"
            onClick={onBack}
          >
            Volver al panel
          </button>

          <button
            type="button"
            className="acd-button"
            onClick={onOpenCommerce}
          >
            Consultar operaciones
          </button>
        </div>
      </header>

      <div className="acd-notice">
        <strong>Datos registrados en la plataforma</strong>

        <p>
          Todos los pagos son simulados. Los indicadores
          no representan ingresos financieros reales.
        </p>
      </div>

      <CommerceSection resource={commerce} />

      <SustainabilitySection resource={sustainability} />

      <footer className="acd-footer">
        StylenPL | Supervisión administrativa de solo
        lectura | Horario de Ecuador continental.
      </footer>
    </main>
  );
}

export default function AdminCommerceDashboard({
  token,
  onBack,
  onOpenCommerce,
}) {
  return (
    <DashboardWorkspace
      key={token}
      token={token}
      onBack={onBack}
      onOpenCommerce={onOpenCommerce}
    />
  );
}
