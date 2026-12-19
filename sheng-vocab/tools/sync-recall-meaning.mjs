// Regenerate the deployment SQL from the same vocabulary used in mobile practice.
import {readFileSync,writeFileSync} from 'node:fs';
import {recallDictionaries,RECALL_GRADE_VERSION} from '../recall-match.mjs';
const file=new URL('../deploy/tencent/migrations/recall-meaning-20261219.sql',import.meta.url);
let sql=readFileSync(file,'utf8');
for(const [name,dict] of Object.entries(recallDictionaries())){
 const tag='$'+name+'$';
 const parts=sql.split(tag);
 const json=JSON.stringify(dict);
 if(parts.length!==3||json.includes(tag)||json.includes('$$')) throw Error('invalid SQL delimiter '+tag);
 parts[1]=json;
 sql=parts.join(tag);
}
if(!sql.includes(RECALL_GRADE_VERSION))throw Error('Version mismatch');
writeFileSync(file,sql);
