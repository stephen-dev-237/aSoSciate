const $=id=>document.getElementById(id)
const icons={
  brand:'M2 14h3l3-9 4 15 4-15 3 9h3M2 9v1M22 9v1',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  radio:'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14',
  tower:'M7 22l5-15 5 15M9 18h6M8 4q-4 4 0 8M16 4q4 4 0 8M5 1q-7 7 0 14M19 1q7 7 0 14M11 8h2',
  base:'M2 4q0 18 18 18M3 4l17 17M12 13l7-7M17 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17l-4 5h11',
  relay:'M4 12l8-9 8 9-8 9zM10 12h4M12 10v4',
  cell:'M4 20v-3M9 20v-8M14 20V8M19 20V3',
  power:'M14 2L4 14h7l-1 8 10-12h-7z',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  focus:'M8 3H3v5M16 3h5v5M3 16v5h5M16 21h5v-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 2 9',
  rotate:'M5 17C-5 12 5 7 12 7s17 5 7 10M14 14l5 3-2 5',
  chevron:'M6 15l6-6 6 6',
  wave:'M2 6q3-3 6 0t6 0 8 0M2 12q3-3 6 0t6 0 8 0M2 18q3-3 6 0t6 0 8 0',
  pause:'M8 5v14M16 5v14',play:'M7 4l12 8-12 8z'
}
function icon(key){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[key]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
const renderer=new THREE.WebGLRenderer({canvas:$('city'),antialias:true,powerPreference:'high-performance'})
const planCamera=new THREE.OrthographicCamera(-1,1,1,-1,1,16000)
const orbitCamera=new THREE.PerspectiveCamera(30,1,1,16000)
let camera=orbitCamera
const portrait=()=>innerHeight>innerWidth*1.18
const moving={x:-95,z:portrait()?-245:-125,angle:portrait()?Math.PI/2:0,tilt:portrait() ? .57 : .94,zoom:1}
const view={...moving}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const world=new THREE.Vector3()
let span,ratio,dirty=true,pixelRatio=Math.min(devicePixelRatio,1.5)
function resize(){
  ratio=innerWidth/innerHeight
  renderer.setPixelRatio(Math.min(pixelRatio,Math.sqrt(2400000/(innerWidth*innerHeight))))
  renderer.setSize(innerWidth,innerHeight,false)
  dirty=true
}
scene.background=new THREE.Color(0x091627)
window.addEventListener('resize',resize)
resize()
function mapWidth(tilt){
  if(portrait())return Math.max(1460,2640*ratio)
  return Math.max(2370,(1770-365*tilt)*ratio)
}
function frameCamera(){
  span=mapWidth(view.tilt)/view.zoom
  const pitch=view.tilt
  const bearing=view.angle
  const flat=pitch<.002
  camera=flat?planCamera:orbitCamera
  const fov=Math.min(49,(portrait()?19:24)+Math.max(0,view.zoom-1)*4)*Math.min(1,pitch*2.6)
  // A narrow field at the overview opens out into perspective at street level.
  const distance=flat?4800:Math.min(9500,span/(2*ratio*Math.tan(fov*Math.PI/360)))
  if(flat){
    camera.left=-span/2;camera.right=span/2
    camera.top=span/ratio/2;camera.bottom=-camera.top
  }else{
    camera.aspect=ratio
    camera.fov=2*Math.atan(span/(2*ratio*distance))*180/Math.PI
  }
  const r=distance*Math.sin(pitch)
  camera.position.set(view.x+r*Math.sin(bearing),Math.max(125,distance*Math.cos(pitch)+35),view.z+r*Math.cos(bearing))
  camera.up.set(-Math.sin(bearing),0,-Math.cos(bearing))
  camera.lookAt(view.x,35,view.z)
  
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  $('north').style.transform='rotate('+view.angle+'rad)'
  $('markers').classList.toggle('compact',innerWidth<820||view.zoom<.86)
}
function project(x,y,z){
  world.set(x,y,z).project(camera)
  if(world.z>1)return [-10000,-10000]
  return [(world.x+1)*innerWidth/2,(1-world.y)*innerHeight/2]
}
function mode(flat){
  moving.tilt=flat?0:portrait() ? .57 : .94
  $('flat').classList.toggle('active',flat)
  $('tilt').classList.toggle('active',!flat)
}
function groundPoint(x,y){
  const point=new THREE.Vector3(x/innerWidth*2-1,1-y/innerHeight*2,.5).unproject(camera)
  if(camera===planCamera)return point
  const ray=point.sub(camera.position)
  if(ray.y>=-.001)return null
  return ray.multiplyScalar((35-camera.position.y)/ray.y).add(camera.position)
}
function zoom(factor,x=innerWidth/2,y=innerHeight/2){
  const next=clamp(moving.zoom*factor,.85,10)
  const focus=groundPoint(x,y)
  if(focus){
    moving.x=clamp(moving.x+(focus.x-view.x)*(1-moving.zoom/next),-1200,1200)
    moving.z=clamp(moving.z+(focus.z-view.z)*(1-moving.zoom/next),-1130,1130)
  }
  moving.zoom=next
}
function pan(dx,dy){
  const scale=span/innerWidth
  const a=moving.angle
  dy/=Math.cos(moving.tilt)
  moving.x=clamp(moving.x-(dx*Math.cos(a)+dy*Math.sin(a))*scale,-1200,1200)
  moving.z=clamp(moving.z-(dy*Math.cos(a)-dx*Math.sin(a))*scale,-1130,1130)
}
function orbit(dx,dy){
  moving.angle-=dx*.006
  if(!moving.tilt)mode(false)
  moving.tilt=clamp(moving.tilt+dy*.005,.08,1.39)
}
const pressed=new Set()
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='Escape'){closeInfo();$('settings').hidden=true}
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','w','a','s','d'].includes(e.key)){
    setRotation(false)
    pressed.add(e.key)
    e.preventDefault()
  }
})
window.addEventListener('keyup',e=>pressed.delete(e.key))
window.addEventListener('blur',()=>pressed.clear())
function keyboard(dt){
  const diff=(a,b)=>Number(pressed.has(a))-Number(pressed.has(b))
  if(!pressed.size)return
  pan(diff('a','d')*dt*450,diff('w','s')*dt*450)
  const dx=diff('ArrowLeft','ArrowRight'),dy=diff('ArrowUp','ArrowDown')
  if(dx||dy)orbit(dx*dt*210,dy*dt*145)
}
const canvas=$('city')
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-150,150)*.0018),e.clientX,e.clientY)}
canvas.ondblclick=e=>{
  const focus=groundPoint(e.clientX,e.clientY)
  if(!focus)return
  moving.x=clamp(focus.x,-1200,1200)
  moving.z=clamp(focus.z,-1130,1130)
  moving.zoom=Math.min(10,moving.zoom*2)
}
const pointers=new Map()
canvas.onpointerdown=e=>{
  setRotation(false)
  $('settings').hidden=true
  closeInfo()
  pointers.set(e.pointerId,e)
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  const old=pointers.get(e.pointerId)
  if(!old)return
  pointers.set(e.pointerId,e)
  const dx=e.clientX-old.clientX,dy=e.clientY-old.clientY
  if(pointers.size===2){
    const other=[...pointers.values()].find(p=>p!==e)
    const dist=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY)
    zoom(dist(e)/Math.max(1,dist(old)))
    const angle=p=>Math.atan2(p.clientY-other.clientY,p.clientX-other.clientX)
    moving.angle+=angle(e)-angle(old)
    if(Math.abs(dy)>Math.abs(dx))orbit(0,dy*.5)
  }else if(e.buttons===2||e.shiftKey){
    orbit(dx,dy)
  }else pan(dx,dy)
}
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
let rotating=false
function setRotation(enabled){
  if(enabled===rotating)return
  rotating=enabled
  const button=$('rotate')
  button.classList.toggle('active',enabled)
  button.setAttribute('aria-pressed',String(enabled))
  button.title=enabled?'Stop rotation':'Start automatic rotation'
  button.querySelector('i').innerHTML=icon(enabled?'pause':'rotate')
  if(enabled&&!moving.tilt)mode(false)
  if(!enabled)moving.angle=view.angle
}
$('rotate').onclick=()=>setRotation(!rotating)
$('flat').onclick=()=>{setRotation(false);mode(true)}
$('tilt').onclick=()=>mode(false)
$('north').onclick=()=>{
  setRotation(false)
  moving.angle=Math.round(moving.angle/(2*Math.PI))*Math.PI*2
}
$('home').onclick=()=>{Object.assign(moving,{x:-95,z:portrait()?-245:-125,zoom:1});$('north').click();if(portrait())moving.angle+=Math.PI/2;if(moving.tilt)mode(false)}
$('plus').onclick=()=>zoom(1.34)
$('minus').onclick=()=>zoom(1/1.34)
$('key').onclick=()=>$('legend').classList.toggle('fold')
if(innerWidth<=820)$('legend').classList.add('fold')
$('layers').onclick=()=>$('settings').hidden=!$('settings').hidden
$('settings').onchange=()=>{
  dirty=true
  showContours.value=Number($('contours').checked)
  $('links').style.display=$('routes').checked?'':'none'
}
const rings=new THREE.Group()
scene.add(rings)
const domeGeometry=new THREE.SphereGeometry(1,56,24,0,Math.PI*2,0,Math.PI/2)
const domeMaterial=shader({strength:{value:1},outage:{value:0}},`
  varying vec3 n,v;
  varying float altitude;
  void main(){
    vec4 pos=modelViewMatrix*vec4(position,1.);
    n=normalize(normalMatrix*normal);
    v=-pos.xyz;
    altitude=position.y;
    gl_Position=projectionMatrix*pos;
  }`,`
  uniform float strength,outage;
  varying vec3 n,v;
  varying float altitude;
  void main(){
    vec3 normal=normalize(n);
    float rim=pow(1.-max(0.,dot(normal,normalize(v))),2.8);
    float gleam=pow(max(0.,dot(normal,normalize(vec3(-.54,.64,.52)))),45.);
    float band=pow(max(0.,dot(normal,normalize(vec3(.28,.91,.26)))),28.);
    float edge=1.-smoothstep(.0,.065,altitude);
    vec3 color=mix(vec3(.035,.84,.38),vec3(.79,1.,.86),.68*rim+gleam+band);
    vec3 red=mix(vec3(1.,.015,.035),vec3(1.,.69,.62),clamp(.45*rim+gleam+band,0.,1.));
    color=mix(color,red,outage);
    float opacity=.094+.19*outage+rim*.65+gleam*.44+band*.25+edge*.21;
    gl_FragColor=vec4(color,strength*opacity);
  }`,{transparent:true,depthWrite:false})
const allSites=[...sites,...towers]
const steel=[], dishes=[], masts=[]
const axis=new THREE.Vector3(0,1,0)
function beam(start,end,r,list=steel){
  const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end)
  dummy.position.lerpVectors(a,b,.5)
  dummy.scale.set(r,a.distanceTo(b),r)
  dummy.quaternion.setFromUnitVectors(axis,b.sub(a).normalize())
  dummy.updateMatrix()
  list.push(dummy.matrix.clone())
}
for(const s of allSites){
  const {x,z,type}=s
  const cell=type==='tower'
  const y=cell?height(x,z):s.y+25
  s.top=y+(cell?103:31)
  if(cell){
    s.y=y
    s.frameStart=steel.length
    s.dishStart=dishes.length
    function leg(i,j){
      const angle=i*2*Math.PI/3
      return [x+(14-j*1.65)*Math.cos(angle),y+j*15,z+(14-j*1.65)*Math.sin(angle)]
    }
    for(let i=0;i<3;i++){
      beam(leg(i,0),leg(i,6),2.7)
      for(let j=0;j<6;j++){
        beam(leg(i,j),leg(i+1,j+1),1.6)
        beam(leg(i,j),leg(i+1,j),1.6)
      }
      const top=leg(i,5)
      box(dishes,top[0],y+85,top[2],4,22,5)
    }
    box(steel,x,y+1,z,27,4,22)
    box(dishes,x+8,s.equipmentLevel*3,z+4,8,6,7)
  }
  beam([x,y,z],[x,s.top,z],3,cell?dishes:masts)
  if(!type){
    const shell=new THREE.Mesh(domeGeometry,domeMaterial.clone())
    s.shell=shell
    shell.position.set(x,s.y-14,z)
    shell.scale.set(500,310,500)
    shell.renderOrder=3
    rings.add(shell)
    const ring=new THREE.Mesh(new THREE.RingGeometry(497,501,128),new THREE.MeshBasicMaterial({
      color:0x6bffa0,transparent:true,opacity:.56,depthTest:false,depthWrite:false,side:THREE.DoubleSide
    }))
    ring.rotation.x=-Math.PI/2
    ring.position.set(x,s.y-14,z)
    ring.renderOrder=4
    s.rim=ring
    rings.add(ring)
  }
  const el=document.createElement('div')
  s.el=el
  el.className='marker '+(type||'')
  el.innerHTML='<button aria-label="'+s.name+'"><span class="site">'+(s.id?'<b>'+s.id+'</b>':'')+'<span>'+s.name+'</span></span><span class="pin"><i>'+icon(type||'radio')+'</i></span></button>'
  el.onclick=()=>openInfo(s)
  $('markers').append(el)
}
const frames=instances(cube,new THREE.MeshBasicMaterial({color:0xe1895a}),steel)
const metal=new THREE.MeshBasicMaterial({color:0xd6e3ee})
const antennas=instances(cube,metal,dishes)
instances(cube,metal.clone(),masts)
let selected=null
function closeInfo(){
  selected=null
  $('info').hidden=true
  $('legend').hidden=false
  $('control').hidden=false
}
function openInfo(s){
  setRotation(false)
  $('settings').hidden=true
  selected=s
  $('legend').hidden=true
  $('control').hidden=true
  $('info').hidden=false
  renderPanel()
}
const edges=[[0,1],[1,5],[2,4],[4,5],[3,5],[0,5]].map(([a,b],i)=>{
  const via=i===2||i===3
  const color=via?'#c39aff':'#56ffda'
  const line=document.createElementNS('http://www.w3.org/2000/svg','g')
  line.innerHTML='<path stroke="#020d24" opacity=".55" stroke-width="5"/><path stroke="'+color+'" stroke-width="2" '+(via?'stroke-dasharray="7 6"':'')+'/><circle r="4" fill="#fff" stroke="'+color+'" stroke-width="2"/>'
  $('links').append(line)
  return {line,a,b}
})
let test=null
function testLink(s,btn){
  test={start:clock.value,site:s,path:({A:[0,1],B:[1,0],C:[2,4,5],D:[3,5]})[s.id]}
  s.testStatus='Sending test packet…'
  btn.textContent=s.testStatus
}
function layout(){
  frameCamera()
  rings.visible=$('zones').checked&&view.zoom<4
  const strength=Math.min(1,view.tilt*3)*clamp((4-view.zoom)/2,0,1)
  for(const s of sites){
    if(!s.shell)continue
    s.shell.material.uniforms.strength.value=strength
    s.shell.material.uniforms.outage.value=s.on?0:1
    s.rim.material.color.setHex(s.on?0x6bffa0:0xff233c)
    s.rim.material.opacity=s.on?.56:1
  }
  frames.visible=antennas.visible=$('towers').checked
  for(const s of allSites){
    s.xy=project(s.x,s.top,s.z)
    const [x,y]=s.xy
    s.el.classList.toggle('above',y<140)
    s.el.style.transform='translate('+x+'px,'+y+'px)'
    s.el.hidden=x<-100||x>innerWidth+100||y<-120||y>innerHeight+120||s.type==='tower'&&!$('towers').checked
    s.el.querySelector('.site').hidden=!$('names').checked
  }
  const riverLabel=$('riverName')
  const [left,top]=project(610,0,-55)
  riverLabel.hidden=!$('names').checked||innerWidth<820||view.zoom<.95
  riverLabel.style.transform='translate('+left+'px,'+top+'px) translate(-50%,-50%) rotate('+Math.atan2(Math.sin(view.angle)*Math.cos(view.tilt),Math.cos(view.angle))+'rad)'
  for(const {line,a,b} of edges){
    line.style.display=sites[a].xy[0]===-10000||sites[b].xy[0]===-10000?'none':''
    const path='M'+sites[a].xy+' L'+sites[b].xy
    line.children[0].setAttribute('d',path)
    line.children[1].setAttribute('d',path)
  }
}
function packets(){
  const time=clock.value
  if(test&&(time-test.start)>=2.6){
    test.site.testStatus=test.path.every(node=>sites[node].on!==false)?'Acknowledged ✓ · Test again':'No reply · Retry'
    if(selected===test.site)renderPanel()
    test=null
  }
  for(const {line,a,b} of edges){
    const dot=line.lastElementChild
    let phase=reduced?.5:Math.abs(((time*.32+a*.61)%2)-1)
    const lost=sites[a].lost||sites[b].lost||!sites[a].on||!sites[b].on
    line.style.opacity=lost?'.22':'1'
    dot.style.display=''
    if(lost||(!test&&a===0&&b===5&&!currentRoute?.includes(0))){dot.style.display='none';continue}
    if(!test&&currentRoute){
      const i=currentRoute.indexOf(a),j=currentRoute.indexOf(b)
      if(i<0||j<0||Math.abs(i-j)!==1){dot.style.display='none';continue}
      phase=clamp(routeProgress*(currentRoute.length-1)-Math.min(i,j),0,1)
      if(i>j)phase=1-phase
    }
    if(test){
      const offset=(time-test.start)/1.3
      const loc=(1-Math.abs(offset-1))*(test.path.length-1)
      const i=Math.floor(loc)
      const from=test.path[i],to=test.path[i+1]
      if(from===a&&to===b)phase=loc-i
      else if(from===b&&to===a)phase=1-loc+i
      else dot.style.display='none'
      if(offset>1&&test.site.testStatus==='Sending test packet…'){
        test.site.testStatus='Waiting for receipt…'
        if(selected===test.site)renderPanel()
      }
    }
    const [x,y]=sites[a].xy,[u,v]=sites[b].xy
    dot.setAttribute('cx',x+(u-x)*phase)
    dot.setAttribute('cy',y+(v-y)*phase)
  }
}

// A fixed set of ballistic particles is reused for each tower outage.
const sparks=[]
for(let i=0;i<68;i++){
  const a=random()*Math.PI*2,speed=random()*66+18
  sparks.push([Math.sin(a)*speed,random()*92,Math.cos(a)*speed,random()*.48])
}
const sparkGeometry=new THREE.BufferGeometry()
const sparkPositions=new THREE.Float32BufferAttribute(new Float32Array(sparks.length*6),3)
sparkGeometry.setAttribute('position',sparkPositions)
const burst=new THREE.LineSegments(sparkGeometry,new THREE.LineBasicMaterial({color:0xffc35e,transparent:true,blending:THREE.AdditiveBlending}))
burst.frustumCulled=false
burst.visible=false
scene.add(burst)
function spark(t,age){
  burst.visible=true
  sparks.forEach(([vx,vy,vz,delay],i)=>{
    const u=Math.max(0,age-delay)
    for(let j=0;j<2;j++){
      const dt=Math.max(0,u-.113*j)
      sparkPositions.setXYZ(i*2+j,t.x+vx*dt,Math.max(waterHeight.value,t.top-14+vy*dt-114*dt*dt),t.z+vz*dt)
    }
  })
  sparkPositions.needsUpdate=true
  burst.material.opacity=clamp((1.42-age)*3,0,1)
}
let elapsed=0,running=false
const duration=23/1.2
function floodButton(){
  const label=running?'Pause flood':elapsed>=duration?'Replay flood':elapsed?'Resume flood':'Simulate Flood'
  $('flood').innerHTML='<i>'+icon(running?'pause':elapsed?'play':'wave')+'</i>'+label
}
function disaster(){
  waterHeight.value=elapsed*1.8
  const metres=(waterHeight.value/3).toFixed(1)+' m'
  if($('depth').textContent!==metres)$('depth').textContent=metres
  $('progress').style.width=(elapsed/duration*100)+'%'
  const blackout=elapsed>=9.5/1.2
  const flicker=elapsed>=8/1.2&&!blackout&&!reduced
  grid.value=blackout?0:flicker?(.55+.42*Math.sin(elapsed*15)):1
  burst.visible=false
  for(const s of towers){
    const age=(waterHeight.value-s.equipmentLevel*3)/1.8
    const failed=age>=0
    if($('towers').checked&&!reduced&&age>=0&&age<1.42)spark(s,age)
    if(failed!==s.failed){
      s.failed=failed
      const tint=new THREE.Color(failed?0x05060a:0xffffff)
      for(let i=0;i<40;i++)frames.setColorAt(s.frameStart+i,tint)
      for(let i=0;i<5;i++)antennas.setColorAt(s.dishStart+i,tint)
      frames.instanceColor.needsUpdate=antennas.instanceColor.needsUpdate=true
      s.el.classList.toggle('failed',failed)
      s.el.querySelector('.site span').textContent=failed?'Offline':s.name
      if(selected===s)openInfo(s)
    }
  }
  const count=towers.filter(t=>t.failed).length
  const state=[count,blackout,flicker,!!elapsed].join()
  if(state===disaster.previous)return
  disaster.previous=state
  $('cell').classList.toggle('off',count>0)
  $('cell').querySelector('b').textContent=count===5?'Offline':count?(5-count)+'/5':'Online'
  $('grid').classList.toggle('off',blackout)
  $('grid').querySelector('b').textContent=blackout?'Offline':flicker?'Unstable':'Online'
  $('note').hidden=!elapsed
  $('note').textContent=blackout?'Blackout · LoRa backup power active':count?'Cell tower '+count+' flooded · Signal lost':'Adyar River rising · Low ground flooding'
}
$('flood').onclick=()=>{
  if(elapsed>=duration)elapsed=0
  running=!running
  floodButton()
}
$('reset').onclick=()=>{
  setRotation(false)
  running=false
  elapsed=0
  disaster()
  floodButton()
}
let last=0,lastScene=0,slow=0
function tick(now){
  requestAnimationFrame(tick)
  if(document.hidden){last=now;return}
  const dt=Math.min(.25,(now-last)/1000)
  last=now
  clock.value+=dt
  tickRadio(dt)
  if(rotating)moving.angle+=dt*Math.PI/14
  keyboard(dt)
  let movingCamera=false
  for(const key in view){
    const diff=moving[key]-view[key]
    if(diff===0)continue
    movingCamera=true
    view[key]=Math.abs(diff)<.0001||reduced?moving[key]:view[key]+diff*(1-Math.exp(-15*dt))
  }
  if(running){
    elapsed=Math.min(duration,elapsed+dt)
    disaster()
    if(elapsed===duration){running=false;floodButton()}
  }
  if(movingCamera||dirty)layout()
  packets()
  if(!dirty&&!movingCamera&&!running&&(reduced||now-lastScene<65))return
  if((movingCamera||running)&&dt>.042&&pixelRatio>.76){
    if(++slow>=10){pixelRatio=Math.max(.75,pixelRatio*.8);resize();slow=0}
  }
  renderer.render(scene,camera)
  lastScene=now
  dirty=false
  if(!$('loading').hidden)$('loading').hidden=true
}
$('reset').addEventListener('click',()=>dirty=true)
disaster()

