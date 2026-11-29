const allowed=new Set((Deno.env.get('ALLOWED_ORIGINS')||'https://6v8nhmyrfj-art.github.io').split(',').map(x=>x.trim()));
Deno.serve(async req=>{
 const origin=req.headers.get('Origin'),headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(origin&&allowed.has(origin)?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}:{})};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(origin&&!allowed.has(origin))return reply({message:'来源不允许'},403);if(req.method==='OPTIONS')return new Response(null,{headers});if(req.method!=='POST')return reply({message:'仅支持POST'},405);
 const base=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,authorization=req.headers.get('Authorization')||'';
 const privileged={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 async function call(path:string,body?:unknown,auth=privileged){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:auth,body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw Error('后台操作失败，请重试');return r.json()}
 try{
 const userResponse=await fetch(base+'/auth/v1/user',{headers:{apikey:key,Authorization:authorization}});if(!userResponse.ok)return reply({message:'请重新登录教师账号'},401);const user=await userResponse.json();
 const [actor]=await call('/rest/v1/rw_members?user_id=eq.'+user.id+'&select=role');if(actor?.role!=='teacher')return reply({message:'仅教师可使用测试学生'},403);
 const input=await req.json();
 if(input.action==='sync'){
 const plan=await call('/rest/v1/rpc/rw_test_configure',{p_action:'plan'});let count=0;
 for(const g of plan.groups){const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(g.cohort)))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16);
 for(let slot=1;slot<=1;slot++){let id=g.students.find((s:{slot:number})=>s.slot===slot)?.id;
 if(!id)id=(await call('/rest/v1/rpc/rw_test_configure',{p_action:'lookup',p_cohort:g.cohort,p_slot:slot})).id;
 if(!id){const email=`rw_preview_${hash}_${slot}@students.recitewords.invalid`;
 const created=await fetch(base+'/auth/v1/admin/users',{method:'POST',headers:privileged,body:JSON.stringify({email,password:crypto.randomUUID()+crypto.randomUUID(),email_confirm:true,app_metadata:{rw_preview:true,rw_preview_cohort:g.cohort,rw_preview_slot:slot,rw_student_name:'测试学生'+String(slot).padStart(2,'0')}})});
 if(created.ok)id=(await created.json()).id;else throw Error('测试账号创建未完成，请重新同步；已创建账号会保留');
 }
 await call('/rest/v1/rpc/rw_test_configure',{p_action:'set',p_id:id,p_cohort:g.cohort,p_slot:slot});count++;
 }}await call('/rest/v1/rpc/rw_test_configure',{p_action:'finish'});return reply({ok:true,count});
 }
 if(input.action!=='preview'||typeof input.student!=='string'||!/^[0-9a-f-]{36}$/.test(input.student))return reply({message:'参数无效'},400);
 const [member]=await call('/rest/v1/rw_members?user_id=eq.'+input.student+'&select=user_id,display_name,role,cohort,is_test,test_active');
 if(!member?.is_test||!member.test_active||member.role!=='student')return reply({message:'只能预览有效测试学生'},403);
 const target=await call('/auth/v1/admin/users/'+member.user_id);if(target.app_metadata?.rw_preview!==true)return reply({message:'测试账号标记无效'},403);
 const link=await call('/auth/v1/admin/generate_link',{type:'magiclink',email:target.email});
 const session=await call('/auth/v1/verify',{type:'magiclink',token_hash:link.hashed_token});
 if(session.user?.id!==member.user_id)throw Error('测试会话不匹配');
 return reply({session:{access_token:session.access_token,refresh_token:session.refresh_token,expires_in:session.expires_in,expires_at:session.expires_at},member});
 }catch(e){return reply({message:e instanceof Error?e.message:'操作失败，请重试'},400)}
});
