const BalanceHistory = (() => {
    const root=document.getElementById('scenario-page'), base=root.dataset.catalog || root.dataset.url.replace(/\/catalog$/,'');
    const a=document.getElementById('version-a'), b=document.getElementById('version-b');
    const cache=new Map(), pending=new Map();
    let epoch=0, active=null, versions=[];
    async function api(path,options) {
        const r=await fetch(base+'/'+path,options);
        if(!r.ok)throw Object.assign(new Error('HTTP '+r.status),{status:r.status});
        return r.status===204?null:r.json();
    }
    function getValues(id){
        if(!cache.has(id))cache.set(id,api('versions/'+id).catch(err=>{cache.delete(id);throw err;}));
        return cache.get(id);
    }
    async function select(){
        const seq=++epoch, ids=[a.value,b.value];
        active=null;root.dispatchEvent(new Event('version-loading'));
        try{
            const params=await Promise.all(ids.map(getValues));if(seq!==epoch)return;
            active={ids,params};root.dispatchEvent(new Event('version-ready'));
        }catch(e){if(seq===epoch)document.getElementById('version-error').textContent='DB 버전을 불러오지 못했습니다.';throw e;}
    }
    const ready=api('versions').then(async list=>{
        if(!list.length)throw Error('버전 없음');
        versions=list;
        const size=list.length;
        function picker(el,index){
            let chosen=index,offset=0;
            function fill(){
                el.replaceChildren();
                const end=size-offset,start=Math.max(0,end-5);
                function add(i){
                    const v=list[i],origin=v.source.startsWith('observed')?' · 개발 DB 실측':v.source==='migration-replay'?' · SQL 재구성':'';
                    el.add(new Option('V'+v.version+origin,v.version));
                }
                if(chosen<start||chosen>=end)add(chosen);
                for(let i=start;i<end;i++)add(i);
                if(start>0)el.add(new Option('이전 버전 5개 보기','older'));
                if(offset>0)el.add(new Option('다음 버전 5개 보기','newer'));
                el.value=list[chosen].version;
            }
            fill();
            el.onchange=()=>{
                if(el.value==='older'||el.value==='newer'){
                    offset+=el.value==='older'?5:-5;fill();return;
                }
                chosen=list.findIndex(v=>v.version===el.value);
                document.getElementById('version-error').textContent='';select().catch(()=>{});
            };
        }
        picker(a,Math.max(0,size-2));picker(b,size-1);
        await select();
    });
    async function ensureRecord(id,v){
        const key=id+'/'+v;
        if(!pending.has(key))pending.set(key,api(id+'/fights/'+v,{method:'POST'}).finally(()=>pending.delete(key)));
        return pending.get(key);
    }
    let ticket=0;
    let currentId=null,offset=0;
    async function chart(q, requestedOffset){
        if(currentId!==q?.id){currentId=q?.id;offset=0;}
        if(requestedOffset!==undefined)offset=requestedOffset;
        const seq=++ticket,host=document.getElementById('version-chart');
        if(!q){host.replaceChildren();return;}
        if(!versions.length)return;
        const end=versions.length-offset,start=Math.max(0,end-5);
        const path=q.id+"/history?through="+encodeURIComponent(versions[end-1].version);
        function paint(rows){
            const by=new Map();for(const row of rows){if(!by.has(row.version))by.set(row.version,{});if(row.winner)by.get(row.version)[row.winner]=row.games;}
            host.replaceChildren();
            const kinds=[['left','왼쪽 승','#247eaa'],['right','오른쪽 승','#c45e35'],['draw','무승부','#798593'],['timeout','시간 초과','#9a7927']];
            for(const [v,counts] of by){
                const total=Object.values(counts).reduce((n,x)=>n+x,0),line=document.createElement('div');
                line.className='history-line';const tag=document.createElement('b');tag.textContent='V'+v;line.append(tag);
                const bar=document.createElement('div');bar.className='history-bar';bar.setAttribute('aria-hidden','true');
                for(const [k,label,color] of kinds){if(!counts[k])continue;const piece=document.createElement('span');piece.style.flexGrow=counts[k];piece.style.background=color;piece.title=label+' '+counts[k];bar.append(piece);}
                const text=document.createElement('small');text.textContent=total?kinds.filter(([k])=>counts[k]).map(([k,l])=>l+' '+counts[k]).join(' · '):'미기록';
                line.append(bar,text);host.append(line);
            }
            if(versions.length>5){
                const nav=document.createElement("nav");nav.className="d-flex align-items-center mt-2";nav.setAttribute("aria-label","그래프 버전 이동");
                function button(label,next,disabled){const btn=document.createElement("button");btn.type="button";btn.className="btn btn-outline-secondary btn-sm";btn.textContent=label;btn.disabled=disabled;btn.onclick=()=>chart(q,next);return btn;}
                const range=document.createElement("small");range.className="mx-2";range.textContent=(start+1)+"–"+end+" / "+versions.length;
                nav.append(button("이전 5개",offset+5,start===0),range,button("다음 5개",offset-5,offset===0));host.append(nav);
            }
            return [...by].filter(([,counts])=>Object.values(counts).reduce((n,x)=>n+x,0)<10).map(([v])=>v);
        }
        try{
            let rows=await api(path);if(seq!==ticket)return;
            for(const version of paint(rows)){await ensureRecord(q.id,version);if(seq!==ticket)return;rows=await api(path);if(seq!==ticket)return;paint(rows);}
        }catch{if(seq===ticket){const msg=document.createElement('small');msg.textContent='기록을 불러오지 못했습니다. ';const retry=document.createElement('button');retry.type='button';retry.className='btn btn-sm btn-outline-secondary';retry.textContent='다시 시도';retry.onclick=()=>chart(q);host.append(msg,retry);}}
    }
    return {api,ready,chart,get current(){return active;},get labels(){return active?.ids.map(v=>'V'+v)??['버전 A','버전 B'];}};
})();
