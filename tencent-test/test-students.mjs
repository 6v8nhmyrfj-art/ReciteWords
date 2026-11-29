import {backendConfig} from './backend-config.mjs';
const E=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
export async function testStudents(api){
 const d=E('dialog'),status=E('p');status.setAttribute('role','status');d.style.cssText='width:min(580px,92vw);box-sizing:border-box;max-height:90dvh;overflow:auto;border:1px solid #c9def1;border-radius:18px;padding:18px;background:#f4f9ff;color:#193b62';
 const button=(s,f)=>{const b=E('button',s);b.type='button';b.onclick=async()=>{b.disabled=true;status.textContent='';try{await f()}catch(e){status.textContent=e.message}finally{b.disabled=false}};return b};
 const list=E('div');d.append(E('h2','测试学生'),E('p','每班保留1个测试账号，不计入打卡率和成绩。点击测试学生，打开独立学生页面查看和试做任务。'),button('关闭',()=>d.close()),button('同步测试账号',async()=>{status.textContent='正在同步，请稍候…';await api('/functions/v1/rw-test-students','POST',{action:'sync'});await load();status.textContent='测试账号已同步。'}),status,list);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 async function preview(s,cohort){
 const child=window.open('about:blank','_blank');if(!child)throw Error('请允许网站打开新页面，再点击测试学生');
 child.document.body.textContent='正在打开测试学生页面…';
 try{const r=await api('/functions/v1/rw-test-students','POST',{action:'preview',student:s.id});if(child.closed)return;
 const key='rw-test-preview:'+backendConfig.environment;child.sessionStorage.setItem(key,JSON.stringify({...r.session,expires_at:r.session.expires_at||Math.floor(Date.now()/1000)+r.session.expires_in}));
 child.opener=null;const url=new URL(location.href);url.search='?preview=1&v=test-students-20261129';url.hash='';child.location.replace(url.href);
 }catch(e){child.close();throw e}
 }
 async function load(){const data=await api('/rest/v1/rpc/rw_test_roster','POST',{});if(!d.isConnected)return;list.replaceChildren();for(const g of data.groups){const group=E('details'),summary=E('summary',`${g.cohort} · ${g.students.length} 个测试 / ${g.real_count} 名真实学生`);group.style.cssText='padding:12px;border:1px solid #d4e5f5;border-radius:12px;margin-top:10px;background:white';group.append(summary);if(!g.students.length)group.append(E('p','点击“同步测试账号”创建本班测试学生。'));const grid=E('div');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px';for(const s of g.students)grid.append(button(s.name+' · 查看详情',()=>preview(s,g.cohort)));group.append(grid);list.append(group)}}
 try{await load()}catch(e){status.textContent=e.message;list.append(button('重试',load))}
}
