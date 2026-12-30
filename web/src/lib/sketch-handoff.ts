export const SKETCH_HANDOFF_ACTION = "order.sketch_handoff";
export type SketchHandoffState = "waiting" | "handed_off";

export function sketchHandoffState(meta: unknown): SketchHandoffState {
  return meta && typeof meta === "object" && "state" in meta && meta.state === "handed_off"
    ? "handed_off" : "waiting";
}

export function requestedSketch(notes: string | null): string {
  const first = notes?.split("\n", 1)[0];
  return first === "Requested sketch format: ESX" ? "ESX" :
    first === "Requested sketch format: XML" ? "XML" : "Editable sketch";
}
