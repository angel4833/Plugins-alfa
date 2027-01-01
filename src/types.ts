export interface UniversalVideoPreview {
  iD: string;
  title: string;
  plugin: string;
  thumbnail: string | null;
  thumbnailHttpHeaders?: Record<string, string>;
  duration: number;
  viewsTotal: number;
  ratingsPositivePercent: number | null;
  authorName: string;
  authorID: string;
}

export interface EpisodeInfo {
  iD: string;
  postId: number;
  slug: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string;
  duration: number;
  thumbnail: string;
}

export interface SeasonInfo {
  seasonNumber: number;
  episodeCount: number;
  episodes: EpisodeInfo[];
}

export interface UniversalVideoMetadata {
  iD: string;
  plugin: string;
  mediaType?: string;
  m3u8Uris: Record<string, string>;
  playbackHttpHeaders?: Record<string, string>;
  title: string;
  authorID: string;
  authorName: string;
  description: string;
  viewsTotal: number;
  tags: string[];
  categories: string[];
  uploadDate: number;
  activeEpisode?: {
    iD: string;
    seasonNumber: number;
    episodeNumber: number;
    title: string;
  } | null;
  seasons?: SeasonInfo[];
  universalVideoPreview?: UniversalVideoPreview;
}

export interface PluginLogEntry {
  level: string;
  message: string;
  timestamp: string;
}

export type PluginId = "pelisplus" | "sololatino" | "pimpbunny" | "animelatinohd";

export interface PluginSummary {
  id: PluginId;
  codeName: string;
  prettyName: string;
  version: string;
  serviceUrl: string;
  description: string;
}

export interface NetworkTraceEntry {
  url: string;
  method?: string;
  status: number;
  durationMs: number;
  bytes: number;
  error?: string;
}

export interface InvocationResult<T = unknown> {
  pluginId?: PluginId;
  method: string;
  args: unknown[];
  result: T;
  logs: PluginLogEntry[];
  networkTrace: NetworkTraceEntry[];
  durationMs: number;
  error?: string;
}

export interface BundleInfo {
  pluginId?: PluginId;
  pluginYaml: {
    apiVersion?: number | string;
    metadata?: {
      codeName?: string;
      prettyName?: string;
      version?: string;
      developer?: string;
      description?: string;
    };
    providerData?: {
      serviceUrl?: string;
      handleUrls?: string[];
    };
  };
  updateYaml: {
    version?: string;
    sha256Sum?: string;
  };
  sourceFiles: Array<{ name: string; bytes: number; lines: number }>;
  bundleCode: string;
  exportedMethods: string[];
  resolverBase: string;
  suggestedResolverUrl?: string;
}

export interface RepoConfig {
  githubRepo: string;
  branch: string;
  name: string;
  description: string;
  author: string;
}

export interface RepoPluginFiles {
  zip: string;
  bundle: string;
  manifest: string;
  update: string;
}

export interface RepoPluginEntry {
  id: PluginId;
  codeName: string;
  name: string;
  prettyName: string;
  version: string;
  versionCode: number;
  apiVersion: string;
  description: string;
  developer: string;
  serviceUrl: string;
  iconUrl: string;
  handleUrls: string[];
  initialPageCounts: Record<string, number>;
  capabilities: string[];
  changelog: string[];
  sha256: string;
  sha256Sum: string;
  sizeBytes: number;
  bundleBytes: number;
  downloadUrl: string;
  zipUrl: string;
  bundleUrl: string;
  manifestUrl: string;
  updateUrl: string;
  files: RepoPluginFiles;
}

export interface RepositoryManifest {
  schemaVersion: number;
  name: string;
  description: string;
  generatedAt: string;
  repository: {
    github: string | null;
    branch: string;
    mode: "relative" | "absolute";
    baseUrl: string | null;
  };
  endpoints: {
    manifest: string;
    index: string;
    pluginZipTemplate: string;
    bundleTemplate: string;
    updateYamlTemplate: string;
  };
  pluginsCount: number;
  plugins: RepoPluginEntry[];
}

