package pt.acordaportugal.app;

/** Fit the entire opening inside the visible intersection of overlay and window. */
final class OpeningGeometry {
    static final class Frame {
        final int left, top, width, height;

        Frame(int left, int top, int width, int height) {
            this.left = left;
            this.top = top;
            this.width = width;
            this.height = height;
        }
    }

    static Frame fit(int width, int height, int left, int top, int right, int bottom,
                     int videoWidth, int videoHeight) {
        int safeWidth = width - left - right;
        int safeHeight = height - top - bottom;
        if (safeWidth <= 0 || safeHeight <= 0 || videoWidth <= 0 || videoHeight <= 0) return null;
        double scale = Math.min((double) safeWidth / videoWidth, (double) safeHeight / videoHeight);
        int fittedWidth = Math.min(safeWidth, Math.max(1, (int) Math.round(videoWidth * scale)));
        int fittedHeight = Math.min(safeHeight, Math.max(1, (int) Math.round(videoHeight * scale)));
        return new Frame(left + (safeWidth - fittedWidth) / 2,
                         top + (safeHeight - fittedHeight) / 2,
                         fittedWidth, fittedHeight);
    }

    private OpeningGeometry() {}
}
