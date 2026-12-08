import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  cartService,
} from '../services/cartService';

const EMPTY_CART = {
  items: [],
  subtotal_cents: 0,
  currency: 'USD',
};

function createInitialState(sessionKey = null) {
  return {
    sessionKey,
    cart: EMPTY_CART,
    loading: Boolean(sessionKey),
    busy: false,
    busyIds: [],
    error: '',
    notice: '',
  };
}

function getErrorMessage(error) {
  if (
    error instanceof Error &&
    error.message
  ) {
    return error.message;
  }

  return 'No se pudo completar la operaci\u00f3n del carrito.';
}

export default function useCart({
  token = null,
  userId = null,
  enabled = false,
} = {}) {
  const active = Boolean(
    enabled && token && userId
  );

  const sessionKey = active
    ? `${userId}:${token}`
    : null;

  const [state, setState] = useState(
    () => createInitialState(sessionKey)
  );

  const contextRef = useRef(null);

  useEffect(() => {
    if (!sessionKey) {
      contextRef.current = null;
      return undefined;
    }

    const context = {
      sessionKey,
      active: true,
      locked: false,
      controller: null,
      revision: 0,
    };

    contextRef.current = context;

    async function loadInitialCart() {
      const controller =
        new AbortController();

      context.controller = controller;

      const revision =
        ++context.revision;

      try {
        const cart =
          await cartService.getCart(
            token,
            controller.signal
          );

        if (
          !context.active ||
          contextRef.current !== context ||
          revision !== context.revision
        ) {
          return;
        }

        setState({
          ...createInitialState(sessionKey),
          cart,
          loading: false,
        });
      } catch (error) {
        if (
          controller.signal.aborted ||
          !context.active ||
          contextRef.current !== context ||
          revision !== context.revision
        ) {
          return;
        }

        setState({
          ...createInitialState(sessionKey),
          loading: false,
          error: getErrorMessage(error),
        });
      } finally {
        if (
          context.controller === controller
        ) {
          context.controller = null;
        }
      }
    }

    loadInitialCart();

    return () => {
      context.active = false;
      context.revision += 1;
      context.controller?.abort();

      if (
        contextRef.current === context
      ) {
        contextRef.current = null;
      }
    };
  }, [sessionKey, token]);

  const refreshCart = useCallback(async () => {
    const context = contextRef.current;

    if (
      !sessionKey ||
      !context ||
      !context.active ||
      context.sessionKey !== sessionKey ||
      context.locked
    ) {
      return null;
    }

    context.controller?.abort();

    const controller =
      new AbortController();

    context.controller = controller;

    const revision =
      ++context.revision;

    setState((previous) => ({
      ...(
        previous.sessionKey === sessionKey
          ? previous
          : createInitialState(sessionKey)
      ),
      loading: true,
      error: '',
      notice: '',
    }));

    try {
      const cart =
        await cartService.getCart(
          token,
          controller.signal
        );

      if (
        !context.active ||
        contextRef.current !== context ||
        revision !== context.revision
      ) {
        return null;
      }

      setState({
        ...createInitialState(sessionKey),
        cart,
        loading: false,
      });

      return cart;
    } catch (error) {
      if (
        controller.signal.aborted ||
        !context.active ||
        contextRef.current !== context ||
        revision !== context.revision
      ) {
        return null;
      }

      setState((previous) => ({
        ...previous,
        loading: false,
        error: getErrorMessage(error),
      }));

      return null;
    } finally {
      if (
        context.controller === controller
      ) {
        context.controller = null;
      }
    }
  }, [sessionKey, token]);

  const runMutation = useCallback(
    async (
      operation,
      publicationId,
      successMessage
    ) => {
      const context = contextRef.current;

      if (
        !sessionKey ||
        !context ||
        !context.active ||
        context.sessionKey !== sessionKey ||
        context.locked
      ) {
        return null;
      }

      context.locked = true;
      context.revision += 1;
      context.controller?.abort();
      context.controller = null;

      setState((previous) => ({
        ...(
          previous.sessionKey === sessionKey
            ? previous
            : createInitialState(sessionKey)
        ),
        loading: false,
        busy: true,
        busyIds: publicationId
          ? [publicationId]
          : [],
        error: '',
        notice: '',
      }));

      try {
        const cart = await operation();

        if (
          !context.active ||
          contextRef.current !== context
        ) {
          return null;
        }

        setState({
          ...createInitialState(sessionKey),
          cart,
          loading: false,
          notice: successMessage,
        });

        return cart;
      } catch (error) {
        if (
          !context.active ||
          contextRef.current !== context
        ) {
          return null;
        }

        setState((previous) => ({
          ...previous,
          loading: false,
          busy: false,
          busyIds: [],
          error: getErrorMessage(error),
          notice: '',
        }));

        return null;
      } finally {
        context.locked = false;
      }
    },
    [sessionKey]
  );

  const addItem = useCallback(
    (publicationId) =>
      runMutation(
        () =>
          cartService.addItem(
            token,
            publicationId
          ),
        publicationId,
        'Prenda agregada al carrito.'
      ),
    [runMutation, token]
  );

  const removeItem = useCallback(
    (publicationId) =>
      runMutation(
        () =>
          cartService.removeItem(
            token,
            publicationId
          ),
        publicationId,
        'Prenda eliminada del carrito.'
      ),
    [runMutation, token]
  );

  const clearCart = useCallback(
    () =>
      runMutation(
        () => cartService.clearCart(token),
        null,
        'Carrito vaciado correctamente.'
      ),
    [runMutation, token]
  );

  const clearNotice = useCallback(() => {
    setState((previous) => {
      if (
        previous.sessionKey !== sessionKey
      ) {
        return previous;
      }

      return {
        ...previous,
        notice: '',
      };
    });
  }, [sessionKey]);

  const currentState =
    active &&
    state.sessionKey === sessionKey
      ? state
      : createInitialState(sessionKey);

  const cart = currentState.cart;

  const cartIds = useMemo(
    () =>
      cart.items.map(
        (item) => item.publication_id
      ),
    [cart.items]
  );

  const availableCount = useMemo(
    () =>
      cart.items.filter(
        (item) => item.available
      ).length,
    [cart.items]
  );

  const unavailableCount =
    cart.items.length - availableCount;

  return {
    cart,
    cartIds,
    itemCount: cart.items.length,
    availableCount,
    unavailableCount,
    loading: currentState.loading,
    busy: currentState.busy,
    busyIds: currentState.busyIds,
    error: currentState.error,
    notice: currentState.notice,
    refreshCart,
    addItem,
    removeItem,
    clearCart,
    clearNotice,
  };
}
