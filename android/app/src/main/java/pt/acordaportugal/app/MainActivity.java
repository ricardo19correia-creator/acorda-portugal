package pt.acordaportugal.app;

import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.media.MediaMetadataRetriever;
import android.os.Build;
import android.view.WindowManager;
import android.widget.ImageView;
import android.graphics.SurfaceTexture;
import android.graphics.drawable.ColorDrawable;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private FrameLayout opening;
    private TextureView film;
    private MediaPlayer player;
    private Surface surface;
    private boolean resumed;
    private boolean prepared;
    private int videoWidth = 1, videoHeight = 1;
    private ImageView openingBackdrop;
    private boolean destroyed;
    private boolean activityReady;
    private final Runnable recover = () -> finishOpening();

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        super.onCreate(savedInstanceState);
        activityReady = true;
        enterImmersiveMode();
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
        if (opening != null || destroyed) return;
        opening = new FrameLayout(this);
        opening.setBackgroundColor(Color.BLACK);
        opening.setClickable(true);
        // Keep all original video pixels visible. Extend the picture behind the
        // intact foreground, instead of cropping the logo or stretching it.
        openingBackdrop = new ImageView(this);
        openingBackdrop.setScaleType(ImageView.ScaleType.CENTER_CROP);
        openingBackdrop.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        opening.addView(openingBackdrop, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        prepareBackdrop(opening, openingBackdrop);
        film = new TextureView(this);
        film.setOpaque(true);
        videoWidth = 360; videoHeight = 640;
        opening.addView(film, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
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
                        opening.removeCallbacks(recover);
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
            @Override public void onSurfaceTextureUpdated(SurfaceTexture texture) {}
        });
        enterImmersiveMode();
        addContentView(opening, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        opening.postDelayed(recover, 18000);
    }

    private void enterImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams attributes = getWindow().getAttributes();
            attributes.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(attributes);
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }

    private void prepareBackdrop(FrameLayout owner, ImageView target) {
        new Thread(() -> {
            Bitmap frame = null;
            MediaMetadataRetriever retriever = new MediaMetadataRetriever();
            try (AssetFileDescriptor asset = getResources().openRawResourceFd(selectOpeningResource())) {
                retriever.setDataSource(asset.getFileDescriptor(), asset.getStartOffset(), asset.getLength());
                frame = retriever.getFrameAtTime(4200000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                if (frame == null) return;
                // Downsample then let ImageView upscale: a lightweight soft-focus
                // extension that works even on Android versions without RenderEffect.
                int w = 24;
                int h = Math.max(1, Math.round(w * (float) frame.getHeight() / frame.getWidth()));
                Bitmap soft = Bitmap.createScaledBitmap(frame, w, h, true);
                if (soft != frame) frame.recycle();
                frame = null;
                runOnUiThread(() -> {
                    if (!destroyed && opening == owner && openingBackdrop == target) {
                        target.setImageBitmap(soft);
                    } else { soft.recycle(); }
                });
            } catch (Exception ignored) {
                // Intro still plays normally if the decorative backdrop cannot decode.
            } finally {
                if (frame != null) frame.recycle();
                try { retriever.release(); } catch (Exception ignored) {}
            }
        }, "inviktus-opening-backdrop").start();
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && !destroyed) enterImmersiveMode();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Explicit launcher re-entry can replay the intro; OAuth/deep links never do.
        if (activityReady && intent != null && Intent.ACTION_MAIN.equals(intent.getAction()) && intent.hasCategory(Intent.CATEGORY_LAUNCHER)
                && opening == null && !destroyed) startOpening();
    }

    private int selectOpeningResource() {
        return R.raw.inviktus_opening;
    }

    private void fitFilm() {
        if (opening == null || film == null) return;
        int w = opening.getWidth(), h = opening.getHeight();
        if (w <= 0 || h <= 0) return;
        double scale = Math.min((double) w/videoWidth, (double) h/videoHeight);
        int width = Math.max(1, (int) Math.round(videoWidth * scale));
        int height = Math.max(1, (int) Math.round(videoHeight * scale));
        FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) film.getLayoutParams();
        if (params.width != width || params.height != height) {
            film.setLayoutParams(new FrameLayout.LayoutParams(width, height, Gravity.CENTER));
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
        if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
        openingBackdrop = null;
        if (!destroyed) enterImmersiveMode();
    }

    @Override public void onResume() {
        super.onResume();
        resumed = true;
        enterImmersiveMode();
        if (opening != null) {
            opening.removeCallbacks(recover);
            if (!prepared) opening.postDelayed(recover, 18000);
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
        destroyed = true;
        finishOpening();
        super.onDestroy();
    }

}
