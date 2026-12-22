
export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge = null,
  meta = null,
  actions = null,
  className = '',
  embedded = false,
}) {
  if (embedded) {
    // Embutido numa seção com abas: sem duplicar título, só as ações da tela.
    return actions ? (
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {actions}
      </div>
    ) : null;
  }
  return (
    <header className={`ds-page-header ${className}`.trim()}>
      <div className="ds-page-header-main">
        {eyebrow && <span className="page-eyebrow">{eyebrow}</span>}
        <div className="ds-page-title-row">
          <h1 className="ds-page-title">{title}</h1>
          {badge}
          {meta}
        </div>
        {subtitle && <p className="ds-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="ds-page-actions">{actions}</div>}
    </header>
  );
}
