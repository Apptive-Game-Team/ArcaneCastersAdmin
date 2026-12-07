// Scheduled cards count when their spawn tick ran. Economy purchases include reserved reinforcements.
function scenarioMana(q,run){
    return q.teams.map((team,side)=>team.reduce((n,u,slot)=>n+(!run||u.at<run.seconds?q.mana[side][slot]:0),0)
        +(run?run.purchases[side]*q.purchaseCost:0));
}
const goalChoices=new Set(['left','right','draw','undecided']);
function outcomeSummary(q, override, runs){
    const target=goalChoices.has(override)?override:({'왼쪽':'left','오른쪽':'right'}[q.expected]??'undecided');
    if(target==='undecided')return '승패 채점 제외';
    if(!runs.length)return '실행 후 일치 횟수 표시';
    const score=v=>runs.filter(r=>r[v].winner===target).length+'/'+runs.length;
    return '목표 일치　수정 전 '+score('before')+' · 수정 후 '+score('after');
}
if(typeof module !== "undefined" && module.exports) module.exports={scenarioMana,outcomeSummary};
function replayView() {
    let items=[],index=0,batches=[],t=0,duration=0,playing=false,raf=0,last=0;
    const $=id=>document.getElementById(id);
    const fields=[$('field-before'),$('field-after')], stores=[new Map(),new Map()];
    const name=k=>k.split('_').map(s=>s[0].toUpperCase()+s.slice(1)).join('');
    const labels={left:'왼쪽 승',right:'오른쪽 승',timeout:'시간 초과',draw:'무승부'};
    function pause(){playing=false;cancelAnimationFrame(raf);$('replay-play').textContent='▶ 재생';}
    function trials(){return batches.filter(r=>r.id===items[index]?.id);}
    const goals=new Map(), goalSelect=$('outcome-goal');
    const goalKey=id=>'arcane.balance-scenarios.goal.v1.'+id;
    function refreshGoal(){
        const q=items[index];if(!q)return;
        if(!goals.has(q.id)){
            let stored;try{stored=localStorage.getItem(goalKey(q.id));}catch{}
            goals.set(q.id,goalChoices.has(stored)?stored:'');
        }
        goalSelect.value=goals.get(q.id);
        $('outcome-source').textContent='기본 예측 · '+q.expected+'　|　이 브라우저에 저장';
        $('outcome-score').textContent=outcomeSummary(q,goalSelect.value,trials());
    }
    goalSelect.onchange=()=>{
        const q=items[index];if(!q)return;
        const value=goalSelect.value;
        goals.set(q.id,value);refreshGoal();
        try{if(value)localStorage.setItem(goalKey(q.id),value);else localStorage.removeItem(goalKey(q.id));}
        catch{$('outcome-source').textContent='기본 예측 · '+q.expected+'　|　현재 탭에만 적용';}
    };
    function draw(){
        const q=items[index];if(!q)return;
        const results=trials(),sample=results.find(r=>r.seed===1&&!r.mirror);
        fields.forEach((field,i)=>{
            const version=i?'after':'before', run=sample?.[version],frames=run?.frames;
            let units=[];
            if(frames?.length){
                let lo=0,hi=frames.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(frames[mid][0]<=t*20)lo=mid;else hi=mid-1;}
                const [tick,now]=frames[lo],next=frames[lo+1],f=next?Math.max(0,Math.min(1,(t*20-tick)/(next[0]-tick))):0;
                const future=new Map((next?.[1]??[]).map(u=>[u[0],u]));
                units=now.map(u=>{const n=future.get(u[0]);return n?[...u.slice(0,3),u[3]+(n[3]-u[3])*f,u[4]+(n[4]-u[4])*f,u[5],u[6]]:u;});
            }else{
                q.teams.forEach((team,side)=>team.forEach((u,k)=>{if(!u.at)units.push([side*100+k,name(u.card),side,u.x,u.z,1,1]);}));
                if(q.mode==='본체 돌파')for(let s=0;s<2;s++)units.push([300+s,'Player',s,s?15:1,5,1,1]);
            }
            const seen=new Set();
            for(const [id,kind,side,x,z,hp,max] of units){
                seen.add(id);let marker=stores[i].get(id);
                if(!marker){marker=document.createElement('div');marker.className='token';marker.append(document.createElement('i'),document.createElement('b'));field.append(marker);stores[i].set(id,marker);}
                marker.dataset.kind=kind;marker.dataset.side=side;marker.firstChild.textContent=kind==='Player'?'♜':'';
                marker.style.left=(4+92*x/16)+'%';marker.style.top=(93-86*z/10)+'%';
                marker.style.zIndex=String(Math.max(1,Math.round(20-z)));
                marker.style.setProperty('--health',(max?Math.max(0,Math.min(100,100*hp/max)):0)+'%');
                marker.lastChild.hidden=!max;marker.title=(side?'오른쪽 ':'왼쪽 ')+kind+(max?' · '+hp+'/'+max:'');
            }
            for(const [id,m] of stores[i])if(!seen.has(id)){m.remove();stores[i].delete(id);}
            const foot=$(i?'foot-after':'foot-before');
            if(run){
                const wins=results.filter(r=>r[version].winner==='left').length;
                const rider=results.flatMap(r=>r[version].riders.filter(a=>a.side===0));
                foot.textContent='왼쪽 '+wins+'승 / 10판'+(rider.length?'　·　기수 본체 피해 '+(rider.reduce((n,a)=>n+a.damage,0)/results.length).toFixed(0):'');
                if(q.teams.flat().some(u=>u.at>0)||run.purchases.some(Boolean)){
                    const [l,r]=scenarioMana(q,run);foot.textContent+='　·　종료 시 투입 마나 '+l+' : '+r;}
                $(i?'tag-after':'tag-before').textContent=t>=run.seconds?labels[run.winner]:'시드 1 · 원본';
            }else{foot.textContent='시작 배치';$(i?'tag-after':'tag-before').textContent='';}
        });
        $('replay-time').textContent=t.toFixed(1)+' / '+duration.toFixed(1)+'초';
        $('replay-range').value=t;
    }
    function animate(stamp){if(!playing)return;if(last)t=Math.min(duration,t+(stamp-last)/1000*Number($('replay-speed').value));last=stamp;draw();if(t>=duration)pause();else raf=requestAnimationFrame(animate);}
    function start(){if(!duration)return;if(t>=duration)t=0;playing=true;last=0;$('replay-play').textContent='Ⅱ 멈춤';raf=requestAnimationFrame(animate);}
    function choose(j,auto){
        pause();index=j;t=0;const q=items[index],r=trials().find(r=>r.seed===1&&!r.mirror);duration=r?Math.max(r.before.seconds,r.after.seconds):0;
        $('replay-range').max=duration;$('replay-play').disabled=$('replay-range').disabled=!duration;
        $('fight-title').textContent=q?'#'+q.id+'　'+(q.variant?q.title+' · '+q.variant:q.title):'전투 선택';
        if(q){const [l,r]=scenarioMana(q);$('mana-left').textContent=l;$('mana-right').textContent=r;
            $('mana-gap').textContent=l===r?'동일':(l>r?'왼쪽':'오른쪽')+' +'+Math.abs(l-r);}
        const tabs=$('variants');tabs.replaceChildren();if(items.length>1)items.forEach((s,k)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-sm mr-1 '+(j===k?'btn-primary':'btn-outline-secondary');b.textContent=s.variant;b.setAttribute('aria-pressed',String(j===k));b.onclick=()=>choose(k,false);tabs.append(b);});
        refreshGoal();draw();if(auto&&!matchMedia('(prefers-reduced-motion: reduce)').matches)start();
    }
    $('replay-play').onclick=()=>playing?pause():start();
    $('replay-range').oninput=e=>{pause();t=Number(e.target.value);draw();};
    return {reset(q){items=q;batches=[];choose(0,false);},load(r){batches=r;choose(index,true);}};
}


if(typeof document !== "undefined") (() => {
    const $=id=>document.getElementById(id), node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
    const root=$('scenario-page'), section=$('sim-panel'), status=$('sim-status'), output=$('sim-results');
    const winner={left:'왼쪽 승',right:'오른쪽 승',draw:'무승부',timeout:'시간 초과'};
    const replay=replayView();let initial=true;
    let selected=[], data, changes={}, worker, timer;
    function stop(){worker?.terminate();worker=null;clearTimeout(timer);$('sim-cancel').disabled=true;$('sim-run').disabled=!data||!selected.length;}
    function clear(){stop();replay.reset(selected);output.replaceChildren();status.textContent='';}
    function edits(){
        const body=$('sim-values');body.replaceChildren();
        Object.entries(changes).sort().forEach(([k,v])=>{
            const tr=body.insertRow();tr.insertCell().textContent=k;tr.insertCell().textContent=data.baseline[k];
            const cell=tr.insertCell(),input=node('input');Object.assign(input,{className:'form-control form-control-sm',type:'number',step:'any',value:v});
            input.setAttribute('aria-label',k+' 수정 후 값');input.oninput=()=>{changes[k]=input.value===''?NaN:Number(input.value);clear();};cell.append(input);
            const btn=node('button','제외');btn.type='button';btn.className='btn btn-outline-secondary btn-sm';btn.onclick=()=>{delete changes[k];clear();edits();};tr.insertCell().append(btn);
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
            for(const side of [0,1])metric((side?'오른쪽':'왼쪽')+' 평균 투입 마나',rs=>rs.reduce((n,r)=>n+scenarioMana(q,r)[side],0)/rs.length);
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
    root.addEventListener('balance-selection',e=>{selected=e.detail;clear();section.hidden=!selected.length;maybeStart();});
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
            worker.onmessage=({data:m})=>{if(m.results){stop();replay.load(m.results);render(m.results);status.textContent='완료 · '+m.results.length*2+'판을 실행했습니다.';}
                else if(m.error){stop();status.textContent=m.error;}else status.textContent=m.done+' / '+m.total+'개 조건 비교 완료';};
            worker.onerror=()=>{stop();status.textContent='전투 실행기를 시작하지 못했습니다.';};
            worker.postMessage({scenarios:selected,before:data.baseline,after:{...data.baseline,...changes},engineUrl:new URL(root.dataset.engine,location.href).href});
        }catch{stop();status.textContent='이 브라우저에서 전투 실행기를 시작하지 못했습니다.';}
    };
    function maybeStart(){if(initial && selected.length && data){initial=false; $('sim-run').click();}}
    fetch(root.dataset.parameters).then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{
        data=d;changes={...d.proposal};Object.keys(d.baseline).filter(editable).sort().forEach(k=>$('sim-keys').append(new Option(k,k)));edits();$('sim-run').disabled=!selected.length;
        $('sim-add').disabled=$('sim-preset').disabled=false;maybeStart();
    }).catch(()=>{status.textContent='기준 수치를 불러오지 못했습니다. 로그인 후 새로고침해 주세요.';});
})();
