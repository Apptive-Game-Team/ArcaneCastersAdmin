const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const res=join(__dirname,'../../main/resources');
const catalog=require(join(res,'balance/scenarios.json'));
const {baseline,proposal}=require(join(res,'balance/parameters.json'));
const binary=readFileSync(join(res,'balance/scenario.wasm'));
const scope={self:{},WebAssembly,TextEncoder,TextDecoder,fetch:async()=>new Response(binary)};
vm.createContext(scope);vm.runInContext(readFileSync(join(res,'static/js/balance-worker.js'),'utf8'),scope);
test('같은 조건을 전후로 다시 실행하고 역할별 피해를 기록한다',async()=>{

    const rows=catalog.scenarios;
    const out=await scope.compare({scenarios:rows,before:baseline,after:{...baseline,...proposal},engineUrl:'fixture'},()=>{});
    for(const s of rows){
        const batch=out.filter(r=>r.id===s.id);assert.equal(batch.length,10);
        const wins={};for(const {seed,mirror,after} of batch){
            if(seed===1&&!mirror){assert.ok(after.frames.length>0);assert.ok(after.frames[0][1].every(u=>u.length===7));}else assert.equal(after.frames.length,0);
            wins[after.winner]=(wins[after.winner]??0)+1;
            if(s.runs){const ref=s.runs.find(r=>r.seed===seed&&r.mirror===mirror);
                for(const rider of after.riders){const a=ref.riders.find(a=>a.side===rider.side&&a.slot===rider.slot);assert.equal(rider.damage,a.damage);assert.equal(rider.hits,a.hits);}
            }
        }
        assert.deepEqual(wins,s.wins,'scenario '+s.id);
    }
    assert.ok(out.some(r=>r.id===9&&r.before.winner!==r.after.winner));
    const same=await scope.compare({scenarios:[rows[0]],before:baseline,after:baseline,engineUrl:'fixture'},()=>{});
    same.forEach(r=>assert.deepEqual(r.before,r.after));
});
