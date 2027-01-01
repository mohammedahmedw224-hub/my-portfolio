/* محرّك الحكاية: التمرير يحرّك المشاهد على لوحة واحدة ثابتة خلف النص */
{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const cl=(x,a=0,b=1)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
const cv=$('#cv'),cx=cv.getContext('2d',{alpha:false});
let W=1,H=1,wide=true,dirty=true;
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);return c};

/* ---------- حزم اللقطات: تُفك داخل الصفحة وتظهر أثناء تحميلها ---------- */
class Pack{
  constructor(n){this.n=n;this.blobs=[];this.bmp=new Map();this.wait=new Set();this.count=0;this.state=0}
  async load(){
    if(this.state)return;this.state=1;
    try{
      const r=await fetch(`/assets/s/${this.n}.bin`);if(!r.ok)throw 0;
      const rd=r.body.getReader();let buf=new Uint8Array(+r.headers.get('content-length')||1<<20),n=0,k=0,off=0,dir=null;
      for(;;){
        const {done,value}=await rd.read();if(done)break;
        if(n+value.length>buf.length){const b=new Uint8Array(Math.max(buf.length*2,n+value.length));b.set(buf.subarray(0,n));buf=b}
        for(let i=0;i<value.length;i++){const j=n+i;buf[j]=value[i]^(j*31+17^j>>8)&255}
        n+=value.length;
        if(!dir){if(n<4)continue;const v=new DataView(buf.buffer),c=v.getUint32(0,true);if(n<4+c*8)continue;
          dir=[];for(let i=0;i<c;i++)dir.push([v.getUint32(4+i*8,true),v.getUint32(8+i*8,true)]);this.count=c;off=4+c*8}
        while(k<dir.length&&off+dir[k][1]<=n){this.blobs[dir[k][0]]=new Blob([buf.slice(off,off+dir[k][1])],{type:'image/webp'});off+=dir[k][1];k++;dirty=true}
      }
      this.state=2;
    }catch{this.state=0;this.fail=(this.fail||0)+1}
  }
  /* يفك اللقطات القريبة فقط حتى لا تمتلئ ذاكرة الجوال */
  need(at,span){
    for(const [i,b] of this.bmp)if(Math.abs(i-at)>span+3){b.close?.();this.bmp.delete(i)}
    for(let d=0;d<=span&&this.wait.size<4;d++)for(const i of d?[at+d,at-d]:[at]){
      if(i<0||i>=this.count||!this.blobs[i]||this.bmp.has(i)||this.wait.has(i))continue;
      this.wait.add(i);createImageBitmap(this.blobs[i]).then(b=>{this.bmp.set(i,b);dirty=true}).catch(()=>{}).finally(()=>this.wait.delete(i))}
    /* أقرب لقطة محمّلة إن لم تصل المطلوبة بعد */
    if(this.count&&!this.blobs[at]){let best=-1;for(const i in this.blobs)if(best<0||Math.abs(i-at)<Math.abs(best-at))best=+i;
      if(best>=0&&!this.bmp.has(best)&&!this.wait.has(best)&&Math.abs(best-at)<=span+3){this.wait.add(best);createImageBitmap(this.blobs[best]).then(b=>{this.bmp.set(best,b);dirty=true}).finally(()=>this.wait.delete(best))}}
  }
  near(at){let b=null,d=1e9;for(const [i,x] of this.bmp)if(Math.abs(i-at)<d){d=Math.abs(i-at);b=x}return b}
  drop(){for(const b of this.bmp.values())b.close?.();this.bmp.clear()}
}
/* l: نسخة خفيفة جدًا تُحمَّل أولًا، m: نسخة الجوال والاتصال البطيء */
const net=navigator.connection,small=Math.min(innerWidth,innerHeight)<600||net?.saveData||/2g|3g/.test(net?.effectiveType||'');
const packs={};const pack=n=>packs[n]??=new Pack(small&&n!=='clay'&&n!=='build'?'m/'+n:n);
const pic=src=>{const i=new Image();i.onload=()=>{dirty=true;i.ok=true};i.src=src;return i};
let meImg=null,wallImg=null;

/* ---------- الرسم ---------- */
const fill=(c,a)=>{cx.globalAlpha=a;cx.fillStyle=c;cx.fillRect(0,0,W,H)};
const glow=(a,x,y,r,c='255,85,0',k=.34)=>{const g=cx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${c},${k})`);g.addColorStop(1,`rgba(${c},0)`);cx.globalAlpha=a;cx.fillStyle=g;cx.fillRect(0,0,W,H)};
/* يملأ الشاشة ويضع النقطة المهمة (fx,fy) من الصورة في (tx,ty) من الشاشة */
const cover=(im,fx,fy,tx,ty,z,a)=>{
  const ar=im.width/im.height,w=Math.max(tx*W/fx,(1-tx)*W/(1-fx),ty*H/fy*ar,(1-ty)*H/(1-fy)*ar)*z,h=w/ar;
  cx.globalAlpha=a;cx.drawImage(im,tx*W-fx*w,ty*H-fy*h,w,h)};
const soft_=[[18,32],[36,64],[72,128],[144,256]].map(([w,h])=>mk(w,h)),tiny2=soft_[3];
let soft=mk(1,1);
/* اللقطة الطولية على شاشة عريضة: امتداد ناعم من ألوانها نفسها على الجانبين */
const tall=(im,fy,z,a,blend)=>{
  if(!wide){const ar=im.width/im.height,w=Math.max(W,H*ar)*z,h=w/ar;cx.globalAlpha=a*blend;cx.drawImage(im,(W-w)/2,(H-h)*fy,w,h);return}
  const fw=Math.max(W*.42,H*.62)*z,fh=fw*im.height/im.width,x=W*.31-fw/2,y=cl(H/2-fh*fy,H-fh,0);
  if(blend===1){
    let q=im;for(const c of soft_){const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(q,0,0,c.width,c.height);q=c}
    cx.globalAlpha=a;cx.imageSmoothingQuality='high';
    for(let k=-1;k<3;k++){const px=x+k*fw;if(px>W||px+fw<0)continue;cx.save();cx.translate(px+(k%2?fw:0),y);cx.scale(k%2?-1:1,1);cx.drawImage(tiny2,1,1,142,254,-.7,0,fw+1.4,fh);cx.restore()}
  }
  const sw=Math.round(fw),sh=Math.round(H);if(soft.width!==sw||soft.height!==sh)soft=mk(sw,sh);
  const sc=soft.getContext('2d');sc.globalCompositeOperation='copy';sc.drawImage(im,0,y,fw,fh);
  sc.globalCompositeOperation='destination-in';const g=sc.createLinearGradient(0,0,fw,0);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.16,'#000');g.addColorStop(.8,'#000');g.addColorStop(1,'rgba(0,0,0,0)');sc.fillStyle=g;sc.fillRect(0,0,sw,sh);
  cx.globalAlpha=a*blend;cx.drawImage(soft,x,0);
};

let face=null,faceKey='';
const me=(t,a)=>{ /* t: 0 بعيد، 1 داخل العدسة */
  fill('#0a0706',a);if(!meImg?.ok)return;
  const sd=wide?Math.max(H*1.1,W*.56):Math.max(W*1.06,H*.6),x=wide?-W*.02:(W-sd)/2,y=wide?0:H*.02;
  if(faceKey!==W+'x'+H){faceKey=W+'x'+H;face=mk(Math.min(sd,1600),Math.min(sd,1600));const f=face.getContext('2d'),s=face.width;f.drawImage(meImg,0,0,s,s);f.globalCompositeOperation='destination-in';
    for(const [x1,y1,a0] of [[s,0,wide?.6:1],[0,s,.6]]){if(a0===1)continue;const g=f.createLinearGradient(0,0,x1,y1);g.addColorStop(a0,'#000');g.addColorStop(y1?.98:1,'rgba(0,0,0,0)');f.fillStyle=g;f.fillRect(0,0,s,s)}}
  const e=t*t*t,z=1+e*11,lx=x+sd*.608,ly=y+sd*.344,px=mix(lx,W*.5,ss(0,1,t)),py=mix(ly,H*.5,ss(0,1,t));
  glow(a*(1-t),wide?W*.25:W/2,H*.4,Math.max(W,H)*.6,'200,60,0',.4);
  cx.globalAlpha=a;cx.drawImage(face,px-sd*.608*z,py-sd*.344*z,sd*z,sd*z);
  fill('#050302',a*ss(.62,.97,t));
};
const panel=()=>wide?{s:Math.min(W*.44,H*.74),x:W*.3,y:H*.52}:{s:Math.min(W*.86,H*.46),x:W*.5,y:H*.36};
const room=a=>{fill('#0a0706',a);glow(a,wide?W*.3:W/2,H*.5,Math.max(W,H)*.62,'255,85,0',.3)};

/* أوضح لقطة متاحة الآن: الأصلية إن كانت قريبة، وإلا فالخفيفة */
const sharp=(s,f,n)=>{const m=n?s.pack.near(f):null;let d=1e9;if(m)for(const [i,x] of s.pack.bmp)if(x===m)d=Math.abs(i-f);
  const L=s.lite;if(d<=5||!L?.count)return m;L.need(Math.round(s.at*(L.count-1)),9);return L.near(s.at*(L.count-1))||m};
const KIND={
  me:(s,p,a)=>me(ss(.3,1,p),a),
  out:(s,p,a)=>me(1-ss(.02,.5,p),a),
  glow:(s,p,a)=>{fill('#0a0706',a);glow(a,mix(W*.9,W*.1,p),H*.9,Math.max(W,H)*.7,'255,85,0',.3)},
  seq:(s,p,a,z)=>{
    const k=s.pack,n=k.count;
    s.at=cl((p-.05)/.88)*s.to;if(!n){const im=sharp(s,0,0);im?(s.fx?cover(im,s.fx,s.fy,wide?.33:.5,wide?.5:.4,z,a):tall(im,s.fy,z,a,1)):fill('#0a0706',a);return}
    const f=s.at*(n-1),i=Math.round(f);k.need(i,7);
    const A=k.bmp.get(Math.floor(f)),B=k.bmp.get(Math.ceil(f)),q=ss(.25,.75,f%1);
    const put=(im,al,bl)=>s.fx?cover(im,s.fx,s.fy,wide?.33:.5,wide?.5:.4,z*mix(1,1.08,p),al*bl):tall(im,s.fy,z,al,bl);
    if(s.fx)fill('#000',a);
    if(A&&B){put(A,a,1);if(A!==B&&q>.02)put(B,a,q)}else{const im=sharp(s,f,n);im?put(im,a,1):fill('#0a0706',a)}
  },
  /* من المجسّم الأبيض إلى الضوء: الكاميرا تعبر من اليسار إلى اليمين */
  clay:(s,p,a,z)=>{const k=s.pack;k.need(0,1);const L=s.lite;if(!k.bmp.size)L.need(0,1);const im=k.near(0)||L.near(0);if(!im){fill('#0a0706',a);return}
    const t=ss(.2,.8,p);cover(im,mix(wide?.42:.43,wide?.58:.53,t),mix(.5,.44,t),wide?.33:.5,wide?.5:.4,z*mix(1.1,1,t),a)},
  /* التصميم يُبنى: صفحة، شبكة، رسم، ترتيب، لون */
  build:(s,p,a)=>{
    room(a);const k=s.pack;k.need(1,2);const P=panel(),g=ss(0,.07,p),S=P.s*mix(.72,1,g),x=P.x-S/2,y=P.y-S/2,im=i=>k.bmp.get(i);
    cx.save();cx.globalAlpha=a*g;cx.shadowColor='rgba(0,0,0,.5)';cx.shadowBlur=50;cx.fillStyle='#fff';cx.fillRect(x,y,S,S);cx.shadowBlur=0;
    cx.beginPath();cx.rect(x,y,S,S);cx.clip();
    const sk=ss(.2,.42,p);
    if(im(0)&&sk>0){cx.save();cx.beginPath();cx.arc(x+S*.48,y+S*.58,S*sk*.95,0,7);cx.clip();cx.globalAlpha=a;cx.drawImage(im(0),x,y,S,S);cx.restore()}
    const gr=ss(.08,.24,p),gf=1-ss(.72,.8,p);cx.globalAlpha=a*.5*gf;cx.strokeStyle='#ff5500';cx.lineWidth=Math.max(1,S/500);cx.beginPath();
    for(let i=1;i<6;i++){const d=S*i/6,l=S*cl(gr*1.6-i*.1);cx.moveTo(x+d,y);cx.lineTo(x+d,y+l);cx.moveTo(x+S,y+d);cx.lineTo(x+S-l,y+d)}cx.stroke();
    const wipe=(img,t,vert)=>{if(!img||t<=0)return;cx.save();cx.beginPath();vert?cx.rect(x,y,S,S*t):cx.rect(x+S*(1-t),y,S*t,S);cx.clip();cx.globalAlpha=a;cx.drawImage(img,x,y,S,S);cx.restore();
      if(t<1){cx.globalAlpha=a;cx.fillStyle='#ff5500';vert?cx.fillRect(x,y+S*t-2,S,4):cx.fillRect(x+S*(1-t)-2,y,4,S)}};
    wipe(im(1),ss(.46,.62,p),true);wipe(im(2),ss(.74,.92,p),false);cx.restore();
  },
  /* الكاميرا تبتعد فيظهر أن التصميم واحد من مجموعة */
  wall:(s,p,a)=>{
    room(a);const P=panel(),t=ss(.1,.62,p),c=wide?4:3,r=12/c,e=wide?Math.min(W*.118,H*.25):Math.min(W*.29,H*.135),g=1.06;
    const T=P.s*Math.pow(e/P.s,t),hc=1,hr=1,ex=(wide?W*.28:W/2)+(hc-(c-1)/2)*e*g,ey=(wide?H*.52:H*.36)+(hr-(r-1)/2)*e*g,X=mix(P.x,ex,t),Y=mix(P.y,ey,t);
    for(let i=0;i<12;i++){const C=i%c,R=i/c|0,hero=C===hc&&R===hr,j=wide?i:i===4?5:i===5?4:i,im=hero?(pack('build').bmp.get(2)||wallImg[j]):wallImg[j];
      const x=X+(C-hc)*T*g-T/2,y=Y+(R-hr)*T*g-T/2;if(x>W||y>H||x+T<0||y+T<0)continue;
      if(!im||im.ok===undefined&&im instanceof HTMLImageElement)continue;
      cx.globalAlpha=a*(hero?1:ss(.06,.3,p));cx.drawImage(im,x,y,T,T)}
    pack('build').need(2,1);
  }
};

/* ---------- المشاهد ومواقعها ---------- */
const scenes=$$('[data-s]').map(el=>({el,kind:el.dataset.s,name:el.dataset.f,fx:+el.dataset.fx||0,fy:+el.dataset.fy||.5,to:+el.dataset.to||1,at:0,pack:el.dataset.f?pack(el.dataset.f):null,lite:el.dataset.f&&el.dataset.f!=='build'?new Pack('l/'+el.dataset.f):null}));
const caps=$$('.cp').map(el=>({el,box:el.firstElementChild}));
meImg=pic('/assets/mohammed.jpg');
if(scenes.some(s=>s.kind==='wall'))wallImg=['knee','stent','teeth','back-pain','heartbeat','heart-muscle','doctors','friday','teachers-day','pregnancy','ask-doctor','charity-week'].map(n=>pic(`/assets/designs/${n}-s.jpg`));
const strip=$('.strip'),track=$('.track');let vh=1,span=0;
const size=()=>{
  const d=Math.min(devicePixelRatio||1,innerWidth<700?2:1.5),w=cv.clientWidth,h=cv.clientHeight;
  const cw=Math.round(w*d),ch=Math.round(h*d);if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch}
  W=cw;H=ch;wide=w/h>1;vh=innerHeight;
  const sy=scrollY;for(const s of scenes){const r=s.el.getBoundingClientRect();s.top=r.top+sy;s.h=r.height}
  for(const c of caps){const r=c.el.getBoundingClientRect();c.top=r.top+sy;c.h=r.height;c.ih=c.box.offsetHeight}
  if(strip){const r=strip.getBoundingClientRect();strip._t=r.top+sy;strip._h=r.height;span=Math.max(0,track.scrollWidth-track.parentElement.clientWidth)}
  dirty=true;onScroll();
};
const line=$('#ln');
const onScroll=()=>{
  const y=scrollY;
  for(const c of caps){
    const last=c.el.dataset.hold!==undefined,d=Math.max(c.top-y,last?0:y-(c.top+c.h-c.ih))/vh,o=cl(1.25-d*2.6);
    if(c.o!==o){c.o=o;c.box.style.opacity=o;c.box.style.visibility=o?'':'hidden'}
    const s=(c.top-y>0?1:-1)*cl(d,0,1)*46;if(!calm&&c.y!==s){c.y=s;c.box.style.setProperty('--dy',s.toFixed(1)+'px')}
  }
  if(strip)track.style.transform=`translate3d(${(cl((y-strip._t)/(strip._h-vh))*span).toFixed(1)}px,0,0)`;
  line.style.transform=`scaleX(${cl(y/(document.documentElement.scrollHeight-vh)).toFixed(4)})`;
};
addEventListener('scroll',onScroll,{passive:true});
let rw=0;addEventListener('resize',()=>{clearTimeout(rw);rw=setTimeout(size,80)});

let pos=scrollY,last=0,at=-1;
const tick=t=>{
  requestAnimationFrame(tick);
  const dt=Math.min(.05,(t-last)/1000);last=t;const to=scrollY,gap=to-pos;
  if(Math.abs(gap)>.3){pos+=calm||Math.abs(gap)>vh*3?gap:gap*(1-Math.exp(-dt*9));dirty=true}else if(gap){pos=to;dirty=true}
  if(!dirty||dlg.open)return;dirty=false;
  const c=pos+vh/2;let i=scenes.findIndex(s=>c<s.top+s.h);if(i<0)i=scenes.length-1;
  const P=s=>cl((c-s.top)/s.h),E=vh*.3,s=scenes[i],n=scenes[i+1],b=scenes[i-1];
  /* قبل الحد وبعده يتداخل المشهدان */
  let out=s,inn=null,k=0;
  if(n&&c>s.top+s.h-E){inn=n;k=(c-(s.top+s.h-E))/(2*E)}else if(b&&c<s.top+E){out=b;inn=s;k=(c-(s.top-E))/(2*E)}
  k=ss(0,1,k);
  cx.setTransform(1,0,0,1,0,0);
  KIND[out.kind](out,P(out),1,inn?1+k*.14:1);
  if(inn)KIND[inn.kind](inn,P(inn),k,1+(1-k)*.12);
  cx.globalAlpha=1;
  /* أول لقطات المشهد التالي جاهزة قبل الوصول إليه */
  if(!inn&&n?.pack&&n.kind==='seq')n.pack.need(0,3);
  if(at!==i){at=i;for(const q of scenes)if(q.pack&&Math.abs(scenes.indexOf(q)-i)>1&&!(q.name==='build'&&Math.abs(scenes.indexOf(q)-i)<3))q.pack.drop();if(i>scenes.length-5)for(const m of $$('.cd img[loading]'))m.removeAttribute('loading');feed()}
};
/* التحميل بالترتيب: المشهد الحالي ثم اللذان بعده */
let busy=0,ready=false;
const feed=async()=>{if(!ready||busy>1)return;
  const near=[0,1,2,-1].map(d=>scenes[Math.max(0,at)+d]?.pack).find(k=>k&&!k.state&&(k.fail||0)<3);if(!near)return;
  busy++;feed();await near.load();busy--;dirty=true;feed()};
Promise.all(scenes.map(s=>s.lite?.load())).then(()=>{ready=true;dirty=true;feed()});

/* ---------- المشغّل ---------- */
const open_=async(src,type,step,signal)=>{
  const r=await fetch(src,{signal});if(!r.ok)throw new Error(r.status);
  const all=+r.headers.get('content-length')||0,rd=r.body.getReader(),parts=[];let n=0;
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;if(step&&all)step(Math.min(99,Math.round(n/all*100)))}
  const b=new Uint8Array(n);let o=0;for(const p of parts){b.set(p,o);o+=p.length}
  for(let i=0;i<n;i++)b[i]^=(i*31+17^i>>8)&255;
  return URL.createObjectURL(new Blob([b],{type}))};
const dlg=$('#dlg'),stage=$('#ds');let ctl=null,url='';
const stop=()=>{ctl?.abort();if(url){URL.revokeObjectURL(url);url=''}};
const show=b=>{
  const {open:id,t,ra}=b.dataset,art=b.dataset.art!==undefined,fr=document.createElement('div'),ld=document.createElement('div');
  fr.className='fr';ld.className='ld';fr.style.setProperty('--ra',ra||(art?1:9/16));stop();const job=ctl=new AbortController();
  ld.textContent='جارٍ التحميل…';const bad=()=>{if(!job.signal.aborted)ld.textContent='تعذّر العرض، حاول مرة أخرى'};
  if(art){const m=document.createElement('canvas');m.setAttribute('role','img');m.setAttribute('aria-label',t);
    open_(`/assets/d/${id}.bin`,'image/jpeg',null,job.signal).then(u=>{const im=new Image();im.onload=()=>{m.width=im.naturalWidth;m.height=im.naturalHeight;m.getContext('2d').drawImage(im,0,0);ld.remove();URL.revokeObjectURL(u)};im.src=u}).catch(bad);fr.append(m)}
  else{const v=document.createElement('video'),h=document.createElement('span');h.className='vd';
    v.controls=v.playsInline=v.disablePictureInPicture=v.disableRemotePlayback=true;v.setAttribute('controlslist','nodownload noremoteplayback');v.hidden=true;
    const s=h.attachShadow({mode:'closed'}),c=document.createElement('style');c.textContent='video{display:block;width:100%;height:100%;object-fit:contain;-webkit-touch-callout:none}video[hidden]{display:none}';s.append(c,v);
    fr.style.backgroundImage=`url(/assets/posters/${id}.jpg)`;
    open_(`/assets/v/${id}.bin`,'video/mp4',p=>ld.textContent=p+'%',job.signal).then(u=>{if(job.signal.aborted)return URL.revokeObjectURL(u);url=u;v.src=u;v.hidden=false;ld.remove();v.play().catch(()=>{})}).catch(bad);fr.append(h)}
  fr.append(ld);stage.replaceChildren(fr);$('#dt').textContent=t};
const shut=()=>{if(!dlg.open)return;stop();dlg.close();stage.replaceChildren();dirty=true};
const leave=()=>{shut();if(history.state?.play)history.back()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(!b)return;show(b);dlg.showModal();history.pushState({play:1},'')});
$('#dx').onclick=leave;stage.onclick=e=>{if(e.target===stage)leave()};
dlg.addEventListener('cancel',e=>{e.preventDefault();leave()});addEventListener('popstate',shut);

/* لوحة المفاتيح: البطاقة المحددة تأتي إلى الشاشة */
track?.addEventListener('focusin',e=>{const p=track.parentElement;p.scrollLeft=0;if(!e.target.matches(':focus-visible'))return;
  const k=cl((track.getBoundingClientRect().right-e.target.getBoundingClientRect().right-40)/span);scrollTo(0,strip._t+k*(strip._h-vh))});

/* منع الحفظ والسحب */
for(const ev of ['contextmenu','dragstart'])document.addEventListener(ev,e=>{if(!e.target.closest('a'))e.preventDefault()});
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['KeyS','KeyP'].includes(e.code))e.preventDefault()});

size();document.fonts?.ready.then(size);addEventListener('load',size);requestAnimationFrame(tick);
}
