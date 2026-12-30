"use client";

import { useId, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { calculateAccessories, calculateClaim, calculateRoof, pitchMultiplier, polygonMeasure, referenceScale, type Point } from "@/lib/roofMath";

import { RoofSatelliteMap, type RoofReference } from "./RoofSatelliteMap";

type Props = { onResult: (value: { summary: string; address?: string }) => void };
type Values = [label: string, value: string][];
const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
const fmt = (n: number, digits = 2) => new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);
const runs = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
const svgW = 420, svgH = 280, grid = 35;

function Num({ label, name, min = 0, max, step = "any", value, required = true }: {
  label: string; name: string; min?: number; max?: number; step?: number | "any"; value?: number; required?: boolean;
}) {
  return <label className="rt-field"><span>{label}</span><input name={name} type="number" min={min} max={max} step={step} defaultValue={value} required={required} /></label>;
}

function Select({ name, label, value, children }: { name: string; label: string; value?: string; children: ReactNode }) {
  return <label className="rt-field"><span>{label}</span><select name={name} defaultValue={value}>{children}</select></label>;
}

function Pitch({ min, max, value }: { min: number; max: number; value: number }) {
  return <Select name="pitch" label="Pitch (rise per 12 inches)" value={String(value)}>{runs(min, max).map(n => <option key={n} value={n}>{n}/12</option>)}</Select>;
}

function ErrorText({ error }: { error: string }) {
  return error ? <p role="alert" className="rt-muted">{error}</p> : null;
}

function Outputs({ values }: { values: Values | null }) {
  return <div aria-live="polite">{values ? <dl className="rt-output-grid">
    {values.map(([name, value]) => <div className="rt-output" key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
  </dl> : null}</div>;
}

function readNumber(f: FormData, name: string) {
  const text = String(f.get(name) ?? "").trim();
  if (text === "") throw new Error("Complete all required measurements.");
  return Number(text);
}

function optionalNumber(f: FormData, name: string) {
  return String(f.get(name) ?? "").trim() === "" ? undefined : readNumber(f, name);
}

function useCalculator(onResult: Props["onResult"]) {
  const [values, setValues] = useState<Values | null>(null);
  const [error, setError] = useState("");
  function calculate(e: FormEvent<HTMLFormElement>, task: (fields: FormData) => {
    values: Values; summary: string; address?: string;
  }) {
    e.preventDefault();
    try {
      const result = task(new FormData(e.currentTarget));
      setValues(result.values);
      setError("");
      onResult({ summary: result.summary, ...(result.address ? { address: result.address } : {}) });
    } catch (error) {
      setValues(null);
      setError(error instanceof Error ? error.message : "Check your inputs and try again.");
    }
  }
  function clear() { setValues(null); setError(""); }
  return { values, error, calculate, clear };
}

export function SatelliteCalculator({ onResult }: Props) {
  const [points, setPoints] = useState<Point[]>([]);
  const [reference, setReference] = useState<RoofReference | null>(null);
  const [scalePoints, setScalePoints] = useState<Point[]>([]);
  const [calibrating, setCalibrating] = useState(false);
  const [drawingHint, setDrawingHint] = useState("");
  const [address, setAddress] = useState("");
  const [x, setX] = useState("0");
  const [y, setY] = useState("0");
  const patternId = useId().replaceAll(":", "");
  const c = useCalculator(onResult);
  function add(point: Point) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    if (reference) {
      const fit = Math.min(svgW/reference.width, svgH/reference.height);
      const padX = (svgW - reference.width*fit)/2, padY = (svgH - reference.height*fit)/2;
      if (point.x*grid < padX - 0.18 || point.x*grid > svgW-padX+0.18 ||
          point.y*grid < padY - 0.18 || point.y*grid > svgH-padY+0.18) {
        setDrawingHint("Place the point inside the image, not in the border.");
        return;
      }
    }
    setDrawingHint("");
    if (calibrating) {
      setScalePoints(old => old.length < 2 ? [...old, point] : old);
      if (scalePoints.length === 1) setCalibrating(false);
    } else {
      setPoints(old => old.length < 50 ? [...old, point] : old);
    }
    c.clear();
  }
  function gridClick(e: MouseEvent<SVGSVGElement>) {
    if (!e.currentTarget.getScreenCTM()) return;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    if (point.x < 0 || point.y < 0 || point.x > svgW || point.y > svgH) return;
    const divisor = reference ? 100 : 4;
    const quantize = (n: number) => Math.round(n / grid * divisor) / divisor;
    add({ x: quantize(point.x), y: quantize(point.y) });
  }
  return <form onChange={c.clear} onSubmit={e => c.calculate(e, f => {
    const scale = reference ? referenceScale(scalePoints, readNumber(f,"knownFeet")) : readNumber(f,"scale");
    const { area, perimeter } = polygonMeasure(points, scale);
    const rise = readNumber(f,"pitch");
    const result = calculateRoof(area, rise, readNumber(f,"waste"), 3);
    return { values: [["Footprint", `${fmt(area)} sq ft`], ["Projected perimeter", `${fmt(perimeter)} ft`],
      ["Estimated sloped area", `${fmt(result.slopedArea)} sq ft`], ["Squares before waste", fmt(result.baseSquares)],
      ["Squares with waste", fmt(result.orderSquares)], ["Shingle bundles (3/square)", fmt(result.bundles,0)]],
      summary: `Calibrated outline estimate: ${fmt(area)} sq ft footprint; ${fmt(perimeter)} ft projected perimeter; ${rise}/12 assumed pitch.`,
      address: address.trim() };
  })}>
    <p className="rt-muted">Trace a roof on the grid, or overlay an aerial photo or plan you provide. This tool does not fetch imagery or geocode the address.</p>
    <RoofSatelliteMap onChange={image => {
      setReference(image);
      setPoints([]);
      setScalePoints([]);
      setCalibrating(Boolean(image));
      setDrawingHint("");
      c.clear();
    }} />
    <label className="rt-field"><span>Property address (optional)</span><input value={address} onChange={e => setAddress(e.target.value)} maxLength={180} placeholder="Enter an address to carry into the report request" /></label>
    <div className="rt-input-grid">
      {reference ? <Num key="image-scale" label="Known distance between scale points (ft)" name="knownFeet" min={0.01} max={10_000} />
        : <Num key="manual-grid-scale" label="Feet per grid square" name="scale" min={0.01} max={1000} value={10} />}
      <Pitch min={4} max={12} value={6} />
      <Select name="waste" label="Roof complexity / waste allowance" value="10">
        <option value="10">Simple gable · 10%</option><option value="15">Standard hip · 15%</option><option value="20">Complex valleys · 20%</option>
      </Select>
    </div>
    <p className="rt-muted">{reference
      ? "Select the two ends of a known horizontal distance on the image, then enter its length in feet. Next trace the roof corners in order."
      : "Set the scale using a known distance (for example, a 30 ft length over 3 grid squares means 10 ft per square). Add corners in order; the outline closes automatically."}</p>
    {reference && <div className="rt-controls">
      <button className="rt-button" type="button" onClick={() => {setScalePoints([]);setCalibrating(true);c.clear();}}>
        {calibrating ? "Restart scale marks" : "Reset scale marks"}
      </button>
      <span aria-live="polite">{calibrating ? `${scalePoints.length} of 2 scale points marked` : "Two scale points marked. Add roof corners next."}</span>
    </div>}
    <div role="group" aria-label="Roof outline">
      <svg onClick={gridClick} viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label="Roof tracing grid, 12 columns by 8 rows"
        style={{ width:"100%", maxWidth:620, height:"auto", display:"block", marginBlock:"1rem", cursor:"crosshair", border:"1px solid #94a3b8", borderRadius:12, background:"#f8fafc" }}>
        <defs><pattern id={patternId} width={grid} height={grid} patternUnits="userSpaceOnUse"><path d={`M ${grid} 0 L 0 0 0 ${grid}`} fill="none" stroke="#cbd5e1" /></pattern></defs>
        {reference && <image href={reference.url} width={svgW} height={svgH} preserveAspectRatio="xMidYMid meet" />}
        <rect width={svgW} height={svgH} fill={`url(#${patternId})`} opacity={reference ? 0.45 : 1} />
        {scalePoints.length === 2 && <line x1={scalePoints[0].x*grid} y1={scalePoints[0].y*grid} x2={scalePoints[1].x*grid} y2={scalePoints[1].y*grid} stroke="#f59e0b" strokeWidth="3" strokeDasharray="6 4" />}
        {scalePoints.map((p,i) => <circle key={i} cx={p.x*grid} cy={p.y*grid} r="5" fill="#f59e0b" stroke="white" strokeWidth="1.5" />)}
        {points.length >= 3
          ? <polygon points={points.map(p => `${p.x*grid},${p.y*grid}`).join(" ")} stroke="#0f766e" fill="#10b981" fillOpacity=".18" strokeWidth="3" />
          : <polyline points={points.map(p => `${p.x*grid},${p.y*grid}`).join(" ")} stroke="#0f766e" fill="none" strokeWidth="3" />}
        {points.map((p,i) => <circle key={i} cx={p.x*grid} cy={p.y*grid} r="5" fill="#0f766e" stroke="white" strokeWidth="1.5" />)}
      </svg>
      <div className="rt-input-grid">
        <label className="rt-field"><span>{calibrating ? "Scale point column (0–12)" : "Corner column (0–12)"}</span><input type="number" min="0" max="12" step={reference ? "0.01" : "0.25"} value={x} onChange={e => setX(e.target.value)} /></label>
        <label className="rt-field"><span>{calibrating ? "Scale point row (0–8)" : "Corner row (0–8)"}</span><input type="number" min="0" max="8" step={reference ? "0.01" : "0.25"} value={y} onChange={e => setY(e.target.value)} /></label>
      </div>
      <div className="rt-controls">
        <button className="rt-button" type="button" disabled={x.trim()==="" || y.trim()==="" || Number(x)<0 || Number(x)>12 || Number(y)<0 || Number(y)>8 || (!calibrating && points.length >= 50)} onClick={() => add({ x:Number(x), y:Number(y) })}>{calibrating ? "Add scale point" : "Add corner"}</button>
        <button className="rt-button" type="button" disabled={!points.length} onClick={() => {setPoints(old => old.slice(0,-1)); c.clear();}}>Undo last</button>
        <button className="rt-button" type="button" disabled={!points.length} onClick={() => {setPoints([]); c.clear();}}>Clear outline</button>
        {!reference && <button className="rt-button" type="button" onClick={() => {setPoints([{x:2,y:2},{x:8,y:2},{x:8,y:6},{x:2,y:6}]); c.clear();}}>Load sample outline</button>}
      </div>
      {drawingHint && <p role="status" className="rt-muted">{drawingHint}</p>}
      <p aria-live="polite" className="rt-muted">{points.length} {points.length === 1 ? "corner" : "corners"} placed</p>
    </div>
    <button className="rt-button" type="submit">Calculate roof estimate</button>
    <ErrorText error={c.error} /><Outputs values={c.values} />
    <p className="rt-muted">The outline is horizontal, not a facet survey. One predominant pitch can misstate multi-facet roofs. Request measured eaves, ridges and individual facets before ordering materials.</p>
  </form>;
}

export function PitchCalculator({ onResult }: Props) {
  const [byArea, setByArea] = useState(false);
  const c = useCalculator(onResult);
  return <>
    <form onChange={c.clear} onSubmit={e => c.calculate(e, f => {
      const area = byArea ? readNumber(f,"area") : readNumber(f,"length") * readNumber(f,"width");
      const rise = readNumber(f,"pitch");
      const result = calculateRoof(area, rise, readNumber(f,"waste"), readNumber(f,"bundles"));
      return { values: [["Pitch multiplier", fmt(result.multiplier,4)], ["Slope angle", `${fmt(result.degrees)}°`],
        ["Sloped area before waste", `${fmt(result.slopedArea)} sq ft`], ["Squares before waste", fmt(result.baseSquares)],
        ["Squares with waste", fmt(result.orderSquares)], ["Shingle bundles", fmt(result.bundles,0)],
        ["Underlayment (4-square rolls)", fmt(result.fourSquareRolls,0)], ["Underlayment (10-square rolls)", fmt(result.tenSquareRolls,0)],
        ["4 × 8 ft decking sheets", fmt(result.sheets,0)]],
        summary: `Roof planning estimate: ${rise}/12 pitch and ${fmt(result.orderSquares)} squares with waste.` };
    })}>
      <label className="rt-field"><span>Footprint input method</span><select value={byArea?"area":"dimensions"} onChange={e=>{setByArea(e.target.value==="area");c.clear();}}>
        <option value="dimensions">Length × width</option><option value="area">Known flat area</option></select></label>
      <div className="rt-input-grid">
        {byArea ? <Num label="Flat roof footprint (sq ft)" name="area" min={0.01} max={10_000_000} />
          : <><Num label="Footprint length (ft)" name="length" min={0.01} /><Num label="Footprint width (ft)" name="width" min={0.01} /></>}
        <Pitch min={1} max={18} value={6} />
        <Select name="waste" label="Waste percentage" value="10">{[10,12,15,17,20].map(n=><option key={n} value={n}>{n}%</option>)}</Select>
        <Select name="bundles" label="Shingle packaging assumption" value="3"><option value="3">Architectural or 3-tab · 3 bundles/square</option><option value="4">Designer/heavyweight · 4 bundles/square</option></Select>
      </div>
      <button className="rt-button" type="submit">Calculate materials</button>
      <ErrorText error={c.error} /><Outputs values={c.values} />
      <p className="rt-muted">A roofing square is 100 sq ft. Bundles, rolls and sheets round up and use the selected waste allowance. Verify package coverage, overlap and cut allowances with your supplier; measure each pitch separately on mixed roofs.</p>
    </form>
    <details><summary>Reference pitch multiplier table (1/12–18/12)</summary>
      <table style={{width:"100%",textAlign:"left"}}><caption>Area factors and slope angles for a single pitch</caption><thead><tr><th scope="col">Pitch</th><th scope="col">Multiplier</th><th scope="col">Angle</th></tr></thead>
      <tbody>{runs(1,18).map(n=><tr key={n}><th scope="row">{n}/12</th><td>{pitchMultiplier(n).toFixed(4)}</td><td>{fmt(Math.atan(n/12)*180/Math.PI)}°</td></tr>)}</tbody></table>
    </details>
  </>;
}

const checkItems = ["Steep access (check pitch and estimating rules)", "Two-story/high roof access", "Valley metal", "Step flashing", "Pipe boots", "Second-layer tear-off"];

export function SupplementCalculator({ onResult }: Props) {
  const c = useCalculator(onResult);
  const [justification,setJustification] = useState("");
  const [copyStatus,setCopyStatus] = useState("");
  return <form onChange={() => { c.clear(); setJustification(""); setCopyStatus(""); }} onSubmit={e => c.calculate(e, f => {
    const result = calculateAccessories({
      eaves:readNumber(f,"eaves"), rakes:readNumber(f,"rakes"), valleys:readNumber(f,"valleys"), ridgeHip:readNumber(f,"ridge"),
      wall:readNumber(f,"wall"), overhang:readNumber(f,"overhang"), rise:readNumber(f,"pitch"), courses:readNumber(f,"courses") as 1|2,
      shieldRollArea:readNumber(f,"shield"), starterBundleFeet:readNumber(f,"starter"), ridgeBundleFeet:readNumber(f,"cap"),
      valleyWidth:readNumber(f,"valleyWidth"),
    });
    const items = f.getAll("review").filter(x=>typeof x==="string" && checkItems.includes(x));
    const summary = `Accessory estimate: ${fmt(result.shieldArea)} sq ft shield, ${fmt(result.drip)} ft drip edge, ${fmt(result.starter)} ft starter and ${fmt(result.ridge)} ft ridge cap.`;
    setJustification(`${summary} These are preliminary measured quantities. ${items.length ? `Verify with job photos or measurements: ${items.join("; ")}.` : "Verify requirements and quantities before requesting any supplement."}`);
    setCopyStatus("");
    return { values:[["Ice & water coverage", `${fmt(result.shieldArea)} sq ft`], ["Ice & water rolls", fmt(result.shieldRolls,0)],
      ["Eave shield width used", `${fmt(result.eaveShieldWidth)} ft on slope`], ["Drip edge (10% allowance)", `${fmt(result.drip)} ft`],
      ["10 ft drip-edge sticks", fmt(result.dripSticks,0)], ["Starter strip", `${fmt(result.starter)} ft · ${fmt(result.starterBundles,0)} bundles`],
      ["Ridge and hip cap", `${fmt(result.ridge)} ft · ${fmt(result.ridgeBundles,0)} bundles`], ["Wall flashing to review", `${fmt(result.wall)} ft`]],
      summary: items.length ? `${summary} ${items.length} items flagged for review.` : summary };
  })}>
    <div className="rt-input-grid">
      <Num label="Eaves (linear ft)" name="eaves" value={0} /><Num label="Rakes (linear ft)" name="rakes" value={0} />
      <Num label="Valleys (linear ft)" name="valleys" value={0} /><Num label="Ridges + hips (linear ft)" name="ridge" value={0} />
      <Num label="Wall flashing (linear ft)" name="wall" value={0} /><Num label="Horizontal eave overhang (in)" name="overhang" value={12} max={240} />
      <Pitch min={0} max={18} value={6} />
      <Select name="courses" label="Minimum eave course width you intend" value="1"><option value="1">One 36 in course</option><option value="2">Two 36 in courses</option></Select>
      <Num label="Valley shield width (ft; 0 to exclude)" name="valleyWidth" value={3} max={30} />
      <Num label="Net shield coverage (sq ft per roll)" name="shield" min={1} value={195} />
      <Num label="Net starter coverage (ft per bundle)" name="starter" min={1} value={100} />
      <Num label="Net cap coverage (ft per bundle)" name="cap" min={1} value={25} />
    </div>
    <fieldset><legend>Items to verify before requesting a supplement</legend>
      <div className="rt-input-grid">{checkItems.map(label=><label key={label}><input type="checkbox" name="review" value={label} /> {label}</label>)}</div>
    </fieldset>
    <button className="rt-button" type="submit">Calculate accessories</button>
    <ErrorText error={c.error} /><Outputs values={c.values} />
    {justification && <div><label className="rt-field"><span>Supplement review summary</span><textarea readOnly value={justification} /></label>
      <button className="rt-button" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(justification);setCopyStatus("Copied.");}catch{setCopyStatus("Select the summary above and copy it manually.");}}}>Copy summary</button>
      <span aria-live="polite">{copyStatus}</span></div>}
    <p className="rt-muted">When an ice barrier is required, the <a href="https://codes.iccsafe.org/content/IRC2024V1.0/chapter-9-roof-assemblies">2024 IRC model code</a> describes extension at least 24 in inside the exterior wall line, with a minimum 36 in along the slope for slopes at or above 8/12. This estimate uses the larger of your course selection and that modeled distance. Confirm local adoption, exceptions and product instructions. Valley and eave areas are added without overlap deductions. Starter on both eaves and rakes and the packaging figures are editable planning assumptions, not carrier approval or warranty rules.</p>
  </form>;
}

export function DepreciationCalculator({ onResult }: Props) {
  const c = useCalculator(onResult);
  const [claim,setClaim] = useState<ReturnType<typeof calculateClaim>|null>(null);
  const clear = () => { setClaim(null); c.clear(); };
  return <form onChange={clear} onSubmit={e => c.calculate(e, f => {
    setClaim(null);
    const result = calculateClaim({ rcv:readNumber(f,"rcv"), deductible:readNumber(f,"deductible"), age:readNumber(f,"age"),
      lifespan:readNumber(f,"life"), recoverable:f.get("recoverable")==="yes", op:f.get("op") as "none"|"simple"|"compound",
      depreciableBasis:optionalNumber(f,"basis"), maxDepreciationPercent:readNumber(f,"cap") });
    setClaim(result);
    return { values:[["Modeled replacement cost", usd(result.replacement)], ["Modeled ACV before deductible", usd(result.acv)], ["Initial net payment estimate", usd(result.initial)],
      ["Policy deductible entered", usd(result.deductible)], ["Depreciation modeled", usd(result.depreciation)], ["Potential recoverable holdback", usd(result.holdback)],
      ["Optional O&P", `${usd(result.overhead)} overhead + ${usd(result.profit)} profit`], ["Estimated final net payment", usd(result.final)]],
      summary:"Calculated a replacement-cost and depreciation scenario; review the measurement needs before ordering." };
  })}>
    <div className="rt-input-grid">
      <Num label="Roof replacement cost before optional O&P ($)" name="rcv" max={10_000_000} />
      <Num label="Deductible ($)" name="deductible" max={10_000_000} value={0} />
      <Num label="Roof age (years)" name="age" max={150} />
      <Select name="life" label="Illustrative material lifespan" value="30"><option value="20">3-tab · 20 years</option><option value="30">Architectural · 30 years</option><option value="50">Metal/tile · 50 years</option></Select>
      <Num label="Depreciable amount only ($; blank uses base cost)" name="basis" required={false} />
      <Num label="Maximum depreciation assumption (%)" name="cap" max={100} value={100} />
      <Select name="recoverable" label="Depreciation recovery assumption" value="yes"><option value="yes">Recoverable if eligible</option><option value="no">Not recoverable</option></Select>
      <Select name="op" label="Overhead + profit if applicable" value="none"><option value="none">None / already included</option><option value="simple">10% + 10% on base · 20%</option><option value="compound">10% then 10% on subtotal · 21%</option></Select>
    </div>
    <button className="rt-button" type="submit">Compare claim amounts</button>
    <ErrorText error={c.error} /><Outputs values={c.values} />
    {claim && <div aria-label={`Modeled initial payment ${usd(claim.initial)} of ${usd(claim.final)} final net`}>
      <label><span>Initial payment share of estimated final net</span><progress style={{ display:"block", width:"100%" }} max={claim.final || 1} value={claim.initial} /></label>
    </div>}
    <p className="rt-muted">Illustration only, not a coverage or settlement decision. This uses straight-line depreciation subject to the entered cap. Enter the eligible depreciable amount rather than labor or other components if your policy or local rules exclude them. Optional O&amp;P is not presumed payable and must not be counted twice. Recoverable depreciation depends on your coverage, completed work, eligible receipts and deadlines. See the <a href="https://www.insurance.wa.gov/insurance-resources/home-insurance/home-insurance-claims/filing-homeowner-insurance-claim">Washington insurance regulator’s claim guide</a> for an example; your jurisdiction and policy may differ.</p>
  </form>;
}
