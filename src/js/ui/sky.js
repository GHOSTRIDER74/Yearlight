/* ============================================================================
   SKY  -  aurora over Lofoten. One WebGL1 canvas, no assets.
   1. curtains : 3D ribbon meshes (plan-view curve extruded along field lines),
                 optically thin, added into a reduced-size half-float buffer
   2. glow     : small blur pyramid of (1); lights the air and the snow
   3. land     : raymarched height field, baked once per size, refined over frames;
                 alpha above 1 marks open water, which mirrors the sky in (4)
   4. picture  : full size composite, exposure, grain, then crisp point stars
   Put fallbackCSS on the host and leave it there: same scene, shown until (1-4) are ready.
   ========================================================================== */
const Sky = (() => {
  "use strict";

  // Same scene as one inline vector picture, for browsers without WebGL. Use: host.style.cssText += Sky.fallbackCSS
  const fallbackCSS = (() => {
    const g = (id, a, stops) =>
      `<linearGradient id="${id}" ${a}>${stops.map(([o, c, k = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${k}"/>`).join("")}</linearGradient>`;
    let x = 7;
    const n = () => (x = (x * 16807) % 2147483647) / 2147483647;
    let st = "";
    for (let i = 0; i < 210; i++) {
      const r = n(),
        b = Math.pow(r, 9);
      const X = n() * 1600,
        Y = n() * 590,
        q = X < 1060 && Y < 350 ? 0.16 : 0.85;
      st += `<circle cx="${X.toFixed()}" cy="${Y.toFixed()}" r="${(0.45 + b * 1.3).toFixed(2)}" opacity="${((0.2 + r * r * 0.8) * q).toFixed(2)}"/>`;
    }
    // lower border of the light, and the rays that rise from it toward the zenith (upper left)
    const hem = [
      [-120, 120],
      [60, 215],
      [290, 300],
      [560, 410],
      [800, 485],
      [905, 540],
      [985, 625],
    ];
    const at = u => {
      const k = Math.min(hem.length - 2, Math.floor(u * (hem.length - 1))),
        f = u * (hem.length - 1) - k;
      return [0, 1].map(c => hem[k][c] + (hem[k + 1][c] - hem[k][c]) * f);
    };
    let rays = "";
    for (let i = 0; i < 70; i++) {
      const u = i / 69,
        [X, Y] = at(u),
        h = (150 + n() * 210) * (1 - 0.35 * u);
      rays += `<path d="M${X.toFixed()} ${Y.toFixed()}l${(((560 - X) * h) / 2400 - 6).toFixed()} ${(-h).toFixed()}" opacity="${(0.12 + n() * 0.55).toFixed(2)}"/>`;
    }
    const body =
      "M-140 -40L-120 120C20 200 140 240 290 300S640 440 800 485S930 570 985 625C960 520 910 400 880 300S760 90 700 -40z";
    const core = "M470 372C600 430 720 462 800 485S930 570 985 625C960 548 930 480 890 436C800 420 640 412 470 378z";
    const ridge = (x0, x1, y0, y1, amp, step) => {
      let d = `M${x0} 1000L${x0} ${y0}`;
      for (let X = x0 + step; X < x1; X += step * (0.5 + n())) {
        const f = (X - x0) / (x1 - x0);
        d += `L${X.toFixed()} ${(y0 + (y1 - y0) * f - amp * n() * n() * 1.6 + amp * 0.3).toFixed()}`;
      }
      return d + `L${x1} ${y1}L${x1} 1000z`;
    };
    const range =
      "M0 512L22 520 44 498 62 516 118 494 150 484 172 490 194 478 232 502 262 530 290 548 322 540 334 526 352 538 392 520 430 500 450 474 470 506 494 538 534 560 566 574 640 640 640 760 0 760z";
    const wedge =
      "M430 700L452 668 480 640 520 610 560 586 600 560 606 552 612 562 660 540 690 526 712 506 748 488 776 478 816 462 832 500 852 540 874 562 896 606 922 648 950 716z";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><defs>${g(
      "n",
      'x2="0" y2="1"',
      [
        [0, "#1a2140"],
        [0.4, "#1f2f50"],
        [0.62, "#234552"],
        [0.7, "#0a1716"],
        [1, "#040808"],
      ],
    )}${g("r", 'x1="0" y1="1" x2="0" y2="0"', [
      [0, "#1fc458", 0.8],
      [0.45, "#17805a", 0.45],
      [1, "#6a4fb0", 0],
    ])}${g("a", 'x2="0" y2="1"', [
      [0, "#176a3c", 0.55],
      [0.55, "#138a3e", 0.75],
      [1, "#1fd653", 0.9],
    ])}${g("m", 'x2="0" y2="1"', [
      [0, "#35584d"],
      [0.45, "#24403a"],
      [1, "#0d1615"],
    ])}${g("d", 'x2="0" y2="1"', [
      [0, "#0f1f1a"],
      [0.7, "#070e0d"],
      [1, "#040808"],
    ])}${g("w", 'x2="0" y2="1"', [
      [0, "#12432c"],
      [1, "#050b0b"],
    ])}${g("b", 'x2="0" y2="1"', [
      [0, "#040808", 0],
      [0.3, "#040808", 0.9],
      [1, "#030606"],
    ])}<radialGradient id="v"><stop stop-color="#7a5f9e" stop-opacity=".34"/><stop offset="1" stop-color="#3a3478" stop-opacity="0"/></radialGradient>${[
      [1, 34],
      [2, 20],
      [3, 5],
    ]
      .map(
        ([i, d]) =>
          `<filter id="f${i}" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="${d}"/></filter>`,
      )
      .join(
        "",
      )}<filter id="s" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency=".030 .018" numOctaves="5" seed="11"/><feColorMatrix values="0 0 0 0 .045  0 0 0 0 .095  0 0 0 0 .09  9 0 0 0 -1.9"/></filter></defs><rect width="1600" height="1000" fill="url(#n)"/><ellipse cx="1220" cy="250" rx="120" ry="470" transform="rotate(-24 1220 250)" fill="url(#v)"/><ellipse cx="1220" cy="250" rx="260" ry="560" transform="rotate(-24 1220 250)" fill="url(#v)" opacity=".5"/><g fill="#e8ecff">${st}</g><path d="${body}" fill="url(#a)" filter="url(#f1)" opacity=".62"/><path d="${core}" fill="#17a848" filter="url(#f1)" opacity=".55"/><g fill="none" stroke="url(#r)" stroke-width="17" filter="url(#f3)" opacity=".75">${rays}</g><path d="${core}" fill="#22dc55" filter="url(#f2)" opacity=".8"/><path d="M1050 560L1060 606 1200 614 1370 600 1290 500 1180 450 1120 480z" fill="#1f9a4c" filter="url(#f2)" opacity=".38"/><path fill="#22393f" d="${ridge(860, 1600, 596, 572, 15, 26)}"/><path fill="url(#w)" d="M900 668L1440 672 1500 760H900z"/><clipPath id="c"><path d="${range}"/></clipPath><path fill="url(#m)" d="${range}"/><g clip-path="url(#c)"><rect y="460" width="640" height="230" filter="url(#s)" opacity=".8"/></g><path fill="#0b1a16" d="${wedge}"/><path fill="url(#d)" d="${ridge(0, 560, 632, 716, 22, 14)}"/><path fill="#060c0b" d="${ridge(540, 1600, 726, 660, 16, 14)}"/><rect y="640" width="1600" height="360" fill="url(#b)"/></svg>`;
    return `background:#070b16 url("data:image/svg+xml,${encodeURIComponent(svg)}") center/cover no-repeat;`;
  })();

  /* ---------- tunables ---------------------------------------------------- */
  const HORIZON = 0.645; // from the top, fraction of height
  const MAX_PIXELS = 2.1e6; // cap of the full size picture
  const LAND_SAMPLES = 10; // antialiasing samples of the baked land
  const FRAME = 1000 / 30;

  // Lower border of each curtain as it should appear in the frame, far -> near.
  // x: fraction of a 1.6:1 frame (L) or of a phone frame (P), y: fraction from the top.
  // The first and last point only steer the spline, the curtain itself runs from the 2nd to the 9th.
  const CURTAINS = [
    {
      // the hero: comes over the top left corner, folds, pours down behind the peak
      L: [
        [0.69, 0.644],
        [0.65, 0.637],
        [0.618, 0.617],
        [0.596, 0.578],
        [0.57, 0.528],
        [0.512, 0.488],
        [0.396, 0.44],
        [0.205, 0.318],
        [-0.12, 0.165],
        [-0.55, -0.05],
      ],
      P: [
        [1.06, 0.644],
        [0.94, 0.637],
        [0.855, 0.62],
        [0.79, 0.588],
        [0.72, 0.548],
        [0.6, 0.51],
        [0.36, 0.466],
        [0.0, 0.408],
        [-0.62, 0.31],
        [-1.4, 0.18],
      ],
      seed: 0.13,
      gain: [0.21, 0.92],
      tall: [1.5, 2.3],
      fold: [0.04, 4.2, 0.01, 17],
      thick: 0.07,
      ray: [0.35, 0.95],
      vio: [0.12, 1.5],
      fall: 3.0,
      layers: 5,
    },
    {
      // same path, a deep diffuse body behind the crisp sheet
      L: [
        [0.67, 0.643],
        [0.632, 0.635],
        [0.604, 0.61],
        [0.582, 0.56],
        [0.55, 0.5],
        [0.484, 0.456],
        [0.356, 0.398],
        [0.165, 0.262],
        [-0.15, 0.09],
        [-0.6, -0.14],
      ],
      P: [
        [1.01, 0.643],
        [0.9, 0.635],
        [0.815, 0.614],
        [0.75, 0.574],
        [0.67, 0.526],
        [0.54, 0.484],
        [0.28, 0.438],
        [-0.1, 0.375],
        [-0.74, 0.265],
        [-1.5, 0.12],
      ],
      seed: 0.47,
      gain: [0.18, 1.02],
      tall: [1.4, 1.9],
      fold: [0.045, 3.0, 0.012, 9],
      thick: 0.3,
      ray: [0.15, 0.55],
      vio: [0.05, 0.4],
      fall: 1.7,
      layers: 5,
    },
    {
      // secondary curtain, further away, right of the fold
      L: [
        [1.12, 0.643],
        [1.03, 0.64],
        [0.95, 0.636],
        [0.88, 0.63],
        [0.82, 0.622],
        [0.77, 0.612],
        [0.728, 0.602],
        [0.692, 0.596],
        [0.655, 0.6],
        [0.61, 0.61],
      ],
      P: [
        [2.2, 0.644],
        [1.95, 0.641],
        [1.7, 0.637],
        [1.5, 0.632],
        [1.34, 0.626],
        [1.2, 0.619],
        [1.08, 0.612],
        [0.98, 0.607],
        [0.88, 0.606],
        [0.76, 0.612],
      ],
      seed: 0.71,
      gain: [0.025, 0.21],
      tall: [2.0, 7.5],
      fold: [0.045, 5.0, 0.008, 13],
      thick: 0.1,
      ray: [0.5, 1.0],
      vio: [0.15, 0.62],
      fall: 2.6,
      layers: 5,
    },
    {
      // high faint curtain across the upper left, only in a storm
      L: [
        [0.56, 0.55],
        [0.5, 0.5],
        [0.43, 0.42],
        [0.37, 0.34],
        [0.3, 0.262],
        [0.215, 0.196],
        [0.12, 0.135],
        [0.01, 0.075],
        [-0.16, -0.01],
        [-0.42, -0.12],
      ],
      P: [
        [0.72, 0.57],
        [0.62, 0.52],
        [0.5, 0.45],
        [0.38, 0.38],
        [0.24, 0.32],
        [0.1, 0.26],
        [-0.08, 0.2],
        [-0.3, 0.12],
        [-0.6, 0.02],
        [-0.9, -0.08],
      ],
      seed: 0.29,
      gain: [0.0, 0.24],
      tall: [1.5, 1.8],
      fold: [0.06, 4.0, 0.015, 13],
      thick: 0.17,
      ray: [0.4, 0.9],
      vio: [0.1, 0.8],
      fall: 2.6,
      layers: 3,
    },
  ];

  /* ---------- shaders ----------------------------------------------------- */
  const HEAD = "precision highp float;precision highp int;\n";

  const VS_QUAD = "attribute vec2 a;varying vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}";

  const VS_CURTAIN =
    HEAD +
    `
attribute vec3 a;                  // along, up, layer
uniform vec4 C[10];                // frame x, frame y, arc, -
uniform vec4 cam;                  // focal, sin pitch, cos pitch, aspect
uniform vec3 F;                    // field line direction per unit altitude
uniform vec4 fold, shp;            // fold: amp,freq,amp,freq   shp: thickness,top,seed,sway
uniform float t;
varying vec4 v;                    // arc, height, facing, end fade
varying float vl;
vec3 spl(float u){
  float x=clamp(u,0.,1.)*7.; float i=min(floor(x),6.); float f=x-i; int k=int(i);
  vec3 p0=C[k].xyz,p1=C[k+1].xyz,p2=C[k+2].xyz,p3=C[k+3].xyz;
  return .5*((2.*p1)+(p2-p0)*f+(2.*p0-5.*p1+4.*p2-p3)*f*f+(3.*p1-p0-3.*p2+p3)*f*f*f);
}
vec2 plan(vec2 s){ return vec2(s.x, cam.x*cam.z-s.y*cam.y)/max(s.y*cam.z+cam.x*cam.y,.012); }
vec2 curve(float u, out float arc){
  vec3 c=spl(u); arc=c.z; vec2 p=plan(c.xy);
  vec2 q=plan(spl(u+.01).xy)-plan(spl(u-.01).xy);
  vec2 n=normalize(vec2(-q.y,q.x));
  float s=c.z, d=shp.z*40.;
  float A=fold.x*(1.-.55*smoothstep(.70,.95,u))*(sin(s*fold.y+t*.085+d)+.55*sin(s*fold.y*2.17-t*.13+d*2.3+1.4*sin(s*fold.y*.6+t*.05)));
  float B=fold.z*(sin(s*fold.w+t*.21+d*1.7)+.6*sin(s*fold.w*1.83-t*.29+d*.6));
  B*=.5+.5*sin(s*2.9+d+t*.07);
  float z=max(length(p),.5);
  float far=smoothstep(4.6,1.7,z);
  return p+n*(A*mix(.10,1.,far)+B*far)*min(pow(z,.85),4.);
}
void main(){
  float arc,x0; vec2 p=curve(a.x,arc);
  vec2 T=normalize(curve(a.x+.0016,x0)-curve(a.x-.0016,x0)); vec2 n=vec2(-T.y,T.x);
  float z=max(length(p),.5);
  p+=n*a.z*shp.x*min(pow(z,.85),7.)*mix(.16,1.,smoothstep(8.,2.4,z));   // sheets converge in the distance: one crisp edge, no staircase
  float h=a.y*shp.y;
  float stretch=1.+2.0*smoothstep(6.,24.,z);          // far rays stand tall: the light pours down to the ridge
  vec3 w=vec3(p.x,1.,p.y)+F*h*stretch;
  float c=dot(vec3(n.x,0.,n.y),normalize(w));  // signed: crosses zero where the sheet turns edge-on
  v=vec4(arc+a.z*.013,h,c,smoothstep(0.,.10,a.x)*smoothstep(1.,.90,a.x)*mix(1.,.5,smoothstep(.55,.95,a.x)));
  vl=a.z;
  float yc=w.y*cam.z-w.z*cam.y, zc=w.z*cam.z+w.y*cam.y;
  gl_Position=vec4(w.x*cam.x*2./cam.w, yc*cam.x*2., 0., zc);
}`;

  const FS_CURTAIN =
    "#ifdef GL_OES_standard_derivatives\n#extension GL_OES_standard_derivatives : enable\n#endif\n" +
    HEAD +
    `
varying vec4 v; varying float vl;
uniform sampler2D N;
uniform vec4 pr;                   // gain, ray contrast, violet, level
uniform vec4 shp; uniform float t;
void main(){
  float s=v.x, sd=shp.z;
  vec4 a=texture2D(N,vec2(s*.55+sd+t*.0011, t*.0060+vl*.05+sd*3.));
  vec4 b=texture2D(N,vec2(s*1.30-sd-t*.0017, t*.0095+vl*.11+sd*5.));
  float broad=a.b*.6+b.b*.4, mid=a.g*.5+b.g*.5, fine=a.r*.55+b.a*.45;
  float ray=(mid-.5)*2.6+(fine-.5)*1.9;
  float amp=exp(ray*pr.y)*mix(.75,mix(.25,1.7,broad*broad*1.6),min(pr.y,1.));
  float H=mix(.75,1.35,mid)*(1.+.5*(broad-.5));
  float h=(v.y-.05*(mid-.5)*pr.y-.03*(broad-.5))/H;
  if(h<0.) discard;
  float foot=smoothstep(0.,mix(.05,.34,abs(vl)),h);      // only the middle sheet has a sharp hem
  float g=foot*(exp(-h*shp.w)+1.25*exp(-h*15.)*pr.y*(1.-abs(vl)));
  float tl=foot*smoothstep(.05,.45,h)*exp(-h*2.5);
  float vi=smoothstep(.30,.95,h)*exp(-h*1.35);
  float top=smoothstep(shp.y,shp.y*.5,v.y);
  vec3 col=vec3(.018,1.,.056)*g + vec3(.004,.36,.30)*tl*.42 + vec3(.20,.022,.62)*vi*pr.z*.70 + vec3(.34,.012,.20)*smoothstep(.65,1.3,h)*exp(-h*1.1)*pr.z*.38;
  col+=vec3(.025,.14,.02)*g*g*pr.w;
  float c=abs(v.z), path=smoothstep(0.,.17,c)*pow(max(c,.13),-.92);   // thin sheet: brighter when seen along it
#ifdef GL_OES_standard_derivatives
  path*=smoothstep(.17,.06,abs(dFdx(v.x)));   // a loop squeezed into a pixel or two would only alias: let it dissolve
#endif
  float I=pr.x*amp*path*v.w*top;
  gl_FragColor=vec4(col*I,1.);
}`;

  // separable 9 tap blur, also used as the downsampler
  const FS_BLUR =
    HEAD +
    `
varying vec2 uv; uniform sampler2D T; uniform vec2 d;
void main(){
  vec3 c=texture2D(T,uv).rgb*.2270270;
  c+=(texture2D(T,uv+d*1.3846154).rgb+texture2D(T,uv-d*1.3846154).rgb)*.3162162;
  c+=(texture2D(T,uv+d*3.2307692).rgb+texture2D(T,uv-d*3.2307692).rgb)*.0702703;
  gl_FragColor=vec4(c,1.);
}`;

  const NOISE = `
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float gn(vec2 p){
  vec2 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=h2(i)*2.-1., b=h2(i+vec2(1,0))*2.-1., c=h2(i+vec2(0,1))*2.-1., d=h2(i+vec2(1,1))*2.-1.;
  return mix(mix(dot(a,f),dot(b,f-vec2(1,0)),u.x),mix(dot(c,f-vec2(0,1)),dot(d,f-vec2(1,1)),u.x),u.y);
}
`;

  // violet Milky Way haze, baked small
  const FS_MILKY =
    HEAD +
    NOISE +
    `
varying vec2 uv; uniform vec4 fr;  // aspect, band shift
void main(){
  vec2 p=vec2((uv.x-.5)*fr.x-fr.y, 1.-uv.y);
  vec2 a=vec2(.27,-.05), dir=normalize(vec2(.35,.80)), q=p-a;
  float al=dot(q,dir), ac=dot(q,vec2(-dir.y,dir.x)), n0=0.,n1=0.,n2=0.,n3=0.,am=.5,f=1.;
  for(int i=0;i<24;i++){ int o=i-(i/4)*4; float k=float(o);
    vec2 r=o==0?p*2.6+3.:o==1?p*3.4+11.:o==2?vec2(al*2.2,ac*7.)+21.:p*1.3+40.;
    float v=am*gn(mat2(.8,.6,-.6,.8)*r*f+k*17.+f);
    if(o==0)n0+=v; else if(o==1)n1+=v; else if(o==2)n2+=v; else { n3+=v; am*=.52; f*=2.03; } }
  ac+=.13*n0;
  float band=exp(-ac*ac/.034), core=exp(-ac*ac/.0075), cl=clamp(.55+1.9*n1,0.,1.6), fi=clamp(.6+1.5*n0+1.6*n2,0.,1.8);
  float dust=smoothstep(-.02,.30,n2+.6*n1+.12-abs(ac+.015)*1.4);                       // dark lanes down the middle
  vec3 c=vec3(.0078,.0062,.0205)*band*(.35+1.0*cl);
  c+=mix(vec3(.0098,.0092,.0230),vec3(.0230,.0135,.0200),clamp(.5+2.2*n0,0.,1.))*core*(.25+cl*fi)*1.15;  // blue at the rim, mauve in the heart
  c*=1.-.72*dust*(.35*band+.65*core);
  c+=vec3(.0020,.0024,.0078)*max(0.,.5+1.2*n3)*smoothstep(-.35,.5,p.x);
    float cl0=0.,ca=.5; vec2 cp=vec2(p.x*1.5,p.y*4.6)+.30*vec2(gn(p*3.),gn(p*3.+7.))+60.;
  for(int i=0;i<5;i++){ cl0+=ca*gn(cp); cp=mat2(1.7,.9,-.9,1.7)*cp+5.; ca*=.52; }
  gl_FragColor=vec4(sqrt(max(c,0.)*8.)+(h1(gl_FragCoord.xy)-.5)/255.,clamp(.5+1.15*cl0,0.,1.)+(h1(gl_FragCoord.yx+3.)-.5)/255.);
}`;

  /* The land is a height field sampled the way the camera sees it: columns are frame
     columns, rows are log depth. That gives pixel-exact detail near and far, and the
     march below only needs texture reads. Heights are split hi+lo so half floats are
     precise enough and still filter linearly. rg = eroded height, ba = smooth height. */
  const LANDMAP = `
const float FJORD=-.205, MARG=1.36;       // water level, side margin
uniform vec4 fr;                          // width px, height px, focal, horizon
// log depth from 0.3 to 21 km; the middle 43% of the rows cover the near peak (2 to 3.5 km)
float row(float z){ float l=log(z/.3); return l<1.8971?l*.063254:l<2.4567?.12+(l-1.8971)*.76841:.55+(l-2.4567)*.25115; }
float dep(float v){ return .3*exp(v<.12?v/.063254:v<.55?1.8971+(v-.12)/.76841:2.4567+(v-.55)/.25115); }
vec2 toMap(vec2 p){ return vec2(p.x/p.y*fr.z*fr.y/(fr.x*MARG)+.5, row(p.y)); }
vec2 toLand(vec2 m){ float z=dep(m.y); return vec2((m.x-.5)*fr.x*MARG/(fr.z*fr.y)*z,z); }
`;
  const FS_HEIGHT =
    HEAD +
    NOISE +
    LANDMAP +
    `
varying vec2 uv;
float smax(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
vec2 FIN=vec2(.045,2.62);
// big shapes only. returns height, and how strongly it is carved
vec2 base(vec2 p){
  vec2 d=p-FIN; float zc=6.3+.55*sin(p.x*.62+.8), dz=p.y-zc;
  bool isFin=abs(d.x)<1.9&&p.y>1.75&&p.y<3.55, isFar=p.y>10.2;
  vec2 q=isFin?p*2.3+vec2(1.3,.4):isFar?p*.30+vec2(9.,2.):p*.62+vec2(4.3,1.7)+.22*sin(p.yx*vec2(1.1,1.3)+vec2(0.,2.));
  float r=0.,a=.5,w=1.;
  for(int i=0;i<4;i++){ float n=1.-abs(gn(q))*1.75; n*=n; r+=a*n*w; w=clamp(n*1.35,0.,1.); a*=.47; q=mat2(1.62,1.24,-1.24,1.62)*q+3.7; }
  float h=-.262+.012*sin(p.x*2.1+p.y)+.03*r, k=.12;
  // foreground: a rocky shoulder that dips right of centre and lets the fjord through
  { float ridge=-.088+.105*smoothstep(-.02,-1.0,p.x)+.085*smoothstep(.55,1.15,p.x)+.13*(r-.55)+.022*gn(p*7.);
    float m=ridge-1.9*max(p.y-1.32,0.)*max(p.y-1.32,0.)*3.-.34*max(1.32-p.y,0.); k=mix(k,.95,smoothstep(-.03,.03,m-h)); h=smax(h,m,.03); }
  float e=dz<0.?1.+dz/2.75:1.-dz/2.4, al=smoothstep(.55,-1.7,p.x)*(1.-.10*smoothstep(-3.,-7.,p.x));
  if(!isFar&&e>0.){ float m=al*e*(.34+.86*r)*smoothstep(0.,.5,e)*(1.+.10*sin(p.x*1.9+.6))-.26*(1.-al*smoothstep(0.,.55,e)); k=mix(k,1.,smoothstep(-.05,.10,m-h)); h=smax(h,m,.06); }
  if(isFar){ float c=1.-abs(p.y-15.5)/5.2, m=c*(.10+1.55*r*(.75+.35*sin(p.x*.55+1.2)))-.30*(1.-smoothstep(0.,.6,c)); k=mix(k,2.0,smoothstep(-.05,.10,m-h)); h=smax(h,m,.05); }
  if(isFin){
    float rr=smoothstep(.02,.42,length(d));
    d+=rr*(.030*vec2(gn(p*3.1+2.),gn(p*3.1+9.))+.018*vec2(gn(p*7.+4.),gn(p*7.+7.)));
    d.x+=.16*d.y;
    float right=d.x*2.25-.050*smoothstep(.085,.125,d.x)-.06*smoothstep(.20,.26,d.x);           // stepped cliff
    float left=-d.x*.27+.060*(1.-exp(min(d.x,0.)/.10))+.020*exp(-pow((d.x+.26)/.06,2.))+.5*max(-d.x-.60,0.);   // one long tilted back, a single shoulder
    float f=.520-smax(right,left,.005)-smax(-d.y*1.05,d.y*.85,.02)+.17*(r-.60)*(.05+1.0*rr)-.012*abs(gn(p*vec2(13.,9.)))*rr;
    k=mix(k,.05+.75*rr,smoothstep(-.03,.05,f-h)); h=smax(h,f,.03);
  }
  return vec2(h,k);
}
// stripes that run down the slope, jittered per cell: branching gullies when stacked
vec3 gully(vec2 p,vec2 dir){
  vec2 ip=floor(p), fp=p-ip; vec3 s=vec3(0.); float wt=0.;
  for(int j=0;j<16;j++){ vec2 o=vec2(mod(float(j),4.),floor(float(j)*.25))-1.;
    vec2 r=fp-o-h2(ip+o)*.9+.0; float w=exp(-dot(r,r)*2.2), m=dot(r,dir)*6.2832; wt+=w; s+=vec3(cos(m),-sin(m)*dir)*w; }
  return s/wt;
}
void main(){
  vec2 p=toLand(uv); float e=.012*p.y; vec3 b=vec3(0.); float k=0.;
  for(int i=0;i<3;i++){ vec2 r=base(p+(i==1?vec2(e,0.):i==2?vec2(0.,e):vec2(0.))); if(i==0){b.x=r.x;k=r.y;} else if(i==1)b.y=r.x; else b.z=r.x; }
  vec2 g=(b.yz-b.x)/e; float st=length(g);
  float F=p.y<3.55?4.6:p.y>10.2?.85:2.3;         // gullies per km, by range
  vec2 dir=vec2(-g.y,g.x)/max(st,.05)*smoothstep(0.,.5,st);
  bool mid=p.y>3.55&&p.y<10.2; vec3 H=vec3(0.); float a=.5,f=1.;
  for(int i=0;i<6;i++){ vec3 r=gully(p*F*f+float(i)*3.1,dir+vec2(-H.z,H.y)*.11); H+=r*vec3(1.,f,f)*a; a*=.46; f*=1.93; }
  float h=b.x+H.x*(mid?.135:.085)*k*smoothstep(.08,.75,st);
  float ra=mid?.021:.026,rw=1.,rs=0.; vec2 rq=p*F*3.1+.15*H.yz+9.;
  for(int i=0;i<6;i++){ float n=1.-abs(gn(rq))*1.9; n*=n; rs+=ra*(n-.42)*rw; rw=clamp(n*1.5,0.,1.); ra*=.52; rq=mat2(1.6,1.2,-1.2,1.6)*rq+3.1; }
  h+=rs*k*smoothstep(.12,.9,st);
  float bd=(h+.05*gn(p*2.3)+.10*p.x)*26./max(k,.35), fb=fract(bd);      // bedding: ledges that hold snow
  h+=(smoothstep(.25,.95,fb)-fb)*.30/26.*k*smoothstep(.45,1.1,st);
  h=max(h,FJORD); b.x=max(b.x,FJORD);
  vec2 hi=floor(vec2(h,b.x)*64.)/64.;
  gl_FragColor=vec4(hi.x,h-hi.x,hi.y,b.x-hi.y);
}`;

  // out: ambient, aurora-lit, haze, coverage
  const FS_LAND =
    HEAD +
    NOISE +
    LANDMAP +
    `
uniform sampler2D D; uniform vec2 jit;
vec2 hh(vec2 p){ vec4 m=texture2D(D,toMap(p)); return vec2(m.x+m.y,m.z+m.w); }
void main(){
  vec2 px=gl_FragCoord.xy+jit;
  vec3 rd=vec3((px.x-.5*fr.x)/fr.y, px.y/fr.y-(1.-fr.w), fr.z)/fr.z;   // unit depth
  float mx=(px.x-.5*fr.x)/(fr.x*MARG)+.5, t=.32, lo=t, hi=0., rough=.7+.6*h1(px*1.37);   // uneven steps: misses turn into softness, not comb teeth
  for(int i=0;i<420;i++){
    vec4 m=texture2D(D,vec2(mx,row(t))); float g=rd.y*t-m.x-m.y;
    if(hi>0.){ if(g<0.) hi=t; else lo=t; if(hi-lo<.0002*t) break; t=.5*(lo+hi); }
    else if(g<0.){ hi=t; t=.5*(lo+hi); }
    else { if(t>20.||rd.y*t>1.6) break; lo=t; t+=clamp(g*.36,.0007*t,.5)*rough; }
  }
  if(hi<=0.&&rd.y<0.) hi=t=clamp(FJORD/rd.y,.32,20.);        // grazing rays end on the water plane
  if(hi<=0.){ gl_FragColor=vec4(0.); return; }
  vec3 p=rd*t; float e=.0013*t, E=.02+.007*t;
  vec4 a,b; vec2 h0=hh(p.xz);
  a.x=hh(p.xz-vec2(e,0.)).x; a.y=hh(p.xz+vec2(e,0.)).x; a.z=hh(p.xz-vec2(0.,e*2.)).x; a.w=hh(p.xz+vec2(0.,e*2.)).x;
  b.x=hh(p.xz-vec2(E,0.)).x; b.y=hh(p.xz+vec2(E,0.)).x; b.z=hh(p.xz-vec2(0.,E)).x; b.w=hh(p.xz+vec2(0.,E)).x;
  vec3 n=normalize(vec3((a.x-a.y)/(2.*e),1.,(a.z-a.w)/(4.*e))), N=normalize(vec3((b.x-b.y)/(2.*E),1.,(b.z-b.w)/(2.*E)));
  float hollow=clamp((dot(b,vec4(.25))-h0.x)/E*1.6,-1.,1.);
  float fin=step(length((p.xz-vec2(.045,2.62))*vec2(1.,.8)),1.1)*smoothstep(-.12,.02,p.y);
  float sn=smoothstep(.55,.76,mix(N.y,n.y,.62)+.16*gn(p.xz*7.)+.14*gn(p.xz*vec2(34.,19.))+.12*gn(p.xz*vec2(90.,47.))+mix(.20,.46,smoothstep(3.4,4.2,t))*hollow);
  sn*=mix(1.,.30,fin)*mix(.30,1.,smoothstep(1.6,2.4,t));
  float stone=.055+.040*gn(vec2(p.x*9.+p.z*4.,p.y*31.))+.050*gn(p.xz*vec2(60.,31.)); float alb=mix(clamp(stone,.022,.12)*mix(1.,.62,fin),.90,sn);   // banded rock
  vec3 L=normalize(vec3(.62,.50,.34)); float sh=1., s=.02;
  for(int i=0;i<28;i++){ vec3 q=p+vec3(0.,.003,0.)+L*s; float c=q.y-hh(q.xz).x; sh=min(sh,.5+.5*c/(.14*s)); if(sh<0.||q.y>1.6) break; s+=clamp(c*.8,.012,.3); }
  sh=clamp(sh,0.,1.); sh=sh*sh*(3.-2.*sh);
  float ao=clamp(.70-.50*hollow,0.,1.);
  float key=max(dot(n,L),0.)*sh, over=.5+.5*n.y, front=max(dot(n,normalize(vec3(-.35,.35,-.85))),0.);
  float amb=alb*ao*(.50*over+.45*front)*mix(1.,.7,fin);
  float grn=alb*(key*1.15+.14*over*ao+.05*front*ao)*mix(1.,.80,fin);
  float wet=0.;
  if(h0.x<FJORD+.0004&&t>1.6){ wet=1.;         // still water: ripple slope goes out in x, mirrored in the picture
    amb=clamp(.5+.55*gn(vec2(p.x*2.2,p.z*5.))+.4*gn(vec2(p.x*9.,p.z*16.)),0.,1.); grn=0.;
  }
  float haze=1.-exp(-max(t-1.6,0.)*.050*exp(-max(p.y,0.)*.9)-smoothstep(4.,11.,t)*1.1*exp(-(p.y-FJORD)*13.));   // air, plus mist lying on the sea
  gl_FragColor=vec4(sqrt(clamp(vec2(amb,grn),0.,1.)),haze,1.+2.*wet);
}`;

  const FS_PICTURE =
    HEAD +
    `
varying vec2 uv;
uniform sampler2D A,G1,G2,M,L;
uniform vec4 fr;                   // width, height, portrait 0..1, level
uniform float tick;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
uniform vec2 as;
vec3 soft(vec2 p){                 // cubic b-spline in 4 taps: hides the reduced size
  vec2 x=p*as-.5, f=fract(x), i=x-f; vec2 f2=f*f, f3=f2*f, w0=(1.-3.*f+3.*f2-f3)/6., w1=(4.-6.*f2+3.*f3)/6., w3=f3/6., w2=1.-w0-w1-w3;
  vec2 g0=w0+w1, g1=w2+w3, h0=(i-.5+w1/g0)/as, h1=(i+1.5+w3/g1)/as;
  return (texture2D(A,h0).rgb*g0.x+texture2D(A,vec2(h1.x,h0.y)).rgb*g1.x)*g0.y+(texture2D(A,vec2(h0.x,h1.y)).rgb*g0.x+texture2D(A,h1).rgb*g1.x)*g1.y;
}
void main(){
  vec2 q=vec2(uv.x,1.-uv.y);
  float asp=fr.x/fr.y;
  vec3 a=soft(uv), g1=texture2D(G1,uv).rgb, g2=texture2D(G2,uv).rgb;
  // night air
  float e=clamp(q.y/.645,0.,1.);
  vec3 sky=1.22*mix(vec3(.0040,.0074,.0225),vec3(.0078,.0170,.0420),e*e);
  sky=mix(sky,vec3(.0140,.0340,.0500),pow(e,7.)*.8);
  vec4 mw4=texture2D(M,uv); vec3 mw=mw4.rgb; sky+=mw*mw*.16*(1.-.55*pow(e,5.));
  float yb=.288, yw=mix(.085,.215,smoothstep(.12,.60,q.x)),   // the falloff fans out along the border of the light, so it never draws a level line
     zx=smoothstep(.82,.62,q.x), zy=smoothstep(yb+yw,yb,q.y), zp=smoothstep(.54,.33,q.y);
  float z=mix(zx*zy,zp,fr.z), quiet=exp(-2.0*z), hush=exp(-1.5*mix(zx*smoothstep(.56,.08,q.y),smoothstep(.62,.12,q.y),fr.z));          // quiet behind the title, open below and to the right of it
  vec2 lim=vec2(.05,.16)*a.g+vec2(.42,.70)*exp(-11.*a.g); a.rb=a.rb*lim/(a.rb+lim)+vec2(.020,.050)*a.g;   // green swallows violet; it survives only at the tips
  float mist=.35+1.3*mw4.a;
  vec3 air=g1*.24+g2*.17*mist;
  vec3 c=sky*(1.-.25*clamp(a.g,0.,1.))+a*.86*quiet+air*hush;
  // land
  vec4 m=texture2D(L,uv);
  if(m.a>.002){
    float cov=min(m.a,1.), wet=clamp((m.a-1.)*.5,0.,1.);
    vec3 r=m.rgb/cov; r.xy*=r.xy;
    vec3 far=texture2D(G2,vec2(clamp(uv.x+.05,0.,1.),max(uv.y,.36)+.10)).rgb;
    vec3 lit=far*mix(.36,.50,fr.w)+far.g*vec3(.040,.010,.060)+vec3(.004,.014,.013)*(.5+1.1*fr.w);
    vec3 rock=r.x*vec3(.030,.042,.074)*.62+r.y*lit;
    vec3 hz=mix(sky,vec3(.0100,.0230,.0340),.4)*.9+g2*.20;
    if(wet>.01){                               // the fjord mirrors the sky and the peaks above it
      float dy=max(q.y-.645,0.), rp=(m.r/cov-.5);
      vec2 mu=vec2(uv.x+rp*.010,clamp(.355+dy*1.5+rp*(.012+dy*.35),0.,1.));
      float open=1.-min(texture2D(L,mu).a,1.); vec3 ms=texture2D(G1,mu).rgb*.8+texture2D(G2,mu).rgb*.35;
      vec3 w=mix(vec3(.0016,.0040,.0060),(ms*.62+vec3(.0070,.0150,.0290))*(.72+.9*rp),mix(.16,1.,open)*(.35+.45*exp(-dy*14.))*(1.-.92*smoothstep(.035,.085,dy)));
      rock=mix(rock,w,wet);
    }
    rock=mix(rock,hz,clamp(r.z,0.,1.));
    float dk=mix(1.,mix(.058,.036,fr.z),smoothstep(.60,.72,q.y))*mix(1.,mix(.5,.3,fr.z),smoothstep(.70,1.,q.y));
    c=mix(c,rock*dk,cov);
  }
  // lens
  vec2 k=(q-vec2(.52,.44))*vec2(min(asp,1.6)/1.6,1.);
  c*=1.-.55*smoothstep(.25,1.0,length(k)*1.18);
  // exposure
  c*=mix(1.22,1.90,fr.w*fr.w);
  float Y=dot(c,vec3(.2126,.7152,.0722)), cap=.70*exp(-1.55*z);
  float Yt=cap*(1.-exp(-Y/cap));
  vec3 o=c*(Yt/max(Y,1e-5));
  o=mix(o,1.-exp(-c),.08*(1.-z));
  o=mix(vec3(Yt),o,1.06);
  o=pow(clamp(o,0.,1.),vec3(1./2.2));
  float n1=h1(gl_FragCoord.xy+tick*vec2(37.,17.)), n2=h1(gl_FragCoord.yx+tick*vec2(11.,53.)+91.);
  float gr=(n1+n2-1.);
  o+=gr*(.0075+.012*sqrt(max(Yt,0.)))*(1.-.4*z);
  gl_FragColor=vec4(o,1.);
}`;

  const VS_STAR =
    HEAD +
    `
attribute vec4 a; attribute vec4 b;  // x,y,size,power   phase,rate,temp,-
uniform vec4 fr; uniform float t,px;
varying vec4 c; varying float sz;
void main(){
  vec2 q=vec2(a.x/(fr.x/fr.y)+.5,a.y);
  float tw=1.+(.16+.26*smoothstep(.25,.62,a.y))*(sin(t*b.y+b.x*6.283)*.6+sin(t*b.y*1.73+b.x*17.)*.4);
  float zx=smoothstep(.80,.62,q.x), zy=smoothstep(.45,.30,q.y);
  float z=mix(zx*zy,smoothstep(.50,.34,q.y),fr.z);
  vec3 col=b.z<.5?mix(vec3(1.,.62,.34),vec3(1.,.94,.86),b.z*2.):mix(vec3(1.,.94,.86),vec3(.52,.70,1.),b.z*2.-1.);
  float ext=1.-.72*smoothstep(.42,.64,a.y);
  c=vec4(min(col*a.w*tw*ext*mix(1.,.36,z),vec3(mix(1.,.17,z))),1.);
  sz=max(a.z*px*7.,3.); gl_PointSize=sz;
  gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);
}`;
  const FS_STAR =
    HEAD +
    `
varying vec4 c; varying float sz; uniform sampler2D L,A; uniform vec4 fr;
void main(){
  vec2 d=gl_PointCoord-.5; float r2=dot(d,d)*49.;
  float k=exp(-r2*2.1)+.10*exp(-r2*.42)*smoothstep(12.,6.,r2);
  vec2 u=gl_FragCoord.xy/fr.xy;
  float m=max(1.-texture2D(L,u).a,0.);
  float g=texture2D(A,u).g;
  gl_FragColor=vec4(c.rgb*k*m/(1.+3.5*g),0.);
}`;

  const VS_METEOR =
    "attribute vec2 a;uniform vec4 p;uniform vec3 w;varying vec2 q;void main(){vec2 d=normalize((p.zw-p.xy)*vec2(w.y,1.));vec2 n=vec2(-d.y,d.x)*w.x*a.y/vec2(w.y,1.);vec2 s=mix(p.xy,p.zw,a.x)+n;q=a;gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0.,1.);}";
  const FS_METEOR =
    HEAD +
    "varying vec2 q;uniform float k;void main(){float w=exp(-q.y*q.y*5.);float b=pow(q.x,2.6)*smoothstep(1.,.985,q.x);gl_FragColor=vec4(mix(vec3(.45,.95,.75),vec3(1.),q.x)*w*b*k,0.);}";

  /* ---------- state ------------------------------------------------------- */
  let host = null,
    cv = null,
    gl = null,
    ok = false;
  let P = null,
    tex = {},
    fb = {},
    buf = {},
    HF = null;
  let W = 0,
    H = 0,
    aW = 0,
    aH = 0,
    dpr = 1,
    asp = 1.6,
    portrait = 0;
  let nStars = 0,
    landN = 0,
    landJ = null,
    landRow = 0;
  let level = 0.5,
    target = 0.5,
    vel = 0,
    still = false;
  let clock = 40,
    last = 0,
    raf = 0,
    nap = 0,
    tick = 0,
    lost = false,
    live = false,
    quality = 1,
    slow = 0,
    rsz = 0,
    ref = 0,
    bootMs = 0,
    builds = 0;
  const geo = CURTAINS.map(() => new Float32Array(40));

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, k) => a + (b - a) * k;
  const sstep = (a, b, x) => {
    x = clamp((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
  const rng = s => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ---------- gl helpers -------------------------------------------------- */
  function program(vs, fs, attrs) {
    // start compiling; checked in ready() so the driver can work in parallel
    const p = gl.createProgram(),
      sh = [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ].map(([type, src]) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        return s;
      });
    attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    return { p, sh, u: {} };
  }
  function ready(g) {
    if (!gl.getProgramParameter(g.p, gl.LINK_STATUS))
      throw Error("sky shader: " + (g.sh.map(s => gl.getShaderInfoLog(s)).join(" ") || gl.getProgramInfoLog(g.p)));
    for (let i = gl.getProgramParameter(g.p, gl.ACTIVE_UNIFORMS); i--;) {
      const nm = gl.getActiveUniform(g.p, i).name.replace("[0]", "");
      g.u[nm] = gl.getUniformLocation(g.p, nm);
    }
    g.sh.forEach(s => gl.deleteShader(s));
  }
  function target2D(name, w, h, half) {
    if (tex[name]) gl.deleteTexture(tex[name]);
    if (fb[name]) gl.deleteFramebuffer(fb[name]);
    const t = (tex[name] = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, half && HF ? HF : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = (fb[name] = gl.createFramebuffer());
    f.w = w;
    f.h = h;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }
  function into(name) {
    const f = name ? fb[name] : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.viewport(0, 0, f ? f.w : W, f ? f.h : H);
  }
  function bind(prog, map) {
    let i = 0;
    for (const k in map) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex[map[k]]);
      gl.uniform1i(prog.u[k], i++);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  function attr(i, n, stride, off) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off);
  }
  function quad() {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.quad);
    attr(0, 2, 0, 0);
    gl.disableVertexAttribArray(1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------- fixed resources --------------------------------------------- */
  // tileable ray noise: x runs along the curtain, y is slow evolution. r,g,b,a = fine, mid, broad, finest
  function rayNoise() {
    const w = 1024,
      h = 64,
      d = new Uint8Array(w * h * 4),
      r = rng(2027);
    const octaves = [
      [
        [128, 8, 1],
        [256, 10, 0.8],
      ],
      [
        [34, 5, 1],
        [71, 6, 0.7],
      ],
      [
        [7, 3, 1],
        [15, 4, 0.6],
      ],
      [
        [256, 9, 1],
        [512, 12, 0.8],
      ],
    ];
    octaves.forEach((oct, c) => {
      const v = new Float32Array(w * h);
      let sum = 0;
      for (const [nx, ny, amp] of oct) {
        const g = new Float32Array(nx * ny),
          row = new Float32Array(nx + 1),
          i0 = new Uint16Array(w),
          u = new Float32Array(w);
        sum += amp;
        for (let i = 0; i < g.length; i++) g[i] = r();
        for (let x = 0; x < w; x++) {
          const f = (x / w) * nx,
            i = (i0[x] = f | 0),
            k = f - i;
          u[x] = k * k * (3 - 2 * k);
        }
        for (let y = 0; y < h; y++) {
          const f = (y / h) * ny,
            j = f | 0,
            k = f - j,
            q = k * k * (3 - 2 * k),
            A = (j % ny) * nx,
            B = ((j + 1) % ny) * nx;
          for (let i = 0; i <= nx; i++) row[i] = g[A + (i % nx)] + (g[B + (i % nx)] - g[A + (i % nx)]) * q;
          for (let x = 0, o = y * w; x < w; x++, o++) {
            const i = i0[x];
            v[o] += amp * (row[i] + (row[i + 1] - row[i]) * u[x]);
          }
        }
      }
      for (let i = 0; i < v.length; i++) d[i * 4 + c] = clamp(0.5 + (v[i] / sum - 0.5) * 1.7, 0, 1) * 255;
    });
    const t = (tex.noise = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const an = gl.getExtension("EXT_texture_filter_anisotropic");
    if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }

  function ribbon() {
    const seg = 460,
      lay = 7,
      v = new Float32Array((seg + 1) * 2 * lay * 3),
      ix = new Uint16Array(seg * 6 * lay);
    let o = 0,
      q = 0;
    for (let l = 0; l < lay; l++)
      for (let i = 0; i <= seg; i++) {
        const b = l * (seg + 1) * 2 + i * 2,
          z = [0, -0.5, 0.5, -1, 1, -0.75, 0.75][l];
        v.set([i / seg, 0, z, i / seg, 1, z], o);
        o += 6;
        if (i < seg) {
          ix.set([b, b + 1, b + 2, b + 2, b + 1, b + 3], q);
          q += 6;
        }
      }
    buf.rib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.rib);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    buf.ribI = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.ribI);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    buf.ribN = ix.length;
  }

  function stars() {
    const r = rng(827),
      out = [],
      add = (x, y, s, p, c) => out.push(x, y, s, p, r(), 0.5 + r() * 1.6, c, 0);
    for (let i = 0; i < 2600; i++) {
      let x = (r() - 0.5) * 2.6,
        y = r() * 0.66;
      if (i % 5 < 2) {
        const k = r(),
          g = (r() + r() + r() - 1.5) * 0.22;
        x = mix(0.29, 0.6, k) + g;
        y = k * 0.66 + (r() - 0.5) * 0.08;
        if (y < 0) continue;
      }
      const m = Math.pow(r(), 26),
        k = Math.pow(r(), 5); // few bright, some clear, many faint
      const p = 0.05 + 0.13 * r() + 0.34 * k + 0.8 * m,
        s = 0.7 + 0.3 * k + 0.95 * m;
      add(x, y, s, p, clamp(0.6 + (r() + r() - 1) * 1.0, 0, 1));
    }
    // Karlsvogna (the Big Dipper), where it hangs over Lofoten on winter evenings
    for (const [x, y, p] of [
      [0, 0, 0.95],
      [0.052, 0.034, 0.92],
      [0.095, 0.04, 0.96],
      [0.142, 0.062, 0.62],
      [0.168, 0.118, 0.9],
      [0.246, 0.112, 0.92],
      [0.236, 0.04, 1.1],
    ])
      add(0.4 + x * 1.12, 0.115 + y * 1.12, 1.6, p, 0.66 + r() * 0.2);
    nStars = out.length / 8;
    buf.star = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.star);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
    buf.met = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.met);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  }

  // compile without blocking the page: programs are polled, the picture fades in when they are done
  function build() {
    tex = {};
    fb = {};
    buf = {};
    HF = null;
    P = null;
    live = false;
    const hf = gl.getExtension("OES_texture_half_float");
    if (hf && gl.getExtension("OES_texture_half_float_linear")) {
      gl.getExtension("EXT_color_buffer_half_float");
      gl.getExtension("EXT_float_blend");
      HF = hf.HALF_FLOAT_OES;
      if (!target2D("probe", 4, 4, true)) HF = null;
    }
    if (!HF) throw Error("sky: no half float targets");
    gl.getExtension("OES_standard_derivatives");
    const t0 = performance.now(),
      id = ++builds;
    setTimeout(() => {
      // the page paints first
      if (lost || id !== builds) return;
      try {
        compile(t0);
      } catch (e) {
        fail(e);
      }
    }, 0);
  }
  function fail(e) {
    console.warn(e.message);
    ok = false;
    live = false;
    cv.remove();
  }
  function compile(t0) {
    const par = gl.getExtension("KHR_parallel_shader_compile");
    rayNoise();
    ribbon();
    stars(); // before the compiles: they would take every core
    P = {
      cur: program(VS_CURTAIN, FS_CURTAIN, ["a"]),
      blur: program(VS_QUAD, FS_BLUR, ["a"]),
      milky: program(VS_QUAD, FS_MILKY, ["a"]),
      height: program(VS_QUAD, FS_HEIGHT, ["a"]),
      land: program(VS_QUAD, FS_LAND, ["a"]),
      pic: program(VS_QUAD, FS_PICTURE, ["a"]),
      star: program(VS_STAR, FS_STAR, ["a", "b"]),
      met: program(VS_METEOR, FS_METEOR, ["a"]),
    };
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    buf.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const all = Object.values(P),
      mine = P;
    const wait = () => {
      if (lost || mine !== P) return;
      if (par && all.some(g => !gl.getProgramParameter(g.p, par.COMPLETION_STATUS_KHR)))
        return void setTimeout(wait, 30);
      try {
        all.forEach(ready);
        W = H = 0;
        size();
        live = true;
      } catch (e) {
        fail(e);
        return;
      }
      bootMs = Math.round(performance.now() - t0);
      still ? frame1() : (draw(), go());
      cv.style.opacity = 1;
    };
    setTimeout(wait, 0);
  }

  /* ---------- size dependent resources ------------------------------------ */
  function size() {
    const cw = Math.max(1, host.clientWidth || innerWidth),
      ch = Math.max(1, host.clientHeight || innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (cw * ch))) * quality;
    const w = Math.max(2, Math.round(cw * dpr)),
      h = Math.max(2, Math.round(ch * dpr));
    if (w === W && h === H) return false;
    W = w;
    H = h;
    cv.width = W;
    cv.height = H;
    asp = W / H;
    portrait = 1 - sstep(0.75, 1.15, asp);
    // all fine detail runs up the rays, so spend the pixels on columns, not rows
    const k = Math.min(1, 900 / (cw * 0.625), 640 / (ch * 0.4)) * quality;
    aW = Math.max(2, Math.round(cw * 0.625 * k));
    aH = Math.max(2, Math.round(ch * 0.4 * k));
    target2D("A", aW, aH, true);
    target2D("S", aW, aH, true);
    const s = (n, d) =>
      target2D(n, Math.max(2, Math.round((cw * k) / 2 / d)), Math.max(2, Math.round((ch * k) / 2 / d)), true);
    s("b0", 2);
    s("g1", 4);
    s("g1t", 4);
    s("g2", 10);
    s("g2t", 10);
    target2D("M", Math.max(2, aW), Math.max(2, aH), false);
    target2D("L", W, H, true);
    gl.disable(gl.BLEND);
    into("M");
    gl.useProgram(P.milky.p);
    gl.uniform4f(P.milky.u.fr, asp, portrait * -0.42, 0, 0);
    quad();
    layout();
    startLand();
    return true;
  }

  // frame positions of the curtain borders -> spline points plus a perspective-weighted arc length
  const PITCH = Math.atan((HORIZON - 0.5) / 0.92),
    CAM = { f: 0.92, s: Math.sin(PITCH), c: Math.cos(PITCH) };
  function layout() {
    CURTAINS.forEach((c, i) => {
      let arc = 0,
        px = 0,
        pz = 0;
      for (let k = 0; k < 10; k++) {
        const x =
            mix((c.L[k][0] - 0.5) * 1.6, (c.P[k][0] - 0.5) * Math.min(asp, 0.8), portrait) *
            (c.L[k][0] < 0.2 ? Math.max(1, asp / 1.7) : 1),
          y = 0.5 - mix(c.L[k][1], c.P[k][1], portrait);
        const d = Math.max(y * CAM.c + CAM.f * CAM.s, 0.012),
          X = x / d,
          Z = (CAM.f * CAM.c - y * CAM.s) / d;
        if (k) arc += Math.hypot(X - px, Z - pz) / Math.pow(Math.hypot((X + px) / 2, (Z + pz) / 2), 1.05);
        px = X;
        pz = Z;
        geo[i].set([x, y, arc, 0], k * 4);
      }
    });
  }

  /* ---------- land bake: heights, then one jittered sample at a time, in strips --- */
  const HSTRIPS = 4,
    SHARE = 0.66; // the land never reaches above this share of the frame
  function startLand() {
    const r = rng(5);
    landJ = [[0, 0]];
    for (let i = 1; i < LAND_SAMPLES; i++)
      landJ.push([((i / LAND_SAMPLES + r() * 0.1) % 1) - 0.5, ((i * 0.618034 + r() * 0.1) % 1) - 0.5]);
    landN = 0;
    landRow = 0;
    target2D("D", Math.min(2048, Math.round(W * 1.2)), 2048, true);
    gl.useProgram(P.height.p);
    landUni(P.height);
    gl.enable(gl.SCISSOR_TEST);
    for (let i = 0; i < HSTRIPS; i++) {
      into("D");
      gl.scissor(0, (i * 2048) / HSTRIPS, 2048, 2048 / HSTRIPS);
      quad();
      gl.flush();
    }
    gl.disable(gl.SCISSOR_TEST);
    into("L");
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    landStep(1);
  }
  function landUni(p) {
    gl.uniform4f(p.u.fr, W, H, mix(0.95, 0.66, portrait), HORIZON);
  }
  function landStep(part) {
    if (!landJ || landN >= landJ.length) return false;
    into("L");
    gl.useProgram(P.land.p);
    landUni(P.land);
    bind(P.land, { D: "D" });
    const top = Math.ceil(H * SHARE),
      y0 = Math.round(landRow * top),
      y1 = Math.round((landRow + part) * top);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, y0, W, y1 - y0);
    gl.enable(gl.BLEND);
    gl.blendColor(0, 0, 0, 1 / (landN + 1));
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    gl.uniform2f(P.land.u.jit, landJ[landN][0], landJ[landN][1]);
    quad();
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    landRow += part;
    if (landRow > 0.999) {
      landRow = 0;
      landN++;
    }
    if (landN < landJ.length) return true;
    gl.deleteTexture(tex.D);
    gl.deleteFramebuffer(fb.D);
    delete tex.D;
    delete fb.D;
    return false;
  }

  /* ---------- one frame --------------------------------------------------- */
  function curtains() {
    into("A");
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(P.cur.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const u = P.cur.u;
    bind(P.cur, { N: "noise" });
    gl.uniform4f(u.cam, CAM.f, CAM.s, CAM.c, asp);
    gl.uniform1f(u.t, clock);
    // magnetic zenith: above the frame, right of centre; every ray points at it
    const vx = mix(-0.2, -0.1, portrait),
      vy = 1.55,
      dy = vy * CAM.c + CAM.f * CAM.s,
      dz = CAM.f * CAM.c - vy * CAM.s;
    gl.uniform3f(u.F, vx / dy, 1, dz / dy);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.rib);
    attr(0, 3, 0, 0);
    gl.disableVertexAttribArray(1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.ribI);
    const l = level,
      pts = new Float32Array(40);
    CURTAINS.forEach((c, i) => {
      const g = mix(c.gain[0], c.gain[1], Math.pow(l, 1.6));
      if (g < 0.004) return;
      pts.set(geo[i]);
      for (let k = 0; k < 10; k++) {
        // the whole sheet sways over tens of seconds
        const w = clamp((0.63 - (0.5 - pts[k * 4 + 1])) * 4, 0, 1);
        pts[k * 4] += w * 0.016 * Math.sin(clock * 0.071 + k * 0.9 + c.seed * 9);
        pts[k * 4 + 1] += w * 0.011 * Math.sin(clock * 0.053 + k * 1.3 + c.seed * 21);
      }
      gl.uniform4fv(u.C, pts);
      gl.uniform4f(u.fold, c.fold[0] * mix(0.7, 1.1, l), c.fold[1], c.fold[2] * mix(0.6, 1.1, l), c.fold[3]);
      gl.uniform4f(u.shp, c.thick, mix(c.tall[0], c.tall[1], l), c.seed, c.fall);
      gl.uniform4f(u.pr, g / c.layers, mix(c.ray[0], c.ray[1], l), mix(c.vio[0], c.vio[1], l), l);
      gl.drawElements(gl.TRIANGLES, (buf.ribN * c.layers) / 7, gl.UNSIGNED_SHORT, 0);
    });
    gl.disable(gl.BLEND);
  }
  function blur(from, to, dx, dy) {
    into(to);
    bind(P.blur, { T: from });
    const f = fb[from];
    gl.uniform2f(P.blur.u.d, dx / f.w, dy / f.h);
    quad();
  }
  function glow() {
    gl.useProgram(P.blur.p);
    blur("A", "S", 0.74, 0); // resolve: softens the steps along steep fold edges
    blur("S", "b0", 1, 1);
    blur("b0", "g1t", 1.2, 0);
    blur("g1t", "g1", 0, 1.2);
    blur("g1", "g2t", 1.6, 0);
    blur("g2t", "g2", 0, 1.6);
    for (const r of [2.2, 3.4]) {
      blur("g2", "g2t", r, 0);
      blur("g2t", "g2", 0, r);
    }
  }
  function meteor() {
    // one every 40-90 s, always the same ones at the same clock time
    const slot = Math.floor(clock / 65),
      r = rng(slot * 7919 + 11);
    if (slot < 0) return;
    const t0 = slot * 65 + 12 + r() * 25,
      dur = 0.75 + r() * 0.5,
      k = (clock - t0) / dur;
    if (k < 0 || k > 1.25) return;
    const x = mix(0.66, 0.92, r()),
      y = mix(0.05, 0.2, r()),
      an = mix(0.35, 0.95, r()) * (r() < 0.6 ? 1 : -1),
      len = mix(0.16, 0.3, r());
    const X = x + ((Math.cos(an) * Math.sign(an) * len) / asp) * -1,
      Y = y + Math.abs(Math.sin(an)) * len,
      hd = Math.min(k, 1),
      tl = Math.max(0, k - 0.42);
    gl.useProgram(P.met.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform4f(P.met.u.p, mix(x, X, Math.min(tl, 1)), mix(y, Y, Math.min(tl, 1)), mix(x, X, hd), mix(y, Y, hd));
    gl.uniform3f(P.met.u.w, (1.5 * dpr) / H, asp, 0);
    gl.uniform1f(P.met.u.k, 0.85 * sstep(0, 0.2, k) * sstep(1.25, 0.75, k));
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.met);
    attr(0, 2, 0, 0);
    gl.disableVertexAttribArray(1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }
  function picture() {
    into(null);
    gl.useProgram(P.pic.p);
    bind(P.pic, { A: "S", G1: "g1", G2: "g2", M: "M", L: "L" });
    gl.uniform4f(P.pic.u.fr, W, H, portrait, level);
    gl.uniform1f(P.pic.u.tick, tick % 61);
    gl.uniform2f(P.pic.u.as, aW, aH);
    quad();
    gl.useProgram(P.star.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ONE);
    bind(P.star, { L: "L", A: "S" });
    gl.uniform4f(P.star.u.fr, W, H, portrait, level);
    gl.uniform1f(P.star.u.t, clock);
    gl.uniform1f(P.star.u.px, dpr);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.star);
    attr(0, 4, 32, 0);
    attr(1, 4, 32, 16);
    gl.drawArrays(gl.POINTS, 0, nStars);
    gl.disableVertexAttribArray(1);
    gl.disable(gl.BLEND);
    if (!still) meteor();
  }
  function draw() {
    if (!live || lost) return;
    curtains();
    glow();
    picture();
    tick++;
  }

  /* ---------- loop -------------------------------------------------------- */
  const rest = () => {
    cancelAnimationFrame(raf);
    clearTimeout(nap);
  };
  function loop(now) {
    if (last && now - last < FRAME - 3) {
      raf = requestAnimationFrame(loop);
      return;
    }
    nap = setTimeout(() => {
      raf = requestAnimationFrame(loop);
    }, FRAME - 9); // asleep until just before its next frame: a fast screen would wake it 120 times a second
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    clock += dt;
    // critically damped: settles in about 2.5 s without a kick
    const w = 2.3,
      x = level - target,
      e = Math.exp(-w * dt),
      q = (vel + w * x) * dt;
    vel = (vel - w * q) * e;
    level = clamp(target + (x + q) * e, 0, 1);
    if (landN < LAND_SAMPLES) landStep(1 / 16); // small slices: refining never blocks the page
    draw();
    slow = dt > 0.06 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 90 && quality > 0.6) {
      slow = 0;
      quality *= 0.8;
      size();
    } // a weak GPU gets fewer pixels, not a stutter
  }
  function go() {
    rest();
    raf = 0;
    last = 0;
    if (live && !lost && !still && !document.hidden) raf = requestAnimationFrame(loop);
  }
  function frame1() {
    // the still picture: draw, let the land finish refining, draw the final
    if (!live || lost) return;
    clearTimeout(ref);
    draw();
    if (landN < LAND_SAMPLES)
      ref = setTimeout(function more() {
        if (!still || lost) return;
        landStep(1 / 8) || landN < LAND_SAMPLES ? (ref = setTimeout(more, 16)) : draw();
      }, 12);
  }

  /* ---------- api --------------------------------------------------------- */
  function init(el) {
    if (ok) return true;
    host = el;
    cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;opacity:0;transition:opacity .9s ease-out";
    const o = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    };
    try {
      gl = cv.getContext("webgl", o) || cv.getContext("experimental-webgl", o);
      if (!gl) return false;
      host.appendChild(cv);
      build();
      ok = true;
    } catch (e) {
      console.warn(e.message);
      cv.remove();
      gl = null;
      return (ok = false);
    }
    cv.addEventListener("webglcontextlost", e => {
      e.preventDefault();
      lost = true;
      rest();
    });
    cv.addEventListener("webglcontextrestored", () => {
      lost = false;
      try {
        build();
      } catch (e) {
        ok = false;
        cv.remove();
      }
    });
    const onSize = () => {
      clearTimeout(rsz);
      rsz = setTimeout(() => {
        if (live && !lost && size()) still ? frame1() : draw();
      }, 160);
    };
    addEventListener("resize", onSize);
    if (window.ResizeObserver) new ResizeObserver(onSize).observe(host);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && clock > 1e5) clock %= 65;
      go();
    }); // rewind unseen, float precision
    return true;
  }
  function setLevel(x, instant) {
    target = clamp(+x || 0, 0, 1);
    if (instant || still || !live) {
      level = target;
      vel = 0;
      if (still) frame1();
    }
  }
  function setStill(b) {
    still = !!b;
    if (!live) return;
    if (still) {
      rest();
      raf = 0;
      level = target;
      vel = 0;
      frame1();
    } else go();
  }
  function sample(x = 0.55, y = 0.42) {
    const r = { level, target, time: clock, still, width: W, height: H, bootMs };
    if (!live || lost) return r;
    draw();
    const p = new Uint8Array(4);
    into(null);
    gl.readPixels(
      clamp(Math.round(x * W), 0, W - 1),
      clamp(Math.round((1 - y) * H), 0, H - 1),
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      p,
    );
    r.rgb = [p[0], p[1], p[2]];
    return r;
  }
  // init(host) -> false without WebGL (then use fallbackCSS on the host); the picture fades in once compiled
  // setLevel(0..1, instant)   setStill(bool)   ok   sample(x, y) -> { level, time, bootMs, rgb at that point, ... }
  // names with an underscore are for the test page only
  return {
    init,
    setLevel,
    setStill,
    sample,
    fallbackCSS,
    get ok() {
      return ok && !lost;
    },
    _time(s) {
      clock = s;
      if (still) frame1();
    },
    get _refined() {
      return landN >= LAND_SAMPLES;
    },
    _bench(n = 60) {
      rest();
      while (landStep(1));
      const p = new Uint8Array(4),
        sync = () => {
          into(null);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
        };
      const run = f => {
        sync();
        const t = performance.now();
        for (let i = 0; i < n; i++) {
          f();
          clock += 0.033;
          sync();
        }
        return +((performance.now() - t) / n).toFixed(2);
      };
      const r = {
        size: [W, H],
        aurora: [aW, aH],
        sync: run(() => {}),
        frame: run(draw),
        curtains: run(curtains),
        glow: run(glow),
        picture: run(picture),
      };
      sync();
      let t = performance.now();
      startLand();
      sync();
      r.landSample = +(performance.now() - t).toFixed(1);
      while (landStep(1));
      go();
      return r;
    },
  };
})();
