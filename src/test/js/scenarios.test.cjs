const {test}=require('node:test');
const assert=require('node:assert/strict');
const {cards,scenarios}=require('../../main/resources/balance/scenarios.json');
test('187개 시나리오의 편성, 좌표, 마나와 10판 결과가 유효하다',()=>{
    assert.deepEqual(scenarios.map(s=>s.id),Array.from({length:187},(_,i)=>i+1));
    for(const s of scenarios){
        assert.equal(s.teams.length,2);
        assert.ok(s.why.trim());
        assert.equal(Object.values(s.wins).reduce((a,b)=>a+b,0),10);
        for(const u of s.teams.flat()){
            assert.ok(cards[u.card].mana>0);
            assert.ok(u.x>=0&&u.x<=16&&u.z>=0&&u.z<=10);
            assert.ok(u.at>=0&&u.at<120);
        }
    }
});
test('비교군 간 카드 투자와 시드가 같고 본체 피해는 기수별로 기록된다',()=>{
    for(let p=1;p<=6;p++){
        const pair=scenarios.filter(s=>s.pair===p);assert.equal(pair.length,2);
        const comp=s=>s.teams.map(t=>t.map(u=>u.card));
        assert.deepEqual(comp(pair[0]),comp(pair[1]));
        for(const s of pair){
            assert.equal(s.runs.length,10);
            assert.equal(new Set(s.runs.map(r=>[r.seed,r.mirror].join())).size,10);
            for(const r of s.runs){
                assert.equal(r.riders.length,s.teams.flat().filter(u=>u.card==='storm_rider').length);
                for(const a of r.riders){
                    assert.equal((a.hits===0),a.first===null);
                    assert.equal((a.hits===0),a.damage===0);
                }
            }
        }
    }
});
