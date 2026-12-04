import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { useApi } from '../hooks/useApi';
import { fallbackNavigation, fallbackSite } from '../data/site-fallback';
import Footer from './Footer';
import Header from './Header';
import ClinicFloatingLink from './ClinicFloatingLink';

/** Shared shell. Bundled school information remains visible during API outages. */
export default function Layout() {
  const site = useApi(api.getSite);
  const navigation = useApi(api.getNavigation);
  const { pathname } = useLocation();

  // Block body on purpose: an effect must return nothing or a cleanup function, never the result of a call.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    function preventImageMenu(event) {
      if (event.target instanceof HTMLImageElement) event.preventDefault();
    }

    document.addEventListener('contextmenu', preventImageMenu);
    return () => document.removeEventListener('contextmenu', preventImageMenu);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header site={site.data ?? fallbackSite} navigation={navigation.data ?? fallbackNavigation} />
      <main id="main">
        <Outlet />
      </main>
      <Footer site={site.data ?? fallbackSite} navigation={navigation.data ?? fallbackNavigation} />
      <ClinicFloatingLink />
    </>
  );
}
