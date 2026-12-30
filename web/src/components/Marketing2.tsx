// ════════════════════════════════════════════════════════════════
// Roofdrafts — sections part 2: SLA, Coverage, Testimonials,
//             Pricing, CTAFooter (server components; FAQ is its own client file)
// ════════════════════════════════════════════════════════════════
import React from "react";
import { Icon, Wordmark, Eyebrow, Reveal } from "./primitives";
import { OrderButton } from "./marketing/OrderModalProvider";

/* ───────── SLA / TURNAROUND ───────── */
export function SLA() {
  const tiers = [
    {
      name: "Residential",
      time: "6–10 hr",
      sub: "Target turnaround",
      icon: "clock",
      note: "Standard residential reports. Subject to complexity and capacity.",
      accent: "var(--tp-blue)",
    },
    {
      name: "Commercial",
      time: "Quoted",
      sub: "Per project",
      icon: "building-2",
      note: "Timing depends on square footage and roof complexity.",
      accent: "var(--nj2-mod-hire)",
    },
    {
      name: "Volume",
      time: "Planned",
      sub: "Recurring orders",
      icon: "layers",
      note: "Tell us your monthly volume and we plan capacity with you.",
      accent: "var(--nj2-mod-seal)",
    },
  ];
  return (
    <section id="sla" style={{ padding: "92px 28px", scrollMarginTop: 70 }}>
      <div style={{ maxWidth: "var(--tp-maxw)", margin: "0 auto" }}>
        <div
          className="tp-sla-wrap"
          style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr", gap: 56, alignItems: "center" }}
        >
          <div>
            <Eyebrow>Turnaround</Eyebrow>
            <h2 className="tp-h2">Fast turnaround, stated plainly.</h2>
            <p className="tp-lede" style={{ marginTop: 16, maxWidth: 460 }}>
              Our target for a standard residential report is 6–10 hours from order. It is a target,
              not a guarantee, and depends on property complexity and operational capacity.
            </p>
            <div className="tp-ledger" style={{ margin: "26px 0" }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 20px" }}>
              {(
                [
                  ["clock", "6–10 hr target turnaround"],
                  ["user-check", "Reviewed by our team"],
                  ["file-text", "PDF report delivery"],
                  ["layers", "Volume pricing available"],
                ] as [string, string][]
              ).map(([ic, t]) => (
                <div key={t} style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                  <Icon name={ic} size={16} style={{ color: "var(--tp-accent)", marginTop: 1 }} />
                  <span style={{ fontSize: 14, color: "var(--nj2-fg-2)", lineHeight: 1.4 }}>{t}</span>
                </div>
              ))}
            </div>
            <OrderButton className="nj2-btn tp-btn-accent" style={{ marginTop: 28 }}>
              Order a report <span style={{ opacity: 0.8 }}>→</span>
            </OrderButton>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {tiers.map((t, i) => (
              <Reveal key={t.name} delay={i * 80}>
                <div
                  className="tp-card"
                  style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: 18 }}
                >
                  <span
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: `color-mix(in srgb, ${t.accent} 12%, transparent)`,
                      display: "grid",
                      placeItems: "center",
                      color: t.accent,
                      flexShrink: 0,
                    }}
                  >
                    <Icon name={t.icon} size={19} />
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                      <span
                        style={{
                          fontFamily: "var(--nj2-font-display)",
                          fontWeight: 600,
                          fontSize: 16,
                          letterSpacing: "-.02em",
                        }}
                      >
                        {t.name}
                      </span>
                      <span style={{ fontFamily: "var(--nj2-font-mono)", fontSize: 11, color: "var(--nj2-fg-3)" }}>
                        {t.sub}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--nj2-fg-2)", marginTop: 3 }}>{t.note}</div>
                  </div>
                  <div
                    className="tp-num"
                    style={{
                      fontFamily: "var(--nj2-font-display)",
                      fontWeight: 600,
                      fontSize: 22,
                      letterSpacing: "-.03em",
                      color: t.accent,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {t.time}
                  </div>
                </div>
              </Reveal>
            ))}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 16px",
                borderRadius: "var(--nj2-r-lg)",
                border: "1px dashed var(--nj2-border)",
                background: "var(--nj2-bg-sunken)",
              }}
            >
              <span className="tp-dot" style={{ color: "var(--nj2-success)", background: "var(--nj2-success)" }} />
              <span style={{ fontFamily: "var(--nj2-font-mono)", fontSize: 11.5, color: "var(--nj2-fg-2)" }}>
                Target turnaround · <span style={{ color: "var(--nj2-fg-1)", fontWeight: 600 }}>6–10 hr</span> ·
                standard residential reports
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── COVERAGE ───────── */
export function Coverage() {
  const cities = [
    "Fort Worth",
    "Dallas",
    "Houston",
    "Austin",
    "Oklahoma City",
    "Denver",
    "Kansas City",
    "Atlanta",
    "Tampa",
    "Nashville",
    "Phoenix",
    "Charlotte",
    "St. Louis",
    "Memphis",
    "New Orleans",
    "Birmingham",
  ];
  return (
    <section
      id="coverage"
      style={{
        padding: "88px 28px",
        background: "var(--tp-navy)",
        color: "#fff",
        position: "relative",
        overflow: "hidden",
        scrollMarginTop: 70,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.5,
          background:
            "linear-gradient(0deg, rgba(191,228,239,.06) 1px, transparent 1px) 0 0 / 100% 27px, linear-gradient(90deg, rgba(191,228,239,.06) 1px, transparent 1px) 0 0 / 27px 100%",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 60% 60% at 80% 20%, color-mix(in srgb, var(--tp-accent) 30%, transparent), transparent 60%)",
          opacity: 0.5,
        }}
      />
      <div style={{ maxWidth: "var(--tp-maxw)", margin: "0 auto", position: "relative" }}>
        <div
          className="tp-cov-wrap"
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 48, alignItems: "center" }}
        >
          <div>
            <div className="tp-eyebrow" style={{ color: "rgba(255,255,255,.6)" }}>
              <span className="tp-tick" style={{ background: "var(--nj2-lime)" }} />
              Coverage
            </div>
            <h2 className="tp-h2" style={{ color: "#fff" }}>
              If imagery exists, we can measure it.
            </h2>
            <p className="tp-lede" style={{ marginTop: 16, maxWidth: 440, color: "rgba(255,255,255,.66)" }}>
              We serve roofing businesses across the United States. Send the property address and
              any imagery you have. If we cannot measure a property to our standard, we tell you up
              front.
            </p>
            <div style={{ display: "flex", gap: 28, marginTop: 28 }}>
              {(
                [
                  ["US", "service area"],
                  ["PDF", "report delivery"],
                  ["6–10 hr", "target turnaround"],
                ] as [string, string][]
              ).map(([v, l]) => (
                <div key={l}>
                  <div
                    className="tp-num"
                    style={{
                      fontFamily: "var(--nj2-font-display)",
                      fontWeight: 600,
                      fontSize: 30,
                      letterSpacing: "-.03em",
                    }}
                  >
                    {v}
                  </div>
                  <div style={{ fontFamily: "var(--nj2-font-mono)", fontSize: 11, color: "rgba(255,255,255,.5)", marginTop: 2 }}>
                    {l}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ position: "relative" }}>
            <div
              className="tp-card"
              style={{
                background: "rgba(255,255,255,.04)",
                borderColor: "rgba(255,255,255,.12)",
                padding: 22,
                backdropFilter: "blur(6px)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 16,
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--nj2-font-mono)",
                    fontSize: 10.5,
                    fontWeight: 600,
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                    color: "rgba(255,255,255,.55)",
                  }}
                >
                  Service areas include
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontFamily: "var(--nj2-font-mono)",
                    fontSize: 11,
                    color: "var(--nj2-lime)",
                  }}
                >
                  <span className="tp-dot" style={{ color: "var(--nj2-lime)", background: "var(--nj2-lime)" }} />{" "}
                  drafting now
                </span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {cities.map((c) => (
                  <span
                    key={c}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 11px",
                      borderRadius: 999,
                      border: "1px solid rgba(255,255,255,.14)",
                      background: "rgba(255,255,255,.04)",
                      fontSize: 12.5,
                      color: "rgba(255,255,255,.82)",
                    }}
                  >
                    <Icon name="map-pin" size={11} style={{ color: "var(--nj2-lime)" }} />
                    {c}
                  </span>
                ))}
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "6px 11px",
                    borderRadius: 999,
                    fontSize: 12.5,
                    color: "rgba(255,255,255,.5)",
                    fontFamily: "var(--nj2-font-mono)",
                  }}
                >
                  + everywhere else
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── TESTIMONIALS ───────── */
export function Testimonials() {
  const quotes = [
    {
      q: "We dropped our old report vendor the week we found Roofdrafts. ESX drops into Xactimate clean every time — zero re-tracing.",
      n: "Marcus DeLeon",
      r: "Owner · Lone Star Exteriors",
      i: "MD",
      sq: "24.2",
      acc: "var(--tp-blue)",
    },
    {
      q: "Ordered at 9am on a hail route, had nineteen reports back before the crews finished tear-off. The on-time guarantee is real.",
      n: "Karen Whitfield",
      r: "Ops Lead · Summit Restoration",
      i: "KW",
      sq: "31.7",
      acc: "var(--nj2-mod-seal)",
    },
    {
      q: "As an independent adjuster, the ±2% tolerance means I never get pushback on area. It pays for itself on a single claim.",
      n: "Dwayne Foster",
      r: "Independent Adjuster",
      i: "DF",
      sq: "18.4",
      acc: "var(--nj2-mod-hire)",
    },
  ];
  return (
    <section style={{ padding: "92px 28px" }}>
      <div style={{ maxWidth: "var(--tp-maxw)", margin: "0 auto" }}>
        <div style={{ textAlign: "center", maxWidth: 620, margin: "0 auto" }}>
          <Eyebrow style={{ justifyContent: "center" }}>Trusted by pros</Eyebrow>
          <h2 className="tp-h2">The crews who can&apos;t afford a wrong number.</h2>
        </div>
        <div
          className="tp-quote-grid"
          style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16, marginTop: 46 }}
        >
          {quotes.map((q, i) => (
            <Reveal key={q.n} delay={i * 90}>
              <div
                className="tp-card"
                style={{ padding: 24, height: "100%", display: "flex", flexDirection: "column" }}
              >
                <div style={{ display: "flex", gap: 2, marginBottom: 14 }}>
                  {[0, 1, 2, 3, 4].map((s) => (
                    <Icon key={s} name="star" size={13} style={{ color: "#E8B33D" }} />
                  ))}
                </div>
                <p
                  style={{
                    fontSize: 15,
                    lineHeight: 1.55,
                    color: "var(--nj2-fg-1)",
                    margin: 0,
                    flex: 1,
                    textWrap: "pretty",
                  }}
                >
                  &ldquo;{q.q}&rdquo;
                </p>
                <div className="tp-ledger" style={{ margin: "20px 0 16px" }} />
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <span
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 999,
                      background: `color-mix(in srgb, ${q.acc} 16%, transparent)`,
                      color: q.acc,
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 600,
                      fontSize: 13,
                      fontFamily: "var(--nj2-font-display)",
                    }}
                  >
                    {q.i}
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{q.n}</div>
                    <div style={{ fontFamily: "var(--nj2-font-mono)", fontSize: 11, color: "var(--nj2-fg-3)" }}>
                      {q.r}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div
                      className="tp-num"
                      style={{ fontFamily: "var(--nj2-font-mono)", fontSize: 15, fontWeight: 600, color: q.acc }}
                    >
                      {q.sq}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--nj2-font-mono)",
                        fontSize: 9,
                        color: "var(--nj2-fg-4)",
                        letterSpacing: ".1em",
                      }}
                    >
                      SQ AVG
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── PRICING ───────── */
export function Pricing() {
  const plans = [
    {
      name: "Residential",
      icon: "house",
      desc: "Standard PDF measurement report",
      price: "$15",
      unit: "per report",
      features: [
        "$14 at 50–99 reports per month",
        "$13 at 100–249 reports per month",
        "250+ per month: negotiated",
        "6–10 hr target turnaround",
      ],
      cta: "Order residential",
      highlight: true,
    },
    {
      name: "Commercial",
      icon: "building-2",
      desc: "Flat, low-slope & multi-section",
      price: "From $25",
      unit: "per report",
      features: [
        "Large and multi-section roofs",
        "Complex roof geometry",
        "Priced by size and complexity",
        "Quoted per project",
      ],
      cta: "Order commercial",
      highlight: false,
    },
    {
      name: "ESX, XML & estimates",
      icon: "box",
      desc: "Sketch files and simple roof estimates",
      price: "$17",
      unit: "PDF + ESX or XML",
      features: [
        "ESX or XML sketch only: $15",
        "Second native format: +$5",
        "Simple roof estimate: from $40 (pilot)",
        "Exterior walls: custom pricing",
      ],
      cta: "Request a quote",
      highlight: false,
    },
  ];
  return (
    <section
      id="pricing"
      data-theme="dark"
      className="tp-band-blueprint"
      style={{
        padding: "92px 28px",
        scrollMarginTop: 70,
      }}
    >
      <div style={{ maxWidth: "var(--tp-maxw)", margin: "0 auto" }}>
        <div style={{ textAlign: "center", maxWidth: 640, margin: "0 auto" }}>
          <Eyebrow style={{ justifyContent: "center" }}>Pricing</Eyebrow>
          <h2 className="tp-h2">Low per-report pricing. And we negotiate.</h2>
          <p className="tp-lede" style={{ margin: "16px auto 0", maxWidth: 540 }}>
            Residential PDF reports are <b style={{ color: "var(--nj2-fg-1)" }}>$15</b> each with no
            subscription, stepping down to $13 with volume. Have a quote from another provider?
            Send it over and we will do our best to match it.
          </p>
        </div>
        <div
          className="tp-price-grid"
          style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16, marginTop: 48, alignItems: "stretch" }}
        >
          {plans.map((p, i) => (
            <Reveal key={p.name} delay={i * 90}>
              <div
                className="tp-card"
                style={{
                  padding: 26,
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  position: "relative",
                  borderColor: p.highlight ? "var(--tp-accent)" : "var(--nj2-border)",
                  boxShadow: p.highlight ? "0 18px 44px -16px var(--tp-accent-ring)" : "var(--nj2-shadow-sm)",
                }}
              >
                {p.highlight && (
                  <span
                    style={{
                      position: "absolute",
                      top: -11,
                      left: 26,
                      fontFamily: "var(--nj2-font-mono)",
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: ".12em",
                      textTransform: "uppercase",
                      color: "#fff",
                      background: "var(--tp-accent)",
                      padding: "4px 10px",
                      borderRadius: 999,
                    }}
                  >
                    Most ordered
                  </span>
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 9,
                      background: "var(--tp-accent-soft)",
                      display: "grid",
                      placeItems: "center",
                      color: "var(--tp-accent)",
                    }}
                  >
                    <Icon name={p.icon} size={18} />
                  </span>
                  <div>
                    <div
                      style={{
                        fontFamily: "var(--nj2-font-display)",
                        fontWeight: 600,
                        fontSize: 17,
                        letterSpacing: "-.02em",
                      }}
                    >
                      {p.name}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--nj2-fg-3)" }}>{p.desc}</div>
                  </div>
                </div>
                <div style={{ margin: "20px 0 18px", display: "flex", alignItems: "baseline", gap: 6 }}>
                  <span
                    style={{
                      fontFamily: "var(--nj2-font-display)",
                      fontWeight: 600,
                      fontSize: 38,
                      letterSpacing: "-.03em",
                    }}
                    className="tp-num"
                  >
                    {p.price}
                  </span>
                  <span style={{ fontFamily: "var(--nj2-font-mono)", fontSize: 12, color: "var(--nj2-fg-3)" }}>
                    {p.unit}
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 9, flex: 1 }}>
                  {p.features.map((f) => (
                    <div
                      key={f}
                      style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: 13.5, color: "var(--nj2-fg-2)" }}
                    >
                      <Icon name="check" size={14} style={{ color: "var(--nj2-success)", marginTop: 2 }} /> {f}
                    </div>
                  ))}
                </div>
                <OrderButton
                  className={`nj2-btn nj2-btn-lg ${p.highlight ? "tp-btn-accent" : "nj2-btn-secondary"}`}
                  style={{ marginTop: 22, justifyContent: "center" }}
                >
                  {p.cta}
                </OrderButton>
              </div>
            </Reveal>
          ))}
        </div>
        {/* negotiation band */}
        <div
          className="tp-card"
          style={{
            marginTop: 20,
            padding: "22px 26px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 20,
            flexWrap: "wrap",
            borderColor: "var(--tp-accent)",
            background: "var(--tp-accent-soft)",
            boxShadow: "none",
          }}
        >
          <div style={{ flex: "1 1 420px" }}>
            <div
              style={{
                fontFamily: "var(--nj2-font-display)",
                fontWeight: 600,
                fontSize: 21,
                letterSpacing: "-.02em",
              }}
            >
              Our prices are open to negotiation.
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.55, color: "var(--nj2-fg-2)", marginTop: 6 }}>
              Tell us your monthly volume, or send us a quote you already have from another
              provider. We will work out a rate that fits your business.
            </div>
          </div>
          <a
            className="nj2-btn nj2-btn-lg tp-btn-accent"
            href="mailto:niel@roofdrafts.com?subject=Rate%20discussion"
            style={{ justifyContent: "center" }}
          >
            Negotiate a rate
          </a>
        </div>
        {/* volume tiers + sample offer */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: 14,
            flexWrap: "wrap",
            marginTop: 20,
            fontFamily: "var(--nj2-font-mono)",
            fontSize: 11.5,
            color: "var(--nj2-fg-3)",
          }}
        >
          <span>volume rates apply to agreed monthly volume</span>
          <span style={{ color: "var(--nj2-fg-4)" }}>/</span>
          <span>dedicated account manager at 51+ orders a month</span>
          <span style={{ color: "var(--nj2-fg-4)" }}>/</span>
          <span>one complimentary residential report</span>
        </div>
      </div>
    </section>
  );
}

/* ───────── CTA + FOOTER ───────── */
export function CTAFooter() {
  const cols: [string, [string, string][]][] = [
    [
      "Reports",
      [
        ["Residential", "#formats"],
        ["Commercial", "#formats"],
        ["Exterior walls", "#formats"],
        ["Sample work", "#sample"],
      ],
    ],
    [
      "Company",
      [
        ["How it works", "#how"],
        ["Coverage", "#coverage"],
        ["Pricing", "#pricing"],
        ["Free tools", "/tools"],
        ["Contact", "mailto:support@roofdrafts.com"],
      ],
    ],
    [
      "Legal",
      [
        ["Privacy policy", "#"],
        ["Terms", "#"],
        ["Accessibility", "#"],
        ["Turnaround", "#sla"],
      ],
    ],
  ];
  return (
    <section
      id="contact"
      style={{
        background: "var(--tp-navy-3)",
        color: "#fff",
        padding: "84px 28px 36px",
        position: "relative",
        overflow: "hidden",
        scrollMarginTop: 70,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 55% 70% at 18% 0%, color-mix(in srgb, var(--tp-accent) 26%, transparent), transparent 62%)",
        }}
      />
      <div className="tp-graph" style={{ position: "absolute", inset: 0, opacity: 0.04 }} />
      <div style={{ maxWidth: "var(--tp-maxw)", margin: "0 auto", position: "relative" }}>
        <div
          className="tp-cta-top"
          style={{
            display: "grid",
            gridTemplateColumns: "1.6fr 1fr",
            gap: 56,
            alignItems: "end",
            paddingBottom: 56,
            borderBottom: "1px solid rgba(191,228,239,.14)",
          }}
        >
          <div>
            <div
              style={{
                fontFamily: "var(--nj2-font-mono)",
                fontSize: 11,
                fontWeight: 500,
                letterSpacing: ".16em",
                textTransform: "uppercase",
                color: "#8AA6B0",
              }}
            >
              Get started
            </div>
            <h2
              style={{
                fontFamily: "var(--nj2-font-display)",
                fontWeight: 600,
                fontSize: "clamp(34px,4.4vw,58px)",
                letterSpacing: "-.04em",
                lineHeight: 1.04,
                margin: "14px 0 0",
                maxWidth: 680,
                textWrap: "balance",
              }}
            >
              Your next estimate is one address away.
            </h2>
            <p style={{ color: "rgba(255,255,255,.6)", fontSize: 16, marginTop: 16, maxWidth: 440, lineHeight: 1.55 }}>
              Drop a property address and have an estimate-ready report back before the day&apos;s
              done.
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <OrderButton className="nj2-btn nj2-btn-lg tp-btn-accent" style={{ justifyContent: "center" }}>
              Order a report <span>→</span>
            </OrderButton>
            <a
              className="nj2-btn nj2-btn-lg"
              href="mailto:support@roofdrafts.com?subject=Talk%20to%20an%20estimator"
              style={{
                background: "transparent",
                color: "#fff",
                borderColor: "rgba(191,228,239,.28)",
                justifyContent: "center",
              }}
            >
              Talk to an estimator
            </a>
            <div style={{ fontFamily: "var(--nj2-font-mono)", fontSize: 11, color: "#9FB6BF", textAlign: "center", marginTop: 4 }}>
              6–10 hr target turnaround · US service
            </div>
          </div>
        </div>
        <div
          className="tp-foot-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "2fr 1fr 1fr 1fr",
            gap: 40,
            paddingTop: 48,
            borderTop: "1px solid rgba(191,228,239,.10)",
            marginTop: 0,
          }}
        >
          <div>
            <Wordmark light size={34} />
            <div style={{ fontSize: 13, color: "#A6A6AE", marginTop: 14, maxWidth: 250, lineHeight: 1.55 }}>
              Precision roof diagrams &amp; reports for the people who build, restore and adjust.
            </div>
            <div
              style={{
                fontFamily: "var(--nj2-font-mono)",
                fontSize: 10.5,
                color: "#9FB6BF",
                marginTop: 14,
                lineHeight: 1.8,
              }}
            >
              <a href="mailto:support@roofdrafts.com" style={{ color: "inherit" }}>
                support@roofdrafts.com
              </a>{" "}
              ·{" "}
              <a href="tel:+18177131381" style={{ color: "inherit" }}>
                +1 (817) 713-1381
              </a>
              <br />
              611 South DuPont Highway, Dover, DE 19901, USA
            </div>
          </div>
          {cols.map(([h, links]) => (
            <div key={h}>
              <div
                style={{
                  fontFamily: "var(--nj2-font-mono)",
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: "#fff",
                  letterSpacing: ".14em",
                  textTransform: "uppercase",
                  marginBottom: 14,
                }}
              >
                {h}
              </div>
              {links.map(([it, href]) => (
                <a
                  key={it}
                  href={href}
                  style={{ display: "block", fontSize: 13, color: "#A6A6AE", padding: "5px 0", cursor: "pointer", textDecoration: "none" }}
                >
                  {it}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div
          style={{
            marginTop: 44,
            paddingTop: 22,
            borderTop: "1px solid rgba(191,228,239,.10)",
            display: "flex",
            justifyContent: "space-between",
            fontFamily: "var(--nj2-font-mono)",
            fontSize: 11,
            color: "rgba(191,228,239,.45)",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <span>© 2026 Roofdrafts</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <span className="tp-dot" style={{ color: "var(--nj2-success)", background: "var(--nj2-success)" }} /> All
            systems operational
          </span>
          <span>Dover, Delaware</span>
        </div>
      </div>
    </section>
  );
}
