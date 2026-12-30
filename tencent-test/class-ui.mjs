import {configureSpeechMedia} from './media-playback.mjs?v=media-volume-1213';
import {mountAccountSecurity} from './account-security.mjs?v=profile-1217';
import {createDataClient} from './data-client.mjs?v=screen50-1222';
import {backendConfig} from './backend-config.mjs?v=media-volume-1213';
import {createClassClient,loginIdentity} from './class-api.mjs?v=crm-1220b';
const el=id=>document.getElementById(id);
const viewStudent=new URLSearchParams(location.search).get('studentView');
const realView=!!viewStudent;
const testPreview=new URLSearchParams(location.search).get('preview')==='1';
const previewMode=testPreview||realView;
const sessionStore=previewMode?sessionStorage:localStorage;
const storageKey=(realView?'rw-student-view:':testPreview?'rw-test-preview:':'rw-cloud-session-v2:')+backendConfig.environment;
if(backendConfig.environment==='nnooeadfgsvbddrjwyan'&&!sessionStore.getItem(storageKey)&&localStorage.getItem('rw-cloud-session-v1')){sessionStore.setItem(storageKey,localStorage.getItem('rw-cloud-session-v1'));localStorage.removeItem('rw-cloud-session-v1')}
let dataClient, loginPassword='', accountEmail='';
function readSession(){try{return JSON.parse(sessionStore.getItem(storageKey))||{}}catch{return {}}}
let saved=readSession(),token=saved.access_token||'',member,memberId,refreshing;
function remember(s){saved={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at||Math.floor(Date.now()/1000)+s.expires_in};token=saved.access_token;sessionStore.setItem(storageKey,JSON.stringify(saved))}
function clearSession(){dataClient?.clear();sessionStore.removeItem(storageKey);if(backendConfig.environment==='nnooeadfgsvbddrjwyan')localStorage.removeItem('rw-cloud-session-v1');sessionStorage.removeItem('rw-session');token='';saved={}}
function loginScreen(){clearSession();if(previewMode){const url=new URL(location.href);url.search=testPreview?'?portal=test':'?portal=real';location.replace(url.href)}else location.reload()}
const raw=createClassClient(async (url,{method,headers,body})=>{
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),url.includes('/functions/v1/')?45000:15000);
 try{
  if(method==='PATCH'&&url.includes('/rest/v1/rw_libraries?select=id&'))headers.Prefer='return=representation';
  const r=await fetch(url,{method,headers,body:body?JSON.stringify(body):undefined,signal:controller.signal});
  const t=await r.text();return {status:r.status,data:t?JSON.parse(t):null};
 }catch{throw Error('无法连接服务器，请检查网络后重试。未确认保存的作答会保留。')}
 finally{clearTimeout(timer)}
},()=>token);
async function api(path,method,body){
 if(realView&&method==='POST'&&['/rest/v1/rpc/rw_recall_source','/rest/v1/rpc/rw_learning_profile'].includes(path))
  return raw(path,'POST',{...body,p_student:viewStudent});
 if(realView&&path==='/rest/v1/rpc/rw_sheet_scopes')return raw(path,'POST',{p_student:viewStudent});
 if(realView&&path==='/rest/v1/rpc/rw_practice_sheet')return raw(path,'POST',{p_student:viewStudent});if(realView){const url=new URL(path,'https://local.invalid');const verb=method||'GET',name=url.pathname.split('/').pop();const reads={rw_form_cards:['list','open'],rw_weekly:['list'],rw_pinned:['list','items'],rw_classroom:['catalog','detail','resume'],rw_screen_book:['list'],rw_self_vocab:['list']};const simple=['rw_student_summary','rw_passed_periods','rw_mastery_books','rw_library_catalog','rw_task_catalog','rw_completed_tasks','rw_class_progress'];if(verb!=='GET'&&!(verb==='POST'&&url.pathname.startsWith('/rest/v1/rpc/')&&(simple.includes(name)||reads[name]?.includes(body?.p_action))))throw Error('当前为只读查看，请使用测试学生试做任务。');return raw('/rest/v1/rpc/rw_student_view','POST',{p_student:viewStudent,p_path:url.pathname,p_method:method||'GET',p_query:Object.fromEntries(url.searchParams),p_body:body||{}})}
 if(!path.startsWith('/auth/v1/token') && saved.refresh_token && saved.expires_at*1000<Date.now()+60000){
  refreshing??=raw('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:saved.refresh_token}).then(remember).catch(e=>{if([400,401,403].includes(e.status))loginScreen();throw e}).finally(()=>{refreshing=null});
  await refreshing;
 }
 try{return await raw(path,method,body)}catch(e){
  if(e.status!==401||!saved.refresh_token||path.startsWith('/auth/'))throw e;
  refreshing??=raw('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:saved.refresh_token}).then(remember).finally(()=>{refreshing=null});
  await refreshing;return raw(path,method,body);
 }
}
function guard(fn){return async e=>{e?.preventDefault();try{await fn(e)}catch(err){el('msg').textContent=err.message}}}
async function loadRoom(){
 configureSpeechMedia(()=>token);
 const me=await api('/auth/v1/user');memberId=me.id;accountEmail=me.email;
 [member]=await api('/rest/v1/rw_members?user_id=eq.'+encodeURIComponent(me.id)+'&select=display_name,role,password_changed,cohort,is_test,test_active');
 if(!member)throw Error('此账号尚未加入班级，请联系老师。');
 if(testPreview&&(!member.is_test||!member.test_active))throw Error('测试入口只允许有效测试学生，请返回教师端重新打开。');
 if(member.role==='student'&&!member.is_test&&!realView){const security=await api('/rest/v1/rpc/rw_student_security','POST',{p_action:'status'});if(!member.password_changed||!security.configured){accountSecurity.showSetup(loginPassword);loginPassword='';return}}
 loginPassword='';
 dataClient=createDataClient(api,realView?me.id+':teacher-view':me.id,{storage:realView?sessionStorage:localStorage});
 dataClient.readOnly=realView;
 if(member.role==='teacher'){const {teacher}=await import('./teacher.mjs?v=grammar5');const signout=el('logout');await teacher(dataClient,()=>signout.click(),el('enroll'),me.id,api);const portal=new URLSearchParams(location.search).get('portal');if(['test','real'].includes(portal)){const {studentPortal}=await import('./test-students.mjs?v=media-volume-1213');await studentPortal(dataClient,portal)}return}
 const {student}=await import('./student.mjs?v=scopes3');const signout=el('logout');await student(dataClient,me,member,basic,()=>signout.click());
 if(previewMode){const banner=document.createElement('div');banner.style.cssText='position:sticky;top:0;z-index:50;padding:8px 12px;background:#dceeff;color:#174e83;font-size:13px;display:flex;align-items:center;justify-content:space-between;gap:8px';const text=document.createElement('span');text.textContent=(realView?'学生端查看（只读） · ':'测试预览 · ')+member.cohort+' · '+member.display_name;const back=document.createElement('button');back.textContent='返回教师端';back.onclick=()=>signout.click();banner.append(text,back);document.body.prepend(banner)}
}
el('login').onsubmit=guard(async e=>{token='';const data=Object.fromEntries(new FormData(e.target));data.email=loginIdentity(data.email);const session=await api('/auth/v1/token?grant_type=password','POST',data);remember(session);loginPassword=data.password;e.target.reset();await loadRoom()});
el('publish').onsubmit=guard(async e=>{const f=new FormData(e.target),words=f.get('words').trim().split(/\r?\n/).map(line=>{const [en,zh]=line.trim().split(/\t+/);if(!en||!zh)throw Error('请从表格复制英文和释义两列。');return {en,zh}});await api('/rest/v1/rw_tasks','POST',{title:f.get('title').trim(),words});e.target.reset();await loadRoom();el('msg').textContent='任务已发布'});
el('enroll').onsubmit=guard(async e=>{const form=e.target,button=form.querySelector('button');button.disabled=true;try{await api('/functions/v1/rw-create-student','POST',Object.fromEntries(new FormData(form)));form.reset();el('msg').textContent='学生账号已创建，可以用学号和初始密码登录。'}finally{button.disabled=false}});
el('logout').onclick=guard(async()=>{try{if(!realView)await api('/auth/v1/logout','POST')}finally{loginScreen()}});
const basic={title:'基础词汇',words:[{"en":"discover","zh":"发现；发觉"},{"en":"balloon","zh":"气球"},{"en":"wheel","zh":"轮子"},{"en":"central","zh":"中心的"},{"en":"although","zh":"虽然；尽管"},{"en":"attach","zh":"系上；连接"},{"en":"pull","zh":"拉；拖"},{"en":"international","zh":"国际的"},{"en":"path","zh":"小路；路径"},{"en":"technique","zh":"技术；技巧"},{"en":"depend","zh":"依靠；取决于"},{"en":"describe","zh":"描述"},{"en":"decide","zh":"决定"},{"en":"develop","zh":"发展；培养"},{"en":"practice","zh":"练习"},{"en":"improve","zh":"提高；改善"},{"en":"knowledge","zh":"知识"},{"en":"journey","zh":"旅程"},{"en":"prepare","zh":"准备"},{"en":"remember","zh":"记住"}]};
const accountSecurity=mountAccountSecurity({
 api:(action,payload)=>api('/rest/v1/rpc/rw_student_security','POST',{p_action:action,p_payload:payload}),
 onForgot:()=>{clearSession();loginPassword='';el('msg').textContent=''},
 onBack:loginScreen,
 onSetup:async password=>{clearSession();try{const s=await api('/auth/v1/token?grant_type=password','POST',{email:accountEmail,password});remember(s);await loadRoom()}catch(e){el('change').hidden=true;el('login').hidden=false;el('welcome').hidden=false;el('msg').textContent='信息已保存，请用新密码登录。'}}
});
function previewError(error){
 el('login').hidden=true;
 el('msg').textContent=error.message;
 const back=document.createElement('button');back.textContent='重新选择学生';back.onclick=loginScreen;el('msg').after(back);
 const retry=document.createElement('button');retry.textContent='重试加载';retry.onclick=()=>location.reload();back.after(retry);
}
if(previewMode){
 if(token)loadRoom().catch(previewError);
 else loginScreen();
}else if(token)guard(loadRoom)();
