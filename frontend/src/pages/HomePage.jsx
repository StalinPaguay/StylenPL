function HomePage({ onLogin, onRegister }) {
  const steps = [
    {
      number: '01',
      title: 'Organiza tu armario',
      description: 'Registra las prendas que tienes y administra tu colección personal.',
    },
    {
      number: '02',
      title: 'Descubre nuevas prendas',
      description: 'Explora las publicaciones disponibles de otros usuarios.',
    },
    {
      number: '03',
      title: 'Intercambia y reutiliza',
      description: 'Envía solicitudes y dale una segunda vida a la ropa.',
    },
  ]

  return (
    <div className="home-page">
      <header className="home-header">
        <div className="home-brand">✳ StylenPL</div>

        <nav className="home-nav" aria-label="Navegación pública">
          <a href="#como-funciona">Cómo funciona</a>
          <a href="#beneficios">Beneficios</a>
          <button type="button" onClick={onLogin}>
            Iniciar sesión
          </button>
        </nav>
      </header>

      <main className="home-main">
        <section className="home-hero">
          <div className="home-hero-content">
            <span className="home-eyebrow">
              MODA CIRCULAR · CONSUMO RESPONSABLE
            </span>

            <h1>
              Renueva tu estilo.
              <span> Reutiliza la moda.</span>
            </h1>

            <p>
              Descubre una nueva forma de disfrutar la moda.
              Organiza tu armario, intercambia prendas y forma
              parte de una comunidad que apuesta por un futuro
              más sostenible.
            </p>

            <div className="home-actions">
              <button type="button" onClick={onRegister}>
                Crear mi cuenta
              </button>

              <button
                type="button"
                className="home-secondary"
                onClick={onLogin}
              >
                Iniciar sesión
              </button>
            </div>
          </div>

          <div className="home-visual" aria-hidden="true">
            <span className="home-visual-symbol">♻</span>
            <strong>Una segunda vida.</strong>
            <span>Un nuevo estilo.</span>
          </div>
        </section>

        <section id="como-funciona" className="home-section">
          <span className="home-eyebrow">SIMPLE Y SOSTENIBLE</span>
          <h2>¿Cómo funciona StylenPL?</h2>

          <div className="home-steps">
            {steps.map((step) => (
              <article className="home-step" key={step.number}>
                <span>{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="beneficios" className="home-benefits">
          <div>
            <span className="home-eyebrow">NUESTRO PROPÓSITO</span>
            <h2>Pequeños cambios, nuevas oportunidades.</h2>
            <p>
              Aprovecha las prendas que ya existen y descubre
              alternativas al consumo de ropa nueva.
            </p>
          </div>

          <div className="home-benefit-list">
            <article>
              <strong>Moda sostenible</strong>
              <p>Promueve la reutilización de prendas.</p>
            </article>
            <article>
              <strong>Armario organizado</strong>
              <p>Administra tu ropa desde un solo lugar.</p>
            </article>
            <article>
              <strong>Intercambios gestionados</strong>
              <p>Controla tus solicitudes y publicaciones.</p>
            </article>
          </div>
        </section>

        <section className="home-cta">
          <h2>Tu próximo estilo comienza aquí.</h2>
          <p>Crea tu cuenta y descubre una nueva forma de vestir.</p>
          <button type="button" onClick={onRegister}>
            Comenzar ahora
          </button>
        </section>
      </main>

      <footer className="home-footer">
        <strong>✳ StylenPL</strong>
        <p>Moda circular y consumo responsable.</p>
        <small>
          © {new Date().getFullYear()} StylenPL
        </small>
      </footer>
    </div>
  )
}

export default HomePage
