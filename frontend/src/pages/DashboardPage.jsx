function DashboardPage({ onNavigate }) {
  const modules = [
    {
      id: 'wardrobe',
      icon: '👕',
      title: 'Mi armario',
      description: 'Registra, organiza y administra tus prendas.',
      action: 'Abrir mi armario',
    },
    {
      id: 'exchanges',
      icon: '♻',
      title: 'Intercambios',
      description: 'Descubre prendas, publica y gestiona tus solicitudes.',
      action: 'Explorar intercambios',
    },
    {
      id: 'profile',
      icon: '👤',
      title: 'Mi perfil',
      description: 'Administra tu información personal y seguridad.',
      action: 'Gestionar mi perfil',
    },
  ]

  return (
    <main className="user-dashboard">
      <header className="dashboard-hero">
        <div>
          <span className="wardrobe-eyebrow">
            TU ESPACIO DE MODA CIRCULAR
          </span>

          <h1>Bienvenido a StylenPL</h1>

          <p>
            Organiza tu ropa, descubre nuevas prendas y
            participa en una comunidad de consumo responsable.
          </p>

          <button
            type="button"
            onClick={() => onNavigate('exchanges')}
          >
            Explorar catálogo
          </button>
        </div>

        <span className="dashboard-decoration" aria-hidden="true">
          ♻
        </span>
      </header>

      <div className="dashboard-heading">
        <h2>Tu espacio personal</h2>
        <p>Selecciona lo que deseas hacer hoy.</p>
      </div>

      <div className="dashboard-modules">
        {modules.map((module) => (
          <article className="dashboard-module" key={module.id}>
            <span className="dashboard-module-icon" aria-hidden="true">
              {module.icon}
            </span>

            <h3>{module.title}</h3>
            <p>{module.description}</p>

            <button
              type="button"
              onClick={() => onNavigate(module.id)}
            >
              {module.action}
            </button>
          </article>
        ))}
      </div>

      <aside className="dashboard-tip">
        <span aria-hidden="true">🌱</span>
        <div>
          <h3>Una segunda vida para tus prendas</h3>
          <p>
            Antes de desechar una prenda que ya no utilizas,
            considera publicarla para un intercambio.
          </p>
        </div>
      </aside>
    </main>
  )
}

export default DashboardPage
