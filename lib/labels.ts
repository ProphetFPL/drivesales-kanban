import type { LabelColor } from "@/types/domain";

export const LABEL_COLORS: { value: LabelColor; name: string; className: string; swatch: string }[] = [
  { value: "green", name: "Green", className: "bg-emerald-500 text-white", swatch: "bg-emerald-500" },
  { value: "yellow", name: "Yellow", className: "bg-amber-300 text-amber-950", swatch: "bg-amber-300" },
  { value: "orange", name: "Orange", className: "bg-orange-500 text-white", swatch: "bg-orange-500" },
  { value: "red", name: "Red", className: "bg-red-500 text-white", swatch: "bg-red-500" },
  { value: "purple", name: "Purple", className: "bg-violet-500 text-white", swatch: "bg-violet-500" },
  { value: "blue", name: "Blue", className: "bg-blue-600 text-white", swatch: "bg-blue-600" },
  { value: "sky", name: "Sky", className: "bg-sky-400 text-sky-950", swatch: "bg-sky-400" },
  { value: "lime", name: "Lime", className: "bg-lime-400 text-lime-950", swatch: "bg-lime-400" },
  { value: "pink", name: "Pink", className: "bg-pink-500 text-white", swatch: "bg-pink-500" },
  { value: "gray", name: "Gray", className: "bg-slate-500 text-white", swatch: "bg-slate-500" },
];

export function labelClass(color: LabelColor): string {
  return LABEL_COLORS.find((c) => c.value === color)?.className ?? "bg-slate-500 text-white";
}
