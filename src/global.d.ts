interface DownloadFormat {
  formatId: string;
  resolution: string;
  ext: string;
  filesize?: number;
  vcodec: string;
  acodec: string;
}

interface DownloadMetadata {
  title: string;
  thumbnail: string;
  duration: number;
  formats: DownloadFormat[];
}

interface StartDownloadOptions {
  id: string;
  url: string;
  formatId: string;
  destPath: string;
  isAudioOnly: boolean;
}

interface Window {
  api?: {
    adjustZoom: (direction: number) => Promise<number>;
    getDownloadLocation: () => Promise<string>;
    selectDirectory: (currentPath: string) => Promise<string | null>;
    getFormats: (url: string) => Promise<DownloadMetadata>;
    startDownload: (options: StartDownloadOptions) => Promise<void>;
    cancelDownload: (id: string) => Promise<void>;
    onProgress: (id: string, callback: (progress: number) => void) => void;
    onComplete: (id: string, callback: () => void) => void;
    onError: (id: string, callback: (error: string) => void) => void;
    removeListeners: (id: string) => void;
  };
}