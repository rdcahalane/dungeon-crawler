/**
 * Entry point for the app-store builds (Capacitor, iOS and Android). The whole game is bundled into the app and
 * plays offline. There is no server and no sign-in: the save store's API calls fail and it keeps saves on the
 * device, the same as a guest in the browser. The web build (Next.js, src/app) is untouched by this file.
 * Build with `npm run native:build`; Capacitor copies `native-dist` into the iOS and Android projects.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import PhaserGame from "@/game/PhaserGame";
import { narrator } from "@/game/audio/Narrator";
import { makeUtterance, pluginSynth } from "@/game/audio/nativeSpeech";

// The narrator plays its recorded clips; for any line without one it falls back to a speech engine. Android's
// WebView has no Web Speech API, so give it the native text-to-speech engine. On iOS the WebView already has one,
// and `useSynth` leaves it in place.
narrator.useSynth(pluginSynth(TextToSpeech), makeUtterance);
import "@/app/globals.css";
import "./native.css";

function App() {
  return (
    <main className="native-stage">
      <div className="screen">
        <PhaserGame />
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The app has its own pinch zoom for the world. A native page zoom (one thumb in a black bar, one on the floor) crops the
// whole screen and leaves no way back, so refuse it.
for (const t of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(t, (e) => e.preventDefault());
