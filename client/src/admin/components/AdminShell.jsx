import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import { useState, useRef } from 'react';
import './logout-modal.css';
import { LayoutDashboard, FileText, Files, ExternalLink, Settings, LogOut, ChevronRight, Menu, UserCircle2, Bell } from 'lucide-react';
import { useAdmin } from '../state/AdminStore';
import {adminApi} from '../../services/adminApi';
const links = [
  ['/admin/dashboard', 'Dashboard', LayoutDashboard],
  ['/admin/posts', 'Posts', FileText],
  ['/admin/pages', 'Page Management', Files],
  ['/admin/systems', 'External Systems', ExternalLink],
  ['/admin/settings', 'Settings', Settings],
];
export default function AdminShell() {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const [loggingOut,setLoggingOut]=useState(false);
  const [logoutError,setLogoutError]=useState('');
  const dialogRef=useRef(null);
  function openLogout(){setLogoutError('');dialogRef.current?.showModal();}
  function closeLogout(){if(!loggingOut)dialogRef.current?.close();}
  async function confirmLogout(){
    if(loggingOut)return;
    setLogoutError('');
    setLoggingOut(true);
    try{await adminApi.logout();}
    catch(error){if(error.status!==401){setLogoutError(error.message);setLoggingOut(false);return;}}
    dialogRef.current?.close();navigate('/admin/login',{replace:true});
  }
  const { profile, history, hasUnsavedChanges } = useAdmin();
  return <div className={`adm-app ${expanded ? '' : 'adm-compact'}`}>
    <dialog ref={dialogRef} className="idsc-logout-dialog" aria-labelledby="idsc-logout-title" aria-describedby="idsc-logout-description" onCancel={event=>{if(loggingOut)event.preventDefault();}}>
      <div className="idsc-logout-content">
        <div className="idsc-logout-top"><span className="idsc-logout-icon"><LogOut size={25} strokeWidth={1.8}/></span><button type="button" className="idsc-logout-close" aria-label="Close confirmation" disabled={loggingOut} onClick={closeLogout}>×</button></div>
        <span className="idsc-logout-eyebrow">IDSC • ADMIN WORKSPACE</span>
        <h2 id="idsc-logout-title">Logout admin?</h2>
        <p id="idsc-logout-description">{hasUnsavedChanges
          ? 'You have unsaved changes. Logging out can discard them.'
          : 'Are you sure you want to end your admin session? You can sign in again anytime.'}</p>
        {logoutError && <p className="idsc-logout-error" role="alert">{logoutError}</p>}
        <div className="idsc-logout-actions"><button type="button" autoFocus disabled={loggingOut} onClick={closeLogout}>Cancel</button><button type="button" disabled={loggingOut} onClick={confirmLogout}><LogOut size={16}/>{loggingOut?'Logging out…':'Log out'}</button></div>
      </div>
    </dialog>
    <aside className="adm-side" aria-label="Admin navigation">
      <Link to="/admin/dashboard" className="adm-brand"><span className="adm-mark">IDSC</span>{expanded && <span><b>IDSC</b><small>WEBSITE ADMIN</small></span>}</Link>
      {expanded && <div className="adm-side-label">WORKSPACE</div>}
      <button className="adm-expand" onClick={() => setExpanded(v => !v)} aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}><Menu size={18}/>{expanded && <span>Collapse menu</span>}</button>
      <nav>{links.map(([to,label,Icon]) => <NavLink key={to} to={to} title={label} className={({isActive}) => `adm-side-link ${isActive?'active':''}`}><Icon size={19} strokeWidth={1.8}/>{expanded && <span>{label}</span>}</NavLink>)}</nav>
      <div className="adm-side-bottom">
        <button className="adm-side-link" type="button" disabled={loggingOut} aria-label="Log out" onClick={openLogout}><LogOut size={19}/>{expanded && 'Log out'}</button></div>
    </aside>
    <div className="adm-main">
      <header className="adm-top"><div className="adm-user"><div><b>{profile.name || 'Administrator'}</b><small>Website admin</small></div><Link to="/admin/notifications" title="Notifications" aria-label="Notifications"><Bell size={19}/>{history.length>0&&<i className="adm-bell-dot"/>}</Link><Link to="/admin/settings" aria-label="Account Settings"><UserCircle2 size={27}/></Link></div></header>
      <main className="adm-workspace"><Outlet/></main>
    </div>
  </div>;
}
export function PageHeading({ title, subtitle, actions }) { return <div className="adm-pageheading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{actions}</div>; }
export function Panel({ title, children, aside, className='' }) { return <section className={`adm-panel ${className}`}><div className="adm-panel-head"><h2>{title}</h2>{aside}</div>{children}</section>; }
export function Status({ children }) { return <span className={`adm-status ${String(children).toLowerCase().replaceAll(' ','-')}`}>{children}</span>; }
export function ActionButton({children, kind='primary',...rest}) { return <button type="button" className={`adm-button adm-button--${kind}`} {...rest}>{children}</button>; }
