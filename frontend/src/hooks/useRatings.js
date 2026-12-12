import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import ratingService, {
  buildRatingPayload,
} from '../services/ratingService';

const ID_PATTERN = /^[a-f0-9]{24}$/;
const PAGE_SIZE = 20;

function initialHistory() {
  return {
    items: [],
    total: 0,
    totalPages: 0,
    hasNext: false,
    hasPrevious: false,
    loading: false,
    error: '',
  };
}

function initialState() {
  return {
    history: initialHistory(),
    reputation: null,
    reputationLoading: false,
    reputationError: '',
    eligibility: null,
    eligibilityLoading: false,
    eligibilityError: '',
    busy: false,
    mutationError: '',
    notice: '',
    uncertain: false,
  };
}

function errorMessage(error, fallback) {
  return (
    typeof error?.message === 'string' &&
    error.message.trim()
  )
    ? error.message
    : fallback;
}

function isAbort(error) {
  return error?.name === 'AbortError';
}

function validOperation(resourceType, resourceId) {
  return (
    ['order', 'exchange'].includes(resourceType) &&
    typeof resourceId === 'string' &&
    ID_PATTERN.test(resourceId)
  );
}

function abortRequest(ref) {
  ref.current?.abort();
  ref.current = null;
}

export default function useRatings({
  token,
  userId,
  enabled = true,
  historyEnabled = false,
} = {}) {
  const authorized = Boolean(
    enabled &&
    typeof token === 'string' &&
    token.trim() &&
    typeof userId === 'string' &&
    ID_PATTERN.test(userId),
  );

  const sessionKey = authorized
    ? `${userId}:${token}`
    : '';

  const [stored, setStored] = useState(() => ({
    key: '',
    ...initialState(),
  }));

  const [selection, setSelection] = useState({
    key: '',
    mode: 'received',
    page: 1,
  });

  const mode = selection.key === sessionKey
    ? selection.mode
    : 'received';

  const page = selection.key === sessionKey
    ? selection.page
    : 1;

  const state = stored.key === sessionKey
    ? stored
    : initialState();

  const scopeRef = useRef(null);
  const historyRef = useRef(null);
  const reputationRef = useRef(null);
  const eligibilityRef = useRef(null);
  const mutationRef = useRef(null);
  const operationRef = useRef(null);
  const uncertaintyRef = useRef(null);

  const isCurrent = useCallback((scope) => (
    Boolean(
      scope &&
      scope.active &&
      scopeRef.current === scope &&
      scope.key === sessionKey
    )
  ), [sessionKey]);

  const update = useCallback((scope, patch) => {
    if (!isCurrent(scope)) {
      return;
    }

    setStored((previous) => {
      if (!isCurrent(scope)) {
        return previous;
      }

      const base = previous.key === scope.key
        ? previous
        : {
          key: scope.key,
          ...initialState(),
        };

      return {
        ...base,
        ...(
          typeof patch === 'function'
            ? patch(base)
            : patch
        ),
      };
    });
  }, [isCurrent]);

  useEffect(() => {
    const scope = {
      key: sessionKey,
      active: authorized,
    };

    scopeRef.current = scope;

    operationRef.current = null;
    uncertaintyRef.current = null;
    mutationRef.current = null;

    return () => {
      scope.active = false;

      abortRequest(historyRef);
      abortRequest(reputationRef);
      abortRequest(eligibilityRef);

      mutationRef.current?.controller.abort();
      mutationRef.current = null;

      operationRef.current = null;
      uncertaintyRef.current = null;
    };
  }, [sessionKey, authorized]);

  const refreshHistory = useCallback(async () => {
    const scope = scopeRef.current;

    if (!isCurrent(scope) || !historyEnabled) {
      return null;
    }

    abortRequest(historyRef);

    const controller = new AbortController();
    historyRef.current = controller;

    update(scope, (previous) => ({
      history: {
        ...previous.history,
        loading: true,
        error: '',
      },
    }));

    try {
      const method = mode === 'received'
        ? ratingService.listReceived
        : ratingService.listSent;

      const result = await method(
        token,
        {
          page,
          pageSize: PAGE_SIZE,
        },
        controller.signal,
      );

      if (
        !isCurrent(scope) ||
        historyRef.current !== controller
      ) {
        return null;
      }

      const invalidParticipant = result.items.some(
        (item) => mode === 'received'
          ? item.recipient_id !== userId
          : item.author_id !== userId,
      );

      if (invalidParticipant) {
        throw new Error(
          'El historial contiene participantes inconsistentes.',
        );
      }

      const lastPage = Math.max(
        1,
        result.total_pages,
      );

      if (page > lastPage) {
        setSelection({
          key: sessionKey,
          mode,
          page: lastPage,
        });

        return null;
      }

      update(scope, {
        history: {
          items: result.items,
          total: result.total,
          totalPages: result.total_pages,
          hasNext: result.has_next,
          hasPrevious: result.has_previous,
          loading: false,
          error: '',
        },
      });

      return result;
    } catch (error) {
      if (
        !isAbort(error) &&
        isCurrent(scope) &&
        historyRef.current === controller
      ) {
        update(scope, {
          history: {
            ...initialHistory(),
            error: errorMessage(
              error,
              'No se pudo consultar el historial.',
            ),
          },
        });
      }

      return null;
    } finally {
      if (historyRef.current === controller) {
        historyRef.current = null;

        update(scope, (previous) => ({
          history: {
            ...previous.history,
            loading: false,
          },
        }));
      }
    }
  }, [
    historyEnabled,
    isCurrent,
    mode,
    page,
    sessionKey,
    token,
    update,
    userId,
  ]);

  const refreshReputation = useCallback(async () => {
    const scope = scopeRef.current;

    if (!isCurrent(scope)) {
      return null;
    }

    abortRequest(reputationRef);

    const controller = new AbortController();
    reputationRef.current = controller;

    update(scope, {
      reputationLoading: true,
      reputationError: '',
    });

    try {
      const result = await ratingService.getReputation(
        userId,
        controller.signal,
      );

      if (
        !isCurrent(scope) ||
        reputationRef.current !== controller
      ) {
        return null;
      }

      update(scope, {
        reputation: result,
      });

      return result;
    } catch (error) {
      if (
        !isAbort(error) &&
        isCurrent(scope) &&
        reputationRef.current === controller
      ) {
        update(scope, {
          reputation: null,
          reputationError: errorMessage(
            error,
            'No se pudo consultar la reputaci\u00f3n.',
          ),
        });
      }

      return null;
    } finally {
      if (reputationRef.current === controller) {
        reputationRef.current = null;

        update(scope, {
          reputationLoading: false,
        });
      }
    }
  }, [isCurrent, update, userId]);

  useEffect(() => {
    if (!authorized || !historyEnabled) {
      return undefined;
    }

    refreshHistory();

    return () => {
      abortRequest(historyRef);
    };
  }, [
    authorized,
    historyEnabled,
    refreshHistory,
  ]);

  useEffect(() => {
    if (!authorized || !historyEnabled) {
      return undefined;
    }

    refreshReputation();

    return () => {
      abortRequest(reputationRef);
    };
  }, [
    authorized,
    historyEnabled,
    refreshReputation,
  ]);

  const setMode = useCallback((nextMode) => {
    if (
      !authorized ||
      mutationRef.current ||
      !['received', 'sent'].includes(nextMode) ||
      nextMode === mode
    ) {
      return;
    }

    abortRequest(historyRef);

    update(scopeRef.current, {
      history: initialHistory(),
    });

    setSelection({
      key: sessionKey,
      mode: nextMode,
      page: 1,
    });
  }, [
    authorized,
    mode,
    sessionKey,
    update,
  ]);

  const setPage = useCallback((nextPage) => {
    if (
      !authorized ||
      mutationRef.current ||
      !Number.isInteger(nextPage) ||
      nextPage < 1 ||
      nextPage > 10000 ||
      nextPage > Math.max(
        1,
        state.history.totalPages,
      ) ||
      nextPage === page
    ) {
      return;
    }

    abortRequest(historyRef);

    update(scopeRef.current, (previous) => ({
      history: {
        ...previous.history,
        items: [],
        loading: true,
        error: '',
      },
    }));

    setSelection({
      key: sessionKey,
      mode,
      page: nextPage,
    });
  }, [
    authorized,
    mode,
    page,
    sessionKey,
    state.history.totalPages,
    update,
  ]);

  const checkEligibility = useCallback(async (
    resourceType,
    resourceId,
  ) => {
    const scope = scopeRef.current;

    if (
      !isCurrent(scope) ||
      mutationRef.current ||
      !validOperation(resourceType, resourceId)
    ) {
      return null;
    }

    abortRequest(eligibilityRef);

    const controller = new AbortController();
    eligibilityRef.current = controller;

    const operation = {
      resourceType,
      resourceId,
    };

    operationRef.current = operation;

    const uncertain = uncertaintyRef.current;

    const sameUncertainOperation = Boolean(
      uncertain &&
      uncertain.resourceType === resourceType &&
      uncertain.resourceId === resourceId
    );

    update(scope, {
      eligibility: null,
      eligibilityLoading: true,
      eligibilityError: '',
      mutationError: '',
      notice: '',
      uncertain: sameUncertainOperation,
    });

    try {
      const result = await ratingService.getEligibility(
        token,
        resourceType,
        resourceId,
        controller.signal,
      );

      if (
        !isCurrent(scope) ||
        eligibilityRef.current !== controller ||
        operationRef.current !== operation
      ) {
        return null;
      }

      if (result.recipient_id === userId) {
        throw new Error(
          'No se permite la autocalificaci\u00f3n.',
        );
      }

      if (sameUncertainOperation) {
        uncertaintyRef.current = null;
      }

      update(scope, {
        eligibility: result,
        uncertain: false,
        notice: sameUncertainOperation &&
          result.already_rated
          ? 'La operaci\u00f3n ya tiene una calificaci\u00f3n registrada.'
          : '',
      });

      return result;
    } catch (error) {
      if (
        !isAbort(error) &&
        isCurrent(scope) &&
        eligibilityRef.current === controller
      ) {
        update(scope, {
          eligibilityError: errorMessage(
            error,
            'No se pudo verificar la operaci\u00f3n.',
          ),
        });
      }

      return null;
    } finally {
      if (eligibilityRef.current === controller) {
        eligibilityRef.current = null;

        update(scope, {
          eligibilityLoading: false,
        });
      }
    }
  }, [
    isCurrent,
    token,
    update,
    userId,
  ]);

  const clearEligibility = useCallback(() => {
    const scope = scopeRef.current;

    if (
      !isCurrent(scope) ||
      mutationRef.current
    ) {
      return;
    }

    abortRequest(eligibilityRef);
    operationRef.current = null;

    update(scope, {
      eligibility: null,
      eligibilityLoading: false,
      eligibilityError: '',
      mutationError: '',
      notice: '',
      uncertain: false,
    });
  }, [isCurrent, update]);

  const submitRating = useCallback(async (
    resourceType,
    resourceId,
    score,
    comment = '',
  ) => {
    const scope = scopeRef.current;

    if (
      !isCurrent(scope) ||
      mutationRef.current ||
      eligibilityRef.current ||
      !validOperation(resourceType, resourceId)
    ) {
      return null;
    }

    const operation = operationRef.current;
    const eligibility = state.eligibility;
    const uncertain = uncertaintyRef.current;

    if (
      uncertain &&
      uncertain.resourceType === resourceType &&
      uncertain.resourceId === resourceId
    ) {
      update(scope, {
        mutationError:
          'Consulta nuevamente la elegibilidad antes de reintentar.',
        uncertain: true,
      });

      return null;
    }

    if (
      !operation ||
      operation.resourceType !== resourceType ||
      operation.resourceId !== resourceId ||
      !eligibility?.eligible ||
      eligibility.already_rated ||
      eligibility.resource_type !== resourceType ||
      eligibility.resource_id !== resourceId ||
      eligibility.recipient_id === userId
    ) {
      update(scope, {
        mutationError:
          'Primero verifica que la operaci\u00f3n pueda calificarse.',
      });

      return null;
    }

    let payload;

    try {
      payload = buildRatingPayload(
        resourceType,
        resourceId,
        score,
        comment,
      );
    } catch (error) {
      update(scope, {
        mutationError: errorMessage(
          error,
          'Datos de calificaci\u00f3n inv\u00e1lidos.',
        ),
      });

      return null;
    }

    const controller = new AbortController();

    const mutation = {
      controller,
      scope,
    };

    mutationRef.current = mutation;

    update(scope, {
      busy: true,
      mutationError: '',
      notice: '',
      uncertain: false,
    });

    try {
      const result = await ratingService.createRating(
        token,
        payload,
        controller.signal,
      );

      if (
        !isCurrent(scope) ||
        mutationRef.current !== mutation
      ) {
        return null;
      }

      if (
        result.author_id !== userId ||
        result.recipient_id !== eligibility.recipient_id
      ) {
        throw new Error(
          'La identidad de la calificaci\u00f3n no coincide.',
        );
      }

      update(scope, {
        eligibility: {
          ...eligibility,
          eligible: false,
          already_rated: true,
          reason: 'Ya calificaste esta operaci\u00f3n.',
        },
        notice: 'Calificaci\u00f3n registrada correctamente.',
      });

      if (historyEnabled) {
        await refreshHistory();
        await refreshReputation();
      }

      return isCurrent(scope)
        ? result
        : null;
    } catch (error) {
      if (
        !isCurrent(scope) ||
        mutationRef.current !== mutation
      ) {
        return null;
      }

      uncertaintyRef.current = {
        resourceType,
        resourceId,
      };

      update(scope, {
        eligibility: null,
        uncertain: true,
        mutationError: (
          errorMessage(
            error,
            'No se pudo confirmar la calificaci\u00f3n.',
          ) +
          ' Consulta la elegibilidad antes de volver a enviar.'
        ),
      });

      return null;
    } finally {
      if (mutationRef.current === mutation) {
        mutationRef.current = null;

        update(scope, {
          busy: false,
        });
      }
    }
  }, [
    historyEnabled,
    isCurrent,
    refreshHistory,
    refreshReputation,
    state.eligibility,
    token,
    update,
    userId,
  ]);

  const refresh = useCallback(async () => {
    if (mutationRef.current) {
      return null;
    }

    return Promise.all([
      refreshHistory(),
      refreshReputation(),
    ]);
  }, [
    refreshHistory,
    refreshReputation,
  ]);

  const clearNotice = useCallback(() => {
    update(scopeRef.current, {
      notice: '',
      mutationError: '',
    });
  }, [update]);

  return {
    items: state.history.items,
    total: state.history.total,
    totalPages: state.history.totalPages,
    hasNext: state.history.hasNext,
    hasPrevious: state.history.hasPrevious,
    loading: historyEnabled && state.history.loading,
    error: state.history.error,
    mode,
    page,
    pageSize: PAGE_SIZE,
    reputation: state.reputation,
    reputationLoading: state.reputationLoading,
    reputationError: state.reputationError,
    eligibility: state.eligibility,
    eligibilityLoading: state.eligibilityLoading,
    eligibilityError: state.eligibilityError,
    busy: state.busy,
    mutationError: state.mutationError,
    notice: state.notice,
    uncertain: state.uncertain,
    setMode,
    setPage,
    refresh,
    refreshHistory,
    refreshReputation,
    checkEligibility,
    clearEligibility,
    submitRating,
    clearNotice,
  };
}
