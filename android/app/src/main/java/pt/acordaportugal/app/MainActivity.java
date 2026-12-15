package pt.acordaportugal.app;

import android.content.Intent;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.LinearGradient;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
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
    private AmbientBackdrop backdrop;
    private MediaPlayer player;
    private Surface surface;
    private boolean resumed;
    private boolean prepared;
    private int videoWidth = 1, videoHeight = 1;
    private int restoreBars;
    private View feather;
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
        opening.setBackgroundColor(0xff090c12);
        opening.setClickable(true);
        backdrop = new AmbientBackdrop(this);
        opening.addView(backdrop, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        film = new TextureView(this);
        film.setOpaque(true);
        opening.addView(film, new FrameLayout.LayoutParams(1, 1, Gravity.CENTER));
        feather = new EdgeFeather(this);
        opening.addView(feather, new FrameLayout.LayoutParams(1, 1, Gravity.CENTER));
        opening.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> fitFilm());
        film.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(SurfaceTexture texture, int w, int h) {
                if (opening == null) return;
                try {
                    surface = new Surface(texture);
                    player = new MediaPlayer();
                    player.setSurface(surface);
                    try (AssetFileDescriptor asset = getResources().openRawResourceFd(R.raw.inviktus_opening)) {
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

    // The entire original film remains visible in any window shape.
    // Only the background expands; never stretch or crop the studio mark.
    private void fitFilm() {
        if (opening == null || film == null) return;
        int w = opening.getWidth(), h = opening.getHeight();
        if (w <= 0 || h <= 0) return;
        double scale = Math.min((double) w / videoWidth, (double) h / videoHeight);
        int width = Math.max(1, (int) Math.round(videoWidth * scale));
        int height = Math.max(1, (int) Math.round(videoHeight * scale));
        FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) film.getLayoutParams();
        if (params.width != width || params.height != height) {
            film.setLayoutParams(new FrameLayout.LayoutParams(width, height, Gravity.CENTER));
            if (feather != null) feather.setLayoutParams(new FrameLayout.LayoutParams(width, height, Gravity.CENTER));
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
        feather = null;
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

    private static final int STAGE = 0xff090c12;

    private static final class AmbientBackdrop extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        AmbientBackdrop(Context context) { super(context); }
        @Override protected void onDraw(Canvas canvas) {
            float w = getWidth(), h = getHeight();
            canvas.drawColor(STAGE);
            if (w <= 0 || h <= 0) return;
            float radius = Math.max(w, h) * .34f;
            paint.setShader(new RadialGradient(w, 0, radius,
                new int[]{0xff38291a, 0x0038291a}, null, Shader.TileMode.CLAMP));
            canvas.drawRect(0, 0, w, h, paint);
            paint.setShader(new RadialGradient(0, h, radius,
                new int[]{0xff2c2014, 0x002c2014}, null, Shader.TileMode.CLAMP));
            canvas.drawRect(0, 0, w, h, paint);
            paint.setShader(null);
        }
    }

    private static final class EdgeFeather extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        EdgeFeather(Context context) { super(context); setClickable(false); }
        private void fade(Canvas canvas, float x0, float y0, float x1, float y1,
                          float left, float top, float right, float bottom) {
            paint.setShader(new LinearGradient(x0, y0, x1, y1,
                STAGE, 0x00090c12, Shader.TileMode.CLAMP));
            canvas.drawRect(left, top, right, bottom, paint);
        }
        @Override protected void onDraw(Canvas canvas) {
            float w = getWidth(), h = getHeight();
            if (w <= 0 || h <= 0) return;
            float x = w * .08f, y = h * .08f;
            fade(canvas, 0, 0, x, 0, 0, 0, x, h);
            fade(canvas, w, 0, w-x, 0, w-x, 0, w, h);
            fade(canvas, 0, 0, 0, y, 0, 0, w, y);
            fade(canvas, 0, h, 0, h-y, 0, h-y, w, h);
            paint.setShader(null);
        }
    }
}
