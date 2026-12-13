import {backendConfig} from './backend-config.mjs?v=media-volume-1213';
const E=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
export async function openStudentPreview(api,s,mode){
 const child=window.open('about:blank','_blank');const target=child||window;if(child)child.document.body.textContent='正在打开学生页面…';
 try{const url=new URL(location.href);url.hash='';
 if(mode==='test'){
 const r=await api('/functions/v1/rw-test-students','POST',{action:'preview',student:s.id});if(target.closed)return;
 target.sessionStorage.setItem('rw-test-preview:'+backendConfig.environment,JSON.stringify({...r.session,expires_at:r.session.expires_at||Math.floor(Date.now()/1000)+r.session.expires_in}));url.search='?preview=1&v=student-portal-20261129';
 }else{
 await api('/rest/v1/rpc/rw_student_view','POST',{p_student:s.id,p_path:'/auth/v1/user'});if(target.closed)return;
 const teacher=JSON.parse(localStorage.getItem('rw-cloud-session-v2:'+backendConfig.environment)||'{}');if(!teacher.access_token)throw Error('教师登录已失效，请重新登录');
 target.sessionStorage.setItem('rw-student-view:'+backendConfig.environment,JSON.stringify({access_token:teacher.access_token,expires_at:teacher.expires_at}));url.search='?studentView='+encodeURIComponent(s.id)+'&v=student-portal-20261129';
 }
 if(child)child.opener=null;target.location.replace(url.href);
 }catch(e){child?.close();throw e}
 }
export async function studentPortal(api,initial=null){
 const d=E('dialog'),status=E('p'),heading=E('h2','学生端'),intro=E('p'),toolbar=E('div'),list=E('div');let version=0;status.setAttribute('role','status');d.style.cssText='width:min(580px,92vw);box-sizing:border-box;max-height:90dvh;overflow:auto;border:1px solid #c9def1;border-radius:18px;padding:18px;background:#f4f9ff;color:#193b62';
 const button=(s,f)=>{const b=E('button',s);b.type='button';b.onclick=async()=>{b.disabled=true;status.textContent='';try{await f()}catch(e){status.textContent=e.message}finally{b.disabled=false}};return b};
 d.append(heading,intro,toolbar,status,list);document.body.append(d);d.addEventListener('close',()=>{version++;d.remove()});d.showModal();
 function home(){version++;heading.textContent='学生端';intro.textContent='选择要查看的学生页面。';toolbar.replaceChildren(button('关闭',()=>d.close()));list.replaceChildren();const choices=E('div');choices.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px';for(const [key,label] of [['real','班级学生'],['test','测试学生']]){const b=button(label,()=>load(key));b.style.cssText='padding:22px 10px;border:1px solid #bad7f4;border-radius:14px;background:white;color:#1b62a8;font-size:17px;font-weight:600';choices.append(b)}list.append(choices)}

 async function load(mode){const stamp=++version;heading.textContent=mode==='test'?'测试学生':'班级学生';intro.textContent=mode==='test'?'每班1个独立测试账号，可试做任务，不计入真实成绩。':'点击姓名查看该学生的任务、书架和学习记录；只读查看不改变学生进度。';toolbar.replaceChildren(button('‹ 返回选择',home),button('关闭',()=>d.close()));if(mode==='test')toolbar.append(button('同步测试账号',async()=>{status.textContent='正在同步…';await api('/functions/v1/rw-test-students','POST',{action:'sync'});await load(mode);status.textContent='测试账号已同步。'}));list.replaceChildren(E('p','正在加载学生…'));
 try{let groups;if(mode==='test')groups=(await api('/rest/v1/rpc/rw_test_roster','POST',{})).groups;else{const data=await api('/rest/v1/rpc/rw_dashboard','POST',{}),map=new Map();for(const m of data.members){const cohort=m.cohort||'待分班';if(!map.has(cohort))map.set(cohort,[]);map.get(cohort).push({id:m.user_id,name:m.display_name})}groups=[...map].map(([cohort,students])=>({cohort,students:students.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'))}))}
 if(!d.isConnected||stamp!==version)return;list.replaceChildren();for(const g of groups){const group=E('details'),summary=E('summary',g.cohort+' · '+g.students.length+(mode==='test'?' 个测试 / '+g.real_count+' 名真实学生':' 人'));group.style.cssText='padding:12px;border:1px solid #d4e5f5;border-radius:12px;margin-top:10px;background:white';group.append(summary);const grid=E('div');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px';for(const s of g.students){const b=button(s.name+' · 查看详情',()=>openStudentPreview(api,s,mode));b.style.cssText='padding:10px 5px;min-width:0;overflow-wrap:anywhere;border:1px solid #d2e3f3;border-radius:9px;background:#f6faff;color:#245783';grid.append(b)}group.append(grid);list.append(group)}if(!groups.length)list.append(E('p','暂无学生'));
 }catch(e){if(stamp!==version||!d.isConnected)return;status.textContent=e.message;list.replaceChildren(button('重试',()=>load(mode)))}
 }
 if(initial)await load(initial);else home();
}
export const testStudents=api=>studentPortal(api,'test');
