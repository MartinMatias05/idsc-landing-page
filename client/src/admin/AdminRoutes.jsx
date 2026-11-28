import './styles/admin.css';
import {useEffect,useState} from 'react';
import {adminSession,adminApi} from '../services/adminApi';
import './styles/admin-pages.css';
import { Route, Routes, Navigate } from 'react-router-dom';
import { AdminProvider } from './state/AdminStore';
import AdminShell from './components/AdminShell';
import AdminDashboard from './pages/AdminDashboard';
import AdminLogin from './pages/AdminLogin';
import {AdminPosts, AdminPostEditor} from './pages/AdminPosts';
import {AdminPages, AdminPageEditor} from './pages/AdminPages';
import AdminSystems from './pages/AdminSystems';
import AdminSettings from './pages/AdminSettings';
import AdminNotifications from './pages/AdminNotifications';
import AdminView, {AdminHistory} from './pages/AdminViews';
function Protected({children}){
  const [status,setStatus]=useState('checking');
  const [error,setError]=useState('');
  useEffect(()=>{if(!adminSession.token()){setStatus('denied');return;}let active=true;adminApi.session().then(()=>{if(active)setStatus('ok')}).catch(err=>{if(active){setError(err.message);setStatus(err.status===401?'denied':'error')}});return()=>{active=false}},[]);
  if(status==='checking')return <p role="status" style={{padding:24}}>Checking Admin session…</p>;
  if(status==='error')return <div role="alert" style={{padding:24}}><p>{error}</p><button type="button" onClick={()=>window.location.reload()}>Retry connection</button></div>;
  return status==='ok'?<AdminProvider>{children}</AdminProvider>:<Navigate to="/admin/login" replace/>;
}
export default function AdminRoutes(){return <Routes>
  <Route path="login" element={<AdminLogin/>}/>
  <Route path="view-user" element={<Protected><AdminView/></Protected>}/>
  <Route path="view-admin" element={<Protected><AdminView editing/></Protected>}/>
  <Route element={<Protected><AdminShell/></Protected>}>
    <Route index element={<Navigate to="dashboard" replace/>}/>
    <Route path="dashboard" element={<AdminDashboard/>}/>
    <Route path="posts" element={<AdminPosts/>}/>
    <Route path="posts/new" element={<AdminPostEditor/>}/>
    <Route path="posts/edit/:id" element={<AdminPostEditor/>}/>
    <Route path="pages" element={<AdminPages/>}/>
    <Route path="pages/edit/:index" element={<AdminPageEditor/>}/>
    <Route path="systems" element={<AdminSystems/>}/>
    <Route path="settings" element={<AdminSettings/>}/>
    <Route path="history" element={<AdminHistory/>}/>
    <Route path="notifications" element={<AdminNotifications/>}/>
    <Route path="*" element={<Navigate to="dashboard" replace/>}/>
  </Route>
</Routes>}
