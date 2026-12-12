import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import orderService from '../services/orderService';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const VALID_MODES = new Set([
  'purchases',
  'sales',
]);

const VALID_STATUSES = new Set([
  'pendiente',
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
]);

const PAGE_SIZE = 12;

const MAX_PAGE = 10000;

const EMPTY_HISTORY = {
  items: [],
  total: 0,
  page: 1,
  page_size: PAGE_SIZE,
  total_pages: 0,
  has_next: false,
  has_previous: false,
};

const INITIAL_FILTERS = {
  mode: 'purchases',
  status: '',
  page: 1,
  pageSize: PAGE_SIZE,
};

function validId(value) {
  return (
    typeof value === 'string' &&
    OBJECT_ID.test(value)
  );
}

function sameId(first, second) {
  return (
    validId(first) &&
    validId(second) &&
    first.toLowerCase() === second.toLowerCase()
  );
}

function normalizeId(value) {
  if (!validId(value)) {
    throw new Error(
      'Identificador de pedido inv\u00e1lido.'
    );
  }

  return value.toLowerCase();
}

function errorMessage(error, fallback) {
  if (
    error instanceof Error &&
    typeof error.message === 'string' &&
    error.message.trim()
  ) {
    return error.message.slice(0, 500);
  }

  return fallback;
}

function createState(sessionKey) {
  return {
    sessionKey,
    filters: { ...INITIAL_FILTERS },
    history: EMPTY_HISTORY,
    loading: Boolean(sessionKey),
    error: '',
    notice: '',
    busyIds: [],
    mutationErrors: {},
    selectedOrder: null,
    receipt: null,
    detailLoading: false,
    detailError: '',
    receiptLoading: false,
    receiptError: '',
  };
}

function validateFilters(filters) {
  if (
    !VALID_MODES.has(filters.mode) ||
    (
      filters.status !== '' &&
      !VALID_STATUSES.has(filters.status)
    ) ||
    !Number.isSafeInteger(filters.page) ||
    filters.page < 1 ||
    filters.page > MAX_PAGE ||
    filters.pageSize !== PAGE_SIZE
  ) {
    throw new Error(
      'Filtros comerciales inv\u00e1lidos.'
    );
  }

  return filters;
}

function validateParticipant(order, userId, mode) {
  if (
    !order ||
    !validId(order.id) ||
    !validId(order.buyer_id) ||
    !validId(order.seller_id) ||
    sameId(order.buyer_id, order.seller_id)
  ) {
    return false;
  }

  if (mode === 'purchases') {
    return sameId(order.buyer_id, userId);
  }

  if (mode === 'sales') {
    return sameId(order.seller_id, userId);
  }

  return (
    sameId(order.buyer_id, userId) ||
    sameId(order.seller_id, userId)
  );
}

function validateHistory(history, userId, filters) {
  if (
    !history ||
    !Array.isArray(history.items) ||
    !Number.isSafeInteger(history.total) ||
    history.total < 0 ||
    !Number.isSafeInteger(history.total_pages) ||
    history.total_pages < 0 ||
    history.page !== filters.page ||
    history.page_size !== filters.pageSize ||
    history.items.length > filters.pageSize ||
    history.items.length > history.total ||
    history.total_pages !== Math.ceil(
      history.total / filters.pageSize
    ) ||
    typeof history.has_next !== 'boolean' ||
    typeof history.has_previous !== 'boolean'
  ) {
    throw new Error(
      'Respuesta del historial comercial inv\u00e1lida.'
    );
  }

  const ids = new Set();

  for (const order of history.items) {
    if (
      !validateParticipant(
        order,
        userId,
        filters.mode
      ) ||
      (
        filters.status &&
        order.status !== filters.status
      )
    ) {
      throw new Error(
        'Pedido incompatible con el historial solicitado.'
      );
    }

    const id = normalizeId(order.id);

    if (ids.has(id)) {
      throw new Error(
        'El historial contiene pedidos duplicados.'
      );
    }

    ids.add(id);
  }

  return history;
}

function canTransition(order, userId, status) {
  if (
    !validateParticipant(order, userId) ||
    order.payment_status !== 'confirmado'
  ) {
    return false;
  }

  if (sameId(order.seller_id, userId)) {
    return (
      (
        order.status === 'confirmado' &&
        status === 'preparando'
      ) ||
      (
        order.status === 'preparando' &&
        status === 'enviado'
      )
    );
  }

  return (
    sameId(order.buyer_id, userId) &&
    order.status === 'enviado' &&
    status === 'entregado'
  );
}

function abortQuery(context, name) {
  const controller = context.controllers[name];

  if (controller) {
    controller.abort();
  }

  context.controllers[name] = null;
}

function createQuery(context, name) {
  abortQuery(context, name);

  const controller = new AbortController();

  context.controllers[name] = controller;

  return controller;
}

function isCurrentQuery(
  context,
  name,
  controller
) {
  return (
    context.active &&
    context.controllers[name] === controller &&
    !controller.signal.aborted
  );
}

function validateReceipt(receipt, order) {
  if (
    !receipt ||
    !validId(receipt.id) ||
    !sameId(receipt.order_id, order.id) ||
    receipt.currency !== 'USD' ||
    receipt.simulated !== true ||
    receipt.amount_cents !== order.total_cents ||
    receipt.status !== order.payment_status ||
    typeof receipt.reference !== 'string' ||
    !receipt.reference.startsWith('SIM-STYLENPL-')
  ) {
    throw new Error(
      'El comprobante no coincide con el pedido.'
    );
  }

  return receipt;
}

export default function useOrders({
  token = null,
  userId = null,
  enabled = false,
} = {}) {
  const sessionKey = (
    enabled &&
    typeof token === 'string' &&
    token &&
    validId(userId)
  )
    ? `${userId.toLowerCase()}:${token}`
    : null;

  const contextRef = useRef(null);

  const [state, setState] = useState(
    () => createState(sessionKey)
  );

  const patchState = useCallback(
    (context, update) => {
      if (
        !context.active ||
        contextRef.current !== context
      ) {
        return;
      }

      setState((previous) => {
        if (
          !context.active ||
          contextRef.current !== context ||
          previous.sessionKey !== context.sessionKey
        ) {
          return previous;
        }

        const patch = typeof update === 'function'
          ? update(previous)
          : update;

        return {
          ...previous,
          ...patch,
        };
      });
    },
    []
  );

  const loadHistory = useCallback(
    async (context, requestedFilters) => {
      if (
        !context.active ||
        contextRef.current !== context
      ) {
        return null;
      }

      const filters = validateFilters({
        ...requestedFilters,
      });

      context.filters = filters;

      const controller = createQuery(
        context,
        'history'
      );

      patchState(context, {
        filters,
        history: EMPTY_HISTORY,
        loading: true,
        error: '',
      });

      try {
        const query = {
          page: filters.page,
          pageSize: filters.pageSize,
          status: filters.status || undefined,
        };

        const history = filters.mode === 'sales'
          ? await orderService.listSales(
              context.token,
              query,
              controller.signal
            )
          : await orderService.listPurchases(
              context.token,
              query,
              controller.signal
            );

        if (
          !isCurrentQuery(
            context,
            'history',
            controller
          )
        ) {
          return null;
        }

        validateHistory(
          history,
          context.userId,
          filters
        );

        const lastPage = Math.max(
          1,
          history.total_pages
        );

        if (filters.page > lastPage) {
          return loadHistory(context, {
            ...filters,
            page: lastPage,
          });
        }

        patchState(context, {
          history,
          loading: false,
          error: '',
        });

        return history;

      } catch (error) {
        if (
          !isCurrentQuery(
            context,
            'history',
            controller
          )
        ) {
          return null;
        }

        patchState(context, {
          history: EMPTY_HISTORY,
          loading: false,
          error: errorMessage(
            error,
            'No se pudo consultar el historial.'
          ),
        });

        return null;

      } finally {
        if (
          context.controllers.history === controller
        ) {
          context.controllers.history = null;
        }
      }
    },
    [patchState]
  );

  useEffect(() => {
    if (!sessionKey) {
      contextRef.current = null;
      setState(createState(null));
      return undefined;
    }

    const context = {
      sessionKey,
      token,
      userId: userId.toLowerCase(),
      active: true,
      filters: { ...INITIAL_FILTERS },
      controllers: {
        history: null,
        detail: null,
        receipt: null,
      },
      mutations: new Set(),
      selectedOrderId: null,
    };

    contextRef.current = context;

    setState(createState(sessionKey));

    void loadHistory(
      context,
      context.filters
    );

    return () => {
      context.active = false;

      abortQuery(context, 'history');
      abortQuery(context, 'detail');
      abortQuery(context, 'receipt');

      if (contextRef.current === context) {
        contextRef.current = null;
      }
    };
  }, [
    sessionKey,
    token,
    userId,
    loadHistory,
  ]);

  const getContext = useCallback(() => {
    const context = contextRef.current;

    if (
      !context ||
      !context.active ||
      context.sessionKey !== sessionKey
    ) {
      return null;
    }

    return context;
  }, [sessionKey]);

  const closeDetails = useCallback(() => {
    const context = getContext();

    if (!context) {
      return;
    }

    context.selectedOrderId = null;

    abortQuery(context, 'detail');
    abortQuery(context, 'receipt');

    patchState(context, {
      selectedOrder: null,
      receipt: null,
      detailLoading: false,
      detailError: '',
      receiptLoading: false,
      receiptError: '',
    });
  }, [getContext, patchState]);

  const changeFilters = useCallback(
    (changes) => {
      const context = getContext();

      if (!context || context.mutations.size) {
        return Promise.resolve(null);
      }

      const filters = validateFilters({
        ...context.filters,
        ...changes,
      });

      closeDetails();

      patchState(context, {
        notice: '',
        mutationErrors: {},
      });

      return loadHistory(context, filters);
    },
    [
      getContext,
      closeDetails,
      patchState,
      loadHistory,
    ]
  );

  const setMode = useCallback(
    (mode) => changeFilters({
      mode,
      status: '',
      page: 1,
    }),
    [changeFilters]
  );

  const setStatusFilter = useCallback(
    (status) => changeFilters({
      status,
      page: 1,
    }),
    [changeFilters]
  );

  const setPage = useCallback(
    (page) => changeFilters({ page }),
    [changeFilters]
  );

  const refresh = useCallback(() => {
    const context = getContext();

    if (!context || context.mutations.size) {
      return Promise.resolve(null);
    }

    return loadHistory(
      context,
      context.filters
    );
  }, [getContext, loadHistory]);

  const openDetails = useCallback(
    async (orderId) => {
      const context = getContext();

      if (!context || context.mutations.size) {
        return null;
      }

      const id = normalizeId(orderId);

      closeDetails();

      context.selectedOrderId = id;

      const controller = createQuery(
        context,
        'detail'
      );

      patchState(context, {
        detailLoading: true,
        detailError: '',
      });

      try {
        const order = await orderService.getOrder(
          context.token,
          id,
          controller.signal
        );

        if (
          !isCurrentQuery(
            context,
            'detail',
            controller
          )
        ) {
          return null;
        }

        if (
          !validateParticipant(
            order,
            context.userId
          ) ||
          !sameId(order.id, id)
        ) {
          throw new Error(
            'No se pudo verificar el pedido solicitado.'
          );
        }

        patchState(context, {
          selectedOrder: order,
          detailLoading: false,
        });

        return order;

      } catch (error) {
        if (
          isCurrentQuery(
            context,
            'detail',
            controller
          )
        ) {
          patchState(context, {
            selectedOrder: null,
            detailLoading: false,
            detailError: errorMessage(
              error,
              'No se pudo consultar el pedido.'
            ),
          });
        }

        return null;

      } finally {
        if (
          context.controllers.detail === controller
        ) {
          context.controllers.detail = null;
        }
      }
    },
    [
      getContext,
      closeDetails,
      patchState,
    ]
  );

  const openReceipt = useCallback(
    async (orderId) => {
      const context = getContext();

      if (!context || context.mutations.size) {
        return null;
      }

      const id = normalizeId(orderId);

      const order = await openDetails(id);

      if (
        !order ||
        !context.active ||
        contextRef.current !== context ||
        context.selectedOrderId !== id ||
        context.mutations.size
      ) {
        return null;
      }

      const controller = createQuery(
        context,
        'receipt'
      );

      patchState(context, {
        receipt: null,
        receiptLoading: true,
        receiptError: '',
      });

      try {
        const receipt = await orderService.getReceipt(
          context.token,
          id,
          controller.signal
        );

        if (
          !isCurrentQuery(
            context,
            'receipt',
            controller
          )
        ) {
          return null;
        }

        validateReceipt(receipt, order);

        patchState(context, {
          receipt,
          receiptLoading: false,
        });

        return receipt;

      } catch (error) {
        if (
          isCurrentQuery(
            context,
            'receipt',
            controller
          )
        ) {
          patchState(context, {
            receipt: null,
            receiptLoading: false,
            receiptError: errorMessage(
              error,
              'No se pudo consultar el comprobante.'
            ),
          });
        }

        return null;

      } finally {
        if (
          context.controllers.receipt === controller
        ) {
          context.controllers.receipt = null;
        }
      }
    },
    [
      getContext,
      openDetails,
      patchState,
    ]
  );

  const closeReceipt = useCallback(() => {
    const context = getContext();

    if (!context) {
      return;
    }

    abortQuery(context, 'receipt');

    patchState(context, {
      receipt: null,
      receiptLoading: false,
      receiptError: '',
    });
  }, [getContext, patchState]);

  const updateStatus = useCallback(
    async (orderId, newStatus) => {
      const context = getContext();

      if (!context || context.mutations.size) {
        return null;
      }

      const id = normalizeId(orderId);

      if (
        ![
          'preparando',
          'enviado',
          'entregado',
        ].includes(newStatus)
      ) {
        return null;
      }

      // Acquire the lock before the first await.
      context.mutations.add(id);

      abortQuery(context, 'history');
      abortQuery(context, 'detail');
      abortQuery(context, 'receipt');

      patchState(context, (previous) => ({
        busyIds: [id],
        loading: false,
        detailLoading: false,
        receiptLoading: false,
        receipt: null,
        notice: '',
        mutationErrors: {
          ...previous.mutationErrors,
          [id]: '',
        },
      }));

      let updatedOrder = null;

      try {
        const controller = createQuery(
          context,
          'detail'
        );

        let currentOrder;

        try {
          currentOrder = await orderService.getOrder(
            context.token,
            id,
            controller.signal
          );
        } finally {
          if (
            context.controllers.detail === controller
          ) {
            context.controllers.detail = null;
          }
        }

        if (
          !context.active ||
          contextRef.current !== context ||
          controller.signal.aborted
        ) {
          return null;
        }

        if (
          !sameId(currentOrder?.id, id) ||
          !canTransition(
            currentOrder,
            context.userId,
            newStatus
          )
        ) {
          throw new Error(
            'El cambio de estado ya no est\u00e1 disponible.'
          );
        }

        // Do not automatically abort a submitted mutation.
        const result = await orderService.updateStatus(
          context.token,
          id,
          newStatus
        );

        if (
          !context.active ||
          contextRef.current !== context
        ) {
          return null;
        }

        if (
          !validateParticipant(
            result,
            context.userId
          ) ||
          !sameId(result.id, id) ||
          result.status !== newStatus
        ) {
          throw new Error(
            'No se pudo confirmar el cambio de estado.'
          );
        }

        updatedOrder = result;

        patchState(context, (previous) => ({
          selectedOrder:
            context.selectedOrderId === id
              ? result
              : previous.selectedOrder,
          history: {
            ...previous.history,
            items: previous.history.items.map(
              (order) => sameId(order.id, id)
                ? result
                : order
            ),
          },
          notice:
            'Estado del pedido actualizado correctamente.',
        }));

      } catch (error) {
        patchState(context, (previous) => ({
          mutationErrors: {
            ...previous.mutationErrors,
            [id]: errorMessage(
              error,
              'No se pudo actualizar el pedido.'
            ),
          },
        }));

      } finally {
        if (
          context.active &&
          contextRef.current === context
        ) {
          try {
            // Reconcile even when the result is uncertain.
            await loadHistory(
              context,
              context.filters
            );

            if (
              context.active &&
              context.selectedOrderId === id &&
              !updatedOrder
            ) {
              const controller = createQuery(
                context,
                'detail'
              );

              patchState(context, {
                detailLoading: true,
                detailError: '',
              });

              try {
                const latest = await orderService.getOrder(
                  context.token,
                  id,
                  controller.signal
                );

                if (
                  isCurrentQuery(
                    context,
                    'detail',
                    controller
                  ) &&
                  context.selectedOrderId === id
                ) {
                  if (
                    !sameId(latest?.id, id) ||
                    !validateParticipant(
                      latest,
                      context.userId
                    )
                  ) {
                    patchState(context, {
                      selectedOrder: null,
                      detailLoading: false,
                      detailError:
                        'Pedido actualizado no verificable.',
                    });
                  } else {
                    patchState(context, {
                      selectedOrder: latest,
                      detailLoading: false,
                    });
                  }
                }

              } catch (error) {
                if (
                  isCurrentQuery(
                    context,
                    'detail',
                    controller
                  )
                ) {
                  patchState(context, {
                    selectedOrder: null,
                    detailLoading: false,
                    detailError: errorMessage(
                      error,
                      'Consulta de estado pendiente.'
                    ),
                  });
                }

              } finally {
                if (
                  context.controllers.detail === controller
                ) {
                  context.controllers.detail = null;
                }
              }
            }

          } finally {
            context.mutations.delete(id);

            patchState(context, {
              busyIds: [],
            });
          }
        } else {
          context.mutations.delete(id);
        }
      }

      return updatedOrder;
    },
    [
      getContext,
      patchState,
      loadHistory,
    ]
  );

  const clearNotice = useCallback(() => {
    const context = getContext();

    if (context) {
      patchState(context, {
        notice: '',
      });
    }
  }, [getContext, patchState]);

  const visibleState = (
    state.sessionKey === sessionKey
  )
    ? state
    : createState(sessionKey);

  return {
    filters: visibleState.filters,
    history: visibleState.history,
    orders: visibleState.history.items,
    total: visibleState.history.total,
    page: visibleState.filters.page,
    totalPages: visibleState.history.total_pages,
    hasNext: visibleState.history.has_next,
    hasPrevious: visibleState.history.has_previous,
    loading: visibleState.loading,
    error: visibleState.error,
    notice: visibleState.notice,
    busy: visibleState.busyIds.length > 0,
    busyIds: visibleState.busyIds,
    mutationErrors: visibleState.mutationErrors,
    selectedOrder: visibleState.selectedOrder,
    receipt: visibleState.receipt,
    detailLoading: visibleState.detailLoading,
    detailError: visibleState.detailError,
    receiptLoading: visibleState.receiptLoading,
    receiptError: visibleState.receiptError,
    setMode,
    setStatusFilter,
    setPage,
    refresh,
    openDetails,
    closeDetails,
    openReceipt,
    closeReceipt,
    updateStatus,
    clearNotice,
  };
}
