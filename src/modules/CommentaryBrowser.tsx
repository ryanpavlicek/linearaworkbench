import { textInput, option } from "../lib/findingContext";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { retryInlineImage, useCommentaryHtml } from "../components/useCommentaryHtml";
import "./commentaryBrowser.css";
import { ExternalLink } from "lucide-react";
import { useWorkbench } from "../store/workbench";
import {
  buildCommentaryInscriptionMap,
  commentaryFileUrl,
  directReadingUrl,
  loadCommentaryIndex,
  YOUNGER_ACADEMIA_URL,
  type CommentaryDoc,
  type CommentaryIndex,
} from "../lib/commentary";
import { upstreamAsset } from "../lib/helpers";
import { extraPlate, readingChoices, readingInfo, readingTitle } from "../lib/youngerEntries";
import { highlightHtml, linkifyTabletRefs } from "../lib/highlight";
import { SaveFindingButton } from "../components/SaveFindingButton";
import {
  esc,
  snippetTable,
  snippetTableMd,
  snippetWrap,
  type SnippetColumn,
} from "../lib/reportSnippet";

type ImageMode = "off" | "facsimile" | "photograph" | "both";

// PH(_)31 in the mirror and PH(?)31 in the corpus refer to the same tablet.
// Allow a search without the uncertainty marker while retaining it on screen.
function lookupId(value: string) {
  return value.toLowerCase().replace(/\s+/g, "").replace(/^ph\([?_]\)(?=\d)/, "ph");
}

// Standalone browse/search surface over the 1,694 commentary HTML files
// bundled in public/upstream/commentary/. Complement to the inline
// CommentaryPanel that lives inside each inscription detail modal — that
// surface is "I'm looking at HT13, show me the commentary on HT13"; this
// one is "let me read across the commentary archive itself" (browse by site,
// full-text search, jump to corpus inscription if there's a match).
//
// Index is a slim pre-built JSON (~558 KB) emitted by
// scripts/build-commentary-index.mjs and loaded once on mount; full-text
// search runs in-memory against the lowercased stripped text. Rendered
// commentary HTML is lazy-fetched per selected doc and cached.

interface SearchHit {
  doc: CommentaryDoc;
  /** Number of times the query string appears in the doc's text. 0 means
   *  the doc passed the site filter but the search hasn't matched it. */
  hits: number;
}

export default function CommentaryBrowser() {
  const byId = useWorkbench((s) => s.corpus.byId);
  const bundled = useWorkbench((s) => s.corpusProvenance.bundled);
  const showInscription = useWorkbench((s) => s.showInscription);

  const [index, setIndex] = useState<CommentaryIndex | null>(null);
  const members = useMemo(
    () => buildCommentaryInscriptionMap(byId.keys(), bundled ? index?.docs : undefined),
    [byId, bundled, index],
  );
  const [indexError, setIndexError] = useState<string | null>(null);
  const [query, setQuery] = useState(() => textInput("query", ""));
  const [siteFilter, setSiteFilter] = useState<string | null>(() => textInput("siteFilter", null));
  const [selectedId, setSelectedId] = useState<string | null>(() => textInput("selectedId", null));
  const [face, setFace] = useState(() => textInput("face", ""));
  // The choice follows the reader between tablets, including an explicit Off.
  // User-supplied editions may contain remote images. Load those on request.
  const [imageMode, setImageMode] = useState<ImageMode>(() =>
    option("imageMode", bundled ? "both" : "off", ["off", "facsimile", "photograph", "both"]),
  );
  const listRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const readerRef = useRef<HTMLDivElement>(null);
  // Click-to-enlarge lightbox for the imagery thumbnails.
  const [lightbox, setLightbox] = useState<{
    src: string;
    alt: string;
    caption: React.ReactNode;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadCommentaryIndex()
      .then((idx) => {
        if (!cancelled) setIndex(idx);
      })
      .catch((e) => {
        if (!cancelled) setIndexError(String(e?.message ?? e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (readerRef.current) readerRef.current.scrollTop = 0;
    if (selectedId && backRef.current?.offsetWidth) {
      backRef.current.focus({ preventScroll: true });
    }
  }, [selectedId, index]);

  // Site filter chip set: each unique site + its doc count, in count-desc
  // then alpha order (matches how researchers think — "what big sites do I
  // have material for first").
  const siteCounts = useMemo(() => {
    if (!index) return [];
    const m = new Map<string, number>();
    for (const d of index.docs) m.set(d.site, (m.get(d.site) ?? 0) + 1);
    return [...m.entries()]
      .map(([site, count]) => ({ site, count }))
      .sort((a, b) => b.count - a.count || a.site.localeCompare(b.site));
  }, [index]);

  // Put an exact document ID ahead of references to it in other readings.
  const requestedId = lookupId(query);
  const { groupedHits, totalShown, totalMatched } = useMemo(() => {
    if (!index) return { groupedHits: [], totalShown: 0, totalMatched: 0 };
    const q = query.trim().toLowerCase();
    const rank = (d: CommentaryDoc) => {
      if (lookupId(d.id) === requestedId) return 4;
      const info = readingInfo(d.id);
      if (info?.title && lookupId(info.title).includes(requestedId))
        return info.group ? 1 : 2;
      if (!members.get(d.id)?.some((id) => lookupId(id) === requestedId)) return 0;
      return info?.group ? 1 : info?.records ? 2 : 3;
    };
    let docs: CommentaryDoc[] = index.docs;
    if (siteFilter) docs = docs.filter((d) => d.site === siteFilter);

    const hits: SearchHit[] = [];
    let matched = 0;
    for (const d of docs) {
      if (!q) {
        hits.push({ doc: d, hits: 0 });
      } else {
        const n = countOccurrences(d.text, q);
        if (n > 0 || rank(d)) {
          hits.push({ doc: d, hits: n });
          matched++;
        }
      }
    }

    // After exact IDs, sort matched docs by hit count.
    // When not, preserve the index's site/type/num natural order.
    if (q)
      hits.sort(
        (a, b) => rank(b.doc) - rank(a.doc) || b.hits - a.hits || a.doc.id.localeCompare(b.doc.id),
      );

    // Group by site (keeps the same order the sort produced — first
    // appearance of each site wins).
    const groupOrder: string[] = [];
    const groups = new Map<string, SearchHit[]>();
    for (const h of hits) {
      if (!groups.has(h.doc.site)) {
        groups.set(h.doc.site, []);
        groupOrder.push(h.doc.site);
      }
      groups.get(h.doc.site)!.push(h);
    }
    return {
      groupedHits: groupOrder.map((site) => ({ site, docs: groups.get(site)! })),
      totalShown: hits.length,
      totalMatched: matched,
    };
  }, [index, members, query, requestedId, siteFilter]);

  const selectedDoc = useMemo(
    () => (index && selectedId ? (index.docs.find((d) => d.id === selectedId) ?? null) : null),
    [index, selectedId],
  );

  const { html, retry } = useCommentaryHtml(
    selectedDoc ? commentaryFileUrl(selectedDoc.filename) : undefined,
  );
  const info = selectedDoc ? readingInfo(selectedDoc.id) : undefined;
  const faces = selectedDoc
    ? readingChoices(selectedDoc.id, members.get(selectedDoc.id) ?? [], bundled)
    : [];
  const selectedInscriptionId = faces.includes(face) ? face : faces[0];
  const selectedInscription = byId.get(selectedInscriptionId);
  const plate = bundled && !selectedInscription ? extraPlate(selectedInscriptionId) : undefined;
  const imagery = selectedInscription ?? plate;
  const hasFacsimile = !!imagery?.facsimileImages.length;
  const hasPhoto = !!imagery?.images.length;
  // Keep the preference for the next tablet when only one medium exists.
  const mode =
    imageMode === "off"
      ? "off"
      : hasFacsimile && !hasPhoto
        ? "facsimile"
        : hasPhoto && !hasFacsimile
          ? "photograph"
          : imageMode;

  if (indexError) {
    return (
      <div className="panel">
        <div style={{ padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>Commentary Browser</h3>
          <p className="dim">
            Couldn't load the commentary search index: <code>{indexError}</code>.
          </p>
          <p className="dim" style={{ fontSize: 12 }}>
            If you're running locally, try <code>npm run commentary:index</code> to (re)build{" "}
            <code>public/corpus/commentary-index.json</code>.
          </p>
        </div>
      </div>
    );
  }

  if (!index) {
    return (
      <div className="panel">
        <div style={{ padding: 16 }} className="dim">
          Loading commentary…
        </div>
      </div>
    );
  }

  return (
    <div className="panel commentary-browser">
      <header className="cb-header">
        <h3>Commentary Browser</h3>
        <span>
          John G. Younger · {index.docs.length.toLocaleString()} documents · KU archive, pre-2024
        </span>
      </header>
      <div className="cb-layout" data-reading={!!selectedDoc}>
        <div className="cb-filters">
          <div className="cb-search">
            <input
              type="text"
              aria-label="Search commentary"
              placeholder="Tablet ID or text, e.g. HT 9 or KU-RO"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                className="btn btn-outline"
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
            <select
              aria-label="Filter commentary by site"
              value={siteFilter ?? ""}
              onChange={(e) => setSiteFilter(e.target.value || null)}
            >
              <option value="">All sites</option>
              {siteCounts.map(({ site, count }) => (
                <option key={site} value={site}>
                  {site} ({count})
                </option>
              ))}
            </select>
          </div>
          <div className="cb-sites">
            <SiteChip
              label="All"
              count={index.docs.length}
              active={!siteFilter}
              onClick={() => setSiteFilter(null)}
            />
            {siteCounts.slice(0, 10).map(({ site, count }) => (
              <SiteChip
                key={site}
                label={site}
                count={count}
                active={siteFilter === site}
                onClick={() => setSiteFilter(siteFilter === site ? null : site)}
              />
            ))}
          </div>
          <div
            className="dim"
            style={{
              fontSize: 11,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span>
              {query
                ? `${totalMatched.toLocaleString()} doc${totalMatched === 1 ? "" : "s"} match "${query.trim()}"${siteFilter ? ` in ${siteFilter}` : ""}`
                : `Showing ${totalShown.toLocaleString()} doc${totalShown === 1 ? "" : "s"}${siteFilter ? ` from ${siteFilter}` : ""}`}
            </span>
            {query.trim() && totalMatched > 0 && (
              <SaveFindingButton
                module="commentary"
                moduleLabel="Commentary Browser"
                defaultTitle={`Commentary search: ${query.trim()}`}
                summary={
                  `"${query.trim()}" matches ${totalMatched} commentary doc${totalMatched === 1 ? "" : "s"}${siteFilter ? ` at ${siteFilter}` : ""}.\nTop: ` +
                  (groupedHits
                    .flatMap((g) => g.docs)
                    .slice(0, 10)
                    .map((h) => `${h.doc.id} (${h.hits}×)`)
                    .join(", ") || "none") +
                  "."
                }
                payload={{ query, siteFilter, selectedId, imageMode, face: selectedInscriptionId }}
                reportFn={() => {
                  const slice = groupedHits.flatMap((g) => g.docs).slice(0, 60);
                  type R = (typeof slice)[number];
                  const cols: SnippetColumn<R>[] = [
                    {
                      label: "Document",
                      render: (h) => `<code>${esc(h.doc.id)}</code>`,
                    },
                    { label: "Site", render: (h) => esc(h.doc.site) },
                    {
                      label: "Hits",
                      render: (h) => esc(h.hits),
                      align: "right",
                    },
                  ];
                  const meta = `Younger's commentary: "${query.trim()}" matches ${totalMatched} docs${siteFilter ? ` at ${siteFilter}` : ""}, exact ID first, then by hit count. ${slice.length < totalMatched ? `Showing the first ${slice.length}.` : ""}`;
                  return {
                    html: snippetWrap(meta, snippetTable(slice, cols)),
                    markdown: `_${meta}_\n\n` + snippetTableMd(slice, cols),
                  };
                }}
              />
            )}
          </div>
        </div>

        <div className="cb-list" ref={listRef} role="region" aria-label="Commentary results">
          {groupedHits.length === 0 && (
            <div className="dim" style={{ padding: 16, fontSize: 12 }}>
              No commentary docs match.
            </div>
          )}
          {groupedHits.map(({ site, docs }) => (
            <div key={site}>
              <div
                style={{
                  position: "sticky",
                  top: 0,
                  background: "var(--surface-1)",
                  padding: "4px 10px",
                  font: "600 10px var(--sans)",
                  color: "var(--text-dim)",
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                  borderBottom: "1px solid var(--border)",
                  zIndex: 1,
                }}
              >
                {site} <span style={{ opacity: 0.6 }}>· {docs.length}</span>
              </div>
              {docs.map(({ doc, hits }) => (
                <DocRow
                  key={doc.id}
                  doc={doc}
                  hits={hits}
                  query={query}
                  selected={doc.id === selectedId}
                  onClick={() => {
                    setFace(members.get(doc.id)?.find((id) => lookupId(id) === requestedId) ?? "");
                    setSelectedId(doc.id);
                  }}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="cb-reader" ref={readerRef} role="region" aria-label="Commentary reading">
          {!selectedDoc && (
            <div className="cb-empty">
              <h4>Read a document</h4>
              <p>
                Choose an entry to see the commentary, photographs and drawings. Search by tablet ID
                or a phrase in Younger’s notes.
              </p>
              {!query && !siteFilter && (
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setFace("");
                    setSelectedId("ARKH2");
                  }}
                >
                  Open ARKH 2
                </button>
              )}
            </div>
          )}

          {selectedDoc && (
            <>
              <button
                ref={backRef}
                className="cb-back btn btn-outline"
                onClick={() => {
                  const previous =
                    listRef.current?.querySelector<HTMLButtonElement>('[aria-current="true"]');
                  setSelectedId(null);
                  requestAnimationFrame(() => {
                    (previous ?? listRef.current?.querySelector("button"))?.focus();
                  });
                }}
              >
                ← Back to results
              </button>
              <div className="cb-heading">
                <h4>{readingTitle(selectedDoc.id)}</h4>
                {faces.length > 1 && (
                  <label>
                    {info?.group
                      ? "Record"
                      : /^(?:HT|KH)Wa\d+[,-]/.test(selectedDoc.id)
                        ? "Nodule"
                        : /^(?:KHWc|HTZd)/.test(selectedDoc.id)
                          ? "Record"
                          : "Face or fragment"}{" "}
                    <select value={selectedInscriptionId} onChange={(e) => setFace(e.target.value)}>
                      {faces.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <span style={{ flex: 1 }} />
                {selectedInscription && (
                  <button
                    className="btn btn-outline"
                    onClick={() => showInscription(selectedInscriptionId)}
                    title="Open the corresponding inscription's detail modal (transliteration, glyphs, facsimile…)"
                  >
                    Open inscription →
                  </button>
                )}
                <a
                  href={commentaryFileUrl(selectedDoc.filename)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dim"
                  style={{ fontSize: 12, display: "inline-flex", gap: 4, alignItems: "center" }}
                  title="Open the raw bundled HTML file in a new tab"
                >
                  Original HTML <ExternalLink size={12} aria-hidden />
                </a>
              </div>

              {bundled && info?.note && <p className="cb-note">{info.note}</p>}
              {info?.related && (
                <div className="cb-related">
                  <span>Related commentary</span>
                  {info.related.map((id) => (
                    <button
                      className="btn btn-outline btn-sm"
                      key={id}
                      onClick={() => {
                        setFace(selectedInscriptionId ?? "");
                        setSelectedId(id);
                      }}
                    >
                      {readingTitle(id)}
                    </button>
                  ))}
                </div>
              )}
              {plate && (
                <p className="cb-note">
                  {plate.inventory} · Plates only. This nodule has no transcription in the loaded
                  corpus.{" "}
                  <a
                    href={upstreamAsset("papers/GORILA-Vol2.pdf#page=74")}
                    target="_blank"
                    rel="noreferrer"
                  >
                    GORILA II, p. 12 ↗
                  </a>
                </p>
              )}
              {imagery ? (
                <>
                  <ImageToggleRow
                    mode={mode}
                    setMode={setImageMode}
                    hasFacsimile={hasFacsimile}
                    hasPhoto={hasPhoto}
                  />
                  {mode !== "off" && (hasFacsimile || hasPhoto) && (
                    <div className="cb-plates">
                      {(["facsimile", "photograph"] as const).map((kind) => {
                        if (mode !== "both" && mode !== kind) return null;
                        const isDrawing = kind === "facsimile";
                        const files = isDrawing ? imagery.facsimileImages : imagery.images;
                        return files.map((file, i) => {
                          const suffix = files.length > 1 ? " " + (i + 1) + "/" + files.length : "";
                          return (
                            <ImageThumb
                              key={[imagery.id, kind, file, i].join(":")}
                              src={upstreamAsset(file)}
                              alt={
                                imagery.id +
                                (isDrawing ? " facsimile drawing" : " photograph") +
                                suffix
                              }
                              caption={
                                (isDrawing ? "Facsimile" : "Photograph") +
                                suffix +
                                " · " +
                                imagery.id
                              }
                              onOpen={(src, alt, caption) => setLightbox({ src, alt, caption })}
                            />
                          );
                        });
                      })}
                      {imagery.imageRights && <small>{imagery.imageRights}</small>}
                    </div>
                  )}
                </>
              ) : bundled && info?.note ? null : (
                <p className="cb-note">
                  No matching inscription in the loaded corpus. The commentary is still available
                  below.
                </p>
              )}

              {html === undefined && (
                <div className="dim" style={{ fontSize: 12 }}>
                  Loading commentary…
                </div>
              )}
              {html === null && (
                <div className="cb-error" role="alert">
                  Unable to load {selectedDoc.filename}. Check your connection and try again.
                  <button className="btn btn-outline btn-sm" onClick={retry}>
                    Retry commentary
                  </button>
                  <a
                    href={import.meta.env.BASE_URL + "refresh.html"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Check site and images ↗
                  </a>
                </div>
              )}
              {html !== undefined && html !== null && (
                <div
                  className="commentary-panel"
                  onErrorCapture={retryInlineImage}
                  // Trusted: bundled mirror + sanitized in lib/commentary.
                  // Tablet references that resolve to loaded corpus ids
                  // become clickable (delegated below); an active search
                  // gets its hits marked in the text.
                  onClick={(e) => {
                    const a = (e.target as HTMLElement).closest("[data-ins]");
                    const id = a?.getAttribute("data-ins");
                    if (id) {
                      e.preventDefault();
                      showInscription(id);
                    }
                  }}
                  dangerouslySetInnerHTML={{
                    __html: highlightHtml(
                      linkifyTabletRefs(html, (cand) => {
                        if (byId.has(cand)) return cand;
                        const base = cand.replace(/[a-z]$/, "");
                        return base !== cand && byId.has(base) ? base : null;
                      }),
                      query,
                    ),
                  }}
                />
              )}

              <div
                className="dim"
                style={{
                  marginTop: 14,
                  paddingTop: 10,
                  borderTop: "1px dashed var(--border)",
                  fontSize: 11,
                  fontStyle: "italic",
                }}
              >
                Commentary mirrored from Younger's pre-2024 KU-hosted site (via mwenge/lineara.xyz).
                Younger now publishes updated material as PDFs on{" "}
                <a href={YOUNGER_ACADEMIA_URL} target="_blank" rel="noopener noreferrer">
                  academia.edu
                </a>{" "}
                — check there for the most current readings.
              </div>
            </>
          )}
        </div>
      </div>

      {lightbox && (
        <ImageLightbox
          src={lightbox.src}
          alt={lightbox.alt}
          caption={lightbox.caption}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}

// Retry a failed local request outside the offline worker before showing
// recovery controls. Key this component by document, face and file.
function ImageThumb({
  src,
  alt,
  caption,
  onOpen,
}: {
  src: string;
  alt: string;
  caption: string;
  onOpen: (src: string, alt: string, caption: string) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const url = attempt ? directReadingUrl(src, attempt) : src;
  return (
    <figure>
      {failed ? (
        <div className="cb-error">
          <span>Could not load {alt}.</span>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            Retry image
          </button>
          <a href={url} target="_blank" rel="noreferrer">
            Open image ↗
          </a>
        </div>
      ) : (
        <button
          className="cb-zoom"
          onClick={() => onOpen(url, alt, caption)}
          aria-label={"Enlarge " + alt}
          title="Click to enlarge"
        >
          <img
            key={url}
            src={url}
            alt={alt}
            onError={() => {
              if (attempt === 0 && directReadingUrl(src) !== src) setAttempt(1);
              else setFailed(true);
            }}
          />
        </button>
      )}
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

// Full-resolution image overlay. Shows the source image scaled to fit the
// viewport (no thumbnail downscaling), with a link to open the raw file in a
// new tab for true full fidelity. Esc or click-away closes.
function ImageLightbox({
  src,
  alt,
  caption,
  onClose,
}: {
  src: string;
  alt: string;
  caption: React.ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0,0,0,0.88)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        cursor: "zoom-out",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          maxWidth: "96vw",
          maxHeight: "96vh",
          alignItems: "stretch",
          cursor: "default",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: "#fff",
          }}
        >
          <span style={{ fontSize: 13, opacity: 0.85 }}>{caption}</span>
          <span style={{ flex: 1 }} />
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "#9cf", fontSize: 12 }}
            title="Open the original image file in a new tab (full resolution)"
          >
            Open original
          </a>
          <button autoFocus className="btn btn-sm btn-outline" onClick={onClose}>
            Close ✕
          </button>
        </div>
        <img
          src={src}
          alt={alt}
          style={{
            maxWidth: "96vw",
            maxHeight: "86vh",
            objectFit: "contain",
            background: "#fff",
            borderRadius: 4,
          }}
        />
      </div>
    </div>,
    document.body,
  );
}

// KWIC-style snippet: the text around the query's first occurrence, with
// the match itself emphasized. Gives the result list scannable context
// instead of bare hit counts.
function snippetFor(
  text: string,
  q: string,
): {
  before: string;
  match: string;
  after: string;
} | null {
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return null;
  const start = Math.max(0, idx - 48);
  const end = Math.min(text.length, idx + q.length + 48);
  return {
    before: (start > 0 ? "…" : "") + text.slice(start, idx),
    match: text.slice(idx, idx + q.length),
    after: text.slice(idx + q.length, end) + (end < text.length ? "…" : ""),
  };
}

function DocRow({
  doc,
  hits,
  query,
  selected,
  onClick,
}: {
  doc: CommentaryDoc;
  hits: number;
  query: string;
  selected: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  // Scroll the selected row into view when it changes — useful when the user
  // jumped to a doc via search or pivoted in from elsewhere.
  useEffect(() => {
    if (selected && ref.current) {
      ref.current.scrollIntoView({ block: "nearest" });
    }
  }, [selected]);
  const snippet = hits > 0 && query.trim() ? snippetFor(doc.text, query.trim()) : null;
  return (
    <button
      ref={ref}
      aria-current={selected || undefined}
      data-doc={doc.id}
      onClick={onClick}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        gap: 1,
        width: "100%",
        textAlign: "left",
        padding: "4px 12px",
        border: "none",
        background: selected ? "var(--surface-2)" : "transparent",
        color: selected ? "var(--text)" : "var(--text-dim)",
        cursor: "pointer",
        font: "13px var(--mono)",
        borderLeft: selected ? "2px solid var(--ac)" : "2px solid transparent",
      }}
      onMouseEnter={(e) => {
        if (!selected) e.currentTarget.style.background = "var(--surface-1)";
      }}
      onMouseLeave={(e) => {
        if (!selected) e.currentTarget.style.background = "transparent";
      }}
    >
      <span style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ flex: 1 }}>{readingTitle(doc.id)}</span>
        {hits > 0 && (
          <span
            className="dim"
            style={{
              fontSize: 10,
              font: "600 10px var(--sans)",
              color: "var(--am)",
            }}
          >
            {hits}×
          </span>
        )}
      </span>
      {snippet && (
        <span
          style={{
            font: "10px var(--sans)",
            color: "var(--text-muted)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
          title={`${snippet.before}${snippet.match}${snippet.after}`}
        >
          {snippet.before}
          <b style={{ color: "var(--am)" }}>{snippet.match}</b>
          {snippet.after}
        </span>
      )}
    </button>
  );
}

function SiteChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        font: "11px var(--sans)",
        padding: "2px 8px",
        borderRadius: 12,
        border: `1px solid ${active ? "var(--ac)" : "var(--border)"}`,
        background: active ? "var(--ac)" : "transparent",
        color: active ? "var(--bg)" : "var(--text-dim)",
        cursor: "pointer",
      }}
      title={`${count.toLocaleString()} commentary doc${count === 1 ? "" : "s"}`}
    >
      {label} <span style={{ opacity: 0.7 }}>{count}</span>
    </button>
  );
}

function ImageToggleRow({
  mode,
  setMode,
  hasFacsimile,
  hasPhoto,
}: {
  mode: ImageMode;
  setMode: (m: ImageMode) => void;
  hasFacsimile: boolean;
  hasPhoto: boolean;
}) {
  if (!hasFacsimile && !hasPhoto)
    return <p className="cb-note">No images recorded for this inscription.</p>;
  return (
    <div className="cb-modes" role="group" aria-label="Imagery">
      <ToggleChip
        label="Off"
        active={mode === "off"}
        disabled={false}
        onClick={() => setMode("off")}
      />
      <ToggleChip
        label="Facsimile"
        active={mode === "facsimile"}
        disabled={!hasFacsimile}
        onClick={() => setMode("facsimile")}
      />
      <ToggleChip
        label="Photograph"
        active={mode === "photograph"}
        disabled={!hasPhoto}
        onClick={() => setMode("photograph")}
      />
      <ToggleChip
        label="Both"
        active={mode === "both"}
        disabled={!hasFacsimile || !hasPhoto}
        onClick={() => setMode("both")}
      />
      {(!hasPhoto || !hasFacsimile) && (
        <small>Only a {hasPhoto ? "photograph" : "facsimile"} is recorded.</small>
      )}
    </div>
  );
}

function ToggleChip({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active}>
      {label}
    </button>
  );
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let pos = 0;
  while (true) {
    const i = haystack.indexOf(needle, pos);
    if (i < 0) return count;
    count++;
    pos = i + needle.length;
  }
}
