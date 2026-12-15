package pt.acordaportugal.app;

import android.content.Intent;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.SurfaceTexture;
import android.graphics.drawable.ColorDrawable;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private FrameLayout opening;
    private TextureView film;
    private AmbientBackdrop backdrop;
    private MediaPlayer player;
    private Surface surface;
    private boolean resumed;
    private boolean prepared;
    private int videoWidth = 1, videoHeight = 1;
    private int restoreBars;
    private long lastSample;
    private final Runnable recover = () -> finishOpening();

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        splashScreen.setOnExitAnimationListener(provider -> provider.remove());
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.BLACK));
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(Color.BLACK);
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }
        // Only a fresh launcher start, never an OAuth callback or deep link.
        if (savedInstanceState == null && Intent.ACTION_MAIN.equals(getIntent().getAction())) {
            startOpening();
        }
    }

    private void startOpening() {
        opening = new FrameLayout(this);
        opening.setBackgroundColor(Color.BLACK);
        opening.setClickable(true);
        backdrop = new AmbientBackdrop(this);
        opening.addView(backdrop, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        film = new TextureView(this);
        opening.addView(film, new FrameLayout.LayoutParams(1, 1, Gravity.CENTER));
        opening.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> fitFilm());
        film.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(SurfaceTexture texture, int w, int h) {
                if (opening == null) return;
                try {
                    surface = new Surface(texture);
                    player = new MediaPlayer();
                    player.setSurface(surface);
                    try (AssetFileDescriptor asset = getResources().openRawResourceFd(selectOpeningResource())) {
                        player.setDataSource(asset.getFileDescriptor(), asset.getStartOffset(), asset.getLength());
                    }
                    player.setOnVideoSizeChangedListener((mp, width, height) -> {
                        if (mp != player || width <= 0 || height <= 0) return;
                        videoWidth = width; videoHeight = height; fitFilm();
                    });
                    player.setOnPreparedListener(mp -> {
                        if (mp != player || opening == null) return;
                        prepared = true;
                        mp.setLooping(false);
                        if (mp.getVideoWidth() > 0 && mp.getVideoHeight() > 0) {
                            videoWidth = mp.getVideoWidth(); videoHeight = mp.getVideoHeight(); fitFilm();
                        }
                        if (resumed) mp.start();
                    });
                    player.setOnCompletionListener(mp -> { if (mp == player) finishOpening(); });
                    player.setOnErrorListener((mp, what, extra) -> {
                        if (mp == player) finishOpening();
                        return true;
                    });
                    player.prepareAsync();
                } catch (Exception error) { finishOpening(); }
            }
            @Override public void onSurfaceTextureSizeChanged(SurfaceTexture texture, int w, int h) {}
            @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture texture) {
                if (opening != null) finishOpening();
                return true;
            }
            @Override public void onSurfaceTextureUpdated(SurfaceTexture texture) {
                // One decoder only. Reuse a tiny blurred sample as a full-bleed
                // extension of the actual film, never crop or stretch the title.
                long now = SystemClock.uptimeMillis();
                if (backdrop != null && film != null && now - lastSample >= 100) {
                    lastSample = now;
                    backdrop.sample(film);
                }
            }
        });
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(getWindow().getDecorView());
        restoreBars = 0;
        if (insets == null || insets.isVisible(WindowInsetsCompat.Type.statusBars()))
            restoreBars |= WindowInsetsCompat.Type.statusBars();
        if (insets == null || insets.isVisible(WindowInsetsCompat.Type.navigationBars()))
            restoreBars |= WindowInsetsCompat.Type.navigationBars();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.hide(WindowInsetsCompat.Type.systemBars());
        addContentView(opening, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        opening.postDelayed(recover, 18000);
    }

    // Prefer a real screen-shaped version generated by the official release build.
    // Older builds retain the approved square master as a safe fallback.
    private int selectOpeningResource() {
        int w = opening == null ? 0 : opening.getWidth();
        int h = opening == null ? 0 : opening.getHeight();
        if (w <= 0 || h <= 0) {
            w = getResources().getDisplayMetrics().widthPixels;
            h = getResources().getDisplayMetrics().heightPixels;
        }
        double ratio = (double) w / Math.max(1, h);
        String variant = ratio < .75 ? "portrait" : ratio < 1 ? "tablet" : "landscape";
        int id = getResources().getIdentifier("inviktus_" + variant, "raw", getPackageName());
        return id != 0 ? id : R.raw.inviktus_opening;
    }

    private void fitFilm() {
        if (opening == null || film == null) return;
        int w = opening.getWidth(), h = opening.getHeight();
        if (w <= 0 || h <= 0) return;
        double screenRatio = (double) w / h;
        double filmRatio = (double) videoWidth / videoHeight;
        // A composed film may crop only the extended scenery. Never crop
        // the square master or use cover if the crop would touch its artwork.
        boolean safeCover = (filmRatio < 1 && screenRatio >= filmRatio && screenRatio <= 1)
            || (filmRatio > 1 && screenRatio <= filmRatio && screenRatio >= 1);
        double scale = safeCover
            ? Math.max((double) w / videoWidth, (double) h / videoHeight)
            : Math.min((double) w / videoWidth, (double) h / videoHeight);
        int width = Math.max(1, (int) Math.round(videoWidth * scale));
        int height = Math.max(1, (int) Math.round(videoHeight * scale));
        // Preserve the complete artwork; ambient scenery fills any remaining area.
        film.setScaleX(1f);
        film.setScaleY(1f);
        FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) film.getLayoutParams();
        if (params.width != width || params.height != height) {
            params.width = width; params.height = height;
            film.setLayoutParams(params);
        }
    }

    private void finishOpening() {
        if (opening == null) return;
        FrameLayout old = opening;
        opening = null; // prevent re-entry from surface teardown
        old.removeCallbacks(recover);
        prepared = false;
        MediaPlayer oldPlayer = player;
        player = null;
        if (oldPlayer != null) oldPlayer.release();
        if (surface != null) { surface.release(); surface = null; }
        film = null;
        backdrop = null;
        if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
        if (restoreBars != 0) {
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).show(restoreBars);
        }
    }

    @Override public void onResume() {
        super.onResume();
        resumed = true;
        if (opening != null) {
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
                .hide(WindowInsetsCompat.Type.systemBars());
            opening.removeCallbacks(recover);
            opening.postDelayed(recover, 18000);
            if (prepared && player != null) player.start();
        }
    }
    @Override public void onPause() {
        resumed = false;
        if (opening != null) opening.removeCallbacks(recover);
        if (prepared && player != null) player.pause();
        super.onPause();
    }
    @Override public void onDestroy() {
        finishOpening();
        super.onDestroy();
    }

    private static final class AmbientBackdrop extends View {
        private final Bitmap pixels = Bitmap.createBitmap(8, 8, Bitmap.Config.ARGB_8888);
        private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
        private final RectF bounds = new RectF();
        private boolean ready;
        AmbientBackdrop(Context context) { super(context); }
        void sample(TextureView texture) {
            try {
                if (texture.isAvailable() && texture.getBitmap(pixels) != null) {
                    ready = true; invalidate();
                }
            } catch (RuntimeException ignored) { /* Keep the last valid background. */ }
        }
        @Override protected void onDraw(Canvas canvas) {
            canvas.drawColor(Color.BLACK);
            if (!ready) return;
            float w = getWidth(), h = getHeight(), size = Math.max(w, h);
            bounds.set((w-size)/2, (h-size)/2, (w+size)/2, (h+size)/2);
            paint.setAlpha(180);
            canvas.drawBitmap(pixels, null, bounds, paint);
            canvas.drawColor(0x35030812);
        }
    }
}
