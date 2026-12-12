"use strict";

/* Multilaterare 3D ponderată, exclusiv laborator. Distanțele trebuie măsurate de hardware calibrat înainte de folosirea reală. */
const vsSosLab=(()=>{
  const solve3=(matrix,rhs)=>{
    const a=matrix.map((row,i)=>[...row,rhs[i]]);
    for(let i=0;i<3;i++){
      let p=i;for(let j=i+1;j<3;j++)if(Math.abs(a[j][i])>Math.abs(a[p][i]))p=j;
      if(Math.abs(a[p][i])<1e-9)return null;[a[i],a[p]]=[a[p],a[i]];
      const scale=a[i][i];for(let j=i;j<4;j++)a[i][j]/=scale;
      for(let r=0;r<3;r++)if(r!==i){const k=a[r][i];for(let j=i;j<4;j++)a[r][j]-=k*a[i][j];}
    }
    return a.map(row=>row[3]);
  };
  const range=(p,a)=>Math.hypot(p[0]-a.x,p[1]-a.y,p[2]-a.z);
  function system(rows){const a=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];for(const {v,e,w} of rows)for(let i=0;i<3;i++){b[i]+=v[i]*e*w;for(let j=0;j<3;j++)a[i][j]+=v[i]*v[j]*w;}return {a,b};}
  function estimate(anchors){
    if(!Array.isArray(anchors)||anchors.length<4||anchors.length>30||anchors.some(a=>![a.x,a.y,a.z,a.distance,a.sigma].every(Number.isFinite)||a.distance<=0||a.sigma<=0))return {ok:false,reason:"measurements"};
    const first=anchors[0],norm=a=>a.x*a.x+a.y*a.y+a.z*a.z;
    const rows=anchors.slice(1).map(a=>({v:[2*(a.x-first.x),2*(a.y-first.y),2*(a.z-first.z)],e:norm(a)-norm(first)+first.distance**2-a.distance**2,w:1/(a.sigma**2+first.sigma**2)}));
    const linear=system(rows);let p=solve3(linear.a,linear.b);if(!p)return {ok:false,reason:"geometry"};
    for(let iteration=0;iteration<25;iteration++){
      const jac=anchors.map(a=>{const d=Math.max(.0001,range(p,a));return {v:[(p[0]-a.x)/d,(p[1]-a.y)/d,(p[2]-a.z)/d],e:a.distance-d,w:1/a.sigma**2};});
      const s=system(jac),delta=solve3(s.a,s.b);if(!delta)return {ok:false,reason:"geometry"};
      p=p.map((v,i)=>v+delta[i]);if(!p.every(Number.isFinite))return {ok:false,reason:"numerical"};if(Math.hypot(...delta)<.00001)break;
    }
    const residual=Math.sqrt(anchors.reduce((sum,a)=>sum+(range(p,a)-a.distance)**2,0)/anchors.length);
    return {ok:true,position:{x:p[0],y:p[1],z:p[2]},residual,anchors:anchors.length};
  }
  function demo(){const truth=[18,21,1.4], locations=[[0,0,2],[42,0,3],[0,43,4],[42,43,8],[20,15,12]], noise=[.15,-.09,.12,-.11,.07];
    const anchors=locations.map(([x,y,z],i)=>({x,y,z,sigma:.2,distance:range(truth,{x,y,z})+noise[i]})), result=estimate(anchors);
    return {...result,source:"synthetic",truth: {x:truth[0],y:truth[1],z:truth[2]},error:result.ok?Math.hypot(result.position.x-truth[0],result.position.y-truth[1],result.position.z-truth[2]):null};}
  return {estimate,demo};
})();
if(typeof module!=="undefined")module.exports=vsSosLab;
