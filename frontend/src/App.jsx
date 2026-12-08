import { useEffect, useState } from 'react'
import HomePage from './pages/HomePage'
import DashboardPage from './pages/DashboardPage'
import AppFooter from './components/AppFooter'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import WardrobePage from './pages/WardrobePage'
import ExchangePage from './pages/ExchangePage'
import MarketplacePage from './pages/MarketplacePage'
import FavoritesPage from './pages/FavoritesPage'
import useFavorites from './hooks/useFavorites'
import CartPage from './pages/CartPage'
import useCart from './hooks/useCart'
import useCheckout from './hooks/useCheckout'
import CheckoutPage from './pages/CheckoutPage'
import CheckoutSuccessPage from './pages/CheckoutSuccessPage'
import OrdersPage from './pages/OrdersPage'
import ProfilePage from './pages/ProfilePage'
import { sessionService } from './services/sessionService'
import RoleNavigation, { getAllowedPages, getDefaultPage } from './components/RoleNavigation'
import { useAuthenticatedUser } from './hooks/useAuthenticatedUser'
import AdminDashboardPage from './pages/AdminDashboardPage'
import AdminUsersPage from './pages/AdminUsersPage'
import AdminClothingPage from './pages/AdminClothingPage'
import AdminExchangesPage from './pages/AdminExchangesPage'
import AdminRequestsPage from './pages/AdminRequestsPage'
import AdminAuditPage from './pages/AdminAuditPage'
import './App.css'

function App() {
  const [token, setToken] = useState(() => sessionService.getToken())
  const [page, setPage] = useState('dashboard')
  const [receiptRequest, setReceiptRequest] = useState(null)
  const [authPage, setAuthPage] = useState('home')
  const [sessionMessage, setSessionMessage] = useState('')

  const session = useAuthenticatedUser(token)

  const shoppingCart = useCart({
    token,
    userId: session.user?.id ?? null,
    enabled:
      session.isAuthenticated &&
      session.isStandardUser,
  })

  const favorites = useFavorites({
    token,
    userId: session.user?.id ?? null,
    enabled:
      session.isAuthenticated &&
      session.isStandardUser,
  })

  const checkout = useCheckout({
    token,
    userId: session.user?.id ?? null,
    enabled:
      session.isAuthenticated &&
      session.isStandardUser,
    cart: shoppingCart.cart,
    onPurchased: shoppingCart.refreshCart,
  })

  const commercialBusy = Boolean(
    session.isAuthenticated &&
    session.isStandardUser &&
    (
      checkout.busy ||
      shoppingCart.busy ||
      favorites.busy
    )
  )

  useEffect(() => {
    if (!commercialBusy) {
      return
    }

    function protectCommercialOperation(event) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener(
      'beforeunload',
      protectCommercialOperation
    )

    return () => {
      window.removeEventListener(
        'beforeunload',
        protectCommercialOperation
      )
    }
  }, [commercialBusy])

  const allowedPages = getAllowedPages(session.role)

  const requestedPage = allowedPages.includes(page)
    ? page
    : getDefaultPage(session.role)

  const activePage = session.isStandardUser &&
    requestedPage === 'checkout' &&
    checkout.result
    ? 'checkout-success'
    : requestedPage


  useEffect(() => {
    function handleSessionExpired() {
      sessionService.clearToken()
      setSessionMessage('Tu sesión ha expirado. Inicia sesión nuevamente.')
      setToken(null)
      setReceiptRequest(null)
      setPage('dashboard')
      setAuthPage('login')
    }

    window.addEventListener('stylenpl:session-expired', handleSessionExpired)

    return () => {
      window.removeEventListener('stylenpl:session-expired', handleSessionExpired)
    }
  }, [])

  function handleLogin(accessToken) {
    sessionService.saveToken(accessToken)
    setSessionMessage('')
    setToken(accessToken)
    setReceiptRequest(null)
    setPage('dashboard')
    window.scrollTo(0, 0)
  }

  function navigateAuth(destination) {
    setAuthPage(destination)
    window.scrollTo(0, 0)
  }

  function navigatePage(destination) {
    if (commercialBusy) {
      return
    }

    if (
      !session.isAuthenticated ||
      !allowedPages.includes(destination)
    ) {
      return
    }

    if (
      ['cart', 'checkout'].includes(destination) &&
      session.isStandardUser
    ) {
      void shoppingCart.refreshCart()
    }

    if (
      destination === 'favorites' &&
      session.isStandardUser
    ) {
      void favorites.refreshFavorites()
    }

    setReceiptRequest(null)
    setPage(destination)
    window.scrollTo(0, 0)
  }

  function openCheckoutReceipt(orderId) {
    if (
      !session.isAuthenticated ||
      !session.isStandardUser ||
      commercialBusy ||
      !allowedPages.includes('orders') ||
      typeof orderId !== 'string' ||
      !/^[a-f0-9]{24}$/i.test(orderId) ||
      checkout.result?.buyer_id?.toLowerCase() !==
        session.user.id.toLowerCase() ||
      !checkout.result?.orders?.some(
        (order) =>
          order.id.toLowerCase() === orderId.toLowerCase()
      )
    ) {
      return
    }

    setReceiptRequest({
      userId: session.user.id,
      orderId: orderId.toLowerCase(),
      checkoutId: checkout.result.id,
    })

    setPage('orders')
    window.scrollTo(0, 0)
  }

  function handleLogout() {
    if (commercialBusy) {
      return
    }

    sessionService.clearToken()
    setToken(null)
    setReceiptRequest(null)
    setPage('dashboard')
    setSessionMessage('')
    navigateAuth('home')
  }

  if (!token) {
    if (authPage === 'home') {
      return (
        <HomePage
          onLogin={() => navigateAuth('login')}
          onRegister={() => navigateAuth('register')}
        />
      )
    }

    if (authPage === 'register') {
      return (
        <>
          <RegisterPage onBack={() => navigateAuth('login')} />

          <button
            className="auth-home-link"
            type="button"
            onClick={() => navigateAuth('home')}
          >
            Volver al inicio
          </button>
        </>
      )
    }

    return (
      <>
        <LoginPage
          onLogin={handleLogin}
          sessionMessage={sessionMessage}
        />

        <button
          className="auth-navigation"
          type="button"
          onClick={() => navigateAuth('register')}
        >
          ¿No tienes cuenta? Regístrate
        </button>

        <button
          className="auth-home-link"
          type="button"
          onClick={() => navigateAuth('home')}
        >
          Volver al inicio
        </button>
      </>
    )
  }

  if (session.loading) {
    return (
      <main className="session-validation">
        <section
          className="session-validation-card"
          role="status"
          aria-live="polite"
        >
          <span
            className="session-validation-spinner"
            aria-hidden="true"
          />

          <h1>Verificando sesión</h1>

          <p>
            Estamos comprobando tu identidad
            y tus permisos de acceso.
          </p>
        </section>
      </main>
    )
  }

  if (!session.isAuthenticated) {
    return (
      <main className="session-validation">
        <section className="session-validation-card">
          <h1>No se pudo verificar la sesión</h1>

          <p role="alert">
            {session.error ||
              "No tienes una sesión autorizada."}
          </p>

          <div className="session-validation-actions">
            <button
              type="button"
              onClick={session.retry}
            >
              Reintentar
            </button>

            <button
              type="button"
              onClick={handleLogout}
            >
              Cerrar sesión
            </button>
          </div>
        </section>
      </main>
    )
  }

  function handlePasswordChanged() {
    sessionService.clearToken()
    setToken(null)
    setReceiptRequest(null)
    setPage('dashboard')
    setAuthPage('login')

    setSessionMessage(
      'Tu contraseña se actualizó correctamente. Inicia sesión nuevamente.'
    )
  }

  function renderPage() {
    if (activePage === 'profile') {
      return (
        <ProfilePage
          token={token}
          onPasswordChanged={handlePasswordChanged}
        />
      )
    }

    if (session.isAdmin) {
      const adminProps = {
        token,
        onNavigate: navigatePage,
        onLogout: handleLogout,
        user: session.user,
      }

      switch (activePage) {
        case 'admin-users':
          return <AdminUsersPage {...adminProps} />

        case 'admin-clothing':
          return <AdminClothingPage {...adminProps} />

        case 'admin-exchanges':
          return <AdminExchangesPage {...adminProps} />

        case 'admin-requests':
          return <AdminRequestsPage {...adminProps} />

        case 'admin-audit':
          return <AdminAuditPage {...adminProps} />

        case 'admin-dashboard':
          return <AdminDashboardPage {...adminProps} />

        default:
          return null
      }
    }

    if (session.isStandardUser) {
      switch (activePage) {
        case 'dashboard':
          return (
            <DashboardPage
              onNavigate={navigatePage}
            />
          )

        case 'wardrobe':
          return (
            <WardrobePage
              token={token}
              onLogout={handleLogout}
            />
          )

        case 'marketplace':
          return (
            <MarketplacePage
              user={session.user}
              favorites={favorites}
              cartIds={shoppingCart.cartIds}
              busyIds={shoppingCart.busyIds}
              cartBusy={
                shoppingCart.busy ||
                shoppingCart.loading
              }
              cartError={shoppingCart.error}
              cartNotice={shoppingCart.notice}
              cartCount={shoppingCart.itemCount}
              onRefreshCart={shoppingCart.refreshCart}
              onAddToCart={(publication) =>
                shoppingCart.addItem(publication.id)
              }
              onOpenCart={() => navigatePage('cart')}
            />
          )


        case 'favorites':
          return (
            <FavoritesPage
              user={session.user}
              favorites={favorites}
              cartIds={shoppingCart.cartIds}
              cartBusy={
                shoppingCart.busy ||
                shoppingCart.loading
              }
              cartError={shoppingCart.error}
              cartNotice={shoppingCart.notice}
              cartCount={shoppingCart.itemCount}
              onOpenMarketplace={() =>
                navigatePage('marketplace')
              }
              onOpenCart={() =>
                navigatePage('cart')
              }
              onAddToCart={(publication) =>
                shoppingCart.addItem(publication.id)
              }
            />
          )

        case 'cart':
          return (
            <CartPage
              cart={shoppingCart.cart}
              loading={shoppingCart.loading}
              busy={shoppingCart.busy}
              error={shoppingCart.error}
              notice={shoppingCart.notice}
              onRefresh={shoppingCart.refreshCart}
              onRemove={shoppingCart.removeItem}
              onClear={shoppingCart.clearCart}
              onCheckout={() => navigatePage('checkout')}
              onContinueShopping={() =>
                navigatePage('marketplace')
              }
            />
          )

        case 'checkout':
          return (
            <CheckoutPage
              key={session.user.id}
              cart={shoppingCart.cart}
              loading={shoppingCart.loading}
              busy={checkout.busy || shoppingCart.busy}
              pending={checkout.pending}
              pendingPaymentMethod={checkout.pendingPaymentMethod}
              pendingCart={checkout.pendingCart}
              canCancelPending={checkout.canCancelPending}
              storageBlocked={checkout.storageBlocked}
              error={
                checkout.error ||
                (!checkout.pending && !checkout.storageBlocked
                  ? shoppingCart.error
                  : '')
              }
              notice={checkout.notice}
              onConfirm={checkout.confirmPurchase}
              onConsult={checkout.consultPending}
              onCancel={checkout.cancelPending}
              onReload={checkout.reloadRecovery}
              onBack={() => navigatePage('cart')}
              onRefresh={async () => {
                checkout.clearError()
                await shoppingCart.refreshCart()
              }}
            />
          )

        case 'checkout-success':
          return (
            <CheckoutSuccessPage
              key={checkout.result?.id ?? session.user.id}
              result={checkout.result}
              userId={session.user.id}
              busy={checkout.busy}
              error={checkout.error}
              notice={checkout.notice}
              onAcknowledge={checkout.acknowledgeResult}
              onViewReceipt={openCheckoutReceipt}
              onViewPurchases={() => navigatePage('orders')}
              onContinueShopping={() => navigatePage('marketplace')}
              onRecover={() => {
                checkout.reloadRecovery()
                navigatePage('checkout')
              }}
            />
          )

        case 'orders':
          return (
            <OrdersPage
              token={token}
              userId={session.user.id}
              initialReceiptId={
                receiptRequest?.userId === session.user.id &&
                receiptRequest?.checkoutId === checkout.result?.id
                  ? receiptRequest.orderId
                  : null
              }
              onReturnToCheckout={
                receiptRequest?.userId === session.user.id &&
                receiptRequest?.checkoutId === checkout.result?.id
                  ? () => navigatePage('checkout')
                  : undefined
              }
              onContinueShopping={() =>
                navigatePage('marketplace')
              }
            />
          )

        case 'exchanges':
          return (
            <ExchangePage
              token={token}
              onBack={() => navigatePage('wardrobe')}
            />
          )

        default:
          return null
      }
    }

    return null
  }

  return (
    <>
      <a
        className="app-skip-link"
        href="#app-main-content"
      >
        Saltar al contenido principal
      </a>

      <RoleNavigation
        key={session.user.id}
        user={session.user}
        page={activePage}
        cartCount={
          session.isStandardUser
            ? shoppingCart.itemCount
            : 0
        }
        onNavigate={navigatePage}
        onLogout={handleLogout}
      />

      <div
        className="app-commercial-status"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {commercialBusy && (
          <div className="app-commercial-status-content">
            <span
              className="app-commercial-status-spinner"
              aria-hidden="true"
            />
            <div>
              <strong>Operación comercial en curso</strong>
              <p>
                Espera a que termine la operación.
                La navegación y el cierre de sesión
                se habilitarán automáticamente.
              </p>
            </div>
          </div>
        )}
      </div>

      <div
        id="app-main-content"
        className="app-main-content"
        tabIndex={-1}
      >
        {renderPage()}
      </div>

      <AppFooter
        role={session.role}
        onNavigate={navigatePage}
        onLogout={handleLogout}
      />
    </>
  )
}

export default App
