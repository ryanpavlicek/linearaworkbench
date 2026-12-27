import {calibrate,type Trial} from "./calibration";
self.onmessage=(e:MessageEvent<Trial>)=>{
  try {self.postMessage({result:calibrate(e.data,n=>self.postMessage({n}))})}
  catch(err){self.postMessage({error:String(err)})}
};
