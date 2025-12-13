let isRunning = false;
let ws = null;
let isCalibrating = false;

let axData = [];
let ayData = [];
let azData = [];
let gyroxData = [];
let gyroyData = [];
let gyrozData = [];
let thetaData = [];
let thetaDotData = [];
let thetaDotDotData = [];
let timeLabels = [];
let dataBuffer = [];

const canvas = document.getElementById("accGraph");
const ctx = canvas.getContext("2d");

let startTime = 0;
let chronoOffset = 0;

function startData() {
  if (!isRunning) {
    isRunning = true;
    startTime = Date.now(); // <-- start chrono
    dataBuffer = [];

    ws = new WebSocket("ws://" + window.location.hostname + ":81/");

    document.getElementById("calibrateButtonAccel").disabled = true;

    ws.onopen = () => {
      console.log("WebSocket opened");
      ws.send("start");
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      dataBuffer.push(data);

      document.getElementById("accX").textContent = data.ax.toFixed(2);
      document.getElementById("accY").textContent = data.ay.toFixed(2);
      document.getElementById("accZ").textContent = data.az.toFixed(2);
      document.getElementById("GyroX").textContent = data.gyrox.toFixed(2);
      document.getElementById("GyroY").textContent = data.gyroy.toFixed(2);
      document.getElementById("GyroZ").textContent = data.gyroz.toFixed(2);
      document.getElementById("Theta").textContent = data.theta.toFixed(0);
      document.getElementById("ThetaDot").textContent = data.thetaDot.toFixed(2);
      document.getElementById("ThetaDotDot").textContent = data.thetaDotDot.toFixed(2);

      const elapsedTime = chronoOffset + (Date.now() - startTime) / 1000;
      document.getElementById("chrono").textContent = elapsedTime.toFixed(1) + " s";

      timeLabels.push(elapsedTime);
      axData.push(data.ax);
      ayData.push(data.ay);
      azData.push(data.az);
      gyroxData.push(data.gyrox);
      gyroyData.push(data.gyroy);
      gyrozData.push(data.gyroz);
      thetaData.push(data.theta);
      thetaDotData.push(data.thetaDot);
      thetaDotDotData.push(data.thetaDotDot);

      if (axData.length > 1000) {
        axData.shift();
        ayData.shift();
        azData.shift();
        gyroxData.shift();
        gyroyData.shift();
        gyrozData.shift();
        timeLabels.shift();
      }

      drawGraph();
    };

    ws.onclose = () => {
      console.log("WebSocket closed");
      isRunning = false;
      document.getElementById("calibrateButtonAccel").disabled = false;
    };
  }
}

function stopData() {
  if (isRunning && ws) {
    ws.send("stop");

    // Attendre un petit peu avant de fermer la connexion
    setTimeout(() => {
      ws.close();
      ws = null;
      isRunning = false;

      chronoOffset += (Date.now() - startTime) / 1000;
      console.log("Stop data");
    }, 300); // 300 ms to wait for last message
  }
}


function resetData() {
  if (!isRunning) {
    document.getElementById("accX").textContent = 0;
    document.getElementById("accY").textContent = 0;
    document.getElementById("accZ").textContent = 0;
    document.getElementById("GyroX").textContent = 0;
    document.getElementById("GyroY").textContent = 0;
    document.getElementById("GyroZ").textContent = 0;
    document.getElementById("Theta").textContent = 0;
    document.getElementById("ThetaDot").textContent = 0;
    document.getElementById("ThetaDotDot").textContent = 0;
    document.getElementById("chrono").textContent = "0.0 s";

    axData = [];
    ayData = [];
    azData = [];
    gyroxData = [];
    gyroyData = [];
    gyrozData = [];
    thetaData = [];
    thetaDotData = [];
    thetaDotDotData = [];
    timeLabels = [];
    dataBuffer = [];

    chronoOffset = 0;
    drawGraph();
  }
}

function downloadData() {
  if (dataBuffer.length === 0) {
    alert("No data to save");
    return;
  }

  // get physical parameters
  const desc = document.getElementById("desc").value;
  const m = parseFloat(document.getElementById("m").value);
  const g = parseFloat(document.getElementById("g").value);
  const D = parseFloat(document.getElementById("D").value);
  const h = parseFloat(document.getElementById("h").value);
  const fs = parseFloat(document.getElementById("fs").value);

  const exportObject = {
    parametres: { desc, m, g, D, h, fs },
    donnees: dataBuffer
  };

  const blob = new Blob([JSON.stringify(exportObject, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "_");

  link.href = url;
  link.download = "inercal_data_" + timestamp + ".json";
  link.click();

  URL.revokeObjectURL(url);
}


function calibrateAcc() {
  isCalibrating = true;  // Calibration started
  document.getElementById("calibrateButtonAccel").disabled = true; // Disable button during calibration
  
  fetch('/calibrate_accel')
    .then(response => {
      if (response.ok) {
        alert("Accelerometer calibrated !");
        document.getElementById("calibrateButtonAccel").disabled = false; // Activate after calibration
        isCalibrating = false;
      } else {
        alert("Error during calibration.");
        document.getElementById("calibrateButtonAccel").disabled = false; // Activate in case of error
        isCalibrating = false;
      }
    })
    .catch(error => {
      console.error("Network error :", error);
      document.getElementById("calibrateButtonAccel").disabled = false; // Activate  in case of error
      isCalibrating = false;
    });
}

function calibrateGyro() {
  isCalibrating = true;  // Calibration started
  document.getElementById("calibrateButtonGyro").disabled = true; // Disable button during calibration
  
  fetch('/calibrate_gyro')
    .then(response => {
      if (response.ok) {
        alert("Gyrometer calibrated !");
        document.getElementById("calibrateButtonGyro").disabled = false; // Activate after calibration
        isCalibrating = false;
      } else {
        alert("Error during calibration.");
        document.getElementById("calibrateButtonGyro").disabled = false; // Activate in case of error
        isCalibrating = false;
      }
    })
    .catch(error => {
      console.error("Erreur réseau :", error);
      document.getElementById("calibrateButtonGyro").disabled = false; // Activate in case of error
      isCalibrating = false;
    });
}

function drawGraph() {
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);

  const centerY = height / 2;
  const scale = 2;

  // Background gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#f0f8ff");
  gradient.addColorStop(1, "#ffffff");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Compute total time
  const duration = timeLabels[timeLabels.length - 1] - timeLabels[0] || 1;
  const stepX = duration > 0 ? width / duration : 1;

  // Vertical time marks
  ctx.strokeStyle = "#e0e0e0";
  ctx.lineWidth = 1;
  for (let i = 0; i < timeLabels.length; i++) {
    const x = (timeLabels[i] - timeLabels[0]) * stepX;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Horizontal axis
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, centerY);
  ctx.lineTo(width, centerY);
  ctx.stroke();

  // Curve drawing function
  function drawCurve(data, color) {
    const len = Math.min(data.length, timeLabels.length);
    if (len < 2) return;

    ctx.beginPath();
    let x = 0;
    let y = centerY - data[0] * scale;
    ctx.moveTo(x, y);

    for (let i = 1; i < len; i++) {
      x = (timeLabels[i] - timeLabels[0]) * stepX;
      y = centerY - data[i] * scale;
      ctx.lineTo(x, y);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawCurve(thetaDotData, "#32CD32");

}

// On click event (gyro calibration)
document.getElementById("calibrateButtonGyro").addEventListener("click", () => {
  if (!isRunning && !isCalibrating) {
    calibrateGyro();
  } else {
    alert("Impossible de calibrer pendant la mesure.");
  }
});

// On click event (accel calibration)
document.getElementById("calibrateButtonAccel").addEventListener("click", () => {
  if (!isRunning && !isCalibrating) {
    calibrateAcc();
  } else {
    alert("Impossible de calibrer pendant la mesure.");
  }
});

// Initialize WebSocket when loading page
const socket = new WebSocket("ws://192.168.4.2:8766/"); 

socket.onopen = function () {
  console.log("WebSocket connected!");
};

socket.onerror = function (error) {
  console.error("WebSocket error:", error);
};

socket.onmessage = function (event) {
  console.log("Message received from server:", event.data);
};

// Function called when click on "Send parameters"
function sendUserParams() {
  const desc = parseFloat(document.getElementById("desc").value);
  const m = parseFloat(document.getElementById("m").value);
  const g = parseFloat(document.getElementById("g").value);
  const D = parseFloat(document.getElementById("D").value);
  const h = parseFloat(document.getElementById("h").value);
  const fs = parseFloat(document.getElementById("fs").value);

  if (isNaN(m) || isNaN(g) || isNaN(D) || isNaN(h) || isNaN(fs)) {
    alert("Please fill all required parameters.");
    return;
  }

  const paramMessage = {
    type: "config",
    desc: desc,
    m: m,
    g: g,
    D: D,
    h: h,
    fs: fs
  };

  console.log("Sending parameters:", paramMessage);
  socket.send(JSON.stringify(paramMessage));
}

