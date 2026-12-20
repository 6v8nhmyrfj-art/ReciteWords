import {backendConfig} from './backend-config.mjs?v=media-volume-1213';
const url=backendConfig.baseUrl,key=backendConfig.publishableKey;
export function createClassClient(request, getToken) {
  return async function call(path, method='GET', body) {
    const token=getToken();
    const headers={apikey:key,'Content-Type':'application/json'};
    if(token) headers.Authorization='Bearer '+token;
    const {status,data}=await request(url+path,{method,headers,body});
    if(status<200||status>=300) throw Object.assign(Error((path.endsWith('/rw_form_cards')||path.endsWith('/rw_recall_task')||path.endsWith('/rw_teacher_desk')||path.endsWith('/rw_desk_practice')||path.endsWith('/rw_teacher_crm'))&&data?.code==='P0001'&&typeof data.message==='string'?data.message:path.startsWith('/functions/v1/')&&status!==401&&typeof data?.error==='string'?data.error:status===401?'登录已过期，请重新登录。':path.includes('/token?')?'账号或密码有误，请重新输入。':'操作失败，请检查网络和权限。'),{status});
    return data;
  };
}
export function loginIdentity(account) {
  const value=account.trim();
  return value.includes('@')?value:value.toLowerCase()+'@students.recitewords.invalid';
}

