
const STORAGE_KEY="qpc_match_maker_v1";

function emptyData(){
 return {players:[],fixed:[],history:[],round:0,current:[]};
}

let data;
try{
 data=JSON.parse(localStorage.getItem(STORAGE_KEY))||emptyData();
 if(!Array.isArray(data.players))data.players=[];
 if(!Array.isArray(data.fixed))data.fixed=[];
 if(!Array.isArray(data.history))data.history=[];
 if(!Array.isArray(data.current))data.current=[];
}catch(e){data=emptyData();}

let roundIndex=data.history.length-1;

function save(){
 localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
}

function uid(){
 return "p_"+Date.now()+"_"+Math.random().toString(36).slice(2,8);
}

function escapeHTML(v){
 return String(v).replace(/[&<>"']/g,c=>({
 "&":"&amp;","<":"&lt;",">":"&gt;",
 '"':"&quot;","'":"&#39;"
 })[c]);
}

function nameOf(id){
 return data.players.find(p=>p.id===id)?.name||"Removed Player";
}

function showPage(id){
 document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
 document.querySelectorAll(".nav").forEach(n=>n.classList.remove("active"));
 document.getElementById(id).classList.add("active");
 document.querySelector('[data-page="'+id+'"]').classList.add("active");
 document.getElementById("sidebar").classList.remove("open");
 render();
}

document.querySelectorAll(".nav").forEach(btn=>{
 btn.onclick=()=>showPage(btn.dataset.page);
});

document.getElementById("menuBtn").onclick=()=>{
 document.getElementById("sidebar").classList.toggle("open");
};

/* PLAYER MANAGEMENT */

document.getElementById("addPlayerForm").onsubmit=e=>{
 e.preventDefault();
 const input=document.getElementById("playerName");
 const name=input.value.trim();

 if(!name)return;

 if(data.players.some(p=>p.name.toLowerCase()===name.toLowerCase())){
  alert("Player already exists!");
  return;
 }

 data.players.push({id:uid(),name,games:0});
 input.value="";
 save();
 render();
};

function removePlayer(id){
 if(!confirm("Remove this player?"))return;
 data.players=data.players.filter(p=>p.id!==id);
 data.fixed=data.fixed.filter(f=>f.p1!==id&&f.p2!==id);
 save();
 render();
}

/* FAIR PLAY */

function gameCount(id){
 return data.players.find(p=>p.id===id)?.games||0;
}

function pairKey(a,b){
 return [a,b].sort().join("|");
}

function countPartners(a,b){
 let count=0;
 data.history.forEach(r=>{
  r.matches.forEach(m=>{
   [m.team1,m.team2].forEach(t=>{
    if(t.includes(a)&&t.includes(b))count++;
   });
  });
 });
 return count;
}

function countOpponents(a,b){
 let count=0;
 data.history.forEach(r=>{
  r.matches.forEach(m=>{
   if(
    (m.team1.includes(a)&&m.team2.includes(b))||
    (m.team2.includes(a)&&m.team1.includes(b))
   )count++;
  });
 });
 return count;
}

function fairSort(players){
 return [...players].sort((a,b)=>
  a.games-b.games||Math.random()-.5
 );
}

/* RANDOM PAIRING */

function bestRandomTeams(ids){
 const combinations=[
  [[ids[0],ids[1]],[ids[2],ids[3]]],
  [[ids[0],ids[2]],[ids[1],ids[3]]],
  [[ids[0],ids[3]],[ids[1],ids[2]]]
 ];

 let best=combinations[0],score=Infinity;

 combinations.forEach(teams=>{
  const value=
   countPartners(...teams[0])*100+
   countPartners(...teams[1])*100+
   (teams[0].reduce((s,a)=>s+teams[1].reduce((v,b)=>v+countOpponents(a,b),0),0))*10+
   Math.random();

  if(value<score){score=value;best=teams;}
 });

 return best;
}

function generateRandom(courts){
 let available=fairSort(data.players);
 let matches=[];

 for(let c=0;c<courts;c++){
  if(available.length<4)break;

  const ids=available.splice(0,4).map(p=>p.id);
  const teams=bestRandomTeams(ids);

  matches.push({court:c+1,team1:teams[0],team2:teams[1]});
 }

 return matches;
}

/* FIXED PAIRING */

function generateFixed(courts){
 const used=new Set();
 let teams=[];

 data.fixed.forEach(f=>{
  if(data.players.some(p=>p.id===f.p1)&&data.players.some(p=>p.id===f.p2)){
   teams.push([f.p1,f.p2]);
   used.add(f.p1);
   used.add(f.p2);
  }
 });

 let singles=fairSort(data.players.filter(p=>!used.has(p.id)))
  .map(p=>p.id);

 while(singles.length>=2){
  let best=1,score=Infinity;

  for(let i=1;i<singles.length;i++){
   const value=countPartners(singles[0],singles[i])*100+Math.random();
   if(value<score){score=value;best=i;}
  }

  teams.push([singles[0],singles[best]]);
  singles.splice(best,1);
  singles.shift();
 }

 teams.sort((a,b)=>
  ((gameCount(a[0])+gameCount(a[1]))/2)-
  ((gameCount(b[0])+gameCount(b[1]))/2)
 );

 let matches=[];

 for(let c=0;c<courts;c++){
  if(teams.length<2)break;

  const team1=teams.shift();
  let best=0,score=Infinity;

  teams.forEach((team,i)=>{
   const value=team.reduce((s,a)=>
    s+team1.reduce((v,b)=>v+countOpponents(a,b),0),0
   )+Math.random();

   if(value<score){score=value;best=i;}
  });

  const team2=teams.splice(best,1)[0];
  matches.push({court:c+1,team1,team2});
 }

 return matches;
}

/* GENERATE ROUND */

function generateRound(){
 if(data.players.length<4){
  alert("You need at least 4 players!");
  return;
 }

 if(roundIndex<data.history.length-1){
  alert("Return to the latest round first.");
  return;
 }

 const courts=Number(document.getElementById("courtCount").value);
 const mode=document.getElementById("pairingMode").value;

 const matches=mode==="fixed"
  ?generateFixed(courts)
  :generateRandom(courts);

 if(!matches.length){
  alert("Not enough players to create a match.");
  return;
 }

 const nextRound=data.round+1;

 matches.forEach(m=>{
  [...m.team1,...m.team2].forEach(id=>{
   const p=data.players.find(p=>p.id===id);
   if(p)p.games++;
  });
 });

 data.round=nextRound;

 data.history.push({
  round:nextRound,
  mode,
  matches
 });

 roundIndex=data.history.length-1;
 data.current=matches;

 save();
 render();
 showPage("current");
}

/* NEXT AND PREVIOUS */

function advanceRound(){
 if(roundIndex<data.history.length-1){
  roundIndex++;
  render();
 }else{
  generateRound();
 }
}

function previousRound(){
 if(roundIndex>0){
  roundIndex--;
  render();
 }else{
  alert("You are already at the first round.");
 }
}

document.getElementById("generateBtn").onclick=generateRound;
document.getElementById("nextBtn").onclick=advanceRound;
document.getElementById("previousBtn").onclick=previousRound;

/* FIXED PAIRING SETUP */

function renderFixedOptions(){
 const p1=document.getElementById("fixedP1");
 const p2=document.getElementById("fixedP2");
 const used=new Set(data.fixed.flatMap(f=>[f.p1,f.p2]));

 p1.innerHTML='<option value="">Select Player</option>';
 p2.innerHTML='<option value="">Select Player</option>';

 data.players.forEach(p=>{
  const a=document.createElement("option");
  a.value=p.id;a.textContent=p.name;
  const b=a.cloneNode(true);

  if(used.has(p.id)){a.disabled=true;b.disabled=true;}

  p1.appendChild(a);
  p2.appendChild(b);
 });
}

document.getElementById("addFixedBtn").onclick=()=>{
 const p1=document.getElementById("fixedP1").value;
 const p2=document.getElementById("fixedP2").value;

 if(!p1||!p2||p1===p2){
  alert("Select two different players.");
  return;
 }

 const used=new Set(data.fixed.flatMap(f=>[f.p1,f.p2]));

 if(used.has(p1)||used.has(p2)){
  alert("Player already has a fixed partner.");
  return;
 }

 data.fixed.push({p1,p2});
 save();
 render();
};

function removeFixed(i){
 data.fixed.splice(i,1);
 save();
 render();
}

/* MATCH DISPLAY */

function matchHTML(m){
 return `
 <div class="match">
  <div class="match-head">
   <b>Court ${m.court}</b>
   <span class="badge">Round ${m.round}</span>
  </div>
  <div class="team">
   ${escapeHTML(nameOf(m.team1[0]))}
   + ${escapeHTML(nameOf(m.team1[1]))}
  </div>
  <div class="vs">VS</div>
  <div class="team">
   ${escapeHTML(nameOf(m.team2[0]))}
   + ${escapeHTML(nameOf(m.team2[1]))}
  </div>
 </div>`;
}

/* RENDER */

function render(){
 document.getElementById("totalPlayers").textContent=data.players.length;
 document.getElementById("totalRounds").textContent=data.round;
 document.getElementById("totalMatches").textContent=
  data.history.reduce((s,r)=>s+r.matches.length,0);
 document.getElementById("totalFixed").textContent=data.fixed.length;

 const current=data.history[roundIndex]||null;
 const next=data.history[roundIndex+1]||null;

 document.getElementById("roundLabel").textContent=
  "ROUND "+(current?current.round:0);

 document.getElementById("playerTable").innerHTML=
 data.players.map(p=>`
 <tr>
  <td>${escapeHTML(p.name)}</td>
  <td>${p.games}</td>
  <td><button class="btn red" onclick="removePlayer('${p.id}')">Remove</button></td>
 </tr>
 `).join("")||'<tr><td colspan="3">No players yet.</td></tr>';

 renderFixedOptions();

 document.getElementById("fixedList").innerHTML=
 data.fixed.map((f,i)=>`
 <div class="fixed-item">
  <b>${escapeHTML(nameOf(f.p1))} + ${escapeHTML(nameOf(f.p2))}</b>
  <button class="btn red" onclick="removeFixed(${i})">Remove</button>
 </div>
 `).join("")||'<div class="empty">No fixed teams.</div>';

 const currentHTML=current
  ?current.matches.map(m=>matchHTML({...m,round:current.round})).join("")
  :'<div class="empty">No current matches.</div>';

 const nextHTML=next
  ?next.matches.map(m=>matchHTML({...m,round:next.round})).join("")
  :'<div class="empty">No next round preview yet.</div>';

 document.getElementById("currentMatches").innerHTML=currentHTML;
 document.getElementById("nextMatches").innerHTML=nextHTML;
 document.getElementById("dashboardCurrent").innerHTML=currentHTML;

 document.getElementById("historyList").innerHTML=
 [...data.history].reverse().map(r=>`
 <div class="card">
  <h3>Round ${r.round}</h3>
  <span class="badge">${r.mode==="fixed"?"Fixed Pairing":"Random Pairing"}</span>
  ${r.matches.map(m=>matchHTML({...m,round:r.round})).join("")}
 </div>
 `).join("")||'<div class="empty">No match history yet.</div>';

 document.getElementById("previousBtn").disabled=roundIndex<=0;

 document.getElementById("nextBtn").textContent=
  roundIndex<data.history.length-1
  ?"NEXT ROUND →":"GENERATE NEXT ROUND →";
}

/* RESET */

document.getElementById("resetBtn").onclick=()=>{
 if(!confirm("Reset match history and game counts?"))return;

 data.players.forEach(p=>p.games=0);
 data.history=[];
 data.current=[];
 data.round=0;
 roundIndex=-1;

 save();
 render();
 alert("Match history reset!");
};

/* BACKUP */

document.getElementById("backupBtn").onclick=()=>{
 const blob=new Blob([JSON.stringify(data,null,2)],{
  type:"application/json"
 });
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");
 a.href=url;
 a.download="QPC-Pickleball-Backup.json";
 a.click();
 URL.revokeObjectURL(url);
};

render();


