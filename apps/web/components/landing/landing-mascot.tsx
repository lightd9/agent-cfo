"use client";

import Mochi from "./mochi";

export default function LandingMascot() {
  return (
    <div style={{ width: "100%", aspectRatio: "1 / 1", maxHeight: 640, transform: "scale(0.9)", transformOrigin: "center center" }}>
      <Mochi
        fill="#3024C9"
        shape="sphere"
        eyes="dot"
        material="satin"
        styling={{ eyeColor: "#F3F5F4", shadow: true, align: "center" }}
        outfit={{ season: "christmas", color: "#B52F20", accent: "#DDECEF", snow: true }}
        showControls={false}
        motion={{ follow: 65, bounce: 45, blink: true, glances: true, tap: true, scroll: true, sleep: 30 }}
        labels={{ altText: "Mochi, a blue round mascot wearing a red knitted hat and scarf, with white eyes that follow your pointer." }}
      />
    </div>
  );
}
