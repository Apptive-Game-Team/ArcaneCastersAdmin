// Scheduled cards count when their spawn tick ran. Economy purchases include reserved reinforcements.
function scenarioMana(q,run,index=1){
    return q.teams.map((team,side)=>team.reduce((n,u,slot)=>n+(!run||u.at<run.seconds?(q.budgets?.[index]??q.mana)[side][slot]:0),0)
        +(run?run.purchases[side]*(q.costs?.[index]??q.purchaseCost):0));
}
const goalChoices=new Set(['left','right','draw','undecided']);
function outcomeSummary(q, override, runs, labels=["버전 A","버전 B"]){
    if(!override)return "목표 미지정";
    const target=goalChoices.has(override)?override:({'왼쪽':'left','오른쪽':'right'}[q.expected]??'undecided');
    if(target==='undecided')return '승패 채점 제외';
    if(!runs.length)return '실행 후 일치 횟수 표시';
    const score=v=>runs.filter(r=>r[v].winner===target).length+'/'+runs.length;
    return '목표 일치　'+labels[0]+' '+score('before')+' · '+labels[1]+' '+score('after');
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
    const goalSelect=$('outcome-goal');
    function refreshGoal(){
        const q=items[index];if(!q)return;
        goalSelect.value=q.goal||'';goalSelect.disabled=!!q.saving;
        $('outcome-source').textContent=q.saveError||('직군·마나 예측 · '+q.expected);
        $('outcome-score').textContent=outcomeSummary(q,q.goal,trials(),BalanceHistory.labels);
    }
    goalSelect.onchange=async()=>{
        const q=items[index],value=goalSelect.value||null;
        if(!q||q.saving)return;
        q.saving=true;q.saveError='';refreshGoal();
        try{const result=await BalanceHistory.api(q.id+'/goal',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({goal:value,revision:q.revision})});
            q.goal=value;q.revision=result.revision;
        }catch(e){q.saveError='저장하지 못했습니다.';
            if(e.status===409){try{const catalog=await BalanceHistory.api('catalog'),actual=catalog.scenarios.find(s=>s.id===q.id);q.goal=actual.goal;q.revision=actual.revision;q.saveError='다른 관리자가 변경했습니다. 목표를 다시 확인하세요.';}catch{}}
        }finally{q.saving=false;if(items[index]===q)refreshGoal();}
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
                {
                    const [l,r]=scenarioMana(q,run,i);foot.textContent+='　·　종료 시 투입 마나 '+l+' : '+r;}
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
        BalanceHistory.chart(q);refreshGoal();draw();if(auto&&!matchMedia('(prefers-reduced-motion: reduce)').matches)start();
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
    function render(results){
        output.replaceChildren();
        selected.forEach(q=>{
            const batch=results.filter(r=>r.id===q.id);
            const title=node('h4','#'+q.id+' '+(q.variant||q.title)),table=node('table');table.className='table table-sm';
            const head=table.createTHead().insertRow();['10판 결과',...BalanceHistory.labels,'차이'].forEach(s=>head.append(node('th',s)));
            const body=table.createTBody();
            const metric=(label,f,unit='')=>{
                const vals=['before','after'].map(v=>f(batch.map(r=>r[v]),v)),tr=body.insertRow();tr.append(node('th',label));
                vals.forEach(n=>tr.insertCell().textContent=n==null?'타격 없음':+n.toFixed(2)+unit);
                const diff=vals.includes(null)?null:+(vals[1]-vals[0]).toFixed(2);tr.insertCell().textContent=diff==null?'—':(diff>0?'+':'')+diff+unit;
            };
            for(const [key,label] of Object.entries(winner))metric(label,rs=>rs.filter(r=>r.winner===key).length,'판');
            for(const side of [0,1])metric((side?'오른쪽':'왼쪽')+' 평균 투입 마나',(rs,v)=>rs.reduce((n,r)=>n+scenarioMana(q,r,v==='before'?0:1)[side],0)/rs.length);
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
    $('sim-run').onclick=()=>{
        clear();if(!selected.length||!data)return;
        try {
            worker=new Worker(root.dataset.worker);$('sim-run').disabled=true;$('sim-cancel').disabled=false;
            status.textContent='전투 엔진을 준비하고 있습니다.';
            timer=setTimeout(()=>{stop();status.textContent='시간 제한을 넘겨 중단했습니다.';},120000);
            worker.onmessage=({data:m})=>{if(m.results){stop();replay.load(m.results);render(m.results);status.textContent='완료 · '+m.results.length*2+'판을 실행했습니다.';}
                else if(m.error){stop();status.textContent=m.error;}else status.textContent=m.done+' / '+m.total+'개 조건 비교 완료';};
            worker.onerror=()=>{stop();status.textContent='전투 실행기를 시작하지 못했습니다.';};
            worker.postMessage({scenarios:selected,before:data.baseline,after:data.latest,engineUrl:new URL(root.dataset.engine,location.href).href});
        }catch{stop();status.textContent='이 브라우저에서 전투 실행기를 시작하지 못했습니다.';}
    };
    function maybeStart(){if(initial && selected.length && data){initial=false; $('sim-run').click();}}
    function setVersion(){
        if(!BalanceHistory.current)return;
        const [baseline,latest]=BalanceHistory.current.params;
        data={baseline,latest};
        [$('version-title-a').textContent,$('version-title-b').textContent]=BalanceHistory.labels;
        initial=true;stop();
    }
    root.addEventListener('version-loading',()=>{data=null;clear();});
    root.addEventListener('version-ready',setVersion);
    if(BalanceHistory.current)setVersion();
})();
