"use strict";

/* Marker WebXR ancorat relativ la sesiunea camerei. NU este calibrare geografică sau ghidare reală la prieteni. */
const vsWebXRRadar=(()=>{
  let active=null;
  function anchor(matrix,distance=2){const out=new Float32Array(matrix);for(let i=0;i<3;i++)out[12+i]-=distance*out[8+i];return out;}
  async function supported(){try{return Boolean(window.isSecureContext&&navigator.xr&&await navigator.xr.isSessionSupported("immersive-ar"));}catch{return false;}}
  function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error("Randarea AR nu este disponibilă.");return s;}
  function overlay(label){
    const root=document.createElement("div");root.className="vs-xr-overlay";root.style.cssText="position:fixed;inset:0;z-index:100000;pointer-events:none;display:flex;align-items:flex-end;padding:24px;";
    const box=document.createElement("div");box.style.cssText="width:100%;max-width:560px;background:#120d1be8;color:white;border:1px solid #ffffff55;border-radius:16px;padding:16px;pointer-events:auto;font:16px system-ui;";
    const title=document.createElement("strong");title.textContent=label;const p=document.createElement("p");p.textContent="Marcaj demonstrativ AR. Nu indică poziția reală a prietenului.";
    const button=document.createElement("button");button.type="button";button.className="m-btn";button.textContent="Închide AR";button.addEventListener("click",()=>active?.end().catch(()=>{}));
    box.append(title,p,button);root.append(box);document.body.append(root);return root;
  }
  async function start(label="Reper de festival"){
    if(active)throw new Error("Sesiunea AR este deja pornită.");
    if(!window.isSecureContext||!navigator.xr||typeof XRWebGLLayer==="undefined")throw new Error("WebXR AR nu este disponibil pe acest dispozitiv.");
    const dom=overlay(String(label).slice(0,100));let session=null;
    try{
      session=await navigator.xr.requestSession("immersive-ar",{requiredFeatures:["local"],optionalFeatures:["dom-overlay"],domOverlay:{root:dom}});active=session;
      session.addEventListener("end",()=>{active=null;dom.remove();},{once:true});
      const gl=document.createElement("canvas").getContext("webgl",{xrCompatible:true,alpha:true,antialias:true});
      if(!gl)throw new Error("WebGL indisponibil.");if(gl.makeXRCompatible)await gl.makeXRCompatible();
      const p=gl.createProgram();gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,"attribute vec3 a;uniform mat4 projection,view,model;void main(){gl_Position=projection*view*model*vec4(a,1.0);}"));
      gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,"precision mediump float;void main(){gl_FragColor=vec4(.78,.99,.36,.95);}"));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error("Shader AR indisponibil.");
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      const vertices=new Float32Array([0,.26,0,-.18,.02,0,.18,.02,0, -.18,.02,0,.18,.02,0,0,-.22,0]);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      const loc=gl.getAttribLocation(p,"a"),u={projection:gl.getUniformLocation(p,"projection"),view:gl.getUniformLocation(p,"view"),model:gl.getUniformLocation(p,"model")};
      session.updateRenderState({baseLayer:new XRWebGLLayer(session,gl)});const space=await session.requestReferenceSpace("local");let model=null;
      function frame(_,xrFrame){if(active!==session)return;session.requestAnimationFrame(frame);const pose=xrFrame.getViewerPose(space),layer=session.renderState.baseLayer;if(!pose||!layer)return;
        if(!model)model=anchor(pose.transform.matrix);gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(p);gl.enable(gl.DEPTH_TEST);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);gl.uniformMatrix4fv(u.model,false,model);
        for(const view of pose.views){const vp=layer.getViewport(view);gl.viewport(vp.x,vp.y,vp.width,vp.height);gl.uniformMatrix4fv(u.projection,false,view.projectionMatrix);gl.uniformMatrix4fv(u.view,false,view.transform.inverse.matrix);gl.drawArrays(gl.TRIANGLES,0,6);}
      }
      session.requestAnimationFrame(frame);return true;
    }catch(error){if(session)await session.end().catch(()=>{});active=null;dom.remove();throw error;}
  }
  return {start,supported,anchor};
})();
if(typeof module!=="undefined")module.exports=vsWebXRRadar;
