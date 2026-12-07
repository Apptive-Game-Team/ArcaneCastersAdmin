const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const res=join(__dirname,'../../main/resources');
const catalog=require(join(__dirname,'../fixtures/balance/scenarios.json'));
const {baseline,proposal}=require(join(__dirname,'../fixtures/balance/parameters.json'));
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
    const nullable={...baseline,'unused.optional':null};
    const withDefaults=await scope.compare({scenarios:[rows[0]],before:nullable,after:nullable,engineUrl:'fixture'},()=>{});
    assert.deepEqual(withDefaults,same);
});

test('양쪽 편성 마나와 증원·추가 구매 비용을 원본 진영 기준으로 계산한다',()=>{
    const {scenarioMana}=require('../../main/resources/static/js/balance-run.js');
    const enrich=id=>{
        const q=catalog.scenarios.find(s=>s.id===id);
        return {...q,mana:q.teams.map(t=>t.map(u=>catalog.cards[u.card].mana)),purchaseCost:catalog.cards.arcane_infantry.mana};
    };
    assert.deepEqual(scenarioMana(enrich(9)),[40,45]);
    const delayed=enrich(170);
    assert.deepEqual(scenarioMana(delayed),[70,70]);
    assert.deepEqual(scenarioMana(delayed,{seconds:4,purchases:[0,0]}),[35,70]);
    assert.deepEqual(scenarioMana(delayed,{seconds:4.05,purchases:[0,0]}),[70,70]);
    assert.deepEqual(scenarioMana(enrich(80),{seconds:25,purchases:[2,1]}),[140,105]);
});

test('사람이 지정한 목표가 기본 예측보다 우선하며 시간 초과는 무승부에 포함하지 않는다',()=>{
    const {outcomeSummary}=require('../../main/resources/static/js/balance-run.js');
    const q={expected:'왼쪽'}, runs=[{before:{winner:'draw'},after:{winner:'left'}},{before:{winner:'timeout'},after:{winner:'right'}}];
    assert.match(outcomeSummary(q,'draw',runs),/1\/2 · 버전 B 0\/2/);
    assert.match(outcomeSummary(q,'right',runs),/0\/2 · 버전 B 1\/2/);
    assert.equal(outcomeSummary(q,'',runs),'목표 미지정');
    assert.equal(outcomeSummary(q,'undecided',runs),'승패 채점 제외');
    assert.equal(outcomeSummary(q,'left',[]),'실행 후 일치 횟수 표시');
});
