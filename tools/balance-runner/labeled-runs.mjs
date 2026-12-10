/** Run all human-scored scenarios against a saved DB version using the admin API. */
const base = new URL(process.argv[2]);
if (base.protocol !== 'https:' && !['127.0.0.1','localhost','[::1]'].includes(base.hostname)) {
    throw Error('HTTPS is required for a remote admin');
}
const version = process.argv[3];
if (!version) throw Error('Usage: node labeled-runs.mjs <admin-origin> <DB-version>');
const headers = process.env.BALANCE_ADMIN_JWT ? {Cookie:'jwt='+process.env.BALANCE_ADMIN_JWT} : {};
async function api(path,method='GET') {
    const response=await fetch(new URL('/admin/balance-scenarios/'+path,base),{method,headers,redirect:'error'});
    if(!response.ok)throw Error(method+' '+path+' HTTP '+response.status);
    if(response.status!==204)return response.json();
}
const versions=await api('versions');
if(!versions.some(v=>v.version===version))throw Error('Unknown version '+version);
const {scenarios}=await api('catalog');
const labeled=scenarios.filter(s=>['left','right','draw'].includes(s.goal));
for(const scenario of labeled){
    const path=scenario.id+'/fights/'+encodeURIComponent(version);
    await api(path,'POST');
    const trials=await api(path);
    if(trials.length!==10)throw Error('Incomplete scenario '+scenario.id);
    const matches=trials.filter(r=>r.result.winner===scenario.goal).length;
    console.log(JSON.stringify({version,id:scenario.id,title:scenario.title,goal:scenario.goal,revision:scenario.revision,matches,games:trials.length}));
}
console.error(labeled.length+' / '+scenarios.length+' scored scenarios');
