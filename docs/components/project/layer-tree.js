import {button,el,icon} from "./dom.js";
import {visibleRows,moveLayer,dropLayer} from "./tree.js";

const roles={path:"route",network:"route",points:"cloud",slice:"cloud",profile:"log",progress:"select",limits:"select",notes:"note",terrain:"survey",contours:"survey",cloud:"cloud",grid:"grid",floor:"floor",
  sensor:"log",aerial:"floor",strip:"cloud",context:"cloud"};
const css=`
  :host{display:block;overflow:auto;min-width:0;min-height:0;font:500 12px/1.4 var(--bm-ui,system-ui);color:var(--bm-ink,#ebeff1)}
  *{box-sizing:border-box}
  .layer,i,button{display:flex;align-items:center}
  .layer{gap:1px;position:relative;padding:0 10px 0 calc(10px + var(--depth)*var(--layer-indent,15px));color:var(--layer-ink,#c6cfd7);
    background:transparent;width:100%;height:var(--row,31px)}
  button{cursor:pointer;border:0;background:transparent;border-radius:0;justify-content:flex-start;gap:7px;padding:0;
    min-width:0;color:inherit;font:inherit;min-height:26px}
  button:focus-visible{outline:2px solid var(--layer-accent,#8bd7f7);outline-offset:-2px}
  .layer>button:first-child,i,.eye{width:24px;justify-content:center;color:var(--layer-secondary,#a6b4be);flex:none}
  button:disabled{cursor:default;opacity:.52}
  button:not(:disabled):hover{color:var(--layer-accent,#8bd7f7)}
  .eye{margin-left:auto}
  .pick{flex:1}
  .pick[draggable]{cursor:grab}
  .pick[draggable]:active{cursor:grabbing}
  svg{width:15px;height:15px;stroke:currentColor;stroke-width:1.65;stroke-linecap:square;stroke-linejoin:miter;fill:none;flex:none}
  .layer:hover{background:var(--layer-hover,#1a232a)}
  .layer.active{background:var(--layer-selected,#17212a);box-shadow:inset 2px 0 var(--layer-accent,#8bd7f7)}
  .layer.active .pick{color:var(--layer-accent,#c0ebff)}
  .folder .pick{font-weight:600}
  .pick small{font:500 10px/1.3 var(--bm-data,monospace);color:var(--layer-muted,#81919c)}
  .pick span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
  .muted .pick,.muted i,.muted .eye{color:var(--layer-muted,#788893)}
  .layer[data-drop]::after{content:"";position:absolute;background:var(--layer-accent,#8bd7f7);height:2px;left:0;right:0;top:0;pointer-events:none}
  .layer[data-drop=after]::after{top:auto;bottom:0}
  @media(pointer:coarse){.layer{min-height:36px}button{min-height:34px}.eye,.fold,i{min-width:34px}}
`;

// Light data contract, encapsulated DOM. A layer edit emits a new stack.
// Source rows are never modified. The host owns undo, assets and drawing.
export class LayerTree extends HTMLElement{
  constructor(){
    super();
    const root=this.attachShadow({mode:"open"});
    this.list=el("div","rows");this.list.setAttribute("role","group");
    root.append(el("style","",css),this.list);
    this.folded=new Set();
    this.list.onkeydown=e=>{
      const current=e.target.closest(".layer");
      if(!e.altKey||!current||!["ArrowUp","ArrowDown"].includes(e.key))return;
      e.preventDefault();this.move(e.key==="ArrowUp"?-1:1,Number(current.dataset.layer));
    };
    this.list.ondragend=()=>{this.dragging=null;this.clearDrop()};
  }
  setLayers(kernel,rows,{selected=this.selected,unavailable=[],folded=this.folded}={}){
    const plan=kernel.compose(rows);
    this.kernel=kernel;
    this.rows=rows.map(r=>({...r}));this.plan=plan;
    this.unavailable=new Set(unavailable);
    this.folded=folded;
    this.selected=plan.some(r=>r.id===selected)?selected:plan[0].id;
    this.dragging=null;this.render();
  }
  get layers(){return this.rows?.map(r=>({...r}))||[]}
  select(id){
    if(!this.plan?.some(r=>r.id===id))return false;
    this.selected=id;this.render();
    this.dispatchEvent(new CustomEvent("layerselect",{detail:{id},bubbles:true,composed:true}));
    return true;
  }
  changed(rows,id,kind){
    this.setLayers(this.kernel,rows,{selected:id,unavailable:this.unavailable});
    this.dispatchEvent(new CustomEvent("layerchange",{detail:{id,kind,layers:this.layers},bubbles:true,composed:true}));
  }
  move(direction,id=this.selected){
    if(!this.plan)return false;
    const rows=this.layers,index=this.plan.findIndex(r=>r.id===id);
    if(!moveLayer(rows,this.plan,index,direction))return false;
    this.changed(rows,id,"move");this.reveal();return true;
  }
  reveal(){
    const row=this.list.querySelector(".active");
    if(!row)return;
    const a=row.getBoundingClientRect(),b=this.getBoundingClientRect();
    if(a.top<b.top)this.scrollTop-=b.top-a.top;
    if(a.bottom>b.bottom)this.scrollTop+=a.bottom-b.bottom;
  }
  clearDrop(){this.list.querySelector("[data-drop]")?.removeAttribute("data-drop")}
  allowDrag(pick,row,r){
    pick.draggable=true;
    pick.ondragstart=e=>{
      this.dragging=r;
      e.dataTransfer.effectAllowed="move";
      e.dataTransfer.setData("text/plain",String(r.id));
    };
    const valid=()=>this.dragging&&this.dragging.id!==r.id&&this.dragging.parent===r.parent;
    const below=e=>e.clientY>row.getBoundingClientRect().top+row.clientHeight*.5;
    row.ondragover=e=>{
      this.clearDrop();
      if(!valid())return;
      e.preventDefault();e.dataTransfer.dropEffect="move";
      row.dataset.drop=below(e)?"after":"before";
    };
    row.ondragleave=()=>row.removeAttribute("data-drop");
    row.ondrop=e=>{
      this.clearDrop();
      if(!valid())return;
      e.preventDefault();
      const id=this.dragging.id,rows=this.layers;
      this.dragging=null;
      if(dropLayer(rows,this.plan,id,r.id,below(e)))this.changed(rows,id,"move");
    };
  }
  render(){
    const focus=this.shadowRoot.activeElement;
    const prior=focus?.closest(".layer")?.dataset.layer,part=focus?.className;
    const top=this.scrollTop;
    const content=document.createDocumentFragment();
    for(const i of visibleRows(this.plan,this.folded)){
      const r=this.plan[i],row=el("div","layer"),available=!this.unavailable.has(r.id);
      const folder=r.role==="folder",collapsed=this.folded.has(r.id);
      row.dataset.layer=r.id;row.style.setProperty("--depth",r.depth);
      row.classList.toggle("active",r.id===this.selected);
      row.classList.toggle("muted",!r.alpha||!available);
      if(folder){
        row.classList.add("folder");
        const fold=button((collapsed?"Expand ":"Collapse ")+r.name,collapsed?"right":"down",null,()=>{
          if(collapsed)this.folded.delete(r.id);else this.folded.add(r.id);
          this.render();
        });
        fold.className="fold";fold.setAttribute("aria-expanded",String(!collapsed));row.append(fold);
      }else{
        const mark=el("i");
        mark.append(icon(Object.hasOwn(roles,r.role)?roles[r.role]:"circle"));row.append(mark);
      }
      const pick=button("Select "+r.name,null,r.name,()=>this.select(r.id));
      pick.title=r.name+" · Drag or press Alt + ↑ / ↓ to reorder";
      pick.className="pick";pick.setAttribute("aria-current",String(r.id===this.selected));
      if(r.role==="floor"&&Number.isInteger(r.level))pick.prepend(el("small","","L"+String(r.level+1).padStart(2,"0")));
      const toggle=button((r.visible?"Hide ":"Show ")+r.name,r.visible?"eye":"hidden",null,()=>{
        const rows=this.layers;rows[i].visible=!r.visible;this.changed(rows,r.id,"visibility");
      });
      toggle.className="eye";toggle.setAttribute("aria-pressed",String(r.visible));
      if(!available){toggle.disabled=true;row.title="No data for this layer."}
      else if(!r.alpha&&r.visible)row.title="Hidden by a folder or zero opacity.";
      this.allowDrag(pick,row,r);
      row.append(pick,toggle);content.append(row);
    }
    this.list.replaceChildren(content);
    this.scrollTop=top;
    if(prior&&["fold","pick","eye"].includes(part)){
      this.list.querySelector('[data-layer="'+prior+'"] .'+part)?.focus({preventScroll:true});
    }
  }
}
if(!customElements.get("bm-layer-tree"))customElements.define("bm-layer-tree",LayerTree);
