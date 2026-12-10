#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises';

const usage = `시나리오 등록 (Node.js 22 이상)
  scenario.mjs init <파일> [ID]        예제 작성. ID 생략 시 다음 빈 번호 조회
  scenario.mjs cards [검색어]         카드 ID와 이름 조회
  scenario.mjs check <파일>           편성과 ID 충돌 확인 (저장하지 않음)
  scenario.mjs register <파일>        새 대진 등록. 같은 파일 재실행 가능
  scenario.mjs goal <ID> <목표>       left, right, draw, undecided, clear
  파일 자리에 - 를 쓰면 표준 입력 사용 (check, register)
  BALANCE_ADMIN_URL 기본값 http://127.0.0.1:18553
  원격 서버는 HTTPS와 BALANCE_ADMIN_JWT 관리자 세션 사용`;
const [cmd,...args] = process.argv.slice(2);
const idOf = s => {
    const id=Number(s);
    if (!/^\d+$/.test(s)||!Number.isInteger(id)||id<1||id>2147483647) throw Error('올바른 대진 ID가 필요합니다.');
    return id;
};
async function api(path,method='GET',body) {
    const base=new URL(process.env.BALANCE_ADMIN_URL || 'http://127.0.0.1:18553');
    if(base.username||base.password||!(base.protocol==='https:' ||
        (base.protocol==='http:' && ['127.0.0.1','[::1]','localhost'].includes(base.hostname)))) throw Error('원격 관리자에는 HTTPS 주소를 사용하세요.');
    const headers={Accept:'application/json'};
    if(process.env.BALANCE_ADMIN_JWT) headers.Cookie='jwt='+process.env.BALANCE_ADMIN_JWT;
    if(body!==undefined) headers['Content-Type']='application/json';
    const r=await fetch(new URL('/admin/balance-scenarios/'+path,base),{method,headers,
        body:body===undefined?undefined:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(20000)});
    if(r.status===401||r.status===403||(r.status>=300&&r.status<400))throw Error('관리자 세션을 확인하세요. HTTP '+r.status);
    const data=await r.json().catch(()=>null);
    if(!r.ok)throw Error('HTTP '+r.status+' '+(data?.error||'요청 실패'));
    if(data===null)throw Error('관리자 JSON API가 응답하지 않았습니다.');
    return data;
}
async function main(){
    if(!cmd||['--help','-h','help'].includes(cmd)){console.log(usage);return;}
    if(cmd==='init' && args.length>=1 && args.length<=2){
        const id=args[1]===undefined?Math.max(187,...(await api('catalog')).scenarios.map(q=>q.id))+1:idOf(args[1]);
        if(id<188)throw Error('새 대진은 188 이상의 ID를 사용하세요.');
        const doc={id,title:'폭풍기수 본체 돌파',mode:'본체 돌파',category:'본체 돌파',expected:'우열 미정',
            why:'본체를 노리는 폭풍기수가 수비를 통과하는지 확인한다.',
            teams:[[{card:'storm_rider',x:5,z:5,at:0}],[{card:'arcane_infantry',x:10,z:5,at:0}]]};
        await writeFile(args[0],JSON.stringify(doc,null,2)+'\n',{flag:'wx'});return {file:args[0],id};
    }
    if(cmd==='cards' && args.length<=1){
        const needle=(args[0]||'').toLowerCase();
        return Object.entries((await api('catalog')).cards).filter(([id,c])=>(id+' '+c.name).toLowerCase().includes(needle)).map(([id,c])=>({id,name:c.name}));
    }
    if(['check','register'].includes(cmd) && args.length===1){
        let raw='';
        if(args[0]==='-'){process.stdin.setEncoding('utf8');for await(const chunk of process.stdin)raw+=chunk;}
        else raw=await readFile(args[0],'utf8');
        return api('register'+(cmd==='check'?'?check=true':''),'POST',JSON.parse(raw.replace(/^\uFEFF/,'')));
    }
    if(cmd==='goal' && args.length===2){
        const id=idOf(args[0]),goal=args[1];
        if(!['left','right','draw','undecided','clear'].includes(goal))throw Error('지원하지 않는 목표입니다.');
        const q=(await api('catalog')).scenarios.find(q=>q.id===id);
        if(!q)throw Error('등록된 대진이 없습니다.');
        return {id,...await api(id+'/goal','PUT',{goal:goal==='clear'?null:goal,revision:q.revision})};
    }
    throw Error(usage);
}
try {const out=await main();if(out!==undefined) console.log(JSON.stringify(out));}
catch(e){console.error(e.message);process.exitCode=1;}
