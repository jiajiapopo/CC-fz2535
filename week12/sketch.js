let classifier;
let imageModelURL = "https://teachablemachine.withgoogle.com/models/5-rfe_A38/";
let video;
let label = "Model loading...";
let drops = [];

async function setup() {
  // load model
  classifier = await ml5.imageClassifier(imageModelURL);

  createCanvas(800, 600);

  // webcam
  video = createCapture(VIDEO, { flipped: true });
  video.size(800, 600);
  video.hide();

  // start
  classifier.classifyStart(video, gotResult);

  // make drops
  for (let i = 0; i < 150; i++) {
    drops.push({
      x: random(width),
      y: random(height),
      speed: random(2, 6),
      size: random(3, 8),
    });
  }

  textSize(32);
}

function draw() {
  // pick scene
  if (label == "sun") {
    drawSun();
  } else if (label == "rain") {
    drawRain();
  } else if (label == "snow") {
    drawSnow();
  } else {
    drawNothing();
  }

  // preview
  image(video, width - 210, height - 160, 200, 150);

  // label
  noStroke();
  fill(0);
  rect(0, 0, width, 60);
  fill("magenta");
  text(label, 20, 40);
}

// open hand
function drawSun() {
  background(135, 206, 250);

  push();
  translate(width / 2, height / 2);
  rotate(frameCount * 0.01);
  stroke(255, 200, 0);
  strokeWeight(8);
  for (let i = 0; i < 12; i++) {
    line(0, 110, 0, 170);
    rotate(TWO_PI / 12);
  }
  noStroke();
  fill(255, 220, 0);
  circle(0, 0, 180);
  pop();
}

// fist
function drawRain() {
  background(70, 80, 100);

  stroke(170, 200, 255);
  strokeWeight(2);
  for (let d of drops) {
    line(d.x, d.y, d.x, d.y + d.size * 3);
    d.y = d.y + d.speed * 3;
    // back to top
    if (d.y > height) {
      d.y = 0;
      d.x = random(width);
    }
  }
}

// peace sign
function drawSnow() {
  background(20, 30, 60);

  noStroke();
  fill(255);
  for (let d of drops) {
    circle(d.x, d.y, d.size);
    d.y = d.y + d.speed * 0.5;
    // drift
    d.x = d.x + sin(frameCount * 0.02 + d.size);
    // back to top
    if (d.y > height) {
      d.y = 0;
      d.x = random(width);
    }
  }
}

// no hand
function drawNothing() {
  background(200);

  noStroke();
  fill(120);
  textAlign(CENTER);
  text("open hand = sun   fist = rain   peace = snow", width / 2, height / 2);
  textAlign(LEFT);
}

// get result
function gotResult(results) {
  label = results[0].label;
}
