"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { format, parseISO } from "date-fns";
import exercisesData from "@/data/exercises.json";
import programData from "@/data/program.json";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ExerciseDef {
  id: string;
  name: string;
  category: string;
  equipment: string;
  notes?: string;
}

interface ProgramSet {
  reps: number;
  weight: number;
  note?: string;
}

interface ProgramExercise {
  exerciseId: string;
  sets: ProgramSet[];
}

interface DayProgram {
  label: string;
  exercises: ProgramExercise[];
}

// ── Data ──────────────────────────────────────────────────────────────────────

const exerciseMap = new Map<string, ExerciseDef>(
  (exercisesData.exercises as ExerciseDef[]).map((e) => [e.id, e])
);

const program = programData.program as Record<string, DayProgram>;

// ── Storage helpers ───────────────────────────────────────────────────────────

function checkKey(date: string, exerciseId: string, setIndex: number): string {
  return `workout|${date}|${exerciseId}|${setIndex}`;
}

function overrideKey(
  date: string,
  exerciseId: string,
  setIndex: number,
  field: "reps" | "weight"
): string {
  return `workout|${date}|${exerciseId}|${setIndex}|${field}`;
}

function loadChecks(
  date: string,
  exercises: ProgramExercise[]
): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  exercises.forEach((ex) => {
    ex.sets.forEach((_, i) => {
      const key = checkKey(date, ex.exerciseId, i);
      result[key] = localStorage.getItem(key) === "1";
    });
  });
  return result;
}

function loadOverrides(
  date: string,
  exercises: ProgramExercise[]
): Record<string, number> {
  const result: Record<string, number> = {};
  exercises.forEach((ex) => {
    ex.sets.forEach((_, i) => {
      for (const field of ["reps", "weight"] as const) {
        const key = overrideKey(date, ex.exerciseId, i, field);
        const stored = localStorage.getItem(key);
        if (stored !== null) result[key] = Number(stored);
      }
    });
  });
  return result;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function todayString(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function dayOfWeek(dateStr: string): string {
  return format(parseISO(dateStr), "EEEE").toLowerCase();
}

// ── EditableNumber ─────────────────────────────────────────────────────────────
//
// Renders a tappable number that becomes an <input> when active.
// When the value differs from the program default, shows an amber accent.

function EditableNumber({
  value,
  defaultValue,
  checked,
  onSave,
}: {
  value: number;
  defaultValue: number;
  checked: boolean;
  onSave: (v: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const isModified = value !== defaultValue;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = useCallback(() => {
    const num = parseInt(draft, 10);
    if (!isNaN(num) && num >= 0) onSave(num);
    setEditing(false);
  }, [draft, onSave]);

  const cancel = () => setEditing(false);

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); commit(); }
          if (e.key === "Escape") { e.preventDefault(); cancel(); }
        }}
        // Stop the tap from also toggling the checkbox above/around this
        onClick={(e) => e.stopPropagation()}
        className="w-14 rounded bg-gray-700 border-b-2 border-emerald-500 text-white text-base text-center focus:outline-none"
        style={{ minHeight: "44px" }}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setDraft(String(value));
        setEditing(true);
      }}
      className={[
        "inline-flex items-center gap-1 rounded px-1",
        "hover:bg-gray-700 active:bg-gray-600 transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
        checked
          ? "line-through text-gray-400"
          : isModified
          ? "text-amber-400"
          : "text-gray-100",
      ].join(" ")}
      style={{ minHeight: "44px", minWidth: "44px" }}
    >
      {value}
      {isModified && !checked && (
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
      )}
    </button>
  );
}

// ── SetRow ─────────────────────────────────────────────────────────────────────
//
// NOTE: We intentionally do NOT wrap the whole row in a <label> — that would
// make clicks on the editable number buttons also toggle the checkbox.
// Instead, the checkbox gets its own narrow <label> for the tap target.

function SetRow({
  exerciseId,
  set,
  index,
  effectiveReps,
  effectiveWeight,
  checked,
  onToggle,
  onSaveOverride,
}: {
  exerciseId: string;
  set: ProgramSet;
  index: number;
  effectiveReps: number;
  effectiveWeight: number;
  checked: boolean;
  onToggle: (exerciseId: string, setIndex: number) => void;
  onSaveOverride: (
    exerciseId: string,
    setIndex: number,
    field: "reps" | "weight",
    value: number
  ) => void;
}) {
  const isCardio = set.reps === 0 && set.weight === 0;
  // Show the weight field if either the program default or the current override is non-zero
  const showWeight = set.weight > 0 || effectiveWeight > 0;

  const dimmed = "text-gray-400";
  const strikeClass = checked ? "line-through " + dimmed : "";

  return (
    <div
      className="flex items-center gap-3 py-2 px-1"
      style={{ minHeight: "44px" }}
    >
      {/* Checkbox — standalone label for proper tap target */}
      <label
        className="flex items-center justify-center flex-shrink-0 cursor-pointer"
        style={{ minWidth: "44px", minHeight: "44px" }}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onToggle(exerciseId, index)}
          className="w-6 h-6 rounded accent-emerald-500 cursor-pointer"
        />
      </label>

      {/* Set content */}
      <div className="flex items-center flex-wrap gap-x-1 text-base leading-none">
        <span className={`text-gray-500 ${strikeClass}`}>
          Set {index + 1}:
        </span>

        {isCardio ? (
          <span className={checked ? dimmed : "text-gray-100"}>
            {set.note ?? "—"}
          </span>
        ) : (
          <>
            <EditableNumber
              value={effectiveReps}
              defaultValue={set.reps}
              checked={checked}
              onSave={(v) => onSaveOverride(exerciseId, index, "reps", v)}
            />
            <span className={checked ? `${dimmed} line-through` : "text-gray-300"}>
              reps
            </span>

            {showWeight && (
              <>
                <span className={checked ? `${dimmed} line-through` : "text-gray-500"}>
                  ×
                </span>
                <EditableNumber
                  value={effectiveWeight}
                  defaultValue={set.weight}
                  checked={checked}
                  onSave={(v) => onSaveOverride(exerciseId, index, "weight", v)}
                />
                <span className={checked ? `${dimmed} line-through` : "text-gray-300"}>
                  lbs
                </span>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── ExerciseCard ───────────────────────────────────────────────────────────────

function ExerciseCard({
  programExercise,
  date,
  checks,
  overrides,
  onToggle,
  onSaveOverride,
}: {
  programExercise: ProgramExercise;
  date: string;
  checks: Record<string, boolean>;
  overrides: Record<string, number>;
  onToggle: (exerciseId: string, setIndex: number) => void;
  onSaveOverride: (
    exerciseId: string,
    setIndex: number,
    field: "reps" | "weight",
    value: number
  ) => void;
}) {
  const def = exerciseMap.get(programExercise.exerciseId);
  const name = def?.name ?? programExercise.exerciseId;

  const completed = programExercise.sets.filter(
    (_, i) => checks[checkKey(date, programExercise.exerciseId, i)]
  ).length;
  const total = programExercise.sets.length;
  const allDone = completed === total;

  return (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        allDone
          ? "bg-emerald-950 border-emerald-700"
          : "bg-gray-800 border-gray-700"
      }`}
    >
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-lg font-semibold text-white">{name}</h2>
        <span className="text-sm text-gray-400 tabular-nums">
          {completed}/{total}
        </span>
      </div>
      <div className="divide-y divide-gray-700">
        {programExercise.sets.map((set, i) => {
          const eid = programExercise.exerciseId;
          const effectiveReps =
            overrides[overrideKey(date, eid, i, "reps")] ?? set.reps;
          const effectiveWeight =
            overrides[overrideKey(date, eid, i, "weight")] ?? set.weight;
          return (
            <SetRow
              key={i}
              exerciseId={eid}
              set={set}
              index={i}
              effectiveReps={effectiveReps}
              effectiveWeight={effectiveWeight}
              checked={!!checks[checkKey(date, eid, i)]}
              onToggle={onToggle}
              onSaveOverride={onSaveOverride}
            />
          );
        })}
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function WorkoutPage() {
  const [selectedDate, setSelectedDate] = useState<string>(todayString());
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [overrides, setOverrides] = useState<Record<string, number>>({});

  const dow = dayOfWeek(selectedDate);
  const dayProgram: DayProgram = program[dow] ?? { label: "Rest", exercises: [] };
  const { label, exercises } = dayProgram;
  const isRestDay = exercises.length === 0;

  // Load both checks and overrides whenever the date changes
  useEffect(() => {
    setChecks(loadChecks(selectedDate, exercises));
    setOverrides(loadOverrides(selectedDate, exercises));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  const handleToggle = useCallback(
    (exerciseId: string, setIndex: number) => {
      const key = checkKey(selectedDate, exerciseId, setIndex);
      setChecks((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        if (next[key]) localStorage.setItem(key, "1");
        else localStorage.removeItem(key);
        return next;
      });
    },
    [selectedDate]
  );

  const handleSaveOverride = useCallback(
    (
      exerciseId: string,
      setIndex: number,
      field: "reps" | "weight",
      value: number
    ) => {
      const key = overrideKey(selectedDate, exerciseId, setIndex, field);
      localStorage.setItem(key, String(value));
      setOverrides((prev) => ({ ...prev, [key]: value }));
    },
    [selectedDate]
  );

  // Reset clears both checks AND overrides for the current date
  const handleReset = useCallback(() => {
    exercises.forEach((ex) => {
      ex.sets.forEach((_, i) => {
        localStorage.removeItem(checkKey(selectedDate, ex.exerciseId, i));
        localStorage.removeItem(
          overrideKey(selectedDate, ex.exerciseId, i, "reps")
        );
        localStorage.removeItem(
          overrideKey(selectedDate, ex.exerciseId, i, "weight")
        );
      });
    });
    setChecks(loadChecks(selectedDate, exercises));
    setOverrides(loadOverrides(selectedDate, exercises));
  }, [selectedDate, exercises]);

  const totalSets = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const completedSets = exercises.reduce(
    (sum, ex) =>
      sum +
      ex.sets.filter((_, i) => checks[checkKey(selectedDate, ex.exerciseId, i)])
        .length,
    0
  );
  const allComplete = totalSets > 0 && completedSets === totalSets;

  // Show Reset button if there are any checks OR any overrides
  const hasChanges =
    completedSets > 0 || Object.keys(overrides).length > 0;

  const displayDate = format(parseISO(selectedDate), "EEEE, MMMM d");

  return (
    <main className="min-h-screen bg-gray-900 text-white">
      <div className="mx-auto max-w-lg px-4 py-6 pb-16">
        {/* Header */}
        <h1 className="text-2xl font-bold tracking-tight mb-6">Workout Tracker</h1>

        {/* Date picker */}
        <div className="mb-6">
          <label className="block text-xs uppercase tracking-widest text-gray-500 mb-2">
            Date
          </label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full rounded-xl bg-gray-800 border border-gray-700 text-white px-4 text-base appearance-none focus:outline-none focus:ring-2 focus:ring-emerald-500"
            style={{ minHeight: "44px" }}
          />
          <div className="mt-2 flex items-center gap-2">
            <p className="text-sm text-gray-400">{displayDate}</p>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-700 text-gray-300">
              {label}
            </span>
          </div>
        </div>

        {/* Progress bar */}
        {!isRestDay && (
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <span
                className={`text-sm font-medium ${
                  allComplete ? "text-emerald-400" : "text-gray-300"
                }`}
              >
                {allComplete
                  ? "Workout complete!"
                  : `${completedSets} / ${totalSets} sets complete`}
              </span>
              {hasChanges && (
                <button
                  onClick={handleReset}
                  className="text-xs text-gray-500 hover:text-red-400 transition-colors px-2"
                  style={{ minHeight: "44px" }}
                >
                  Reset day
                </button>
              )}
            </div>
            <div className="h-2 rounded-full bg-gray-700 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  allComplete ? "bg-emerald-400" : "bg-emerald-600"
                }`}
                style={{
                  width:
                    totalSets > 0
                      ? `${(completedSets / totalSets) * 100}%`
                      : "0%",
                }}
              />
            </div>
          </div>
        )}

        {/* Workout content */}
        {isRestDay ? (
          <div className="rounded-2xl bg-gray-800 border border-gray-700 p-8 text-center">
            <div className="text-4xl mb-3">🛌</div>
            <p className="text-lg font-medium text-gray-200">Rest day</p>
            <p className="text-sm text-gray-500 mt-1">
              No workout scheduled — recover well.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {exercises.map((ex) => (
              <ExerciseCard
                key={ex.exerciseId}
                programExercise={ex}
                date={selectedDate}
                checks={checks}
                overrides={overrides}
                onToggle={handleToggle}
                onSaveOverride={handleSaveOverride}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
