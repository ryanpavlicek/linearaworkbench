import { canonicalCommentaryId, commentaryUrl } from "../lib/helpers";
import { retryInlineImage, useCommentaryHtml } from "./useCommentaryHtml";
import { commentaryFileUrl, YOUNGER_ACADEMIA_URL } from "../lib/commentary";
import { readingInfo, readingTitle } from "../lib/youngerEntries";

// Inline renderer for the bundled per-inscription commentary HTML (originally
// from John Younger's KU site, mirrored via mwenge/lineara.xyz, served from
// public/upstream/commentary/). The files are old-school HTML — a header line
// then a <table> with line/statement/logogram/number/fraction columns plus
// some <font color="..."> annotations. The workbench renders them inline,
// themed to match the app, rather than requiring a click-out to raw HTML.
//
// Minimal sanitization: scripts / styles / event-handler attributes are
// stripped defensively in lib/commentary.ts, but the source files come from
// the workbench's own vetted bundle so the sanitizer is mostly belt-and-
// suspenders. Theming is done via container-scoped CSS overrides in
// styles.css under .commentary-panel so the workbench doesn't have to
// rewrite every <font> tag.
//
// Caveat surfaced in-panel: the commentary mirror is a pre-2024 snapshot.
// Younger has since reorganized his material onto academia.edu — link
// included so the researcher can get to the current version with one click.
// For a standalone browse/search surface over all 1,694 commentary docs,
// see the Commentary Browser module.

export function CommentaryPanel({ inscriptionId }: { inscriptionId: string }) {
  const canonical = canonicalCommentaryId(inscriptionId);
  const url = commentaryUrl(inscriptionId);
  const filename = decodeURIComponent(url.slice(url.lastIndexOf("/") + 1));
  const info = readingInfo(filename.slice(0, -5));
  const { html, retry } = useCommentaryHtml(url);

  return (
    <div
      style={{
        marginTop: 16,
        background: "var(--surface-1)",
        border: "1px solid var(--border)",
        borderLeft: "3px solid var(--gn)",
        borderRadius: 6,
        padding: "12px 16px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <span
          style={{
            font: "600 10px var(--sans)",
            color: "var(--gn)",
            textTransform: "uppercase",
            letterSpacing: 0.6,
          }}
        >
          Commentary
        </span>
        <span className="dim" style={{ fontSize: 11 }}>
          from <code>{filename}</code>
          {canonical !== inscriptionId && (
            <>
              {" "}
              · covers <code>{inscriptionId}</code>
            </>
          )}
        </span>
        <span style={{ flex: 1 }} />
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="dim"
          style={{ fontSize: 10 }}
          title="Open this commentary file in a standalone tab"
        >
          standalone ↗
        </a>
      </div>

      {info?.related && (
        <p className="dim" style={{ fontSize: 12, marginBottom: 10 }}>
          Related commentary
          {info.related.map((id) => (
            <a
              key={id}
              href={commentaryFileUrl(id + ".html")}
              style={{ marginLeft: 10 }}
              target="_blank"
              rel="noreferrer"
            >
              {readingTitle(id)} ↗
            </a>
          ))}
        </p>
      )}
      {html === undefined && (
        <div className="dim" style={{ fontSize: 12 }}>
          Loading commentary…
        </div>
      )}
      {html === null && (
        <div className="dim" style={{ fontSize: 12 }}>
          Could not load the commentary for {canonical}.{" "}
          <button className="btn btn-outline btn-sm" onClick={retry}>
            Retry commentary
          </button>
        </div>
      )}
      {html !== undefined && html !== null && (
        <>
          <div
            className="commentary-panel"
            onErrorCapture={retryInlineImage}
            // We trust the bundled HTML (it's our own mirrored content,
            // sanitized above); React's dangerouslySetInnerHTML is the only
            // way to inject pre-formatted markup like this.
            dangerouslySetInnerHTML={{ __html: html }}
          />
          <div
            className="dim"
            style={{
              marginTop: 10,
              paddingTop: 8,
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
  );
}
