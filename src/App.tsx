import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Play,
  RefreshCw,
  Search,
  Server,
  Terminal,
  AlertTriangle,
} from "lucide-react";
import type {
  BundleInfo,
  InvocationResult,
  PluginId,
  RepoConfig,
  RepositoryManifest,
  UniversalVideoMetadata,
  UniversalVideoPreview,
} from "./types";

type ActiveTab = "catalog" | "tester" | "bundle" | "compatibility";
type CatalogFilter =
  | "all"
  | "movies"
  | "tvshows"
  | "animes"
  | "doramas"
  | "trending"
  | "brands"
  | "top"
  | "creators"
  | "populares"
  | "latino";

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "Duración N/D";
  const mins = Math.round(seconds / 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  }
  return `${mins} min`;
}

export default function App() {
  const [activePlugin, setActivePlugin] = useState<PluginId>("pimpbunny");
  const [activeTab, setActiveTab] = useState<ActiveTab>("catalog");
  const [useResolver, setUseResolver] = useState<boolean>(true);
  const [customResolverUrl, setCustomResolverUrl] = useState<string>("");
  const [bundleInfo, setBundleInfo] = useState<BundleInfo | null>(null);

  // Catalog state
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeSearch, setActiveSearch] = useState<string>("");
  const [page, setPage] = useState<number>(0);
  const [items, setItems] = useState<UniversalVideoPreview[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Selected video metadata state
  const [selectedItem, setSelectedItem] = useState<UniversalVideoPreview | null>(null);
  const [selectedMeta, setSelectedMeta] = useState<UniversalVideoMetadata | null>(null);
  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(1);
  const [metaOutcome, setMetaOutcome] = useState<InvocationResult<UniversalVideoMetadata | null> | null>(null);
  const [metaLoading, setMetaLoading] = useState<boolean>(false);
  const [suggestions, setSuggestions] = useState<UniversalVideoPreview[]>([]);

  // Contract tester state
  const [testerMethod, setTesterMethod] = useState<string>("runFunctionalityTest");
  const [testerArgsJson, setTesterArgsJson] = useState<string>("[]");
  const [testerOutcome, setTesterOutcome] = useState<InvocationResult | null>(null);
  const [testerLoading, setTesterLoading] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string>("");

  // Repository config & manifests state
  const [repoInput, setRepoInput] = useState<string>("angel4833/Plugins-alfa");
  const [branchInput, setBranchInput] = useState<string>("main");
  const [githubManifest, setGithubManifest] = useState<RepositoryManifest | null>(null);
  const [localManifest, setLocalManifest] = useState<RepositoryManifest | null>(null);
  const [repoSaving, setRepoSaving] = useState<boolean>(false);
  const [repoMessage, setRepoMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const invokePlugin = useCallback(
    async <T,>(
      method: string,
      args: unknown[],
      pluginOverride?: PluginId
    ): Promise<InvocationResult<T>> => {
      const res = await fetch("/api/plugin/invoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plugin: pluginOverride || activePlugin,
          method,
          args,
          useResolver,
          resolverBase: customResolverUrl.trim() || undefined,
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as InvocationResult<T>;
    },
    [activePlugin, useResolver, customResolverUrl]
  );

  const loadBundleInfo = useCallback(
    async (resolverOverride?: string, pluginOverride?: PluginId) => {
      const targetPlugin = pluginOverride || activePlugin;
      try {
        const params = new URLSearchParams({ plugin: targetPlugin });
        if (resolverOverride) {
          params.set("resolverBase", resolverOverride);
        }
        const res = await fetch(`/api/plugin/info?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as BundleInfo;
          setBundleInfo(data);
          setCustomResolverUrl((prev) => prev || data.suggestedResolverUrl || "");
        }
      } catch {
        // Handled gracefully in bundle tab
      }
    },
    [activePlugin]
  );

  const loadRepoConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/repo/config");
      if (!res.ok) return;
      const data = (await res.json()) as {
        config: RepoConfig;
        githubManifest: RepositoryManifest;
        localManifest: RepositoryManifest;
      };
      if (data.config) {
        setRepoInput(data.config.githubRepo);
        setBranchInput(data.config.branch);
      }
      setGithubManifest(data.githubManifest || null);
      setLocalManifest(data.localManifest || null);
    } catch {
      // ignore initial repo fetch failure
    }
  }, []);

  const loadCatalog = useCallback(
    async (
      targetPage: number,
      query: string,
      filter: CatalogFilter = "all",
      pluginOverride?: PluginId
    ) => {
      const targetPlugin = pluginOverride || activePlugin;
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        let outcome: InvocationResult<UniversalVideoPreview[]>;
        if (query.trim()) {
          outcome = await invokePlugin<UniversalVideoPreview[]>(
            "getSearchResults",
            [{ searchString: query.trim() }, targetPage],
            targetPlugin
          );
        } else if (filter === "all") {
          outcome = await invokePlugin<UniversalVideoPreview[]>(
            "getHomePage",
            [targetPage],
            targetPlugin
          );
        } else {
          outcome = await invokePlugin<UniversalVideoPreview[]>(
            "getAuthorVideos",
            [`${filter}--catalog`, targetPage],
            targetPlugin
          );
        }

        if (outcome.error) {
          setCatalogError(outcome.error);
          setItems([]);
        } else {
          setItems(Array.isArray(outcome.result) ? outcome.result : []);
        }
      } catch (err) {
        setCatalogError(err instanceof Error ? err.message : "Error cargando catálogo");
      } finally {
        setCatalogLoading(false);
      }
    },
    [activePlugin, invokePlugin]
  );

  useEffect(() => {
    loadBundleInfo(undefined, activePlugin);
    loadCatalog(0, "", "all", activePlugin);
  }, [activePlugin, loadBundleInfo, loadCatalog]);

  useEffect(() => {
    loadRepoConfig();
  }, [loadRepoConfig]);

  const handleSwitchPlugin = (nextPlugin: PluginId) => {
    if (nextPlugin === activePlugin) return;
    setActivePlugin(nextPlugin);
    setCatalogFilter("all");
    setSearchQuery("");
    setActiveSearch("");
    setPage(0);
    setItems([]);
    setSelectedItem(null);
    setSelectedMeta(null);
    setMetaOutcome(null);
    setSuggestions([]);
    setTesterOutcome(null);
    setFailedImages({});
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    setActiveSearch(searchQuery.trim());
    loadCatalog(0, searchQuery.trim(), catalogFilter);
  };

  const handleResetHome = () => {
    setSearchQuery("");
    setActiveSearch("");
    setCatalogFilter("all");
    setPage(0);
    loadCatalog(0, "", "all");
  };

  const handleSelectVideo = async (item: UniversalVideoPreview) => {
    setSelectedItem(item);
    setSelectedMeta(null);
    setMetaOutcome(null);
    setSuggestions([]);
    setMetaLoading(true);
    try {
      const outcome = await invokePlugin<UniversalVideoMetadata | null>("getVideoMetadata", [
        item.iD,
        item,
      ]);
      setMetaOutcome(outcome);
      if (outcome.result) {
        setSelectedMeta(outcome.result);
        const firstSeason = outcome.result.activeEpisode?.seasonNumber
          || outcome.result.seasons?.[0]?.seasonNumber
          || 1;
        setSelectedSeasonNum(firstSeason);
      }
      const relOutcome = await invokePlugin<UniversalVideoPreview[]>("getVideoSuggestions", [
        item.iD,
        "",
        0,
      ]);
      if (Array.isArray(relOutcome.result)) {
        setSuggestions(relOutcome.result.slice(0, 4));
      }
    } catch (err) {
      setMetaOutcome({
        method: "getVideoMetadata",
        args: [item.iD],
        result: null,
        logs: [],
        networkTrace: [],
        durationMs: 0,
        error: err instanceof Error ? err.message : "Error obteniendo metadatos",
      });
    } finally {
      setMetaLoading(false);
    }
  };

  const handleRunTester = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesterLoading(true);
    try {
      const parsedArgs = JSON.parse(testerArgsJson || "[]");
      if (!Array.isArray(parsedArgs)) {
        throw new Error("Los argumentos deben ser un arreglo JSON, ej: [0]");
      }
      const outcome = await invokePlugin(testerMethod, parsedArgs);
      setTesterOutcome(outcome);
    } catch (err) {
      setTesterOutcome({
        method: testerMethod,
        args: [],
        result: null,
        logs: [],
        networkTrace: [],
        durationMs: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesterLoading(false);
    }
  };

  const handlePresetMethod = (method: string, args: unknown[]) => {
    setTesterMethod(method);
    setTesterArgsJson(JSON.stringify(args));
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 1600);
  };

  const handleConfigureRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setRepoSaving(true);
    setRepoMessage(null);
    try {
      const res = await fetch("/api/repo/configure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          githubRepo: repoInput.trim(),
          branch: branchInput.trim() || "main",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        config?: RepoConfig;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      await loadRepoConfig();
      await loadBundleInfo(useResolver ? customResolverUrl.trim() : "none");
      setRepoMessage({
        type: "ok",
        text: `Manifiestos y plugin.zip actualizados para ${data.config?.githubRepo || repoInput}@${data.config?.branch || branchInput}.`,
      });
    } catch (err) {
      setRepoMessage({
        type: "err",
        text: err instanceof Error ? err.message : "No se pudo actualizar el repositorio",
      });
    } finally {
      setRepoSaving(false);
    }
  };

  const zipDownloadHref = `/api/plugin/zip?plugin=${encodeURIComponent(
    activePlugin
  )}&resolverBase=${encodeURIComponent(
    useResolver && customResolverUrl.trim() ? customResolverUrl.trim() : "none"
  )}`;
  const bundleDownloadHref = `/api/plugin/bundle.js?plugin=${encodeURIComponent(
    activePlugin
  )}&resolverBase=${encodeURIComponent(
    useResolver && customResolverUrl.trim() ? customResolverUrl.trim() : "none"
  )}`;

  const streamEntries = selectedMeta?.m3u8Uris ? Object.entries(selectedMeta.m3u8Uris) : [];
  const isSoloLatino = activePlugin === "sololatino";
  const isPimpBunny = activePlugin === "pimpbunny";
  const isAnimeLatinoHD = activePlugin === "animelatinohd";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className="text-left text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPimpBunny
              ? "PimpBunny Plugin"
              : isAnimeLatinoHD
              ? "AnimeLatinoHD Plugin"
              : isSoloLatino
              ? "SoloLatino.net Plugin"
              : "Pelisplus Plugin"}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab("catalog")}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === "catalog"
                  ? "text-slate-900 underline underline-offset-8 decoration-2 decoration-indigo-600"
                  : "hover:text-slate-900"
              }`}
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("tester")}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === "tester"
                  ? "text-slate-900 underline underline-offset-8 decoration-2 decoration-indigo-600"
                  : "hover:text-slate-900"
              }`}
            >
              Probador API
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("bundle");
                loadBundleInfo(useResolver ? customResolverUrl.trim() : "none");
              }}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === "bundle"
                  ? "text-slate-900 underline underline-offset-8 decoration-2 decoration-indigo-600"
                  : "hover:text-slate-900"
              }`}
            >
              Paquete & Código
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("compatibility")}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === "compatibility"
                  ? "text-slate-900 underline underline-offset-8 decoration-2 decoration-indigo-600"
                  : "hover:text-slate-900"
              }`}
            >
              Compatibilidad
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <a
              href={zipDownloadHref}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar plugin.zip
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {/* Mobile navigation */}
        <div className="mb-6 flex md:hidden items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1">
          {(
            [
              ["catalog", "Catálogo"],
              ["tester", "Probador API"],
              ["bundle", "Paquete"],
              ["compatibility", "Compatibilidad"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                activeTab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Workspace Toolbar (Plugin Switcher + Mode Switch + Summary) */}
        <section className="mb-8 flex flex-col gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
              {isPimpBunny
                ? "Banco de pruebas PimpBunny.com para Hedon Haven"
                : isAnimeLatinoHD
                ? "Banco de pruebas AnimeLatinoHD para KinoYomi y Hedon Haven"
                : isSoloLatino
                ? "Banco de pruebas SoloLatino.net para Hedon Haven"
                : "Banco de pruebas Pelisplus para Hedon Haven"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              <span>
                {bundleInfo?.pluginYaml?.metadata?.codeName ||
                  (isPimpBunny
                    ? "com.angel4833.pimpbunny"
                    : isAnimeLatinoHD
                    ? "com.angel4833.animelatinohd"
                    : isSoloLatino
                    ? "com.angel4833.sololatino"
                    : "com.angel4833.pelisplus")}
              </span>
              <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
              <span>{bundleInfo?.pluginYaml?.metadata?.version || "v0.1.0"}</span>
              <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
              <span>
                Fuente:{" "}
                {isPimpBunny
                  ? "pimpbunny.com"
                  : isAnimeLatinoHD
                  ? "animelatinohd.com"
                  : isSoloLatino
                  ? "sololatino.net"
                  : "pelisplus.la"}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => handleSwitchPlugin("animelatinohd")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isAnimeLatinoHD ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                AnimeLatinoHD
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPlugin("pimpbunny")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isPimpBunny ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                PimpBunny
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPlugin("sololatino")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSoloLatino ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                SoloLatino.net
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPlugin("pelisplus")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !isPimpBunny && !isSoloLatino && !isAnimeLatinoHD
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Pelisplus.la
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => setUseResolver(true)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  useResolver ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {isPimpBunny
                  ? "Astro + OpenPlayer (MP4)"
                  : isAnimeLatinoHD
                  ? "Next.js Series + Multi-Server"
                  : isSoloLatino
                  ? "Embed69 AES + Laravel"
                  : "Con Resolver GET-a-POST"}
              </button>
              <button
                type="button"
                onClick={() => setUseResolver(false)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !useResolver ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Solo GET directo (sin servidor)
              </button>
            </div>
          </div>
        </section>

        {/* TAB 1: CATALOG EXPLORER */}
        {activeTab === "catalog" && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                  {(
                    isPimpBunny
                      ? ([
                          ["all", "Recientes"],
                          ["top", "Top"],
                          ["creators", "Creadoras"],
                        ] as const)
                      : isAnimeLatinoHD
                      ? ([
                          ["all", "Series"],
                          ["populares", "Populares"],
                          ["latino", "Latino"],
                          ["movies", "Películas"],
                        ] as const)
                      : isSoloLatino
                      ? ([
                          ["all", "Todo"],
                          ["movies", "Películas"],
                          ["tvshows", "Series"],
                          ["animes", "Animes"],
                          ["doramas", "Doramas"],
                        ] as const)
                      : ([
                          ["all", "Todo"],
                          ["movies", "Películas"],
                          ["tvshows", "Series"],
                          ["animes", "Animes"],
                        ] as const)
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setCatalogFilter(key);
                        setActiveSearch("");
                        setSearchQuery("");
                        setPage(0);
                        loadCatalog(0, "", key);
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        catalogFilter === key && !activeSearch
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        isPimpBunny
                          ? "Buscar video o creadora en pimpbunny.com..."
                          : isAnimeLatinoHD
                          ? "Buscar serie o película anime en animelatinohd.com..."
                          : isSoloLatino
                          ? "Buscar película, serie, anime o dorama en sololatino.net..."
                          : "Buscar película, serie o anime en pelisplus.la..."
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Buscar
                  </button>
                  {activeSearch && (
                    <button
                      type="button"
                      onClick={handleResetHome}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Inicio
                    </button>
                  )}
                </form>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={page <= 0 || catalogLoading}
                    onClick={() => {
                      const next = Math.max(0, page - 1);
                      setPage(next);
                      loadCatalog(next, activeSearch, catalogFilter);
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-[4.5rem] text-center text-xs font-medium text-slate-600 tabular-nums">
                    Página {page + 1}
                  </span>
                  <button
                    type="button"
                    disabled={catalogLoading || items.length === 0}
                    onClick={() => {
                      const next = page + 1;
                      setPage(next);
                      loadCatalog(next, activeSearch, catalogFilter);
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    aria-label="Página siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {catalogError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  Error ejecutando el plugin: {catalogError}
                </div>
              )}

              {catalogLoading ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                    >
                      <div className="aspect-[2/3] w-full animate-pulse bg-slate-200" />
                      <div className="p-3 space-y-2">
                        <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
                  <Film className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-900">
                    {isPimpBunny
                      ? "Sin resultados o Bunny Shield limitó la consulta desde esta IP"
                      : isAnimeLatinoHD
                      ? "animelatinohd.com bloquea IPs de servidores cloud (Cloudflare 403)"
                      : isSoloLatino
                      ? "sololatino.net bloquea IPs de servidores cloud (Cloudflare 403)"
                      : "Sin resultados en esta consulta"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {isPimpBunny
                      ? "pimpbunny.com activa Bunny Shield tras ráfagas desde IPs cloud. En KinoYomi/Android o tras esperar unos segundos vuelve a responder HTTP 200."
                      : isAnimeLatinoHD
                      ? "En KinoYomi desde Android (IP residencial) www.animelatinohd.com carga el catálogo __NEXT_DATA__, la lista de episodios completos y los servidores Latino/Subtitulado."
                      : isSoloLatino
                      ? "Desde Android en KinoYomi (IP residencial o WebView cf_clearance) el catálogo, las temporadas y /api/player-url cargan en vivo. Aquí puedes probar en vivo la extracción AES + .m3u8 de Embed69."
                      : "Prueba otra búsqueda o vuelve al listado principal de estrenos."}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetHome}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Reintentar catálogo
                    </button>
                    {isSoloLatino && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectVideo({
                            iD: "embed69--tt0111161",
                            title: "Embed69 · Cadena de Sueños (LAT/ESP/SUB)",
                            plugin: "com.angel4833.sololatino",
                            thumbnail: null,
                            duration: 0,
                            viewsTotal: 0,
                            ratingsPositivePercent: null,
                            authorName: "SoloLatino · Embed69",
                            authorID: "peliculas--catalog",
                          })
                        }
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer"
                      >
                        Probar Embed69 AES + .m3u8 en vivo
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {items.map((item) => {
                    const isSelected = selectedItem?.iD === item.iD;
                    const showFallback = !item.thumbnail || failedImages[item.iD];
                    return (
                      <button
                        key={item.iD}
                        type="button"
                        onClick={() => handleSelectVideo(item)}
                        className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-indigo-600 bg-white ring-2 ring-indigo-600/20"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-100">
                          {showFallback ? (
                            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 p-4 text-center text-white">
                              <Film className="mb-2 h-7 w-7 text-slate-300" />
                              <span className="line-clamp-3 text-xs font-medium">{item.title}</span>
                            </div>
                          ) : (
                            <img
                              src={item.thumbnail || ""}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [item.iD]: true }))
                              }
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                            />
                          )}
                        </div>
                        <div className="flex flex-1 flex-col justify-between p-3">
                          <h2 className="line-clamp-2 text-sm font-semibold text-slate-900">
                            {item.title}
                          </h2>
                          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                            <span>{item.authorName}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{formatDuration(item.duration)}</span>
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Detail & Multi-Server Inspector */}
            <aside className="lg:col-span-5">
              <div className="sticky top-20 rounded-lg border border-slate-200 bg-white p-5">
                {!selectedItem ? (
                  <div className="py-10 text-center">
                    <Play className="mx-auto h-8 w-8 text-slate-300" />
                    <h2 className="mt-3 text-sm font-semibold text-slate-900">
                      Selecciona un título del catálogo
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Al elegir una película o serie ejecutaremos{" "}
                      <span className="font-mono">getVideoMetadata</span> dentro del sandbox para
                      extraer servidores y enlaces <span className="font-mono">.m3u8</span>.
                    </p>
                  </div>
                ) : metaLoading ? (
                  <div className="space-y-4 py-4">
                    <div className="h-5 w-2/3 animate-pulse rounded bg-slate-200" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200" />
                    <div className="h-24 w-full animate-pulse rounded bg-slate-100" />
                    <div className="h-28 w-full animate-pulse rounded bg-slate-100" />
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs font-medium text-slate-500 font-mono">
                        {selectedItem.iD}
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-slate-900">
                        {selectedMeta?.title || selectedItem.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        <span>{selectedMeta?.authorName || selectedItem.authorName}</span>
                        {selectedMeta?.categories && selectedMeta.categories.length > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{selectedMeta.categories.join(", ")}</span>
                          </>
                        )}
                      </p>
                    </div>

                    {selectedMeta?.seasons && selectedMeta.seasons.length > 0 && (
                      <div className="border-t border-slate-100 pt-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-slate-700">
                            Temporadas y episodios
                          </h3>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {selectedMeta.seasons.length} temporadas
                          </span>
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {selectedMeta.seasons.map((season) => (
                            <button
                              key={season.seasonNumber}
                              type="button"
                              onClick={() => setSelectedSeasonNum(season.seasonNumber)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                selectedSeasonNum === season.seasonNumber
                                  ? "bg-slate-900 text-white"
                                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              T{season.seasonNumber} ({season.episodeCount})
                            </button>
                          ))}
                        </div>

                        <div className="mt-2.5 max-h-52 space-y-1.5 overflow-y-auto pr-1">
                          {(
                            selectedMeta.seasons.find(
                              (s) => s.seasonNumber === selectedSeasonNum
                            )?.episodes || []
                          ).map((ep) => {
                            const isCurrentEp = selectedMeta.activeEpisode?.iD === ep.iD;
                            return (
                              <button
                                key={ep.iD}
                                type="button"
                                onClick={() =>
                                  handleSelectVideo({
                                    iD: ep.iD,
                                    title: ep.title,
                                    plugin: selectedMeta.plugin,
                                    thumbnail: ep.thumbnail,
                                    duration: ep.duration,
                                    viewsTotal: 0,
                                    ratingsPositivePercent: null,
                                    authorName: selectedMeta.authorName,
                                    authorID: selectedMeta.authorID,
                                  })
                                }
                                className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                                  isCurrentEp
                                    ? "border-indigo-600 bg-indigo-50 text-indigo-950"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                }`}
                              >
                                <span className="truncate font-medium">
                                  S{String(ep.seasonNumber).padStart(2, "0")}E
                                  {String(ep.episodeNumber).padStart(2, "0")} · {ep.title}
                                </span>
                                <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                                  {ep.duration > 0 ? `${Math.round(ep.duration / 60)}m` : "Play"}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {selectedMeta?.description && (
                      <div className="border-t border-slate-100 pt-4">
                        <h3 className="text-xs font-semibold text-slate-700">
                          Sinopsis y servidores detectados
                        </h3>
                        <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 font-sans">
                          {selectedMeta.description}
                        </pre>
                      </div>
                    )}

                    <div className="border-t border-slate-100 pt-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-slate-700">
                          Streams extraídos (m3u8Uris)
                        </h3>
                        <span className="text-xs font-medium text-slate-500 tabular-nums">
                          {streamEntries.length} calidades
                        </span>
                      </div>

                      {streamEntries.length > 0 ? (
                        <div className="mt-2.5 space-y-2">
                          {streamEntries.map(([quality, url]) => (
                            <div
                              key={quality}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-slate-900 tabular-nums">
                                  {quality}p {url.includes(".mp4") ? "MP4 directo" : "HLS (.m3u8)"}
                                </p>
                                <p className="truncate font-mono text-[11px] text-slate-500">
                                  {url}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(`stream-${quality}`, url)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                              >
                                <Copy className="h-3 w-3" />
                                {copiedKey === `stream-${quality}` ? "Copiado" : "Copiar"}
                              </button>
                            </div>
                          ))}

                          {selectedMeta?.playbackHttpHeaders?.["X-XVS-Playback"] && (
                            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                              <div className="flex items-center gap-1.5 font-semibold">
                                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                                Header X-XVS-Playback incluido automáticamente
                              </div>
                              <p className="mt-1 truncate font-mono text-[11px] text-emerald-800">
                                X-XVS-Playback: {selectedMeta.playbackHttpHeaders["X-XVS-Playback"]}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="mt-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <AlertTriangle className="h-4 w-4 text-amber-700" />
                            {isPimpBunny
                              ? "Sin streams extraídos (posible bloqueo Bunny Shield)"
                              : isAnimeLatinoHD
                              ? "Bloqueo Cloudflare WAF en animelatinohd.com"
                              : isSoloLatino
                              ? "Bloqueo Cloudflare WAF en sololatino.net"
                              : "Sin stream directo en modo GET puro"}
                          </div>
                          <p className="mt-1 leading-relaxed">
                            {isPimpBunny
                              ? "PimpBunny entrega los MP4 (2K/1080p/720p) dentro de la isla Astro OpenPlayer. Si Bunny Shield devolvió HTTP 403 a la IP del servidor, en Android/KinoYomi funciona directo."
                              : isAnimeLatinoHD
                              ? "www.animelatinohd.com bloquea IPs de servidores cloud con HTTP 403. En KinoYomi desde Android carga episodios, temporadas y servidores Latino/Subtitulado directamente."
                              : isSoloLatino
                              ? "sololatino.net responde 403 desde IPs cloud. En Android (KinoYomi) el plugin extrae CSRF directo de la ficha, consulta rutas player detectadas y usa respaldo Embed69/Xupalace por IMDb si /api/player-url da 404."
                              : useResolver
                              ? "No se pudo extraer un .m3u8 de los servidores de este título."
                              : "En modo GET puro sin resolver, vimeos.net devuelve un formulario POST (pg_challenge) que QuickJS de Hedon Haven no puede enviar. Activa 'Con Resolver GET-a-POST' arriba para probar la extracción real."}
                          </p>
                        </div>
                      )}
                    </div>

                    {metaOutcome && (
                      <div className="border-t border-slate-100 pt-4">
                        <h3 className="text-xs font-semibold text-slate-700">
                          Traza de red y logs ({metaOutcome.durationMs} ms)
                        </h3>
                        <div className="mt-2 max-h-40 overflow-auto rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                          {metaOutcome.networkTrace.map((t, i) => (
                            <div key={i} className="truncate">
                              <span className={t.status === 200 ? "text-emerald-400" : "text-amber-400"}>
                                [{t.status}]
                              </span>{" "}
                              {t.durationMs}ms · {t.url}
                            </div>
                          ))}
                          {metaOutcome.logs.map((l, i) => (
                            <div key={`log-${i}`} className="mt-1 text-slate-400">
                              [{l.level}] {l.message}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {suggestions.length > 0 && (
                      <div className="border-t border-slate-100 pt-4">
                        <h3 className="text-xs font-semibold text-slate-700">
                          Relacionados (getVideoSuggestions)
                        </h3>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          {suggestions.map((rel) => (
                            <button
                              key={rel.iD}
                              type="button"
                              onClick={() => handleSelectVideo(rel)}
                              className="truncate rounded-md border border-slate-200 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              {rel.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: CONTRACT TESTER */}
        {activeTab === "tester" && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Invocar función del contrato
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Ejecuta cualquier método exportado de <span className="font-mono">bundle.js</span>{" "}
                  en el sandbox aislado con el puente <span className="font-mono">httpRequest</span>.
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePresetMethod("runFunctionalityTest", [])}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    runFunctionalityTest
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePresetMethod("getHomePage", [0])}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    getHomePage(0)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetMethod("getSearchResults", [
                        {
                          searchString: isPimpBunny
                            ? "asian"
                            : isAnimeLatinoHD
                            ? "solo leveling"
                            : isSoloLatino
                            ? "naruto"
                            : "batman",
                        },
                        0,
                      ])
                    }
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    getSearchResults("
                    {isPimpBunny
                      ? "asian"
                      : isAnimeLatinoHD
                      ? "solo leveling"
                      : isSoloLatino
                      ? "naruto"
                      : "batman"}
                    ")
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetMethod("parseExternalLink", [
                        isPimpBunny
                          ? "https://pimpbunny.com/onlyfans-creators/asian-candy/"
                          : isAnimeLatinoHD
                          ? "https://www.animelatinohd.com/anime/ore-dake-level-up-na-ken"
                          : isSoloLatino
                          ? "https://sololatino.net/animes/solo-leveling"
                          : "https://pelisplus.la/peliculas/el-club-del-pie-izquierdo-2026",
                      ])
                    }
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    parseExternalLink
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetMethod("getAuthorVideos", [
                        isPimpBunny
                          ? "creators--catalog"
                          : isAnimeLatinoHD
                          ? "latino--catalog"
                          : isSoloLatino
                          ? "animes--catalog"
                          : "tvshows--catalog",
                        0,
                      ])
                    }
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    getAuthorVideos(
                    {isPimpBunny
                      ? "creators"
                      : isAnimeLatinoHD
                      ? "latino"
                      : isSoloLatino
                      ? "animes"
                      : "series"}
                    )
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetMethod(
                        isPimpBunny
                          ? "getAuthorPage"
                          : isSoloLatino
                          ? "getVideoMetadata"
                          : "getSeriesEpisodes",
                        [
                          isPimpBunny
                            ? "creator--asian-candy"
                            : isAnimeLatinoHD
                            ? "alhd--anime--ore-dake-level-up-na-ken"
                            : isSoloLatino
                            ? "embed69--tt0111161"
                            : "tvshows--101195--batman-el-valiente-2008",
                        ]
                      )
                    }
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {isPimpBunny
                      ? "getAuthorPage(asian-candy)"
                      : isAnimeLatinoHD
                      ? "getSeriesEpisodes(solo-leveling)"
                      : isSoloLatino
                      ? "getVideoMetadata(embed69)"
                      : "getSeriesEpisodes(batman)"}
                  </button>
                </div>

                <form onSubmit={handleRunTester} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Método</label>
                    <select
                      value={testerMethod}
                      onChange={(e) => setTesterMethod(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-mono focus:border-indigo-600 focus:outline-none"
                    >
                      {(bundleInfo?.exportedMethods || [
                        "init",
                        "runFunctionalityTest",
                        "parseExternalLink",
                        "getHomePage",
                        "getSearchSuggestions",
                        "getSearchResults",
                        "getVideoMetadata",
                        "getVideoSuggestions",
                        "getAuthorPage",
                        "getAuthorVideos",
                      ]).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Argumentos (JSON Array)
                    </label>
                    <textarea
                      rows={4}
                      value={testerArgsJson}
                      onChange={(e) => setTesterArgsJson(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={testerLoading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-4 w-4 ${testerLoading ? "animate-spin" : ""}`} />
                    {testerLoading ? "Ejecutando..." : "Ejecutar método"}
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-slate-500" />
                    <h2 className="text-sm font-semibold text-slate-900">Resultado de ejecución</h2>
                  </div>
                  {testerOutcome && (
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {testerOutcome.durationMs} ms
                    </span>
                  )}
                </div>

                {!testerOutcome ? (
                  <p className="py-12 text-center text-xs text-slate-500">
                    Elige un método a la izquierda y presiona “Ejecutar método”.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {testerOutcome.error && (
                      <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        {testerOutcome.error}
                      </div>
                    )}

                    <div>
                      <h3 className="text-xs font-semibold text-slate-700">Retorno JSON</h3>
                      <pre className="mt-1.5 max-h-72 overflow-auto rounded-md bg-slate-950 p-3 font-mono text-xs text-emerald-300">
                        {JSON.stringify(testerOutcome.result, null, 2)}
                      </pre>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold text-slate-700">
                        Peticiones HTTP ({testerOutcome.networkTrace.length})
                      </h3>
                      <div className="mt-1.5 overflow-x-auto rounded-md border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600">
                            <tr>
                              <th className="px-3 py-2 font-medium">Estado</th>
                              <th className="px-3 py-2 font-medium">URL</th>
                              <th className="px-3 py-2 text-right font-medium">Tiempo</th>
                              <th className="px-3 py-2 text-right font-medium">Bytes</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono text-[11px] tabular-nums">
                            {testerOutcome.networkTrace.map((row, idx) => (
                              <tr key={idx} className="hover:bg-slate-50">
                                <td
                                  className={`px-3 py-2 font-semibold ${
                                    row.status === 200 ? "text-emerald-700" : "text-red-700"
                                  }`}
                                >
                                  {row.status}
                                </td>
                                <td className="max-w-xs truncate px-3 py-2 text-slate-700">
                                  {row.url}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-600">
                                  {row.durationMs} ms
                                </td>
                                <td className="px-3 py-2 text-right text-slate-600">
                                  {row.bytes.toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: BUNDLE & EXPORT */}
        {activeTab === "bundle" && (
          <div className="space-y-6">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Repositorio GitHub para KinoYomi / Hedon Haven
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Conecta tu repositorio de GitHub para regenerar <span className="font-mono">plugins.json</span>,{" "}
                    <span className="font-mono">repo.json</span>, <span className="font-mono">index.json</span>,{" "}
                    <span className="font-mono">plugins.yaml</span> y los archivos{" "}
                    <span className="font-mono">plugin.yaml</span> / <span className="font-mono">update.yaml</span>{" "}
                    de los 4 plugins. Al hacer push, GitHub Actions también los compila y publica automáticamente.
                  </p>
                </div>
              </div>

              <form onSubmit={handleConfigureRepo} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700">
                    Repositorio GitHub (usuario/repositorio o URL)
                  </label>
                  <input
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="angel4833/Plugins-alfa"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Rama</label>
                  <input
                    type="text"
                    value={branchInput}
                    onChange={(e) => setBranchInput(e.target.value)}
                    placeholder="main"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <button
                    type="submit"
                    disabled={repoSaving}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${repoSaving ? "animate-spin" : ""}`} />
                    {repoSaving ? "Actualizando..." : "Aplicar al repositorio y recompilar"}
                  </button>
                </div>
              </form>

              {repoMessage && (
                <div
                  className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                    repoMessage.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-800"
                  }`}
                >
                  {repoMessage.text}
                </div>
              )}

              {githubManifest && (
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {[
                      {
                        key: "gh-repo-json",
                        label: "Índice principal KinoYomi (formato Plugin-x)",
                        url: `https://raw.githubusercontent.com/${repoInput || "angel4833/Plugins-alfa"}/${branchInput || "main"}/public/repo/plugins.json`,
                      },
                      {
                        key: "gh-json",
                        label: "Índice alternativo en la raíz (plugins.json)",
                        url: `https://raw.githubusercontent.com/${repoInput || "angel4833/Plugins-alfa"}/${branchInput || "main"}/plugins.json`,
                      },
                    ].map((entry) => (
                      <div key={entry.key} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-semibold text-slate-600">{entry.label}</div>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <code className="truncate font-mono text-[11px] text-slate-900">{entry.url}</code>
                          <button
                            type="button"
                            onClick={() => handleCopy(entry.key, entry.url)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedKey === entry.key ? "Copiado" : "Copiar"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {localManifest && (
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] font-semibold text-slate-600">
                        Índice directo desde este servidor (pruebas locales / en vivo)
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <code className="truncate font-mono text-[11px] text-slate-900">
                          {typeof window !== "undefined" ? `${window.location.origin}/repo/plugins.json` : "/repo/plugins.json"}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              "local-json",
                              typeof window !== "undefined" ? `${window.location.origin}/repo/plugins.json` : "/repo/plugins.json"
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          {copiedKey === "local-json" ? "Copiado" : "Copiar"}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-md border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Plugin</th>
                          <th className="px-3 py-2 font-medium">Versión</th>
                          <th className="px-3 py-2 font-medium">SHA-256</th>
                          <th className="px-3 py-2 text-right font-medium">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {githubManifest.plugins.map((p) => {
                          const rawPluginBase = `https://raw.githubusercontent.com/${repoInput || "angel4833/Plugins-alfa"}/${branchInput || "main"}/public/repo/${p.id}`;
                          return (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-900">{p.prettyName}</div>
                              <div className="font-mono text-[11px] text-slate-500">{p.codeName}</div>
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700">{p.version}</td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                              {p.sha256 ? `${p.sha256.slice(0, 14)}…` : "N/D"}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(`zip-${p.id}`, `${rawPluginBase}/plugin.zip`)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Copy className="h-3 w-3" />
                                  {copiedKey === `zip-${p.id}` ? "Copiado" : "URL zip"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(`upd-${p.id}`, `${rawPluginBase}/update.yaml`)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Copy className="h-3 w-3" />
                                  {copiedKey === `upd-${p.id}` ? "Copiado" : "update.yaml"}
                                </button>
                                <a
                                  href={`/repo/${p.id}/plugin.zip`}
                                  className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                                >
                                  <Download className="h-3 w-3" />
                                  ZIP
                                </a>
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">
                Configuración de exportación ({activePlugin}/plugin.zip)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                El archivo <span className="font-mono">plugin.zip</span> incluye{" "}
                <span className="font-mono">plugin.yaml</span> y{" "}
                <span className="font-mono">bundle.js</span> en la raíz. Si vas a instalarlo en
                Hedon Haven y quieres resolver <span className="font-mono">vimeos.net</span>, indica
                la URL pública de tu servidor resolver (o déjalo desactivado arriba para exportar
                solo modo GET directo).
              </p>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    URL base del Resolver GET-a-POST
                  </label>
                  <input
                    type="url"
                    value={customResolverUrl}
                    onChange={(e) => setCustomResolverUrl(e.target.value)}
                    placeholder="https://tu-app-o-worker.run.app"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <a
                  href={zipDownloadHref}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar plugin.zip
                </a>
                <a
                  href={bundleDownloadHref}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Descargar bundle.js
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900">plugin.yaml</h3>
                <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-slate-950 p-4 font-mono text-xs text-slate-200">
                  {JSON.stringify(bundleInfo?.pluginYaml || {}, null, 2)}
                </pre>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Vista previa de bundle.js ({bundleInfo?.sourceFiles.length || 0} archivos)
                </h3>
                <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-slate-950 p-4 font-mono text-xs text-slate-200">
                  {bundleInfo?.bundleCode.slice(0, 6000) || "Cargando..."}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: COMPATIBILITY REPORT */}
        {activeTab === "compatibility" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {isPimpBunny ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Actualización PimpBunny v0.2.0 (Astro + OpenPlayer)
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Tarjetas Astro modernas:</span>{" "}
                      Reemplaza el antiguo selector <span className="font-mono text-xs">ui-card-root</span>{" "}
                      por el nuevo markup CSS-module <span className="font-mono text-xs">_wrapper_...</span>{" "}
                      con duración, vistas, creadora y miniaturas JPEG limpias (sin{" "}
                      <span className="font-mono text-xs">format=avif</span>).
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Extractor OpenPlayer:</span>{" "}
                      Decodifica las props HTML-escapadas de{" "}
                      <span className="font-mono text-xs">&lt;astro-island OpenPlayer&gt;</span> para
                      obtener los streams MP4 directos (2K/1440p, 1080p, 720p, 480p) y las
                      miniaturas de línea de tiempo.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Directorio de creadoras:</span>{" "}
                      Soporta <span className="font-mono text-xs">/onlyfans-creators/</span>, perfiles
                      individuales y <span className="font-mono text-xs">getVideoSuggestions</span>{" "}
                      con <span className="font-mono text-xs">authorAvatar</span> seguro para Dart.
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-amber-700">
                    <Server className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Bunny Shield CDN y compatibilidad Hedon Haven
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Puente Dual Hedon Haven / KinoYomi:</span>{" "}
                      Soporta respuestas <span className="font-mono text-xs">statusCode/body</span> modernas
                      y <span className="font-mono text-xs">status/base64</span> antiguas sin errores.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Protección Bunny Shield:</span>{" "}
                      Si un servidor cloud recibe HTTP 403 (<span className="font-mono text-xs">cdn-challenge</span>)
                      tras varias peticiones seguidas, <span className="font-mono text-xs">session.js</span>{" "}
                      lo registra claramente y permite inyectar la cookie vía{" "}
                      <span className="font-mono text-xs">setClearanceCookie</span>.
                    </li>
                  </ul>
                </div>
              </>
            ) : isAnimeLatinoHD ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      AnimeLatinoHD orientado a Series (KinoYomi)
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Catálogo Next.js App Router y portadas:</span>{" "}
                      Extrae <span className="font-mono text-xs">__next_f</span>,{" "}
                      <span className="font-mono text-xs">__NEXT_DATA__</span> y HTML SSR de{" "}
                      <span className="font-mono text-xs">/directorio</span>,{" "}
                      <span className="font-mono text-xs">/latinos</span>,{" "}
                      <span className="font-mono text-xs">/castellanos</span> y{" "}
                      <span className="font-mono text-xs">/calendario</span> agrupando todo por serie.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Temporadas y episodios completos:</span>{" "}
                      Soporta <span className="font-mono text-xs">mediaType: "series"</span>, carga automática del episodio 1 al abrir una serie y mantenimiento completo del cajón de episodios al cambiar entre{" "}
                      <span className="font-mono text-xs">/ver/&lt;slug&gt;/&lt;num&gt;</span>.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Búsqueda inteligente:</span>{" "}
                      Plegado de acentos, eliminación de palabras vacías y reintentos con títulos alternativos desde Jikan cuando la búsqueda exacta no coincide.
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-amber-700">
                    <Server className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Servidores Latino / Subtitulado y validación HLS
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Prioridad de audio:</span>{" "}
                      Ordena los servidores por{" "}
                      <span className="font-mono text-xs">LAT → ESP → SUB</span> y reconstruye plantillas{" "}
                      <span className="font-mono text-xs">{"{id}"}</span> de AnimeLatinoHD.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Extractores HLS/MP4 verificados:</span>{" "}
                      StreamWish/Vibuxer, Filemoon, VOE, Mp4upload, YourUpload, OK.ru y Streamtape con validación de manifiestos{" "}
                      <span className="font-mono text-xs">#EXTM3U</span> antes de entregarlos al reproductor.
                    </li>
                  </ul>
                </div>
              </>
            ) : isSoloLatino ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Arquitectura implementada para SoloLatino.net
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Catálogo Laravel completo:</span>{" "}
                      Soporta <span className="font-mono text-xs">/peliculas</span>,{" "}
                      <span className="font-mono text-xs">/series</span>,{" "}
                      <span className="font-mono text-xs">/animes</span>,{" "}
                      <span className="font-mono text-xs">/doramas</span> y búsqueda{" "}
                      <span className="font-mono text-xs">/buscar?q=</span> mediante tarjetas{" "}
                      <span className="font-mono text-xs">div.card</span> y respaldo DooPlay.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Temporadas y episodios:</span>{" "}
                      Extrae paneles <span className="font-mono text-xs">div[data-season-panel]</span>,
                      miniaturas <span className="font-mono text-xs">img.ep-thumb</span> y carga el primer
                      episodio automáticamente al abrir una serie.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Sesión CSRF + respaldo IMDb/Embed69:</span>{" "}
                      Extrae <span className="font-mono text-xs">csrf-token</span> y cookies directamente de la
                      ficha HTML (sin bloquearse si <span className="font-mono text-xs">/VIP</span> da 403) y
                      activa respaldo automático <span className="font-mono text-xs">Embed69/Xupalace</span> si{" "}
                      <span className="font-mono text-xs">/api/player-url</span> devuelve 404.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Embed69 AES-256-CBC nativo en QuickJS:</span>{" "}
                      Descifra <span className="font-mono text-xs">dataLink</span> (modo{" "}
                      <span className="font-mono text-xs">LINK_CHALLENGE</span> y PoW SHA-256) y extrae{" "}
                      <span className="font-mono text-xs">.m3u8</span> desde VidHide, StreamWish/Vibuxer, VOE y Xupalace.
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-amber-700">
                    <Server className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Notas de Cloudflare WAF y hosts de streaming
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Cloudflare WAF en nube:</span>{" "}
                      <span className="font-mono text-xs">sololatino.net</span> bloquea con HTTP 403 las IPs de
                      centros de datos cloud, pero permite acceso desde IPs residenciales Android / KinoYomi.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Requisito POST en /api/player-url:</span>{" "}
                      KinoYomi soporta <span className="font-mono text-xs">POST</span> en{" "}
                      <span className="font-mono text-xs">httpRequest</span> para resolver los tokens de servidores;
                      si un host antiguo ignora <span className="font-mono text-xs">POST</span>, no podrá canjear{" "}
                      <span className="font-mono text-xs">data-player-token</span>.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Prioridad de idioma:</span>{" "}
                      Ordena servidores automáticamente por{" "}
                      <span className="font-mono text-xs">LAT → ESP → SUB</span> y prioriza VidHide / StreamWish
                      para entregar enlaces HLS <span className="font-mono text-xs">.m3u8</span> con sus headers{" "}
                      <span className="font-mono text-xs">Referer</span> listos.
                    </li>
                  </ul>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Lo que funciona 100% directo por GET
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Catálogo y paginación:</span>{" "}
                      <span className="font-mono text-xs">/wp-api/v1/listing/movies</span> y{" "}
                      <span className="font-mono text-xs">/listing/tvshows</span> devuelven JSON limpio.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Búsqueda y sugerencias:</span>{" "}
                      <span className="font-mono text-xs">/wp-api/v1/search</span> y{" "}
                      <span className="font-mono text-xs">/autocomplete</span>.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Metadatos, episodios y relacionados:</span>{" "}
                      <span className="font-mono text-xs">/single/movies</span>,{" "}
                      <span className="font-mono text-xs">/single/episodes/list</span> y{" "}
                      <span className="font-mono text-xs">/single/related</span>.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Listado de multiservidores e idiomas:</span>{" "}
                      <span className="font-mono text-xs">/player?postId=...&demo=0</span> devuelve los
                      embeds por idioma y servidor (<span className="font-mono text-xs">vimeos.net</span>,{" "}
                      <span className="font-mono text-xs">videoapp.zip</span>,{" "}
                      <span className="font-mono text-xs">voe.sx</span>,{" "}
                      <span className="font-mono text-xs">vidhide</span>,{" "}
                      <span className="font-mono text-xs">streamwish</span> y{" "}
                      <span className="font-mono text-xs">filemoon</span>) con preservación de pistas{" "}
                      <span className="font-mono text-xs">Multi-Audio</span>.
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 text-amber-700">
                    <Server className="h-5 w-5" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Compatibilidad Hedon Haven vs KinoYomi
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Puente solo-GET:</span> El código
                      Flutter clásico de Hedon Haven (<span className="font-mono text-xs">plugin_interface.dart</span>)
                      ejecuta únicamente <span className="font-mono text-xs">client.get(...)</span> desde{" "}
                      <span className="font-mono text-xs">httpRequest</span>.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">vimeos.net y videoapp.zip:</span>{" "}
                      Exigen <span className="font-mono text-xs">POST</span> con{" "}
                      <span className="font-mono text-xs">pg_challenge</span> para entregar el{" "}
                      <span className="font-mono text-xs">master.m3u8</span> multi-audio y el header{" "}
                      <span className="font-mono text-xs">X-XVS-Playback</span>.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Respaldo multiservidor:</span>{" "}
                      Extrae en QuickJS servidores alternativos (<span className="font-mono text-xs">VOE</span>,{" "}
                      <span className="font-mono text-xs">VidHide</span>,{" "}
                      <span className="font-mono text-xs">StreamWish</span>,{" "}
                      <span className="font-mono text-xs">Filemoon</span>,{" "}
                      <span className="font-mono text-xs">DoodStream</span>,{" "}
                      <span className="font-mono text-xs">OK.ru</span>,{" "}
                      <span className="font-mono text-xs">Embed69</span> y{" "}
                      <span className="font-mono text-xs">Xupalace</span>) agrupados por idioma.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Resolver GET-a-POST incluido:</span>{" "}
                      Este proyecto incluye <span className="font-mono text-xs">/api/resolve/vimeos</span>{" "}
                      en <span className="font-mono text-xs">server.ts</span> para convertir el{" "}
                      <span className="font-mono text-xs">POST</span> en una llamada{" "}
                      <span className="font-mono text-xs">GET</span> cuando el host lo requiera.
                    </li>
                  </ul>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
