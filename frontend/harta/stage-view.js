"use strict";

(() => {
  const festivals = {
    "beach-please": { name:"Beach, Please!", place:"Costinești", stage:"Beach, Please! Stage" },
    neversea: { name:"Neversea", place:"Constanța · ediția 2019", stage:"Main Stage" },
  };
  const angles = {
    gold: { file:"front-aproape", label:"Frontal, aproape", note:"Mai puține rânduri în față. Marginile scenei pot ieși din cadru." },
    front: { file:"frontal-general", label:"Frontal, acces general", note:"Încape întreaga scenă. Publicul poate acoperi partea de jos." },
    side: { file:"lateral-general", label:"Lateral, acces general", note:"Vezi scena oblic, cu aripa apropiată mai mare în cadru." },
  };
  const assetBase = new URL("../assets/perspective-preview/",document.currentScript.src);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  function source(festival,angle,extension) {
    return new URL(festival+"-"+angles[angle].file+"."+extension,assetBase).href;
  }

  function loadView(video,festival,angle) {
    video.poster = source(festival,angle,"webp");
    video.src = source(festival,angle,"mp4");
    video.setAttribute("aria-label",angles[angle].label+" · "+festivals[festival].name);
  }

  function release(video) {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  const overlay = document.getElementById("stage-view-overlay");
  let overlayLoaded = false;
  let overlayArrived = false;
  const overlayVideo = overlay?.querySelector("video");
  const overlayPlayback = overlay?.querySelector("button");
  const displayOverlay = () => {
    if (!overlayLoaded || !overlayArrived) return;
    overlay.classList.add("is-visible");
    overlay.inert = false;
    if (!motion.matches && !viewer.open) overlayVideo.play().catch(() => {});
  };
  overlayVideo?.addEventListener("loadeddata",() => { overlayLoaded = true; displayOverlay(); });
  overlayVideo?.addEventListener("error",() => {
    if (overlayVideo.hasAttribute("src")) hideMapView();
  });
  overlayPlayback?.addEventListener("click",() => {
    if (overlayVideo.paused) overlayVideo.play().catch(() => {});
    else overlayVideo.pause();
  });
  for (const event of ["play","pause"]) {
    overlayVideo?.addEventListener(event,() => {
      overlayPlayback.textContent = overlayVideo.paused ? "Redă clipul" : "Pauză";
    });
  }

  function hideMapView() {
    if (!overlay) return;
    overlay.classList.remove("is-visible");
    overlay.inert = true;
    overlayLoaded = false;
    overlayArrived = false;
    if (overlayVideo.hasAttribute("src")) release(overlayVideo);
  }

  function prepareMapView(angle) {
    hideMapView();
    if (!overlay || !angles[angle]) return;
    loadView(overlayVideo,"beach-please",angle);
  }

  function revealMapView(angle) {
    if (!overlay || !angles[angle]) return;
    if (overlayVideo.src!==source("beach-please",angle,"mp4")) prepareMapView(angle);
    overlayArrived = true;
    displayOverlay();
  }

  function mapViewIsRequested() {
    return Boolean(overlayVideo?.hasAttribute("src"));
  }

  const viewer = document.createElement("dialog");
  viewer.className = "stage-view-dialog";
  viewer.setAttribute("aria-labelledby","stage-view-title");
  viewer.innerHTML = `
    <header class="stage-view-header">
      <div><p>Scena principală</p><h2 id="stage-view-title">Cum se vede de aici?</h2></div>
      <button type="button" class="stage-view-close" aria-label="Închide perspectiva">×</button>
    </header>
    <div class="stage-view-festivals" role="group" aria-label="Alege festivalul">
      ${Object.entries(festivals).map(([id,f])=>`<button type="button" data-view-festival="${id}" aria-pressed="false">${f.name}</button>`).join("")}
    </div>
    <div class="stage-view-layout">
      <section class="stage-view-selector" aria-label="Poziții ilustrative în public">
        <p>Alege poziția</p>
        <strong class="stage-view-stage"></strong>
        <div class="stage-view-positions">
          ${Object.entries(angles).map(([id,angle])=>`<button type="button" data-view-angle="${id}" aria-pressed="false"><i aria-hidden="true"></i>${angle.label}</button>`).join("")}
        </div>
      </section>
      <div class="stage-view-content">
        <div class="stage-view-frame">
          <video controls playsinline muted loop preload="auto" aria-label="Vedere simulată din public"></video>
          <p class="stage-view-status" role="status" hidden></p>
        </div>
        <p class="stage-view-note"></p>
      </div>
    </div>`;
  const viewerHost = document.getElementById("m-site") ?? document.body;
  viewerHost.append(viewer);

  const video = viewer.querySelector("video");
  const status = viewer.querySelector(".stage-view-status");
  let festival = "beach-please";
  let angle = "gold";
  let opener = null;

  function selectView() {
    const current = festivals[festival];
    viewer.querySelector(".stage-view-stage").textContent = current.stage;
    viewer.querySelector(".stage-view-note").textContent =
      angles[angle].note+" Simulare AI · "+current.place+".";
    for (const button of viewer.querySelectorAll("[data-view-festival]")) {
      button.setAttribute("aria-pressed",String(button.dataset.viewFestival===festival));
    }
    for (const button of viewer.querySelectorAll("[data-view-angle]")) {
      button.setAttribute("aria-pressed",String(button.dataset.viewAngle===angle));
    }
    status.hidden = true;
    loadView(video,festival,angle);
    if (!motion.matches) video.play().catch(() => {});
  }

  video.addEventListener("error",() => {
    if (!video.hasAttribute("src")) return;
    status.textContent = "Clipul acestei poziții nu poate fi redat.";
    status.hidden = false;
  });

  document.addEventListener("click",event => {
    const trigger = event.target.closest("[data-stage-view]");
    if (!trigger) return;
    opener = trigger;
    festival = Object.hasOwn(festivals,trigger.dataset.stageView) ? trigger.dataset.stageView : "beach-please";
    angle = Object.hasOwn(angles,trigger.dataset.stageAngle) ? trigger.dataset.stageAngle : "gold";
    overlayVideo?.pause();
    if (!viewer.open) viewer.showModal();
    selectView();
  });

  viewer.addEventListener("click",event => {
    const button = event.target.closest("button");
    if (button?.classList.contains("stage-view-close")) return viewer.close();
    if (button?.dataset.viewAngle) angle = button.dataset.viewAngle;
    else if (button?.dataset.viewFestival) festival = button.dataset.viewFestival;
    else return;
    selectView();
  });

  viewer.addEventListener("close",() => {
    release(video);
    if (overlayLoaded && overlayArrived && !motion.matches) overlayVideo.play().catch(() => {});
    opener?.focus({preventScroll:true});
  });

  window.vsStageView = { hasAngle:id=>Object.hasOwn(angles,id), prepareMapView, revealMapView, hideMapView, mapViewIsRequested };
})();
