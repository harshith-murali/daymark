"use client";
import { useSetParam } from "@/components/app/bits";
import { Select } from "@/components/ui/form";

export function YearPicker({ years, value }: { years: number[]; value: number | null }) {
  const set = useSetParam();
  return (
    <Select className="ml-auto h-7 w-auto" value={value ?? ""} onChange={(e) => set({ year: e.target.value || null })} aria-label="Period">
      <option value="">Last 12 months</option>
      {years.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </Select>
  );
}
