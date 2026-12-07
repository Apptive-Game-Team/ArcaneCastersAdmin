(async function () {
    const $ = id => document.getElementById(id);
    const el = (tag, text) => Object.assign(document.createElement(tag), text == null ? {} : {textContent:text});
    const svg = (tag, attrs, text) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        Object.entries(attrs).forEach(([k,v]) => node.setAttribute(k,v));
        if (text != null) node.textContent=text;
        return node;
    };
    const side = ['왼쪽','오른쪽'], colors = ['#17688e','#a54730'];
    const range = values => {
        if (!values.length) return '없음';
        const lo=Math.min(...values), hi=Math.max(...values);
        return lo===hi ? String(lo) : lo+'~'+hi;
    };
    try {
        const res=await fetch($('scenario-page').dataset.url);
        if (!res.ok) throw Error(res.status);
        const {cards,scenarios}=await res.json();
        for(const q of scenarios){
            q.mana=q.teams.map(team=>team.map(u=>cards[u.card].mana));
            q.purchaseCost=cards.arcane_infantry.mana;
        }
        function board(q) {
            const b=el('article'); b.className='board';
            b.append(el('small','#'+q.id+' · '+q.mode),el('h3',q.variant||q.title));
            const map=svg('svg',{viewBox:'0 0 360 230',role:'img','aria-label':'원본 배치도. 아래 표에서 같은 번호의 카드와 월드 좌표를 확인할 수 있습니다.'});
            const x=n=>20+n*20, z=n=>215-n*20;
            for(let i=0;i<=16;i+=2)map.append(svg('line',{x1:x(i),x2:x(i),y1:z(0),y2:z(10),class:'gridline'}));
            for(let j=0;j<=10;j+=2)map.append(svg('line',{x1:x(0),x2:x(16),y1:z(j),y2:z(j),class:'gridline'}));
            map.append(svg('text',{x:6,y:13},'z ↑'),svg('text',{x:331,y:225},'x →'));
            if(q.mode==='본체 돌파') [1,15].forEach((v,i)=>map.append(svg('rect',{x:x(v)-8,y:z(5)-8,width:16,height:16,fill:colors[i],stroke:'#fff'})));
            if(q.id===40)map.append(svg('text',{x:x(7),y:z(5)+21,'text-anchor':'middle'},'잔해'));
            const table=el('table');table.className='table table-sm';const head=table.createTHead().insertRow();
            ['번호','카드','마나','(x, z)','소환'].forEach(v=>head.append(el('th',v)));
            const tbody=table.createTBody();
            q.teams.forEach((units,i)=>{
                const h=el('th',side[i]+' · '+units.reduce((s,u)=>s+cards[u.card].mana,0)+'마나');h.colSpan=5;h.className='side'+i;tbody.insertRow().append(h);
                if(!units.length){const cell=tbody.insertRow().insertCell();cell.colSpan=5;cell.textContent='배치 없음';}
                units.forEach((u,k)=>{
                    const id=(i?'R':'L')+(k+1), c=cards[u.card], marker=svg('g',{});
                    marker.append(svg('title',{},id+' '+c.name+' · '+u.at+'초'),svg('circle',{cx:x(u.x),cy:z(u.z),r:12,fill:colors[i],stroke:'#fff','stroke-width':2,'stroke-dasharray':u.at?'3 2':'none'}),svg('text',{x:x(u.x),y:z(u.z)+4,'text-anchor':'middle',fill:'white'},id));
                    map.append(marker);
                    const row=tbody.insertRow();[id,c.name,c.mana,u.x+', '+u.z,u.at+'초'].forEach(v=>row.insertCell().textContent=v);
                });
            });
            b.append(map,el('small',q.mode==='본체 돌파'?'■ 본체　● 카드　점선은 지연 소환':'● 카드　점선은 지연 소환'),table);
            if(q.note)b.append(el('p',q.note));
            b.append(el('h4','경기 결과 · 10판'),el('p',Object.entries(q.wins).map(([k,n])=>({left:'왼쪽 승',right:'오른쪽 승',draw:'무승부',timeout:'시간 초과'}[k]+' '+n)).join(' · ')));
            if(q.runs) {
                b.append(el('h4','기수별 본체 공격'));
                for(const [i,units] of q.teams.entries())for(const [k,u] of units.entries()) {
                    if(u.card!=='storm_rider')continue;
                    const a=q.runs.map(r=>r.riders.find(v=>v.side===i&&v.slot===k));
                    const hits=a.filter(v=>v?.hits);
                    b.append(el('p',(i?'R':'L')+(k+1)+' · 타격 성공 '+hits.length+'/10판 · 첫 타격 '+(hits.length?range(hits.map(v=>v.first))+'초':'없음')+' · '+range(a.map(v=>v?.hits??0))+'회 · 피해 '+range(a.map(v=>v?.damage??0))));
                }
            }
            return b;
        }
        function show() {
            const q=scenarios.find(q=>q.id===Number($('match').value)), root=$('detail');
            root.replaceChildren();
            const group=q?(q.pair?scenarios.filter(s=>s.pair===q.pair):[q]):[];
            $('scenario-page').dispatchEvent(new CustomEvent('balance-selection',{detail:group}));
            if(!q)return;
            const h=el('h2',q.title), p=el('p',q.why), panels=el('div');panels.className='boards';
            group.forEach(s=>panels.append(board(s)));
            const more=el('details'), header=el('summary','편성·배치 기록'), body=el('div');more.className='card mb-2';header.className='card-header';body.className='card-body';h.className='h5';body.append(h,el('small','예상 우세 · '+q.expected),p,panels);more.append(header,body);root.append(more);
        }
        function filter(){
            const term=$('query').value.trim().toLowerCase(), group=$('group').value;
            const seen=new Set(),select=$('match'),old=select.value;select.replaceChildren();
            for(const q of scenarios){
                if(group!=='전체'&&q.group!==group)continue;
                if(![q.id,q.title,q.variant||'',...q.teams.flat().flatMap(u=>[u.card,cards[u.card].name])].join(' ').toLowerCase().includes(term))continue;
                if(q.pair&&seen.has(q.pair))continue;
                if(q.pair)seen.add(q.pair);
                select.add(new Option(q.pair?'#'+(176+2*(q.pair-1))+'–'+(177+2*(q.pair-1))+' '+q.title:'#'+q.id+' '+q.title,q.id));
            }
            if([...select.options].some(o=>o.value===old))select.value=old;else if(!old && group==='기존 대진'&&!term)select.value='9';
            $('status').textContent=select.length?'':'해당하는 시나리오가 없습니다.';
            show();
        }
        $('group').addEventListener('change',filter);$('query').addEventListener('input',filter);$('match').addEventListener('change',show);filter();
    } catch { $('status').textContent='시나리오를 불러오지 못했습니다. 로그인 상태를 확인하고 새로고침해 주세요.'; }
})();
