package app.chameleon.caption;

import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.net.Uri;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.annotation.OptIn;
import androidx.core.content.FileProvider;
import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;
import androidx.media3.effect.Crop;
import androidx.media3.effect.OverlayEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.effect.StaticOverlaySettings;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.result.ActivityResult;
import com.google.common.collect.ImmutableList;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import android.database.Cursor;
import android.provider.OpenableColumns;
import java.util.ArrayList;
import java.util.List;

/**
 * Hardware export. Media3 Transformer decodes and encodes with MediaCodec and composites the
 * caption bitmap on the GPU. One decoded source frame becomes one output frame.
 */
@OptIn(markerClass = UnstableApi.class)
@CapacitorPlugin(name = "ChameleonExport")
public class ChameleonExportPlugin extends Plugin {
    private FileOutputStream sourceStream;
    private Transformer transformer;
    private String pendingAuthUrl;
    private PluginCall activeCall;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ProgressHolder progressHolder = new ProgressHolder();
    private final Runnable progressPoll = new Runnable() {
        @Override
        public void run() {
            Transformer current = transformer;
            if (current == null) return;
            int state = current.getProgress(progressHolder);
            if (state == Transformer.PROGRESS_STATE_AVAILABLE) {
                JSObject data = new JSObject();
                data.put("value", progressHolder.progress / 100.0);
                notifyListeners("progress", data);
            }
            mainHandler.postDelayed(this, 200);
        }
    };

    private File sourceFile() {
        return new File(getContext().getCacheDir(), "chameleon-source.mp4");
    }

    @PluginMethod
    public void pickVideo(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("video/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onVideoPicked");
    }

    @ActivityCallback
    private void onVideoPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.resolve();
            return;
        }
        Uri uri = result.getData().getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {
            /* Some pickers only grant temporary read access. The copy below uses it immediately. */
        }
        new Thread(() -> {
            try {
                File dest = sourceFile();
                try (InputStream in = getContext().getContentResolver().openInputStream(uri);
                     OutputStream out = new FileOutputStream(dest)) {
                    if (in == null) throw new IllegalStateException("The video could not be opened.");
                    byte[] buffer = new byte[1024 * 1024];
                    int read;
                    while ((read = in.read(buffer)) >= 0) out.write(buffer, 0, read);
                }
                int[] size = displaySize(dest);
                JSObject picked = new JSObject();
                picked.put("path", dest.getAbsolutePath());
                picked.put("name", displayName(uri));
                picked.put("size", dest.length());
                picked.put("width", size[0]);
                picked.put("height", size[1]);
                mainHandler.post(() -> call.resolve(picked));
            } catch (Exception error) {
                String message = error.getMessage() == null ? "The video could not be copied." : error.getMessage();
                mainHandler.post(() -> call.reject(message));
            }
        }).start();
    }

    private String displayName(Uri uri) {
        try (Cursor cursor = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) return cursor.getString(0);
        } catch (Exception ignored) {
            /* The path is enough when the name is unavailable. */
        }
        return "video.mp4";
    }

    @PluginMethod
    public void beginFile(PluginCall call) {
        try {
            closeSource();
            File file = sourceFile();
            if (file.exists() && !file.delete()) {
                call.reject("The previous video could not be replaced.");
                return;
            }
            sourceStream = new FileOutputStream(file);
            call.resolve();
        } catch (Exception error) {
            call.reject("The video could not be prepared.");
        }
    }

    @PluginMethod
    public void appendFile(PluginCall call) {
        String data = call.getString("data");
        if (data == null || sourceStream == null) {
            call.reject("The video file is not open.");
            return;
        }
        try {
            sourceStream.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (Exception error) {
            call.reject("The video could not be written.");
        }
    }

    public void captureIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if (data == null || !"chameleon".equals(data.getScheme())) return;
        pendingAuthUrl = data.toString();
        if (bridge == null || bridge.getWebView() == null || pendingAuthUrl == null) return;
        String url = pendingAuthUrl;
        bridge.getWebView().post(() -> {
            if (bridge == null || bridge.getWebView() == null) return;
            bridge.getWebView().evaluateJavascript(
                "(function(){if(window.__chameleonOpenAuth){window.__chameleonOpenAuth(" + JSONObject.quote(url) + ");return 1}return 0})()",
                value -> {
                    if ("1".equals(value) || "\"1\"".equals(value)) pendingAuthUrl = null;
                }
            );
        });
    }

    @PluginMethod
    public void consumeAuthUrl(PluginCall call) {
        JSObject result = new JSObject();
        result.put("url", pendingAuthUrl);
        pendingAuthUrl = null;
        call.resolve(result);
    }

    @PluginMethod
    public void openExternal(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void transcode(PluginCall call) {
        if (getActivity() == null) {
            call.reject("The app is not on screen.");
            return;
        }
        getActivity().runOnUiThread(() -> startTranscode(call));
    }

    private void startTranscode(PluginCall call) {
        try {
            File input = sourceFile();
            File output = new File(getContext().getCacheDir(), "chameleon-playable.mp4");
            if (output.exists() && !output.delete()) {
                call.reject("The converted video could not be replaced.");
                return;
            }
            int[] display = displaySize(input);
            int width = display[0];
            int height = display[1];
            int edge = Math.max(width, height);
            if (edge > 1920) {
                double scale = 1920.0 / edge;
                width = (int) (width * scale);
                height = (int) (height * scale);
            }
            if (width % 2 != 0) width -= 1;
            if (height % 2 != 0) height -= 1;
            width = Math.max(2, width);
            height = Math.max(2, height);
            EditedMediaItem edited = new EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(input)))
                .setEffects(new Effects(
                    ImmutableList.<AudioProcessor>of(),
                    ImmutableList.of(Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT))
                ))
                .build();
            new Transformer.Builder(getContext())
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition composition, ExportResult exportResult) {
                        JSObject result = new JSObject();
                        result.put("path", output.getAbsolutePath());
                        call.resolve(result);
                    }

                    @Override
                    public void onError(Composition composition, ExportResult exportResult, ExportException exception) {
                        call.reject(exception.getMessage() == null ? "transcode failed" : exception.getMessage());
                    }
                })
                .build()
                .start(edited, output.getAbsolutePath());
        } catch (Exception error) {
            call.reject(error.getMessage() == null ? "transcode failed" : error.getMessage());
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        mainHandler.post(() -> {
            if (transformer != null) transformer.cancel();
            stopProgress();
            call.resolve();
        });
    }

    @PluginMethod
    public void export(PluginCall call) {
        try {
            closeSource();
        } catch (Exception error) {
            call.reject("The video could not be closed.");
            return;
        }
        if (getActivity() == null) {
            call.reject("The app is not on screen.");
            return;
        }
        activeCall = call;
        getActivity().runOnUiThread(() -> startExport(call));
    }

    private void startExport(PluginCall call) {
        try {
            int width = positive(call.getInt("width"), 1080);
            int height = positive(call.getInt("height"), 1920);
            double trimStart = number(call.getDouble("trimStart"), 0);
            double trimEnd = number(call.getDouble("trimEnd"), 0);
            String fit = call.getString("fit", "cover");
            float focusX = number(call.getFloat("focusX"), 0.5f).floatValue();
            float focusY = number(call.getFloat("focusY"), 0.5f).floatValue();
            int bitrate = positive(call.getInt("bitrate"), 10_000_000);
            String filename = call.getString("filename", "chameleon-video.mp4");
            int background = parseColor(call.getString("background"), 0xFF101216);
            Bitmap overlay = decodeOverlay(call.getString("overlay"));
            if (overlay == null) {
                call.reject("The caption overlay could not be read.");
                return;
            }
            File output = new File(getContext().getCacheDir(), "chameleon-export.mp4");
            if (output.exists() && !output.delete()) {
                call.reject("The previous export could not be replaced.");
                return;
            }
            File input = sourceFile();
            String sourcePath = call.getString("sourcePath");
            if (sourcePath != null && !sourcePath.isEmpty()) input = new File(sourcePath);
            int[] display = displaySize(input);
            List<Effect> effects = new ArrayList<>();
            if ("cover".equals(fit)) {
                Crop crop = coverCrop(display[0], display[1], width, height, focusX, focusY);
                if (crop != null) effects.add(crop);
            }
            // Scale the source to the full frame first. The caption bitmap is the same
            // size as that frame and is composited afterwards, so 360p footage cannot
            // shrink the text.
            effects.add(Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT));
            List<BitmapOverlay> overlays = new ArrayList<>();
            if (!"cover".equals(fit)) {
                overlays.add(new SolidOverlay(letterbox(display[0], display[1], width, height, background)));
            }
            overlays.add(new CaptionOverlay(overlay));
            effects.add(new OverlayEffect(ImmutableList.copyOf(overlays)));
            MediaItem.Builder item = new MediaItem.Builder().setUri(Uri.fromFile(input));
            long startMs = Math.max(0, Math.round(trimStart * 1000));
            long endMs = Math.round(trimEnd * 1000);
            if (endMs > startMs) {
                item.setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder()
                    .setStartPositionMs(startMs)
                    .setEndPositionMs(endMs)
                    .build());
            }
            EditedMediaItem edited = new EditedMediaItem.Builder(item.build())
                .setEffects(new Effects(ImmutableList.<AudioProcessor>of(), effects))
                .build();
            transformer = new Transformer.Builder(getContext())
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(new DefaultEncoderFactory.Builder(getContext())
                    .setRequestedVideoEncoderSettings(new VideoEncoderSettings.Builder()
                        .setBitrate(bitrate)
                        .build())
                    .setEnableFallback(true)
                    .build())
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition composition, ExportResult exportResult) {
                        stopProgress();
                        deliver(output, filename, call);
                    }

                    @Override
                    public void onError(Composition composition, ExportResult exportResult, ExportException exception) {
                        stopProgress();
                        transformer = null;
                        call.reject(exception.getMessage() == null ? "The video could not be created." : exception.getMessage());
                    }
                })
                .build();
            transformer.start(edited, output.getAbsolutePath());
            mainHandler.post(progressPoll);
        } catch (Exception error) {
            stopProgress();
            call.reject(error.getMessage() == null ? "The video could not be created." : error.getMessage());
        }
    }

    private void deliver(File output, String filename, PluginCall call) {
        transformer = null;
        String note = "Use the share sheet to save the video.";
        Uri shareUri = null;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
                values.put(MediaStore.MediaColumns.MIME_TYPE, "video/mp4");
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    try (OutputStream out = getContext().getContentResolver().openOutputStream(uri);
                         InputStream in = new FileInputStream(output)) {
                        if (out == null) throw new IllegalStateException("Downloads is not available.");
                        byte[] buffer = new byte[16384];
                        int read;
                        while ((read = in.read(buffer)) >= 0) out.write(buffer, 0, read);
                    }
                    values.clear();
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContext().getContentResolver().update(uri, values, null, null);
                    shareUri = uri;
                    note = "Saved to Downloads.";
                }
            }
        } catch (Exception ignored) {
            shareUri = null;
        }
        if (shareUri == null) {
            shareUri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", output);
        }
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType("video/mp4");
        share.putExtra(Intent.EXTRA_STREAM, shareUri);
        share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (getActivity() != null) getActivity().startActivity(Intent.createChooser(share, "Save video"));
        JSObject result = new JSObject();
        result.put("note", note);
        call.resolve(result);
    }

    private void stopProgress() {
        mainHandler.removeCallbacks(progressPoll);
    }

    private void closeSource() throws Exception {
        if (sourceStream != null) {
            sourceStream.close();
            sourceStream = null;
        }
    }

    private static Bitmap decodeOverlay(String data) {
        if (data == null || data.isEmpty()) return null;
        byte[] bytes = Base64.decode(data, Base64.DEFAULT);
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
    }

    private int[] displaySize(File file) {
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(file.getAbsolutePath());
            int width = Integer.parseInt(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int height = Integer.parseInt(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            String rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            if ("90".equals(rotation) || "270".equals(rotation)) {
                int swap = width;
                width = height;
                height = swap;
            }
            return new int[] { Math.max(2, width), Math.max(2, height) };
        } catch (Exception error) {
            return new int[] { 1080, 1920 };
        } finally {
            try {
                retriever.release();
            } catch (Exception ignored) {
                /* The size fallback above is enough. */
            }
        }
    }

    /** Matches the web cover fit: focus is the fraction of overflow kept off the left and top. */
    private static Crop coverCrop(int srcW, int srcH, int outW, int outH, float focusX, float focusY) {
        if (srcW < 2 || srcH < 2 || outW < 2 || outH < 2) return null;
        float scale = Math.max(outW / (float) srcW, outH / (float) srcH);
        float cropW = outW / scale;
        float cropH = outH / scale;
        float left = (srcW - cropW) * clamp01(focusX);
        float top = (srcH - cropH) * clamp01(focusY);
        float leftN = left / srcW * 2f - 1f;
        float rightN = (left + cropW) / srcW * 2f - 1f;
        float topN = 1f - top / srcH * 2f;
        float bottomN = 1f - (top + cropH) / srcH * 2f;
        if (rightN - leftN > 1.98f && topN - bottomN > 1.98f) return null;
        return new Crop(leftN, rightN, bottomN, topN);
    }

    private static float clamp01(float value) {
        return Math.max(0f, Math.min(1f, value));
    }

    /** Editor video fallback. Transparent over the picture, so contain bars are not flat black. */
    private static Bitmap letterbox(int srcW, int srcH, int outW, int outH, int color) {
        Bitmap bitmap = Bitmap.createBitmap(Math.max(2, outW), Math.max(2, outH), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.drawColor(color);
        if (srcW > 1 && srcH > 1) {
            float scale = Math.min(outW / (float) srcW, outH / (float) srcH);
            float dw = srcW * scale;
            float dh = srcH * scale;
            float dx = (outW - dw) / 2f;
            float dy = (outH - dh) / 2f;
            Paint clear = new Paint();
            clear.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
            canvas.drawRect(dx, dy, dx + dw, dy + dh, clear);
        }
        return bitmap;
    }

    private static int parseColor(String hex, int fallback) {
        if (hex == null) return fallback;
        String value = hex.startsWith("#") ? hex.substring(1) : hex;
        if (value.length() != 6) return fallback;
        try {
            return (int) (0xFF000000L | Long.parseLong(value, 16));
        } catch (NumberFormatException error) {
            return fallback;
        }
    }

    private static int positive(Integer value, int fallback) {
        return value == null || value < 2 ? fallback : value;
    }

    private static double number(Double value, double fallback) {
        return value == null ? fallback : value;
    }

    private static Float number(Float value, float fallback) {
        return value == null ? fallback : value;
    }

    private static final class SolidOverlay extends BitmapOverlay {
        private final Bitmap bitmap;

        private SolidOverlay(Bitmap bitmap) {
            this.bitmap = bitmap;
        }

        @Override
        public Bitmap getBitmap(long presentationTimeUs) {
            return bitmap;
        }
    }

    private static final class CaptionOverlay extends BitmapOverlay {
        private final Bitmap bitmap;

        private CaptionOverlay(Bitmap bitmap) {
            this.bitmap = bitmap;
        }

        @Override
        public Bitmap getBitmap(long presentationTimeUs) {
            return bitmap;
        }

        @Override
        public StaticOverlaySettings getOverlaySettings(long presentationTimeUs) {
            float alpha = Math.min(1f, (presentationTimeUs / 1_000_000f) / 0.45f);
            return new StaticOverlaySettings.Builder().setAlphaScale(alpha).build();
        }
    }
}
