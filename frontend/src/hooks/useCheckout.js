import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  checkoutService,
  createCheckoutKey,
  buildCheckoutPayload,
  validateCheckoutResponse,
} from '../services/checkoutService';

import {
  checkoutResolutionService,
  CHECKOUT_RESOLUTION_STATUSES,
} from '../services/checkoutResolutionService';

const STORAGE_PREFIX = 'stylenpl_checkout_v1:';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const STORAGE_VERSION = 1;

const EMPTY_STATE = Object.freeze({
  sessionKey: null,
  busy: false,
  pending: null,
  result: null,
  error: '',
  notice: '',
  storageBlocked: false,
});

const activeOperations = new Set();

function getStorageKey(userId) {
  if (
    typeof userId !== 'string' ||
    !OBJECT_ID.test(userId)
  ) {
    throw new Error(
      'Identificador de usuario inv\u00e1lido.'
    );
  }

  return STORAGE_PREFIX + userId.toLowerCase();
}

function getErrorMessage(error) {
  return (
    error instanceof Error &&
    error.message
  )
    ? error.message
    : 'No se pudo confirmar la operaci\u00f3n.';
}

function createCartSnapshot(cart) {
  return {
    currency: 'USD',
    subtotal_cents: cart.subtotal_cents,
    items: cart.items.map((item) => ({
      publication_id: item.publication_id,
      clothing_id: item.clothing_id,
      seller_id: item.seller_id,
      title: item.title,
      price_cents: item.price_cents,
      available: true,
    })),
  };
}

function validateStoredRecord(record, userId) {
  if (
    !record ||
    record.version !== STORAGE_VERSION ||
    record.userId !== userId ||
    !['pending', 'completed'].includes(
      record.phase
    ) ||
    typeof record.createdAt !== 'string' ||
    !Number.isFinite(
      Date.parse(record.createdAt)
    ) ||
    !record.payload ||
    !record.cart
  ) {
    throw new Error(
      'El registro local de compra no es v\u00e1lido.'
    );
  }

  const payload = buildCheckoutPayload(
    record.cart,
    record.payload.payment_method,
    record.payload.idempotency_key
  );

  if (
    JSON.stringify(payload) !==
    JSON.stringify(record.payload)
  ) {
    throw new Error(
      'La compra pendiente contiene datos inconsistentes.'
    );
  }

  if (record.phase === 'completed') {
    const result = validateCheckoutResponse(
      record.result
    );

    if (
      result.buyer_id.toLowerCase() !== userId
    ) {
      throw new Error(
        'El resultado pertenece a otro usuario.'
      );
    }

    const expected = new Map(
      payload.items.map((item) => [
        item.publication_id,
        item.expected_price_cents,
      ])
    );

    const purchased = result.orders.flatMap(
      (order) => order.items
    );

    if (
      result.total_cents !==
        payload.expected_total_cents ||
      purchased.length !== expected.size ||
      purchased.some(
        (item) =>
          expected.get(
            item.publication_id.toLowerCase()
          ) !== item.price_cents
      ) ||
      result.payments.some(
        (payment) =>
          payment.method !== payload.payment_method
      )
    ) {
      throw new Error(
        'El resultado local no coincide con la compra.'
      );
    }
  }

  return record;
}

function readRecord(userId) {
  const key = getStorageKey(userId);

  const raw = globalThis.localStorage.getItem(
    key
  );

  if (raw === null) {
    return null;
  }

  return validateStoredRecord(
    JSON.parse(raw),
    userId
  );
}

function writeRecord(userId, record) {
  const key = getStorageKey(userId);

  validateStoredRecord(
    record,
    userId
  );

  const serialized = JSON.stringify(record);

  globalThis.localStorage.setItem(
    key,
    serialized
  );

  if (
    globalThis.localStorage.getItem(key) !==
    serialized
  ) {
    throw new Error(
      'No se pudo conservar el registro de compra.'
    );
  }
}

function removeRecord(userId) {
  const key = getStorageKey(userId);

  globalThis.localStorage.removeItem(key);

  if (
    globalThis.localStorage.getItem(key) !== null
  ) {
    throw new Error(
      'No se pudo cerrar el registro de compra.'
    );
  }
}

function createInitialState(sessionKey, userId) {
  const initial = {
    ...EMPTY_STATE,
    sessionKey,
  };

  if (!sessionKey || !userId) {
    return initial;
  }

  try {
    const record = readRecord(userId);

    if (!record) {
      return initial;
    }

    if (record.phase === 'completed') {
      return {
        ...initial,
        pending: record,
        notice: 'Consulta el servidor para recuperar tu compra anterior.',
      };
    }

    return {
      ...initial,
      pending: record,
      notice: (
        'Se recuper\u00f3 una compra pendiente. ' +
        'Reintenta la misma operaci\u00f3n.'
      ),
    };
  } catch {
    return {
      ...initial,
      storageBlocked: true,
      error: (
        'No se pudo recuperar el registro local. ' +
        'No se iniciar\u00e1 otra compra hasta resolverlo.'
      ),
    };
  }
}

export default function useCheckout({
  token = null,
  userId = null,
  enabled = false,
  cart = null,
  onPurchased,
} = {}) {
  const normalizedUserId = (
    typeof userId === 'string' &&
    OBJECT_ID.test(userId)
  )
    ? userId.toLowerCase()
    : null;

  const sessionKey = (
    enabled &&
    token &&
    normalizedUserId
  )
    ? `${normalizedUserId}:${token}`
    : null;

  const [state, setState] = useState(
    () => createInitialState(
      sessionKey,
      normalizedUserId
    )
  );

  const contextRef = useRef(null);

  useEffect(() => {
    const context = {
      sessionKey,
      userId: normalizedUserId,
      active: true,
      locked: false,
    };

    contextRef.current = context;

    setState(
      createInitialState(
        sessionKey,
        normalizedUserId
      )
    );

    function handleStorage(event) {
      if (
        !context.active ||
        context.locked ||
        !context.userId
      ) {
        return;
      }

      if (
        event.key === null ||
        event.key === getStorageKey(
          context.userId
        )
      ) {
        setState(
          createInitialState(
            sessionKey,
            context.userId
          )
        );
      }
    }

    if (sessionKey) {
      globalThis.addEventListener(
        'storage',
        handleStorage
      );
    }

    return () => {
      context.active = false;

      globalThis.removeEventListener(
        'storage',
        handleStorage
      );
    };
  }, [sessionKey, normalizedUserId]);

  const confirmPurchase = useCallback(
    async (paymentMethod) => {
      const context = contextRef.current;

      if (
        !sessionKey ||
        !context ||
        !context.active ||
        context.sessionKey !== sessionKey ||
        context.locked ||
        activeOperations.has(context.userId)
      ) {
        return null;
      }

      context.locked = true;

      activeOperations.add(context.userId);

      let record = null;

      let submitted = false;

      let storageBlocked = false;

      const isCurrent = () => (
        context.active &&
        contextRef.current === context
      );

      function updateState(changes) {
        if (!isCurrent()) {
          return;
        }

        setState((previous) => ({
          ...previous,
          ...changes,
          sessionKey,
        }));
      }

      async function executePurchase() {
        updateState({
          busy: true,
          error: '',
          notice: '',
        });

        try {
          record = readRecord(context.userId);
        } catch (error) {
          storageBlocked = true;
          throw error;
        }

        if (record?.phase === 'completed') {
          updateState({
            pending: record,
            result: null,
            notice: 'Consulta el servidor para recuperar la compra.',
          });

          return null;
        }

        if (!record) {
          const key = createCheckoutKey();

          const payload = buildCheckoutPayload(
            cart,
            paymentMethod,
            key
          );

          record = {
            version: STORAGE_VERSION,
            userId: context.userId,
            phase: 'pending',
            createdAt: new Date().toISOString(),
            payload,
            cart: createCartSnapshot(cart),
          };

          try {
            writeRecord(
              context.userId,
              record
            );
          } catch (error) {
            storageBlocked = true;
            throw error;
          }
        }

        updateState({
          pending: record,
          result: null,
          storageBlocked: false,
        });

        if (!isCurrent()) {
          return null;
        }

        submitted = true;

        const result = await checkoutService.checkout(
          token,
          record.payload
        );

        if (
          result.buyer_id.toLowerCase() !==
          context.userId
        ) {
          throw new Error(
            'La compra no pertenece al usuario autenticado.'
          );
        }

        const completed = {
          ...record,
          phase: 'completed',
          result,
        };

        let persistenceWarning = '';

        try {
          writeRecord(
            context.userId,
            completed
          );
        } catch {
          persistenceWarning = (
            'La compra fue confirmada, pero no se pudo ' +
            'guardar su resultado local. Consulta tus compras.'
          );
        }

        updateState({
          pending: null,
          result,
          error: '',
          storageBlocked: Boolean(
            persistenceWarning
          ),
          notice: persistenceWarning ||
            'Compra simulada confirmada correctamente.',
        });

        if (
          isCurrent() &&
          typeof onPurchased === 'function'
        ) {
          try {
            const refreshed = await onPurchased(
              result
            );

            if (refreshed === null) {
              throw new Error(
                'Carrito no actualizado.'
              );
            }
          } catch {
            updateState({
              notice: (
                'La compra fue confirmada. ' +
                'Actualiza el carrito manualmente.'
              ),
            });
          }
        }

        return result;
      }

      try {
        if (
          !globalThis.navigator?.locks?.request
        ) {
          throw new Error(
            'El navegador no permite coordinar compras ' +
            'entre pesta\u00f1as. Utiliza un navegador compatible.'
          );
        }

        return await globalThis.navigator.locks.request(
          getStorageKey(context.userId),
          { mode: 'exclusive', ifAvailable: true },
          async (lock) => {
            if (!lock) {
              updateState({
                error: (
                  'Existe una compra en proceso ' +
                  'en otra pesta\u00f1a.'
                ),
              });

              return null;
            }

            if (!isCurrent()) {
              return null;
            }

            return executePurchase();
          }
        );
      } catch (error) {
        updateState({
          pending: (
            record?.phase === 'pending'
              ? record
              : null
          ),
          storageBlocked,
          error: getErrorMessage(error),
          notice: submitted
            ? (
                'El resultado de la compra no se pudo ' +
                'confirmar. Reintenta con la misma clave.'
              )
            : '',
        });

        return null;
      } finally {
        context.locked = false;

        activeOperations.delete(
          context.userId
        );

        updateState({
          busy: false,
        });
      }
    },
    [
      sessionKey,
      token,
      cart,
      onPurchased,
    ]
  );


  const resolvePending = useCallback(
    async (cancel = false) => {
      const context = contextRef.current;

      if (
        !sessionKey ||
        !context ||
        !context.active ||
        context.sessionKey !== sessionKey ||
        context.locked ||
        activeOperations.has(context.userId)
      ) {
        return null;
      }

      context.locked = true;
      activeOperations.add(context.userId);

      const isCurrent = () => (
        context.active &&
        contextRef.current === context
      );

      function updateState(changes) {
        if (isCurrent()) {
          setState((previous) => ({
            ...previous,
            ...changes,
            sessionKey,
          }));
        }
      }

      updateState({
        busy: true,
        error: '',
        notice: '',
      });

      try {
        if (!globalThis.navigator?.locks?.request) {
          throw new Error(
            'El navegador no permite recuperar compras de forma segura.'
          );
        }

        return await globalThis.navigator.locks.request(
          getStorageKey(context.userId),
          { mode: 'exclusive', ifAvailable: true },
          async (lock) => {
            if (!lock) {
              throw new Error(
                'Existe una operaci\u00f3n activa en otra pesta\u00f1a.'
              );
            }

            if (!isCurrent()) {
              return null;
            }

            const record = readRecord(context.userId);

            if (!record) {
              updateState({
                pending: null,
                result: null,
                storageBlocked: false,
                notice: 'No existe una compra pendiente.',
              });

              return null;
            }

            updateState({
              pending: record,
              result: null,
            });

            // Completed records can only be consulted.
            const resolution = (
              cancel === true &&
              record.phase === 'pending'
            )
              ? await checkoutResolutionService.cancel(
                  token,
                  context.userId,
                  record.payload
                )
              : await checkoutResolutionService.consult(
                  token,
                  context.userId,
                  record.payload
                );

            if (!isCurrent()) {
              return null;
            }

            const latest = readRecord(context.userId);

            if (
              !latest ||
              JSON.stringify(latest) !== JSON.stringify(record)
            ) {
              throw new Error(
                'El registro local ha cambiado. Consulta nuevamente.'
              );
            }

            switch (resolution.status) {
              case CHECKOUT_RESOLUTION_STATUSES.CONFIRMED: {
                const result = resolution.checkout;

                if (
                  record.phase === 'completed' &&
                  record.result.id !== result.id
                ) {
                  throw new Error(
                    'El identificador de compra no coincide.'
                  );
                }

                const completed = {
                  ...record,
                  phase: 'completed',
                  result,
                };

                writeRecord(context.userId, completed);

                updateState({
                  pending: null,
                  result,
                  storageBlocked: false,
                  notice: 'Compra recuperada y verificada en el servidor.',
                });

                if (
                  isCurrent() &&
                  typeof onPurchased === 'function'
                ) {
                  try {
                    const refreshed = await onPurchased(result);

                    if (refreshed === null) {
                      throw new Error('Carrito no actualizado.');
                    }
                  } catch {
                    updateState({
                      notice: (
                        'Compra recuperada. ' +
                        'Actualiza el carrito manualmente.'
                      ),
                    });
                  }
                }

                return resolution;
              }

              case CHECKOUT_RESOLUTION_STATUSES.UNRESOLVED:
                updateState({
                  pending: record,
                  result: null,
                  storageBlocked: false,
                  notice: (
                    'La compra sigue sin resolverse. ' +
                    'Conserva la operaci\u00f3n original.'
                  ),
                });

                return resolution;

              case CHECKOUT_RESOLUTION_STATUSES.CANCELLED:
                if (record.phase === 'completed') {
                  throw new Error(
                    'Estado comercial inconsistente. Consulta tus compras.'
                  );
                }

                removeRecord(context.userId);

                updateState({
                  pending: null,
                  result: null,
                  storageBlocked: false,
                  notice: (
                    'Operaci\u00f3n anulada y verificada en el servidor.'
                  ),
                });

                return resolution;

              default:
                throw new Error(
                  'Estado de resoluci\u00f3n desconocido.'
                );
            }
          }
        );
      } catch (error) {
        updateState({
          error: getErrorMessage(error),
          notice: (
            'No se pudo verificar la operaci\u00f3n. ' +
            'Conserva el registro original.'
          ),
        });

        return null;
      } finally {
        context.locked = false;
        activeOperations.delete(context.userId);

        updateState({
          busy: false,
        });
      }
    },
    [sessionKey, token, onPurchased]
  );

  const consultPending = useCallback(
    () => resolvePending(false),
    [resolvePending]
  );

  const cancelPending = useCallback(
    () => resolvePending(true),
    [resolvePending]
  );

  const acknowledgeResult = useCallback(
    async () => {
      const context = contextRef.current;

      if (
        !context ||
        !context.active ||
        context.sessionKey !== sessionKey ||
        context.locked ||
        activeOperations.has(context.userId)
      ) {
        return false;
      }

      context.locked = true;

      activeOperations.add(context.userId);

      const isCurrent = () => (
        context.active &&
        contextRef.current === context
      );

      try {
        if (
          !globalThis.navigator?.locks?.request
        ) {
          throw new Error(
            'No se puede cerrar el registro de forma segura.'
          );
        }

        return await globalThis.navigator.locks.request(
          getStorageKey(context.userId),
          { mode: 'exclusive', ifAvailable: true },
          async (lock) => {
            if (!lock || !isCurrent()) {
              return false;
            }

            const record = readRecord(
              context.userId
            );

            if (record?.phase !== 'completed') {
              throw new Error(
                'La compra pendiente debe recuperarse ' +
                'antes de iniciar otra operaci\u00f3n.'
              );
            }

            if (
              record.result.id !== state.result?.id
            ) {
              throw new Error(
                'El resultado comercial ha cambiado.'
              );
            }

            removeRecord(context.userId);

            if (isCurrent()) {
              setState({
                ...EMPTY_STATE,
                sessionKey,
              });
            }

            return true;
          }
        );
      } catch (error) {
        if (isCurrent()) {
          setState((previous) => ({
            ...previous,
            error: getErrorMessage(error),
          }));
        }

        return false;
      } finally {
        context.locked = false;

        activeOperations.delete(
          context.userId
        );
      }
    },
    [sessionKey, state.result]
  );

  const reloadRecovery = useCallback(
    () => {
      const context = contextRef.current;

      if (
        !context ||
        !context.active ||
        context.sessionKey !== sessionKey ||
        context.locked ||
        activeOperations.has(context.userId)
      ) {
        return;
      }

      setState(
        createInitialState(
          sessionKey,
          normalizedUserId
        )
      );
    },
    [sessionKey, normalizedUserId]
  );

  const clearError = useCallback(
    () => {
      setState((previous) => {
        if (
          previous.sessionKey !== sessionKey ||
          previous.storageBlocked
        ) {
          return previous;
        }

        return {
          ...previous,
          error: '',
        };
      });
    },
    [sessionKey]
  );

  const visibleState = (
    sessionKey &&
    state.sessionKey === sessionKey
  )
    ? state
    : EMPTY_STATE;

  return {
    busy: visibleState.busy,
    pending: Boolean(visibleState.pending),
    pendingPaymentMethod:
      visibleState.pending?.payload.payment_method
      ?? null,
    pendingCart:
      visibleState.pending?.cart ?? null,
    result: visibleState.result,
    error: visibleState.error,
    notice: visibleState.notice,
    storageBlocked: visibleState.storageBlocked,
    confirmPurchase,
    consultPending,
    cancelPending,
    canCancelPending: visibleState.pending?.phase === 'pending',
    acknowledgeResult,
    reloadRecovery,
    clearError,
  };
}
