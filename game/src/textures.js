// textures.js — paint without paint: every texture in Golden
// Hour Freight is drawn at boot on HTML5 canvases. One job:
// the fuselage skin (panel lines, portholes, cheatline, the
// registration by the tail), the city facade (a grid of windows,
// some lit, some dark), and a tileable water normal map derived
// from a sum of Fourier waves. No image files, no network.

function makeCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
}

// The fuselage skin. UV convention of the lathe: u runs around
// the section (0 starboard, 0.25 spine, 0.5 port, 0.75 keel),
// v runs nose (0) to tail (1); the canvas is flipped on upload,
// so canvas y = (1 - v) * H — the tail sits at the top.
export function planeSkin() {
  return makeCanvas(1024, 512, (g, W, H) => {
    g.fillStyle = "#E9DAB2";
    g.fillRect(0, 0, W, H);
    // Faint tonal variation and speckle, so the paint is not flat.
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${120 + Math.random() * 60 | 0},${95 + Math.random() * 45 | 0},60,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * W, Math.random() * H, 2.5, 2.5);
    }
    // The keel (u 0.75) picks up harbour grime along its length.
    const grime = g.createLinearGradient(690, 0, 790, 0);
    grime.addColorStop(0, "rgba(70,58,40,0)");
    grime.addColorStop(0.5, "rgba(70,58,40,0.20)");
    grime.addColorStop(1, "rgba(70,58,40,0)");
    g.fillStyle = grime;
    g.fillRect(690, 0, 100, H);
    // Panel rings (constant v) and longerons (constant u).
    g.strokeStyle = "rgba(74,58,38,0.20)";
    g.lineWidth = 2;
    for (const v of [0.08, 0.18, 0.3, 0.42, 0.55, 0.66, 0.78, 0.88]) {
      const y = (1 - v) * H;
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    g.strokeStyle = "rgba(74,58,38,0.10)";
    for (const u of [0.125, 0.375, 0.625, 0.875]) {
      g.beginPath(); g.moveTo(u * W, 0); g.lineTo(u * W, H); g.stroke();
    }
    // The harbour-red cheatline along both flanks, cabin length.
    for (const x0 of [28, 540]) {
      const grad = g.createLinearGradient(x0, 0, x0 + 36, 0);
      grad.addColorStop(0, "#9E2418");
      grad.addColorStop(0.5, "#C03324");
      grad.addColorStop(1, "#9E2418");
      g.fillStyle = grad;
      g.fillRect(x0, 232, 36, 176);
    }
    // Portholes on the cheatline, and two cabin windows forward.
    const porthole = (x, y, r) => {
      const rg = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.15, x, y, r);
      rg.addColorStop(0, "#7FB2C9");
      rg.addColorStop(0.55, "#33566B");
      rg.addColorStop(1, "#16242E");
      g.fillStyle = rg;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(60,45,30,0.55)"; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    };
    for (const x of [46, 558]) for (const y of [272, 306, 340, 374]) porthole(x, y, 10.5);
    for (const x of [46, 558]) porthole(x, 240, 9);
    // Registration by the tail, reading nose-to-tail on a flank.
    g.fillStyle = "#8E2318";
    g.font = "bold 30px monospace";
    g.textAlign = "center";
    for (const x of [92, 604]) {
      g.save();
      g.translate(x, 96);
      g.rotate(-Math.PI / 2);
      g.fillText("PK-GHF", 0, 10);
      g.restore();
    }
    // Her name by the nose.
    g.font = "bold 19px sans-serif";
    g.fillStyle = "#6E4A26";
    for (const x of [46, 558]) {
      g.save();
      g.translate(x, 452);
      g.rotate(-Math.PI / 2);
      g.fillText("GOLDEN HOUR", 0, 6);
      g.restore();
    }
    // An exhaust stain below the cowl line.
    const ex = g.createRadialGradient(768, 428, 4, 768, 428, 42);
    ex.addColorStop(0, "rgba(40,32,24,0.35)");
    ex.addColorStop(1, "rgba(40,32,24,0)");
    g.fillStyle = ex;
    g.fillRect(720, 380, 96, 96);
  });
}

// A tower facade: floors of windows over dark masonry. The
// renderer leans on the bright windows for its emissive term,
// so lit windows are painted near full brightness. The small
// patch at u 0.02..0.10 / v 0.02..0.10 stays plain dark — the
// box builder samples it for roofs and floors.
export function cityFacade() {
  return makeCanvas(256, 320, (g, W, H) => {
    g.fillStyle = "#2A2530";
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.16})`;
      g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    }
    const cols = 9, rows = 13, cw = W / cols, ch = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 5, y = r * ch + 6, w = cw - 10, h = ch - 11;
        const roll = Math.random();
        if (roll < 0.52) {
          const warm = Math.random() < 0.78;
          g.fillStyle = warm
            ? `rgba(255,${168 + Math.random() * 50 | 0},${84 + Math.random() * 40 | 0},${0.75 + Math.random() * 0.25})`
            : `rgba(168,198,255,${0.7 + Math.random() * 0.3})`;
        } else {
          g.fillStyle = "#16131B";
        }
        g.fillRect(x, y, w, h);
      }
    }
    // The roof patch (sampled by box tops and bottoms).
    g.fillStyle = "#211D24";
    g.fillRect(4, H - 34, 24, 30);
  });
}

// A tileable water normal map: the height field is a sum of
// integer-frequency Fourier waves (seamless by construction),
// and the normals come from its gradient.
export function waterNormals() {
  const S = 256;
  const modes = [];
  for (let i = 0; i < 26; i++) {
    modes.push({
      kx: Math.round(Math.random() * 6 - 3) || 1,
      ky: Math.round(Math.random() * 6 - 3) || 2,
      amp: 0.5 / (1 + i * 0.22),
      ph: Math.random() * Math.PI * 2,
    });
  }
  const height = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let hgt = 0;
      for (const m of modes) {
        hgt += m.amp * Math.sin((m.kx * x + m.ky * y) / S * Math.PI * 2 + m.ph);
      }
      height[y * S + x] = hgt;
    }
  }
  return makeCanvas(S, S, (g) => {
    const img = g.createImageData(S, S);
    const strength = 1.6;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const xm = (x - 1 + S) % S, xp = (x + 1) % S, ym = (y - 1 + S) % S, yp = (y + 1) % S;
        const dx = (height[y * S + xp] - height[y * S + xm]) * strength;
        const dy = (height[yp * S + x] - height[ym * S + x]) * strength;
        const inv = 1 / Math.hypot(dx, dy, 1);
        const k = (y * S + x) * 4;
        img.data[k] = (-dx * inv * 0.5 + 0.5) * 255;
        img.data[k + 1] = (-dy * inv * 0.5 + 0.5) * 255;
        img.data[k + 2] = (inv * 0.5 + 0.5) * 255;
        img.data[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}
