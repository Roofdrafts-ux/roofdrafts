export const roofTools = [
  {slug:"esx-xml-viewer",name:"Free .ESX & .XML Estimate Viewer",short:"Estimate Viewer",label:"01 / FILES",description:"Open a supported insurance estimate archive, review line items, and export photos or a CSV. Files stay in this browser.",faqs:[
    ["Can I try it without an estimate?","Yes. Load the fictional roof claim sample to see the viewer and exports without using a customer document."],
    ["Are files uploaded?","No. The viewer reads files in your browser. The separate optional report request only sends the details you enter and approve."],
    ["Does every archive work?","No. The viewer shows fields available in supported XML layouts. An encrypted or unsupported archive may not open, and absent prices are not filled in."],
    ["Can I edit or convert the original archive?","No. The viewer never modifies your estimate. CSV and photo downloads are separate exports."]],
  },
  {slug:"satellite-roof-calculator",name:"Satellite Roof Area & Pitch Quick-Estimator",short:"Roof Area",label:"02 / MEASURE",description:"Draw a footprint from a scaled reference and estimate roof area, perimeter and bundles from the pitch you enter.",faqs:[
    ["Does typing the address measure the roof?","No. Enter an address for a future report, then draw from a reference you have calibrated. It does not create a satellite image or measure an address automatically."],
    ["What does scale calibration do?","It converts grid distances to feet using a known distance from your drawing or aerial reference."],
    ["How is sloped area calculated?","The drawn footprint is multiplied by the slope factor for the predominant pitch you selected."],
    ["Is this a verified measurement?","No. It is an estimate from a flat footprint and one pitch. Complex roofs need individual facet measurements."]],
  },
  {slug:"roof-supplement-calculator",name:"Roof Supplement & Accessory Calculator",short:"Supplement",label:"03 / TAKEOFF",description:"Estimate ice barrier, drip edge, starter and ridge-cap quantities from your measured roof edges.",faqs:[
    ["How do I estimate ice barrier?","Estimate width and length from the measured edge, overhang and wall coverage assumptions, then check the adopted code and installation instructions."],
    ["What is included in drip edge?","The estimate uses the eaves and rakes you enter, with a separately disclosed allowance."],
    ["Do manufacturers use the same bundle coverage?","No. Check the specific product and replace the assumed coverage where the calculator allows it."],
    ["Does a checklist guarantee a supplement?","No. It helps document your scope; coverage, required documentation and approval depend on the property, policy and carrier."]],
  },
  {slug:"roof-pitch-waste-calculator",name:"Roof Pitch, Squares & Waste Calculator",short:"Pitch & Waste",label:"04 / MATERIALS",description:"Turn measured footprint and pitch into roofing squares, shingle bundles, underlayment rolls and decking sheets.",faqs:[
    ["What is a roofing square?","One roofing square equals 100 square feet of roof surface."],
    ["How do I convert a pitch to area?","The slope multiplier is the square root of one plus the square of rise divided by twelve."],
    ["Why show waste separately?","Measured area and the amount to order are different. A waste allowance covers cuts and layout, not roof geometry."],
    ["Can I use the same waste percentage for every roof?","No. Pattern, valleys, hips, product and installation method affect waste. Use the estimate as a planning aid."]],
  },
  {slug:"rcv-acv-depreciation-calculator",name:"RCV, ACV, Depreciation & O&P Calculator",short:"RCV & ACV",label:"05 / CLAIMS",description:"Compare estimated replacement cost, cash value, deductible, recoverable depreciation and overhead and profit.",faqs:[
    ["What is RCV?","Replacement cost value is the estimated cost to replace the covered property under the assumed scope, before depreciation."],
    ["What is ACV?","Actual cash value may reflect depreciation or another calculation under the policy. This tool shows a simple age-and-life estimate, not a coverage decision."],
    ["What is recoverable depreciation?","Some policies let the insured request withheld depreciation when covered repairs are completed and documented. Check the policy and time limits."],
    ["Why can 10 plus 10 equal 21 percent?","Adding two ten-percent charges independently gives twenty percent. Applying the second ten percent to the first subtotal gives twenty-one percent. Entitlement is separate."]],
  },
] as const;
export type RoofTool = typeof roofTools[number];
export type RoofToolSlug = RoofTool["slug"];
export const roofToolPaths = ["/tools", ...roofTools.map(tool=>`/tools/${tool.slug}`)];
