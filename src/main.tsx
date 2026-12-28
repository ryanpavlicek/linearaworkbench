import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { hydrateLocalState,isLocalStateEnabled } from "./lib/localBridge";
import {initializeStorage} from "./lib/persistence";
import "./styles.css";

async function boot() {
  await initializeStorage();
  const params=new URLSearchParams(window.location.search);
  const custom=params.get("corpus");
  // Resolve the edition before touching any backup, including a localhost bridge.
  const store=custom&&isLocalStateEnabled()?(await import("./store/workbench")).useWorkbench:null;
  if(custom&&store){
    await store.getState().loadCorpusFromCustomUrl(custom,(import.meta.env.BASE_URL||"/")+"corpus/signs.json",{
      script:params.get("script"),customSignsUrl:params.get("signs")
    });
  }
  const localStateInit=store&&!store.getState().loaded?undefined:await hydrateLocalState();
  if(store&&localStateInit?.status==="loaded")store.getState().rehydrateFromStorage();
  const { App } = await import("./App");
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App localStateInit={localStateInit} />
    </StrictMode>,
  );
}

void boot();

// Offline support (production only): the service worker caches the app
// shell, corpus JSON, and fonts after the first visit. Dev stays uncached.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
      .catch(() => {
        // Offline caching is an enhancement; the app works without it.
      });
  });
}
