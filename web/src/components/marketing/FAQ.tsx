"use client";
// FAQ — client because of the accordion open-state.
import React, { useState } from "react";
import { Icon, Eyebrow } from "../primitives";

const ITEMS: [string, string][] = [
  [
    "What is in a roof measurement report?",
    "Total roof area, the area of every facet, roof pitch, and ridge, hip, valley, eave and rake lengths with each line type identified. You also get a detailed roof sketch. The report is delivered as a PDF.",
  ],
  [
    "Do you provide Xactimate files or complete estimates?",
    "Yes. The roof sketch is available as an ESX or XML file for $15 per roof, or $17 bundled with the PDF report; a second native format of the same sketch is $5 more. A sketch file carries no priced line items. Simple roof-only Xactimate estimates are a pilot service: $40 from your measurements, photos and scope, or $55 if we measure as well. We confirm the file imports into your software version before the first order.",
  ],
  [
    "How fast is delivery?",
    "Our target for a standard residential report is 6–10 hours. It is a target, not a guarantee, and depends on property complexity and operational capacity.",
  ],
  [
    "What does it cost?",
    "A standard residential PDF report is $15. For an agreed monthly volume it is $14 at 50–99 reports and $13 at 100–249; 250 or more is negotiated. Commercial reports start at $25, quoted by size and complexity. Exterior wall measurements are custom priced. Rates are open to negotiation: tell us your volume or send a quote you already have.",
  ],
  [
    "Can I try a report first?",
    "Yes. Send us a property address from one of your current residential roofing projects and we will prepare one complimentary standard roof measurement report.",
  ],
  [
    "Do you cover commercial and low-slope roofs?",
    "Yes. Warehouses, retail and other large or multi-section roofs are measured section by section and quoted per project.",
  ],
];

export function FAQ() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" style={{ padding: "92px 28px", scrollMarginTop: 70 }}>
      <div
        className="tp-faq-wrap"
        style={{
          maxWidth: "var(--tp-maxw)",
          margin: "0 auto",
          display: "grid",
          gridTemplateColumns: "0.8fr 1.2fr",
          gap: 56,
        }}
      >
        <div>
          <Eyebrow>FAQ</Eyebrow>
          <h2 className="tp-h2">
            Questions, before
            <br />
            you order.
          </h2>
          <p className="tp-lede" style={{ marginTop: 16 }}>
            Still unsure? Talk to a real estimator — no bots, no queue.
          </p>
          <a className="nj2-btn nj2-btn-secondary" href="tel:+18177131381" style={{ marginTop: 20 }}>
            <Icon name="phone" size={14} /> +1 (817) 713-1381
          </a>
        </div>
        <div>
          {ITEMS.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <div
                key={i}
                style={{
                  borderTop: "1px solid var(--nj2-border)",
                  borderBottom: i === ITEMS.length - 1 ? "1px solid var(--nj2-border)" : "none",
                }}
              >
                <button
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  aria-expanded={isOpen}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "18px 4px",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                    color: "var(--nj2-fg-1)",
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      fontFamily: "var(--nj2-font-display)",
                      fontWeight: 600,
                      fontSize: 16,
                      letterSpacing: "-.015em",
                    }}
                  >
                    {q}
                  </span>
                  <Icon name={isOpen ? "minus" : "plus"} size={17} style={{ color: "var(--tp-accent)" }} />
                </button>
                <div
                  style={{
                    maxHeight: isOpen ? 260 : 0,
                    overflow: "hidden",
                    transition: "max-height .35s var(--nj2-ease)",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      padding: "0 32px 20px 4px",
                      fontSize: 14,
                      lineHeight: 1.6,
                      color: "var(--nj2-fg-2)",
                      textWrap: "pretty",
                    }}
                  >
                    {a}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
