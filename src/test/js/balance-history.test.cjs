const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../main/resources/static/js/balance-history.js'),'utf8');
async function setup(n){
    class Element {
        constructor(){this.children=[];this.style={};this.dataset={};}
        append(...nodes){this.children.push(...nodes);}
        add(o){this.append(o);}
        replaceChildren(){this.children=[];}
        setAttribute(){}
        dispatchEvent(){}
    }
    const nodes=new Map(),requests=[];
    const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);},createElement(){return new Element();}};
    doc.getElementById('scenario-page').dataset.url='/admin/balance-scenarios/catalog';
    async function fetch(url){
        requests.push(url);
        const through=Number(url.split('through=')[1]);
        const data=url.endsWith('/versions')?Array.from({length:n},(_,i)=>({version:String(i+1),source:'migrated'})):
            through?Array.from({length:Math.min(5,through)},(_,i)=>({version:String(Math.max(0,through-5)+1+i),winner:'left',games:10})):{};
        return {ok:true,json:async()=>data};
    }
    const hist=vm.runInNewContext(source+';BalanceHistory',{document:doc,Option:class{constructor(text,value){Object.assign(this,{text,value});}},Event:class{},fetch});
    await hist.ready;return {hist,nodes,requests};
}
test('단일 버전에서는 양쪽 모두 같은 버전을 선택한다',async()=>{
    const {hist}=await setup(1);assert.deepEqual([...hist.current.ids],['1','1']);
});
test('직전과 최신을 비교하고 그래프만 다섯 버전씩 이동한다',async()=>{
    const {hist,nodes,requests}=await setup(12);assert.deepEqual([...hist.current.ids],['11','12']);

    await hist.chart({id:9});const host=nodes.get('version-chart');
    assert.equal(host.children.length,6);assert.match(requests.at(-1),/through=12$/);
    await host.children.at(-1).children[0].onclick();assert.match(requests.at(-1),/through=7$/);
    await host.children.at(-1).children[0].onclick();assert.match(requests.at(-1),/through=2$/);
    assert.equal(host.children.length,3);assert.equal(host.children.at(-1).children[0].disabled,true);
    assert.deepEqual([...hist.current.ids],['11','12']);
    const a=nodes.get('version-a');a.value='older';a.onchange();assert.equal(a.value,'11');
    a.value='7';a.onchange();await new Promise(setImmediate);assert.deepEqual([...hist.current.ids],['7','12']);
    await hist.chart({id:10});assert.match(requests.at(-1),/through=12$/);
});
