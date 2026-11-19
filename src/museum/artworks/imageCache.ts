
const PREFETCH_DOWNLOADS = 3;

const downloads = new Map<string, Promise<Blob>>();
let queue: string[] = [];
let prefetching = 0;

export function prefetchImages(urls: readonly string[]): void {
  const wanted = new Set(urls);
  for (const url of downloads.keys()) if (!wanted.has(url)) downloads.delete(url);
  queue = urls.filter((url) => !downloads.has(url));
  startPrefetches();
}

export function fetchImage(url: string): Promise<Blob> {
  return downloads.get(url) ?? download(url, 'auto');
}

function startPrefetches(): void {
  while (prefetching < PREFETCH_DOWNLOADS && queue.length > 0) {
    const url = queue.shift()!;
    if (downloads.has(url)) continue;
    prefetching++;
    void download(url, 'low')
      .catch(() => {})
      .finally(() => {
        prefetching--;
        startPrefetches();
      });
  }
}

function download(url: string, priority: RequestPriority): Promise<Blob> {
  const blob = fetch(url, { priority }).then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.blob();
  });
  downloads.set(url, blob);
  blob.catch(() => {
    if (downloads.get(url) === blob) downloads.delete(url);
  });
  return blob;
}
