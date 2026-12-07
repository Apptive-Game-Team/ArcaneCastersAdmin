// The service supplies a server-owned scenario, version and pinned engine.
const fs=require('node:fs');
(async()=>{
    const {scenario,values}=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
    const binary=fs.readFileSync(process.argv[3]);
    globalThis.fetch=async()=>new Response(binary);
    const pairs=await compare({scenarios:[scenario],before:values,after:values,engineUrl:'engine'},()=>{});
    const runs=pairs.map(({seed,mirror,before})=>{const {frames,...result}=before;return {seed,mirror,result};});
    fs.writeFileSync(process.argv[4],JSON.stringify(runs));
})().catch(()=>{process.exitCode=1;});

