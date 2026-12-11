"use client";
import { useSetParam } from "@/components/app/bits";
import { Select } from "@/components/ui/form";

export function ExercisePicker({ exercises, value }: { exercises: { id: string; name: string }[]; value: string }) {
  const set = useSetParam();
  return (
    <Select className="h-7 w-44" value={value} onChange={(e) => set({ exercise: e.target.value })} aria-label="Exercise">
      {exercises.map((e) => (
        <option key={e.id} value={e.id}>
          {e.name}
        </option>
      ))}
    </Select>
  );
}
