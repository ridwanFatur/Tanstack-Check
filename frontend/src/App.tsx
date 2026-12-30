import { useState, type ComponentType } from "react";
import { CacheInspector } from "./components/CacheInspector";
import { ServerControls } from "./components/ServerControls";
import { ServerLog } from "./components/ServerLog";
import { BasicQueryDemo } from "./demos/BasicQueryDemo";
import { CreateDemo } from "./demos/CreateDemo";
import { GuidePage } from "./demos/GuidePage";
import { ListDetailDemo } from "./demos/ListDetailDemo";
import { MoreDemo } from "./demos/MoreDemo";
import { PostAsQueryDemo } from "./demos/PostAsQueryDemo";
import { UpdateDeleteDemo } from "./demos/UpdateDeleteDemo";

const tabs: { id: string; label: string; Comp: ComponentType }[] = [
  { id: "basic", label: "1. GET cache", Comp: BasicQueryDemo },
  { id: "list", label: "2. List & detail", Comp: ListDetailDemo },
  { id: "post-query", label: "3. POST as a query", Comp: PostAsQueryDemo },
  { id: "create", label: "4. POST create", Comp: CreateDemo },
  { id: "update", label: "5. PUT/PATCH/DELETE", Comp: UpdateDeleteDemo },
  { id: "more", label: "6. Infinite/poll/retry", Comp: MoreDemo },
  { id: "guide", label: "Guide", Comp: GuidePage },
];

function App() {
  const [tab, setTab] = useState(tabs[0].id);
  const Active = tabs.find((t) => t.id === tab)!.Comp;

  return (
    <div className="flex h-screen flex-col bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
        <h1 className="font-bold">TanStack Query Playground</h1>
        <ServerControls />
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`cursor-pointer whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
              tab === t.id ? "border-blue-600 font-semibold text-blue-700" : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_380px]">
        <main className="overflow-auto p-4">
          {/* Switching tabs = the demo component unmounts → its queries go inactive (watch gcTime in the Cache Inspector) */}
          <Active />
        </main>
        <aside className="grid min-h-0 grid-rows-2 gap-3 border-l border-slate-200 p-3">
          <ServerLog />
          <CacheInspector />
        </aside>
      </div>
    </div>
  );
}

export default App;
