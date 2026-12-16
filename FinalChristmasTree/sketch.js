// ---------- sizes ----------
const SIZE = 800; // size of the wall textures
const TREE_W = 300;
const TREE_H = 800;
const EDGE_W = 80;
const CLOCK_W = 300;
const CLOCK_H = 100;
const NUM_FLAKES = 120;
const NUM_LEVELS = 5; // strands of lights on the tree

// ---------- settings ----------
const SHINE = 48; // light on the left face
const SHADE = 150; // shade on the right face
// shade is deep blue, not black
const SHADE_COLOR = [8, 22, 95];
// rainbow, shown as the tree lights up.
// s: -1 = far left, 0 = wall corner, 1 = far right
const RAINBOW = [
  { s: -1, c: [50, 90, 255] }, // blue
  { s: -0.6, c: [60, 200, 255] }, // cyan
  { s: -0.25, c: [185, 245, 225] }, // pale green
  { s: 0, c: [255, 250, 210] }, // warm white
  { s: 0.3, c: [255, 225, 95] }, // yellow
  { s: 0.65, c: [255, 150, 55] }, // orange
  { s: 1, c: [240, 70, 85] }, // red
];
let glowAmount = 9; // glow under the pyramid
let starOnEdge = 0.21; // where the star is on the glass edge

// clapping
let clapJump = 2.5; // a clap is this many times louder than the room
let clapMin = 0.0003; // and at least this loud
let clapGap = 0.6; // seconds between two claps
let fadeSeconds = 12; // seconds until one level goes out

// finale
let quietSeconds = 0.5; // wait after the star lights
let beamSeconds = 0.7; // time for the light to run along the edges
let hoverSeconds = 2; // snow hangs still
let slowSnow = 0.8; // snow speed during the song

// one strand per level, bottom first.
// y = height, half = half the width
const STRANDS = [
  { y: 312, half: 100 },
  { y: 272, half: 70 },
  { y: 222, half: 78 },
  { y: 142, half: 62 },
  { y: 92, half: 30 },
];

// ---------- mapping ----------
let pMapper;
let leftQuad, rightQuad, bottomQuad, edgeQuad, glowQuad;
let treeLeftQuad, treeRightQuad;
let clockQuad;
let showLabels = true;

// ---------- time and snow ----------
let timeOffset = 0; // hours added while "t" is held
let dayTime = 0; // time in the room, 0 - 24
let snowAmount = 0; // 0 = no snow, 1 = most

// ---------- snow ----------
let snowflakes = [];
let frontFlakes = [];

// ---------- sound ----------
let finaleSong;
let mic;
let fft;
let useMic = false;
let micLevel = 0; // loudness now
let roomLevel = 0; // usual loudness of the room
let lastClap = 0;
let quietAgain = true;

// ---------- tree lights ----------
let litLevel = 0;
let lastChange = 0;
let strandGlow = []; // brightness of each strand, 0 - 1
let starGlow = 0;
let treeLight = 0; // average of strandGlow

// ---------- finale ----------
let finaleOn = false;
let finaleStart = 0;
let finaleSongOn = false;
let beam = 0; // light along the glass edge, 0 - 1
let beam2 = 0; // light along the outer lines, 0 - 1
let snowSpeed = 1; // 1 = normal, 0 = stopped
let hearts = 0; // 0 = snow, 1 = hearts

async function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);

  finaleSong = await loadSound("assets/finale.mp3");

  // eight quads on the two walls
  //   leftQuad, rightQuad           the two glass faces
  //   bottomQuad                    the floor
  //   treeLeftQuad, treeRightQuad   the tree, one half on each wall
  //   edgeQuad                      the front edge of the glass
  //   glowQuad                      the glow under the pyramid
  //   clockQuad                     the time
  pMapper = createProjectionMapper(this);
  leftQuad = pMapper.createQuadMap(SIZE, SIZE);
  rightQuad = pMapper.createQuadMap(SIZE, SIZE);
  bottomQuad = pMapper.createQuadMap(SIZE, SIZE);
  treeLeftQuad = pMapper.createQuadMap(TREE_W, TREE_H);
  treeRightQuad = pMapper.createQuadMap(TREE_W, TREE_H);
  edgeQuad = pMapper.createQuadMap(EDGE_W, SIZE);
  glowQuad = pMapper.createQuadMap(SIZE, SIZE);
  clockQuad = pMapper.createQuadMap(CLOCK_W, CLOCK_H);

  // load the saved calibration
  pMapper.load("maps/map.json");

  for (let i = 0; i < NUM_FLAKES; i++) {
    let oneFlake = {
      x: random(SIZE),
      y: random(-SIZE, SIZE),
      size: random(4, 12),
      speed: random(2, 6),
    };
    snowflakes.push(oneFlake);
  }
  for (let i = 0; i < 20; i++) {
    let oneFlake = {
      x: random(300),
      y: random(400),
      size: random(5, 10),
      speed: random(1.5, 3),
    };
    frontFlakes.push(oneFlake);
  }
  for (let i = 0; i < NUM_LEVELS; i++) {
    strandGlow.push(0);
  }
}

function draw() {
  background(0);

  updateTime();
  updateSnowflakes();
  updateLights();
  updateFinale();

  // glow first, behind everything
  glowQuad.displaySketch(drawGlow);
  leftQuad.displaySketch(drawLeft);
  rightQuad.displaySketch(drawRight);
  bottomQuad.displaySketch(drawBottom);
  treeLeftQuad.displaySketch(drawTreeLeft);
  treeRightQuad.displaySketch(drawTreeRight);
  // edge last, in front of the tree
  edgeQuad.displaySketch(drawEdge);
  clockQuad.displaySketch(drawClock);
}

// ---------- time and snow ----------

function updateTime() {
  // time as one number: 14.5 = 2:30 pm
  let realTime = hour() + minute() / 60 + second() / 3600;

  // while "t" is held: 1 hour every second
  if (keyIsDown("t")) {
    timeOffset += deltaTime / 1000;
  } else {
    timeOffset = 0;
  }
  dayTime = (realTime + timeOffset) % 24;

  // snow piles up from midnight
  snowAmount = dayTime / 24;
}

// ---------- claps and tree lights ----------

function updateLights() {
  updateClap();

  // with no clap, the lights go out one by one
  let waited = (millis() - lastChange) / 1000;
  if (!finaleOn && litLevel > 0 && waited > fadeSeconds) {
    litLevel--;
    lastChange = millis();
  }

  let total = 0;
  for (let i = 0; i < NUM_LEVELS; i++) {
    let target = 0;
    if (litLevel > i) target = 1;
    strandGlow[i] += (target - strandGlow[i]) * 0.08;
    total += strandGlow[i];
  }
  treeLight = total / NUM_LEVELS;

  let starTarget = 0;
  if (litLevel == NUM_LEVELS) starTarget = 1;
  starGlow += (starTarget - starGlow) * 0.05;
}

function updateClap() {
  if (!useMic) return;
  let spectrum = fft.analyze();
  // loudness of the higher bands
  let total = 0;
  for (let i = 6; i < 18; i++) {
    total += spectrum[i];
  }
  micLevel = total / 12;

  // a clap: louder than the room, after a quiet moment
  let need = max(clapMin, roomLevel * clapJump);
  if (micLevel < need * 0.5) {
    quietAgain = true;
  }
  if (micLevel > need && quietAgain && millis() - lastClap > clapGap * 1000) {
    lastClap = millis();
    quietAgain = false;
    clap();
  }

  // roomLevel follows slowly (quickly in the first second)
  let rate = 0.02;
  if (millis() < lastClap) rate = 0.2;
  roomLevel += (micLevel - roomLevel) * rate;
}

// one clap = one more level. the last one starts the finale
function clap() {
  if (finaleOn) return;
  lastChange = millis();
  if (litLevel < NUM_LEVELS) {
    litLevel++;
    if (litLevel == NUM_LEVELS) {
      startFinale();
    }
  }
}

// ---------- finale ----------

function startFinale() {
  finaleOn = true;
  finaleStart = millis();
  finaleSongOn = false;
}

// t = seconds since the last clap
//   0               snow stops
//   quietSeconds    light runs along the glass edge
//   + beamSeconds   light runs along the outer lines
//   + beamSeconds   snow hangs still
//   + hoverSeconds  song starts, snow turns into hearts
//   song ends       back to normal
function updateFinale() {
  if (!finaleOn) {
    beam += (0 - beam) * 0.05;
    beam2 += (0 - beam2) * 0.05;
    hearts += (0 - hearts) * 0.03;
    snowSpeed += (1 - snowSpeed) * 0.01;
    return;
  }

  let t = (millis() - finaleStart) / 1000;
  let edgeEnd = quietSeconds + beamSeconds;
  let beamEnd = edgeEnd + beamSeconds;
  let songAt = beamEnd + hoverSeconds;

  beam = constrain(map(t, quietSeconds, edgeEnd, 0, 1), 0, 1);
  beam2 = constrain(map(t, edgeEnd, beamEnd, 0, 1), 0, 1);

  if (t < songAt) {
    snowSpeed = 0;
  } else {
    if (!finaleSongOn) {
      finaleSong.play();
      finaleSongOn = true;
    }
    snowSpeed += (slowSnow - snowSpeed) * 0.03;
    hearts += (1 - hearts) * 0.02;
    if (t > songAt + finaleSong.duration()) {
      endFinale();
    }
  }
}

function endFinale() {
  finaleOn = false;
  litLevel = 0;
  lastChange = millis();
}

function drawClock(g) {
  g.clear();
  let h = floor(dayTime);
  let m = floor((dayTime - h) * 60);
  g.noStroke();
  g.fill(200, 220, 255);
  g.textSize(72);
  g.textAlign(CENTER, CENTER);
  g.text(nf(h, 2) + ":" + nf(m, 2), CLOCK_W / 2, CLOCK_H / 2);
  if (showLabels) {
    g.noFill();
    g.stroke(255, 0, 0);
    g.strokeWeight(4);
    g.rect(2, 2, CLOCK_W - 4, CLOCK_H - 4);
  }
}

// ---------- the glass pyramid ----------

function drawGlow(g) {
  let cool = color(150, 185, 255);
  let c = lerpColor(cool, color(255, 215, 70), treeLight);
  let a = constrain((glowAmount + 5 * treeLight) / 20, 0, 1);
  softSpot(g, SIZE / 2, SIZE * 0.4, SIZE * 0.4, c, 255 * a);

  labels(g, ["9", "10", "11", "12"]);
}

function drawLeft(g) {
  drawWall(g, SIZE);
  labels(g, ["2", "4", "5", "6"]);
}

function drawRight(g) {
  drawWall(g, 0);
  labels(g, ["4", "3", "7", "5"]);
}

// one glass face. cornerX = the side on the wall corner
function drawWall(g, cornerX) {
  let outerX = SIZE - cornerX;
  gradient(g, 0, 0, 0, SIZE, color(23, 60, 182), color(35, 71, 189));
  if (cornerX == SIZE) {
    rainbow(g, "left", 215 * treeLight);
  } else {
    rainbow(g, "right", 215 * treeLight);
  }
  treeGlow(g, cornerX, SIZE * 0.75);
  drawSnowflakes(g, cornerX * 0.4);

  g.noStroke();
  if (cornerX == SIZE) {
    // left face: lighter, with a band of reflection
    g.fill(255, 255, 255, SHINE);
    g.rect(0, 0, SIZE, SIZE);
    g.fill(255, 255, 255, 26);
    g.quad(690, 200, 750, 200, 150, SIZE, 90, SIZE);
  } else {
    // right face: shade, less when the rainbow shows
    g.fill(rgba(SHADE_COLOR, SHADE * (1 - 0.75 * treeLight)));
    g.rect(0, 0, SIZE, SIZE);
  }

  // black = no light. leaves a triangle
  g.fill(0);
  g.triangle(outerX, 0, cornerX, 0, outerX, SIZE);

  g.stroke(235, 255, 250, 170);
  g.strokeWeight(4);
  g.line(cornerX, 0, outerX, SIZE);
  g.stroke(235, 255, 250, 120);
  g.line(0, SIZE - 2, SIZE, SIZE - 2);

  // finale: light runs down the slanted side
  if (beam2 > 0.01) {
    g.stroke(255, 225, 140);
    g.strokeWeight(8);
    g.line(cornerX, 0, map(beam2, 0, 1, cornerX, outerX), beam2 * SIZE);
  }
}

function treeGlow(g, x, y) {
  if (treeLight < 0.01) return;
  g.noStroke();
  g.fill(255, 180, 100, 7 * treeLight);
  for (let d = SIZE; d > 0; d -= 50) {
    g.circle(x, y, d);
  }
}

// the floor. corners: 8 front, 5 back, 6 left, 7 right
function drawBottom(g) {
  // pale blue glass, white when covered with snow
  let cover = constrain(snowAmount * 4, 0, 1);
  let far = lerpColor(color(104, 136, 218), color(205, 215, 240), cover);
  let near = lerpColor(color(110, 143, 228), color(245, 248, 255), cover);
  gradient(g, 0, 0, SIZE, SIZE, far, near);
  let y0 = floorPos(0.3);
  g.noStroke();
  g.fill(255, 255, 255, 34 * (1 - cover));
  g.rect(0, y0, SIZE, floorPos(0.45) - y0);
  treeGlow(g, SIZE * 0.75, SIZE * 0.75);

  // left half lighter, right half in shade
  g.fill(255, 255, 255, SHINE);
  g.triangle(0, 0, 0, SIZE, SIZE, SIZE);
  g.fill(rgba(SHADE_COLOR, SHADE * 0.7 * (1 - 0.75 * treeLight)));
  g.triangle(0, 0, SIZE, 0, SIZE, SIZE);
  rainbow(g, "floor", 170 * treeLight);

  g.fill(235, 255, 250, 200);
  floorEdges(g, SIZE, 5);

  // finale: light runs along the front edges
  if (beam2 > 0.01) {
    g.fill(255, 225, 140);
    floorEdges(g, floorPos(beam2), 9);
  }
  labels(g, ["8", "7", "5", "6"]);
}

// the floor is seen from the side, so its picture is stretched.
// s = distance along an edge as seen on the wall, 0 - 1.
// returns where to draw it. the numbers fit maps/map.json
function floorPos(s) {
  return min(SIZE, s / (0.0293 - 0.028 * s));
}

// the two front edges, as thin wedges so they look even
function floorEdges(g, len, w) {
  let w0 = w * 0.11;
  let w1 = w * (0.11 + 0.003 * len);
  g.quad(0, 0, len, 0, len, w1, 0, w0);
  g.quad(0, 0, 0, len, w1, len, w0, 0);
}

function drawEdge(g) {
  g.clear();
  g.noStroke();
  let mid = EDGE_W / 2;
  for (let i = 5; i > 0; i--) {
    g.fill(190, 235, 230, 18);
    g.rect(mid - i * 8, 0, i * 16, SIZE);
  }
  g.fill(235, 255, 250, 200);
  g.rect(mid - 4, 0, 8, SIZE);
  // finale: light runs from the star to both ends
  if (beam > 0.01) {
    let starY = SIZE * starOnEdge;
    let top = starY - beam * starY;
    let bottom = starY + beam * (SIZE - starY);
    g.fill(255, 225, 140);
    g.rect(mid - 4, top, 8, bottom - top);
  }
  if (showLabels) {
    g.noFill();
    g.stroke(255, 0, 0);
    g.strokeWeight(4);
    g.rect(2, 2, EDGE_W - 4, SIZE - 4);
  }
}

// ---------- tree ----------

function drawTreeLeft(g) {
  drawTreeHalf(g, 0);
}

function drawTreeRight(g) {
  drawTreeHalf(g, 150);
}

// each quad shows one half of the 300 x 400 tree.
// x = where the half begins (0 or 150)
function drawTreeHalf(g, x) {
  g.clear();
  g.push();
  g.scale(2);
  g.translate(-x, 0);
  drawTreeShapes(g);
  drawFrontSnow(g);
  if (showLabels) {
    g.noFill();
    g.stroke(255, 0, 0);
    g.strokeWeight(4);
    g.rect(x + 2, 2, 146, 396);
  }
  g.pop();
}

function drawTreeShapes(g) {
  g.noStroke();
  g.fill(66, 43, 30);
  g.rect(140, 330, 10, 50);
  g.fill(36, 23, 17);
  g.rect(150, 330, 10, 50);
  // three layers of leaves. d = thickness of the snow
  let d = 30 * snowAmount;
  // the layer above shades the one below
  drawLayer(g, 180, 20, 280, 340, d);
  layerShadow(g, 180, 20, 280, 340, 250);
  drawLayer(g, 110, 45, 255, 250, d);
  layerShadow(g, 110, 45, 255, 250, 160);
  drawLayer(g, 40, 70, 230, 160, d);
  g.fill(235, 240, 252);
  g.ellipse(150, 380, 40 + 30 * snowAmount, 8 + 10 * snowAmount);
  g.fill(255, 215, 90, 60 * starGlow);
  g.circle(150, 40, 40);
  g.fill(255, 215, 90, 60 + 195 * starGlow);
  g.circle(150, 40, 18);
  for (let i = 0; i < NUM_LEVELS; i++) {
    drawStrand(g, STRANDS[i].y, STRANDS[i].half, strandGlow[i], i);
  }
}

function drawLayer(g, topY, leftX, rightX, bottomY, d) {
  g.fill(116, 147, 230);
  g.triangle(150, topY, leftX, bottomY, 150, bottomY);
  g.fill(64, 85, 154);
  g.triangle(150, topY, 150, bottomY, rightX, bottomY);
  // green, a little smaller, so an edge of snow shows
  let inset = d * 0.5;
  let l = leftX + inset;
  let r = rightX - inset;
  let top = topY + d;
  // four strips from light to dark
  let l2 = lerp(l, 150, 0.45);
  let r2 = lerp(r, 150, 0.45);
  g.fill(65, 146, 67);
  g.triangle(150, top, l, bottomY, l2, bottomY);
  g.fill(32, 117, 38);
  g.triangle(150, top, l2, bottomY, 150, bottomY);
  g.fill(12, 71, 28);
  g.triangle(150, top, 150, bottomY, r2, bottomY);
  g.fill(5, 41, 17);
  g.triangle(150, top, r2, bottomY, r, bottomY);
}

// shadow under the layer above (at y)
function layerShadow(g, topY, leftX, rightX, bottomY, y) {
  let h = 20;
  let w0 = (((rightX - leftX) / 2) * (y - topY)) / (bottomY - topY);
  let w1 = (((rightX - leftX) / 2) * (y + h - topY)) / (bottomY - topY);
  g.fill(0, 20, 10, 110);
  g.quad(150 - w0, y, 150 + w0, y, 150 + w1, y + h, 150 - w1, y + h);
}

// one strand of lights. glow: 0 = off, 1 = on
function drawStrand(g, y, half, glow, num) {
  let sag = half * 0.18;

  g.noFill();
  g.stroke(3, 7, 7);
  g.strokeWeight(1);
  g.beginShape();
  for (let x = -half; x <= half; x += 4) {
    g.vertex(150 + x, y + sag * (1 - (x / half) * (x / half)));
  }
  g.endShape();

  g.noStroke();
  let numBulbs = floor(half / 7);
  for (let i = 0; i <= numBulbs; i++) {
    let x = map(i, 0, numBulbs, -half, half);
    let bulbY = y + sag * (1 - (x / half) * (x / half));
    let twinkle = 0.75 + 0.25 * sin(frameCount * 0.1 + i + num);
    g.fill(255, 210, 90, 80 * twinkle * glow);
    g.circle(150 + x, bulbY, 22);
    g.fill(255, 225, 140, 45 + 210 * twinkle * glow);
    g.circle(150 + x, bulbY, 7);
  }
}

// ---------- snow ----------

function updateSnowflakes() {
  // snow falls. hearts float up during the song
  let dir = 1;
  if (finaleOn && finaleSongOn) dir = -1;

  for (let i = 0; i < snowflakes.length; i++) {
    let flake = snowflakes[i];
    flake.y += flake.speed * snowSpeed * dir;
    flake.x += random(-1, 1) * snowSpeed;
    if (flake.y > SIZE) {
      flake.y = -SIZE;
      flake.x = random(SIZE);
    }
    if (flake.y < -SIZE) {
      flake.y = SIZE;
      flake.x = random(SIZE);
    }
  }
  for (let i = 0; i < frontFlakes.length; i++) {
    let f = frontFlakes[i];
    f.y += f.speed * snowSpeed * dir;
    f.x += random(-0.5, 0.5) * snowSpeed;
    if (f.y > 400) {
      f.y = -10;
      f.x = random(300);
    }
    if (f.y < -10) {
      f.y = 400;
      f.x = random(300);
    }
  }
}

// snow on a wall. shift moves it sideways
function drawSnowflakes(g, shift) {
  g.noStroke();
  for (let i = 0; i < snowflakes.length; i++) {
    let flake = snowflakes[i];
    let x = (flake.x + shift) % SIZE;
    let fade = constrain(map(flake.y, SIZE * 0.7, SIZE, 1, 0), 0, 1);
    drawFlake(g, x, flake.y, flake.size, 255 * fade);
  }
}

function drawFrontSnow(g) {
  g.noStroke();
  for (let i = 0; i < frontFlakes.length; i++) {
    let f = frontFlakes[i];
    // left and right = the sides of the glass at this height
    let left = max(0, 107 - 0.49 * f.y);
    let right = min(300, 197 + 0.55 * f.y);
    // fade near the glass
    let edge = min(f.x - left, right - f.x, f.y, 400 - f.y);
    let fade = constrain(edge / 30, 0, 1);
    drawFlake(g, f.x, f.y, f.size, 220 * fade);
  }
}

// one flake: a dot of snow, or a pink heart in the finale
function drawFlake(g, x, y, size, a) {
  g.fill(117, 148, 230, a * (1 - hearts));
  g.circle(x, y, size);
  if (hearts > 0.01) {
    g.fill(255, 255, 255, a * hearts);
    heart(g, x, y, size * 2.6);
    g.fill(255, 95, 160, a * hearts);
    heart(g, x, y, size * 2);
  }
}

// a heart: two circles and a triangle
function heart(g, x, y, s) {
  g.circle(x - s * 0.25, y - s * 0.2, s * 0.55);
  g.circle(x + s * 0.25, y - s * 0.2, s * 0.55);
  g.triangle(
    x - s * 0.5,
    y - s * 0.08,
    x + s * 0.5,
    y - s * 0.08,
    x,
    y + s * 0.5,
  );
}

// ---------- mouse and keys ----------

// the microphone needs a click to start
function mousePressed() {
  if (!useMic) {
    fft = new p5.FFT(32);
    mic = new p5.AudioIn();
    mic.start();
    // do not play the mic through the speakers
    mic.disconnect();
    mic.connect(fft);
    useMic = true;
    lastClap = millis() + 1000; // no clap in the first second
  }
}

function keyPressed() {
  switch (key) {
    case "c":
      pMapper.toggleCalibration();
      break;
    case "f":
      let fs = fullscreen();
      fullscreen(!fs);
      break;
    case "l":
      pMapper.load("maps/map.json");
      break;
    case "s":
      pMapper.save("map.json");
      break;
    case "d":
      showLabels = !showLabels;
      break;
    case " ":
      clap();
      break;
    case "x":
      if (finaleOn) {
        finaleSong.stop();
        endFinale();
      }
      break;
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

// ---------- helpers ----------

function labels(g, nums) {
  if (!showLabels) return;
  g.push();
  g.fill(255, 60, 60);
  g.noStroke();
  g.textSize(72);
  g.textAlign(LEFT, TOP);
  g.text(nums[0], 20, 20);
  g.textAlign(RIGHT, TOP);
  g.text(nums[1], SIZE - 20, 20);
  g.textAlign(RIGHT, BOTTOM);
  g.text(nums[2], SIZE - 20, SIZE - 20);
  g.textAlign(LEFT, BOTTOM);
  g.text(nums[3], 20, SIZE - 20);
  g.pop();
}

// rainbow over one part: "left", "right" or "floor"
function rainbow(g, part, a) {
  if (a < 1) return;
  const ctx = g.drawingContext;
  let grd;
  if (part == "floor") {
    grd = ctx.createLinearGradient(0, SIZE, SIZE, 0);
  } else {
    grd = ctx.createLinearGradient(0, 0, SIZE, 0);
  }
  for (let i = 0; i < RAINBOW.length; i++) {
    let s = RAINBOW[i].s;
    let t;
    if (part == "left") {
      t = map(s, -1, 0, 0, 1);
    } else if (part == "right") {
      t = map(s, 0, 1, 0, 1);
    } else if (s < 0) {
      // the floor is stretched (see floorPos)
      t = 0.5 - floorPos(-s) / (2 * SIZE);
    } else {
      t = 0.5 + floorPos(s) / (2 * SIZE);
    }
    if (t >= 0 && t <= 1) {
      grd.addColorStop(t, rgba(RAINBOW[i].c, a).toString());
    }
  }
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function rgba(c, a) {
  return color(c[0], c[1], c[2], a);
}

function gradient(g, x0, y0, x1, y1, c0, c1) {
  const ctx = g.drawingContext;
  const grd = ctx.createLinearGradient(x0, y0, x1, y1);
  grd.addColorStop(0, c0.toString());
  grd.addColorStop(1, c1.toString());
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function softSpot(g, x, y, r, c, a) {
  const ctx = g.drawingContext;
  const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, color(red(c), green(c), blue(c), a).toString());
  grd.addColorStop(1, color(red(c), green(c), blue(c), 0).toString());
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, SIZE, SIZE);
}
