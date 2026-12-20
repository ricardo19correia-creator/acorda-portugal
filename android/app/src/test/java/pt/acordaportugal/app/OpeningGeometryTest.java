package pt.acordaportugal.app;

import org.junit.Test;
import static org.junit.Assert.*;

public class OpeningGeometryTest {
    @Test public void fitsPortraitWithoutLosingAnyFrameEdges() {
        OpeningGeometry.Frame f = OpeningGeometry.fit(1080, 1920, 0, 0, 0, 0, 360, 640);
        assertEquals(1080, f.width);
        assertEquals(1920, f.height);
        assertEquals(0, f.left);
        assertEquals(0, f.top);
    }

    @Test public void avoidsAsymmetricCutoutsAndKeepsOriginalAspect() {
        int[][] windows = {{1080,2400,0,110,0,36},{1080,1920,0,130,0,20},
                           {2400,1080,155,0,0,40},{1440,2560,34,0,50,12},
                           {393,852,0,44,0,20}};
        for (int[] w : windows) {
            OpeningGeometry.Frame f = OpeningGeometry.fit(w[0],w[1],w[2],w[3],w[4],w[5],360,640);
            assertNotNull(f);
            assertTrue(f.left >= w[2] && f.top >= w[3]);
            assertTrue(f.left + f.width <= w[0] - w[4] && f.top + f.height <= w[1] - w[5]);
            assertTrue(Math.abs(f.width * 640d / 360d - f.height) <= 1.0);
        }
    }

    @Test public void waitsForValidLayoutAndVideoDimensions() {
        assertNull(OpeningGeometry.fit(0, 0, 0, 0, 0, 0, 360, 640));
        assertNull(OpeningGeometry.fit(1080, 1920, 0, 0, 0, 0, 0, 0));
        assertNull(OpeningGeometry.fit(1080, 1920, 540, 0, 540, 0, 360, 640));
    }
}
