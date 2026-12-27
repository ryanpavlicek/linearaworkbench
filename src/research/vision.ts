// Bounds are relative to the original full plate. No images are sent to a server.
export type Rect=[number,number,number,number];
export type Raster={data:Uint8ClampedArray;width:number;height:number};
function grey({data,width,height}:Raster){
  const out=new Uint8Array(width*height);
  for(let i=0;i<out.length;i++){
    const k=i*4,alpha=data[k+3]/255;
    out[i]=alpha*(.299*data[k]+.587*data[k+1]+.114*data[k+2])+(1-alpha)*255;
  }
  return out;
}
export function components(img:Raster) {
  const {width:w,height:h}=img;
  const x=grey(img),hist=new Uint32Array(256);
  let all=0;
  for(const i of x){hist[i]++;all+=i}
  let n=0,sum=0,peak=0,t=0;
  for(let i=0;i<255;i++){
    n+=hist[i];sum+=i*hist[i];
    if(!n||n===x.length)continue;
    const variance=n*(x.length-n)*(sum/n-(all-sum)/(x.length-n))**2;
    if(variance>peak){t=i;peak=variance}
  }
  if(!peak)return [];
  const queue=new Int32Array(x.length),out:Rect[]=[];
  for(let i=0;i<x.length;i++){
    if(x[i]>t)continue;
    x[i]=255;queue[0]=i;
    let k=0,len=1,l=w,r=0,a=h,b=0;
    while(k<len){
      const p=queue[k++],u=p%w,v=(p/w)|0;
      l=Math.min(l,u);r=Math.max(r,u);a=Math.min(a,v);b=Math.max(b,v);
      for(let y=Math.max(v-1,0);y<=Math.min(v+1,h-1);y++)for(let z=Math.max(u-1,0);z<=Math.min(u+1,w-1);z++){
        const j=y*w+z;
        if(x[j]<=t){queue[len++]=j;x[j]=255}
      }
    }
    if(len>=8&&b-a>=3&&r-l>=2&&len<x.length*.35)
      out.push([l/w,a/h,(r-l+1)/w,(b-a+1)/h]);
  }
  return out.sort((p,q)=>q[2]*q[3]-p[2]*p[3]).slice(0,300);
}

// Gradient histograms in a 3×3 grid. Return no descriptor for a flat crop.
export function describe(img:Raster,rect:Rect) {
  const a=grey(img),w=img.width,h=img.height;
  const [x,y,r,s]=rect, bins=new Array<number>(72).fill(0);
  for(let j=Math.max(1,Math.floor(y*h));j<Math.min(h-1,(y+s)*h);j++){
    for(let i=Math.max(1,Math.floor(x*w));i<Math.min(w-1,(x+r)*w);i++){
      const p=j*w+i,dx=a[p+1]-a[p-1],dy=a[p+w]-a[p-w];
      const bin=Math.floor((Math.atan2(dy,dx)+Math.PI)*8/Math.PI)%8;
      const u=Math.max(0,Math.min(2,Math.floor((i-x*w)*3/(r*w))));
      const v=Math.max(0,Math.min(2,Math.floor((j-y*h)*3/(s*h))));
      bins[(v*3+u)*8+bin]+=Math.hypot(dx,dy);
    }
  }
  const norm=Math.hypot(...bins);
  return norm?bins.map(n=>n/norm):[];
}
export const cosine=(a:number[],b:number[])=>a.reduce((s,x,i)=>s+x*b[i],0);

export function cluster(features:number[][],k:number) {
  if(!features.length||k<1)return [];
  const centres=[features[0]];
  while(centres.length<Math.min(k,features.length)){
    const similarities=features.map(x=>Math.max(...centres.map(c=>cosine(x,c))));
    const low=Math.min(...similarities);
    if(low>.999999)break;
    centres.push(features[similarities.indexOf(low)]);
  }
  let labels:number[]=[];
  for(let round=0;round<12;round++){
    labels=features.map(x=>{const sims=centres.map(c=>cosine(c,x));return sims.indexOf(Math.max(...sims))});
    centres.forEach((centre,i)=>{
      const group=features.filter((_,j)=>labels[j]===i);
      if(!group.length)return;
      const sum=centre.map((_,col)=>group.reduce((s,x)=>s+x[col],0));
      centres[i]=sum.map(x=>x/(Math.hypot(...sum)||1));
    });
  }
  return labels;
}

// Uncompressed PTM_1.2 LRGB. Six coefficient bytes per pixel followed by RGB,
// both blocks ordered bottom to top. Reject unsupported formats and dimensions.
export function readPTM(bytes:Uint8Array){
  let off=0;
  function line(){
    const end=bytes.indexOf(10,off);
    if(end<0||end-off>250)throw Error("Invalid PTM header");
    const value=new TextDecoder().decode(bytes.subarray(off,end)).trim(); off=end+1;
    return value;
  }
  if(line()!=="PTM_1.2"||line()!=="PTM_FORMAT_LRGB")throw Error("Use an uncompressed PTM 1.2 LRGB file");
  const width=Number(line()),height=Number(line());
  const scale=line().split(/\s+/).map(Number),bias=line().split(/\s+/).map(Number);
  const n=width*height;
  if(![width,height].every(x=>Number.isInteger(x)&&x>0&&x<=8192)||n>16000000||
    [scale,bias].some(row=>row.length!==6||!row.every(Number.isFinite))||bytes.length-off!==9*n)
    throw Error("Invalid PTM dimensions, coefficients or file length");
  return {width,height,render:(angle:number,lift:number)=>{
    const data=new Uint8ClampedArray(4*n);
    const x=Math.cos(angle)*Math.cos(lift),y=Math.sin(angle)*Math.cos(lift);
    const basis=[x*x,y*y,x*y,x,y,1];
    for(let i=0;i<n;i++){
      const output=((height-1-Math.floor(i/width))*width+i%width)*4;
      let v=0;
      for(let k=0;k<6;k++)v+=basis[k]*(bytes[off+6*i+k]-bias[k])*scale[k];
      for(let c=0;c<3;c++)data[output+c]=v*bytes[off+n*6+3*i+c]/255;
      data[output+3]=255;
    }
    return data;
  }};
}
