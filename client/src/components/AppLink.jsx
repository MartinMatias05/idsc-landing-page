import { Link } from 'react-router-dom';
import SystemLink from './SystemLink';
import { systemIdForRoute } from '../services/systems';

export function isInternalPath(href) {
  return typeof href === 'string' && /^\/(?!\/)/.test(href) && !/[\u0000-\u0020\u007f\\]/.test(href);
}

/** Single place that decides whether an API-provided `href` is an internal route or another system. */
export default function AppLink({ href, className = '', children, onClick }) {
  if (!isInternalPath(href)) {
    try {
      const url = new URL(href);
      if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) {
        return <a href={url.href} className={className} onClick={onClick}>{children}</a>;
      }
    } catch {
      // Missing or invalid URL: render the label without a destination.
    }
    return <span className={className}>{children}</span>;
  }
  const systemId = systemIdForRoute(href);
  if (systemId) {
    return (
      <SystemLink systemId={systemId} className={className}>
        {children}
      </SystemLink>
    );
  }
  return (
    <Link to={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
