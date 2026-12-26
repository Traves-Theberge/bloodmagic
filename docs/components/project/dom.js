// Small, single-stroke controls. Visible captions carry the primary actions.
const paths={
  route:"M5 18h9a3.5 3.5 0 0 0 0-7h-4a3 3 0 0 1 0-6h7M4 16a2 2 0 1 0 .1 0M19 3a2 2 0 1 0 .1 0",
  site:"M3 8 12 3l9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9M7 6l9 5v8",
  survey:"M2 19 9 6l4 8 3-5 6 10zM7 10l3 2 2-1",
  log:"M2 12h4l3-8 5 16 3-8h5",
  stack:"m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  up:"m6 14 6-6 6 6",down:"m6 10 6 6 6-6",right:"m10 6 6 6-6 6",
  eye:"M2 12Q12 -2 22 12 12 26 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  hidden:"M3 3l18 18M6 7q-2 1-4 5 5 7 12 6m-4-12q7-1 12 6l-3 4",
  group:"M3 6V4h7l3 3h8v12H3zM3 10h18",
  floor:"m2 12 10-6 10 6-10 6z",grid:"M4 4h16v16H4zM12 4v16M4 12h16",
  cloud:"M4 8h1m6 0h1m6 0h1M7 12h1m7 0h1M4 16h1m6 0h1m6 0h1",
  circle:"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0",
  orbit:"M4 17Q-1 13 9 7q10-5 12 0t-8 10q-8 4-9 0ZM8 4q-3 9 8 16",
  pan:"M4 12h16m-3-3 3 3-3 3M7 9l-3 3 3 3M12 4v16m-3-3 3 3 3-3M9 7l3-3 3 3",
  select:"M6 3v16l4-4 4 7 4-2-4-7h6z",
  note:"M5 10a7 7 0 1 1 14 0q0 4-7 12-7-8-7-12zM10 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  view:"M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M9 12h6m-3-3v6",
  bookmark:"M6 21V3h12v18l-6-5z",save:"M4 21V3h13l4 4v14zM8 3v7h8V3M8 21v-7h9v7",
  undo:"M8 5 3 10l5 5m-5-5h12a5 5 0 0 1 0 10h-5",redo:"m16 5 5 5-5 5m5-5H9a5 5 0 0 0 0 10h5",
  add:"M12 4v16M4 12h16",minus:"M4 12h16",
  export:"M12 16V3M7 8l5-5 5 5M4 14v6h16v-6",
  open:"M3 19V4h7l3 3h7v4M3 19h16l3-8H6z",
  more:"M4 12h2m5 0h2m5 0h2",
  close:"M5 5l14 14M19 5 5 19",
  edit:"m4 16 12-12 4 4-12 12H4zM13 7l4 4",
  play:"M7 4v16l13-8z",pause:"M7 4v16M17 4v16",
  unlink:"M4 4l16 16M4 12l4-4m8 8-4 4a6 6 0 0 1-8-8m9-7 1-1a5 5 0 0 1 7 7l-1 1",
  info:"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 11v6m0-10v1"
};
export function icon(key){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  const path=document.createElementNS(svg.namespaceURI,"path");
  path.setAttribute("d",paths[key]||paths.circle);svg.append(path);return svg;
}
export const $=id=>document.getElementById(id);
export const text=(id,label)=>{$(id).textContent=label};
export function el(tag,css,label){
  const n=document.createElement(tag);
  if(css)n.className=css;
  if(label!=null)n.textContent=label;
  return n;
}
export function button(title,key,body,fn){
  const b=el("button");b.type="button";
  b.title=title;b.setAttribute("aria-label",title);
  if(key)b.append(icon(key));
  if(body)b.append(el("span","",body));
  if(fn)b.onclick=fn;
  return b;
}
export function options(id,rows,value){
  const sel=$(id);
  sel.replaceChildren(...rows.map(([id,label])=>new Option(label,String(id))));
  sel.value=String(value);
}
export function press(id,on){$(id).setAttribute("aria-pressed",String(on))}
export function icons(){
  for(const b of document.querySelectorAll("[data-icon]"))b.prepend(icon(b.dataset.icon));
}
