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
    private int videoWidth = 1, videoHeight = 1;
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
        opening.setBackgroundColor(0xff050609);
        opening.setClickable(true);
        film = new TextureView(this);
        film.setOpaque(true);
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
        opening.postDelayed(recover, 18000);
    }

    private int selectOpeningResource() {
        int w = opening.getWidth(), h = opening.getHeight();
        if (w <= 0 || h <= 0) {
            w = getResources().getDisplayMetrics().widthPixels;
            h = getResources().getDisplayMetrics().heightPixels;
        }
        String name = w <= h ? "inviktus_portrait" : "inviktus_landscape";
        int id = getResources().getIdentifier(name, "raw", getPackageName());
        return id != 0 ? id : R.raw.inviktus_opening;
    }

    private void fitFilm() {
        if (opening == null || film == null) return;
        int w = opening.getWidth(), h = opening.getHeight();
        if (w <= 0 || h <= 0) return;
        double screen = (double) w / h, video = (double) videoWidth / videoHeight;
        boolean cover = (video < 1 && screen >= video && screen <= 1)
            || (video > 1 && screen <= video && screen >= 1);
        double scale = cover ? Math.max((double) w/videoWidth, (double) h/videoHeight)
            : Math.min((double) w/videoWidth, (double) h/videoHeight);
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

}
