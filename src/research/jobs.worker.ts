import {execute} from "./jobs";
self.onmessage=e=>self.postMessage(execute(e.data));
