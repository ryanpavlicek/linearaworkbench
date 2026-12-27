import BlindLab,{TracePreview} from "./BlindLab";
import {crop,type Case} from "./palaeography";
import {rerank,recognition} from "./fusion";
import {useEffect,useMemo,useRef,useState} from "react";
import type {Inscription} from "../lib/types";
import {useWorkbench} from "../store/workbench";
import {siglaUrl,upstreamAsset} from "../lib/helpers";
import {loadJson,saveJson} from "../lib/persistence";
import {bundledEdition,json,Table} from "./common";
import {components,cosine,cluster,describe,readPTM,type Rect} from "./vision";
import {occurrences,sameOccurrence,validate,type Proposal} from "./review";
import {objectId} from "./units";

type Props={rows:Inscription[];focus:Inscription;bundled:boolean};
const key="reading-proposals";
export default function Signs(props:Props){
  const [cases,replace]=useState<Case[]>([]);
  const corpus=useWorkbench(s=>s.corpus.inscriptions);
  const [proposals,store]=useState<Proposal[]>(()=>{
    try{return validate(loadJson(key,[]),corpus)}catch{return []}
  });
  const [message,say]=useState("");
  const edition=props.bundled?bundledEdition:"custom-"+fingerprint(corpus);
  const inScope=useMemo(()=>new Set(props.rows.map(r=>r.id)),[props.rows]);
  function write(list:Proposal[]){
    validate(list,corpus);
    const previous=loadJson<Proposal[]>(key,[]);
    if(JSON.stringify(previous)!==JSON.stringify(proposals)){
      say("Another edit or invalid reading was found. Export reviews before reloading.");return;
    }
    store(list);
    say(saveJson(key,list)?"Review collection saved on this device.":"Storage full. Export your unsaved review collection now.");
  }
  function add(newRows:Proposal[]){
    const combined=[...proposals];
    for(const p of newRows){
      if(combined.some(old=>sameOccurrence(old,p)))throw Error("Duplicate reading from this source. Retain a distinct citation or remove the previous proposal first.");
      combined.push(p);
    }
    write(combined);
  }
  return <>
    <div className="lab-line"><button onClick={()=>json("review",{edition,proposals})}>Export reviews ({proposals.length})</button>
      <label>Import reviews <input type="file" accept=".json" onChange={async e=>{
        const f=e.target.files?.[0];if(!f)return;
        try{
          if(f.size>15000000)throw Error("Review file too large");
          const data=JSON.parse(await f.text());
          if(data.edition!==edition)throw Error("This file belongs to another edition.");
          add(validate(data.proposals,corpus));
        }catch(err){say(String(err))}
      }}/></label></div>
    {message&&<p role="status">{message}</p>}
    <BlindLab cases={cases} replace={replace} rows={corpus} bundled={props.bundled} edition={edition}/>
    <Plate queue={c=>{
      if(cases.length>=60)throw Error("Export this batch before starting a new one.");
      if(cases.some(x=>x.record.id===c.record.id&&x.record.line===c.record.line&&x.record.token===c.record.token&&x.record.position===c.record.position))
        throw Error("This occurrence is already in the batch.");
      replace([...cases,c].sort((a,b)=>a.code.localeCompare(b.code)));
    }} key={props.focus.id} {...props} proposals={proposals.filter(p=>inScope.has(p.id))} save={p=>{try{add([p])}catch(e){say(String(e))}}}/>
    <details><summary>Review and remove saved proposals</summary>
      <Table headers={["Record","Position","Reading","Source","Notes","Edit"]} rows={proposals.map((p,i)=>[
        p.id,[p.line,p.token,p.position].join("."),p.reading,p.source,p.notes,
        <button onClick={()=>{if(window.confirm("Remove this proposal from the local workspace?"))write(proposals.filter((_,j)=>i!==j))}}>Remove</button>])}/>
    </details>
  </>;
}

function fingerprint(rows:Inscription[]){
  let n=2166136261;
  for(const c of JSON.stringify(rows))n=Math.imul(n^c.charCodeAt(0),16777619);
  return (n>>>0).toString(16);
}

function Plate({focus,bundled,rows,proposals,save,queue}:Props&{queue:(c:Case)=>void;proposals:Proposal[];save:(p:Proposal)=>void}){
  const labels=useMemo(()=>occurrences(focus),[focus]);
  const [localImage,loadPlate]=useState<ImageData|null>(null);
  const [index,select]=useState(0),[picture,choose]=useState(0);
  const [ptm,light]=useState<ReturnType<typeof readPTM>|null>(null);
  const [file,local]=useState(""),[angle,azimuth]=useState(45),[lift,elevation]=useState(45);
  const [rect,mark]=useState<Rect|null>(null),[boxes,suggest]=useState<Rect[]>([]);
  const [error,fail]=useState(""),[image,setImage]=useState<ImageData|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null),start=useRef<number[]|null>(null);
  const [source,cite]=useState(""),[reading,read]=useState(""),[variant,setVariant]=useState("");
  const [prob,setProb]=useState(""),[notes,note]=useState("");
  const images=[...(focus.facsimileImages??[]),...(focus.images??[])];
  const name=images[picture]||"",item=labels[index];
  useEffect(()=>{
    setImage(null);mark(null);suggest([]);fail("");
    const c=canvas.current;
    if(!c)return;
    const ctx=c.getContext("2d",{willReadFrequently:true});
    if(!ctx)return;
    ctx.clearRect(0,0,c.width,c.height);
    if(localImage){c.width=localImage.width;c.height=localImage.height;setImage(localImage);return}
    if(ptm){
      c.width=ptm.width;c.height=ptm.height;
      setImage(new ImageData(ptm.render(angle*Math.PI/180,lift*Math.PI/180),c.width,c.height));
      return;
    }
    if(!name||!bundled){fail("No bundled plate. Record textual readings or open a local PTM.");return}
    const img=new Image();
    img.onload=()=>{
      try{
        const k=Math.min(1,1800/Math.max(img.width,img.height));
        c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
        ctx.drawImage(img,0,0,c.width,c.height);
        setImage(ctx.getImageData(0,0,c.width,c.height));
      }catch{fail("This source does not allow pixel inspection. Use a local plate.")}
    };
    img.onerror=()=>fail("Image unavailable in this installation. The source reading is still accessible.");
    img.crossOrigin="anonymous";img.src=upstreamAsset(name);
    return ()=>{img.onload=img.onerror=null};
  },[localImage,name,ptm,angle,lift,bundled]);
  useEffect(()=>{
    if(!image||!canvas.current)return;
    const c=canvas.current,ctx=c.getContext("2d");
    if(!ctx)return;
    ctx.putImageData(image,0,0);
    const box=(r:Rect,color:string)=>{
      ctx.strokeStyle=color;ctx.lineWidth=Math.max(c.width/300,1);
      ctx.strokeRect(r[0]*c.width,r[1]*c.height,r[2]*c.width,r[3]*c.height);
    };
    boxes.forEach(r=>box(r,"#067ade"));
    if(rect)box(rect,"#e54825");
  },[image,rect,boxes]);
  function point(e:React.PointerEvent<HTMLCanvasElement>){
    const b=e.currentTarget.getBoundingClientRect();
    const clamp=(x:number)=>Math.max(0,Math.min(1,x));
    return [clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height)];
  }
  const pixels=useMemo(()=>image&&rect&&rect[2]*image.width>=4&&rect[3]*image.height>=4?crop(image,rect):null,[image,rect]);
  const features=useMemo(()=>image&&rect?describe(image,rect):[],[image,rect]);
  const labeled=proposals.filter(p=>p.features.length===72);
  const clusters=useMemo(()=>cluster(labeled.map(p=>p.features),4),[labeled]);
  const hands=new Map(rows.map(r=>[r.id,r.scribe]));
  const [weight,setWeight]=useState(2);
  const [prior,setPrior]=useState("");
  const [ranked,setRanked]=useState<ReturnType<typeof rerank>>([]);
  const [metric,setMetric]=useState<ReturnType<typeof recognition>|null>(null);
  useEffect(()=>{setRanked([]);setMetric(null)},[index,image,rect,prior,weight,proposals]);
  const matches=labeled.map((p,i)=>({...p,cluster:clusters[i]+1,
    similarity:features.length?cosine(features,p.features):0,
    hand:hands.get(p.id)})).sort((a,b)=>b.similarity-a.similarity);
  const other=matches.find(p=>objectId(p.id,bundled)!==objectId(focus.id,bundled));

  return <>
    <h3>Register a sign on {focus.id}</h3>
    <p>Drag a rectangle over an occurrence, or select a proposed component. The source and your interpretation remain separate. Coordinates are relative to the entire image.</p>
    <div className="lab-grid">
    <article>
      <label>Plate <select value={ptm||localImage?"local":picture} onChange={e=>{loadPlate(null);light(null);choose(Number(e.target.value))}}>
        {images.map((s,i)=><option value={i} key={s+i}>{s.split("/").pop()}</option>)}
        {(ptm||localImage)&&<option value="local">{file}</option>}</select></label>
      <label>Local photograph <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
        const f=e.target.files?.[0];if(!f)return;
        try{
          if(f.size>25000000||!["image/png","image/jpeg","image/webp"].includes(f.type))throw Error("Use a JPEG, PNG or WebP under 25 MB.");
          const bmp=await createImageBitmap(f);
          try{
            const c=document.createElement("canvas"),scale=Math.min(1,2400/Math.max(bmp.width,bmp.height));
            c.width=Math.max(1,Math.round(bmp.width*scale));c.height=Math.max(1,Math.round(bmp.height*scale));
            const ctx=c.getContext("2d")!;ctx.drawImage(bmp,0,0,c.width,c.height);
            light(null);local(f.name);loadPlate(ctx.getImageData(0,0,c.width,c.height));
          }finally{bmp.close()}
        }catch(err){fail(String(err))}
      }}/></label>
      <canvas ref={canvas} aria-label="Mark a sign on the plate" onPointerDown={e=>{
        e.currentTarget.setPointerCapture(e.pointerId);start.current=point(e);
      }} onPointerCancel={()=>{start.current=null}} onPointerUp={e=>{
        if(!start.current||!image)return;
        const [x,y]=start.current,[u,v]=point(e);start.current=null;
        if(Math.abs(x-u)<.003||Math.abs(y-v)<.003){
          mark(boxes.find(([a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h)??null);
        }else mark([Math.min(x,u),Math.min(y,v),Math.abs(x-u),Math.abs(y-v)]);
      }}/>
      <div className="lab-line">
        <button disabled={!image} onClick={()=>{if(image)suggest(components(image))}}>Find components</button>
        <button onClick={()=>{mark(null);suggest([])}}>Clear marks</button>
        {boxes.length>0&&<label>Component <select value={rect?boxes.indexOf(rect):-1} onChange={e=>mark(boxes[+e.target.value]??null)}><option value={-1}>Choose</option>
          {boxes.map((_,i)=><option value={i} key={i}>{i+1}</option>)}</select></label>}
      </div>
      <p>{error}</p>
      <small>{focus.imageRights||"Consult the originating edition"} · {bundled&&<a href={siglaUrl(focus.id)}>Check SigLA</a>}</small>
      <details><summary>Reflectance transformation imaging</summary>
        <p>Choose a local uncompressed PTM 1.2 LRGB file, up to 16 megapixels. No upload.</p>
        <input type="file" accept=".ptm" onChange={async e=>{
          const f=e.target.files?.[0];if(!f)return;
          try{if(f.size>145000000)throw Error("PTM too large");
            loadPlate(null);light(readPTM(new Uint8Array(await f.arrayBuffer())));local(f.name)
          }catch(err){fail(String(err))}
        }}/>
        {ptm&&<><label>Azimuth {angle}° <input type="range" min={0} max={360} value={angle} onChange={e=>azimuth(+e.target.value)}/></label>
          <label>Elevation {lift}° <input type="range" min={0} max={90} value={lift} onChange={e=>elevation(+e.target.value)}/></label></>}
      </details>
    </article>
    <article>
      {item?<><label>Line · token · sign <select value={index} onChange={e=>{select(+e.target.value);read("");mark(null)}}>
        {labels.map((p,i)=><option key={i} value={i}>{[p.line,p.token,p.position].join(".")} · {p.label} · {p.word}</option>)}</select></label>
        <p>{focus.lines[item.line-1]?.join(" ")}</p>
        <p>Source label <b>{item.label}</b> · {rect?rect.map(x=>x.toFixed(3)).join(", "):"Unregistered"}</p>
        <label>Proposed reading <input value={reading} onChange={e=>read(e.target.value)}/></label>
        <label>Variant <input value={variant} onChange={e=>setVariant(e.target.value)}/></label>
        <label>Source or reviewer <input value={source} onChange={e=>cite(e.target.value)}/></label>
        <label>Subjective probability <input type="number" min={0} max={1} step={.05} value={prob} onChange={e=>setProb(e.target.value)}/></label>
        <label>Reasons and alternatives <textarea value={notes} onChange={e=>note(e.target.value)}/></label>
        <button disabled={!prob||+prob<0||+prob>1||!reading.trim()||!source.trim()} onClick={()=>save({
          ...item,source:source.trim(),reading:reading.trim(),variant,notes,probability:+prob,
          image:ptm||localImage?file:name,rect:rect??undefined,features,light:ptm?[angle,lift]:undefined
        })}>Save attributed reading</button>
        {pixels&&<><TracePreview pixels={pixels}/>
        <button disabled={!source.trim()||!features.length||+prob<0||+prob>1} onClick={()=>{
          try{
            queue({code:crypto.randomUUID(),pixels,hand:focus.scribe,record:{
              id:focus.id,line:item.line,token:item.token,position:item.position,
              source:source.trim(),reading:reading.trim()||item.label,notes,variant,probability:prob?+prob:0,
              image:ptm||localImage?file:name,rect:rect!,features,light:ptm?[angle,lift]:undefined
            }});
            fail("Queued for blind review. Save the private key above before leaving.");
          }catch(err){fail(String(err))}
        }}>Queue for blind review</button></>}
      </>:<p>No transcribed positions in this record.</p>}
    </article></div>
    <h3>Reading alternatives</h3>
    <p>Rank the selected position using surrounding signs and registered crops on other objects. Leave alternatives blank for all observed signs, or provide candidate signs and relative priors. Weights are conditional on these choices. Increasing visual weight favors candidates with registered examples.</p>
    <div className="lab-line">
    <label>Sign and weight <input placeholder="KA 2, KU 1" value={prior} onChange={e=>setPrior(e.target.value)}/></label>
    <label>Visual weight {weight}<input type="range" min="0" max="8" step=".5" value={weight} onChange={e=>setWeight(+e.target.value)}/></label>
    <button disabled={!item} onClick={()=>{
      const priors=new Map<string,number>();
      if(prior.trim())for(const entry of prior.trim().split(",")){
        const [x,n]=entry.trim().split(/\s+/);
        if(!x||!(+n>0)||!Number.isFinite(+n)){fail("Supply positive weights for each alternative.");return}
        priors.set(x,+n);
      }
      setRanked(rerank(focus,item.word,item.position-1,rows,bundled,proposals,features,priors,weight));
    }}>Rank alternatives</button></div>
    {ranked.length>0&&<Table headers={["Sign","Prior","Context","Visual","Other objects","Weight"]} rows={ranked.map(x=>[
      x.label,x.prior,x.context?.toFixed(4)??"—",x.visual?.toFixed(3)??"—",x.witnesses,x.weight.toFixed(4)])}/>}
    <h3>Visual parallels</h3>
    <p>Compare gradient histograms from your marked crops. Up to four shape clusters are fitted from the current selection. An ink component may represent part of a sign or several joined strokes.</p>
    {features.length>0&&other&&<p>Nearest other object · {other.id} · {other.reading} · cosine {other.similarity.toFixed(3)}</p>}
    <button disabled={labeled.length<2} onClick={()=>setMetric(recognition(labeled,bundled))}>Test crop recognition</button>
    {metric&&<p>{metric.correct} correct of {metric.eligible} held-out crops. {metric.seen} have their sign represented on another object.</p>}
    <Table headers={["Record","Hand","Reading","Variant","Cluster","Cosine"]} rows={matches.map(p=>[p.id,p.hand||"Unknown",p.reading,p.variant,p.cluster,features.length?p.similarity.toFixed(3):"—"])}/>
  </>;
}
