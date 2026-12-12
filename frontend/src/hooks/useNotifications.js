import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import notificationService from '../services/notificationService';

const PAGE_SIZE = 20;
const POLLING_INTERVAL = 30000;
const ID_PATTERN = /^[a-f0-9]{24}$/;

function createState(sessionKey = null) {
  return {
    sessionKey,
    items: [],
    total: 0,
    unreadCount: 0,
    totalPages: 0,
    page: 1,
    hasNext: false,
    hasPrevious: false,
    loading: false,
    busy: false,
    error: '',
    counterError: '',
    mutationError: '',
    notice: '',
  };
}

function getErrorMessage(error) {
  return (
    typeof error?.message === 'string' &&
    error.message.trim()
  )
    ? error.message
    : 'No se pudo completar la operaci\u00f3n.';
}

function isAbort(error) {
  return error?.name === 'AbortError';
}

export default function useNotifications({
  token,
  userId,
  enabled = true,
  historyEnabled = false,
} = {}) {
  const sessionKey = (
    enabled &&
    typeof token === 'string' &&
    token.trim() &&
    typeof userId === 'string' &&
    ID_PATTERN.test(userId)
  )
    ? `${userId}:${token}`
    : null;

  const [state, setState] = useState(
    () => createState(sessionKey)
  );

  const [filters, setFilters] = useState({
    sessionKey,
    page: 1,
    unreadOnly: false,
  });

  const page = filters.sessionKey === sessionKey
    ? filters.page
    : 1;

  const unreadOnly = filters.sessionKey === sessionKey
    ? filters.unreadOnly
    : false;

  const scopeRef = useRef(null);
  const historyRef = useRef(null);
  const counterRef = useRef(null);
  const mutationRef = useRef(null);

  const updateState = useCallback((scope, changes) => {
    if (
      !scope ||
      scopeRef.current !== scope ||
      scope.controller.signal.aborted
    ) {
      return;
    }

    setState((previous) => ({
      ...(
        previous.sessionKey === scope.key
          ? previous
          : createState(scope.key)
      ),
      ...changes,
    }));
  }, []);

  useEffect(() => {
    if (!sessionKey) {
      scopeRef.current = null;
      return undefined;
    }

    const scope = {
      key: sessionKey,
      controller: new AbortController(),
      revision: 0,
    };

    scopeRef.current = scope;

    return () => {
      scope.controller.abort();

      historyRef.current?.controller.abort();
      counterRef.current?.controller.abort();
      mutationRef.current?.controller.abort();

      historyRef.current = null;
      counterRef.current = null;
      mutationRef.current = null;

      if (scopeRef.current === scope) {
        scopeRef.current = null;
      }
    };
  }, [sessionKey]);

  const refreshCount = useCallback(async () => {
    const scope = scopeRef.current;

    if (
      !sessionKey ||
      scope?.key !== sessionKey ||
      mutationRef.current
    ) {
      return null;
    }

    counterRef.current?.controller.abort();

    const request = {
      controller: new AbortController(),
      revision: scope.revision,
    };

    counterRef.current = request;

    const isCurrent = () => (
      scopeRef.current === scope &&
      counterRef.current === request &&
      scope.revision === request.revision &&
      !request.controller.signal.aborted
    );

    try {
      const result = await notificationService.getUnreadCount(
        token,
        request.controller.signal
      );

      if (!isCurrent()) {
        return null;
      }

      updateState(scope, {
        unreadCount: result.unread_count,
        counterError: '',
      });

      return result.unread_count;
    } catch (error) {
      if (isCurrent() && !isAbort(error)) {
        updateState(scope, {
          counterError: getErrorMessage(error),
        });
      }

      return null;
    } finally {
      if (counterRef.current === request) {
        counterRef.current = null;
      }
    }
  }, [sessionKey, token, updateState]);

  const refresh = useCallback(async () => {
    const scope = scopeRef.current;

    if (
      !sessionKey ||
      scope?.key !== sessionKey ||
      mutationRef.current
    ) {
      return null;
    }

    historyRef.current?.controller.abort();

    const request = {
      controller: new AbortController(),
      revision: scope.revision,
    };

    historyRef.current = request;

    const isCurrent = () => (
      scopeRef.current === scope &&
      historyRef.current === request &&
      scope.revision === request.revision &&
      !request.controller.signal.aborted
    );

    updateState(scope, {
      loading: true,
      error: '',
    });

    try {
      const result = await notificationService.listNotifications(
        token,
        {
          page,
          pageSize: PAGE_SIZE,
          unreadOnly,
        },
        request.controller.signal
      );

      if (!isCurrent()) {
        return null;
      }

      if (
        result.page !== page ||
        result.page_size !== PAGE_SIZE ||
        result.unread_only !== unreadOnly
      ) {
        throw new Error(
          'Respuesta de paginaci\u00f3n inconsistente.'
        );
      }

      if (page > Math.max(1, result.total_pages)) {
        setFilters({
          sessionKey,
          page: Math.max(1, result.total_pages),
          unreadOnly,
        });

        return null;
      }

      updateState(scope, {
        items: result.items,
        total: result.total,
        totalPages: result.total_pages,
        page: result.page,
        hasNext: result.has_next,
        hasPrevious: result.has_previous,
        unreadCount: result.unread_count,
        error: '',
      });

      return result;
    } catch (error) {
      if (isCurrent() && !isAbort(error)) {
        updateState(scope, {
          error: getErrorMessage(error),
        });
      }

      return null;
    } finally {
      if (historyRef.current === request) {
        historyRef.current = null;

        updateState(scope, {
          loading: false,
        });
      }
    }
  }, [
    sessionKey,
    token,
    page,
    unreadOnly,
    updateState,
  ]);

  useEffect(() => {
    if (!sessionKey) {
      return undefined;
    }

    void refreshCount();

    const poll = () => {
      if (document.visibilityState === 'visible') {
        void refreshCount();
      }
    };

    const timer = window.setInterval(
      poll,
      POLLING_INTERVAL
    );

    document.addEventListener(
      'visibilitychange',
      poll
    );

    window.addEventListener('focus', poll);

    return () => {
      window.clearInterval(timer);

      document.removeEventListener(
        'visibilitychange',
        poll
      );

      window.removeEventListener('focus', poll);
    };
  }, [sessionKey, refreshCount]);

  useEffect(() => {
    if (!sessionKey || !historyEnabled) {
      return undefined;
    }

    void refresh();

    return () => {
      historyRef.current?.controller.abort();
      historyRef.current = null;
    };
  }, [sessionKey, historyEnabled, refresh]);

  const setPage = useCallback((nextPage) => {
    if (
      !sessionKey ||
      mutationRef.current ||
      !Number.isSafeInteger(nextPage) ||
      nextPage < 1 ||
      nextPage > 10000
    ) {
      return;
    }

    setFilters({
      sessionKey,
      page: nextPage,
      unreadOnly,
    });
  }, [sessionKey, unreadOnly]);

  const setUnreadOnly = useCallback((value) => {
    if (
      !sessionKey ||
      mutationRef.current ||
      typeof value !== 'boolean'
    ) {
      return;
    }

    setFilters({
      sessionKey,
      page: 1,
      unreadOnly: value,
    });
  }, [sessionKey]);

  const mutate = useCallback(async (
    operation,
    notificationId = null
  ) => {
    const scope = scopeRef.current;

    if (
      !sessionKey ||
      scope?.key !== sessionKey ||
      mutationRef.current
    ) {
      return null;
    }

    if (
      operation === 'single' &&
      !ID_PATTERN.test(notificationId ?? '')
    ) {
      return null;
    }

    const request = {
      controller: new AbortController(),
    };

    mutationRef.current = request;

    scope.revision += 1;

    historyRef.current?.controller.abort();
    counterRef.current?.controller.abort();

    historyRef.current = null;
    counterRef.current = null;

    updateState(scope, {
      busy: true,
      loading: false,
      mutationError: '',
      notice: '',
    });

    try {
      const result = operation === 'all'
        ? await notificationService.markAllAsRead(
            token,
            request.controller.signal
          )
        : await notificationService.markAsRead(
            token,
            notificationId,
            request.controller.signal
          );

      if (
        scopeRef.current !== scope ||
        request.controller.signal.aborted
      ) {
        return null;
      }

      updateState(scope, {
        notice: operation === 'all'
          ? 'Notificaciones marcadas como le\u00eddas.'
          : 'Notificaci\u00f3n marcada como le\u00edda.',
      });

      return result;
    } catch (error) {
      if (!isAbort(error)) {
        updateState(scope, {
          mutationError: getErrorMessage(error),
        });
      }

      return null;
    } finally {
      if (mutationRef.current === request) {
        mutationRef.current = null;

        updateState(scope, {
          busy: false,
        });

        if (scopeRef.current === scope) {
          if (historyEnabled) {
            await refresh();
          }

          await refreshCount();
        }
      }
    }
  }, [
    sessionKey,
    token,
    historyEnabled,
    refresh,
    refreshCount,
    updateState,
  ]);

  const markAsRead = useCallback(
    (notificationId) => mutate('single', notificationId),
    [mutate]
  );

  const markAllAsRead = useCallback(
    () => mutate('all'),
    [mutate]
  );

  const clearNotice = useCallback(() => {
    updateState(scopeRef.current, {
      notice: '',
    });
  }, [updateState]);

  const visibleState = (
    sessionKey &&
    state.sessionKey === sessionKey
  )
    ? state
    : createState(sessionKey);

  return {
    items: visibleState.items,
    total: visibleState.total,
    unreadCount: visibleState.unreadCount,
    totalPages: visibleState.totalPages,
    hasNext: visibleState.hasNext,
    hasPrevious: visibleState.hasPrevious,
    loading: visibleState.loading,
    busy: visibleState.busy,
    error: visibleState.error,
    counterError: visibleState.counterError,
    mutationError: visibleState.mutationError,
    notice: visibleState.notice,
    page,
    pageSize: PAGE_SIZE,
    unreadOnly,
    refresh,
    refreshCount,
    setPage,
    setUnreadOnly,
    markAsRead,
    markAllAsRead,
    clearNotice,
  };
}
