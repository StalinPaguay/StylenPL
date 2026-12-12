import {
  useEffect,
  useState,
} from 'react';

import {
  loadSellerReputation,
} from '../services/reputationCache';

import './SellerReputation.css';

const formatter = new Intl.NumberFormat(
  'es-EC',
  {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }
);

function ReputationStars({ average }) {
  return (
    <span
      className="seller-reputation-stars"
      aria-hidden="true"
    >
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.max(
          0,
          Math.min(1, average - index)
        ) * 100;

        return (
          <span
            key={index}
            className="seller-reputation-star"
          >
            {'☆'}

            <span
              className="seller-reputation-star-fill"
              style={{ width: `${fill}%` }}
            >
              {'★'}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export default function SellerReputation({
  userId,
}) {
  const [revision, setRevision] = useState(0);

  const [state, setState] = useState({
    userId: null,
    revision: -1,
    data: null,
    error: false,
  });

  useEffect(() => {
    let active = true;

    loadSellerReputation(userId)
      .then((data) => {
        if (active) {
          setState({
            userId,
            revision,
            data,
            error: false,
          });
        }
      })
      .catch(() => {
        if (active) {
          setState({
            userId,
            revision,
            data: null,
            error: true,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [userId, revision]);

  const loading =
    state.userId !== userId ||
    state.revision !== revision;

  if (loading) {
    return (
      <div
        className="seller-reputation"
        role="status"
        aria-busy="true"
      >
        Consultando reputación...
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div className="seller-reputation">
        <span>
          Reputación no disponible
        </span>

        <button
          type="button"
          className="seller-reputation-retry"
          onClick={() =>
            setRevision((value) => value + 1)
          }
        >
          Reintentar
        </button>
      </div>
    );
  }

  const total = state.data.total_ratings;
  const average = state.data.average_score;

  if (total === 0) {
    return (
      <div className="seller-reputation">
        <span className="seller-reputation-new">
          {'☆'} Sin valoraciones todavía
        </span>
      </div>
    );
  }

  return (
    <div
      className="seller-reputation"
      aria-label="Reputación del propietario"
    >
      <span className="seller-reputation-label">
        Reputación del propietario
      </span>

      <div className="seller-reputation-summary">
        <ReputationStars average={average} />

        <strong>
          {formatter.format(average)}/5
        </strong>

        <span>
          ({total} {total === 1
            ? 'valoración'
            : 'valoraciones'})
        </span>
      </div>

      <small>
        Basada en experiencias comerciales calificadas.
      </small>
    </div>
  );
}
