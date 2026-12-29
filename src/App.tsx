import { FormEvent, useEffect, useMemo, useState } from 'react';

type DownloadStatus = 'Ready' | 'Downloading' | 'Completed' | 'Failed';
type Page = 'links' | 'downloads';
type Filter = 'All' | 'Downloading' | 'Completed';
type Theme = 'light' | 'dark';

type DownloadItem = {
  id: string;
  title: string;
  url: string;
  source: string;
  thumbnail: string;
  duration: number;
  formats: DownloadFormat[];
  selectedFormatId: string;
  size: string;
  status: DownloadStatus;
  progress: number;
  error?: string;
};

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const shared = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  if (name === 'download') {
    return <svg {...shared}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></svg>;
  }
  if (name === 'link') {
    return <svg {...shared}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>;
  }
  if (name === 'check') {
    return <svg {...shared}><path d="m5 12 4 4L19 6" /></svg>;
  }
  if (name === 'clock') {
    return <svg {...shared}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
  }
  if (name === 'search') {
    return <svg {...shared}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
  }
  if (name === 'trash') {
    return <svg {...shared}><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></svg>;
  }
  if (name === 'arrow') {
    return <svg {...shared}><path d="M7 17 17 7M7 7h10v10" /></svg>;
  }
  if (name === 'folder') {
    return <svg {...shared}><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></svg>;
  }
  if (name === 'moon') {
    return <svg {...shared}><path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z" /></svg>;
  }
  if (name === 'sun') {
    return <svg {...shared}><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" /></svg>;
  }
  return <svg {...shared}><circle cx="12" cy="12" r="9" /><path d="M12 8v4m0 4h.01" /></svg>;
}

function getSource(url: URL) {
  const host = url.hostname.replace(/^www\./, '');
  if (host.includes('youtube.com') || host.includes('youtu.be')) return 'YouTube';
  if (host.includes('vimeo.com')) return 'Vimeo';
  if (host.includes('tiktok.com')) return 'TikTok';
  return host;
}

function formatSize(bytes?: number) {
  if (!bytes || !Number.isFinite(bytes)) return 'Size unavailable';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function App() {
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [link, setLink] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [page, setPage] = useState<Page>('links');
  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem('omnidownloader-theme');
    return savedTheme === 'dark' ? 'dark' : 'light';
  });
  const [downloadDirectory, setDownloadDirectory] = useState('');
  const [locationError, setLocationError] = useState('');
  const [zoomError, setZoomError] = useState('');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('omnidownloader-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!window.api) return;
    window.api.getDownloadLocation()
      .then(setDownloadDirectory)
      .catch((downloadError: Error) => setLocationError(downloadError.message));
  }, []);

  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      const api = window.api;
      if (!event.ctrlKey || !event.deltaY || !api) return;
      event.preventDefault();
      void api.adjustZoom(event.deltaY < 0 ? 1 : -1)
        .then(() => setZoomError(''))
        .catch((zoomFailure: Error) => setZoomError(zoomFailure.message));
    };
    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => window.removeEventListener('wheel', handleWheel);
  }, []);

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      const isOnPage = page === 'links' || item.status !== 'Ready';
      const matchesFilter =
        filter === 'All' ||
        (filter === 'Downloading' && item.status === 'Downloading') ||
        (filter === 'Completed' && item.status === 'Completed');
      return isOnPage && matchesFilter && (!query || `${item.title} ${item.source} ${item.url}`.toLowerCase().includes(query));
    });
  }, [filter, items, page, search]);

  const counts = {
    all: items.length,
    downloading: items.filter((item) => item.status === 'Downloading').length,
    completed: items.filter((item) => item.status === 'Completed').length,
    downloads: items.filter((item) => item.status !== 'Ready').length,
  };

  async function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(link.trim());
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        setError('Enter a valid video link, including https://.');
        return;
      }
    } catch {
      setError('Enter a valid video link, including https://.');
      return;
    }

    const url = parsedUrl.toString();
    if (items.some((item) => item.url === url)) {
      setError('This link is already in your list.');
      return;
    }

    const api = window.api;
    if (!api) {
      setError('Open the desktop app to load previews and download links.');
      return;
    }

    setIsAdding(true);
    try {
      const source = getSource(parsedUrl);
      const metadata = await api.getFormats(url);
      const formats = metadata.formats.filter((format) => format.formatId);
      if (!formats.length) throw new Error('No downloadable formats were found for this link.');

      const selectedFormat = formats[0];
      setItems((current) => [
        {
          id: crypto.randomUUID(),
          title: metadata.title,
          url,
          source,
          thumbnail: metadata.thumbnail,
          duration: metadata.duration,
          formats,
          selectedFormatId: selectedFormat.formatId,
          size: formatSize(selectedFormat.filesize),
          status: 'Ready',
          progress: 0,
        },
        ...current,
      ]);
      setLink('');
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : 'Could not load video details.');
    } finally {
      setIsAdding(false);
    }
  }

  async function chooseDownloadDirectory() {
    if (!window.api) return;
    setLocationError('');
    try {
      const selectedDirectory = await window.api.selectDirectory(downloadDirectory);
      if (selectedDirectory) setDownloadDirectory(selectedDirectory);
    } catch (selectionError) {
      setLocationError(selectionError instanceof Error ? selectionError.message : 'Could not select a download folder.');
    }
  }

  async function startDownload(item: DownloadItem) {
    setLocationError('');
    const api = window.api;
    if (!api) {
      setLocationError('Downloads require the desktop app.');
      return;
    }

    if (!downloadDirectory) {
      setLocationError('The download folder is not available. Choose a folder and try again.');
      return;
    }

    api.onProgress(item.id, (progress) => {
      setItems((current) => current.map((entry) =>
        entry.id === item.id ? { ...entry, status: 'Downloading', progress } : entry,
      ));
    });
    api.onComplete(item.id, () => {
      api.removeListeners(item.id);
      setItems((current) => current.map((entry) =>
        entry.id === item.id ? { ...entry, status: 'Completed', progress: 100, error: undefined } : entry,
      ));
    });
    api.onError(item.id, (downloadError) => {
      api.removeListeners(item.id);
      setItems((current) => current.map((entry) =>
        entry.id === item.id ? { ...entry, status: 'Failed', error: downloadError } : entry,
      ));
    });
    setItems((current) => current.map((entry) =>
      entry.id === item.id ? { ...entry, status: 'Downloading', progress: 0, error: undefined } : entry,
    ));

    try {
      const selectedFormat = item.formats.find((format) => format.formatId === item.selectedFormatId);
      await api.startDownload({
        id: item.id,
        url: item.url,
        formatId: item.selectedFormatId,
        destPath: downloadDirectory,
        isAudioOnly: selectedFormat?.vcodec === 'none',
      });
    } catch (downloadError) {
      api.removeListeners(item.id);
      setItems((current) => current.map((entry) =>
        entry.id === item.id
          ? { ...entry, status: 'Failed', error: downloadError instanceof Error ? downloadError.message : 'Download could not be started.' }
          : entry,
      ));
    }
  }

  async function removeItem(item: DownloadItem) {
    if (window.api && item.status === 'Downloading') {
      try {
        await window.api.cancelDownload(item.id);
        window.api.removeListeners(item.id);
      } catch (cancelError) {
        setLocationError(cancelError instanceof Error ? cancelError.message : 'Could not cancel the download.');
        return;
      }
    }
    setItems((current) => current.filter((entry) => entry.id !== item.id));
  }

  const filters: { label: Filter; count: number }[] = [
    { label: 'All', count: page === 'links' ? counts.all : counts.downloads },
    { label: 'Downloading', count: counts.downloading },
    { label: 'Completed', count: counts.completed },
  ];

  const pageTitle = page === 'links' ? 'My links' : 'Downloads';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="OmniDownloader home">
          <span className="brand-mark"><Icon name="download" size={20} /></span>
          <span>omni<span className="brand-light">downloader</span></span>
        </a>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={`nav-item${page === 'links' ? ' active' : ''}`} onClick={() => { setPage('links'); setFilter('All'); }}>
            <Icon name="link" /><span>My links</span><span className="nav-count">{counts.all}</span>
          </button>
          <button className={`nav-item${page === 'downloads' ? ' active' : ''}`} onClick={() => { setPage('downloads'); setFilter('All'); }}>
            <Icon name="download" /><span>Downloads</span><span className="nav-count">{counts.downloads}</span>
          </button>
        </nav>

      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <button
              className="theme-toggle"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              <Icon name={theme === 'light' ? 'moon' : 'sun'} size={16} />
            </button>
          </div>
        </header>

        <section className="page-content">
          {zoomError && <p className="location-error zoom-error" role="alert">{zoomError}</p>}
          {page === 'links' && (
            <>
              <form className="add-link-card" onSubmit={addLink}>
                <div className="add-link-icon"><Icon name="link" size={19} /></div>
                <div className="link-input-wrap">
                  <label htmlFor="video-link">Add a video or audio link</label>
                  <input
                    id="video-link"
                    type="url"
                    placeholder="Paste a YouTube, Vimeo, or other video URL"
                    value={link}
                    onChange={(event) => {
                      setLink(event.target.value);
                      if (error) setError('');
                    }}
                  />
                  {error && <span className="input-error" role="alert">{error}</span>}
                </div>
                <button className="add-button" type="submit" disabled={isAdding}>
                  <span>{isAdding ? 'Loading...' : 'Add link'}</span><Icon name="arrow" size={16} />
                </button>
              </form>

              <div className="location-bar">
                <Icon name="folder" size={16} />
                <span className="location-label">Save to</span>
                <span className="location-path" title={downloadDirectory || 'Loading download folder'}>
                  {downloadDirectory || (window.api ? 'Loading download folder...' : 'Available in desktop app')}
                </span>
                {window.api && <button className="change-folder-button" onClick={chooseDownloadDirectory}>Change</button>}
              </div>
              {locationError && <p className="location-error" role="alert">{locationError}</p>}
            </>
          )}

          <div className="collection-toolbar">
            <label className="search-box">
              <Icon name="search" size={17} />
              <input
                aria-label="Search links"
                placeholder="Search links"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <span className="search-shortcut">⌘ K</span>
            </label>
          </div>

          <div className="filter-tabs" role="tablist" aria-label="Filter links">
            {filters.map(({ label, count }) => (
              <button
                className={`filter-tab${filter === label ? ' selected' : ''}`}
                key={label}
                onClick={() => setFilter(label)}
                role="tab"
                aria-selected={filter === label}
              >
                {label === 'All' ? (page === 'links' ? 'All links' : 'All downloads') : label}
                <span className="filter-count">{count}</span>
              </button>
            ))}
          </div>

          <div className="link-list">
            <div className="list-header">
              <span>PREVIEW</span>
              <span>QUALITY</span>
              <span>STATUS</span>
              <span />
            </div>
            {visibleItems.length ? visibleItems.map((item) => (
              <article className="link-row" key={item.id}>
                <div className="video-info">
                  <div className="thumbnail">
                    {item.thumbnail && <img src={item.thumbnail} alt="" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
                    <span className="play-mark">▶</span>
                    {item.duration > 0 && <span className="duration-badge">{formatDuration(item.duration)}</span>}
                  </div>
                  <div className="video-text">
                    <strong title={item.title}>{item.title}</strong>
                    <span className="video-source"><span className="source-indicator" />{item.source}<span className="source-divider">·</span>{item.size}</span>
                    {item.status === 'Downloading' && (
                      <div className="progress-track"><span style={{ width: `${item.progress}%` }} /></div>
                    )}
                    {item.error && <span className="download-error" title={item.error}>{item.error}</span>}
                  </div>
                </div>
                <div className="quality-cell">
                  {item.status === 'Ready' ? (
                    <select
                      className="quality-select"
                      aria-label={`Quality for ${item.title}`}
                      value={item.selectedFormatId}
                      onChange={(event) => {
                        const format = item.formats.find((option) => option.formatId === event.target.value);
                        setItems((current) => current.map((entry) => entry.id === item.id
                          ? { ...entry, selectedFormatId: event.target.value, size: formatSize(format?.filesize) }
                          : entry));
                      }}
                    >
                      {item.formats.map((format) => (
                        <option key={format.formatId} value={format.formatId}>
                          {format.vcodec === 'none' ? 'Audio only' : format.resolution} · {format.ext}
                        </option>
                      ))}
                    </select>
                  ) : <span className="quality-tag">{item.formats.find((format) => format.formatId === item.selectedFormatId)?.resolution || '—'}</span>}
                </div>
                <div className="status-cell">
                  <span className={`status-badge ${item.status.toLowerCase()}`}>
                    {item.status === 'Completed' && <Icon name="check" size={13} />}
                    {item.status === 'Downloading' && <span className="spinner" />}
                    {item.status === 'Ready' && <Icon name="clock" size={13} />}
                    {item.status === 'Failed' && <Icon name="info" size={13} />}
                    {item.status}
                  </span>
                </div>
                <div className="row-actions">
                  {(item.status === 'Ready' || item.status === 'Failed') && (
                    <button className="download-button" onClick={() => startDownload(item)} aria-label={`${item.status === 'Failed' ? 'Retry' : 'Download'} ${item.title}`}>
                      <Icon name="download" size={15} /><span>{item.status === 'Failed' ? 'Retry' : 'Download'}</span>
                    </button>
                  )}
                  <button className="icon-button delete-button" onClick={() => removeItem(item)} aria-label={`Remove ${item.title}`}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </article>
            )) : (
              <div className="empty-state">
                <span className="empty-icon"><Icon name="search" size={21} /></span>
                <strong>{search ? 'No links found' : page === 'downloads' ? 'No downloads yet' : 'Nothing here yet'}</strong>
                <p>{search ? 'Try a different search term.' : page === 'downloads' ? 'Downloads will appear here when you start one.' : 'Add a video link above to preview and download it.'}</p>
              </div>
            )}
          </div>

          <footer className="page-footer">
            <span>Showing {visibleItems.length} of {page === 'links' ? items.length : counts.downloads} {page === 'links' ? 'links' : 'downloads'}</span>
          </footer>
        </section>
      </main>
    </div>
  );
}

export default App;
