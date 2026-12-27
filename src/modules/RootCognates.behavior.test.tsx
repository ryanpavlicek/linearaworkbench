// @vitest-environment jsdom
import "../test/jsdomPolyfills";
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import RootCognates from "./RootCognates";
import { loadRealCorpus } from "../test/corpusFixture";
import { useWorkbench } from "../store/workbench";

beforeAll(() => loadRealCorpus());
afterEach(() => {
  cleanup();
  useWorkbench.getState().resetHypothesis();
});

describe("RootCognates — melodies use the same sign key as roots", () => {
  it("withholds unresolved signs from phonetic families", () => {
    const { container } = render(<RootCognates />);
    fireEvent.change(screen.getByPlaceholderText(/filter roots/i), {
      target: { value: "ra₂" },
    });

    expect(container.textContent).not.toContain("/sr₂/");
    expect(container.textContent).not.toContain("(a-?)");
    expect(container.textContent).not.toContain("(a-a)");
  });

  it("melodies follow the active hypothesis overrides, like the roots do", () => {
    useWorkbench.getState().setOverride("SA", "so");
    useWorkbench.getState().setOverride("RA₂", "re");
    const { container } = render(<RootCognates />);
    fireEvent.change(screen.getByPlaceholderText(/filter roots/i), {
      target: { value: "ra₂" },
    });

    expect(container.textContent).toContain("/sr/");
    expect(container.textContent).toContain("(o-e)");
    expect(container.textContent).toContain("(a-o-e)");
  });
});
