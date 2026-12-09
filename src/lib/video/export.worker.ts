import type { DesignDocument } from '#lib/document/types.js';
import { loadWorkerFonts } from '#lib/video/fonts-worker.js';
import { encodeCaptionedVideo, type EncodedVideo } from '#lib/video/pipeline.js';

type Incoming = { type: 'start'; doc: DesignDocument; file: Blob; logo: Blob | null } | { type: 'cancel' };
type Outgoing =
  | { type: 'progress'; value: number }
  | ({ type: 'done' } & EncodedVideo)
  | { type: 'error'; message: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Incoming>) => void) | null;
  postMessage: (message: Outgoing, transfer?: Transferable[]) => void;
};

let cancelled = false;

scope.onmessage = async (event) => {
  if (event.data.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (event.data.type !== 'start') return;
  try {
    scope.postMessage({ type: 'progress', value: 0.01 });
    await loadWorkerFonts(event.data.doc);
    scope.postMessage({ type: 'progress', value: 0.02 });
    const logo = event.data.logo ? await createImageBitmap(event.data.logo).catch(() => null) : null;
    const result = await encodeCaptionedVideo({
      doc: event.data.doc,
      file: event.data.file,
      logo,
      signal: {
        get aborted() {
          return cancelled;
        }
      },
      onProgress: (value) => scope.postMessage({ type: 'progress', value })
    });
    const { buffer, ...rest } = result;
    scope.postMessage({ type: 'done', buffer, ...rest }, [buffer]);
  } catch (error) {
    scope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : 'The video could not be created.'
    });
  }
};
