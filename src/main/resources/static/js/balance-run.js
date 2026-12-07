(() => {
    const $=id=>document.getElementById(id), node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
    const root=$('scenario-page'), section=$('sim-panel'), status=$('sim-status'), output=$('sim-results');
    const winner={left:'왼쪽 승',right:'오른쪽 승',draw:'무승부',timeout:'시간 초과'};
    let selected=[], data, changes={}, worker, timer;
    function stop(){worker?.terminate();worker=null;clearTimeout(timer);$('sim-cancel').disabled=true;$('sim-run').disabled=!data||!selected.length;}
    function clear(){stop();output.replaceChildren();status.textContent='';}
    function edits(){
        const body=$('sim-values');body.replaceChildren();
        Object.entries(changes).sort().forEach(([k,v])=>{
            const tr=body.insertRow();tr.insertCell().textContent=k;tr.insertCell().textContent=data.baseline[k];
            const cell=tr.insertCell(),input=node('input');Object.assign(input,{type:'number',step:'any',value:v});
            input.setAttribute('aria-label',k+' 수정 후 값');input.oninput=()=>{changes[k]=input.value===''?NaN:Number(input.value);clear();};cell.append(input);
            const btn=node('button','제외');btn.type='button';btn.onclick=()=>{delete changes[k];clear();edits();};tr.insertCell().append(btn);
        });
    }
    const editable=k=>/\.(hp|damage|speed|radius|attack_range|push_range_z|attack_interval)$/.test(k)&&data.baseline[k]>0;
    const valid=(k,v)=>editable(k)&&Number.isFinite(v)&&v>=0.01&&v<=Math.max(10,data.baseline[k]*20)&&(!/\.(hp|damage)$/.test(k)||Number.isInteger(v));
    function render(results){
        output.replaceChildren();
        selected.forEach(q=>{
            const batch=results.filter(r=>r.id===q.id);
            const title=node('h4','#'+q.id+' '+(q.variant||q.title)),table=node('table');table.className='table table-sm';
            const head=table.createTHead().insertRow();['10판 결과','수정 전','수정 후','차이'].forEach(s=>head.append(node('th',s)));
            const body=table.createTBody();
            const metric=(label,f,unit='')=>{
                const vals=['before','after'].map(v=>f(batch.map(r=>r[v]))),tr=body.insertRow();tr.append(node('th',label));
                vals.forEach(n=>tr.insertCell().textContent=n==null?'타격 없음':+n.toFixed(2)+unit);
                const diff=vals.includes(null)?null:+(vals[1]-vals[0]).toFixed(2);tr.insertCell().textContent=diff==null?'—':(diff>0?'+':'')+diff+unit;
            };
            for(const [key,label] of Object.entries(winner))metric(label,rs=>rs.filter(r=>r.winner===key).length,'판');
            metric('평균 종료 시간',rs=>rs.reduce((n,r)=>n+r.seconds,0)/rs.length,'초');
            q.teams.forEach((team,side)=>team.forEach((u,slot)=>{
                if(u.card!=='storm_rider'||q.mode!=='본체 돌파')return;
                const rider=r=>r.riders.find(a=>a.side===side&&a.slot===slot);
                const name=(side?'R':'L')+(slot+1)+' 폭풍기수 ';
                metric(name+'평균 본체 피해',rs=>rs.reduce((n,r)=>n+(rider(r)?.damage??0),0)/rs.length);
                metric(name+'평균 타격 수',rs=>rs.reduce((n,r)=>n+(rider(r)?.hits??0),0)/rs.length,'회');
                metric(name+'타격 성공',rs=>rs.filter(r=>rider(r)?.hits).length,'판');
                metric(name+'평균 첫 타격 (성공한 판)',rs=>{const ts=rs.map(r=>rider(r)?.first).filter(t=>t!=null);return ts.length?ts.reduce((a,b)=>a+b,0)/ts.length:null;},'초');
            }));
            const details=node('details');details.append(node('summary','시드·배치별 승패'));
            batch.forEach(r=>details.append(node('p','시드 '+r.seed+' · '+(r.mirror?'좌우 반전':'원본')+'　'+winner[r.before.winner]+' → '+winner[r.after.winner])));
            output.append(title,table,details);
        });
    }
    root.addEventListener('balance-selection',e=>{selected=e.detail;clear();section.hidden=!selected.length;});
    $('sim-cancel').onclick=()=>{clear();status.textContent='실행을 취소했습니다.';};
    $('sim-preset').onchange=()=>{changes=$('sim-preset').value==='proposal'?{...data.proposal}:{};clear();edits();};
    $('sim-add').onclick=()=>{const k=$('sim-key').value.trim();if(!Object.hasOwn(data.baseline,k)||!editable(k)){status.textContent='목록에 있는 전투 파라미터를 선택해 주세요.';return;}clear();changes[k]??=data.baseline[k];edits();};
    $('sim-run').onclick=()=>{
        clear();if(!selected.length||!data)return;
        if(Object.entries(changes).some(([k,v])=>!valid(k,v))){status.textContent='후보 값을 확인해 주세요. 체력과 피해는 양의 정수이며 과도한 값은 실행할 수 없습니다.';return;}
        try {
            worker=new Worker(root.dataset.worker);$('sim-run').disabled=true;$('sim-cancel').disabled=false;
            status.textContent='전투 엔진을 준비하고 있습니다.';
            timer=setTimeout(()=>{stop();status.textContent='시간 제한을 넘겨 중단했습니다.';},120000);
            worker.onmessage=({data:m})=>{if(m.results){stop();render(m.results);status.textContent='완료 · '+m.results.length*2+'판을 실행했습니다.';}
                else if(m.error){stop();status.textContent=m.error;}else status.textContent=m.done+' / '+m.total+'개 조건 비교 완료';};
            worker.onerror=()=>{stop();status.textContent='전투 실행기를 시작하지 못했습니다.';};
            worker.postMessage({scenarios:selected,before:data.baseline,after:{...data.baseline,...changes},engineUrl:new URL(root.dataset.engine,location.href).href});
        }catch{stop();status.textContent='이 브라우저에서 전투 실행기를 시작하지 못했습니다.';}
    };
    fetch(root.dataset.parameters).then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{
        data=d;changes={...d.proposal};Object.keys(d.baseline).filter(editable).sort().forEach(k=>$('sim-keys').append(new Option(k,k)));edits();$('sim-run').disabled=!selected.length;
        $('sim-add').disabled=$('sim-preset').disabled=false;
    }).catch(()=>{status.textContent='기준 수치를 불러오지 못했습니다. 로그인 후 새로고침해 주세요.';});
})();
