import React from 'react';

export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge = null,
  meta = null,
  actions = null,
  className = '',
}) {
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
