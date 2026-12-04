const API_BASE = import.meta.env.DEV ? (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api/v1').replace(/\/api\/v1\/?$/, '') : '';
const ADMIN_BASE = '';
async function call(path, options={}) {
  let response;
  try {response=await fetch(`${ADMIN_BASE}/api/admin${path}`,{
    ...options,
    headers:options.body ? {'Content-Type':'application/json'} : undefined,
    credentials:'include',
    cache:'no-store',
    signal:AbortSignal.timeout(15000),
  });}
  catch(error){throw Error(error.name==='TimeoutError'?'Admin API timed out. Please try again.':'Admin API cannot be reached. Check the backend server.');}
  if(!response.ok){
    const body=await response.json().catch(()=>({}));
    const detail = typeof body?.detail === 'string' && body.detail;
    const message = response.status >= 500
      ? 'The Admin service is temporarily unavailable. Please try again later.'
      : `Admin API error ${response.status}`;
    const error=Error(detail || message);
    error.status=response.status;throw error;
  }
  if (response.status === 204) return null;
  try {
    return await response.json();
  } catch {
    throw Error('The Admin service returned an invalid response. Please try again later.');
  }
}
export const adminApi={
  login:(email,password)=>call('/login',{method:'POST',body:JSON.stringify({email,password})}),
  session:()=>call('/session'),
  logout:()=>call('/logout',{method:'POST'}),
  getState:()=>call('/state'),
  notifications:(search='')=>call(`/notifications?search=${encodeURIComponent(search)}`),
  saveState:value=>call('/state',{method:'PUT',body:JSON.stringify(value)}),
};

// Public data, excludes credentials, drafts, history and private Admin settings.
export async function getPublicContent() {
  const response=await fetch(`${API_BASE}/api/public/content`, { signal: AbortSignal.timeout(15000) });
  if(!response.ok) throw Error('Could not load published page content');
  return response.json();
}
