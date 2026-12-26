import "../components/project/layer-tree.js";
import {workspaceKernel} from "../components/project/kernel.js";
import {createDataset} from "../components/project/model.js";
import {base,sizeCanvas} from "../components/project/view.js";
import {pack} from "../web_blueprint_studio/project.js";
import {station} from "../web_blueprint_studio/station.js";
import {SiteLayer,siteFrame} from "../web_project_studio/site.js";
import {readData,wasm} from "../web_project_studio/sources.js";

export async function mount(stage,{tok},signal){
  // Load the same measured wireframe as the studio. This compact preview
  // needs neither a survey surface nor any local project storage.
  const file=new File([pack(station())],"station.blueprint.json");
  const [module,source]=await Promise.all([
    wasm("../web_map_studio/atlas_workspace.wasm",signal),readData("site",file,signal)
  ]);
  if(signal.aborted)return;
  const kernel=workspaceKernel(module);
  const item=createDataset(1,"site","Cascade 17",{ext:"blueprint.json"},source.doc.levels.map(l=>l.name));
  const rows=item.layers.filter(r=>r.id===2||r.parent===2||r.parent===5);
  const scene=new SiteLayer(kernel);scene.install(source);
  stage.innerHTML=`
    <div class="instrument workspace-preview">
      <div class="signal-head">
        <div><div class="channel">CASCADE 17 &nbsp; / &nbsp; SIX STOREYS</div><h2>Layer tree</h2></div>
        <a class="ghost-btn" href="../web_project_studio/" target="_blank" rel="noopener">Open workspace ↗</a>
      </div>
      <div class="workspace-model">
        <bm-layer-tree aria-label="Building layers"></bm-layer-tree>
        <canvas role="img" aria-label="Building wireframe with devices and doors"></canvas>
      </div>
      <div class="parameter-bank">
        <label class="parameter">Floor spread
          <span class="reading"><output for="floor-gap"></output> m</span>
          <input id="floor-gap" type="range" min="0" max="12" value="3" step="0.25">
        </label>
        <div class="transport"><button class="ghost-btn" data-up>Raise</button><button class="ghost-btn" data-down>Lower</button><button class="ghost-btn" data-reset>Reset</button></div>
      </div>
    </div>`;
  const tree=stage.querySelector("bm-layer-tree"),canvas=stage.querySelector("canvas");
  const slider=stage.querySelector("#floor-gap"),output=stage.querySelector("output");
  tree.style.setProperty("--layer-ink",tok.text);
  tree.style.setProperty("--layer-secondary",tok.text2);
  tree.style.setProperty("--layer-muted",tok.muted);
  tree.style.setProperty("--layer-selected",tok.elevated);
  tree.style.setProperty("--layer-hover",tok.elevated);
  tree.style.setProperty("--layer-accent",tok.accent);
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const c=sizeCanvas(canvas,w,h);
    item.pose.gap=+slider.value;item.pose.tilt=.42;
    slider.style.setProperty("--portion",100*item.pose.gap/12+"%");
    output.textContent=item.pose.gap.toFixed(2);
    const f=siteFrame(source,item.pose,w,h),ctx=scene.begin(f,tree.plan);
    base(c,w,h);
    for(const layer of [...tree.plan].reverse()){
      if(!layer.alpha||layer.role==="folder")continue;
      c.save();c.globalAlpha=layer.alpha;
      scene.draw(c,f,layer,ctx);c.restore();
    }
  }
  function reset(){
    slider.value="3";
    tree.setLayers(kernel,rows,{selected:101,folded:new Set()});
    draw();
  }
  tree.addEventListener("layerchange",draw);
  slider.oninput=draw;
  stage.querySelector("[data-up]").onclick=()=>tree.move(-1);
  stage.querySelector("[data-down]").onclick=()=>tree.move(1);
  stage.querySelector("[data-reset]").onclick=reset;
  reset();
  const observer=new ResizeObserver(draw);observer.observe(canvas);
  return ()=>{observer.disconnect();scene.install(null);kernel.close()};
}
