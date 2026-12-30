const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
const TOKEN_KEY = 'vaishnav_access_token';
const USER_KEY = 'vaishnav_user';
const token = () => localStorage.getItem(TOKEN_KEY) || '';
const saveSession = (session: any) => { if (session?.access_token) localStorage.setItem(TOKEN_KEY, session.access_token); };
const clearSession = () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); };
async function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers || {});
  if (!(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token()) headers.set('Authorization', `Bearer ${token()}`);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) { const error: any = new Error(body.error || body.message || `Request failed (${response.status})`); error.status = response.status; error.context = { json: async () => body }; throw error; }
  return body;
}

export function requestCampusHelp(
  body: { message: string; module: string; history: { role: 'user' | 'assistant'; content: string }[] },
  signal: AbortSignal,
): Promise<{ data: { answer: string } }> {
  return request('/assistant/chat', { method: 'POST', body: JSON.stringify(body), signal });
}
async function subscribeNotifications(onNotification: (item: any) => void, signal: AbortSignal) {
  const response = await fetch(`${API_URL}/notifications/stream`, { headers: { Authorization: `Bearer ${token()}` }, signal });
  if (!response.ok || !response.body) throw new Error('Live notification stream is unavailable.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (!signal.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() || '';
    for (const frame of frames) {
      const data = frame.split('\n').find((line) => line.startsWith('data:'))?.slice(5).trim();
      if (data) { try { onNotification(JSON.parse(data)); } catch { /* ignore malformed notification frames */ } }
    }
  }
  reader.releaseLock();
}
const errorResult = (error: any) => ({ data: null, error: error ? { message: error.message, code: error.status ? String(error.status) : 'API_ERROR', context: error.context } : null });

class Query {
  private table: string; private filters: any[]=[]; private orders: any[]=[]; private action='GET'; private payload:any; private one=false; private upsertMode=false; private limitValue?:number;
  constructor(table:string){this.table=table;}
  select(_columns='*'){return this;}
  insert(payload:any){this.action='POST';this.payload=payload;return this;}
  upsert(payload:any,_options?:any){this.action='POST';this.payload=payload;this.upsertMode=true;return this;}
  update(payload:any){this.action='PATCH';this.payload=payload;return this;}
  delete(){this.action='DELETE';return this;}
  eq(field:string,value:any){this.filters.push({op:'eq',field,value});return this;}
  neq(field:string,value:any){this.filters.push({op:'neq',field,value});return this;}
  in(field:string,value:any[]){this.filters.push({op:'in',field,value});return this;}
  is(field:string,value:any){this.filters.push({op:'is',field,value});return this;}
  not(field:string,op:string,value:any){this.filters.push({op:op==='is'&&value===null?'not-null':'neq',field,value});return this;}
  gte(field:string,value:any){this.filters.push({op:'gte',field,value});return this;}
  lte(field:string,value:any){this.filters.push({op:'lte',field,value});return this;}
  gt(field:string,value:any){this.filters.push({op:'gt',field,value});return this;}
  lt(field:string,value:any){this.filters.push({op:'lt',field,value});return this;}
  order(field:string,options:any={}){this.orders.push({field,ascending:options.ascending!==false});return this;}
  limit(n:number){this.limitValue=n;return this;}
  single(){this.one=true;return this;}
  maybeSingle(){this.one=true;return this;}
  then(resolve:any,reject:any){return this.execute().then(resolve,reject);}
  private async execute(){try{const query=new URLSearchParams();query.set('filters',JSON.stringify(this.filters));query.set('orders',JSON.stringify(this.orders));if(this.limitValue)query.set('limit',String(this.limitValue));if(this.one)query.set('single','true');let path=`/data/${this.table}`;let body:any;
    if(this.action==='GET') { const r=await request(`${path}?${query}`);body=r.data; }
    else if(this.action==='POST') {const r=await request(path+(this.upsertMode?'?upsert=true':''),{method:'POST',body:JSON.stringify(this.payload)});body=r.data;}
    else {const r=await request(`${path}?${query}`,{method:this.action,body:JSON.stringify(this.payload)});body=r.data;}
    if(this.one&&Array.isArray(body))body=body[0]??null;
    return {data:body,error:null};
  }catch(e:any){return errorResult(e);}}
}

const auth = {
  async signInWithPassword({email,password}:any){try{const r=await request('/auth/login',{method:'POST',body:JSON.stringify({email,password})});saveSession(r.session);localStorage.setItem(USER_KEY,JSON.stringify(r.user));notify('SIGNED_IN',r.session);return {data:{user:r.user,session:r.session},error:null};}catch(e){return errorResult(e);}},
  async requestPasswordReset(email:string){try{return {data:await request('/auth/forgot-password',{method:'POST',body:JSON.stringify({email})}),error:null};}catch(e){return errorResult(e);}},
  async resetPassword(token:string,password:string){try{return {data:await request('/auth/reset-password',{method:'POST',body:JSON.stringify({token,password})}),error:null};}catch(e){return errorResult(e);}},
  async getDepartments(){try{return await request('/auth/departments');}catch(e){throw e;}},
  async getMyProfile(){return request('/auth/me');},
  async updateMyProfile(body:any){try{return {data:await request('/auth/me/profile',{method:'PATCH',body:JSON.stringify(body)}),error:null};}catch(e){return errorResult(e);}},
  async changeMyPassword(body: {current_password: string; new_password: string}) {
    try {
      const data = await request('/auth/me/password', { method: 'PATCH', body: JSON.stringify(body) });
      saveSession(data.session);
      return {data, error: null};
    } catch(e) { return errorResult(e); }
  },
  async updateUser(id:string, body:Record<string,unknown>){try{return {data:await request('/auth/users/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(body)}),error:null};}catch(e){return errorResult(e);}},
  async createUser(body:any){try{return {data:await request('/auth/users',{method:'POST',body:JSON.stringify(body)}),error:null};}catch(e){return errorResult(e);}},
  async signOut(){clearSession();notify('SIGNED_OUT',null);return {error:null};},
  async getUser(){try{if(!token())return {data:{user:null},error:null};const r=await request('/auth/me');return {data:{user:{id:r.user.id,email:r.user.email,user_metadata:{full_name:r.user.full_name}}},error:null};}catch(e:any){if(e.status===401){clearSession();return {data:{user:null},error:null};}return {data:{user:null},error:e};}},
  async getSession(){if(!token())return {data:{session:null},error:null};return {data:{session:{access_token:token()}},error:null};},
  onAuthStateChange(callback:(event:string,session:any)=>void){
    listeners.add(callback);
    const handleStorage=(event:StorageEvent)=>{
      if(event.key!==TOKEN_KEY)return;
      callback(event.newValue?'SIGNED_IN':'SIGNED_OUT',event.newValue?{access_token:event.newValue}:null);
    };
    window.addEventListener('storage',handleStorage);
    queueMicrotask(()=>callback(token()?'INITIAL_SESSION':'SIGNED_OUT',token()?{access_token:token()}:null));
    return {data:{subscription:{unsubscribe:()=>{listeners.delete(callback);window.removeEventListener('storage',handleStorage);}}}};
  },
};
const listeners=new Set<(event:string,session:any)=>void>();
function notify(event:string,session:any){listeners.forEach(fn=>fn(event,session));}

const api:any={
  visitors:{
    get:async(path:string)=>request(`/security${path}`),
    post:async(path:string,body:any={})=>request(`/security${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/security${path}`,{method:'PATCH',body:JSON.stringify(body)}),
  },
  eventManagement:{
    get:async(path:string)=>request(`/event-management${path}`),
    post:async(path:string,body:any={})=>request(`/event-management${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/event-management${path}`,{method:'PATCH',body:JSON.stringify(body)}),
    put:async(path:string,body:any={})=>request(`/event-management${path}`,{method:'PUT',body:JSON.stringify(body)}),
  },
  canteen:{
    get:async(path:string)=>request(`/canteen${path}`),
    post:async(path:string,body:any={})=>request(`/canteen${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/canteen${path}`,{method:'PATCH',body:JSON.stringify(body)}),
    delete:async(path:string)=>request(`/canteen${path}`,{method:'DELETE'}),
  },
  library:{
    get:async(path:string)=>request(`/library${path}`),
    post:async(path:string,body:any={})=>request(`/library${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/library${path}`,{method:'PATCH',body:JSON.stringify(body)}),
    delete:async(path:string)=>request(`/library${path}`,{method:'DELETE'}),
  },
  meetings:{
    get:async(path:string)=>request(`/meeting-announcements${path}`),
    post:async(path:string,body:any={})=>request(`/meeting-announcements${path}`,{method:'POST',body:JSON.stringify(body)}),
  },
  serviceFeedback:{
    get:async(service:string)=>request(`/service-feedback?service=${encodeURIComponent(service)}`),
    post:async(body:any={})=>request('/service-feedback',{method:'POST',body:JSON.stringify(body)}),
    patch:async(id:string,body:any={})=>request(`/service-feedback/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify(body)}),
  },
  academics:{
    get:async(path:string)=>request(`/academics${path}`),
    post:async(path:string,body:any={})=>request(`/academics${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/academics${path}`,{method:'PATCH',body:JSON.stringify(body)}),
    delete:async(path:string)=>request(`/academics${path}`,{method:'DELETE'}),
  },
  substitutes:{
    get:async(path:string)=>request(`/substitutes${path}`),
    post:async(path:string,body:any={})=>request(`/substitutes${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/substitutes${path}`,{method:'PATCH',body:JSON.stringify(body)}),
  },
  leaves:{
    get:async(query='')=>request(`/leaves${query ? `?${query}` : ''}`),
    stats:async(period:string,date:string)=>request(`/leaves/stats?${new URLSearchParams({period,date})}`),
    post:async(body:any={})=>request('/leaves',{method:'POST',body:JSON.stringify(body)}),
    cancel:async(id:string,remarks='')=>request(`/leaves/${encodeURIComponent(id)}/cancel`,{method:'PATCH',body:JSON.stringify({remarks})}),
    review:async(id:string,body:any)=>request(`/leaves/${encodeURIComponent(id)}/review`,{method:'PATCH',body:JSON.stringify(body)}),
    createType:async(body:any)=>request('/leaves/types',{method:'POST',body:JSON.stringify(body)}),
    updateType:async(id:string,body:any)=>request(`/leaves/types/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify(body)}),
    setBalance:async(body:any)=>request('/leaves/balances',{method:'POST',body:JSON.stringify(body)}),
    upload:async(file:File)=>{const form=new FormData();form.append('file',file);return request('/leaves/upload',{method:'POST',body:form});},
    openDocument:async(id:string)=>{const response=await fetch(`${API_URL}/leaves/${encodeURIComponent(id)}/document`,{headers:{Authorization:`Bearer ${token()}`}});if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||`Request failed (${response.status})`);}const blob=await response.blob();const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/i)?.[1]||'leave-supporting-document';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);},
  },
  scholarships:{
    get:async()=>request('/scholarships/workspace'),
    extract:async(source_url:string)=>request('/scholarships/extract',{method:'POST',body:JSON.stringify({source_url})}),
    create:async(body:unknown)=>request('/scholarships',{method:'POST',body:JSON.stringify(body)}),
    action:async(id:string,body:unknown)=>request('/scholarships/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(body)}),
    announce:async(id:string,message:string)=>request('/scholarships/'+encodeURIComponent(id)+'/announce',{method:'POST',body:JSON.stringify({message})}),
    register:async(id:string)=>request('/scholarships/'+encodeURIComponent(id)+'/register',{method:'POST',body:'{}'}),
    updateRegistration:async(id:string,status:string)=>request('/scholarships/'+encodeURIComponent(id)+'/registration',{method:'PATCH',body:JSON.stringify({status})}),
    report:async(id:string)=>request('/scholarships/'+encodeURIComponent(id)+'/report',{method:'POST',body:'{}'}),
  },
  mentors:{
    get:async(includeAllocations = false)=>request('/mentor-connect/workspace' + (includeAllocations ? '?include_allocations=1' : '')),
    allocations:async(year:number)=>request('/mentor-connect/allocations?year='+year),
    progress:async(query:string='')=>request(`/mentor-connect/progress${query ? `?${query}` : ''}`),
    attendance:async(id:string,body:any)=>request(`/mentor-connect/progress/meetings/${encodeURIComponent(id)}/attendance`,{method:'PUT',body:JSON.stringify(body)}),
    counsellingNotes:async(student='')=>request(`/mentor-connect/progress/notes${student ? `?student=${encodeURIComponent(student)}` : ''}`),
    addCounsellingNote:async(id:string,body:any)=>request(`/mentor-connect/progress/meetings/${encodeURIComponent(id)}/notes`,{method:'POST',body:JSON.stringify(body)}),
    completeFollowup:async(id:string)=>request(`/mentor-connect/progress/notes/${encodeURIComponent(id)}/complete`,{method:'PATCH',body:JSON.stringify({})}),
    meetings:async()=>request('/mentor-connect/meetings'),
    meetingAction:async(id:string,body:any)=>request('/mentor-connect/meetings/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(body)}),
    post:async(path:string,body:any)=>request('/mentor-connect'+path,{method:'POST',body:JSON.stringify(body)}),
    settings:async(body:any)=>request('/mentor-connect/settings',{method:'PUT',body:JSON.stringify(body)}),
  },
  classrooms:{
    get:async(path:string)=>request(`/classroom-management${path}`),
    post:async(path:string,body:any={})=>request(`/classroom-management${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/classroom-management${path}`,{method:'PATCH',body:JSON.stringify(body)}),
    put:async(path:string,body:any={})=>request(`/classroom-management${path}`,{method:'PUT',body:JSON.stringify(body)}),
  },
  subscribeNotifications,
  medical:{
    get:async(path:string)=>request(`/medical${path}`),
    post:async(path:string,body:any={})=>request(`/medical${path}`,{method:'POST',body:JSON.stringify(body)}),
    patch:async(path:string,body:any={})=>request(`/medical${path}`,{method:'PATCH',body:JSON.stringify(body)}),
  },
  today:(order: number | undefined, signal: AbortSignal) => request('/today' + (order === undefined ? '' : '?order=' + order), { signal }),
  from:(table:string)=>new Query(table), auth,
  rpc:async(name:string,args:any={})=>{try{const r=await request(`/rpc/${name}`,{method:'POST',body:JSON.stringify(args)});return {data:r.data,error:null};}catch(e){return errorResult(e);}},
  functions:{invoke:async(name:string,{body}:any={})=>{try{const r=await request(`/functions/${name}`,{method:'POST',body:JSON.stringify(body||{})});return {data:r.data,error:null};}catch(e){return errorResult(e);}}},
  storage:{from:(bucket:string)=>({upload:async(path:string,file:File,options:any={})=>{try{const form=new FormData();form.append('file',file);form.append('path',path);form.append('bucket',bucket);const r=await request('/uploads',{method:'POST',body:form});return {data:r.data,error:null};}catch(e){return errorResult(e);}},getPublicUrl:(path:string)=>({data:{publicUrl:`${API_URL.replace(/\/api$/,'')}/uploads/${bucket}/${path}`}}),createSignedUrl:async(path:string,expiresIn:number)=>{try{const q=new URLSearchParams({bucket,path,expiresIn:String(expiresIn||300)});const r=await request(`/uploads/signed-url?${q.toString()}`);return {data:{signedUrl:r.data.signedUrl},error:null};}catch(e){return errorResult(e);}}})},
  channel:(name:string)=>{let table='';let callback:(payload:any)=>void=()=>{};let timer:any;const channel:any={on:(_event:string,config:any,cb:(payload:any)=>void)=>{table=config.table;callback=cb;return channel;},subscribe:(cb?:(status:string)=>void)=>{cb?.('SUBSCRIBED');let stamp='';timer=setInterval(async()=>{try{const r=await request(`/data/${table}?filters=%5B%5D&orders=%5B%5D`);const next=JSON.stringify(r.data);if(stamp&&next!==stamp)callback({eventType:'UPDATE',new:r.data});stamp=next;}catch{cb?.('CHANNEL_ERROR');}},5000);return {name,unsubscribe:()=>clearInterval(timer)};}};return channel;},
  removeChannel:(channel:any)=>{channel?.unsubscribe?.();return Promise.resolve('ok');}
};
export { api };
