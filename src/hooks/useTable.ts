import { useMemo, useState } from "react";
import { PAGE_SIZE } from "@/lib/constants";

type Accessor<T> = (row: T) => string | number | null | undefined;

/** Client-side search, filter, sort and pagination for tables and lists. */
export function useTable<T>(
  rows: T[] | undefined,
  opts: {
    searchKeys: Accessor<T>[];
    sorters?: Record<string, Accessor<T>>;
    defaultSort?: string;
    defaultDir?: "asc" | "desc";
    pageSize?: number;
    filter?: (row: T) => boolean;
  },
) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState(opts.defaultSort ?? "");
  const [dir, setDir] = useState<"asc" | "desc">(opts.defaultDir ?? "desc");
  const [page, setPage] = useState(1);
  const size = opts.pageSize ?? PAGE_SIZE;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = (rows ?? []).filter((r) => (opts.filter ? opts.filter(r) : true));
    if (q) list = list.filter((r) => opts.searchKeys.some((k) => String(k(r) ?? "").toLowerCase().includes(q)));
    const sorter = opts.sorters?.[sortKey];
    if (sorter) {
      list = [...list].sort((a, b) => {
        const av = sorter(a) ?? "";
        const bv = sorter(b) ?? "";
        const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
        return dir === "asc" ? cmp : -cmp;
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, sortKey, dir, opts.filter]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const pageRows = filtered.slice((current - 1) * size, current * size);

  const toggleSort = (key: string) => {
    if (key === sortKey) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSortKey(key);
      setDir("asc");
    }
  };

  return {
    search,
    setSearch: (s: string) => {
      setSearch(s);
      setPage(1);
    },
    sortKey,
    dir,
    toggleSort,
    setSortKey,
    setDir,
    page: current,
    pages,
    setPage,
    total: filtered.length,
    rows: pageRows,
    all: filtered,
    resetPage: () => setPage(1),
  };
}
