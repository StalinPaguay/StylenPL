import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import './RatingForm.css';

const SCORE_OPTIONS = [
  { value: 1, label: 'Muy mala' },
  { value: 2, label: 'Mala' },
  { value: 3, label: 'Aceptable' },
  { value: 4, label: 'Buena' },
  { value: 5, label: 'Excelente' },
];

const RESOURCE_LABELS = {
  order: 'Compra o venta',
  exchange: 'Intercambio',
};

const ID_PATTERN = /^[a-f0-9]{24}$/;
const MAX_COMMENT = 500;

export default function RatingForm({
  ratings,
  resourceType,
  resourceId,
  title = '',
  onCancel,
  onCreated,
}) {
  const valid = Boolean(
    ratings &&
    Object.hasOwn(RESOURCE_LABELS, resourceType) &&
    typeof resourceId === 'string' &&
    ID_PATTERN.test(resourceId)
  );

  if (!valid) {
    return (
      <div className="rating-form-feedback rating-form-error"
        role="alert">
        Operación no disponible para calificación.
      </div>
    );
  }

  return (
    <RatingFormWorkspace
      key={`${resourceType}:${resourceId}`}
      ratings={ratings}
      resourceType={resourceType}
      resourceId={resourceId}
      title={title}
      onCancel={onCancel}
      onCreated={onCreated}
    />
  );
}

function RatingFormWorkspace({
  ratings,
  resourceType,
  resourceId,
  title,
  onCancel,
  onCreated,
}) {
  const formId = useId();

  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [localError, setLocalError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const lockRef = useRef(false);
  const mountedRef = useRef(false);

  const {
    eligibility,
    eligibilityLoading,
    eligibilityError,
    mutationError,
    notice,
    uncertain,
    busy,
    checkEligibility,
    clearEligibility,
    submitRating,
  } = ratings;

  useEffect(() => {
    mountedRef.current = true;

    checkEligibility(resourceType, resourceId);

    return () => {
      mountedRef.current = false;
      clearEligibility();
    };
  }, [
    resourceType,
    resourceId,
    checkEligibility,
    clearEligibility,
  ]);

  const currentEligibility = (
    eligibility?.resource_type === resourceType &&
    eligibility?.resource_id === resourceId
  ) ? eligibility : null;

  const alreadyRated = Boolean(
    currentEligibility?.already_rated
  );

  const commentLength = Array.from(comment).length;

  const canSubmit = Boolean(
    currentEligibility?.eligible &&
    !alreadyRated &&
    !eligibilityLoading &&
    !eligibilityError &&
    !uncertain &&
    !busy &&
    !submitted &&
    score >= 1 &&
    score <= 5 &&
    commentLength <= MAX_COMMENT
  );

  function retryEligibility() {
    if (busy || lockRef.current) {
      return;
    }

    setLocalError('');
    checkEligibility(resourceType, resourceId);
  }

  function changeComment(event) {
    const value = event.target.value;

    if (Array.from(value).length <= MAX_COMMENT) {
      setComment(value);
      setLocalError('');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (lockRef.current || busy) {
      return;
    }

    if (!canSubmit) {
      setLocalError(
        'Selecciona una calificación válida y verifica la operación.'
      );
      return;
    }

    lockRef.current = true;
    setLocalError('');

    try {
      const result = await submitRating(
        resourceType,
        resourceId,
        score,
        comment,
      );

      if (!mountedRef.current) {
        return;
      }

      if (result) {
        setSubmitted(true);
      }

      if (result && onCreated) {
        onCreated(result);
      }
    } catch {
      if (mountedRef.current) {
        setLocalError(
          'No se pudo completar la acción. Consulta nuevamente la elegibilidad.'
        );
      }
    } finally {
      lockRef.current = false;
    }
  }

  return (
    <section
      className="rating-form"
      aria-labelledby={`${formId}-title`}
      aria-busy={busy || eligibilityLoading}
    >
      <header className="rating-form-header">
        <span className="rating-form-eyebrow">
          STYLENPL / CONFIANZA
        </span>

        <h2 id={`${formId}-title`}>
          Califica tu experiencia
        </h2>

        <p>
          {RESOURCE_LABELS[resourceType]}
          {title ? ` - ${title}` : ''}
        </p>
      </header>

      {eligibilityLoading && (
        <div className="rating-form-feedback"
          role="status">
          Verificando operación...
        </div>
      )}

      {eligibilityError && (
        <div className="rating-form-feedback rating-form-error"
          role="alert">
          <p>{eligibilityError}</p>

          <button
            type="button"
            className="rating-form-button rating-form-secondary"
            onClick={retryEligibility}
            disabled={busy || eligibilityLoading}
          >
            Reintentar consulta
          </button>
        </div>
      )}

      {(submitted || alreadyRated) && (
        <div className="rating-form-feedback rating-form-success"
          role="status">
          <strong>
            {'✓'} Calificación registrada
          </strong>

          <p>
            {submitted
              ? 'Gracias por compartir tu experiencia.'
              : 'Ya calificaste esta operación.'}
          </p>
        </div>
      )}

      {!submitted &&
        !alreadyRated &&
        currentEligibility &&
        !currentEligibility.eligible && (
          <div className="rating-form-feedback"
            role="status">
            {currentEligibility.reason ||
              'Esta operación todavía no puede calificarse.'}
          </div>
      )}

      {!submitted && !alreadyRated && (
        <form
          className="rating-form-fields"
          onSubmit={handleSubmit}
        >
          <fieldset
            className="rating-form-fieldset"
            disabled={
              busy ||
              eligibilityLoading ||
              uncertain ||
              !currentEligibility?.eligible
            }
          >
            <legend>
              Selecciona tu calificación
            </legend>

            <div className="rating-form-stars">
              {SCORE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={
                    score >= option.value
                      ? 'rating-form-star rating-form-star-active'
                      : 'rating-form-star'
                  }
                >
                  <input
                    type="radio"
                    name={`${formId}-score`}
                    value={option.value}
                    checked={score === option.value}
                    onChange={() => {
                      setScore(option.value);
                      setLocalError('');
                    }}
                    aria-label={
                      `${option.value} de 5: ${option.label}`
                    }
                    required
                  />

                  <span aria-hidden="true">
                    {'★'}
                  </span>
                </label>
              ))}
            </div>

            <p className="rating-form-score-label"
              aria-live="polite">
              {score > 0
                ? `${score}/5 - ${SCORE_OPTIONS[score - 1].label}`
                : 'Selecciona de 1 a 5 estrellas'}
            </p>

            <label
              className="rating-form-comment-label"
              htmlFor={`${formId}-comment`}
            >
              Comentario (opcional)
            </label>

            <textarea
              id={`${formId}-comment`}
              className="rating-form-textarea"
              value={comment}
              onChange={changeComment}
              rows={5}
              aria-describedby={`${formId}-help`}
              placeholder="Comparte tu experiencia con esta operación."
            />

            <div className="rating-form-comment-meta">
              <span id={`${formId}-help`}>
                Evita compartir datos personales.
              </span>

              <span>
                {commentLength}/{MAX_COMMENT}
              </span>
            </div>
          </fieldset>

          <p className="rating-form-policy">
            Tu calificación podrá formar parte de la
            reputación pública del otro participante.
            Solo se permite una calificación por
            participante y operación.
          </p>

          {(localError || mutationError) && (
            <div
              className="rating-form-feedback rating-form-error"
              role="alert"
            >
              {localError || mutationError}
            </div>
          )}

          {uncertain && (
            <div
              className="rating-form-feedback rating-form-warning"
              role="alert"
            >
              <p>
                No se pudo confirmar el resultado.
                Verifica la operación antes de volver
                a enviar la calificación.
              </p>

              <button
                type="button"
                className="rating-form-button rating-form-secondary"
                onClick={retryEligibility}
                disabled={busy || eligibilityLoading}
              >
                Verificar registro
              </button>
            </div>
          )}

          {notice && !uncertain && (
            <p className="rating-form-notice"
              role="status">
              {notice}
            </p>
          )}

          <div className="rating-form-actions">
            <button
              type="submit"
              className="rating-form-button rating-form-primary"
              disabled={!canSubmit}
            >
              {busy
                ? 'Registrando...'
                : 'Publicar calificación'}
            </button>
          </div>
        </form>
      )}

      {onCancel && (
        <button
          type="button"
          className="rating-form-button rating-form-secondary"
          onClick={onCancel}
          disabled={busy}
        >
          {submitted || alreadyRated
            ? 'Cerrar'
            : 'Cancelar'}
        </button>
      )}
    </section>
  );
}
