/* Mktradehome BMW-inspired cabin themes. Presentation only; trading logic is untouched. */
(()=> {
  const presets = {
    cognac:{name:"Cognac & Black",bg:"#100d0b",panel:"#211711",card:"#241a14",line:"#9b6845",accent:"#c58a5a",text:"#f5e9df",muted:"#c6aa96",button:"#80502f",status:"#302116"},
    ivory:{name:"Ivory & Black",bg:"#171614",panel:"#f0e8d8",card:"#e9dfcc",line:"#b8a98e",accent:"#8b6b3f",text:"#211d18",muted:"#62594e",button:"#292622",status:"#ddd0b9"},
    red:{name:"Black & Red",bg:"#090909",panel:"#171717",card:"#1d1b1b",line:"#713131",accent:"#d64a45",text:"#f5eeee",muted:"#c1b1b1",button:"#8f2929",status:"#2a1717"},
    navy:{name:"Midnight Blue",bg:"#07101b",panel:"#101d2c",card:"#132438",line:"#345a7b",accent:"#8db9df",text:"#edf5fc",muted:"#a9bfd3",button:"#244d70",status:"#172d42"},
    black:{name:"Full Black",bg:"#050505",panel:"#101010",card:"#151515",line:"#383838",accent:"#d0d0d0",text:"#f4f4f4",muted:"#aaa",button:"#333333",status:"#202020"}
  };
  const key="mktradehome_dashboard_theme_v1";
  const style=document.createElement("style");
  style.id="mkCabinThemeStyles";
  style.textContent=`
    body.mk-cabin-theme{background-color:var(--mk-bg)!important;color:var(--mk-text)!important;background-image:none!important}
    body.mk-cabin-theme h1,body.mk-cabin-theme h2,body.mk-cabin-theme h3{color:var(--mk-accent)!important}
    body.mk-cabin-theme p,body.mk-cabin-theme .small,body.mk-cabin-theme .muted{color:var(--mk-muted)!important}
    body.mk-cabin-theme .card,body.mk-cabin-theme #mkNotifyCard{background:var(--mk-card)!important;border-color:var(--mk-line)!important;color:var(--mk-text)!important}
    body.mk-cabin-theme input,body.mk-cabin-theme select,body.mk-cabin-theme textarea{background:var(--mk-panel)!important;color:var(--mk-text)!important;border-color:var(--mk-line)!important}
    body.mk-cabin-theme button{background:var(--mk-button)!important;color:#fff!important}
    body.mk-cabin-theme button.secondary{background:var(--mk-panel)!important;color:var(--mk-text)!important;border:1px solid var(--mk-line)!important}
    body.mk-cabin-theme .status,body.mk-cabin-theme .marketbox,body.mk-cabin-theme .mkNotifyItem{background:var(--mk-status)!important;color:var(--mk-text)!important;border-color:var(--mk-line)!important}
    body.mk-cabin-theme .page-nav button{border:1px solid var(--mk-line)!important}
    #mkCabinThemes{border:1px solid var(--mk-line);background:var(--mk-card);border-radius:13px;padding:14px;margin:0 0 14px}
    #mkCabinThemes h2{margin:0 0 5px;color:var(--mk-accent)}
    #mkCabinThemes p{margin-bottom:10px}
    .mk-cabin-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:9px}
    .mk-cabin-choice{display:flex;align-items:center;gap:9px;text-align:left!important;margin:0!important;padding:10px!important;border:1px solid var(--mk-line)!important;border-radius:10px!important;background:var(--mk-panel)!important;color:var(--mk-text)!important}
    .mk-cabin-swatch{width:30px;height:30px;flex:0 0 30px;border-radius:50%;border:2px solid #ffffff55;background:linear-gradient(135deg,var(--sw1) 0 50%,var(--sw2) 50%)}
    .mk-cabin-choice[aria-pressed="true"]{outline:2px solid var(--mk-accent);outline-offset:1px}
    #mkCabinThemes .mk-cabin-note{font-size:11px;margin-top:9px;color:var(--mk-muted)}
  `;
  document.head.appendChild(style);
  const apply=(id)=>{
    const p=presets[id]||presets.cognac;
    const root=document.body;
    root.classList.add("mk-cabin-theme");
    Object.entries({bg:p.bg,panel:p.panel,card:p.card,line:p.line,accent:p.accent,text:p.text,muted:p.muted,button:p.button,status:p.status}).forEach(([k,v])=>root.style.setProperty("--mk-"+k,v));
    document.querySelectorAll(".mk-cabin-choice").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.theme===id)));
    try{localStorage.setItem(key,id)}catch(_){}
  };
  const mount=()=>{
    const dashboard=document.getElementById("dashboard");
    const track=document.getElementById("pagesTrack");
    if(!dashboard||!track||document.getElementById("mkCabinThemes"))return;
    const panel=document.createElement("section");
    panel.id="mkCabinThemes";
    panel.innerHTML='<h2>BMW Interior Design · Dashboard Themes</h2><p>Choose the cabin colour mood for your Mktradehome dashboard. Your choice stays saved on this device.</p><div class="mk-cabin-options"></div><div class="mk-cabin-note">Inspired by BMW interior colour combinations; independent Mktradehome styling.</div>';
    const options=panel.querySelector(".mk-cabin-options");
    const swatches={cognac:["#211711","#c58a5a"],ivory:["#f0e8d8","#292622"],red:["#171717","#d64a45"],navy:["#101d2c","#8db9df"],black:["#050505","#d0d0d0"]};
    Object.entries(presets).forEach(([id,p])=>{
      const b=document.createElement("button");b.type="button";b.className="mk-cabin-choice";b.dataset.theme=id;
      b.innerHTML='<span class="mk-cabin-swatch" style="--sw1:'+swatches[id][0]+';--sw2:'+swatches[id][1]+'"></span><span>'+p.name+'</span>';
      b.addEventListener("click",()=>apply(id));options.appendChild(b);
    });
    dashboard.insertBefore(panel,track);
    let saved="cognac";try{saved=localStorage.getItem(key)||saved}catch(_){}
    apply(saved);
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount);else mount();
  const observer=new MutationObserver(mount);observer.observe(document.body,{childList:true,subtree:true});
})();