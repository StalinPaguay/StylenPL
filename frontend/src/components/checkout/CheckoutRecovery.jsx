import {
  useId,
  useRef,
  useState,
} from 'react';

import './CheckoutRecovery.css';

const PAYMENT_LABELS = Object.freeze({
  tarjeta_simulada: 'Tarjeta simulada',
  transferencia_simulada: 'Transferencia simulada',
  efectivo_simulado: 'Efectivo simulado',
});

export default function CheckoutRecovery({
  pending = false,
  busy = false,
  canCancelPending = false,
  paymentMethod = null,
  cart = null,
  error = '',
  notice = '',
  storageBlocked = false,
  onConsult,
  onCancel,
  onReload,
}) {
  const titleId = useId();
  const confirmationId = useId();

  const actionLock = useRef(false);

  const [confirming, setConfirming] = useState(false);
  const [action, setAction] = useState(null);
  const [localError, setLocalError] = useState('');

  const working = busy || action !== null;

  const paymentLabel = (
    typeof paymentMethod === 'string' &&
    Object.hasOwn(PAYMENT_LABELS, paymentMethod)
  )
    ? PAYMENT_LABELS[paymentMethod]
    : 'No disponible';

  const itemCount = Array.isArray(cart?.items)
    ? cart.items.length
    : 0;

  const subtotal = cart?.subtotal_cents;

  const formattedTotal = (
    Number.isSafeInteger(subtotal) &&
    subtotal > 0 &&
    subtotal <= 50000000
  )
    ? new Intl.NumberFormat('es-EC', {
        style: 'currency',
        currency: 'USD',
      }).format(subtotal / 100)
    : 'No disponible';

  async function execute(kind, callback) {
    if (
      working ||
      actionLock.current ||
      typeof callback !== 'function'
    ) {
      return;
    }

    if (
      kind === 'cancel' &&
      (!pending || !canCancelPending || !confirming)
    ) {
      return;
    }

    actionLock.current = true;
    setAction(kind);
    setLocalError('');
    setConfirming(false);

    try {
      await callback();
    } catch {
      setLocalError(
        'No se pudo completar la consulta. ' +
        'Conserva el registro original.'
      );
    } finally {
      actionLock.current = false;
      setAction(null);
    }
  }

  if (!pending && !storageBlocked && !notice && !error) {
    return null;
  }

  return (
    <section
      className="checkout-recovery"
      aria-labelledby={titleId}
      aria-busy={working}
    >
      <header className="checkout-recovery__header">
        <span className="checkout-recovery__icon" aria-hidden="true">
          &#128737;
        </span>

        <div>
          <h2 id={titleId}>
            Recuperación segura de compra
          </h2>

          <p>
            Verifica el resultado de tu operación
            antes de iniciar otra compra.
          </p>
        </div>
      </header>

      {pending && (
        <>
          <div className="checkout-recovery__warning">
            <strong>Operación pendiente de verificación</strong>

            <p>
              Conservaremos la solicitud original hasta
              obtener una resolución válida del servidor.
            </p>
          </div>

          <dl className="checkout-recovery__summary">
            <div>
              <dt>Medio de pago</dt>
              <dd>{paymentLabel}</dd>
            </div>

            <div>
              <dt>Prendas</dt>
              <dd>{itemCount || 'No disponible'}</dd>
            </div>

            <div>
              <dt>Importe original</dt>
              <dd>{formattedTotal}</dd>
            </div>
          </dl>
        </>
      )}

      {storageBlocked && (
        <div className="checkout-recovery__warning" role="alert">
          <strong>Registro local protegido</strong>

          <p>
            No elimines los datos de la compra.
            Primero intenta recuperar la operación.
          </p>
        </div>
      )}

      {(error || localError) && (
        <p className="checkout-recovery__error" role="alert">
          {localError || error}
        </p>
      )}

      {notice && (
        <p
          className="checkout-recovery__notice"
          role="status"
        >
          {notice}
        </p>
      )}

      {working && (
        <p className="checkout-recovery__notice" role="status">
          Verificando la operación...
        </p>
      )}

      <div className="checkout-recovery__actions">
        {pending && typeof onConsult === 'function' && (
          <button
            type="button"
            className="checkout-recovery__primary"
            disabled={working}
            onClick={() => execute('consult', onConsult)}
          >
            Consultar estado de compra
          </button>
        )}

        {pending &&
          canCancelPending &&
          !confirming &&
          typeof onCancel === 'function' && (
            <button
              type="button"
              className="checkout-recovery__secondary"
              disabled={working}
              onClick={() => setConfirming(true)}
            >
              Solicitar anulación
            </button>
          )}

        {storageBlocked && typeof onReload === 'function' && (
          <button
            type="button"
            className="checkout-recovery__secondary"
            disabled={working}
            onClick={() => execute('reload', onReload)}
          >
            Recuperar registro local
          </button>
        )}
      </div>

      {pending && canCancelPending && confirming && (
        <div
          className="checkout-recovery__confirmation"
          role="group"
          aria-labelledby={confirmationId}
        >
          <h3 id={confirmationId}>
            Confirmar solicitud de anulación
          </h3>

          <p>
            Si la operación no fue confirmada,
            el servidor impedirá que se complete
            posteriormente con la misma clave.
          </p>

          <p>
            Si la compra ya existe, se recuperará
            el pedido. No se cancelará una compra
            confirmada.
          </p>

          <div className="checkout-recovery__actions">
            <button
              type="button"
              className="checkout-recovery__danger"
              disabled={working}
              onClick={() => execute('cancel', onCancel)}
            >
              Confirmar anulación
            </button>

            <button
              type="button"
              className="checkout-recovery__secondary"
              disabled={working}
              onClick={() => setConfirming(false)}
            >
              Conservar operación
            </button>
          </div>
        </div>
      )}

      <footer className="checkout-recovery__footer">
        Los pagos de StylenPL son simulados.
        No se realizan cobros ni reembolsos reales.
      </footer>
    </section>
  );
}
