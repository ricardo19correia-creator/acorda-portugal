package pt.acordaportugal.app;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.VideoView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private FrameLayout opening;
    private VideoView film;
    private boolean resumed;
    private boolean prepared;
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
        film = new VideoView(this);
        FrameLayout.LayoutParams center = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER);
        opening.addView(film, center);
        addContentView(opening, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        film.setOnPreparedListener(player -> {
            prepared = true;
            player.setLooping(false);
            if (resumed) film.start();
        });
        film.setOnCompletionListener(player -> finishOpening());
        film.setOnErrorListener((player, what, extra) -> { finishOpening(); return true; });
        film.setVideoURI(Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.inviktus_opening));
        opening.postDelayed(recover, 18000);
    }

    private void finishOpening() {
        if (opening == null) return;
        opening.removeCallbacks(recover);
        if (film != null) { film.stopPlayback(); film = null; }
        if (opening.getParent() instanceof ViewGroup) {
            ((ViewGroup) opening.getParent()).removeView(opening);
        }
        opening = null;
    }

    @Override public void onResume() {
        super.onResume();
        resumed = true;
        if (opening != null) {
            opening.removeCallbacks(recover);
            opening.postDelayed(recover, 18000);
            if (prepared && film != null) film.start();
        }
    }
    @Override public void onPause() {
        resumed = false;
        if (opening != null) opening.removeCallbacks(recover);
        if (prepared && film != null) film.pause();
        super.onPause();
    }
    @Override public void onDestroy() {
        finishOpening();
        super.onDestroy();
    }
}
