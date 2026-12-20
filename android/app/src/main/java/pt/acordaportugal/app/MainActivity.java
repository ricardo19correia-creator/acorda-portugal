package pt.acordaportugal.app;

import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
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
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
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
    private int videoWidth, videoHeight;
    private final int[] overlayPosition = new int[2];
    private final int[] decorPosition = new int[2];
    private int restoreBars;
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
        film = new TextureView(this);
        film.setOpaque(true);
        opening.addView(film, new FrameLayout.LayoutParams(1, 1, Gravity.CENTER));
        opening.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> fitFilm());
        ViewCompat.setOnApplyWindowInsetsListener(opening, (view, insets) -> {
            fitFilm(insets);
            return insets;
        });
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
                        mp.setVideoScalingMode(MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT);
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
        ViewCompat.requestApplyInsets(opening);
        opening.postDelayed(recover, 18000);
    }

    private int selectOpeningResource() {
        return R.raw.inviktus_opening;
    }

    private void fitFilm() {
        fitFilm(ViewCompat.getRootWindowInsets(getWindow().getDecorView()));
    }

    private void fitFilm(WindowInsetsCompat insets) {
        if (opening == null || film == null || videoWidth <= 0 || videoHeight <= 0) return;
        int width = opening.getWidth(), height = opening.getHeight();
        if (width <= 0 || height <= 0) return;
        View decor = getWindow().getDecorView();
        decor.getLocationInWindow(decorPosition);
        opening.getLocationInWindow(overlayPosition);
        Insets safe = insets == null ? Insets.NONE : insets.getInsets(
                WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.systemBars());
        // Insets are relative to the window. Intersect them with the overlay so
        // older Android versions that inset the content already aren't padded twice.
        int x = overlayPosition[0] - decorPosition[0];
        int y = overlayPosition[1] - decorPosition[1];
        OpeningGeometry.Frame frame = OpeningGeometry.fit(width, height,
                Math.max(0, safe.left - x), Math.max(0, safe.top - y),
                Math.max(0, x + width - (decor.getWidth() - safe.right)),
                Math.max(0, y + height - (decor.getHeight() - safe.bottom)),
                videoWidth, videoHeight);
        if (frame == null) return;
        FrameLayout.LayoutParams old = (FrameLayout.LayoutParams) film.getLayoutParams();
        if (old.width == frame.width && old.height == frame.height
                && old.leftMargin == frame.left && old.topMargin == frame.top
                && old.gravity == (Gravity.TOP | Gravity.LEFT)) return;
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                frame.width, frame.height, Gravity.TOP | Gravity.LEFT);
        params.leftMargin = frame.left;
        params.topMargin = frame.top;
        film.setLayoutParams(params);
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
        finishOpening();
        super.onDestroy();
    }

}
