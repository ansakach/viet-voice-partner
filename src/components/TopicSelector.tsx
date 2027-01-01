"use client";

import { useState } from "react";
import curriculum from "@/data/curriculum.json";

type Module = {
  id: string;
  title: string;
  course: string;
  title_en: string;
};

interface TopicSelectorProps {
  onSelect: (moduleId: string, mode: "guided" | "free") => void;
}

export default function TopicSelector({ onSelect }: TopicSelectorProps) {
  const [activeCourse, setActiveCourse] = useState<"VTN101" | "VTN102">(
    "VTN101"
  );

  const allModules = (curriculum as unknown as { modules: Module[] }).modules;
  const modules = allModules.filter((m) => m.course === activeCourse);

  return (
    <div className="p-4">
      {/* Course tabs */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveCourse("VTN101")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            activeCourse === "VTN101"
              ? "bg-emerald-600 text-white"
              : "bg-gray-200 text-gray-700"
          }`}
        >
          VTN 101
        </button>
        <button
          onClick={() => setActiveCourse("VTN102")}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            activeCourse === "VTN102"
              ? "bg-emerald-600 text-white"
              : "bg-gray-200 text-gray-700"
          }`}
        >
          VTN 102
        </button>
      </div>

      {/* Module grid */}
      <div className="grid grid-cols-2 gap-3">
        {modules.map((mod) => (
          <div
            key={mod.id}
            className="bg-white border rounded-lg p-3 shadow-sm"
          >
            <h3 className="font-medium text-sm text-gray-800 mb-1">
              {mod.title}
            </h3>
            <p className="text-xs text-gray-500 mb-3">{mod.title_en}</p>
            <div className="flex gap-2">
              <button
                onClick={() => onSelect(mod.id, "guided")}
                className="flex-1 text-xs bg-emerald-50 text-emerald-700 py-1.5 rounded-md hover:bg-emerald-100"
              >
                Hướng dẫn
              </button>
              <button
                onClick={() => onSelect(mod.id, "free")}
                className="flex-1 text-xs bg-gray-50 text-gray-700 py-1.5 rounded-md hover:bg-gray-100"
              >
                Tự do
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
