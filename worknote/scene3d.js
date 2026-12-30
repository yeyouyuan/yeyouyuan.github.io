/* Real Three.js rendering of the original WorkNote screenshot assets.
   Local vendored Three.js; no CDN, no external imagery, no perpetual animation loop. */
import * as THREE from './vendor/three.module.min.js';

const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const desktopImage=new URL('./assets/desktop-home.webp',import.meta.url).href;
const mobileImage=new URL('./assets/mobile-pixel-home.webp',import.meta.url).href;

function roundedShape(w,h,r){
 const x=-w*.5,y=-h*.5,s=new THREE.Shape();
 s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
 s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);
 s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
 return s;
}
function device(image,w,h,{bezel,corner,depth,bodyColor}){
 const group=new THREE.Group(), shellGeometry=new THREE.ExtrudeGeometry(roundedShape(w+2*bezel,h+2*bezel,corner),{depth,steps:1,bevelEnabled:true,bevelSize:.015,bevelThickness:.012,bevelSegments:2,curveSegments:8});
 const shellMaterial=new THREE.MeshStandardMaterial({color:bodyColor,roughness:.78,metalness:.12});
 const shell=new THREE.Mesh(shellGeometry,shellMaterial);shell.position.z=-depth*.5;group.add(shell);
 const screenGeometry=new THREE.PlaneGeometry(w,h),screenMaterial=new THREE.MeshBasicMaterial({map:image,toneMapped:false});
 const screen=new THREE.Mesh(screenGeometry,screenMaterial);screen.position.z=depth*.5+.019;group.add(screen);
 return group;
}
function shadowTexture(){
 const c=document.createElement('canvas');c.width=128;c.height=128;const p=c.getContext('2d');
 const gradient=p.createRadialGradient(64,64,0,64,64,64);gradient.addColorStop(0,'rgba(49,60,86,.25)');gradient.addColorStop(.6,'rgba(49,60,86,.10)');gradient.addColorStop(1,'rgba(49,60,86,0)');p.fillStyle=gradient;p.fillRect(0,0,128,128);
 return new THREE.CanvasTexture(c);
}
export async function createProductScene({stage,canvas,mode='both',onContextLost}){
  let renderer,scene,shadow,desktopTex,mobileTex,desktopGroup,phoneGroup,raf=0,frameTimer=0,disposed=false,visible=true,needsRender=true,last=0,lastRendered=0;
  let pointerX=0,pointerY=0,scrollLean=0,currentMode=mode,resizeObserver,intersectionObserver;
  let stageTop=0,stageLeft=0,stageWidth=1,stageHeight=1,scrollUntil=0,lastSize='',measureFrame=0;
  const camera=new THREE.OrthographicCamera(-3.8,3.8,2.25,-2.25,0.1,30);camera.position.set(0,0,9);camera.lookAt(0,0,0);
  const objects=[];
  const cleanups=[];
  function cleanup(){
    if(disposed)return;disposed=true;
    cancelAnimationFrame(raf);cancelAnimationFrame(measureFrame);clearTimeout(frameTimer);resizeObserver?.disconnect();intersectionObserver?.disconnect();
    cleanups.forEach(f=>f());
    scene?.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});
    desktopTex?.dispose();mobileTex?.dispose();shadow?.dispose();
    if(renderer)renderer.dispose();
  }
  try{
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power',depth:true,stencil:false,preserveDrawingBuffer:false});
    renderer.setClearColor(0,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
    // Keep pixel cost bounded; never resize the framebuffer in response to a wheel/touch event.
    scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(0xffffff,0xb4c2d8,1.8));
    const key=new THREE.DirectionalLight(0xffffff,1.15);key.position.set(4,6,8);scene.add(key);
    const fill=new THREE.DirectionalLight(0xcbd6f1,.7);fill.position.set(-5,0,8);scene.add(fill);
    const loader=new THREE.TextureLoader();
    // A bounded wait guarantees the DOM screenshot fallback remains accessible.
    let timer;
    const loads=Promise.all([loader.loadAsync(desktopImage),loader.loadAsync(mobileImage)]).then(items=>{if(disposed)items.forEach(t=>t.dispose());return items});
    const textures=await Promise.race([loads,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('screen textures timeout')),6000)})]).finally(()=>clearTimeout(timer));
    [desktopTex,mobileTex]=textures;
    for(const t of textures){t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());}
    desktopGroup=device(desktopTex,4.5,4.5*992/1586,{bezel:.075,corner:.12,depth:.12,bodyColor:0xe2e7f0});
    phoneGroup=device(mobileTex,1.22,1.22*1688/780,{bezel:.055,corner:.15,depth:.15,bodyColor:0x27334a});
    shadow=shadowTexture();
    for(const [g,w,h] of [[desktopGroup,4.83,3.1],[phoneGroup,1.53,2.98]]){
      const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w+.74,h+.69),new THREE.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false,toneMapped:false,opacity:.72}));
      mesh.position.set(.08,-.12,-.23);g.add(mesh);scene.add(g);objects.push(g);
    }
    const poses={
      both:[[-.83,.03,0,1,-.10,.005],[2.26,-.02,.14,1,.15,-.025]],
      mobile:[[-5.3,.0,-.2,.72,-.15,0],[0,0,.22,1.14,.045,0]],
      desktop:[[0,.03,.12,1.15,-.035,0],[5.2,-.06,-.2,.72,.16,.04]]
    };
    // Initialize from the chosen representation to avoid flashes/layout shifts.
    function applyExact(){for(const [index,g] of objects.entries()){const [x,y,z,s,ry,rz]=poses[currentMode][index];g.position.set(x,y,z);g.scale.setScalar(s);g.rotation.set(0,ry,rz)}}
    applyExact();
    function cancelWork(){
      cancelAnimationFrame(raf);raf=0;clearTimeout(frameTimer);frameTimer=0;
    }
    function isOnscreen(){const top=stageTop-window.scrollY;return top+stageHeight>0&&top<innerHeight;}
    function allowed(){return !disposed&&visible&&isOnscreen()&&!document.hidden;}
    function resize(){
      measureFrame=0;if(disposed)return;
      const r=stage.getBoundingClientRect();
      stageTop=r.top+window.scrollY;stageLeft=r.left;stageWidth=Math.max(1,r.width);stageHeight=Math.max(1,r.height);
      const w=stageWidth,h=stageHeight,ratio=w/h;
      const maxDpr=(navigator.hardwareConcurrency||8)<=4?1.1:1.35;
      const pixelRatio=Math.min(devicePixelRatio||1,maxDpr,Math.sqrt(500000/(w*h)));
      const sizeKey=[Math.round(w),Math.round(h),pixelRatio.toFixed(3)].join('/');
      if(sizeKey!==lastSize){
        lastSize=sizeKey;
        const halfHeight=Math.max(1.77,3.46/ratio);
        camera.left=-halfHeight*ratio;camera.right=halfHeight*ratio;camera.top=halfHeight;camera.bottom=-halfHeight;camera.updateProjectionMatrix();
        renderer.setPixelRatio(pixelRatio);renderer.setSize(w,h,false);
        canvas.dataset.pixelRatio=pixelRatio.toFixed(2);
      }
      visible=isOnscreen();if(!visible)cancelWork();else schedule(true);
    }
    function queueMeasure(){if(!measureFrame&&!disposed)measureFrame=requestAnimationFrame(resize)}
    function schedule(force=false){
      if(disposed)return;needsRender=needsRender||force;
      if(!allowed()||raf||frameTimer)return;
      // Coalesce input; at most ~30 FPS during explicit 3D manipulation and
      // ~24 FPS during page motion. No synchronous WebGL calls from scroll.
      const now=performance.now(), interval=now<scrollUntil?1000/24:1000/30;
      const delay=Math.max(0,interval-(now-lastRendered));
      if(delay>3)frameTimer=setTimeout(()=>{frameTimer=0;if(allowed())raf=requestAnimationFrame(draw)},delay);
      else raf=requestAnimationFrame(draw);
    }
    function draw(t){
      raf=0;if(!allowed())return;
      const interval=t<scrollUntil?1000/24:1000/30;
      if(t-lastRendered<interval-1){schedule();return}
      const dt=Math.min(100,Math.max(12,t-last||16));last=t;
      const easing=1-Math.exp(-dt/98);let moving=false;
      for(const [i,g] of objects.entries()){
        const [x,y,z,s,ry,rz]=poses[currentMode][i];const tiltFactor=currentMode==='both'?1:.7;
        const tx=x+pointerX*.045*tiltFactor,ty=y-scrollLean*.025;
        const rx=pointerY*.04+scrollLean*.045;
        const trY=ry+pointerX*.085*tiltFactor;
        const values=[[g.position,'x',tx],[g.position,'y',ty],[g.position,'z',z],[g.scale,'x',s],[g.scale,'y',s],[g.scale,'z',s],[g.rotation,'x',rx],[g.rotation,'y',trY],[g.rotation,'z',rz]];
        for(const [obj,key,target] of values){const delta=target-obj[key];if(Math.abs(delta)>.0005){obj[key]+=delta*easing;moving=true}else obj[key]=target}
      }
      if(needsRender||moving){renderer.render(scene,camera);lastRendered=t;needsRender=false;canvas.dataset.frames=String((Number(canvas.dataset.frames)||0)+1);}
      if(moving)schedule();
    }
    const pointer=e=>{
      if(e.pointerType==='touch')return;
      const top=stageTop-window.scrollY;
      pointerX=clamp((e.clientX-stageLeft-stageWidth/2)/(stageWidth/2),-1,1);
      pointerY=clamp((e.clientY-top-stageHeight/2)/(stageHeight/2),-1,1);schedule();
    };
    const leave=()=>{pointerX=pointerY=0;schedule()};
    const scroll=()=>{
      // Cached stage bounds, passive input, and an early off-screen exit.
      // Browser inertia remains completely independent of the scene.
      const top=stageTop-window.scrollY;
      if(top+stageHeight<=0||top>=innerHeight){visible=false;cancelWork();return}
      visible=true;scrollUntil=performance.now()+160;
      scrollLean=clamp((innerHeight*.5-(top+stageHeight*.5))/(innerHeight*.5),-.8,.8);
      schedule();
    };
    const visibility=()=>{if(document.hidden)cancelWork();else{queueMeasure();schedule(true)}};
    const contextLost=e=>{e.preventDefault();if(!disposed)onContextLost?.()};
    function listen(el,name,cb,opt){el.addEventListener(name,cb,opt);cleanups.push(()=>el.removeEventListener(name,cb,opt))}
    listen(stage,'pointermove',pointer,{passive:true});listen(stage,'pointerleave',leave,{passive:true});
    listen(window,'scroll',scroll,{passive:true});listen(window,'resize',queueMeasure,{passive:true});listen(document,'visibilitychange',visibility);listen(canvas,'webglcontextlost',contextLost);
    resizeObserver=new ResizeObserver(queueMeasure);resizeObserver.observe(stage);if(stage.closest('#home'))resizeObserver.observe(stage.closest('#home'));
    intersectionObserver=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting===true;if(visible)schedule(true);else cancelWork()},{threshold:.02});intersectionObserver.observe(stage);
    resize();if(allowed()){renderer.render(scene,camera);lastRendered=performance.now();canvas.dataset.frames='1';}else canvas.dataset.frames='0';
    return {setMode(name){if(poses[name]&&name!==currentMode){currentMode=name;schedule(true)}},refresh(){queueMeasure();schedule(true)},dispose:cleanup};
  }catch(error){cleanup();throw error}
}
