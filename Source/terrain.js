// Map coordinates are metres east and south of the local origin.
const sites = [
  {name:'Kotturpuram',x:-875,z:-615,via:'B · Varadapuram',id:'A'},
  {name:'Varadapuram',x:-422,z:-430,via:'A and receiving station',id:'B'},
  {name:'R. A. Puram',x:633,z:-652,via:'Relay to station',id:'C'},
  {name:'Gandhi Nagar',x:288,z:260,via:'Receiving station',id:'D'},
  {name:'Relay',x:159,z:-518,type:'relay',via:'C and receiving station'},
  {name:'Station',x:-72,z:-85,type:'base',via:'B, D and relay'}
]
const towers = [[-675,30],[765,315],[-356,-837],[-1010,-220],[972,-517]].map(([x,z],i)=>({x,z,name:'Cell '+(i+1),type:'tower',equipmentLevel:2.2+i*.78}))
const worldSize=4400
const clamp=(n,min,max)=>Math.min(max,Math.max(n,min))
const scene=new THREE.Scene()
const grid={value:1}, waterHeight={value:0}, clock={value:0}, showContours={value:0}
let seed=9321
function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
}
function paint(size){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.translate(size/2,size/2)
  ctx.scale(size/worldSize,size/worldSize)
  return ctx
}
function drawPolygon(ctx,rings){
  ctx.beginPath()
  for(const ring of rings){
    ctx.moveTo(...ring[0])
    for(let j=1;j<ring.length;j++)ctx.lineTo(...ring[j])
    ctx.closePath()
  }
  ctx.fill('evenodd')
}
function sample(ctx){
  const n=ctx.canvas.width
  const pixels=ctx.getImageData(0,0,n,n).data
  return (x,z)=>pixels[4*(Math.floor(n*(z/worldSize+.5))*n+Math.floor(n*(x/worldSize+.5)))+3]||0
}
const mask=paint(1100)
for(const shape of cityData.water)drawPolygon(mask,shape)
const river=sample(mask)
const bank=paint(1100)
bank.filter='blur(14px)'
bank.drawImage(mask.canvas,-2200,-2200,4400,4400)
const shore=sample(bank)
function elevation(x,z){
  // The relief is exaggerated for the demonstration. Sites sit on raised ground.
  let h=7.2+2.3*Math.sin(x/135+z/155)+1.4*Math.cos(z/77)+Math.sin(x/63-z/84)
  for(const s of sites){
    const d=(x-s.x)**2+(z-s.z)**2
    if(d<240000)h+=12*Math.exp(-d/55400)
  }
  for(const t of towers){
    const d=(x-t.x)**2+(z-t.z)**2
    if(d<100000)h=Math.min(h,1.6+d/3500)
  }
  const bankHeight=river(x,z)>115?-3:Math.max(.35,h*(1-shore(x,z)/175))
  for(const s of sites){
    const d=(x-s.x)**2+(z-s.z)**2
    if(d<22500)return Math.max(bankHeight,15-d/1200)
  }
  return bankHeight
}
function height(x,z){return elevation(x,z)*3}
function mesh(geometry,material){
  const m=new THREE.Mesh(geometry,material)
  scene.add(m)
  return m
}
function shader(uniforms,vertexShader,fragmentShader,extra={}){
  return new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,...extra})
}
function texture(ctx){
  const t=new THREE.CanvasTexture(ctx.canvas)
  t.anisotropy=4
  return t
}
const ground=paint(3072), glow=paint(2048)
ground.fillStyle='#172739'
ground.fillRect(-2200,-2200,4400,4400)
ground.fillStyle='#102a2d'
for(const shape of cityData.green){
  drawPolygon(ground,shape)
  drawPolygon(mask,shape)
}
const park=sample(mask)
const bridges=[], lamps=[]
function road(ctx,points,color,width){
  ctx.beginPath()
  ctx.lineJoin=ctx.lineCap='round'
  ctx.strokeStyle=color
  ctx.lineWidth=width
  for(const point of points)ctx.lineTo(...point)
  ctx.stroke()
}
function halo(ctx,x,z,r,color){
  const gradient=ctx.createRadialGradient(x,z,0,x,z,r)
  gradient.addColorStop(0,color)
  gradient.addColorStop(1,'transparent')
  ctx.fillStyle=gradient
  ctx.fillRect(x-r,z-r,r*2,r*2)
}
for(const [kind,structure,path] of cityData.roads){
  const w=({primary:18,secondary:15,tertiary:11})[kind]||7
  road(ground,path,'#566174',w+3)
  road(ground,path,'#3c4554',w)
  road(mask,path,'black',w+2)
  if(structure==='bridge')bridges.push([path,w])
  if(w>7){
    ground.setLineDash([6,6])
    road(ground,path,'#9b9e9e',1.3)
    ground.setLineDash([])
    road(glow,path,'#905031',w*.58)
    road(glow,path,'#ffbd65',2.6)
  }
  let offset=random()*30
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z
    const len=Math.hypot(dx,dz)
    for(;offset<len;offset+=w>7?32:54){
      const a=x+(dx*offset-dz*w*.4)/len,b=z+(dz*offset+dx*w*.4)/len
      if(Math.abs(a)>2100||Math.abs(b)>2100)continue
      halo(glow,a,b,w+9,w>7?'#ff9738cc':'#f196497d')
      glow.fillStyle='#ffd085'
      glow.fillRect(a-2,b-2,4,4)
      if(Math.abs(a)<1600&&Math.abs(b)<1500)lamps.push([a,b,structure==='bridge'])
    }
    offset-=len
  }
}
const occupied=sample(mask)
const land=new THREE.PlaneGeometry(worldSize,worldSize,234,234)
land.rotateX(-Math.PI/2)
const pos=land.attributes.position
for(let i=0;i<pos.count;i++)pos.setY(i,height(pos.getX(i),pos.getZ(i)))
land.computeVertexNormals()
mesh(land,shader({map:{value:texture(ground)},lights:{value:texture(glow)},grid,showContours},`
  varying vec2 vUv; varying float h,shade;
  void main(){
    vUv=uv; h=position.y/3.;
    shade=.8+.36*dot(normal,normalize(vec3(-1.,.6,-1.)));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,`
  uniform sampler2D map,lights; uniform float grid,showContours;
  varying vec2 vUv; varying float h,shade;
  void main(){
    vec3 col=texture2D(map,vUv).rgb*shade*(.65+.35*grid);
    col+=texture2D(lights,vUv).rgb*grid;
    if(showContours>.5){
      col+=vec3(.05,.28,.18)*smoothstep(0.,19.,h);
      col+=vec3(.36)*smoothstep(.44,.5,abs(fract(h/2.)-.5));
    }
    gl_FragColor=vec4(col,1.);
  }`))
const blocks=[],trees=[],equipment=[]
const dummy=new THREE.Object3D()
function box(list,x,y,z,w,h,d,angle=0){
  dummy.position.set(x,y,z)
  dummy.scale.set(w,h,d)
  dummy.rotation.set(0,angle,0)
  dummy.updateMatrix()
  list.push(dummy.matrix.clone())
}
function instances(geometry,material,matrices){
  const obj=new THREE.InstancedMesh(geometry,material,matrices.length)
  matrices.forEach((m,i)=>obj.setMatrixAt(i,m))
  scene.add(obj)
  return obj
}
const reserved=sites.concat(towers)
const streetAngle=(x,z)=>x<-230?(z<-470?-.34:-.1):z<-400?-.23:-.035
// Reserve adjacent parcels together so wide buildings never swallow their neighbours.
const usedLots=new Set()
function parcel(x,z){
  const choices=[[1,1],[1,2],[2,1],[2,2]]
  const pick=random()
  const plan=choices[pick<.48?0:pick<.68?1:pick<.88?2:3]
  for(const [nx,nz] of [plan,[1,1]]){
    const a=x+14*(nx-1),b=z+14*(nz-1)
    const lots=[]
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)lots.push((x+i*28)*10000+z+j*28)
    if(lots.some(key=>usedLots.has(key)))continue
    if(reserved.some(s=>Math.hypot(a-s.x,b-s.z)<32+13*Math.max(nx,nz)))continue
    let unit=15+random()*7
    if(nx*nz===1&&random()<.3)unit=11
    const w=unit*nx,d=unit*nz
    let free=true
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      if(occupied(a+i*w*.5,b+j*d*.5))free=false
    }
    if(!free)continue
    lots.forEach(key=>usedLots.add(key))
    return {a,b,w,d}
  }
}
for(let z=-2100;z<2100;z+=28){
  for(let x=-2100;x<2100;x+=28){
    if(usedLots.has(x*10000+z)||river(x,z))continue
    if(park(x,z)||shore(x,z)>62||random()<.14){
      if(Math.abs(x)<1700&&Math.abs(z)<1500)for(let i=0;i<2;i++){
        const tx=x+12*random(),tz=z+12*random(),r=4+random()*7
        box(trees,tx,height(tx,tz)+r*.65,tz,r,r*1.25,r)
      }
      continue
    }
    const lot=parcel(x,z)
    if(!lot)continue
    const {a,b,w,d}=lot
    const y=height(a,b),angle=streetAngle(a,b)
    const h=8+Math.floor(random()**2*8)*4+(w*d>550?12:0)+(random()<.045?48:0)
    ground.fillStyle='#03091989'
    ground.fillRect(a-w*.5+3,b-d*.5,w+h*.21,d+5)
    box(blocks,a,y+h/2-5,b,w,h+10,d,angle)
    if(w*d>500){
      box(equipment,a,y+h+.65,b,w+1,1.4,d+1,angle)
      box(blocks,a-3,y+h+3,b-2,w*.69,6,d*.66,angle)
    }
    else if(random()<.45)box(equipment,a+2,y+h+1.6,b,w*.48,3.4,d*.55,angle)
  }
}
for(const s of sites){
  s.y=height(s.x,s.z)
  box(blocks,s.x,s.y+6,s.z,44,32,35)
  box(equipment,s.x,s.y+24,s.z,15,5,14)
}
for(const [path,w] of bridges){
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[a,b]=path[i]
    box(equipment,(a+x)/2,18,(b+z)/2,Math.hypot(x-a,z-b)+1,4,w,-Math.atan2(b-z,a-x))
  }
}
const cube=new THREE.BoxGeometry()
instances(cube,shader({grid},`
  varying vec2 face; varying float roof,seed,sun;
  void main(){
    vec4 world=instanceMatrix*vec4(position,1.);
    seed=fract(dot(instanceMatrix[3].xz,vec2(.2351,.5417)));
    sun=dot(normal,vec3(.42,.72,-.23));
    roof=normal.y;
    face=uv*vec2(abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
    gl_Position=projectionMatrix*modelViewMatrix*world;
  }`,`
  uniform float grid;
  varying vec2 face; varying float roof,seed,sun;
  void main(){
    vec3 col=vec3(.161,.219,.301)*(.91+sun)*(.64+.67*seed);
    if(roof<.5){
      vec2 cell=face/vec2(4.8,4.3);
      float light=fract(52.982*fract(dot(floor(cell),vec2(.06711,.00583))+seed));
      vec2 dist=abs(fract(cell)-.5);
      float win=(1.-smoothstep(.19,.37,dist.x))*(1.-smoothstep(.12,.3,dist.y));
      vec3 tint=mix(vec3(1.,.66,.32),vec3(.53,.8,1.),step(.66,seed));
      col+=win*step(.69,light)*grid*tint*(.45+light*.68);
    }else{
      col+=.025*step(.81,fract(face.y*.33));
    }
    gl_FragColor=vec4(col*(.67+.33*grid),1.);
  }`),blocks)
instances(cube,new THREE.MeshLambertMaterial({color:0x45566d}),equipment)
instances(new THREE.IcosahedronGeometry(1,0),new THREE.MeshLambertMaterial({color:0x1e504a,flatShading:true}),trees)
scene.add(new THREE.HemisphereLight(0xbadfff,0x132334,1.07))
const moon=new THREE.DirectionalLight(0xc1d9ff,1.7)
moon.position.set(-500,700,250)
scene.add(moon)
const lampGeometry=new THREE.BufferGeometry()
lampGeometry.setAttribute('position',new THREE.Float32BufferAttribute(lamps.flatMap(([x,z,bridge])=>[x,bridge?26:height(x,z)+6,z]),3))
scene.add(new THREE.Points(lampGeometry,shader({grid},`
  void main(){
    float depth=max(1.,-(modelViewMatrix*vec4(position,1.)).z);
    float scale=projectionMatrix[3][3]>.5?1.:depth;
    gl_PointSize=clamp(10200.*projectionMatrix[0][0]/scale,5.,29.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,`
  uniform float grid;
  void main(){
    float d=length(gl_PointCoord-.5);
    gl_FragColor=vec4(vec3(1.,.59,.22)+.45*step(d,.09),grid*(1.-smoothstep(.0,.5,d))*(.19+.59*step(d,.115)));
  }`,{transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})))
const water=new THREE.PlaneGeometry(4600,4600)
water.rotateX(-Math.PI/2)
mesh(water,shader({waterHeight,clock,grid},`
  uniform float waterHeight;
  varying vec2 p;
  void main(){
    p=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,waterHeight,position.z,1.);
  }`,`
  varying vec2 p;
  uniform float clock,grid,waterHeight;
  float hash(vec2 a){vec3 q=fract(a.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);}
  float noise(vec2 v){
    vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  void main(){
    float wave=noise(p*vec2(.042,.22)+vec2(clock*.42,clock*.67));
    float broad=noise(p*.006+clock*.032);
    float ripples=pow(wave,5.);
    vec3 col=mix(vec3(.014,.082,.177),vec3(.044,.32,.48),broad*.59+waterHeight*.009);
    col+=vec3(.08,.23,.31)*ripples;
    col+=grid*vec3(.92,.52,.2)*smoothstep(.66,.97,noise(p*vec2(.059,.007)+wave*.07))*wave*wave;
    gl_FragColor=vec4(col,1.);
  }`))

