// One half-duplex channel. Only delivery and exhausted retries update station knowledge.
const communities=sites.slice(0,4)
const relay=sites[4], station=sites[5]
const airtime=.370688
const expiry=3*3600
const paths=[[5,0],[5,1],[5,4,2],[5,3]]
const requests=['Safe','Rescue','Medical','Supplies']
const iconsForDevice=['✓','⚑','✚','▣']
let currentRoute=null,routeProgress=0
let active=null,queue=[],polling=false,nextCheck=0,started=0
let logicalTime=0,tab='Sites',lastRender=-1
let serial=0,metrics,historyLog=[]
let dropNext=false,outageCase=false
const received=new Set()
const storageKey='associate-log-v2'
try{historyLog=JSON.parse(localStorage.getItem(storageKey)||'[]')}catch{}
const timestamp=seconds=>new Date(seconds*1000).toISOString().slice(11,19)
function log(text){
  historyLog.unshift({time:timestamp(logicalTime),text})
  historyLog.length=Math.min(historyLog.length,160)
  try{localStorage.setItem(storageKey,JSON.stringify(historyLog))}catch{}
}
function resetRadio(){
  outageCase=false
  dirty=true
  logicalTime=14*3600+600
  for(const [i,s] of sites.entries()){
    Object.assign(s,{on:true,lost:false,safe:i===1?null:logicalTime,last:logicalTime,testStatus:null,incident:null,
      display:i===1?'Check-in due':'Safety reported',pending:false,follow:false,downSince:null})
  }
  metrics={sent:0,delivered:0,seconds:null,delay:null}
  received.clear()
  nextCheck=clock.value+30
  queue=[]
  currentRoute=null
  active=null
  test=null
  polling=false
  dropNext=false
  tab='Sites'
  log('New simulation · A, C and D reported safe')
  refresh()
}
function welfare(s){
  if(s.safe===null)return 'No human reply'
  if(logicalTime-s.safe>=expiry)return 'Report expired'
  return 'Reported safe'
}
function link(s){
  if(s===sites[2]&&relay.lost)return 'Relay unavailable'
  return s.lost?'Unreachable':'Reachable'
}
function action(s){
  if(s.incident)return s.incident.kind+' · '+s.incident.stage
  if(link(s)!=='Reachable')return 'Check radio path'
  if(welfare(s)!=='Reported safe')return s.follow?'Follow-up started':'Welfare follow-up due'
  return 'Recheck '+timestamp(s.safe+expiry)
}
function heard(s){
  s.lost=false
  s.last=logicalTime
}
function refresh(){
  const online=communities.filter(s=>link(s)==='Reachable').length
  $('connected').textContent=online+'/4'
  const count=communities.filter(s=>s.incident||welfare(s)!=='Reported safe'||link(s)!=='Reachable').length
  $('badge').textContent=count||''
  for(const s of communities){
    s.el.classList.toggle('poweredOff',!s.on)
    s.el.classList.toggle('sos',!!s.incident)
    s.el.classList.toggle('due',welfare(s)!=='Reported safe')
    s.el.classList.toggle('lost',link(s)!=='Reachable')
  }
  relay.el.classList.toggle('lost',relay.lost)
  const d=communities[3]
  $('outage').hidden=!outageCase
  if(outageCase){
    $('outageText').textContent=d.on?(d.lost?'D powered on · Checking link…':'D back online · Reply received'):
      d.lost?'D offline · Radio timeout':'D powered off · Checking link…'
    $('restore').textContent=d.on?'Dismiss':'Restore D'
  }
  if(selected)renderPanel()
}
function rollCall(){
  if(polling)return
  started=clock.value
  polling=true
  for(const node of [0,1,4,2,3]){
    queue.push({kind:'poll',node,route:node===4?[5,4]:paths[node],attempt:0})
  }
  log('Sequential roll call started')
  refresh()
}
function endRound(){
  if(!polling||queue.some(m=>m.kind==='poll'))return
  polling=false
  metrics.seconds=clock.value-started
  nextCheck=clock.value+30
  log('Roll call completed in '+metrics.seconds.toFixed(1)+' s')
}
function transmit(s,kind){
  if(!s.on||s.pending)return
  const node=sites.indexOf(s)
  const id=++serial
  const emergency=requests.slice(1).includes(kind)
  if(emergency)metrics.sent++
  s.pending=true
  s.display='Sending '+kind.toLowerCase()+'…'
  queue.unshift({id,node,kind,emergency,attempt:0,route:[...paths[node]].reverse()})
  refresh()
}
function deliver(m,s){
  if(m.kind==='poll')return
  if(received.has(m.id)){
    log(s.id+' · Duplicate #'+m.id+' suppressed')
    return
  }
  received.add(m.id)
  heard(s)
  if(m.emergency){
    metrics.delivered++
    s.incident={id:m.id,kind:m.kind,stage:'Received',time:logicalTime}
  }else if(m.kind==='Safe'){
    s.safe=logicalTime
    s.follow=false
  }else if(m.kind==='Cancel'){
    s.incident=null
  }
  log(s.id+' · '+m.kind+' #'+m.id+' received')
}
function complete(m,success){
  const s=sites[m.node]
  if(success){
    heard(s)
    if(m.node===2)heard(relay)
    if(m.kind==='poll'){
      if(s.id&&welfare(s)!=='Reported safe'&&!s.incident)s.display='Check-in due'
      log((s.id||'Relay')+' · Automatic radio reply')
    }else{
      s.pending=false
      s.display=m.emergency?m.kind+' · '+(s.incident?.stage||'Closed'):m.kind==='Safe'?'Safety report received':'Withdrawal received'
    }
  }else if(m.attempt<2){
    m.attempt++
    m.ready=clock.value+.22+m.attempt*.17+Math.random()*.3
    queue.unshift(m)
    log((s.id||'Relay')+' · Retry '+m.attempt+'/2')
  }else if(m.kind==='poll'){
    s.lost=true
    if(s.downSince!==null)metrics.delay=clock.value-s.downSince
    log((s.id||'Relay')+' · Radio timeout')
  }else{
    s.pending=false
    s.display='Receipt missing · Retry manually'
    log(s.id+' · No receipt for #'+m.id)
  }
  active=null
  currentRoute=null
  nextSlot=clock.value+.14
  endRound()
  refresh()
}
let nextSlot=0
function tickRadio(dt){
  logicalTime+=dt
  if(!polling&&clock.value>=nextCheck)rollCall()
  if(!active&&queue.length&&clock.value>=nextSlot&&clock.value>=(queue[0].ready||0)){
    const m=queue.shift()
    if(m.kind==='poll'&&m.node===2&&relay.lost){
      log('C · Check deferred until relay recovers')
      endRound()
      refresh()
      return
    }
    active=m
    m.start=clock.value
    m.arrived=false
    m.ok=true
    m.returnLost=false
    currentRoute=m.route
    refresh()
  }
  if(active){
    const m=active,s=sites[m.node]
    const duration=airtime*(m.route.length-1)
    const elapsed=clock.value-m.start
    m.ok=m.ok&&m.route.every(i=>sites[i].on)
    if(elapsed>=duration&&!m.arrived){
      m.arrived=true
      if(m.ok){
        deliver(m,s)
        if(dropNext&&m.kind!=='poll'){
          dropNext=false
          m.returnLost=true
          log('Receipt lost for #'+m.id)
        }
      }
      currentRoute=m.ok&&!m.returnLost?[...m.route].reverse():[]
    }
    routeProgress=clamp((elapsed-(m.arrived?duration+.12:0))/duration,0,1)
    if(elapsed>=duration*2+.12)complete(m,m.ok&&!m.returnLost)
  }
  if(lastRender!==Math.floor(logicalTime)){
    lastRender=Math.floor(logicalTime)
    const expiring=communities.some(s=>s.safe!==null&&logicalTime-s.safe>=expiry&&logicalTime-s.safe<expiry+1)
    if(expiring)refresh()
    const timer=$('simTime')
    if(timer)timer.textContent=timestamp(logicalTime)
  }
}
// Keep the real device state distinct from the station's last confirmed contact.
function runOutageCase(){
  const unit=communities[3]
  outageCase=true
  $('zones').checked=true
  $('home').click()
  mode(false)
  closeInfo()
  toggle(unit)
}
$('restore').onclick=()=>{
  const unit=communities[3]
  if(!unit.on)toggle(unit)
  else {outageCase=false;refresh()}
}
function toggle(s){
  s.on=!s.on
  s.downSince=s.on?null:clock.value
  dirty=true
  if(s.id){
    // A fresh probe also handles power changes during another unit's scheduled poll.
    const node=sites.indexOf(s)
    queue=queue.filter(m=>m.kind!=='poll'||m.node!==node)
    const probe={kind:'poll',node,route:paths[node],attempt:0}
    const firstPoll=queue.findIndex(m=>m.kind==='poll')
    queue.splice(firstPoll<0?queue.length:firstPoll,0,probe)
    if(!s.on&&test?.path.includes(node)){
      test.site.testStatus='No reply · Retry'
      test=null
    }
  }
  refresh()
}
function operator(s){
  const request=s.incident
  if(!request)return
  const next={'Received':'Acknowledged','Acknowledged':'Assigned','Assigned':'Resolved'}[request.stage]
  request.stage=next
  const reachable=paths[sites.indexOf(s)].every(i=>sites[i].on)
  if(reachable)s.display=request.kind+' · '+next
  log(s.id+' · '+request.kind+' #'+request.id+' '+next+(reachable?'':' · Return path unavailable'))
  if(next==='Resolved')s.incident=null
  refresh()
}
function compare(){
  // Identical incidents in both runs. Four radios and two of the staffed sites fall silent.
  let seconds=0,delivered=0,unreachable=0,missing=0
  for(let i=0;i<24;i++){
    const powered=i%6!==5
    const emergency=i%8===0
    const safe=i%8!==3
    if(emergency&&powered)delivered++
    const hop=i%4===2?2:1
    for(let attempt=0;attempt<3;attempt++){
      seconds+=2*airtime*hop+.12+.14
      if(powered)break
      if(attempt<2)seconds+=.4+attempt*.2
    }
    if(!powered)unreachable++
    else if(!safe&&!emergency)missing++
  }
  return '<h3>24-site simulation</h3><p>Same scenario in both runs. Three incoming emergencies, four powered-off units and two reachable sites without a human report.</p>'+
    '<table><tr><th>Detected</th><th>SOS only</th><th>Roll call</th></tr>'+
    '<tr><td>Requests</td><td>'+delivered+'</td><td>'+delivered+'</td></tr>'+
    '<tr><td>Radio outages</td><td>0</td><td>'+unreachable+'</td></tr>'+
    '<tr><td>Missing reports</td><td>0</td><td>'+missing+'</td></tr></table>'+
    '<p>Modelled round '+seconds.toFixed(1)+' s with six relay routes and two retries per timeout. An ideal direct round uses 48 × 370.688 ms = 17.8 s of airtime.</p>'+
    '<small>20 bytes · SF10 · 125 kHz · 4/5 · CRC · explicit header · 8-symbol preamble · LDRO off</small>'
}
function button(name,command,cls='',disabled=false){
  return '<button class="'+cls+'" data-command="'+command+'" '+(disabled?'disabled':'')+'>'+name+'</button>'
}
function siteRow(s,i){
  const status=link(s)
  const safe=welfare(s)
  const follow=status==='Reachable'&&safe!=='Reported safe'&&!s.follow
  const cmd=s.incident?button(({Received:'Acknowledge',Acknowledged:'Assign help',Assigned:'Resolve'})[s.incident.stage],'operator'+i,'important'):
    follow?button('Follow up','follow'+i):''
  return '<article>'+button(s.id+' · '+s.name,'unit'+i,'unitLink')+
    '<div class="split"><span class="'+(status==='Reachable'?'ok':'warn')+'">'+status+'</span><span>'+safe+'</span></div>'+
    '<div class="split"><small class="'+(s.incident?'warn':'')+'">'+action(s)+'</small>'+cmd+'</div></article>'
}
function controlRoom(){
  const live=active?sites[active.node]:null
  const tabs=['Sites','Log','24-site test'].map(t=>button(t,t,t===tab?'chosen':'')).join('')
  let body=''
  if(tab==='Sites'){
    const label=live?(live.id||'Relay')+' · '+active.kind+(active.attempt?' · Retry '+active.attempt:''):'Auto poll every 30 s'
    body='<div class="split"><small>'+label+'</small>'+button(polling?'Polling…':'Run roll call','poll','important',polling)+'</div>'+
      button(communities[3].on?'Simulate LoRa outage · D':'Restore LoRa · D','outageCase','scenario')+
      communities.map(siteRow).join('')+
      '<div class="split">'+button('Relay · '+(relay.on?'On':'Off'),'relay')+button('Advance 3 hours','expire')+'</div>'
  }else if(tab==='Log'){
    const valid=communities.filter(s=>welfare(s)==='Reported safe').length
    const fmt=value=>value===null?'—':value.toFixed(1)+' s'
    body='<p>Current SAFE reports '+valid+'/4 · Unique SOS delivered '+metrics.delivered+'/'+metrics.sent+
      '<br>Last round '+fmt(metrics.seconds)+' · Loss detection '+fmt(metrics.delay)+'</p>'+
      button(dropNext?'Receipt loss armed':'Drop next report receipt','loss')+
      historyLog.map(e=>'<div class="entry"><time>'+e.time+'</time> '+e.text+'</div>').join('')
  }else body=compare()
  return '<nav>'+tabs+'</nav><div class="roomBody">'+body+'</div>'
}
function device(s){
  const keys=requests.map((name,i)=>button('<b>'+iconsForDevice[i]+'</b>'+name,'send'+i,'pad'+i,!s.on||s.pending||!!(i&&s.incident))).join('')
  const to=s.id==='A'?'B':s.id==='B'?'A':'station'
  return '<div class="split"><small>Battery backup · '+(s.y/3).toFixed(1)+' m elevation</small>'+button(s.on?'Switch off':'Switch on','power',s.on?'ok':'warn')+'</div>'+
    '<div class="display">'+(s.on?s.display:'Powered off')+'</div><div class="pads">'+keys+'</div>'+
    (s.incident?'<div class="split"><b class="warn">'+s.incident.kind+' · '+s.incident.stage+'</b>'+button('Cancel request','cancel','',s.pending||!s.on)+'</div>':'')+
    '<p>Radio · '+link(s)+'<br>Welfare · '+welfare(s)+(s.safe===null?'':' at '+timestamp(s.safe))+
    '<br>Last contact · '+timestamp(s.last)+'<br>Estimated radius · 500 m'+(s.id==='A'?'<br>Simulated long link to station · 962 m':'')+'</p>'+
    '<div class="split">'+button(s.testStatus||'Test link to '+to,'test','',!s.on||test?.site===s)+button('Control room','room','important')+'</div>'
}
function renderPanel(){
  if(!selected)return
  const s=selected
  const panel=$('info')
  const title=s===station?'Control room':s.id?'Unit '+s.id+' · '+s.name:s.name
  let body
  if(s===station)body=controlRoom()
  else if(s.id)body=device(s)
  else if(s===relay)body='<p>C ↔ Relay ↔ Station<br>Station sees '+link(s).toLowerCase()+'</p><div class="split">'+button(s.on?'Switch off':'Switch on','power')+button('Run roll call','poll','important',polling)+'</div>'
  else body='<p>'+(s.failed?'Flooded · Offline':'Cellular online')+'<br>Ground '+(s.y/3).toFixed(1)+' m · Equipment '+s.equipmentLevel+' m</p>'
  const scroll=panel.scrollTop
  const focused=document.activeElement?.dataset.command
  panel.innerHTML='<div class="split panelTitle"><strong>'+title+'</strong><time id="simTime">'+timestamp(logicalTime)+'</time><button data-command="close" aria-label="Close">×</button></div>'+body
  panel.scrollTop=scroll
  if(focused)panel.querySelector('[data-command="'+focused+'"]')?.focus({preventScroll:true})
}
$('control').onclick=()=>{tab='Sites';openInfo(station)}
$('info').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  const cmd=btn.dataset.command
  const s=selected,i=Number(cmd.slice(-1))
  if(cmd==='close')closeInfo()
  else if(cmd==='room')$('control').click()
  else if(cmd==='poll')rollCall()
  else if(cmd==='outageCase')runOutageCase()
  else if(cmd==='power')toggle(s)
  else if(cmd==='relay')toggle(relay)
  else if(cmd==='cancel')transmit(s,'Cancel')
  else if(cmd==='loss'){dropNext=!dropNext;refresh()}
  else if(cmd==='test')testLink(s,btn)
  else if(cmd==='expire'){
    logicalTime+=expiry
    log('Advanced three hours · New human reports due')
    for(const u of communities)if(!u.incident)u.display='Check-in due'
    refresh()
  }
  else if(cmd.startsWith('unit'))openInfo(communities[i])
  else if(cmd.startsWith('send'))transmit(s,requests[i])
  else if(cmd.startsWith('operator'))operator(communities[i])
  else if(cmd.startsWith('follow')){
    communities[i].follow=true
    log(communities[i].id+' · Local welfare follow-up started')
    refresh()
  }else{tab=cmd;renderPanel();$('info').scrollTop=0}
}
$('reset').addEventListener('click',resetRadio)
resetRadio()

requestAnimationFrame(tick)
