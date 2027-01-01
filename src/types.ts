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

export interface RepoPluginEntry {
  id: PluginId;
  codeName: string;
  name: string;
  prettyName: string;
  version: string;
  developer: string;
  description: string;
  iconUrl: string;
  serviceUrl: string;
  handleUrls: string[];
  path: string;
  downloadUrl: string;
  packageUrl: string;
  zipUrl: string;
  releaseZipUrl: string;
  bundleUrl: string;
  manifestUrl: string;
  pluginYamlUrl: string;
  updateUrl: string;
  sha256: string;
  sha256Sum: string;
  sizeBytes: number;
  releaseNotes: string;
}

export interface RepositoryManifest {
  schemaVersion: number;
  name: string;
  description: string;
  author: string;
  repository: string;
  githubRepo: string;
  branch: string;
  updatedAt: string;
  plugins: RepoPluginEntry[];
}

