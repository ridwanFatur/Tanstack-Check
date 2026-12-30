import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, keys, type ServerConfig } from "../api";
import { Btn, Select } from "./ui";

/** Set the artificial delay & simulated server errors. */
export function ServerControls() {
  const qc = useQueryClient();
  const { data: config } = useQuery({ queryKey: keys.config, queryFn: api.getConfig, staleTime: Infinity });

  const save = useMutation({
    mutationFn: api.setConfig,
    onSuccess: (c) => qc.setQueryData(keys.config, c), // use the response directly, no refetch
  });

  const reset = useMutation({
    mutationFn: api.reset,
    onSuccess: () => {
      qc.removeQueries({ type: "inactive", predicate: (q) => !String(q.queryKey[0]).startsWith("_") });
      qc.resetQueries({ predicate: (q) => !String(q.queryKey[0]).startsWith("_") });
      qc.getMutationCache().clear();
    },
  });

  const update = (patch: Partial<ServerConfig>) => config && save.mutate({ ...config, ...patch });

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Select
        label="server delay"
        value={config?.delay_ms ?? 600}
        onChange={(v) => update({ delay_ms: v })}
        options={[0, 300, 600, 1500, 3000].map((v) => ({ value: v, label: `${v} ms` }))}
      />
      <label className="flex cursor-pointer items-center gap-1.5">
        <input
          type="checkbox"
          checked={config?.fail_mutations ?? false}
          onChange={(e) => update({ fail_mutations: e.target.checked })}
        />
        <span className={config?.fail_mutations ? "font-semibold text-rose-600" : "text-slate-600"}>
          all mutations fail (500)
        </span>
      </label>
      <Btn onClick={() => reset.mutate()} disabled={reset.isPending}>
        reset data + cache
      </Btn>
    </div>
  );
}
