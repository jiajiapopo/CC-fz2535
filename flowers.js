// background flowers

function setup() {
  // full window canvas, behind the page
  let cnv = createCanvas(windowWidth, windowHeight);
  cnv.style("position", "fixed");
  cnv.style("top", "0");
  cnv.style("left", "0");
  cnv.style("z-index", "-1");

  angleMode(DEGREES);
  noLoop();
}

function draw() {
  background("#f2ebdb");

  // x, y, size, color
  drawFlower(width * 0.96 - 75, 105, 150, "#b6cfd9");
  drawFlower(width * 0.03 + 55, height * 0.45, 110, "#9dbfe0");
  drawFlower(width * 0.92 - 90, height - 130, 180, "#b6cfd9");
  drawFlower(width * 0.1 + 35, height * 0.88 - 35, 70, "#b6cfd9");
  drawFlower(width * 0.78 - 30, 180, 60, "#9dbfe0");
}

function drawFlower(x, y, size, petalColor) {
  let s = size / 100;

  push();
  // move origin to flower center
  translate(x, y);
  noStroke();

  // 5 petals
  fill(petalColor);
  for (let i = 0; i < 5; i++) {
    push();
    rotate(i * 72);
    ellipse(0, -24 * s, 28 * s, 44 * s);
    pop();
  }

  // center
  fill("#ffe7ae");
  circle(0, 0, 18 * s);
  pop();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  redraw();
}
