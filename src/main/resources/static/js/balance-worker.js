/* Each trial starts with a fresh engine instance, including its object ID counter. */
async function compare({scenarios, before, after, engineUrl}, publish) {
    const response = await fetch(engineUrl);
    if (!response.ok) throw Error('전투 엔진을 불러오지 못했습니다.');
    const module = await WebAssembly.compile(await response.arrayBuffer());
    const enc = new TextEncoder(), dec = new TextDecoder();
    // A NULL in parameter_values means the engine should use its default.
    const numeric = values => Object.fromEntries(Object.entries(values).filter(([,value])=>Number.isFinite(value)));
    const snapshots = new Map([...new Set([before,after])].map(values=>[values,numeric(values)]));
    const results = [];
    for (const q of scenarios) {
        const row = {id:q.id, base:q.mode === '본체 돌파',
            teams:q.teams.map(team => team.map(u => [u.card,u.x,u.z,Math.round(u.at*20)]))};
        for (const seed of [1,2,3,7,11]) for (const mirror of [false,true]) {
            const pair = {id:q.id,seed,mirror};
            for (const [version,values] of [['before',before],['after',after]]) {
                if(version==="after" && before===after){pair.after=pair.before;continue;}
                const riders = new Map();
                const env = {
                    rider_spawn(id,side,slot) { riders.set(id,{side,slot,hits:0,damage:0,first:null}); },
                    base_hit(id,tick,damage) {
                        const a=riders.get(id);
                        if (a) { a.first ??= tick/20; a.hits++; a.damage+=damage; }
                    }
                };
                const {exports:e} = await WebAssembly.instantiate(module,{env});
                const data=enc.encode(JSON.stringify({row,values:snapshots.get(values),seed,mirror}));
                const ptr=e.input_ptr(data.length);
                new Uint8Array(e.memory.buffer,ptr,data.length).set(data);
                const addr=e.simulate();
                const r=JSON.parse(dec.decode(new Uint8Array(e.memory.buffer,addr,e.output_len())));
                pair[version]={winner:mirror?({left:'right',right:'left'}[r.winner]??r.winner):r.winner,
                    purchases:r.purchasesOriginalTeams,seconds:r.seconds,frames:r.frames,riders:[...riders.values()]};
            }
            results.push(pair);
            publish({done:results.length,total:10*scenarios.length});
        }
    }
    return results;
}
self.onmessage=async ({data})=>{
    try { self.postMessage({results:await compare(data,m=>self.postMessage(m))}); }
    catch (err) { self.postMessage({error:'실행하지 못했습니다. 입력 수치와 엔진을 확인해 주세요. '+err.message}); }
};
