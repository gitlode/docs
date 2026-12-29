import type { Zoom } from "pele/core";
import { inBrowser, onContentUpdated, useData } from "vitepress";
import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import { onUnmounted } from "vue";

const japaneseLabels = { zoomIn: "拡大", zoomOut: "縮小", reset: "全体表示に戻す" };

export default {
  extends: DefaultTheme,
  setup() {
    if (!inBrowser) return;

    const { lang } = useData();
    // Navigation or unmount can replace the diagrams while Pele loads. A stale
    // callback must neither attach controls nor release the next page's controls.
    let contentVersion = 0;
    const zooms: Zoom[] = [];

    function releaseZooms() {
      for (const zoom of zooms) zoom.destroy();
      zooms.length = 0;
    }

    onContentUpdated(async () => {
      const version = ++contentVersion;
      releaseZooms();
      const diagrams = document.querySelectorAll<HTMLElement>(".mermaid-diagram");
      if (!diagrams.length) return;

      try {
        const { enableZoom } = await import("pele/core");
        if (version !== contentVersion) return;
        const labels = lang.value === "ja" ? japaneseLabels : undefined;
        for (const diagram of diagrams) zooms.push(enableZoom(diagram, { labels }));
      } catch (error) {
        if (version !== contentVersion) return;
        releaseZooms();
        console.warn("VitePress: could not initialize Mermaid zoom.", error);
      }
    });

    onUnmounted(() => {
      contentVersion++;
      releaseZooms();
    });
  },
} satisfies Theme;
