import {evaluate} from "./correspondence";
self.onmessage=e=>{
  const {rows,query,year,role,morph,loan}=e.data;
  self.postMessage(evaluate(rows,query,year,role,morph,loan,271828));
};
