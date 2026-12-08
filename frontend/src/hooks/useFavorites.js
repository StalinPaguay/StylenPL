
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import favoriteService from '../services/favoriteService';

const PAGE_SIZE = 12;
const ID_PATTERN = /^[a-f0-9]{24}$/i;

function normalizeId(value) {
  return (
    typeof value === 'string' &&
    ID_PATTERN.test(value)
  ) ? value.toLowerCase() : null;
}

function initialState(sessionKey = null) {
  return {
    sessionKey,
    items: [],
    favoriteIds: [],
    knownIds: [],
    total: 0,
    page: 1,
    totalPages: 0,
    hasNext: false,
    hasPrevious: false,
    loading: false,
    checking: false,
    busy: false,
    busyIds: [],
    error: '',
    membershipError: '',
    mutationError: '',
    notice: '',
  };
}

function errorMessage(error, fallback) {
  return (
    error instanceof Error &&
    typeof error.message === 'string' &&
    error.message.trim()
  ) ? error.message : fallback;
}

function mergeMembership(
  previous,
  requested,
  confirmed
) {
  const requestedSet = new Set(requested);

  return {
    favoriteIds: [...new Set([
      ...previous.favoriteIds.filter(
        (id) => !requestedSet.has(id)
      ),
      ...confirmed,
    ])],
    knownIds: [...new Set([
      ...previous.knownIds,
      ...requested,
    ])],
  };
}

export default function useFavorites({
  token = null,
  userId = null,
  enabled = false,
} = {}) {
  const normalizedUserId = normalizeId(userId);

  const sessionKey = (
    enabled &&
    normalizedUserId &&
    typeof token === 'string' &&
    token.trim()
  ) ? `${normalizedUserId}:${token}` : null;

  const [state, setState] = useState(
    () => initialState(sessionKey)
  );

  const contextRef = useRef(null);

  const isCurrent = useCallback(
    (context) => Boolean(
      context &&
      context.active &&
      contextRef.current === context
    ),
    []
  );

  const updateState = useCallback(
    (context, updater) => {
      if (!isCurrent(context)) {
        return;
      }

      setState((previous) => {
        if (
          previous.sessionKey !== context.sessionKey
        ) {
          return previous;
        }

        return updater(previous);
      });
    },
    [isCurrent]
  );

  const abortQuery = useCallback(
    (context, name) => {
      const controller = context[name];

      if (controller) {
        controller.abort();
        context[name] = null;
      }
    },
    []
  );

  const loadPage = useCallback(
    async (
      context,
      requestedPage = 1,
      internal = false
    ) => {
      if (
        !isCurrent(context) ||
        (context.locked && !internal) ||
        !Number.isSafeInteger(requestedPage) ||
        requestedPage < 1 ||
        requestedPage > 10000
      ) {
        return null;
      }

      abortQuery(context, 'historyQuery');

      const controller = new AbortController();

      context.historyQuery = controller;

      const revision = context.revision;

      updateState(context, (previous) => ({
        ...previous,
        loading: true,
        error: '',
      }));

      try {
        let page = requestedPage;

        let response = await favoriteService
          .listFavorites(
            context.token,
            {
              page,
              pageSize: PAGE_SIZE,
            },
            controller.signal
          );

        if (
          !isCurrent(context) ||
          controller.signal.aborted ||
          context.revision !== revision
        ) {
          return null;
        }

        const lastPage = Math.max(
          1,
          response.total_pages
        );

        if (page > lastPage) {
          page = lastPage;

          response = await favoriteService
            .listFavorites(
              context.token,
              {
                page,
                pageSize: PAGE_SIZE,
              },
              controller.signal
            );
        }

        if (
          !isCurrent(context) ||
          controller.signal.aborted ||
          context.revision !== revision
        ) {
          return null;
        }

        const ids = response.items.map(
          (item) => item.publication_id
        );

        context.page = response.page;

        updateState(context, (previous) => ({
          ...previous,
          ...mergeMembership(previous, ids, ids),
          items: response.items,
          total: response.total,
          page: response.page,
          totalPages: response.total_pages,
          hasNext: response.has_next,
          hasPrevious: response.has_previous,
          error: '',
        }));

        return response;

      } catch (error) {
        if (
          isCurrent(context) &&
          !controller.signal.aborted &&
          context.revision === revision
        ) {
          updateState(context, (previous) => ({
            ...previous,
            error: errorMessage(
              error,
              'No se pudieron cargar los favoritos.'
            ),
          }));
        }

        return null;

      } finally {
        if (
          isCurrent(context) &&
          context.historyQuery === controller
        ) {
          context.historyQuery = null;

          updateState(context, (previous) => ({
            ...previous,
            loading: false,
          }));
        }
      }
    },
    [abortQuery, isCurrent, updateState]
  );

  useEffect(() => {
    const context = {
      sessionKey,
      token,
      active: Boolean(sessionKey),
      locked: false,
      revision: 0,
      page: 1,
      historyQuery: null,
      membershipQuery: null,
    };

    contextRef.current = context;

    setState(initialState(sessionKey));

    if (context.active) {
      void loadPage(context, 1);
    }

    return () => {
      context.active = false;

      abortQuery(context, 'historyQuery');
      abortQuery(context, 'membershipQuery');

      if (contextRef.current === context) {
        contextRef.current = null;
      }
    };
  }, [
    sessionKey,
    token,
    abortQuery,
    loadPage,
  ]);

  const refreshFavorites = useCallback(
    () => {
      const context = contextRef.current;

      if (
        !context ||
        context.sessionKey !== sessionKey
      ) {
        return Promise.resolve(null);
      }

      return loadPage(context, context.page);
    },
    [loadPage, sessionKey]
  );

  const setPage = useCallback(
    (page) => {
      const context = contextRef.current;

      if (
        !context ||
        context.sessionKey !== sessionKey
      ) {
        return Promise.resolve(null);
      }

      return loadPage(context, page);
    },
    [loadPage, sessionKey]
  );

  const checkFavorites = useCallback(
    async (publicationIds) => {
      const context = contextRef.current;

      if (
        !isCurrent(context) ||
        context.sessionKey !== sessionKey ||
        context.locked ||
        !Array.isArray(publicationIds) ||
        publicationIds.length > 100
      ) {
        return null;
      }

      const normalized = publicationIds.map(
        normalizeId
      );

      if (normalized.some((id) => !id)) {
        return null;
      }

      const ids = [...new Set(normalized)];

      abortQuery(context, 'membershipQuery');

      if (ids.length === 0) {
        updateState(context, (previous) => ({
          ...previous,
          checking: false,
          membershipError: '',
        }));

        return [];
      }

      const controller = new AbortController();

      context.membershipQuery = controller;

      const revision = context.revision;

      updateState(context, (previous) => ({
        ...previous,
        checking: true,
        membershipError: '',
      }));

      try {
        const confirmed = await favoriteService
          .getFavoriteIds(
            context.token,
            ids,
            controller.signal
          );

        if (
          !isCurrent(context) ||
          controller.signal.aborted ||
          context.revision !== revision
        ) {
          return null;
        }

        updateState(context, (previous) => ({
          ...previous,
          ...mergeMembership(
            previous,
            ids,
            confirmed
          ),
        }));

        return confirmed;

      } catch (error) {
        if (
          isCurrent(context) &&
          !controller.signal.aborted &&
          context.revision === revision
        ) {
          updateState(context, (previous) => ({
            ...previous,
            membershipError: errorMessage(
              error,
              'No se pudo consultar el estado de favoritos.'
            ),
          }));
        }

        return null;

      } finally {
        if (
          isCurrent(context) &&
          context.membershipQuery === controller
        ) {
          context.membershipQuery = null;

          updateState(context, (previous) => ({
            ...previous,
            checking: false,
          }));
        }
      }
    },
    [
      abortQuery,
      isCurrent,
      sessionKey,
      updateState,
    ]
  );

  const runMutation = useCallback(
    async (publicationId, action) => {
      const context = contextRef.current;
      const id = normalizeId(publicationId);

      if (
        !id ||
        !isCurrent(context) ||
        context.sessionKey !== sessionKey ||
        context.locked ||
        !['add', 'remove', 'toggle'].includes(action)
      ) {
        return false;
      }

      context.locked = true;
      context.revision += 1;

      abortQuery(context, 'historyQuery');
      abortQuery(context, 'membershipQuery');

      updateState(context, (previous) => ({
        ...previous,
        busy: true,
        busyIds: [id],
        loading: false,
        checking: false,
        mutationError: '',
        notice: '',
      }));

      try {
        let shouldAdd = action === 'add';

        if (action === 'toggle') {
          const confirmed = await favoriteService
            .getFavoriteIds(context.token, [id]);

          if (!isCurrent(context)) {
            return false;
          }

          shouldAdd = !confirmed.includes(id);
        }

        if (!isCurrent(context)) {
          return false;
        }

        if (shouldAdd) {
          await favoriteService.addFavorite(
            context.token,
            id
          );
        } else {
          await favoriteService.removeFavorite(
            context.token,
            id
          );
        }

        if (!isCurrent(context)) {
          return false;
        }

        updateState(context, (previous) => ({
          ...previous,
          ...mergeMembership(
            previous,
            [id],
            shouldAdd ? [id] : []
          ),
          notice: shouldAdd
            ? 'Publicacion guardada en favoritos.'
            : 'Publicacion eliminada de favoritos.',
        }));

        await loadPage(
          context,
          context.page,
          true
        );

        return isCurrent(context);

      } catch (error) {
        if (!isCurrent(context)) {
          return false;
        }

        updateState(context, (previous) => ({
          ...previous,
          mutationError: errorMessage(
            error,
            'No se pudo actualizar el favorito.'
          ),
        }));

        try {
          const confirmed = await favoriteService
            .getFavoriteIds(context.token, [id]);

          if (isCurrent(context)) {
            updateState(context, (previous) => ({
              ...previous,
              ...mergeMembership(
                previous,
                [id],
                confirmed
              ),
            }));
          }
        } catch {
          updateState(context, (previous) => ({
            ...previous,
            knownIds: previous.knownIds.filter(
              (value) => value !== id
            ),
            favoriteIds: previous.favoriteIds.filter(
              (value) => value !== id
            ),
            membershipError:
              'Estado del favorito sin confirmar.',
          }));
        }

        await loadPage(
          context,
          context.page,
          true
        );

        return false;

      } finally {
        context.locked = false;

        updateState(context, (previous) => ({
          ...previous,
          busy: false,
          busyIds: [],
        }));
      }
    },
    [
      abortQuery,
      isCurrent,
      loadPage,
      sessionKey,
      updateState,
    ]
  );

  const addFavorite = useCallback(
    (id) => runMutation(id, 'add'),
    [runMutation]
  );

  const removeFavorite = useCallback(
    (id) => runMutation(id, 'remove'),
    [runMutation]
  );

  const toggleFavorite = useCallback(
    (id) => runMutation(id, 'toggle'),
    [runMutation]
  );

  const clearNotice = useCallback(() => {
    const context = contextRef.current;

    if (context?.sessionKey === sessionKey) {
      updateState(context, (previous) => ({
        ...previous,
        notice: '',
      }));
    }
  }, [sessionKey, updateState]);

  const visibleState = (
    sessionKey &&
    state.sessionKey === sessionKey
  ) ? state : initialState(sessionKey);

  return {
    items: visibleState.items,
    favoriteIds: visibleState.favoriteIds,
    knownIds: visibleState.knownIds,
    total: visibleState.total,
    page: visibleState.page,
    pageSize: PAGE_SIZE,
    totalPages: visibleState.totalPages,
    hasNext: visibleState.hasNext,
    hasPrevious: visibleState.hasPrevious,
    loading: visibleState.loading,
    checking: visibleState.checking,
    busy: visibleState.busy,
    busyIds: visibleState.busyIds,
    error: visibleState.error,
    membershipError: visibleState.membershipError,
    mutationError: visibleState.mutationError,
    notice: visibleState.notice,
    refreshFavorites,
    setPage,
    checkFavorites,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    clearNotice,
  };
}
