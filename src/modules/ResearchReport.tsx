import { useEffect, useMemo, useRef, useState } from "react";
import { useWorkbench } from "../store/workbench";
import { downloadFile, upstreamAsset } from "../lib/helpers";
import { KEYS, loadJson, saveJson } from "../lib/persistence";
import type { Inscription } from "../lib/types";
import { noteRefs as parseNoteRefs } from "../lib/notes";
import { CITATION_STYLE_LABEL, DEFAULT_CITATION_OPTIONS, type CitationStyle } from "../lib/citations";
import { type Section, SECTION_LABEL, type ImageShow, type ReportBlock, type CollImgMode, type ReportConfig, sectionItems, defaultConfig, type ReportData, rid, type ReportImage, buildMarkdown, buildHtmlReport } from "./reportFormat";

// Fetch the self-hosted Noto Sans Linear A woff2 and return an @font-face rule
// with base64-embedded data so exported HTML renders glyphs offline without
// contacting any external font CDN.
async function linearAFontFace(): Promise<string | null> {
  try {
    const base = import.meta.env.BASE_URL || "/";
    const fontRes = await fetch(`${base}fonts/noto-sans-linear-a-linear-a-400.woff2`);
    if (!fontRes.ok) return null;
    const blob = await fontRes.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const r = new FileReader();
      r.onloadend = () =>
        resolve(typeof r.result === "string" ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
    if (!dataUrl || !dataUrl.startsWith("data:")) return null;
    return `@font-face { font-family: 'Noto Sans Linear A'; font-style: normal; font-weight: 400; font-display: swap; src: url(${dataUrl}) format('woff2'); }`;
  } catch {
    return null;
  }
}

async function imageToDataUrl(path: string): Promise<string | null> {
  try {
    const res = await fetch(upstreamAsset(path));
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onloadend = () =>
        resolve(typeof r.result === "string" ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export default function ResearchReport() {
  const annotations = useWorkbench((s) => s.annotations);
  const hypotheses = useWorkbench((s) => s.savedHypotheses);
  const collections = useWorkbench((s) => s.collections);
  const tabletCategories = useWorkbench((s) => s.tabletCategories);
  const findings = useWorkbench((s) => s.findings);
  const notes = useWorkbench((s) => s.notes);
  const byId = useWorkbench((s) => s.corpus.byId);
  const wordIndex = useWorkbench((s) => s.corpus.wordIndex);
  const hyp = useWorkbench((s) => s.hypothesis);
  const corpusProvenance = useWorkbench((s) => s.corpusProvenance);
  const toast = useWorkbench((s) => s.toast_show);

  const [cfg, setCfg] = useState<ReportConfig>(() => {
    const loaded = loadJson<ReportConfig | null>(KEYS.reportLayout, null);
    if (loaded && Array.isArray(loaded.blocks)) return loaded;
    return defaultConfig();
  });
  const [busy, setBusy] = useState(false);

  const lastSavedCfgRef = useRef(cfg);
  useEffect(() => {
    if (Object.is(lastSavedCfgRef.current, cfg)) return;
    lastSavedCfgRef.current = cfg;
    saveJson(KEYS.reportLayout, cfg);
  }, [cfg]);

  const data: ReportData = useMemo(
    () => ({
      annotations,
      hypotheses,
      collections,
      tabletCategories,
      findings,
      notes,
      byId,
      wordIndex,
      hyp,
      corpusProvenance,
    }),
    [
      annotations,
      hypotheses,
      collections,
      tabletCategories,
      findings,
      notes,
      byId,
      wordIndex,
      hyp,
      corpusProvenance,
    ],
  );

  const counts: Record<Section, number> = {
    annotations: annotations.length,
    hypotheses: hypotheses.length,
    collections: collections.length,
    findings: findings.length,
    reclassified: Object.keys(tabletCategories).length,
  };

  const markdown = useMemo(() => buildMarkdown(data, cfg), [data, cfg]);

  // Which section block's per-item curation checklist is open.
  const [curating, setCurating] = useState<string | null>(null);

  // ── block ops ──────────────────────────────────────────────────────────
  const setBlocks = (fn: (b: ReportBlock[]) => ReportBlock[]) =>
    setCfg((c) => ({ ...c, blocks: fn(c.blocks) }));
  const move = (bid: string, dir: -1 | 1) =>
    setBlocks((blocks) => {
      const i = blocks.findIndex((b) => b.bid === bid);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= blocks.length) return blocks;
      const next = [...blocks];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const update = (bid: string, patch: Partial<ReportBlock>) =>
    setBlocks((blocks) =>
      blocks.map((b) => (b.bid === bid ? ({ ...b, ...patch } as ReportBlock) : b)),
    );
  const remove = (bid: string) =>
    setBlocks((blocks) => blocks.filter((b) => b.bid !== bid));
  const addText = () =>
    setBlocks((b) => [
      ...b,
      { kind: "text", bid: rid(), heading: "Note", body: "" },
    ]);
  const addImage = () =>
    setBlocks((b) => [
      ...b,
      { kind: "image", bid: rid(), inscriptionId: "", caption: "", show: "both" },
    ]);
  const addNote = () =>
    setBlocks((b) => [
      ...b,
      { kind: "note", bid: rid(), noteId: notes[0]?.id ?? "" },
    ]);
  const addCitation = () =>
    setBlocks((b) => [
      ...b,
      {
        kind: "citation",
        bid: rid(),
        heading: "References",
        ...DEFAULT_CITATION_OPTIONS,
      },
    ]);

  // Resolve every image referenced by the report (image blocks + collection
  // tablets) using a caller-supplied `ref` function — which turns a corpus
  // image path into either a base64 data URI (single-file HTML) or a relative
  // path inside a zip (and stashes the binary). Returns the two image maps.
  async function gatherImages(ref: (path: string) => Promise<string | null>) {
    const images = new Map<string, ReportImage>();
    const insImages = new Map<string, { facsimile?: string; photo?: string }>();
    const want = (
      show: ImageShow | CollImgMode,
      kind: "facsimile" | "photo",
    ) => show === kind || show === "both";

    for (const b of cfg.blocks) {
      if (b.kind !== "image" || !b.inscriptionId) continue;
      const ins = byId.get(b.inscriptionId);
      if (!ins) continue;
      const facsimile =
        want(b.show, "facsimile") && ins.facsimileImages[0]
          ? ((await ref(ins.facsimileImages[0])) ?? undefined)
          : undefined;
      const photo =
        want(b.show, "photo") && ins.images[0]
          ? ((await ref(ins.images[0])) ?? undefined)
          : undefined;
      if (facsimile || photo)
        images.set(b.bid, {
          id: ins.id,
          site: ins.site,
          context: ins.context,
          show: b.show,
          caption: b.caption,
          facsimile,
          photo,
        });
    }

    const mode: CollImgMode = cfg.collectionImageMode ?? "facsimile";
    if (mode !== "off") {
      const colIns = new Set<string>();
      for (const c of collections)
        for (const it of c.items)
          if (it.kind === "inscription") colIns.add(it.value);
      for (const id of [...colIns].slice(0, 60)) {
        const ins = byId.get(id);
        if (!ins) continue;
        const facsimile =
          want(mode, "facsimile") && ins.facsimileImages[0]
            ? ((await ref(ins.facsimileImages[0])) ?? undefined)
            : undefined;
        const photo =
          want(mode, "photo") && ins.images[0]
            ? ((await ref(ins.images[0])) ?? undefined)
            : undefined;
        if (facsimile || photo) insImages.set(id, { facsimile, photo });
      }
    }
    return { images, insImages };
  }

  function plateCount(
    images: Map<string, ReportImage>,
    insImages: Map<string, { facsimile?: string; photo?: string }>,
  ) {
    let n = 0;
    for (const im of images.values()) n += (im.facsimile ? 1 : 0) + (im.photo ? 1 : 0);
    for (const im of insImages.values())
      n += (im.facsimile ? 1 : 0) + (im.photo ? 1 : 0);
    return n;
  }

  async function exportHtml() {
    setBusy(true);
    try {
      const { images, insImages } = await gatherImages(imageToDataUrl);
      const fontFace = await linearAFontFace();
      const html = buildHtmlReport(data, cfg, images, insImages, fontFace);
      downloadFile("linear_a_research_report.html", html, "text/html");
      const plates = plateCount(images, insImages);
      toast(
        plates
          ? `Report (HTML) downloaded with ${plates} plate${plates === 1 ? "" : "s"}`
          : "Report (HTML) downloaded",
      );
    } finally {
      setBusy(false);
    }
  }

  // Zip export: the same report, but images are stored as separate files (no
  // base64 bloat) and referenced by relative path — much smaller for image-rich
  // reports. Unzip and open report.html.
  async function exportZip() {
    setBusy(true);
    try {
      const files: Record<string, Uint8Array> = {};
      const seen = new Map<string, string>();
      let counter = 0;
      const ref = async (path: string): Promise<string | null> => {
        if (seen.has(path)) return `images/${seen.get(path)}`;
        try {
          const res = await fetch(upstreamAsset(path));
          if (!res.ok) return null;
          const buf = new Uint8Array(await res.arrayBuffer());
          const safe = (path.split("/").pop() || "img").replace(
            /[^\w.\-]/g,
            "_",
          );
          const fn = `${String(++counter).padStart(2, "0")}_${safe}`;
          files[`images/${fn}`] = buf;
          seen.set(path, fn);
          return `images/${fn}`;
        } catch {
          return null;
        }
      };
      const { images, insImages } = await gatherImages(ref);
      const fontFace = await linearAFontFace();
      const html = buildHtmlReport(data, cfg, images, insImages, fontFace);
      files["report.html"] = new TextEncoder().encode(html);
      const { zipSync } = await import("fflate");
      const zipped = zipSync(files, { level: 6 });
      downloadFile(
        "linear_a_research_report.zip",
        new Blob([zipped], { type: "application/zip" }),
        "application/zip",
      );
      const imgN = Object.keys(files).length - 1;
      toast(`Report (ZIP) downloaded — ${imgN} image${imgN === 1 ? "" : "s"}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <h2>Research Report</h2>
      <div className="callout">
        <h4>Compile &amp; arrange your work into a shareable document</h4>
        <p>
          Auto-compiles from everything you've created — annotations, sound-shift
          hypotheses, collections, findings, and tablet reclassifications — and
          lets you <b>reorder</b> the sections and drop in your own <b>text</b>{" "}
          and <b>image</b> blocks. Export as <b>Markdown</b> or as a styled,
          self-contained <b>HTML</b> document that prints to PDF and embeds the
          tablet plates you add. Your layout is saved between visits.
        </p>
      </div>

      {/* Cover */}
      <div className="toolbar" style={{ flexWrap: "wrap" }}>
        <input
          className="input"
          placeholder="Report title…"
          value={cfg.title}
          onChange={(e) => setCfg((c) => ({ ...c, title: e.target.value }))}
          style={{ flex: 2, minWidth: 180 }}
        />
        <input
          className="input"
          placeholder="Subtitle (optional)…"
          value={cfg.subtitle}
          onChange={(e) => setCfg((c) => ({ ...c, subtitle: e.target.value }))}
          style={{ flex: 2, minWidth: 160 }}
        />
        <input
          className="input"
          placeholder="Author (optional)…"
          value={cfg.author}
          onChange={(e) => setCfg((c) => ({ ...c, author: e.target.value }))}
          style={{ flex: 1, minWidth: 120 }}
        />
      </div>

      {/* Layout editor */}
      <div
        style={{
          font: "600 10px var(--sans)",
          color: "var(--text-muted)",
          textTransform: "uppercase",
          letterSpacing: 0.6,
          margin: "12px 0 6px",
        }}
      >
        Report layout — reorder, toggle, and add blocks
      </div>
      <div style={{ display: "grid", gap: 6, marginBottom: 12 }}>
        {cfg.blocks.map((b, i) => (
          <div
            key={b.bid}
            className="card"
            style={{
              margin: 0,
              padding: "8px 10px",
              display: "flex",
              gap: 8,
              alignItems: "flex-start",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <button
                className="btn btn-outline btn-sm"
                style={{ padding: "0 6px", minWidth: 0 }}
                disabled={i === 0}
                onClick={() => move(b.bid, -1)}
                title="Move up"
              >
                ▲
              </button>
              <button
                className="btn btn-outline btn-sm"
                style={{ padding: "0 6px", minWidth: 0 }}
                disabled={i === cfg.blocks.length - 1}
                onClick={() => move(b.bid, 1)}
                title="Move down"
              >
                ▼
              </button>
            </div>

            {b.kind === "section" && (
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={b.enabled}
                    onChange={(e) =>
                      update(b.bid, { enabled: e.target.checked })
                    }
                  />
                  <span style={{ flex: 1 }}>
                    <b>{SECTION_LABEL[b.section]}</b>{" "}
                    <span className="dim" style={{ fontSize: 11 }}>
                      · auto · {counts[b.section]} item
                      {counts[b.section] === 1 ? "" : "s"}
                      {b.excluded && b.excluded.length > 0
                        ? ` (${b.excluded.length} excluded)`
                        : ""}
                    </span>
                  </span>
                  {counts[b.section] > 0 && (
                    <button
                      className="btn btn-outline btn-sm"
                      style={{ padding: "0 8px", fontSize: 10, minWidth: 0 }}
                      onClick={(e) => {
                        e.preventDefault();
                        setCurating(curating === b.bid ? null : b.bid);
                      }}
                      title="Choose which individual items this section includes"
                    >
                      {curating === b.bid ? "Done" : "Curate…"}
                    </button>
                  )}
                </label>
                {curating === b.bid && (
                  <div
                    style={{
                      marginTop: 6,
                      padding: "6px 8px",
                      background: "var(--surface-0)",
                      border: "1px solid var(--border)",
                      borderRadius: 4,
                      maxHeight: 220,
                      overflowY: "auto",
                      display: "grid",
                      gap: 2,
                    }}
                  >
                    {sectionItems(b.section, data).map((item) => {
                      const excluded = (b.excluded ?? []).includes(item.id);
                      return (
                        <label
                          key={item.id}
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            gap: 6,
                            fontSize: 11,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={!excluded}
                            onChange={(e) => {
                              const next = new Set(b.excluded ?? []);
                              if (e.target.checked) next.delete(item.id);
                              else next.add(item.id);
                              update(b.bid, { excluded: [...next] });
                            }}
                          />
                          <span
                            style={{
                              flex: 1,
                              textDecoration: excluded
                                ? "line-through"
                                : undefined,
                              opacity: excluded ? 0.5 : 1,
                            }}
                          >
                            {item.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {b.kind === "text" && (
              <div style={{ flex: 1, display: "grid", gap: 4 }}>
                <input
                  className="input"
                  placeholder="Heading…"
                  value={b.heading}
                  onChange={(e) => update(b.bid, { heading: e.target.value })}
                  style={{ fontWeight: 600 }}
                />
                <textarea
                  className="input"
                  placeholder="Write a paragraph… (blank line = new paragraph)"
                  value={b.body}
                  onChange={(e) => update(b.bid, { body: e.target.value })}
                  rows={3}
                  style={{ fontFamily: "var(--serif)", resize: "vertical" }}
                />
              </div>
            )}

            {b.kind === "image" && (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <input
                  className="input"
                  placeholder="Inscription ID (e.g. HT1)"
                  value={b.inscriptionId}
                  onChange={(e) =>
                    update(b.bid, { inscriptionId: e.target.value.trim() })
                  }
                  style={{ width: 140 }}
                />
                <select
                  className="select"
                  value={b.show}
                  onChange={(e) =>
                    update(b.bid, { show: e.target.value as ImageShow })
                  }
                  style={{ fontSize: 11, padding: "3px 6px" }}
                >
                  <option value="both">facsimile + photo</option>
                  <option value="facsimile">facsimile</option>
                  <option value="photo">photo</option>
                </select>
                <input
                  className="input"
                  placeholder="Caption (optional)…"
                  value={b.caption}
                  onChange={(e) => update(b.bid, { caption: e.target.value })}
                  style={{ flex: 1, minWidth: 120 }}
                />
                <span className="dim" style={{ fontSize: 10 }}>
                  {b.inscriptionId
                    ? byId.get(b.inscriptionId)
                      ? byId.get(b.inscriptionId)!.facsimileImages.length ||
                        byId.get(b.inscriptionId)!.images.length
                        ? "✓ imagery found"
                        : "no imagery for this tablet"
                      : "unknown ID"
                    : ""}
                </span>
              </div>
            )}

            {b.kind === "note" && (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {notes.length === 0 ? (
                  <span className="dim" style={{ fontSize: 11 }}>
                    No notes yet — write one in <b>My Research › Notes</b>{" "}
                    first, then pick it here.
                  </span>
                ) : (
                  <select
                    className="select"
                    value={b.noteId}
                    onChange={(e) => update(b.bid, { noteId: e.target.value })}
                    style={{ fontSize: 11, padding: "3px 6px", minWidth: 220 }}
                  >
                    <option value="">— pick a note —</option>
                    {notes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title || "Untitled"}
                      </option>
                    ))}
                  </select>
                )}
                {b.noteId && notes.find((n) => n.id === b.noteId) && (
                  <span className="dim" style={{ fontSize: 10 }}>
                    {(() => {
                      const n = notes.find((x) => x.id === b.noteId)!;
                      const r = parseNoteRefs(n.body).length;
                      return `${n.body.length} chars${r ? ` · ${r} ref${r === 1 ? "" : "s"}` : ""}`;
                    })()}
                  </span>
                )}
              </div>
            )}

            {b.kind === "citation" && (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <input
                  className="input"
                  placeholder="Section heading"
                  value={b.heading}
                  onChange={(e) => update(b.bid, { heading: e.target.value })}
                  style={{ width: 160, fontSize: 12 }}
                />
                <select
                  className="select"
                  value={b.style}
                  onChange={(e) =>
                    update(b.bid, { style: e.target.value as CitationStyle })
                  }
                  style={{ fontSize: 11, padding: "3px 6px" }}
                  title="Citation style"
                >
                  {(Object.keys(CITATION_STYLE_LABEL) as CitationStyle[]).map(
                    (s) => (
                      <option key={s} value={s}>
                        {CITATION_STYLE_LABEL[s]}
                      </option>
                    ),
                  )}
                </select>
                {(
                  [
                    ["includeGorila", "GORILA"],
                    ["includeMwenge", "mwenge"],
                    ["includeYounger", "Younger"],
                    ["includeSigla", "SigLA"],
                    ["includeWorkbench", "workbench"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="dim"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 3,
                      fontSize: 11,
                    }}
                    title={`Include ${label} in the citation list`}
                  >
                    <input
                      type="checkbox"
                      checked={b[key]}
                      onChange={(e) =>
                        update(b.bid, { [key]: e.target.checked })
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            )}

            {b.kind !== "section" && (
              <button
                className="btn btn-outline btn-sm"
                style={{ color: "var(--rd)" }}
                onClick={() => remove(b.bid)}
                title="Remove block"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="toolbar" style={{ flexWrap: "wrap" }}>
        <button className="btn btn-outline btn-sm" onClick={addText}>
          + Text block
        </button>
        <button className="btn btn-outline btn-sm" onClick={addImage}>
          + Image block
        </button>
        <button
          className="btn btn-outline btn-sm"
          onClick={addNote}
          title="Insert one of your Notes as a section in the report"
          disabled={notes.length === 0}
        >
          + Note block
        </button>
        <button
          className="btn btn-outline btn-sm"
          onClick={addCitation}
          title="Insert a pre-formatted References block (GORILA / mwenge / Younger / SigLA / workbench) in the citation style of your choice"
        >
          + Citation block
        </button>
        <button
          className="btn btn-outline btn-sm"
          onClick={() => setCfg(defaultConfig())}
          title="Reset the layout to the default auto-sections"
        >
          Reset layout
        </button>
        <label
          className="dim"
          style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11 }}
          title="Which plate(s) of each collected tablet to embed in the export"
        >
          collection tablets
          <select
            className="select"
            value={cfg.collectionImageMode ?? "facsimile"}
            onChange={(e) =>
              setCfg((c) => ({
                ...c,
                collectionImageMode: e.target.value as CollImgMode,
              }))
            }
            style={{ fontSize: 11, padding: "3px 6px" }}
          >
            <option value="facsimile">facsimile</option>
            <option value="photo">photo</option>
            <option value="both">facsimile + photo</option>
            <option value="off">no images</option>
          </select>
        </label>
        <span style={{ flex: 1 }} />
        <button
          className="btn"
          onClick={() =>
            navigator.clipboard?.writeText(markdown).then(
              () => toast("Report copied to clipboard"),
              () => toast("Clipboard not available", "error"),
            )
          }
        >
          Copy
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => {
            downloadFile(
              "linear_a_research_report.md",
              markdown,
              "text/markdown",
            );
            toast("Report downloaded");
          }}
        >
          Download .md
        </button>
        <button
          className="btn btn-secondary"
          onClick={exportHtml}
          disabled={busy}
          title="Download a single self-contained HTML file (images base64-embedded; prints cleanly to PDF)"
        >
          {busy ? "Building…" : "Download .html"}
        </button>
        <button
          className="btn btn-secondary"
          onClick={exportZip}
          disabled={busy}
          title="Download a zip: report.html + an images/ folder — much smaller for image-rich reports"
        >
          {busy ? "Building…" : "Download .zip"}
        </button>
      </div>

      <div
        style={{
          font: "600 10px var(--sans)",
          color: "var(--text-muted)",
          textTransform: "uppercase",
          letterSpacing: 0.6,
          margin: "12px 0 6px",
        }}
      >
        Markdown preview
      </div>
      <textarea
        readOnly
        value={markdown}
        spellCheck={false}
        style={{
          width: "100%",
          minHeight: "44vh",
          background: "var(--surface-0)",
          border: "1px solid var(--border)",
          borderRadius: 6,
          padding: 12,
          color: "var(--text-dim)",
          font: "12px/1.6 var(--mono)",
          resize: "vertical",
        }}
      />
    </div>
  );
}
