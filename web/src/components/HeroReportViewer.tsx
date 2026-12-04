"use client";
// Hero centerpiece: one genuine Roofdrafts roof, shown layer by layer the way a
// report is built — sketch, lengths, areas, pitch. Auto-advances; click a layer
// to jump to it; pauses on hover or keyboard focus.
import React, { useEffect, useState } from "react";
// Imported (not referenced by /public URL) so Next serves them from /_next/static,
// which the auth proxy does not intercept.
import outline from "../../public/samples/report-outline.png";
import lengths from "../../public/samples/report-lengths.png";
import areas from "../../public/samples/report-areas.png";
import pitch from "../../public/samples/report-pitch.png";
import sketch1 from "../../public/samples/roof-sketch-1.png";
import sketch2 from "../../public/samples/roof-sketch-2.png";
import sketchDims from "../../public/samples/report-sketch.png";

const LAYERS = [
  { k: "01", t: "Sketch", d: "Every facet drafted from the roof outline.", src: outline.src },
  { k: "02", t: "Lengths", d: "Ridges, hips, valleys, eaves, rakes and flashing, dimensioned.", src: lengths.src },
  { k: "03", t: "Areas", d: "Square feet for every facet, with the roof total.", src: areas.src },
  { k: "04", t: "Pitch", d: "Pitch for every facet, low-slope areas called out.", src: pitch.src },
];
const MORE = [
  { src: sketch1.src, w: 634, h: 456, label: "Residential roof sketch, facets F1 to F28" },
  { src: sketchDims.src, w: 2000, h: 1280, label: "Roof sketch with dimensions, facets F1 to F4" },
  { src: sketch2.src, w: 833, h: 706, label: "Residential roof sketch, facets F1 to F35" },
];

export function HeroReportViewer() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setAuto(!mq.matches);
  }, []);
  const next = () => setI((n) => (n + 1) % LAYERS.length);
  return (
    <div id="sample" className="rd-viewer" style={{ scrollMarginTop: 90 }}>
      <div className="rd-viewer-head">
        <span>Sample report · one roof, four layers</span>
        <span className="rd-viewer-count">
          {LAYERS[i].k} / 0{LAYERS.length}
        </span>
      </div>
      <div className="rd-viewer-stage">
        {LAYERS.map((l, n) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={l.t}
            src={l.src}
            alt={n === i ? `${l.t} layer of a Roofdrafts roof measurement report` : ""}
            aria-hidden={n === i ? undefined : true}
            width={2000}
            height={1900}
            className={n === i ? "on" : ""}
          />
        ))}
      </div>
      <p className="rd-viewer-desc" aria-live="polite">
        {LAYERS[i].d}
      </p>
      <div className="rd-viewer-tabs" role="tablist" aria-label="Report layers">
        {LAYERS.map((l, n) => (
          <button
            key={l.t}
            type="button"
            role="tab"
            aria-selected={n === i}
            className={n === i ? "on" : ""}
            onClick={() => setI(n)}
          >
            <span className="k">{l.k}</span>
            {l.t}
            <span className="bar">
              {n === i && auto ? <span key={i} className="fill" onAnimationEnd={next} /> : null}
            </span>
          </button>
        ))}
      </div>
      <div className="rd-viewer-more" aria-label="More sample sketches">
        <div className="rd-viewer-more-track">
          {[...MORE, ...MORE].map((m, n) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={n} src={m.src} alt={n < MORE.length ? m.label : ""} aria-hidden={n < MORE.length ? undefined : true} width={m.w} height={m.h} loading="lazy" />
          ))}
        </div>
      </div>
    </div>
  );
}
